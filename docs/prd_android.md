# Product Requirements Document (PRD)
## Project: Annsetu Android Mobile Application (Multi-Stakeholder Portal)
### Document Version: 1.0.0
### Date: June 16, 2026

---

## 1. Product Overview & Framework Selection

### 1.1 Objective
The Annsetu Android application is a mobile companion designed to extend the reach of the Annsetu Cold Storage Management Platform. It delivers tailored experiences for Farmers, Vendors, and internal Staff. 

### 1.2 Target Platform & Technical Selection
*   **Operating System**: Android 8.0 (API Level 26) up to Android 14.
*   **Development Framework**: **React Native + Expo**
    *   *Rationale*: Keeps consistency with the existing Next.js / React 19 web codebase, enabling sharing of validation logic, translations, and types.
*   **Local Database**: **WatermelonDB** (or SQLite with SQLCipher)
    *   *Rationale*: Highly performant, reactive database layer for React Native, perfect for handling offline synchronization of thousands of inventory lot records.
*   **UI Framework**: Vanilla React Native StyleSheet + Tailwind (via nativewind) for consistent styling.

---

## 2. User Personas & Screen Mockups

### 2.1 Persona 1: Ramesh (Farmer)
*   **Profile**: 48-year-old potato grower in Uttar Pradesh. Owns 5 acres of land. Semi-literate, prefers Hindi/Hinglish.
*   **User Goal**: Track how many bags of potatoes are currently stored, how much rent is accumulating, and verify when his crops are sold to vendors.
*   **User Journey**:
    1. Opens app, inputs phone number, and receives SMS OTP.
    2. Instantly logs in and sees a dashboard with high-visibility widgets showing total bags stored and current loan balance.
    3. Views active lots and taps on a lot to see its exact room/rack location and weight details.
    4. Receives an alert when a Vendor proposes a Sauda for his crop.

### 2.2 Persona 2: Vikram (Vendor / Buyer)
*   **Profile**: 35-year-old regional trader. Purchases stored crops in bulk and distributes them.
*   **User Goal**: Propose Sauda agreements, check inventory availability, and authorize dispatches securely.
*   **User Journey**:
    1. Logs in via OTP verification.
    2. Views a feed of available Farmer Lots with packet counts and grading.
    3. Proposes a Sauda deal, inputting rate-per-quintal and packets.
    4. Approves the transaction using an OTP challenge.
    5. Monitores dispatches (Nikasi) and checks contractor charges for unloading services.

### 2.3 Persona 3: Sunil (Cold Storage Operator)
*   **Profile**: 28-year-old storage clerk. Walks around concrete chambers, scanning bag tags.
*   **User Goal**: Move bags from rooms to racks, record dispatches, and log crop quality evidence offline.
*   **User Journey**:
    1. Logs in via a persistent 4-digit PIN (so he doesn't need to request OTPs in poor connection zones).
    2. Selects "Intake Room Allocation" and scans a barcode on the Amad lot receipt.
    3. Selects a Room and Rack, updating the physical allocation.
    4. Records a Nikasi dispatch on-the-spot by scanning the lot tag and inputting dispatch vehicle details.
    5. Files a support query for a damaged room cooling unit, recording a voice memo and attaching a photo.

---

## 3. Epics & Functional Features

```mermaid
graph TD
    Epic1[Epic 1: Auth & Routing] --> DynamicRouter[Dynamic Role Router]
    Epic2[Epic 2: Farmer Portal] --> LotView[Lot & Stock View]
    Epic2 --> LedgerStatement[Ledger & Loan Statement]
    Epic3[Epic 3: Vendor Portal] --> SaudaSubmit[Sauda Proposal & Consent]
    Epic3 --> ContractorJob[Contractor Job Logs]
    Epic4[Epic 4: Staff Companion] --> BarcodeScanner[Barcode/QR Scanner]
    Epic4 --> RoomAllocation[Room & Rack Movement]
    Epic4 --> OfflineSync[Offline Intake/Dispatch Logging]
    Epic5[Epic 5: Support & Voice] --> VoiceNotes[Voice Memo & Picture Uploads]
```

### EPIC 1: Authentication, Security & Tenant Context
*   **User Story 1.1**: As any stakeholder, I want to log in using my mobile number and a verified OTP so that I do not have to remember a password.
*   **User Story 1.2**: As a Staff user, I want to set up a 4-digit local PIN after my initial login so that I can access operational screens even when working offline inside the concrete storage rooms.
*   **User Story 1.3**: As a Farmer, I want my sensitive bank account and Aadhaar details to be masked on screen (`XXXX XXXX 5678`) to protect my identity.
*   **User Story 1.4**: As an Admin, I want to view unmasked PII values with one-click, with the app automatically writing a security audit log entry.

### EPIC 2: Farmer Inventory & Financial Portal
*   **User Story 2.1**: As a Farmer, I want to view my active lots, showing their marka (marking), room location, original packets, available packets, and crop grading.
*   **User Story 2.2**: As a Farmer, I want to view a real-time ledger statement showing payments received, accumulated storage rent, loading charges, and outstanding loan balances.
*   **User Story 2.3**: As a Farmer, I want to receive push notifications whenever a new Amad intake is registered under my name or when a Nikasi dispatch occurs.

### EPIC 3: Vendor Transaction & Contractor Portal
*   **User Story 3.1**: As a Vendor, I want to view available storage lots and submit a Sauda (purchase proposal) directly to the cold storage.
*   **User Story 3.2**: As a Vendor, I want to receive a push notification and SMS to authorize a Sauda agreement using an OTP, locking the packets in the warehouse.
*   **User Story 3.3**: As a Vendor acting as a contractor, I want to view my contractor ledger listing loading/unloading service charges payable to me.

### EPIC 4: Staff Warehouse Companion
*   **User Story 4.1**: As a Staff member, I want to use my phone's camera to scan Barcodes / QR codes on lots for rapid room check-in.
*   **User Story 4.2**: As a Staff member, I want to allocate packets to specific Rooms and Racks on my mobile device, with the app displaying the remaining capacity in real-time.
*   **User Story 4.3**: As a Staff member, I want to log a Nikasi dispatch (including vehicle number and driver details) directly from the loading dock.

### EPIC 5: Support & Visual Auditing
*   **User Story 5.1**: As a Staff member, I want to report facility issues (e.g. broken racks, cooling leakage) by uploading a photo and recording a voice memo directly from the chamber.
*   **User Story 5.2**: As a Farmer, I want to submit a ticket to the cold storage administration if I spot discrepancies in my ledger statement.

---

## 4. UI/UX Design Guidelines

### 4.1 Theme & Aesthetics
To wow stakeholders and feel extremely premium, the app will incorporate vibrant colors, smooth micro-animations, and glassmorphism elements where appropriate:
*   **Primary Green**: `#054d1d` (Deep forest green matching web theme).
*   **Accent Orange**: `#e68612` (Vibrant accent for CTA buttons, warnings, and pending states).
*   **Harmonious Accents**: Light green (`#ECFDF5`) for success states and soft red (`#FEF2F2`) for error flags.
*   **Typography**: Using Google Font **Outfit** or **Inter** instead of Android system defaults.
*   **Micro-Animations**: Lottie animations for loading states, success tick marks, and OTP verifications.

### 4.2 Accessibility & Usability (Rural Environment)
*   **Tap Targets**: Minimum button sizes of `48dp x 48dp` to accommodate fingers in dusty/outdoor environments.
*   **Language Toggle**: A persistent language selector button in the header (English, Hindi, Hinglish).
*   **Contrast**: High contrast styling for readability under bright outdoor sunlight.

---

## 5. Offline-First Sync Architecture

Because warehouse walls block cellular data:
1.  **Local Store**: SQLite database (via WatermelonDB) holds local copies of user-profile data, active lots, room listings, and queued pending dispatches.
2.  **Transaction Queues**: Any intake or dispatch recorded offline is written to an outbound local transaction queue.
3.  **Sync Trigger**: A background job monitors connectivity. When a network connection is detected, the app uploads queued transactions using an idempotent API (sending `transactionUuid` to prevent double-processing).
4.  **Conflicts**: In case of conflicts (e.g., trying to dispatch a lot that was already dispatched by another operator), the server's state reigns supreme, and the app prompts the operator with a resolution dialog.

---

## 6. Push Notifications Triggers

| Trigger Event | Recipient | Notification Channel | Payload / Body |
| :--- | :--- | :--- | :--- |
| **New Amad Created** | Farmer | FCM Push + SMS | "New Intake registered! Lot: {marka}, Bags: {packets}. Room: {room}." |
| **Sauda Proposal** | Vendor | FCM Push + SMS | "New Sauda Proposed. Please verify and input OTP to lock {packets} bags." |
| **Nikasi Dispatch** | Farmer & Vendor | FCM Push | "Dispatch Complete! {packets} bags of Lot {marka} have left the cold storage." |
| **Settlement Paid** | Farmer | FCM Push | "Payout Processed! Rs. {amount} transferred to your bank account." |
| **Critical Temp Alert** | Staff (Admin/Manager) | FCM Push | "Alert! Room {room} temperature is {temp}°C (Threshold exceeded)." |
