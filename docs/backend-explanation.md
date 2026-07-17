# Annsetu Backend Architecture & Database Reference Guide
*A comprehensive guide for the Android mobile application development team*

---

## 🏗️ 1. Architectural Topology & Overview

The Annsetu backend is built as a modular monolith using **Next.js** (App Router) and deployed on **AWS App Runner**. It connects to a **Supabase PostgreSQL** database and interfaces with external notification and SMS services.

### 🌐 System Architecture Flow
```mermaid
flowchart TD
    subgraph MobileApp ["Android Client (React Native + Expo)"]
        UI[React Navigation Views]
        LocalDB[(SQLCipher Encrypted SQLite)]
        SyncEngine[WatermelonDB Sync Client]
        Scanner[Expo Camera API]
    end

    subgraph Backend ["Next.js Server (AWS App Runner)"]
        Locales[next-intl Locale Router]
        Proxy[Edge proxy.js Authentication]
        Endpoints[API Route Handlers: src/app/api]
        Domain[Domain Business Libraries: src/lib]
    end

    subgraph DataServices ["Data & Gateway Services"]
        DB[(Supabase PostgreSQL\nPort 6543 Pooler / Port 5432 Direct)]
        SMS[2factor.in SMS Gateway]
        Email[Hostinger SMTP]
        FCM[Firebase Cloud Messaging]
    end

    SyncEngine <-->|HTTPS REST + JWT| Locales
    Locales --> Proxy
    Proxy --> Endpoints
    Endpoints --> Domain
    Domain --> DB
    Domain --> SMS
    Domain --> Email
    Domain --> FCM
```

### 🔐 Route Guard & Header Injection
All requests to the backend API pass through a localization middleware (`src/middleware.ts`) and an edge proxy (`src/proxy.js`). 
1. **Authentication Verification**: Validates the `NextAuth` JWT session cookie or bearer token.
2. **Header Injection**: If authenticated, the proxy extracts user metadata and injects three headers downstream:
   - `x-user-id`: The unique ID of the logging operator, farmer, or vendor.
   - `x-user-role`: The user's role (e.g. `COMPANY_ADMIN`, `ADMIN`, `MANAGER`, `OPERATOR`, `STAFF`).
   - `x-cold-storage-id`: The active tenant/cold storage facility ID.
3. **API Level Guard (`withAuth()`)**: Backend controllers check these headers to verify authorization limits and restrict query ranges.

---

## 🗄️ 2. Database Design & Relational Topology

All business data is partitioned by the tenant root model, `ColdStorageOnboarding`. The database consists of 28 models mapped via **Prisma ORM**. Below is the relational structure showing how tables link to the tenant root:

```text
ColdStorageOnboarding (Tenant Root)
 ├── User (Logins & Roles)
 ├── Employee (Personnel directory)
 ├── Room ──> Rack (Physical slots)
 ├── Farmer ──> FarmerBankAccount (Customer details)
 ├── Vendor ──> VendorBankAccount (Contractors / Buyers)
 ├── AmadLot (Storage intake records)
 ├── SaudaEntry (Sales deals)
 ├── NikasiTransaction (Dispatch logs)
 ├── InventoryLedger (Movement history: IN/OUT)
 ├── BardanaEntry (Sack bag transactions)
 ├── BillingEntry (Generated invoices)
 ├── Payment (Cash flow logs)
 ├── SaudaSettlement (Trade payout calculations)
 ├── LedgerAccount (Chart of accounts)
 ├── SupportTicket (In-app support requests)
 └── Voucher ──> VoucherLine (Accounting records)
```

### 🔑 Critical Tables for the Android App

#### A. Master Data Tables
*   [Farmer](file:///c:/Users/Lenovo/Annsetu/AnnSetu-master/AnnSetu-master/prisma/schema.prisma#L284-L334): Holds the profile of the farmer, alt phone numbers, address, categories, land acreage, interest rates for loans, and credit parameters. Unique constraints: `(coldStorageId, phone)` and `(coldStorageId, accountNumber)`.
*   [Vendor](file:///c:/Users/Lenovo/Annsetu/AnnSetu-master/AnnSetu-master/prisma/schema.prisma#L336-L382): Profile of traders (buyers) or labour contractors. Unique constraints: `(coldStorageId, phone)` and `(coldStorageId, vendorCode)`.
*   [Room](file:///c:/Users/Lenovo/Annsetu/AnnSetu-master/AnnSetu-master/prisma/schema.prisma#L412-L430) & [Rack](file:///c:/Users/Lenovo/Annsetu/AnnSetu-master/AnnSetu-master/prisma/schema.prisma#L432-L445): Physical layout records inside the storage facilities.

#### B. Inventory & Transactional Tables
*   [AmadLot](file:///c:/Users/Lenovo/Annsetu/AnnSetu-master/AnnSetu-master/prisma/schema.prisma#L447-L496): Represents a load of crop inventory brought in by a farmer. Tracks the total packets, `availablePackets` (packets not yet sold or withdrawn), and their physical location (`roomId`, `rackId`).
*   [SaudaEntry](file:///c:/Users/Lenovo/Annsetu/AnnSetu-master/AnnSetu-master/prisma/schema.prisma#L498-L543): Sales agreements between a Farmer, a Vendor, and the Cold Storage. Tracks negotiated rate per quintal, total bags, advance paid, and settlement terms.
*   [NikasiTransaction](file:///c:/Users/Lenovo/Annsetu/AnnSetu-master/AnnSetu-master/prisma/schema.prisma#L545-L586): Dispatch records. Marks inventory leaving the facility. `dispatchMode` can be `SALE_DISPATCH` (to a vendor) or `FARMER_WITHDRAWAL` (returned to the farmer).
*   [InventoryLedger](file:///c:/Users/Lenovo/Annsetu/AnnSetu-master/AnnSetu-master/prisma/schema.prisma#L588-L611): Physical inventory audits logging every single bag addition, removal, transfer, or correction.

#### C. Financial Tables
*   [BillingEntry](file:///c:/Users/Lenovo/Annsetu/AnnSetu-master/AnnSetu-master/prisma/schema.prisma#L651-L683): Service charge logs (rent, loading, unloading, bardana/sacks, transport, commission).
*   [Payment](file:///c:/Users/Lenovo/Annsetu/AnnSetu-master/AnnSetu-master/prisma/schema.prisma#L685-L712): Cash flow records. Direction: `INBOUND` (receipt from farmer/vendor) or `OUTBOUND` (disbursement to farmer/vendor).
*   [Voucher](file:///c:/Users/Lenovo/Annsetu/AnnSetu-master/AnnSetu-master/prisma/schema.prisma#L760-L785) & [VoucherLine](file:///c:/Users/Lenovo/Annsetu/AnnSetu-master/AnnSetu-master/prisma/schema.prisma#L787-L800): Standard double-entry ledger bookkeeping envelopes and rows mapping debits/credits to custom charts of accounts.

---

## ⚙️ 3. Key Backend Subsystems & Business Logic

### 📲 A. OTP Verification Engine (`src/lib/verification.js`)
All authentications and sensitive approvals are protected by mobile OTP validations routed through the **2factor.in** SMS gateway API.

1.  **Request Flow** (`POST /api/verification/request`):
    - Client sends `phone` and `purpose` (e.g. `LOGIN`, `SAUDA_APPROVAL`, `NIKASI_APPROVAL`).
    - The backend triggers an SMS request to the 2factor.in API.
    - 2factor returns a `sessionId`.
    - The backend inserts a record into the `VerificationCode` table, setting `codeHash` as `2FACTOR_AUTOGEN:sessionId`, saving any relevant metadata payload, and generating an `expiresAt` window (default: 5 minutes).
2.  **Confirm Flow** (`POST /api/verification/confirm`):
    - The client sends the user-entered OTP code along with the `verificationId`.
    - The backend queries the `VerificationCode` table and verifies the OTP by querying 2factor.in with the session ID.
    - If verified, the backend generates a random `verificationToken` (UUID), updates the DB record with `verifiedAt`, and returns the `verificationToken` to the client.
3.  **Consume Flow**:
    - When executing the actual transaction (e.g., creating a Sauda), the client submits the `verificationToken`.
    - The backend calls `consumeVerifiedOtp()` inside a database transaction (`tx`), checking that the token matches the requested phone/purpose, is not expired, and has not yet been marked `consumedAt`.

### 🧮 B. Double-Entry Voucher Posting (`src/lib/voucherPosting.js`)
To maintain accounting integrity, every transaction registers matching financial journals automatically. This ensures real-time ledger statements for farmers and vendors:

*   **Amad Intake Rent Booking**: Debit `FARMER_RECEIVABLE` | Credit `STORAGE_RENT_INCOME`
*   **Amad Loading Labour Booking**: Debit `FARMER_RECEIVABLE` | Credit `CONTRACTOR_PAYABLE` (Vendor ID)
*   **Nikasi Sale Dispatch**: Debit `VENDOR_RECEIVABLE` | Credit `FARMER_PAYABLE`
*   **Nikasi Unloading Labour Booking**: Debit `FARMER_RECEIVABLE` | Credit `CONTRACTOR_PAYABLE` (Vendor ID)
*   **Sauda Advance Booking**: Debit `CASH` | Credit `ADVANCE_FROM_VENDOR`
*   **Sauda Settlement**: Automatically deducts rent, bardana, and loan balances from the Vendor payment, settling the remaining net amount directly to the Farmer's account.

### 🔒 C. Personal Identifiable Information (PII) Masking (`src/lib/encryption.js`)
*   **Encryption**: Aadhaar numbers, PAN cards, and Bank Accounts are encrypted using `AES-256-GCM` prior to database insertion.
*   **Decryption & Masking**: Endpoints fetch the decrypted data but mask it (e.g., `XXXX XXXX 1234`) before sending it in the JSON response.
*   **Unmasking & Auditing**: Only users with the `ADMIN` role can request unmasked values. Doing so calls `logPiiAccess()` inside `src/lib/piiAudit.js` which registers an audit entry in the database.

### 🧹 D. Inventory Reconciliation (`src/lib/inventoryReconciliation.js`)
If network discrepancies or app crashes occur, physical inventory counts (`Room.currentPackets`, `Rack.currentPackets`, `AmadLot.availablePackets`) might drift. The reconciliation engine runs an audit loop that replays the physical `InventoryLedger` from the beginning of time to reset layout statistics to their correct values.

---

## 📱 4. Android Client Integration Specifications

### 🪵 A. Role-Based App Routing
Once the mobile app validates the OTP and secures the Next.js JWT token, it should inspect the user profile:
*   If the user has a staff role (`STAFF`, `OPERATOR`, `ACCOUNTANT`, `MANAGER`, `ADMIN`), route them to the **Staff Portal**.
*   If the user matches a record in the `Farmer` table, route them to the **Farmer Portal**.
*   If the user matches a record in the `Vendor` table, route them to the **Vendor Portal**.

### 📶 B. Offline-First Synchronization Protocol (Staff Portal)
Because warehouse concrete walls block cellular signals, operators must be able to log allocations and dispatches offline.

1.  **Local SQLite Cache**: The mobile client should run WatermelonDB or SQLite (SQLCipher-encrypted) to cache active lots, room details, and queue offline actions.
2.  **Idempotency Header & UUIDs**:
    - Every transaction created on the Android client (e.g. an offline Nikasi dispatch) must receive a client-generated **UUID** (e.g. `transactionUuid` or standard `id`).
    - When synchronization resumes, the mobile client pushes this UUID inside the payload to Next.js API endpoints.
    - The backend checks if a Voucher or transaction with that UUID has already been created. If yes, it skips posting and returns the original transaction details. This prevents double-posting of payments or inventory dispatches.
3.  **Synchronization Cycle**:
    - **Step 1 (Pull)**: Client fetches incremental changes from `/api/inventory` since the `lastSyncedTimestamp`.
    - **Step 2 (Resolve)**: Client merges changes. If conflicts arise (e.g. two operators dispatching the same bags), the remote server state takes precedence.
    - **Step 3 (Push)**: Client pushes local queues to `/api/maintenance/sync` inside a batch transaction.

### 🔔 C. Push Notification Trigger Schemes
The Next.js backend incorporates FCM triggers. Android developers must register listeners for these channels:

| Event | Trigger Condition | Notification Type | Sample Payload |
| :--- | :--- | :--- | :--- |
| **Intake (Amad)** | New `AmadLot` saved | Push to Farmer | `{"title": "Intake Registered", "body": "Lot: {marka}, Bags: {packets}. Room: {room}"}` |
| **Deal (Sauda)** | Vendor proposes agreement | Push to Farmer & Vendor | `{"title": "New Sauda Proposal", "body": "Rate: Rs.{rate}/Qtl. Verify OTP to confirm."}` |
| **Dispatch (Nikasi)** | `NikasiTransaction` logged | Push to Farmer & Vendor | `{"title": "Dispatch Complete", "body": "{packets} bags of Lot {marka} have departed."}` |
| **Critical Temp** | Temperature threshold breached | Push to Staff Portal | `{"title": "Critical Temp Alert", "body": "Room {room} is at {temp}°C!"}` |

---

## 🛠️ 5. Next.js API Endpoint Map (Endpoints to Target)

For the Android client implementation, integrate with these Next.js API endpoints:

| Endpoint | Method | Purpose | Authentication |
| :--- | :--- | :--- | :--- |
| `/api/verification/request` | `POST` | Request an OTP (purpose: `LOGIN`, `SAUDA_APPROVAL`, etc.) | None |
| `/api/verification/confirm` | `POST` | Confirm OTP, returns JWT for logins or a verificationToken | None |
| `/api/farmers` | `GET` / `POST` | CRUD for farmer profiles, requires consent | JWT Session |
| `/api/amad` | `GET` | Retrieve lots (Amad) filtered by tenant (`coldStorageId`) | JWT Session |
| `/api/amad/{lotId}/allocate` | `PATCH` | Staff room/rack allocation updates | JWT Session |
| `/api/sauda` | `POST` | Propose Sauda agreements, requires verified OTP token | JWT Session |
| `/api/nikasi` | `POST` | Log dispatch (Sale or Withdrawal) | JWT Session |
| `/api/reports` | `GET` | Export double-entry statements and ledger summaries | JWT Session |
| `/api/support` | `POST` | Submit Support Ticket (multipart/form-data with images/audio) | JWT Session |
