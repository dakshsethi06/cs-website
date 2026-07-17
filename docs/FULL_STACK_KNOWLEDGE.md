# Annsetu Full Stack Knowledge Base

Welcome to the comprehensive developer documentation for Annsetu. This document serves as the single source of truth for the system's architecture, database models, business logic, accounting rules, security frameworks, and localization mechanisms.

---

## 🗺️ Architectural Topology

Annsetu is designed as a **modular monolith** on Next.js 16, hosting both browser-facing presentation layers and backend REST API route handlers.

```mermaid
flowchart TB
    subgraph Browser ["Client Presentation Layer (React 19)"]
        Pages[App Router Layouts & Pages]
        Views[Page-Level Views: src/views]
        Components[Reusable Components: src/components]
        Services[API Service Wrapper: src/services/api.js]
    end

    subgraph Server ["Server Application Layer (Next.js 16 + Turbopack)"]
        Proxy[Edge Proxy Middleware: src/proxy.js]
        Handlers[Route Handlers: src/app/api]
        Auth[NextAuth Authentication: src/lib/auth-config.js]
        DomainLib[Domain Business Libraries: src/lib/*]
    end

    subgraph Data ["Data & External Services"]
        Prisma[Prisma Client Singleton: src/lib/prisma.js]
        DB[(Supabase PostgreSQL)]
        TwoFactor[2factor.in SMS Gateway]
        SMTP[Hostinger SMTP Email]
    end

    Pages --> Views
    Views --> Components
    Views --> Services
    Services --> Proxy
    Proxy --> Handlers
    Handlers --> Auth
    Handlers --> DomainLib
    DomainLib --> Prisma
    Prisma --> DB
    DomainLib --> TwoFactor
    DomainLib --> SMTP
```

### Key Security & Context Boundaries
1. **Request Proxy (`src/proxy.js`)**: Runs at the Edge, blocking unauthenticated requests to dashboard or protected API paths, and injecting user/role headers (`x-user-id`, `x-user-role`, `x-cold-storage-id`).
2. **Endpoint Middleware (`src/lib/apiAuth.js`)**: Inside route handlers, the `withAuth()` wrapper enforces role-based access control (RBAC) and checks multi-tenant assignment (`coldStorageId`).
3. **Database Client (`src/lib/prisma.js`)**: Accesses PostgreSQL using a connection pooler (`DATABASE_URL`) for runtime actions and direct connections (`DIRECT_URL`) for migrations.

---

## 🗄️ Database Entity & Relational Models

The database comprises **28 models** defined in `prisma/schema.prisma`. All operational tables are scoped to a tenant root, `ColdStorageOnboarding`.

```text
ColdStorageOnboarding (Tenant Root)
├── Users (Staff & Admin logins)
├── Employees (Position, Salary, Aadhaar, status)
├── Rooms & Racks (Physical inventory structures)
├── Farmers (Personal details, land, Bank details)
├── Vendors (Buyers, Contractor services)
├── AmadLots (Farmer stored items)
├── SaudaEntries (Agreed deals with vendors)
├── NikasiTransactions (Dispatches / Withdrawals)
├── BillingEntries (Invoiced charges: RENT, LOADING, etc.)
├── Payments (Audit trail of money in/out)
├── LedgerAccounts (Chart of accounts)
├── Vouchers & VoucherLines (Accounting double-entry records)
├── VerificationCode (OTP state tracking)
└── NotificationLog (SMS/Email delivery audit)
```

---

## 🔄 Core Business Workflows & State Machine

```text
Amad (Intake)
  ──> Sauda (Sales Deal)
        ──> Nikasi (Dispatch to Vendor)
              ──> Billing & Settlement (Deduct expenses, pay Farmer)
```

### 1. Amad (Intake / Loading)
- **Action**: Farmer brings bags of commodities to the cold storage.
- **State**: An `AmadLot` is created with state `STORED`. The bags are assigned to a physical `Room` and optional `Rack`.
- **Database Logs**: Writes to `InventoryLedger` with `movementType: IN`. Updates `Room.currentPackets` and `Rack.currentPackets`.
- **Accounting Posting**:
  - **Storage Rent**: Debit `FARMER_RECEIVABLE` | Credit `STORAGE_RENT_INCOME`
  - **Loading Labour**: Debit `FARMER_RECEIVABLE` | Credit `CONTRACTOR_PAYABLE` (payable to vendor who acts as loading contractor).

### 2. Sauda (Sales Agreement)
- **Action**: Farmer sells a specified amount of stored packets from an `AmadLot` to a vendor (buyer).
- **State**: Creates a `SaudaEntry` with state `OPEN` and `settlementStatus: PENDING`.
- **OTP Protection**: The buyer confirms the agreement using an OTP sent via 2factor.in SMS to their mobile. Upon verification via `consumeVerifiedOtp()`, the matching packets are **reserved** in the database (`amadLot.availablePackets` drops; reserved packets cannot be withdrawn by the farmer).
- **Accounting Posting**:
  - **Advance payment (optional)**: Debit `CASH` / `BANK` | Credit `ADVANCE_FROM_VENDOR`.

### 3. Nikasi (Dispatch / Farmer Withdrawal)
- **Action**: Packets are removed from the warehouse.
  - **Sale Dispatch**: Delivers sauda-reserved packets to the vendor.
  - **Farmer Withdrawal**: Farmer takes back their stored stock.
- **State**: Creates a `NikasiTransaction` with state `DISPATCHED`.
- **Database Logs**: Writes to `InventoryLedger` with `movementType: OUT`. Decreases `Room.currentPackets` and `Rack.currentPackets`.
- **Deduction calculations**: Rent is computed for the time stored (`rentPerPacket`), loading/unloading rates, and sack bag charges (`bardana`).
- **Accounting Posting**:
  - **Unloading Labour**: Debit `FARMER_RECEIVABLE` | Credit `CONTRACTOR_PAYABLE`
  - **Withdrawal rent/sacks**: Debit `FARMER_RECEIVABLE` | Credit `STORAGE_RENT_INCOME` & `BARDANA_RECOVERY`.

### 4. Settlement
- **Action**: Vendor pays the cold storage, and the cold storage nets all outstanding farmer billing charges (rent, labour, sacks, loans) and transfers the remainder to the farmer.
- **State**: Creates `SaudaSettlement`. Updates `SaudaEntry.status` to `CLOSED` and `settlementStatus` to `CLOSED`.
- **Database Logs**: Writes to `InventoryLedger` with `movementType: OUT`.
- **Accounting Posting**:
  - **Vendor receipt**: Debit `CASH` / `BANK` | Credit `VENDOR_RECEIVABLE`.
  - **Settlement adjustment**: Debit `FARMER_PAYABLE` (for gross deal) | Credit `FARMER_RECEIVABLE` (rent/sack deductions) & `LOAN_RECEIVABLE` (loan deductions).
  - **Farmer payment**: Debit `FARMER_PAYABLE` | Credit `CASH` / `BANK`.

---

## 🏛️ Ledger Posting Map

Annsetu features a comprehensive Double-Entry Bookkeeping system implemented in `src/lib/voucherPosting.js`.

| Transaction | Debit Account | Credit Account | Voucher Type |
| :--- | :--- | :--- | :--- |
| **Amad Rent** | Farmer Receivable | Storage Rent Income | `AMAD_RENT` |
| **Amad Loading** | Farmer Receivable | Contractor Payable | `AMAD_LOADING` |
| **Nikasi Sale** | Vendor Receivable | Farmer Payable | `NIKASI_BILL` (or `CASH` if instant) |
| **Nikasi Unloading** | Farmer Receivable | Contractor Payable | `NIKASI_UNLOADING` |
| **Sauda Advance** | Cash / Bank | Advance From Vendor | `SAUDA_ADVANCE` |
| **Inbound Payment** | Cash / Bank | Farmer/Vendor Receivable | `RECEIPT` |
| **Outbound Payment** | Farmer/Vendor Payable | Cash / Bank | `PAYMENT` |
| **Settlement Netting** | Farmer Payable | Farmer Receivable / Loan | `JOURNAL` |

---

## 🌍 Localization Engine (`next-intl`)

Annsetu uses `next-intl` to support localized interfaces for cold storage operators.
- **Locales**: English (`en`), Hindi (`hi`), Hinglish (`hinglish`).
- **Middleware (`src/middleware.ts`)**: Captures requests, detects/attaches locale path segments, and redirects accordingly.
- **Translations (`src/messages/`)**: JSON key-value files for page items, menus, and error messages.
- **Page routing**: Organized under the dynamic locale folder `/src/app/[locale]/(dashboard)`.

---

## 🔒 Security & Privacy Critical Implementations

1. **RBAC Rules**: APIs are guarded using `withAuth(request, [roles])`. Roles: `COMPANY_ADMIN`, `ADMIN`, `MANAGER`, `ACCOUNTANT`, `OPERATOR`, `STAFF`.
2. **PII AES-256-GCM Encryption**: Aadhaar, PAN, and Bank details are encrypted before database insertion using `ENCRYPTION_KEY` and decrypted automatically upon retrieval.
3. **PII Auditing**: Every access to unmasked/masked PII is logged via `src/lib/piiAudit.js`.
4. **OTP Verification**: All critical operations (login, Sauda approval) require OTP via 2factor.in SMS. OTP state is tracked in `VerificationCode` table with token hashing.
5. **Rate Limiting**: API endpoints use in-memory rate limiting via `src/lib/rateLimiter.js` (per-IP, configurable window & max requests).

---

## 📧 Notification System

The notification system in `src/lib/notifications.js` routes messages through:
- **SMS**: `src/lib/sms.js` → 2factor.in API (production) or console output (development).
- **Email**: `src/lib/mail.js` → Multi-provider: SMTP (Hostinger), Resend, or SendGrid based on `MAIL_PROVIDER` env var. Falls back to console in development.

All outbound notifications are logged to the `NotificationLog` database table for audit.

---

## ⏱️ Cron Jobs

| Endpoint | Schedule | Description |
| :--- | :--- | :--- |
| `/api/cron/crop-aging` | Daily | Scans AmadLots for aging stock and triggers alerts |

Cron endpoints require the `CRON_SECRET` header for authentication.
