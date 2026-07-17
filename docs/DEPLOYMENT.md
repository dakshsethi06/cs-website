# General Deployment & Verification Guide

This document is the unified guide for development, staging setup, API verification, database maintenance, and recovery operations.

---

## 💻 1. Local Development Setup

### Prerequisites
- Node.js 22+
- npm 10+
- PostgreSQL 14+ (or a Supabase project)
- Docker Desktop (for container builds)

### Initial Launch Steps
1. Install node dependencies:
   ```bash
   npm install
   ```
2. Copy environment file and configure variables:
   ```bash
   cp .env.example .env
   ```
   Fill in `DATABASE_URL`, `DIRECT_URL`, `AUTH_SECRET`, `TWOFACTOR_API_KEY`, `ENCRYPTION_KEY`, and SMTP settings.

3. Generate Prisma client bindings:
   ```bash
   npm run prisma:generate
   ```
4. Push database schema and seed initial admin user:
   ```bash
   npm run db:push
   npm run db:seed
   ```
   *Note: Seeding creates an initial Company Admin account (`company-admin@annsetu.local`, default password: `admin123`).*

5. Start local Next.js server:
   ```bash
   npm run dev
   ```
   App is available at `http://localhost:3000`.

---

## 🔍 2. Verification & Performance Benchmarking

To ensure the endpoints respond without errors and satisfy latency SLAs:

### A. API Validation Suite
Automated checking of CRUD endpoints.
1. Run the local Next.js server.
2. In another terminal, run:
   ```bash
   BENCH_USER_IDENTIFIER="company-admin@annsetu.local" BENCH_USER_PASSWORD="yourpassword" npm run validate:api
   ```
3. The validator checks public paths, logs in, extracts active lot/farmer references, and tests CRUD endpoints (`/api/amad`, `/api/billing`, `/api/nikasi`, etc.), reporting pass/fail stats.

### B. Latency Benchmarking
To benchmark latency under consecutive loads:
```bash
BENCH_USER_IDENTIFIER="company-admin@annsetu.local" BENCH_USER_PASSWORD="yourpassword" npm run bench:api
```

### C. OTP Testing
Test OTP delivery via 2factor.in:
```bash
npm run otp:test
```

---

## 🛠️ 3. Database Maintenance & Operations

### A. Inventory Reconciliation
Physical room and rack packet counters (`currentPackets`) can drift from chronological transaction sums due to race conditions or system interruptions.
- **Diagnostics**: Run the baseline health check:
  ```bash
  node scripts/inventory-health-baseline.js
  ```
- **Rebuild Counters**: Run the maintenance script to recalculate and overwrite all room counters to match the `inventoryLedger` transaction history:
  ```bash
  npm run reconcile
  ```
- **API Trigger** (production-safe, requires auth):
  ```
  POST /api/maintenance/reconcile-inventory
  ```

### B. Rollback Transaction (Undo Nikasi)
If a dispatch (`Nikasi`) was created by mistake or has incorrect billing allocations, it must be rolled back cleanly to restore items back to storage.
- Run the rollback utility script:
  ```bash
  node scripts/undo-nikasi.js --nikasi-id <id>
  ```
- This script operates inside a database transaction to:
  1. Restore the dispatched packets back to the original `AmadLot`.
  2. Increment the room/rack counters.
  3. Revert/Cancel the associated `BillingEntry` and accounting `Voucher` entries.

### C. Sauda Reconciliation
If Sauda records are in an inconsistent state (e.g. quantity mismatch):
```bash
npm run reconcile
```

---

## 🚨 4. Production Troubleshooting

### A. Connection Pool Exhaustion
If the application throws database connection timeouts:
1. Ensure App Runner containers connect via the Supabase pooler URL (`DATABASE_URL`, port `6543` with `?pgbouncer=true&connection_limit=1`).
2. Keep migrations (`prisma migrate`) on direct connection hosts (`DIRECT_URL`, port `5432`).

### B. Transaction Timeouts
Prisma transaction block timeouts default to 2–5s. Annsetu optimizes complex transactions:
- Nikasi API: Max wait 3s, timeout 10s (via `src/lib/transactionRetry.js`).
- Sauda Settlement: Max wait 3s, timeout 12s.

If timeouts occur:
1. Avoid long-running network calls inside transaction callbacks.
2. Ensure indexes exist on `coldStorageId`, `farmerId`, `vendorId`, and status fields.

### C. OTP Not Delivered
1. Verify `TWOFACTOR_API_KEY` is correctly set in App Runner environment variables.
2. Check `NotificationLog` table for delivery status.
3. Confirm `SMS_PROVIDER=2factor` is set (not `console` or `disabled`).
4. Check 2factor.in dashboard for API call logs.

### D. Email Not Delivered
1. Verify all `SMTP_*` variables are set (`SMTP_HOST=smtp.hostinger.com`, `SMTP_PORT=465`, `SMTP_SECURE=true`).
2. Check `NotificationLog` table for delivery errors.
3. Confirm `MAIL_PROVIDER=smtp` is set.

### E. Viewing App Runner Logs
```powershell
aws logs tail /aws/apprunner/Annsetu_Test/02d1498c041849b78b2e76ddc998e535/application --follow
```

---

## 📦 5. Production Deployment

See [AWS_APPRUNNER_DEPLOYMENT.md](./AWS_APPRUNNER_DEPLOYMENT.md) for the full Docker → ECR → App Runner deployment workflow.

**Quick redeploy** (after building and pushing new image to ECR):
```powershell
aws apprunner start-deployment `
  --service-arn "arn:aws:apprunner:ap-south-1:449014187959:service/Annsetu_Test/02d1498c041849b78b2e76ddc998e535"
```
