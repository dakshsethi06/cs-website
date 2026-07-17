# Annsetu Cold Storage Platform

Annsetu is a secure, multi-tenant cold storage operations platform designed for day-to-day warehouse logistics, customer billing, agricultural trading, and ledger accounting.

---

## 🚀 Key Features

- **Multi-Tenant Scoping**: Operations are isolated by cold storage facilities (`coldStorageId`).
- **Warehouse Operations**: Direct management of farmers, vendors, stock intake (**Amad**), and dispatches (**Nikasi**).
- **Agricultural Sales**: Verified trade contracts (**Sauda**) with vendor OTP-approvals and automatic stock reservation.
- **Auto-Billing & Ledger Posting**: Automatic service fee calculation (rent, bag, labour charges) with double-entry ledger vouchers creation.
- **Data Privacy**: Cryptographic field-level protection (AES-256-GCM) for personal identity data (Aadhaar, PAN, Bank details).
- **Multi-Locale UI**: Native translations for **English**, **Hindi**, and **Hinglish** (utilizing `next-intl`).
- **Support System**: In-app support ticket management with file attachments.
- **Legal Pages**: Built-in Privacy Policy and Terms & Conditions pages.

---

## 🛠️ Technology Stack

- **Framework**: Next.js 16 (App Router, Turbopack)
- **UI Libraries**: React 19, Recharts, Lucide Icons, TailwindCSS v4
- **Database ORM**: Prisma 6.19.3
- **Primary Database**: PostgreSQL (Supabase hosted)
- **Authentication**: NextAuth.js 4 (JWT session strategy)
- **SMS / OTP**: 2factor.in API (`TWOFACTOR_API_KEY`)
- **Email**: SMTP via Hostinger (`nodemailer`)
- **Deployment**: AWS App Runner + Amazon ECR (Docker)

---

## 🌐 Live Application

- **Production URL**: [https://coldstorage.annsetu.in](https://coldstorage.annsetu.in)
- **App Runner Default URL**: [https://4wjjpbpg2p.ap-south-1.awsapprunner.com](https://4wjjpbpg2p.ap-south-1.awsapprunner.com)

---

## 📂 Quick Start

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env` and fill in your connection details (Postgres connections, NextAuth secret, encryption keys, 2factor.in API key).

### 3. Generate Database Client
```bash
npm run prisma:generate
```

### 4. Push Database Schema & Seed
```bash
npm run db:push
npm run db:seed
```
*Note: Seeding creates an initial Company Admin account (`company-admin@annsetu.local` with password `admin123`).*

### 5. Launch Development Server
```bash
npm run dev
```
Open `http://localhost:3000` to access the application.

---

## 📖 Developer Guides (Consolidated)

To learn more about specific segments of the project, refer to these unified reference documents:

- **[FULL_STACK_KNOWLEDGE.md](./FULL_STACK_KNOWLEDGE.md)**: Master full-stack developer guide detailing data layouts, state flows, and business rules.
- **[PROJECT_STRUCTURE.md](./PROJECT_STRUCTURE.md)**: Tree list mapping all frontend views, layout pages, and API endpoints.
- **[DEPLOYMENT.md](./DEPLOYMENT.md)**: General verification, maintenance, testing, and rollback instructions.
- **[AWS_APPRUNNER_DEPLOYMENT.md](./AWS_APPRUNNER_DEPLOYMENT.md)**: Direct workflow for building Docker containers and pushing to AWS App Runner & ECR.
- **[FIGMA_GUIDE.md](./FIGMA_GUIDE.md)**: UI design tokens, typography scale, component layouts, and spacing grids.
- **[PRIVACY_SECURITY_REVIEW.md](./PRIVACY_SECURITY_REVIEW.md)**: PII compliance review and pre-production vulnerabilities checklist.
- **[database-architecture.md](./database-architecture.md)**: Database entity & relational model reference.
- **[system-architecture-design.md](./system-architecture-design.md)**: System architecture diagram & design.
