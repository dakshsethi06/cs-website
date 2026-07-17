# Annsetu Project Structure

## 📂 Root Directory Map

```text
.
├── .env                              # Local runtime environment variables (git-ignored)
├── .env.example                      # Reference template for configuration
├── .gitignore                        # Git exclusion rules
├── package.json                      # Build scripts and dependencies
├── jsconfig.json                     # JS compiler configuration
├── next.config.mjs                   # Next.js server configuration
├── eslint.config.js                  # Linter rules
├── Dockerfile                        # Multi-stage container build definition
├── apprunner.yaml                    # AWS App Runner source-based config (reference)
├── prisma/                           # Prisma ORM schema and migrations
│   └── schema.prisma                 # 28-model PostgreSQL schema
├── docs/                             # All developer & deployment documentation
│   ├── README.md                     # Core project introduction
│   ├── PROJECT_STRUCTURE.md          # File/directory organization map (this file)
│   ├── FULL_STACK_KNOWLEDGE.md       # Full stack developer reference
│   ├── DEPLOYMENT.md                 # General deployment & validation guide
│   ├── AWS_APPRUNNER_DEPLOYMENT.md   # AWS App Runner ECR deployment reference
│   ├── FIGMA_GUIDE.md                # Figma UI Design System & guide
│   ├── PRIVACY_SECURITY_REVIEW.md    # Privacy checks & pre-production vulnerabilities checklist
│   ├── database-architecture.md      # Database entity & relational model reference
│   ├── backend-explanation.md        # Backend architecture & database explanation for Android
│   ├── system-architecture-design.md # System architecture diagram & design
│   ├── brd_android.md                # Business Requirements Document (Android)
│   ├── prd_android.md                # Product Requirements Document (Android)
│   ├── srs_android.md                # Software Requirements Specification (Android)
│   ├── DPDP ACT 2023.pdf             # Digital Personal Data Protection Act 2023 (India)
│   └── it_act_2000_updated.pdf       # Information Technology Act 2000 (India)
├── scripts/                          # Utility & maintenance scripts
└── src/                              # Application source code
```

---

## 📂 Source Code Layout (`/src`)

### 1. App Router Routing (`/src/app`)
```text
/src/app
├── [locale]/                         # Dynamically handled language path (en/hi/hinglish)
│   ├── (dashboard)/                  # Protected operational dashboard pages
│   │   ├── layout.jsx                # Layout shell with Sidebar/Header
│   │   ├── page.jsx                  # Main dashboard routing (imports views/Dashboard)
│   │   ├── bardana/
│   │   │   └── page.jsx              # Sack bags inventory view
│   │   ├── billing/
│   │   │   └── page.jsx              # Customer invoices ledger
│   │   ├── company-admin/
│   │   │   ├── page.jsx              # Admin onboarding overview
│   │   │   └── settings/
│   │   │       └── page.jsx          # Storage group parameters
│   │   ├── dispatch/
│   │   │   ├── page.jsx              # Dispatch (Nikasi) log
│   │   │   └── addnikasi/
│   │   │       └── page.jsx          # Dispatch entry form
│   │   ├── inventory/
│   │   │   └── page.jsx              # Real-time room/rack capacity viewer
│   │   ├── loading/
│   │   │   ├── page.jsx              # Loading (Amad) log
│   │   │   └── addamad/
│   │   │       └── page.jsx          # Intake entry form
│   │   ├── loan/
│   │   │   └── page.jsx              # Loan management dashboard
│   │   ├── party/
│   │   │   ├── page.jsx              # Party registration list
│   │   │   ├── addfarmer/
│   │   │   │   └── page.jsx          # Farmer profile creator
│   │   │   ├── addvendor/
│   │   │   │   └── page.jsx          # Vendor profile creator
│   │   │   ├── farmer/[id]/
│   │   │   │   └── page.jsx          # Farmer details page
│   │   │   └── vendor/[id]/
│   │   │       └── page.jsx          # Vendor details page
│   │   ├── reports/
│   │   │   └── page.jsx              # Analytics reporting panel
│   │   ├── sauda/
│   │   │   ├── page.jsx              # Trade agreements log
│   │   │   └── add/
│   │   │       └── page.jsx          # Trade creation form
│   │   ├── settings/
│   │   │   └── page.jsx              # Personal credentials setup
│   │   ├── support/
│   │   │   └── page.jsx              # Support ticket management
│   │   └── voucher/
│   │       ├── page.jsx              # Accounting vouchers view
│   │       ├── [id]/
│   │       │   ├── page.jsx          # Voucher details page
│   │       │   └── print/
│   │       │       └── page.jsx      # Print layout page
│   │       ├── lot-ledger/[lotId]/
│   │       │   └── page.jsx          # Lot double-entry ledger view
│   │       └── party-ledger/[partyType]/[partyId]/
│   │           └── page.jsx          # Customer statement ledger view
│   ├── forgot-password/
│   │   └── page.jsx                  # Password reset page
│   ├── privacy-policy/
│   │   └── page.jsx                  # Privacy Policy static page
│   ├── terms-and-conditions/
│   │   └── page.jsx                  # Terms & Conditions static page
│   ├── layout.jsx                    # Root language HTML layout
│   └── page.jsx                      # App root redirection
├── api/                              # Backend endpoints
│   ├── admin/monitoring/             # Admin monitoring endpoint
│   ├── auth/[...nextauth]/           # Authentication endpoints
│   ├── amad/                         # Intake CRUD handlers
│   ├── bardana/                      # Sack bag log handlers
│   ├── billing/                      # Customer billing calculations
│   ├── company/                      # Cold storage registration & review
│   │   └── cold-storages/            # Cold storage listing & status management
│   ├── cron/crop-aging/              # Scheduled crop aging alert job
│   ├── dashboard/                    # Charts aggregation endpoints
│   ├── employees/                    # Staff profiles CRUD
│   ├── farmers/                      # Farmers CRUD & compliance
│   ├── health/                       # App check & Prisma metrics
│   ├── inventory/                    # Inventory query endpoints
│   ├── maintenance/                  # Reconciliation & flush utilities
│   ├── nikasi/                       # Dispatch CRUD & status handlers
│   ├── notifications/                # In-app notification endpoints
│   ├── payments/                     # Payment status updates
│   ├── reports/                      # Analytics export handlers
│   ├── rooms/                        # Physical storage layouts CRUD
│   ├── sauda/                        # Trade CRUD & settlement handlers
│   ├── settings/                     # Tenant settings CRUD
│   ├── support/                      # Support ticket CRUD & resolution
│   ├── vendors/                      # Vendor CRUD & compliance
│   ├── verification/                 # OTP request/confirm endpoints
│   └── vouchers/                     # Ledger voucher retrieval
├── i18n/
│   └── request.ts                    # next-intl configuration loader
├── messages/
│   ├── en.json                       # English translations dictionary
│   ├── hi.json                       # Hindi translations dictionary
│   └── hinglish.json                 # Hinglish translations dictionary
└── middleware.ts                     # Localization route interceptor
```

---

### 2. View Templates (`/src/views`)
These contain the React implementations rendered by App Router pages.

| File | Description |
| :--- | :--- |
| `Dashboard.jsx` | Main dashboard with KPI cards and charts |
| `Loading.jsx` | Amad (intake) lot listing |
| `AddAmad.jsx` | Intake entry form |
| `Dispatch.jsx` | Nikasi (dispatch) log |
| `AddNikasi.jsx` | Dispatch entry form |
| `Sauda.jsx` | Trade agreements listing |
| `AddSauda.jsx` | Trade creation form |
| `Party.jsx` | Farmers & vendors list |
| `Farmers.jsx` | Farmer list view |
| `FarmerProfile.jsx` | Farmer detail & history |
| `AddFarmer.jsx` | Farmer registration form |
| `VendorProfile.jsx` | Vendor detail & history |
| `AddVendor.jsx` | Vendor registration form |
| `Voucher.jsx` | Accounting vouchers listing |
| `VoucherDetail.jsx` | Single voucher breakdown |
| `VoucherPrint.jsx` | Printable voucher layout |
| `LotLedger.jsx` | Lot-level double-entry ledger |
| `PartyLedger.jsx` | Customer statement ledger |
| `Inventory.jsx` | Room/rack capacity viewer |
| `Billing.jsx` | Customer invoices view |
| `Bardana.jsx` | Sack bag transaction log |
| `Loan.jsx` | Loan management dashboard |
| `Reports.jsx` | Analytics & export panel |
| `Settings.jsx` | User credential settings |
| `CompanySettings.jsx` | Storage parameters settings |
| `CompanyAdmin.jsx` | Company admin onboarding |
| `RegisterColdStorage.jsx` | Cold storage registration wizard |
| `Login.jsx` | Login page with OTP flow |
| `ForgotPassword.jsx` | Password reset flow |
| `Support.jsx` | Support ticket management |
| `PrivacyPolicy.jsx` | Privacy Policy static page |
| `TermsAndConditions.jsx` | Terms & Conditions static page |

---

### 3. Business Libraries (`/src/lib`)

| File | Description |
| :--- | :--- |
| `apiAuth.js` | Route guard middleware (`withAuth()`) |
| `apiError.js` | Sanitized exception handlers |
| `appNotifications.js` | In-app notification utilities |
| `auth-config.js` | NextAuth provider and JWT session config |
| `cropAgingAlerts.js` | Crop aging alert computation |
| `encryption.js` | AES-256-GCM PII masking & encryption |
| `env-check.js` | Startup configuration validation |
| `financeSettlement.js` | Trade settlement calculations |
| `identifiers.js` | Auto-generated sequence utilities |
| `inventoryReconciliation.js` | Storage capacity audit utility |
| `ledgerAccounts.js` | Standard chart of accounts list |
| `mail.js` | Multi-provider email transport (SMTP / Resend / SendGrid) |
| `notifications.js` | Unified SMS + Email notification router |
| `p2002Monitor.js` | Prisma unique constraint conflict monitor |
| `paymentAlerts.js` | Overdue payment alert logic |
| `piiAudit.js` | PII access audit logger |
| `prisma.js` | Prisma client singleton |
| `prismaMetrics.js` | Prisma query metrics collector |
| `rateLimiter.js` | In-memory API rate limiter |
| `sequenceGenerator.js` | DB-backed sequential number generator |
| `sms.js` | 2factor.in SMS transport wrapper |
| `statusHistory.js` | Audit trail helpers |
| `timezoneIST.js` | IST timezone date helpers |
| `transactionRetry.js` | Prisma transaction retry logic |
| `verification.js` | OTP lifecycle engine |
| `voucherPosting.js` | Double-entry voucher mapping logic |
| `voucherView.js` | Voucher display formatting helpers |

---

### 4. Client Services (`/src/services`)

| File | Description |
| :--- | :--- |
| `api.js` | Generic API client fetch wrapper |
| `dashboardService.js` | Dashboard chart query wrappers |
| `entityService.js` | Full CRUD route client wrapper (farmers, vendors, amad, nikasi, sauda, etc.) |
| `verificationService.js` | OTP request/confirm client wrapper |

---

### 5. Shared Components (`/src/components`)

```text
/src/components
├── AuthGuard.jsx                     # Client-side auth session guard
├── ErrorBoundary.jsx                 # React error boundary wrapper
├── dashboard/                        # Dashboard-specific chart components
├── layout/                           # Sidebar, Header, Shell components
├── ui/                               # Reusable UI primitives (modals, buttons, etc.)
└── verification/                     # OTP input/verification components
```
