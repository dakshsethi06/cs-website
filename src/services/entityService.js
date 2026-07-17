import api from "./api";

function formatDate(value) {
  if (!value) {
    return "-";
  }

  return new Date(value).toISOString().slice(0, 10);
}

function formatWeightQtl(value) {
  const numeric = Number(value || 0);
  return `${numeric.toFixed(1)} Qtl`;
}

function normalizeFarmer(farmer) {
  return {
    id: farmer.id,
    accountNumber: farmer.accountNumber,
    name: farmer.name,
    gender: farmer.gender || "-",
    phone: farmer.phone || "-",
    village: farmer.village || "-",
    address: farmer.address || "-",
    totalStock: farmer.totalStock || 0,
    rooms: farmer.rooms || "-",
    pendingRent: farmer.pendingRent || 0,
    status: farmer.status || (farmer.active ? "active" : "inactive"),
    active: farmer.active ?? farmer.status === "active",
  };
}

function normalizeFarmerDetail(payload) {
  return {
    farmer: {
      ...payload.farmer,
      gender: payload.farmer.gender || "-",
      phone: payload.farmer.phone || "-",
      altPhone: payload.farmer.altPhone || "-",
      aadhaar: payload.farmer.aadhaar || "-",
      pan: payload.farmer.pan || "-",
      fullAddress: payload.farmer.fullAddress || "-",
      village: payload.farmer.village || "-",
      tehsil: payload.farmer.tehsil || "-",
      district: payload.farmer.district || "-",
      state: payload.farmer.state || "-",
      pinCode: payload.farmer.pinCode || "-",
      farmerCategory: payload.farmer.farmerCategory || "-",
      primaryCrop: payload.farmer.primaryCrop || "-",
      totalLand: payload.farmer.totalLand || "-",
      bankDetails: payload.farmer.bankDetails,
    },
    inventory: payload.inventory,
    loading: payload.loading,
    dispatch: payload.dispatch,
    sales: payload.sales || [],
    billing: payload.billing,
    payments: payload.payments || [],
  };
}

function normalizeVendorDetail(payload) {
  return {
    vendor: {
      ...payload.vendor,
      gender: payload.vendor.gender || "-",
      phone: payload.vendor.phone || "-",
      altPhone: payload.vendor.altPhone || "-",
      email: payload.vendor.email || "-",
      gstNumber: payload.vendor.gstNumber || "-",
      panNumber: payload.vendor.panNumber || "-",
      fullAddress: payload.vendor.fullAddress || "-",
      city: payload.vendor.city || "-",
      district: payload.vendor.district || "-",
      state: payload.vendor.state || "-",
      pinCode: payload.vendor.pinCode || "-",
      bankDetails: payload.vendor.bankDetails,
    },
    purchases: payload.purchases || [],
    deals: payload.deals || [],
    billing: payload.billing || [],
    payments: payload.payments || [],
  };
}

function normalizeVendor(vendor) {
  return {
    id: vendor.id,
    vendorCode: vendor.vendorCode,
    name: vendor.name,
    gender: vendor.gender || "-",
    phone: vendor.phone || "-",
    address: vendor.address || "-",
    vendorType: vendor.vendorType || "",
    vendorSubtype: vendor.vendorSubtype || "",
    contractorService: vendor.contractorService || "",
    serviceChargePerPacket: Number(vendor.serviceChargePerPacket || 0),
    totalPurchases: vendor.totalPurchases || 0,
    pendingPayment: vendor.pendingPayment || 0,
    lastTransaction: vendor.lastTransaction ? formatDate(vendor.lastTransaction) : "-",
    status: vendor.status || (vendor.active ? "active" : "inactive"),
    active: vendor.active ?? vendor.status === "active",
  };
}

function normalizeBilling(data) {
  return {
    summary: data.summary,
    invoices: data.invoices,
    payments: data.payments || [],
  };
}

function buildQueryString(params = {}) {
  const searchParams = new URLSearchParams();

  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === "") {
      return;
    }

    searchParams.set(key, String(value));
  });

  const query = searchParams.toString();
  return query ? `?${query}` : "";
}

function normalizeSettings(data) {
  return data;
}

function normalizeAmadEntry(lot) {
  return {
    id: lot.amadNumber,
    lotId: lot.id,
    date: formatDate(lot.createdAt),
    farmer: lot.farmer?.name || "-",
    farmerId: lot.farmerId,
    accountNumber: lot.farmer?.accountNumber || "-",
    commodity: lot.commodity,
    variety: lot.kism || "-",
    bags: lot.packets,
    packetsAvailable: lot.packetsAvailable ?? lot.packets,
    packetsDispatchable: lot.packetsDispatchable ?? lot.packets,
    packetsFreeForWithdrawal: lot.packetsFreeForWithdrawal ?? lot.packetsAvailable ?? lot.packets,
    saudaReservedPackets: lot.saudaReservedPackets ?? 0,
    weight: formatWeightQtl(lot.weightQtl),
    weightQtl: Number(lot.weightQtl || 0),
    room: lot.room?.name || "-",
    roomId: lot.roomId,
    rack: lot.rack?.code || lot.manualRackCode || "-",
    rackId: lot.rackId,
    vehicle: lot.vehicleNumber || "-",
    gatePass: lot.marka || "-",
    marka: lot.marka,
    status: lot.status || "STORED",
    source: lot.source || "",
    grading: lot.grading || "",
    bardanaType: lot.bardanaType || "",
    goodsCondition: lot.goodsCondition || "",
    loadingContractorId: lot.loadingContractorId || null,
    loadingContractor: lot.loadingContractor?.name || "",
    loadingChargeAmount: Number(lot.loadingChargeAmount || 0),
    remarkEnglish: lot.remarkEnglish || "",
    remarkHindi: lot.remarkHindi || "",
    allocations: (lot.inventoryLogs || [])
      .filter((log) => log.movementType === "IN")
      .map((log) => ({
        roomId: log.roomId,
        roomName: log.room?.name || "-",
        rackId: log.rackId,
        rackCode: log.rack?.code || "-",
        packets: log.packetsChange,
      })),
  };
}

function normalizeNikasiEntry(entry) {
  const buyer = entry.vendor?.name || entry.dispatchTo || "-";
  const rawStatus = String(entry.status || "").toUpperCase();
  const normalizedStatus = rawStatus === "DISPATCHED"
    ? "delivered"
    : rawStatus === "CANCELLED"
      ? "cancelled"
      : "in-transit";

  return {
    id: entry.nikasiNumber,
    nikasiId: entry.id,
    date: formatDate(entry.createdAt),
    farmer: entry.farmer?.name || "-",
    farmerId: entry.farmerId,
    buyer,
    dispatchMode: entry.dispatchMode || "SALE_DISPATCH",
    destination: entry.dispatchTo || buyer,
    commodity: entry.lot?.commodity || "-",
    variety: entry.lot?.kism || "-",
    bags: entry.packetsDispatched,
    weight: formatWeightQtl(entry.weightQtl),
    weightQtl: Number(entry.weightQtl || 0),
    vehicle: entry.vehicleNumber || "-",
    status: normalizedStatus,
    lotId: entry.lotId,
    amadNumber: entry.lot?.amadNumber || "-",
    room: entry.lot?.room?.name || entry.lot?.roomId || "-",
    unloadingContractorId: entry.unloadingContractorId || null,
    unloadingContractor: entry.unloadingContractor?.name || "",
    unloadingChargeAmount: Number(entry.unloadingChargeAmount || 0),
    storageRentAmount: Number(entry.storageRentAmount || 0),
    bardanaAddedAmount: Number(entry.bardanaAddedAmount || 0),
    totalBillAmount: Number(entry.totalBillAmount || 0),
    paymentMode: entry.paymentMode || "",
    paidAmount: Number(entry.paidAmount || 0),
    balanceDueAmount: Number(entry.balanceDueAmount || 0),
  };
}

function normalizeSaudaEntry(entry) {
  const isOverdue = Boolean(entry.isOverdue || (entry.paymentDueDate && entry.paymentDueDate !== "-" && new Date(entry.paymentDueDate) < new Date() && !["closed", "cancelled"].includes((entry.settlementStatus || "").toLowerCase())));

  return {
    id: entry.saudaNumber,
    saudaId: entry.id,
    date: formatDate(entry.createdAt),
    farmer: entry.farmer?.name || "-",
    farmerId: entry.farmerId,
    vendor: entry.vendor?.name || "-",
    vendorId: entry.vendorId,
    vendorPhone: entry.vendor?.phone || "",
    commodity: entry.commodity || entry.lot?.commodity || "-",
    variety: entry.variety || entry.lot?.kism || "-",
    packets: entry.packets,
    dispatchedPackets: Number(entry.dispatchedPackets || 0),
    weight: formatWeightQtl(entry.weightQtl),
    weightQtl: Number(entry.weightQtl || 0),
    ratePerQtl: Number(entry.ratePerQtl || 0),
    grossAmount: Number(entry.grossAmount || 0),
    advanceAmount: Number(entry.advanceAmount || 0),
    dueAmount: Number(entry.dueAmount || 0),
    totalVendorReceived: Number(entry.totalVendorReceived || 0),
    paymentDueDays: entry.paymentDueDays || null,
    paymentDueDate: entry.paymentDueDate ? formatDate(entry.paymentDueDate) : "-",
    isOverdue,
    dueState: entry.dueState || (isOverdue ? "OVERDUE" : "ON_TIME"),
    settlementStatus: (entry.settlementStatus || "PENDING").toLowerCase(),
    destination: entry.destination || entry.vendor?.city || "-",
    status: (entry.status || "OPEN").toLowerCase(),
    amadNumber: entry.lot?.amadNumber || "-",
    lotId: entry.lotId,
    noteEnglish: entry.noteEnglish || "",
    noteHindi: entry.noteHindi || "",
  };
}

function normalizeBardanaEntry(entry) {
  return {
    id: entry.receiptId || entry.parchiNumber,
    parchiNumber: entry.parchiNumber,
    date: entry.date,
    createdAt: entry.createdAt || entry.date,
    partyId: entry.partyId || null,
    partyName: entry.partyName || "-",
    partyType: entry.partyType || "Farmer",
    contactNumber: entry.contactNumber || "-",
    marfat: entry.marfat || "",
    paymentType: entry.paymentType || "Paid Now",
    paymentMethod: entry.paymentMethod || "",
    paidAmount: Number(entry.paidAmount || 0),
    remainingBalance: Number(entry.remainingBalance || 0),
    totalAmount: Number(entry.totalAmount || 0),
    itemCount: Number(entry.itemCount || (entry.items || []).length || 0),
    status: (entry.status || "completed").toLowerCase(),
    items: (entry.items || []).map((item, index) => ({
      id: item.id || `${entry.parchiNumber}-${index + 1}`,
      bardanaType: item.bardanaType || item.itemType || "",
      rate: Number(item.rate || 0),
      quantity: Number(item.quantity || 0),
      amount: Number(item.amount || 0),
      remark: item.remark || item.note || "",
    })),
  };
}

function normalizeRoom(room) {
  return {
    ...room,
    floor: room.floor || "-",
    availablePackets: room.capacityPackets - room.currentPackets,
    racks: (room.racks || []).map((rack) => ({
      ...rack,
      availablePackets: rack.capacityPackets - rack.currentPackets,
    })),
  };
}

export const entityService = {
  async getCompanyColdStorages() {
    return api.get("/company/cold-storages");
  },

  async createCompanyColdStorage(payload) {
    return api.post("/company/cold-storages", payload);
  },

  async updateCompanyColdStorageStatus(id, payload) {
    return api.put(`/company/cold-storages/${id}/status`, payload);
  },

  async getEmployees() {
    return api.get("/employees");
  },

  async createEmployee(payload) {
    return api.post("/employees", payload);
  },

  async updateEmployee(id, payload) {
    return api.put(`/employees/${id}`, payload);
  },

  async getFarmers() {
    const farmers = await api.get("/farmers");
    return farmers.map(normalizeFarmer);
  },

  async createFarmer(payload) {
    return api.post("/farmers", payload);
  },

  async getFarmerDetail(id) {
    const payload = await api.get(`/farmers/${id}`);
    return normalizeFarmerDetail(payload);
  },

  async getVendors() {
    const vendors = await api.get("/vendors");
    return vendors.map(normalizeVendor);
  },

  async getVendorDetail(id) {
    const payload = await api.get(`/vendors/${id}`);
    return normalizeVendorDetail(payload);
  },

  async updateFarmer(id, payload) {
    return api.put(`/farmers/${id}`, payload);
  },

  async updateVendor(id, payload) {
    return api.put(`/vendors/${id}`, payload);
  },

  async createVendor(payload) {
    return api.post("/vendors", payload);
  },

  async getRooms() {
    const rooms = await api.get("/rooms");
    return rooms.map(normalizeRoom);
  },

  async getAmadLots() {
    const lots = await api.get("/amad");
    return lots.map(normalizeAmadEntry);
  },

  async createAmad(payload) {
    return api.post("/amad", payload);
  },

  async getNikasiEntries() {
    const entries = await api.get("/nikasi");
    return entries.map(normalizeNikasiEntry);
  },

  async createNikasi(payload) {
    return api.post("/nikasi", payload);
  },

  async getSaudaEntries() {
    const entries = await api.get("/sauda");
    return entries.map(normalizeSaudaEntry);
  },

  async createSauda(payload) {
    return api.post("/sauda", payload);
  },

  async cancelSauda(id) {
    return api.post(`/sauda/${id}/cancel`, {});
  },

  async getSaudaSettlementPreview(id, params = {}) {
    return api.get(`/sauda/${id}/settlement${buildQueryString(params)}`);
  },

  async recordSaudaVendorPayment(id, payload) {
    return api.post(`/sauda/${id}/vendor-payment`, payload);
  },

  async settleSauda(id, payload) {
    return api.post(`/sauda/${id}/settlement`, payload);
  },

  async updatePaymentStatus(id, payload) {
    return api.put(`/payments/${id}/status`, payload);
  },

  async getBardanaEntries() {
    const entries = await api.get("/bardana");
    return entries.map(normalizeBardanaEntry);
  },

  async createBardana(payload) {
    const entry = await api.post("/bardana", payload);
    return normalizeBardanaEntry(entry);
  },

  async getBilling() {
    const payload = await api.get("/billing");
    return normalizeBilling(payload);
  },

  async getVouchers(filters = {}) {
    return api.get(`/vouchers${buildQueryString(filters)}`);
  },

  async createManualVoucher(payload) {
    return api.post("/vouchers", payload);
  },

  async getVoucherDetail(id) {
    return api.get(`/vouchers/${id}`);
  },

  async getPartyLedger(partyType, partyId) {
    return api.get(`/vouchers/party-ledger/${encodeURIComponent(partyType)}/${encodeURIComponent(partyId)}`);
  },

  async getLotLedger(lotId) {
    return api.get(`/vouchers/lot-ledger/${encodeURIComponent(lotId)}`);
  },

  async getLotSummary(lotId) {
    return api.get(`/vouchers/lot-summary/${encodeURIComponent(lotId)}`);
  },

  async getVoucherPerformance(filters = {}) {
    return api.get(`/vouchers/performance${buildQueryString(filters)}`);
  },

  async getReports(params = {}) {
    return api.get(`/reports${buildQueryString(params)}`);
  },

  async getSettings() {
    const payload = await api.get("/settings");
    return normalizeSettings(payload);
  },

  async updateSettings(payload) {
    return api.put("/settings", payload);
  },

  async getSupportRequests() {
    return api.get("/support");
  },

  async resolveSupportRequest(id) {
    return api.patch(`/support/${id}/resolve`);
  },
};

export default entityService;
