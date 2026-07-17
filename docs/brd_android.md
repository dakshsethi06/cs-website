# Business Requirements Document (BRD)
## Project: Annsetu Android Mobile Application (Multi-Stakeholder Portal)
### Document Version: 1.0.0
### Date: June 16, 2026

---

## 1. Executive Summary

### 1.1 Project Background
Annsetu is a smart, multi-tenant Cold Storage Management Platform designed to streamline agricultural storage operations in India. Traditionally, cold storage warehouses operate using manual registers and verbal agreements. This paper-based approach leads to lack of transparency, disputes regarding weights or packet counts, delayed payouts for farmers, and audit discrepancies in accounting.

The existing Annsetu web platform provides a robust backend and desktop portal for cold storage operators. However, because operations take place in warehouse rooms with low connectivity, and because farmers and buyers are decentralized, a dedicated **Android mobile application** is required to bring mobility, real-time tracking, and verified consent directly to the stakeholders in the field.

### 1.2 Purpose of this Document
This Business Requirements Document (BRD) outlines the high-level business objectives, stakeholder needs, in-scope requirements, key workflows, and success metrics for the Annsetu Android mobile application. It serves as a guide for product management, development, and QA teams.

---

## 2. Business Objectives & Value Proposition

### 2.1 Core Problem Statement
1. **Information Asymmetry**: Farmers often do not know the exact real-time balance of their stored stock (Amad Lots) or the status of their sales (Sauda) without visiting the facility.
2. **Operational Bottlenecks**: Cold storage staff cannot easily carry desktop terminals inside warehouse chambers, creating delays in room/rack allocation and physical dispatches.
3. **Transaction Disputes**: Sauda agreements (sales from farmers to vendors) and dispatches (Nikasi) are prone to fraud if not authenticated using digital signatures or OTPs.
4. **Delayed Settlements**: Deducting loans, rent, sack bag charges (Bardana), and loading fees involves manual calculations, delaying payouts to farmers.

### 2.2 Business Vision & Goals
The Annsetu Android App aims to create a **unified, transparent, and mobile-first ecosystem** connecting three core stakeholders:
*   **Cold Storage Operators & Staff** (Intake, dispatches, audits)
*   **Farmers** (Produce owners)
*   **Vendors / Buyers** (Buyers of stored commodities & labour contractors)

```mermaid
flowchart TD
    subgraph App ["Annsetu Android App"]
        direction TB
        F[Farmer Portal]
        V[Vendor Portal]
        S[Staff Portal]
    end
    
    subgraph Platform ["Annsetu Cloud Platform"]
        DB[(PostgreSQL DB)]
        API[Next.js Core API]
        SMS[2factor.in SMS Gate]
    end

    F <-->|Real-time Stock & Payouts| API
    V <-->|Sauda Proposals & OTP Consent| API
    S <-->|Room Allocations & Dispatches| API
    API <--> DB
    API -->|OTP & Alerts| SMS
```

### 2.3 Key Success Metrics (KPIs)
*   **Farmer Adoption**: >80% active participation of registered farmers on the app within the first harvesting season.
*   **Sauda Settlement Time**: Reduce the average settlement cycle from 7 days to under 24 hours.
*   **Dispute Reduction**: 95% reduction in stock discrepancy complaints through real-time notifications and OTP-authorized dispatches.
*   **Operational Efficiency**: 30% faster room/rack updates by field staff using their mobile companion app.

---

## 3. Stakeholder Profiles & Core Needs

| Stakeholder Role | Description | Core Pain Points | Key App Requirements |
| :--- | :--- | :--- | :--- |
| **Farmer (Owner of Produce)** | Small-scale and commercial agricultural producers storing potatoes, grains, etc. | * Lack of real-time inventory visibility.<br>* Delayed payment notifications.<br>* Complex ledger statement queries. | * View stored lots, packet counts, and room allocations.<br>* Check Sauda deals and verify transactions.<br>* View ledger statements and outstanding loans.<br>* Hindi & Hinglish interface support. |
| **Vendor (Buyer / Contractor)** | Wholesalers, retail buyers, or contractors supplying labour for loading/unloading. | * Manual verbal agreements lead to disputes.<br>* Inability to verify stock quality/quantity remotely.<br>* Slow settlement processes. | * Propose and authorize Sauda agreements.<br>* OTP-based consent for dispatches (Nikasi).<br>* Track contractor ledger balances and service payouts.<br>* Verify dispatches in real-time. |
| **Cold Storage Staff (Operator/Manager)** | Operators, supervisors, and managers executing physical actions inside the warehouse. | * Hard to log warehouse inventory movement in real-time.<br>* Inefficient room-rack allocation.<br>* Inability to audit rooms on-the-go. | * Scanner interface for lot numbers / barcodes.<br>* Real-time room/rack capacity updates.<br>* Quick dispatch (Nikasi) logging.<br>* Emergency support contact and voice memo logging. |

---

## 4. Key Business Workflows

### 4.1 Multi-Tenant Isolation Rule
> [!IMPORTANT]
> All users must be bound to their respective `coldStorageId` (Tenant Root). Multi-tenant partitioning must be enforced on the mobile app's local SQLite/WatermelonDB storage and API endpoints to prevent cross-tenant data leakage.

### 4.2 Sauda (Sales Agreement) Verification Flow
To secure transactions, a Sauda (sale from farmer to vendor) must be verified through mobile-based OTP verification:
1. **Proposal**: Cold storage staff or a Vendor proposes a Sauda (e.g., buying 100 bags from Farmer A's Lot).
2. **OTP Trigger**: An OTP is dispatched to the Vendor's registered mobile number using 2factor.in SMS.
3. **Approval**: Once verified, the packets are marked **reserved** in the database (`amadLot.availablePackets` drops; these packets cannot be withdrawn by the farmer).
4. **Settlement**: Upon delivery, the vendor pays the cold storage, expenses are deducted, and net proceeds are paid to the Farmer.

```mermaid
sequenceDiagram
    autonumber
    actor Farmer
    actor Vendor
    actor Staff
    participant App as Android App
    participant API as Backend API
    
    Staff->>App: Propose Sauda (Farmer Lot to Vendor)
    App->>API: POST /api/sauda
    API->>Vendor: Send OTP (2factor.in SMS)
    Vendor->>App: Input OTP to Approve
    App->>API: POST /api/verification/confirm
    API-->>App: Sauda Approved & Reserved
    API-->>Farmer: Notification (Bags Sold)
```

### 4.3 Outbound Dispatch (Nikasi) Flow
1. **Initiation**: Buyer/Vendor or Farmer requests stock dispatch.
2. **Verification**: Staff verifies the lot barcode and allocations using the Android camera scanner.
3. **Accounting Posting**: System automatically debits `Farmer Receivable` and credits `Storage Rent Income` and `Bardana Recovery` based on storage duration and sack rates.
4. **Approval Consent**: OTP verification is triggered if a sale-dispatch is executed.
5. **Physical Exit**: Stock leaves, updating `Room.currentPackets` and `Rack.currentPackets` instantly.

---

## 5. Scope of Requirements

### 5.1 In-Scope
1. **Single App with Role Routing**: A single APK that dynamically loads the appropriate interface (Farmer, Vendor, or Staff) based on user credentials.
2. **OTP-Based Authentication**: Secure authentication via phone number + OTP (no complex passwords for farmers/vendors). Operators can use PIN authentication for quick access.
3. **Push Notifications**: Real-time push notifications (via Firebase Cloud Messaging) for events like:
    *   Amad (Intake) successful.
    *   Sauda Proposed / Approved.
    *   Nikasi (Dispatch) completed.
    *   Payment / Settlement processed.
4. **Offline Capability (Offline First)**: Since cold storage chambers are concrete structures with poor connectivity, staff must be able to log inventory actions offline, which sync when connection resumes.
5. **Multilingual Interface**: Full translation support for English, Hindi, and Hinglish.

### 5.2 Out-of-Scope (Phase 2 / Future Releases)
1. **Direct UPI Payment Gateways**: In-app digital payment gateway (UPI/Netbanking) will not be supported in Phase 1. Transactions must be logged manually as Cash/Bank entries.
2. **IoT Sensors Integration**: Automated temperature and humidity logging via app bluetooth/WiFi.
3. **GPS Tracking for Delivery Vehicles**: Tracking vendor dispatch trucks in real-time.

---

## 6. Regulatory & Security Requirements

### 6.1 PII Protection & Auditing
> [!WARNING]
> Farmers' and Vendors' PII (Aadhaar numbers, PAN cards, and Bank details) are highly sensitive. 
> * Data must be encrypted in transit using SSL Pinning.
> * PII data must be masked on mobile screens (e.g., `XXXX XXXX 1234`) unless the logged-in user is a verified Admin.
> * Any unmasked PII view event must trigger an audit log entry locally and on the server.

### 6.2 Data Synchronization Integrity
*   Local database on the device must be encrypted using SQLCipher.
*   Data sync must use transactional state tracking to avoid double-posting vouchers or double-deducting inventory during network interruptions.

---

## 7. Assumptions & Dependencies
*   **Assumptions**:
    *   Farmers and Vendors have access to an Android smartphone with at least Android 8.0.
    *   Users have active SIM cards to receive OTP SMS alerts.
*   **Dependencies**:
    *   2factor.in SMS APIs must maintain 99.9% delivery uptime.
    *   Next.js web application server must expose stable REST endpoints for mobile client integration.
