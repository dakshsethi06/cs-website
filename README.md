# AnnSetu (Voucher Management System)

AnnSetu is a high-performance, modern cold storage and agricultural logistics management platform. It streamlines transaction entry, ledger management, and cashier workflows with real-time financial tracking and AI-driven automation.

## 🚀 Key Features

### 📅 Chronological Transaction Timeline
- **Grouped Transaction Cards**: Automatically aggregates transactions by day (Today, Yesterday, and specific calendar dates) in a clean, high-density dashboard.
- **Direction Indicators**: Instant visual distinction between cash inflow (green receipts/unloading fees) and outflow (red payments/commissions).
- **Responsive Slide-out Drawer**: Deep-dive details on each voucher, including ledger distributions, lot information, user timestamps, and actions.

### 💸 Cash Flow Trend Analytics
- **Rolling Cash Flow Widget**: 7-day analytics chart tracking receipt collections vs. payment outflows to monitor cashier liquidity at a glance.
- **Key Financial Metrics**: Live widgets summarizing Today's Collection, Today's Payment, Pending Collection, Cash Balance, and Bank Balance.

### ⚡ Transaction Wizard & Reversals
- **Step-by-Step Flow**: Intuitive directional setup (Money In vs. Money Out), automatic party search (Farmer/Vendor/Other), and simple review/submit confirmation.
- **Sequence Synchronization**: Automatic resolution of index collisions and query sequence reset configurations.
- **Seamless Reversal Actions**: Instant correction entries for incorrect vouchers with audit-trail reference notes.

## 🛠️ Tech Stack
- **Frontend**: React, Next.js (App Router), Vanilla CSS layout utilities, Lucide React Icons.
- **Backend & Database**: Next.js Server Actions/APIs, Prisma ORM, PostgreSQL (Supabase pooler configuration).
