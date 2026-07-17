"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "@/i18n/routing";
import { useTranslations } from "next-intl";
import {
    ArrowLeft,
    PackagePlus,
    User,
    Wheat,
    Warehouse,
    Truck,
    StickyNote,
    Plus,
    Trash2,
    Save,
    MapPin,
    RotateCcw,
    Search,
    Calculator,
    CheckCircle,
    X,
} from "lucide-react";
import useFetch from "../hooks/useFetch";
import entityService from "../services/entityService";
import { isLoadingContractorService, LOADING_UNLOADING_LABOUR } from "../data/contractorServices";

export default function AddAmad() {
    const router = useRouter();
    const t = useTranslations("AddAmad");
    const { data: farmers = [], loading: farmersLoading, error: farmersError } = useFetch(
        () => entityService.getFarmers(),
        []
    );
    const { data: roomsData = [], loading: roomsLoading, error: roomsError } = useFetch(
        () => entityService.getRooms(),
        []
    );
    const { data: vendors = [], loading: vendorsLoading, error: vendorsError } = useFetch(
        () => entityService.getVendors(),
        []
    );
    const { data: settings, loading: settingsLoading, error: settingsError } = useFetch(
        () => entityService.getSettings(),
        []
    );

    // Generate 5-digit unique Amad number
    const amadNumber = useMemo(() => {
        const num = Math.floor(10000 + Math.random() * 90000);
        return String(num);
    }, []);

    // Basic Details
    const [amadDate, setAmadDate] = useState(new Date().toISOString().slice(0, 10));

    // Farmer Search
    const [farmerQuery, setFarmerQuery] = useState("");
    const [selectedFarmer, setSelectedFarmer] = useState(null);
    const [isFarmerMenuOpen, setIsFarmerMenuOpen] = useState(false);

    // Crop Details
    const [commodity, setCommodity] = useState("");
    const [kism, setKism] = useState("");
    const [source, setSource] = useState("");
    const [grading, setGrading] = useState("");
    const [packets, setPackets] = useState("");
    const [weight, setWeight] = useState("");

    // Required Logic 2: Master packets is dictated by Crop Details input
    const totalPackets = parseInt(packets) || 0;
    const marka = packets ? `${amadNumber}/${packets}` : "";

    // Loading Details
    const [goodsCondition, setGoodsCondition] = useState("");
    const [bardanaType, setBardanaType] = useState("");
    const [vehicleNumber, setVehicleNumber] = useState("");
    const [loadingDate, setLoadingDate] = useState(new Date().toISOString().slice(0, 10));
    const [loadingBy, setLoadingBy] = useState("");

    // Remarks
    const [remarkEnglish, setRemarkEnglish] = useState("");
    const [remarkHindi, setRemarkHindi] = useState("");

    // Stack Table / Allocation
    const [stacks, setStacks] = useState([
        { id: 1, room: "", floor: "", rack: "", packets: "", remark: "" },
    ]);

    // Required Logic 2: Allocated packets is sum of stacks
    const allocatedPackets = useMemo(() => {
        return stacks.reduce((sum, s) => sum + (parseInt(s.packets) || 0), 0);
    }, [stacks]);
    const unallocatedPackets = totalPackets - allocatedPackets;

    // Receipt Modal
    const [showReceiptModal, setShowReceiptModal] = useState(false);
    const [savedAmadData, setSavedAmadData] = useState(null);
    const [isSaving, setIsSaving] = useState(false);
    const [saveError, setSaveError] = useState("");

    const contractors = useMemo(
        () => vendors.filter(
            (vendor) =>
                (vendor.vendorSubtype || "").toLowerCase() === "contractor" &&
                isLoadingContractorService(vendor.contractorService)
        ),
        [vendors]
    );
    const contractorNames = useMemo(() => contractors.map((vendor) => vendor.name), [contractors]);
    const selectedContractor = useMemo(
        () => contractors.find((vendor) => vendor.name === loadingBy) || null,
        [contractors, loadingBy]
    );

    // Farmer search results
    const farmerResults = useMemo(() => {
        const q = farmerQuery.trim().toLowerCase();
        if (!q) return farmers.slice(0, 8);
        return farmers.filter(
            (f) =>
                f.name.toLowerCase().includes(q) ||
                (f.phone || "").includes(q) ||
                (f.village || "").toLowerCase().includes(q)
        ).slice(0, 8);
    }, [farmers, farmerQuery]);

    const selectFarmer = (farmer) => {
        setSelectedFarmer(farmer);
        setFarmerQuery(farmer.name || "");
        setIsFarmerMenuOpen(false);
    };

    const addStack = () => {
        setStacks([
            ...stacks,
            { id: Date.now(), room: "", floor: "", rack: "", packets: "", remark: "" },
        ]);
    };

    const removeStack = (id) => {
        if (stacks.length > 1) {
            setStacks(stacks.filter((s) => s.id !== id));
        }
    };

    const updateStack = (id, field, value) => {
        const nextValue = field === "rack" ? String(value || "").trim().toUpperCase() : value;
        setStacks(stacks.map((s) => (s.id === id ? { ...s, [field]: nextValue } : s)));
    };

    // Calculate totals
    const totalWeight = useMemo(() => {
        const w = parseFloat(weight) || 0;
        return w > 0 ? w : (totalPackets * 0.5).toFixed(1); // Assume 0.5 qtl per packet if not entered
    }, [weight, totalPackets]);

    const loadingChargePerPacket = Number(
        selectedContractor?.serviceChargePerPacket || settings?.billing?.loadingCharge || 0
    );
    const totalLoadingCharge = Number((totalPackets * loadingChargePerPacket).toFixed(2));
    const normalizeRackCode = (value) => String(value || "").trim().toUpperCase();

    const handleSave = async () => {
        // Validation
        if (!selectedFarmer) {
            alert(t("validationSelectFarmer"));
            return;
        }
        if (!commodity || totalPackets <= 0) {
            alert(t("validationCropDetails"));
            return;
        }
        if (unallocatedPackets !== 0) {
            alert(t("validationAllocationMismatch", { unallocated: Math.abs(unallocatedPackets) }));
            return;
        }

        const primaryRoomName = stacks[0]?.room || "";
        const selectedRoom = roomsData.find((item) => item.name === primaryRoomName) || null;

        if (!selectedRoom && totalPackets > 0) {
            alert(t("validationSelectRoom"));
            return;
        }

        const primaryRackCode = normalizeRackCode(stacks[0]?.rack);
        const selectedRack = selectedRoom?.racks?.find((rack) => normalizeRackCode(rack.code) === primaryRackCode) || null;
        const stripLabel = (value) => value ? value.split(" (")[0] : "";

        // Collect specific stacks to send to backend if we map it out later
        const validStacks = stacks.filter(s => s.room && parseInt(s.packets) > 0).map(s => {
            const stackRoom = roomsData.find(r => r.name === s.room);
            const stackRack = stackRoom?.racks?.find((rack) => normalizeRackCode(rack.code) === normalizeRackCode(s.rack)) || null;
            return {
                roomId: stackRoom?.id,
                rackId: stackRack?.id || null,
                packets: parseInt(s.packets),
            };
        });

        try {
            setIsSaving(true);
            setSaveError("");

            const created = await entityService.createAmad({
                amadNumber,
                amadDate,
                farmerId: selectedFarmer.id,
                roomId: selectedRoom.id,
                rackId: selectedRack?.id || null,
                manualRackCode: primaryRackCode,
                commodity: stripLabel(commodity),
                kism,
                source: stripLabel(source),
                grading,
                packets: totalPackets,
                weightQtl: Number(totalWeight),
                bardanaType: stripLabel(bardanaType),
                vehicleNumber,
                loadingContractorId: selectedContractor?.id || null,
                goodsCondition: stripLabel(goodsCondition),
                remarkEnglish,
                remarkHindi,
                // We pass allocations as extra field for future backend usage
                allocations: validStacks
            });

            setSavedAmadData({
                amadNumber: created.amadNumber,
                amadDate,
                farmer: created.farmer || selectedFarmer,
                commodity: created.commodity,
                kism: created.kism,
                room: created.room?.name || selectedRoom.name,
                rack: created.rack?.code || created.manualRackCode || primaryRackCode || "",
                floor: stacks[0]?.floor || "",
                packets: created.packets,
                weight: Number(created.weightQtl).toFixed(1),
                marka: created.marka,
                vehicleNumber: created.vehicleNumber,
                bardanaType: created.bardanaType,
                goodsCondition: created.goodsCondition,
                loadingContractor: created.loadingContractor?.name || selectedContractor?.name || "",
                loadingChargeAmount: Number(created.loadingChargeAmount || totalLoadingCharge),
                stacks,
                remarkHindi: created.remarkHindi,
            });
            setShowReceiptModal(true);
        } catch (error) {
            setSaveError(error.message || "Unable to save Amad right now.");
        } finally {
            setIsSaving(false);
        }
    };

    const handlePrintReceipt = () => {
        const printContent = document.getElementById("amad-receipt");
        const printWindow = window.open("", "_blank");
        printWindow.document.write(`
            <html>
            <head>
                <title>Amad Receipt - ${savedAmadData?.amadNumber}</title>
                <style>
                    body { font-family: Arial, sans-serif; padding: 20px; max-width: 400px; margin: 0 auto; }
                    .header { text-align: center; border-bottom: 2px solid #2D5A27; padding-bottom: 15px; margin-bottom: 15px; }
                    .header h1 { margin: 0; font-size: 20px; color: #2D5A27; }
                    .header p { margin: 5px 0 0; font-size: 12px; color: #666; }
                    .receipt-number { background: #f5f5f5; padding: 10px; text-align: center; margin-bottom: 15px; border-radius: 5px; }
                    .receipt-number span { font-size: 18px; font-weight: bold; color: #2D5A27; }
                    .section { margin-bottom: 15px; }
                    .section-title { font-size: 11px; color: #666; text-transform: uppercase; margin-bottom: 8px; border-bottom: 1px solid #eee; padding-bottom: 5px; }
                    .row { display: flex; justify-content: space-between; margin-bottom: 6px; font-size: 13px; }
                    .row .label { color: #666; }
                    .row .value { font-weight: 600; text-align: right; }
                    .totals { background: #2D5A27; color: white; padding: 15px; border-radius: 5px; margin-top: 15px; }
                    .totals .row { color: white; margin-bottom: 8px; }
                    .totals .row .label { color: rgba(255,255,255,0.8); }
                    .totals .row .value { color: white; font-size: 16px; }
                    .footer { text-align: center; margin-top: 20px; padding-top: 15px; border-top: 1px dashed #ccc; font-size: 11px; color: #666; }
                    .hindi { font-size: 11px; color: #888; }
                    @media print { body { padding: 10px; } }
                </style>
            </head>
            <body>${printContent.innerHTML}</body>
            </html>
        `);
        printWindow.document.close();
        printWindow.print();
    };

    const handleReset = () => {
        setAmadDate(new Date().toISOString().slice(0, 10));
        setCommodity("");
        setSelectedFarmer(null);
        setFarmerQuery("");
        setIsFarmerMenuOpen(false);
        setKism("");
        setSource("");
        setGrading("");
        setPackets("");
        setWeight("");
        setGoodsCondition("");
        setBardanaType("");
        setVehicleNumber("");
        setLoadingBy("");
        setRemarkEnglish("");
        setRemarkHindi("");
        setStacks([{ id: 1, room: "", floor: "", rack: "", packets: "", remark: "" }]);
        setSaveError("");
    };

    const rooms = roomsData.map((item) => item.name);
    const floors = ["Ground", "1st Floor", "2nd Floor", "3rd Floor"];
    const commodities = [
        { value: "Potato (आलू)", label: t("commodityPotato") },
        { value: "Onion (प्याज)", label: t("commodityOnion") },
        { value: "Tomato (टमाटर)", label: t("commodityTomato") },
        { value: "Garlic (लहसुन)", label: t("commodityGarlic") },
        { value: "Other (अन्य)", label: t("commodityOther") }
    ];
    const varieties = {
        "Potato (आलू)": ["Pukhraj", "Kufri Jyoti", "Chipsona", "3797", "Lady Rosetta"],
        "Onion (प्याज)": ["Nasik Red", "Agrifound Light Red", "Pusa Ratnar"],
        "Tomato (टमाटर)": ["Hybrid", "Desi"],
        "Garlic (लहसुन)": ["Yamuna Safed", "G-1"],
        "Other (अन्य)": ["Other"],
    };
    const sources = [
        { value: "Farmer (किसान)", label: t("sourceFarmer") },
        { value: "Mandi (मंडी)", label: t("sourceMandi") }
    ];
    const grades = ["A Grade", "B Grade", "C Grade"];
    const conditions = [
        { value: "Good (अच्छी)", label: t("conditionGood") },
        { value: "Average (औसत)", label: t("conditionAverage") },
        { value: "Damaged (खराब)", label: t("conditionDamaged") }
    ];
    const bardanaTypes = [
        { value: "Jute (जूट)", label: t("bardanaJute") },
        { value: "Plastic (प्लास्टिक)", label: t("bardanaPlastic") },
        { value: "PP Bag", label: t("bardanaPP") }
    ];
    const isPageLoading = farmersLoading || roomsLoading || vendorsLoading || settingsLoading;
    const pageError = farmersError || roomsError || vendorsError || settingsError;

    if (isPageLoading) {
        return (
            <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
                <div className="bg-white rounded-xl border border-gray-200 animate-pulse" style={{ padding: "22px 24px", height: 500 }} />
            </div>
        );
    }

    if (pageError) {
        return (
            <div className="bg-red-50 border border-red-200 rounded-xl text-red-700" style={{ padding: "18px 20px" }}>
                {pageError}
            </div>
        );
    }

    return (
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            {saveError && (
                <div className="bg-red-50 border border-red-200 rounded-xl text-red-700" style={{ padding: "14px 16px" }}>
                    {saveError}
                </div>
            )}
            {/* Header */}
            <div className="flex items-center justify-between">
                <div className="flex items-center" style={{ gap: 12 }}>
                    <button
                        onClick={() => router.push("/loading")}
                        className="flex items-center justify-center rounded-lg border border-gray-200 hover:bg-gray-50 transition-colors"
                        style={{ width: 36, height: 36 }}
                    >
                        <ArrowLeft className="w-4 h-4 text-gray-600" />
                    </button>
                    <div>
                        <h2 style={{ fontSize: 18 }} className="font-semibold text-gray-900">{t("title")}</h2>
                        <p style={{ fontSize: 12, marginTop: 2 }} className="text-gray-400">
                            Amad &gt; <span style={{ color: "#2D5A27" }} className="font-medium">{amadNumber}</span>
                        </p>
                    </div>
                </div>
                {/* Summary Card - Always Visible */}
                <div className="flex items-center bg-[#2D5A27]/5 border border-[#2D5A27]/15 rounded-lg" style={{ padding: "10px 20px", gap: 24 }}>
                    <div className="text-center">
                        <div style={{ fontSize: 11 }} className="text-gray-500 uppercase tracking-wider">{t("totalPackets")}</div>
                        <div style={{ fontSize: 24 }} className="font-bold text-[#2D5A27]">{totalPackets}</div>
                    </div>
                    <div style={{ width: 1, height: 36, backgroundColor: "#2D5A2730" }} />
                    <div className="text-center">
                        <div style={{ fontSize: 11 }} className="text-gray-500 uppercase tracking-wider">{t("totalWeight")}</div>
                        <div style={{ fontSize: 24 }} className="font-bold text-[#2D5A27]">{totalWeight} Qtl</div>
                    </div>
                </div>
            </div>

            {/* Form Grid - 2 columns */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>

                {/* Left Column */}
                <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>

                    {/* 1. Farmer Information */}
                    <Card icon={<User className="w-4 h-4" />} title={t("farmerInfo")}>
                        <div style={{ marginBottom: 14 }}>
                            <label style={{ fontSize: 12, marginBottom: 6, display: "block" }} className="font-medium text-gray-500">
                                {t("searchFarmer")}
                            </label>
                            <div className="relative">
                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                                <input
                                    value={farmerQuery}
                                    onChange={(e) => {
                                        setFarmerQuery(e.target.value);
                                        setIsFarmerMenuOpen(true);
                                        if (selectedFarmer && e.target.value !== selectedFarmer.name) {
                                            setSelectedFarmer(null);
                                        }
                                    }}
                                    onFocus={() => setIsFarmerMenuOpen(true)}
                                    onBlur={() => {
                                        window.setTimeout(() => setIsFarmerMenuOpen(false), 120);
                                    }}
                                    placeholder={t("searchPlaceholder")}
                                    className="w-full bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#2D5A27]/20 focus:border-[#2D5A27]"
                                    style={{ paddingLeft: 40, paddingRight: 14, paddingTop: 12, paddingBottom: 12, fontSize: 15 }}
                                />
                                {isFarmerMenuOpen && (
                                    <div className="absolute left-0 right-0 bg-white border border-gray-200 rounded-lg shadow-lg z-50 max-h-56 overflow-auto" style={{ marginTop: 4 }}>
                                        {farmerResults.length === 0 ? (
                                            <div className="text-gray-500" style={{ padding: "12px 16px", fontSize: 13 }}>
                                                {t("noFarmersFound")}
                                            </div>
                                        ) : (
                                            farmerResults.map((f) => (
                                                <button
                                                    key={f.id}
                                                    type="button"
                                                    onMouseDown={() => selectFarmer(f)}
                                                    className="w-full text-left hover:bg-gray-50 transition-colors"
                                                    style={{ padding: "12px 16px" }}
                                                >
                                                    <div style={{ fontSize: 14 }} className="font-medium text-gray-900">{f.name}</div>
                                                    <div style={{ fontSize: 12, marginTop: 2 }} className="text-gray-400">{f.phone} · {f.village}</div>
                                                </button>
                                            ))
                                        )}
                                    </div>
                                )}
                            </div>
                        </div>

                        {selectedFarmer && (
                            <div className="bg-[#2D5A27]/5 border border-[#2D5A27]/15 rounded-lg" style={{ padding: "14px 16px" }}>
                                <div className="flex items-center justify-between" style={{ marginBottom: 12 }}>
                                    <div className="flex items-center" style={{ gap: 10 }}>
                                        <div className="rounded-full flex items-center justify-center font-semibold text-white" style={{ width: 36, height: 36, fontSize: 14, backgroundColor: "#2D5A27" }}>
                                            {selectedFarmer.name.charAt(0)}
                                        </div>
                                        <div>
                                            <div style={{ fontSize: 15 }} className="font-semibold text-gray-900">{selectedFarmer.name}</div>
                                            <div style={{ fontSize: 12 }} className="text-gray-500">{selectedFarmer.village}</div>
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => setSelectedFarmer(null)}
                                        className="text-gray-400 hover:text-gray-600 transition-colors"
                                        style={{ fontSize: 12 }}
                                    >
                                        {t("change")}
                                    </button>
                                </div>
                                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                                    <div className="bg-white rounded-lg" style={{ padding: "8px 12px" }}>
                                        <div style={{ fontSize: 10 }} className="text-gray-400 uppercase">{t("accountNo")}</div>
                                        <div style={{ fontSize: 13 }} className="font-medium text-gray-800">{selectedFarmer.accountNumber}</div>
                                    </div>
                                    <div className="bg-white rounded-lg" style={{ padding: "8px 12px" }}>
                                        <div style={{ fontSize: 10 }} className="text-gray-400 uppercase">{t("mobile")}</div>
                                        <div style={{ fontSize: 13 }} className="font-medium text-gray-800">{selectedFarmer.phone}</div>
                                    </div>
                                </div>
                            </div>
                        )}
                    </Card>

                    {/* 2. Crop / Commodity Details */}
                    <Card icon={<Wheat className="w-4 h-4" />} title={t("cropDetails")}>
                        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
                            <div style={{ gridColumn: "1 / -1" }}>
                                <Select label={t("commodity")} value={commodity} onChange={(e) => setCommodity(e.target.value)} options={commodities} placeholder={t("commodityPlaceholder")} />
                            </div>
                            <Select
                                label={t("kism")}
                                value={kism}
                                onChange={(e) => setKism(e.target.value)}
                                options={commodity ? varieties[commodity] || [] : []}
                                disabled={!commodity}
                                placeholder={t("kismPlaceholder")}
                            />
                            <Select label={t("source")} value={source} onChange={(e) => setSource(e.target.value)} options={sources} placeholder={t("sourcePlaceholder")} />
                            <Select label={t("grading")} value={grading} onChange={(e) => setGrading(e.target.value)} options={grades} placeholder={t("gradingPlaceholder")} />
                            <Input label={t("marka")} value={marka} disabled placeholder="Auto" />
                            <Input label={t("totalPacketsLabel")} type="number" value={packets} onChange={(e) => setPackets(e.target.value)} placeholder={t("packetsPlaceholder")} style={{ fontSize: 18 }} />
                            <Input label={t("weightLabel")} type="number" value={weight} onChange={(e) => setWeight(e.target.value)} placeholder={t("weightPlaceholder")} />
                        </div>
                    </Card>
                </div>

                {/* Right Column */}
                <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>

                    {/* 3. Basic Amad Details (Cleaned) */}
                    <Card icon={<PackagePlus className="w-4 h-4" />} title={t("amadDetailsTitle")}>
                        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
                            <Input label={t("amadNumber")} value={amadNumber} disabled />
                            <Input label={t("dateLabel")} type="date" value={amadDate} onChange={(e) => setAmadDate(e.target.value)} />
                        </div>
                    </Card>

                    {/* 4. Loading Details */}
                    <Card icon={<Truck className="w-4 h-4" />} title={t("loadingDetails")}>
                        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
                            <Select label={t("goodsCondition")} value={goodsCondition} onChange={(e) => setGoodsCondition(e.target.value)} options={conditions} placeholder={t("goodsConditionPlaceholder")} />
                            <Select label={t("bardanaType")} value={bardanaType} onChange={(e) => setBardanaType(e.target.value)} options={bardanaTypes} placeholder={t("bardanaTypePlaceholder")} />
                            <Input label={t("vehicleNumber")} value={vehicleNumber} onChange={(e) => setVehicleNumber(e.target.value.toUpperCase())} placeholder={t("vehiclePlaceholder")} />
                            <Input label={t("loadingDate")} type="date" value={loadingDate} onChange={(e) => setLoadingDate(e.target.value)} />
                            <div style={{ gridColumn: "1 / -1" }}>
                                <Select label={t("loadingLabour")} value={loadingBy} onChange={(e) => setLoadingBy(e.target.value)} options={contractorNames} placeholder={t("loadingLabourPlaceholder")} />
                            </div>
                            <div style={{ gridColumn: "1 / -1" }}>
                                <Input label={t("loadingCharge")} value={`Rs. ${totalLoadingCharge.toLocaleString("en-IN")}`} disabled />
                            </div>
                        </div>
                    </Card>

                </div>
            </div>

            {/* 6. Loading Table (Multiple Stacks) */}
            <Card icon={<Warehouse className="w-4 h-4" />} title={t("allocationTitle")}>
                <div className="bg-yellow-50 border border-yellow-200 text-yellow-800 rounded-lg p-3 mb-4 flex items-center justify-between" style={{ fontSize: 13 }}>
                    <div className="flex flex-col">
                        <span className="font-semibold text-yellow-900">{t("allocationRequired")}</span>
                        <span>{t("allocationRequiredDesc", { count: unallocatedPackets })}</span>
                    </div>
                    <div className="text-xl font-bold bg-yellow-100 px-3 py-1 rounded">
                        {unallocatedPackets}
                    </div>
                </div>

                <div style={{ overflowX: "auto" }}>
                    <table style={{ width: "100%", borderCollapse: "collapse" }}>
                        <thead>
                            <tr className="border-b border-gray-200">
                                {["#", t("roomHeader"), t("floorHeader"), t("rackHeader"), t("packetsHeader"), t("remarkHeader"), ""].map((h) => (
                                    <th key={h} className="text-left font-semibold text-gray-400 uppercase tracking-wider" style={{ padding: "10px 8px", fontSize: 11 }}>{h}</th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {stacks.map((stack, index) => (
                                <tr key={stack.id} className="border-b border-gray-100">
                                    <td style={{ padding: "10px 8px", fontSize: 13 }} className="text-gray-500">{index + 1}</td>
                                    <td style={{ padding: "10px 8px" }}>
                                        <select
                                            value={stack.room}
                                            onChange={(e) => updateStack(stack.id, "room", e.target.value)}
                                            className="w-full bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none"
                                            style={{ padding: "8px 10px" }}
                                        >
                                            <option value="">Select</option>
                                            {rooms.map((r) => <option key={r} value={r}>{r}</option>)}
                                        </select>
                                    </td>
                                    <td style={{ padding: "10px 8px" }}>
                                        <select
                                            value={stack.floor}
                                            onChange={(e) => updateStack(stack.id, "floor", e.target.value)}
                                            className="w-full bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none"
                                            style={{ padding: "8px 10px" }}
                                        >
                                            <option value="">Select</option>
                                            {floors.map((f) => <option key={f} value={f}>{f}</option>)}
                                        </select>
                                    </td>
                                    <td style={{ padding: "10px 8px" }}>
                                        <input
                                            value={stack.rack}
                                            onChange={(e) => updateStack(stack.id, "rack", e.target.value)}
                                            placeholder="A-12"
                                            className="w-full bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none"
                                            style={{ padding: "8px 10px" }}
                                        />
                                    </td>
                                    <td style={{ padding: "10px 8px" }}>
                                        <input
                                            type="number"
                                            value={stack.packets}
                                            onChange={(e) => updateStack(stack.id, "packets", e.target.value)}
                                            placeholder="0"
                                            className="w-full bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none"
                                            style={{ padding: "8px 10px", fontWeight: 600 }}
                                        />
                                    </td>
                                    <td style={{ padding: "10px 8px" }}>
                                        <input
                                            value={stack.remark}
                                            onChange={(e) => updateStack(stack.id, "remark", e.target.value)}
                                            placeholder="Note"
                                            className="w-full bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none"
                                            style={{ padding: "8px 10px" }}
                                        />
                                    </td>
                                    <td style={{ padding: "10px 8px" }}>
                                        {stacks.length > 1 && (
                                            <button
                                                onClick={() => removeStack(stack.id)}
                                                className="text-red-500 hover:text-red-600 transition-colors"
                                            >
                                                <Trash2 className="w-4 h-4" />
                                            </button>
                                        )}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                <button
                    onClick={addStack}
                    className="flex items-center gap-2 font-medium hover:bg-gray-100 transition-colors"
                    style={{ marginTop: 14, fontSize: 13, color: "#2D5A27", backgroundColor: "#2D5A2710", padding: "9px 16px", borderRadius: 8 }}
                >
                    <Plus className="w-4 h-4" />
                    {t("addStack")}
                </button>
            </Card>

            {/* 6. Remarks */}
            <Card icon={<StickyNote className="w-4 h-4" />} title={t("remarksTitle")}>
                <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                    <Textarea label={t("remarkEnglish")} value={remarkEnglish} onChange={(e) => setRemarkEnglish(e.target.value)} placeholder={t("remarkEnglishPlaceholder")} />
                    <Textarea label={t("remarkHindi")} value={remarkHindi} onChange={(e) => setRemarkHindi(e.target.value)} placeholder={t("remarkHindiPlaceholder")} />
                </div>
            </Card>

            {/* 7. Summary Section */}
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm" style={{ padding: "20px 24px" }}>
                <div className="flex items-center justify-between">
                    <div className="flex items-center" style={{ gap: 24 }}>
                        <div className="flex items-center" style={{ gap: 10 }}>
                            <div className="rounded-lg flex items-center justify-center" style={{ width: 40, height: 40, backgroundColor: "#2D5A2715" }}>
                                <Calculator style={{ width: 20, height: 20, color: "#2D5A27" }} />
                            </div>
                            <div>
                                <div style={{ fontSize: 11 }} className="text-gray-400 uppercase tracking-wider">{t("totalPacketsSummary")}</div>
                                <div style={{ fontSize: 28 }} className="font-bold text-gray-900">{totalPackets}</div>
                            </div>
                        </div>
                        <div style={{ width: 1, height: 48, backgroundColor: "#E5E7EB" }} />
                        <div>
                            <div style={{ fontSize: 11 }} className="text-gray-400 uppercase tracking-wider">{t("allocated")}</div>
                            <div style={{ fontSize: 28 }} className={`font-bold ${unallocatedPackets === 0 ? "text-green-600" : "text-yellow-600"}`}>{allocatedPackets}</div>
                        </div>
                        <div style={{ width: 1, height: 48, backgroundColor: "#E5E7EB" }} />
                        <div>
                            <div style={{ fontSize: 11 }} className="text-gray-400 uppercase tracking-wider">{t("totalWeightSummary")}</div>
                            <div style={{ fontSize: 28 }} className="font-bold text-gray-900">{totalWeight} <span style={{ fontSize: 14, fontWeight: 500 }}>Qtl</span></div>
                        </div>
                        <div style={{ width: 1, height: 48, backgroundColor: "#E5E7EB" }} />
                        <div>
                            <div style={{ fontSize: 11 }} className="text-gray-400 uppercase tracking-wider">{t("farmerSummary")}</div>
                            <div style={{ fontSize: 16 }} className="font-semibold text-gray-900">{selectedFarmer?.name || "—"}</div>
                        </div>
                    </div>
                </div>
            </div>

            {/* 8. Action Buttons */}
            <div className="flex items-center justify-between" style={{ paddingTop: 4, paddingBottom: 20 }}>
                <button
                    onClick={handleReset}
                    className="flex items-center gap-2 border border-gray-200 text-gray-600 hover:bg-gray-50 font-medium transition-colors"
                    style={{ padding: "12px 20px", borderRadius: 8, fontSize: 14 }}
                >
                    <RotateCcw className="w-4 h-4" />
                    {t("reset")}
                </button>

                <div className="flex items-center" style={{ gap: 10 }}>
                    <button
                        onClick={() => router.push("/loading")}
                        className="flex items-center gap-2 border border-gray-200 text-gray-600 hover:bg-gray-50 font-medium transition-colors"
                        style={{ padding: "12px 20px", borderRadius: 8, fontSize: 14 }}
                    >
                        {t("exit")}
                    </button>
                    <button
                        onClick={handleSave}
                        disabled={isSaving || unallocatedPackets !== 0}
                        className={`flex items-center gap-2 text-white font-medium shadow-sm transition-colors ${unallocatedPackets !== 0 ? 'opacity-50 cursor-not-allowed' : ''}`}
                        style={{ padding: "12px 24px", borderRadius: 8, fontSize: 14, backgroundColor: isSaving ? "#6B8F67" : "#2D5A27" }}
                    >
                        <Save className="w-4 h-4" />
                        {isSaving ? t("saving") : t("saveAmad")}
                    </button>
                </div>
            </div>

            {/* Receipt Modal */}
            {showReceiptModal && savedAmadData && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" style={{ padding: 20 }}>
                    <div className="bg-white rounded-xl shadow-2xl" style={{ width: 480, maxHeight: "90vh", overflow: "auto" }}>
                        <div className="flex items-center justify-between border-b border-gray-200" style={{ padding: "16px 20px" }}>
                            <div className="flex items-center" style={{ gap: 10 }}>
                                <div className="rounded-full flex items-center justify-center" style={{ width: 36, height: 36, backgroundColor: "#2D5A2715" }}>
                                    <CheckCircle style={{ width: 20, height: 20, color: "#2D5A27" }} />
                                </div>
                                <div>
                                    <h3 style={{ fontSize: 16 }} className="font-semibold text-gray-900">{t("receiptSavedTitle")}</h3>
                                    <p style={{ fontSize: 12 }} className="text-gray-500">{t("receiptSavedDesc")}</p>
                                </div>
                            </div>
                            <button
                                onClick={() => { setShowReceiptModal(false); router.push("/loading"); }}
                                className="text-gray-400 hover:text-gray-600 transition-colors"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <div id="amad-receipt" style={{ padding: 20 }}>
                            <div style={{ textAlign: "center", borderBottom: "2px solid #2D5A27", paddingBottom: 15, margin_bottom: 15 }}>
                                <h1 style={{ margin: 0, fontSize: 20, fontWeight: "bold", color: "#2D5A27" }}>Manjula Sheetgrah Pvt. Ltd.</h1>
                                <p style={{ margin: "8px 0 0", fontSize: 16, fontWeight: "600", color: "#333" }}>{t("receiptTitle")}</p>
                                <p style={{ margin: "4px 0 0", fontSize: 11, color: "#888" }}>Annsetu</p>
                            </div>
                            <div style={{ background: "#f5f5f5", padding: 12, textAlign: "center", marginBottom: 15, borderRadius: 6 }}>
                                <span style={{ fontSize: 11, color: "#666", display: "block" }}>{t("receiptAmadNo")}</span>
                                <span style={{ fontSize: 20, fontWeight: "bold", color: "#2D5A27" }}>{savedAmadData.amadNumber}</span>
                            </div>
                            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 15, fontSize: 12, color: "#666" }}>
                                <span>{t("receiptDate")}: <strong style={{ color: "#333" }}>{savedAmadData.amadDate}</strong></span>
                            </div>
                            <div style={{ marginBottom: 15 }}>
                                <div style={{ fontSize: 11, color: "#666", textTransform: "uppercase", marginBottom: 8, borderBottom: "1px solid #eee", paddingBottom: 5 }}>{t("receiptFarmerDetails")}</div>
                                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 5, fontSize: 13 }}>
                                    <span style={{ color: "#666" }}>{t("receiptName")}</span>
                                    <span style={{ fontWeight: 600 }}>{savedAmadData.farmer.name}</span>
                                </div>
                                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
                                    <span style={{ color: "#666" }}>{t("receiptAccount")}</span>
                                    <span style={{ fontWeight: 600 }}>{savedAmadData.farmer.accountNumber}</span>
                                </div>
                            </div>

                            <div style={{ marginBottom: 15 }}>
                                <div style={{ fontSize: 11, color: "#666", textTransform: "uppercase", marginBottom: 8, borderBottom: "1px solid #eee", paddingBottom: 5 }}>{t("receiptCropDetails")}</div>
                                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 5, fontSize: 13 }}>
                                    <span style={{ color: "#666" }}>{t("receiptCommodity")}</span>
                                    <span style={{ fontWeight: 600 }}>{savedAmadData.commodity} {savedAmadData.kism ? `(${savedAmadData.kism})` : ''}</span>
                                </div>
                                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 5, fontSize: 13 }}>
                                    <span style={{ color: "#666" }}>{t("totalWeightSummary")}</span>
                                    <span style={{ fontWeight: 600 }}>{savedAmadData.weight} Qtl</span>
                                </div>
                                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 5, fontSize: 13 }}>
                                    <span style={{ color: "#666" }}>{t("locationLabel")}</span>
                                    <span style={{ fontWeight: 600 }}>{savedAmadData.room || "N/A"} / {savedAmadData.rack || "-"}</span>
                                </div>
                                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 5, fontSize: 13 }}>
                                    <span style={{ color: "#666" }}>{t("marka")}</span>
                                    <span style={{ fontWeight: 600 }}>{savedAmadData.marka || "N/A"}</span>
                                </div>
                                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 5, fontSize: 13 }}>
                                    <span style={{ color: "#666" }}>{t("vehicle")}</span>
                                    <span style={{ fontWeight: 600 }}>{savedAmadData.vehicleNumber || "N/A"}</span>
                                </div>
                                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 5, fontSize: 13 }}>
                                    <span style={{ color: "#666" }}>{t("loadingLabour")}</span>
                                    <span style={{ fontWeight: 600 }}>{savedAmadData.loadingContractor || "N/A"}</span>
                                </div>

                                {savedAmadData.stacks && savedAmadData.stacks.length > 0 && (
                                    <div style={{ marginTop: 8, paddingTop: 8, borderTop: "1px dashed #eee" }}>
                                        <div style={{ fontSize: 11, color: "#666", marginBottom: 4 }}>{t("allocationTitle")}:</div>
                                        {savedAmadData.stacks.map((stack, idx) => {
                                            const roomName = roomsData.find(r => String(r.id) === String(stack.room))?.name || stack.room;
                                            return (
                                                <div key={idx} style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 2 }}>
                                                    <span>{roomName}{stack.rack ? ` / ${normalizeRackCode(stack.rack)}` : ''} {stack.floor ? `(${stack.floor})` : ''}</span>
                                                    <span style={{ fontWeight: 600 }}>{stack.packets} pkts</span>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>

                            {savedAmadData.remarkHindi && (
                                <div style={{ marginBottom: 15, fontSize: 12, borderTop: "1px dashed #eee", paddingTop: 10 }}>
                                    <strong style={{ color: "#666" }}>{t("remarksTitle")}:</strong> {savedAmadData.remarkHindi}
                                </div>
                            )}

                            <div style={{ background: "#2D5A27", color: "white", padding: 15, borderRadius: 6, marginBottom: 15 }}>
                                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                                    <span style={{ color: "rgba(255,255,255,0.8)", fontSize: 14 }}>{t("totalPacketsSummary")}</span>
                                    <span style={{ fontWeight: "bold", fontSize: 22 }}>{savedAmadData.packets}</span>
                                </div>
                            </div>
                        </div>

                        <div className="border-t border-gray-200 flex" style={{ padding: 16, gap: 12 }}>
                            <button
                                onClick={() => { setShowReceiptModal(false); router.push("/loading"); }}
                                className="flex-1 rounded-lg border border-gray-200 text-gray-700 font-medium hover:bg-gray-50 transition-colors"
                                style={{ padding: "10px 0", fontSize: 14 }}
                            >
                                {t("close")}
                            </button>
                            <button
                                onClick={handlePrintReceipt}
                                className="flex-1 rounded-lg bg-[#2D5A27] text-white font-medium hover:bg-[#234a1f] transition-colors flex items-center justify-center gap-2"
                                style={{ padding: "10px 0", fontSize: 14 }}
                            >
                                {t("printReceipt")}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

function Card({ icon, title, children }) {
    return (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-visible flex flex-col">
            <div className="flex items-center border-b border-gray-100" style={{ gap: 10, padding: "14px 20px", backgroundColor: "#FAFAFA" }}>
                <div style={{ color: "#2D5A27" }}>{icon}</div>
                <h3 style={{ fontSize: 14 }} className="font-semibold text-gray-800">{title}</h3>
            </div>
            <div style={{ padding: "18px 20px" }}>{children}</div>
        </div>
    );
}

function Input({ label, type = "text", value, onChange, placeholder, disabled, required, style }) {
    return (
        <div>
            <label style={{ fontSize: 12, marginBottom: 6, display: "block" }} className="font-medium text-gray-500">
                {label} {required && <span className="text-red-500">*</span>}
            </label>
            <input
                type={type}
                value={value}
                onChange={onChange}
                placeholder={placeholder}
                disabled={disabled}
                className="w-full bg-white border border-gray-200 rounded-lg text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-[#2D5A27]/20 focus:border-[#2D5A27]"
                style={{ padding: "9px 12px", opacity: disabled ? 0.7 : 1, backgroundColor: disabled ? "#f9fafb" : "white", ...style }}
            />
        </div>
    );
}

function Select({ label, options, value, onChange, disabled, placeholder = "Select..." }) {
    return (
        <div>
            <label style={{ fontSize: 12, marginBottom: 6, display: "block" }} className="font-medium text-gray-500">
                {label}
            </label>
            <select
                value={value}
                onChange={onChange}
                disabled={disabled}
                className="w-full bg-white border border-gray-200 rounded-lg text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-[#2D5A27]/20 focus:border-[#2D5A27]"
                style={{ padding: "9px 12px", opacity: disabled ? 0.7 : 1, backgroundColor: disabled ? "#f9fafb" : "white" }}
            >
                <option value="">{placeholder}</option>
                {options.map((opt, i) => {
                    const val = typeof opt === "object" ? opt.value : opt;
                    const lbl = typeof opt === "object" ? opt.label : opt;
                    return <option key={i} value={val}>{lbl}</option>;
                })}
            </select>
        </div>
    );
}

function Textarea({ label, value, onChange, placeholder }) {
    return (
        <div>
            {label && <label style={{ fontSize: 12, marginBottom: 6, display: "block" }} className="font-medium text-gray-500">{label}</label>}
            <textarea
                value={value}
                onChange={onChange}
                placeholder={placeholder}
                rows={2}
                className="w-full bg-white border border-gray-200 rounded-lg text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-[#2D5A27]/20 focus:border-[#2D5A27] resize-none"
                style={{ padding: "9px 12px" }}
            />
        </div>
    );
}
