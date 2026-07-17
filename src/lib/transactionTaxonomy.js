// ─── PRD 6.1 Transaction Taxonomy ────────────────────────────────────────────
// Category → Supported Transaction Types, Payment Modes, and Statuses.

export const TRANSACTION_CATEGORIES = {
    INCOMING: {
        id: "incoming",
        label: "Incoming (⬆️)",
        types: [
            "Rent Collection",
            "Deposit Payment",
            "Advance",
            "Penalty Received",
            "Refund Received",
            "Loan Recovery",
            "Miscellaneous Income",
        ],
        // internal voucher types that fall into this category
        voucherTypes: ["RECEIPT", "AMAD_RENT", "SAUDA_ADVANCE", "NIKASI_BILL", "NIKASI_CASH"],
    },
    OUTGOING: {
        id: "outgoing",
        label: "Outgoing (⬇️)",
        types: [
            "Farmer Refund",
            "Labour Payment",
            "Transportation",
            "Electricity",
            "Maintenance",
            "Fuel",
            "Salary",
            "Miscellaneous Expense",
        ],
        voucherTypes: ["PAYMENT", "NIKASI_UNLOADING", "AMAD_LOADING"],
    },
    ADJUSTMENTS: {
        id: "adjustment",
        label: "Adjustments (🧾)",
        types: [
            "Inventory Adjustment",
            "Manual Correction",
            "Opening Balance",
            "Closing Balance",
            "Internal Transfer",
        ],
        voucherTypes: ["CONTRA", "JOURNAL", "BARDANA_ISSUE", "BARDANA_PURCHASE", "BARDANA_RETURN", "BARDANA_TRANSFER"],
    },
};

// PRD 6.1 — Payment Modes
export const PAYMENT_MODES = [
    "Cash",
    "UPI",
    "Bank Transfer",
    "Cheque",
    "NEFT",
    "RTGS",
    "Credit",
    "Mixed Payment",
];

// PRD 6.1 — Statuses (PRD label → internal status code)
export const TRANSACTION_STATUSES = [
    { value: "DRAFT", label: "Draft" },
    { value: "PENDING", label: "Pending" },
    { value: "PAID", label: "Successful" },
    { value: "PARTIAL", label: "Partial" },
    { value: "CANCELLED", label: "Cancelled" },
    { value: "FAILED", label: "Failed" },
    { value: "REVERSED", label: "Reversed" },
    { value: "REFUNDED", label: "Refunded" },
];

// Resolve which taxonomy category an internal voucherType belongs to
export function getCategoryForVoucherType(voucherType) {
    for (const cat of Object.values(TRANSACTION_CATEGORIES)) {
        if (cat.voucherTypes.includes(voucherType)) return cat.id;
    }
    return null;
}

// PRD 6.2 — Date filter presets
export const DATE_FILTERS = [
    { id: "today", label: "Today" },
    { id: "yesterday", label: "Yesterday" },
    { id: "week", label: "This Week" },
    { id: "month", label: "This Month" },
    { id: "fy", label: "Financial Year" },
    { id: "custom", label: "Custom Range" },
    { id: "all", label: "All" },
];

// PRD 6.2 — Pagination batch size for infinite scrolling / lazy loading
export const PAGINATION_BATCH_SIZE = 50;
