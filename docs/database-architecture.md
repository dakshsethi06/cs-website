# Annsetu Database Architecture

This document describes the database model, schema definitions, and table relationships defined in [schema.prisma](file:///c:/Users/Lenovo/Annsetu/AnnSetu-master/AnnSetu-master/prisma/schema.prisma).

---

## 🏗️ Relational Topology & Tenancy

All business entities are partitioned by the tenant root model, `ColdStorageOnboarding`. Cross-tenant data leakage is prevented at the application layer by filtering all queries with `coldStorageId`.

```text
ColdStorageOnboarding (Tenant Root)
 ├── User (Staff / Admin users)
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

---

## 📊 Core Data Models

The schema contains **28 models** partitioned into five functional zones:

### 1. Multi-Tenant Core
- **`ColdStorageOnboarding`**: The tenant profile. Contains storage limits, code, and approval statuses (`PENDING`, `APPROVED`, `REJECTED`, `DEACTIVATED`).
- **`User`**: System logins with role configurations (`COMPANY_ADMIN`, `ADMIN`, `MANAGER`, `ACCOUNTANT`, `OPERATOR`, `STAFF`).
- **`Employee`**: Scoped staff directory with salary and position attributes.

### 2. Master Storage & Layout
- **`Room`**: Physical warehouse rooms. Contains `capacityPackets` and `currentPackets` (total stored bags).
- **`Rack`**: Physical storage racks inside a Room. Handles localized capacity counts.
- **`Farmer`**: Farmer data including category, acreage, and credit parameters.
- **`Vendor`**: Buyer/contractor data. Distinguishes between standard trade buyers and labour contractors.
- **`FarmerBankAccount` / `VendorBankAccount`**: Bank detail records.

### 3. Inventory Transactions
- **`AmadLot`**: Represents a single stock loading/intake. Tracks total packets and `availablePackets` in the database, with `saudaReservedPackets` dynamically calculated by the API.
- **`NikasiTransaction`**: Dispatch transactions. Modes: `SALE_DISPATCH` (shipping to buyer) or `FARMER_WITHDRAWAL` (returning to farmer).
- **`InventoryLedger`**: Audit trail mapping all physical movements (`IN`, `OUT`, `TRANSFER`, `ADJUSTMENT`).
- **`BardanaEntry`**: Log tracking sack bags distribution (`INWARD`, `OUTWARD`, `RETURN`, `PURCHASE`).

### 4. Billing & Ledger Accounting
- **`BillingEntry`**: Invoices representing service charges. Types: `RENT`, `LOADING`, `UNLOADING`, `BARDANA`, `COMMISSION`, `TRANSPORT`, `OTHER`.
- **`Payment`**: Audit logs of inbound and outbound transactions. Statuses: `PENDING`, `PARTIAL`, `PAID`, `CANCELLED`.
- **`SaudaSettlement`**: Net payout calculations for trades (vendor receipts minus rent, sacks, and loan deductions).
- **`Voucher`**: Accounting double-entry voucher envelopes.
- **`VoucherLine`**: Individual debit/credit lines posted to accounts.
- **`LedgerAccount`**: Chart of accounts including asset, liability, income, and expense natures.

### 5. Settings, Verification & Support
- **`FacilitySetting`**: Parameters for storage limits and unit weights.
- **`BillingSetting`**: Standard rent rates, late fees, and service charges.
- **`AlertSetting`**: Operational alerts (temperature thresholds, overdue limits).
- **`VerificationCode`**: State tracking for mobile OTP verifications (2factor.in).
- **`NotificationLog`**: Outbound SMS/Email delivery audit log.
- **`SupportTicket`**: In-app support request tickets with status tracking and file attachments.
