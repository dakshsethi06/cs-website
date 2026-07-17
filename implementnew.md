Product Requirements Document (PRD)
Product: Annsetu Cold Storage Admin Dashboard Feature: Modern Transaction Timeline System Document Version: 1.0 Status: Approved for Development
1. Executive Summary
The objective of this feature is to replace the traditional voucher-entry interface with a modern, chronological transaction-based experience. Inspired by digital payment applications (e.g., PhonePe, Google Pay), the new UI allows users to quickly view, search, create, and manage financial transactions.
Critically, while the frontend experience is modernized, the backend will maintain complete accounting integrity. Every transaction will seamlessly and automatically generate a unique internal voucher number for auditing, GST, reporting, and accounting purposes.
2. Problem Statement
The current voucher-based system presents several operational bottlenecks:
●	Poor Discoverability: Difficult and slow to search for specific transactions.
●	Complex UX: Multiple screens are required for a single task, increasing cognitive load.
●	Manual Dependency: Operators rely heavily on tracking manual voucher numbers.
●	Steep Learning Curve: New users require significant training to understand voucher accounting.
●	Lack of Quick Insights: No immediate, high-level financial overview upon login.
●	Sub-optimal Mobile Experience: Traditional voucher UI does not scale well to mobile devices.
3. Goals & Objectives
●	Modernize UX: Shift from a "Voucher List" to a fluid "Transaction Timeline".
●	Accelerate Workflows: Reduce the time required to locate and record payments.
●	Enhance Visibility: Provide owners with an immediate, clear financial overview.
●	Ensure Compliance: Maintain 100% accounting accuracy and audit compliance in the background.
●	Future-Proofing: Build a responsive interface that lays the groundwork for a future mobile application.
4. User Roles & Access Control (RBAC)
Role	Permissions (Can Do)	Restrictions (Cannot Do)
Owner	View all transactions, apply all filters, export reports, reverse transactions, print receipts, view full audit logs.	None - Unrestricted access.
Manager	Create transactions, receive/make payments, view reports.	Cannot permanently delete transactions.
Data Operator	Enter transactions, search history, print receipts.	Cannot reverse transactions, cannot edit financial approvals.
5. UI/UX Specifications
5.1 Dashboard Layout
The dashboard will consist of a high-level financial summary followed by a searchable timeline.
======================================================================
  FINANCIAL OVERVIEW (TODAY)
  [ Today's Collection: ₹1,28,000 ]    [ Today's Payment: ₹42,000 ]
  [ Pending Collection: ₹9,800 ]       [ Cash Balance:    ₹86,000 ]
  [ Bank Balance:       ₹2,45,000 ]
======================================================================

  🔍 Search Transactions... (ID, Name, Mobile, Amount)

  [Filters]: (Today) (Week) (Month) (Farmer) (Payment Mode) (Pending) (⚙️ Advanced)
  
======================================================================
  TODAY
----------------------------------------------------------------------
  [⬆️]  ₹12,500                 | 10:42 AM
        Received (Rent Payment) | Status: [SUCCESS]
        Farmer: Ramesh Kumar    | 
----------------------------------------------------------------------
  [⬇️]  ₹3,000                  | 9:20 AM
        Labour Payment (Cash)   | Status: [SUCCESS]
----------------------------------------------------------------------
  [⬆️]  ₹8,000                  | 8:10 AM
        Advance Deposit (UPI)   | Status: [SUCCESS]
======================================================================

  [ + NEW TRANSACTION ] (Floating Action Button)

5.2 Transaction Card Component
Each item in the timeline must display:
●	Icon: Transaction Type (e.g., ⬆️ Money Received, ⬇️ Payment Made, 🧾 Adjustment, 💰 Rent, 🚚 Loading).
●	Body: Amount, Party Name, Description, Commodity, Payment Mode.
●	Metadata: Date, Time, Status, Created By.
●	Footer Actions: View Details, Print Receipt, Share.
5.3 Transaction Detail Page (Modal/Page)
Clicking a transaction card expands into a detailed receipt view containing:
●	Primary Identifiers: Transaction ID, Internal Voucher Number, Reference Number.
●	Financials: Amount, Transaction Type, Payment Method, Status.
●	Timestamps: Date, Time.
●	Entities: Farmer/Vendor Name, Cashier, Approved By.
●	Operational Data: Commodity, Packet Count, Room Number.
●	Additional Info: Remarks, Attachments, Digital Receipt.
●	System Info: Audit Log summary.
6. Functional Requirements
6.1 Transaction Taxonomy
Category	Supported Transaction Types
Incoming (⬆️)	Rent Collection, Deposit Payment, Advance, Penalty Received, Refund Received, Loan Recovery, Miscellaneous Income.
Outgoing (⬇️)	Farmer Refund, Labour Payment, Transportation, Electricity, Maintenance, Fuel, Salary, Miscellaneous Expense.
Adjustments (🧾)	Inventory Adjustment, Manual Correction, Opening Balance, Closing Balance, Internal Transfer.
Payment Modes: Cash, UPI, Bank Transfer, Cheque, NEFT, RTGS, Credit, Mixed Payment. Statuses: Draft, Pending, Successful, Cancelled, Failed, Reversed, Refunded.
6.2 Search, Filter, & Pagination
●	Omni-Search: Query against Transaction ID, Voucher Number, Farmer/Vendor Name, Mobile Number, Commodity, Packet Number, Amount, or Remarks.
●	Filters:
○	Date: Today, Yesterday, This Week, This Month, Financial Year, Custom Range.
○	Attributes: Payment Mode, Transaction Type, Status, Cashier/Manager.
●	Pagination: Infinite scrolling with lazy loading (batch size to be determined by engineering, e.g., 50 items/batch).
6.3 New Transaction Flow (UX)
1.	User clicks "+ New Transaction".
2.	Select Type: Choose "Receive Payment", "Make Payment", or "Adjustment".
3.	Select Entity: Search/Select Farmer or Vendor.
4.	Enter Details: Input Amount.
5.	Select Mode: Choose Payment Mode.
6.	Add Meta: Enter Remarks / Attachments (Optional).
7.	Submit: Confirm transaction.
8.	System Response: Transaction created -> Digital Receipt generated -> Timeline updates instantly without page refresh.
6.4 Internal Voucher Engine (Backend Abstraction)
While the frontend abstracts vouchers away, the backend must automatically generate:
●	Sequential Voucher Number.
●	Financial/Ledger Entries (Double-entry accounting).
●	Cash Book & Bank Book Entries.
●	Journal Entry.
●	Immutable Audit Record.
6.5 Receipt Design & Export
●	Visuals: Annsetu Logo, Cold Storage Name.
●	Data: Transaction ID, Voucher No., Date, Time, Farmer, Commodity, Packets, Amount, Payment Mode, Operator.
●	Verification: QR Code for authenticity verification, Digital Signature.
●	Actions: Print (Thermal & A4), Download PDF, Share.
7. System & Security Requirements
7.1 Audit Trail
Every action (Create, Update, Reverse) must log:
●	User (Created By, Updated By, Approved By)
●	Timestamp
●	IP Address, Device, Browser
●	Location (Optional)
●	Reason for Modification (Mandatory for edits/reversals)
7.2 Security & Integrity
●	Immutability: Transaction records cannot be permanently deleted (soft delete/reversal only).
●	Approval Workflows: Digital manager/owner approval required for transaction reversals.
●	Data Security: Encrypted financial records, automatic regular backups.
7.3 Notifications & Alerts
●	In-App/Push: Transaction Successful, Payment Received.
●	Alerts: Large Transaction Alert, Payment Reversed.
●	Reminders: Pending Collection Reminder, Daily Closing Reminder.
8. Reporting Requirements
The system must generate and export the following standard reports:
1.	Daily Collection Report
2.	Expense Report
3.	Cash Book & Bank Book
4.	Rent Collection Report
5.	Farmer Ledger & Vendor Ledger
6.	Complete Transaction History
7.	Pending Collection Report
8.	System Audit Report
9. Non-Functional Requirements (NFRs)
●	Performance: Timeline must load in under 2 seconds for datasets up to 10,000 transactions.
●	Search Latency: Results must render in under 500 milliseconds.
●	Reactivity: Real-time updates post-transaction creation via WebSockets or Optimistic UI updates (no hard refreshes).
●	Responsiveness: Flawless layout on tablets (iPad) and smartphones (mobile-web optimized).
10. Future Enhancements (Phase 2+)
●	AI Smart Search: Natural language queries (e.g., "Show Ramesh's payments from last month").
●	Voice Input: Voice-based transaction search in Hindi and English.
●	Integrations: Direct WhatsApp receipt sharing.
●	Bulk Operations: Transaction import via Excel/CSV.
●	Reconciliation: Automatic bank statement reconciliation.
●	Analytics: Advanced dashboard with cash flow trends and visual charts.
●	Offline Mode: Offline transaction entry with auto-sync upon internet restoration.
●	App Ecosystem: Integration with Annsetu Farmer and Vendor mobile apps for instant visibility.
11. Success Metrics
●	Speed: 50% reduction in time taken to locate a specific transaction.
●	Onboarding: 40% reduction in operator training time.
●	Adoption: 90% of transactions created directly from the timeline view (without navigating to legacy modules).
●	Reliability: Less than 1% transaction lookup failure rate.
●	Satisfaction: Positive net promoter score (NPS) / feedback from operators and owners post-deployment.
