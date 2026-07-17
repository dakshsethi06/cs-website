# Software Requirements Specification (SRS)
## Project: Annsetu Android Mobile Application (Multi-Stakeholder Portal)
### Document Version: 1.0.0
### Date: June 16, 2026

---

## 1. Introduction

### 1.1 Purpose
This document provides a detailed Software Requirements Specification (SRS) for the Annsetu Android Mobile Application. It defines the functional and non-functional requirements, external interfaces, system architecture, database synchronization rules, and security protocols required to build and deploy the app.

### 1.2 System Overview
The Annsetu Android App is a client application designed to interface with the Annsetu core Next.js backend and PostgreSQL database. The application must support three distinct portals:
1.  **Farmer Portal**: Allows farmers to track inventory (Amad), dispatches (Nikasi), and financial statements.
2.  **Vendor Portal**: Enables buyers to purchase crops, verify dispatches, and check contractor invoices.
3.  **Staff Portal**: A warehouse utility for scanning, physical space assignment (Room/Rack), and logging dispatches.

---

## 2. System Architecture & External Interfaces

```mermaid
flowchart LR
    subgraph Mobile ["Android Client (React Native / Expo)"]
        UI[React Navigation Views]
        LocalDB[(SQLCipher Encrypted SQLite)]
        SyncEngine[WatermelonDB Sync Client]
        Scanner[Expo Camera API]
    end

    subgraph Backend ["Annsetu Next.js Application"]
        API[REST API Endpoints]
        Auth[NextAuth / JWT Session Handler]
        DomainLib[Double-Entry & Encryption Libs]
    end

    subgraph Data ["Data & Notification Gateway"]
        DB[(PostgreSQL Database)]
        SMSGateway[2factor.in SMS API]
        FCM[Firebase Cloud Messaging]
    end

    UI --> LocalDB
    SyncEngine <-->|HTTPS REST + JWT| API
    Scanner -.->|Scan Receipt Barcode| UI
    API <--> DB
    API -->|Outbound Notifications| FCM
    API -->|OTP SMS Verification| SMSGateway
```

### 2.1 User Interfaces
*   The application UI will be responsive, built with React Native component styles, and designed using an HSL-themed forest green and orange palette matching the Annsetu Web system.
*   Localization will dynamically swap UI strings based on the device's default locale or user preference (`en`, `hi`, `hinglish`).

### 2.2 Hardware Interfaces
*   **Camera Interface**: Used by the Staff Portal for scanning QR/barcodes on intake receipts and warehouse bin locations.
*   **Audio Input (Microphone)**: Used by the Support subsystem to record audio notes/voice memos for facility support requests.
*   **Storage Access**: Used to select visual evidence (images) for upload.

### 2.3 Software & Communication Interfaces
*   **Secure API Requests**: Communication must take place over HTTPS via TLS 1.3 with SSL Pinning.
*   **Push Notifications**: Integrated with Firebase Cloud Messaging (FCM) SDK.
*   **Device Encrypted Storage**: Secure tokens (JWTs) must be stored in Android's `EncryptedSharedPreferences`.

---

## 3. Functional Requirements

### 3.1 FR-1: Authentication & Dynamic Router
*   **FR-1.1 Mobile Login**: The application must validate input phone numbers and call the backend OTP trigger endpoint:
    *   `POST /api/verification/request` with parameters `{ phone, purpose: "LOGIN" }`.
*   **FR-1.2 OTP Verification**: The client must submit the received OTP to `/api/verification/confirm`. Upon success, the server returns a JWT.
*   **FR-1.3 Secure Storage**: The JWT must be saved in Android's KeyStore-backed secure storage.
*   **FR-1.4 Local PIN Setup**: For Staff users, the app must request a 4-digit PIN stored locally via cryptographic hash. Subsequent logins inside warehouse rooms with zero signal will bypass network authentication using this PIN.
*   **FR-1.5 Dynamic Role Routing**: Upon token validation, the app must read the user's role:
    *   If role in `[COMPANY_ADMIN, ADMIN, MANAGER, ACCOUNTANT, OPERATOR, STAFF]`, route to the **Staff Portal**.
    *   If user maps to a `Farmer` profile, route to the **Farmer Portal**.
    *   If user maps to a `Vendor` profile, route to the **Vendor Portal**.

### 3.2 FR-2: Farmer Inventory & Ledger Viewer
*   **FR-2.1 Inventory Overview**: The app must query the local database to show a list of active `AmadLot` records containing:
    *   Marka (marking ID).
    *   Room and Rack location.
    *   Original Bags Stored vs. Available Bags.
*   **FR-2.2 Financial Ledger**: The app must render a scrollable Double-Entry Statement showing:
    *   Debits: Storage Rent, Loading/Unloading charges, Bardana costs.
    *   Credits: Payments made by buyers, cash receipts.
    *   Net Balance: Total outstanding dues or credit limits.
*   **FR-2.3 Loan Tracking**: Display interest rate, principal loan amount, and accumulated interest on loans.

### 3.3 FR-3: Vendor Sauda Consent Engine
*   **FR-3.1 Sauda Submission**: Vendors can browse available lots and propose a purchase by submitting:
    *   `Lot ID`, `Farmer ID`, `Requested Packets`, `Rate per Quintal`, `Gross Amount`, `Advance Paid`.
*   **FR-3.2 OTP Approval Challenge**: 
    *   To finalize the transaction, the vendor must confirm using 2factor.in SMS OTP.
    *   The app submits the code to backend endpoint `/api/verification/confirm` with `purpose: "SAUDA_APPROVAL"`.
    *   Upon successful validation, the backend locks the matching packets, updating `amadLot.availablePackets` in a single ACID transaction.

### 3.4 FR-4: Staff Scanner & Warehouse Allocator
*   **FR-4.1 Scanner Engine**: Integration of `expo-camera` (or native Android CameraX) to read 1D barcodes and QR codes containing `amadLot.amadNumber` or `room.code`.
*   **FR-4.2 Space Allocation**: Operator scans receipt -> app displays current room layout -> operator taps target room and rack -> app updates physical allocation via `PATCH /api/amad/{lotId}/allocate`.
*   **FR-4.3 Quick Dispatch (Nikasi)**: Operator logs physical exit of bags by entering dispatch type (`SALE_DISPATCH` or `FARMER_WITHDRAWAL`), packets count, and transport vehicle details.

### 3.5 FR-5: Offline Data Synchronization (Staff Portal)
> [!IMPORTANT]
> Because operators work in zero-signal chambers, the Staff Portal must function offline.
*   **FR-5.1 Local Writes**: Any inventory movement or dispatch logged offline must be saved to a local WatermelonDB instance and flagged as `synced: false`.
*   **FR-5.2 Sync Client Protocol**: When internet connectivity is restored:
    1.  App fetches remote changes since the last sync timestamp.
    2.  App pushes local transactions (marked with a unique `UUID` to prevent double-posting).
    3.  Server performs database validation and updates state.
*   **FR-5.3 Idempotency**: The Next.js API must use the transaction `UUID` to check if a voucher or ledger entry was already posted, returning the original response if a duplicate request occurs due to network retries.

### 3.6 FR-6: Support & Multimedia Upload
*   **FR-6.1 Support Request creation**: Staff and Farmers can submit tickets with:
    *   Subject dropdown, Detailed description.
    *   Up to 3 visual evidence photos.
    *   An audio memo (up to 60 seconds) captured via `react-native-audio-recorder`.
*   **FR-6.2 Upload Queue**: Media files must be compressed (JPEG for images, WebM/AAC for audio) and uploaded via multipart/form-data.

---

## 4. Non-Functional Requirements (NFRs)

### 4.1 Security & PII Protection
*   **Aadhaar & Bank Detail Encryption**: All sensitive PII must be encrypted client-side or masked on all views unless viewed by a user with the `ADMIN` role. Unmasking actions must trigger a log post to `/api/pii-audit`.
*   **Local DB Encryption**: The SQLite database on the device must be encrypted using 256-bit AES via SQLCipher.
*   **Root Detection**: The app must refuse to run on rooted Android devices or emulators containing debugging privileges in production build configurations.

### 4.2 Performance & Responsiveness
*   **Launch Time**: Cold start time of the app must be under 2.0 seconds on standard Android devices (e.g. Snapdragon 680 / 4GB RAM).
*   **Frame Rate**: All list scrolling and dashboard view transitions must maintain a smooth 60fps frame rate.
*   **Data Footprint**: Offline database size must not exceed 100MB under normal operating conditions (holding records for up to 5000 lots).

### 4.3 Reliability & Availability
*   **Uptime**: The mobile sync capability depends on the backend, which must target 99.9% uptime.
*   **Data Integrity**: If a device crashes during a synchronization session, the app must roll back the batch transaction locally, preserving consistent inventory counts.
*   **Battery Consumption**: The camera scanner and background sync routines must enter low-power sleep states when the app is minimized or the device screen is off.
