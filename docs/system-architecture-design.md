# Annsetu System Architecture & Design

This document details the container architecture, routing middleware, data flow, and runtime boundaries of the Annsetu Next.js application.

---

## 1. Container & Deployment Topology

Annsetu is deployed as a single containerized modular monolith on **AWS App Runner**, connecting to Supabase PostgreSQL and external notification services.

```mermaid
flowchart TB
    subgraph Client ["Client Browser"]
        UI[React 19 Presentation Components]
        Contexts[AuthContext & ShellContext]
        APIClient[entityService & api.js Wrapper]
    end

    subgraph AppRunner ["AWS App Runner (ap-south-1)"]
        subgraph Container ["Next.js 16 Docker Container"]
            Locales[next-intl Locale Router]
            Proxy[Edge proxy.js Authentication]
            Routes[App Router page.jsx Views]
            Endpoints[API Route Handlers: src/app/api]
            Domain[Domain Libraries: src/lib]
        end
    end

    subgraph External ["External Services"]
        DB[(Supabase PostgreSQL\nPooler: port 6543\nDirect: port 5432)]
        SMS[2factor.in SMS Gateway]
        Email[Hostinger SMTP]
        ECR[Amazon ECR\nannsetu-repo:latest]
    end

    Client -->|HTTPS Request| Locales
    Locales --> Proxy
    Proxy --> Routes
    Proxy --> Endpoints
    Endpoints --> Domain
    Domain --> DB
    Domain --> SMS
    Domain --> Email
    ECR -->|Docker Image Pull| AppRunner
```

---

## 2. Request Processing & Routing Flows

### A. Localization & Routing Flow
1. **Language Capture**: The client requests a URL (e.g. `/` or `/loading`).
2. **Locale Middleware (`src/middleware.ts`)**: Captures the request. If the path does not start with one of the supported locales (`en`, `hi`, `hinglish`), the middleware redirects to the default locale path (e.g. `/hinglish/loading`).
3. **Edge Proxy (`src/proxy.js`)**: Runs on the localized route, validating credentials.
   - If unauthenticated: Redirects to `/login` with `callbackUrl`.
   - If authenticated: Extracted token details (User ID, Role, Tenant ID) are set as headers (`x-user-id`, `x-user-role`, `x-cold-storage-id`) for downstream use.
4. **App Router Pages (`src/app/[locale]/page.jsx`)**: The localized route maps to the corresponding page layout, checks authentication context, and renders the view.

### B. Standard API Request Flow
For database-backed requests (e.g., retrieving Amad lots):
1. The views call the service layer (`entityService.getAmadLots()`), which issues a `fetch` request to `/api/amad`.
2. The proxy validates the request and passes it to the Route Handler.
3. The Route Handler invokes `withAuth()` to verify that the active session has appropriate role permissions (`ADMIN`, `MANAGER`, etc.).
4. The handler performs the database operation via the Prisma client (using pooled `DATABASE_URL`) and returns a JSON response.

---

## 3. Authentication Flow

```mermaid
sequenceDiagram
    participant Browser
    participant Proxy as Edge Proxy (proxy.js)
    participant NextAuth as NextAuth (/api/auth)
    participant DB as Supabase PostgreSQL

    Browser->>NextAuth: POST /api/auth/signin (identifier + password)
    NextAuth->>DB: Query User by email/phone
    DB-->>NextAuth: User record
    NextAuth->>NextAuth: bcrypt.compare(password, hash)
    NextAuth-->>Browser: Set JWT session cookie
    Browser->>Proxy: GET /en/loading (with session cookie)
    Proxy->>Proxy: Verify JWT token
    Proxy->>Proxy: Inject x-user-id, x-user-role, x-cold-storage-id headers
    Proxy-->>Browser: Pass to Route Handler
```

---

## 4. Support Subsystems

### A. OTP Verification System
OTP checks are used for logging in or authorizing transactions (Sauda, dispatches).
- **Request Flow**: POST `/api/verification/request` → `requestOtpVerification()` → save hashed token in `VerificationCode` → send SMS via 2factor.in → return `verificationId`.
- **Confirm Flow**: POST `/api/verification/confirm` → verify hash against code → write `verifiedAt` and generate `verificationToken` → return token.
- **Consumption Flow**: When performing a Sauda transaction, the verified token is checked via `consumeVerifiedOtp()` and marked `consumedAt` within a single Prisma transaction.

### B. PII Masking and AES-256-GCM Encryption
To protect Aadhaar numbers, PAN cards, and bank account numbers:
- Data is encrypted on save using `encrypt()` in `src/lib/encryption.js` and stored in format `iv:authTag:ciphertext`.
- API endpoints call `decrypt()` and mask values (e.g. `XXXX XXXX 1234`) before returning them to client views. Only users with the `ADMIN` role can access unmasked PII.
- All PII read events are logged to the audit system via `logPiiAccess()` in `src/lib/piiAudit.js`.

### C. Notification Routing
All SMS and email notifications flow through `src/lib/notifications.js`:
- **SMS**: Routes to `src/lib/sms.js` → 2factor.in AUTOGEN API (`TWOFACTOR_API_KEY`).
- **Email**: Routes to `src/lib/mail.js` → supports SMTP (Hostinger), Resend, or SendGrid depending on `MAIL_PROVIDER`.
- All outbound notifications are logged to the `NotificationLog` database table.

### D. Inventory Reconciliation
The `src/lib/inventoryReconciliation.js` utility recalculates `Room.currentPackets` and `Rack.currentPackets` by replaying the full `InventoryLedger` transaction history. This corrects any drift caused by race conditions or system interruptions. Accessible via:
- API: `POST /api/maintenance/reconcile-inventory`
- Script: `npm run reconcile`

### E. Crop Aging Cron Job
`/api/cron/crop-aging` (protected by `CRON_SECRET` header) scans all active `AmadLot` records for aging stock based on days stored, and triggers alerts via `src/lib/cropAgingAlerts.js`.

---

## 5. Multi-Tenancy Model

All business data is partitioned by `coldStorageId` (the `ColdStorageOnboarding.id` primary key). Every API handler enforces tenant isolation by:
1. Reading `x-cold-storage-id` from the request headers (injected by the proxy after JWT validation).
2. Appending `WHERE coldStorageId = ?` to all Prisma queries.

Cross-tenant data access is structurally prevented — a user from Cold Storage A cannot read data from Cold Storage B even if they know a record ID.
