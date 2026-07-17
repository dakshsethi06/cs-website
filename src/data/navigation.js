export const coldStorageSidebarMenuItems = [
  { id: "dashboard", label: "Dashboard", icon: "layout-dashboard", path: "/" },
  { id: "party", label: "Party", icon: "users", path: "/party", roles: ["admin", "manager", "operator", "accountant"] },
  { id: "bardana", label: "Bardana", icon: "package", path: "/bardana", roles: ["admin", "manager", "operator"] },
  { id: "loading", label: "Amad", icon: "package-plus", path: "/loading", roles: ["admin", "manager", "operator"] },
  { id: "inventory", label: "Inventory", icon: "warehouse", path: "/inventory", roles: ["admin", "manager", "operator"] },
  { id: "sauda", label: "Sauda", icon: "indian-rupee", path: "/sauda", roles: ["admin", "manager", "operator", "accountant"] },
  { id: "dispatch", label: "Nikasi", icon: "truck", path: "/dispatch", roles: ["admin", "manager", "operator"] },
  { id: "voucher", label: "Transactions", icon: "receipt", path: "/voucher", roles: ["admin", "manager", "accountant"] },
  { id: "reports", label: "Reports", icon: "bar-chart-3", path: "/reports", roles: ["admin", "manager", "accountant"] },
  { id: "settings", label: "Settings", icon: "settings", path: "/settings", roles: ["admin", "manager"] },
];

export const companySidebarMenuItems = [
  { id: "company-admin", label: "Company Dashboard", icon: "shield-check", path: "/company-admin", roles: ["company-admin"] },
  { id: "company-settings", label: "Settings", icon: "settings", path: "/company-admin/settings", roles: ["company-admin"] },
];
