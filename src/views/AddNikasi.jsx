"use client";

import { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import {
    ArrowLeft,
    Truck,
    User,
    Package,
    MapPin,
    CreditCard,
    StickyNote,
    Save,
    Printer,
    RotateCcw,
    Search,
    Calculator,
    CheckCircle,
    X,
    AlertCircle,
} from "lucide-react";
import useFetch from "../hooks/useFetch";
import entityService from "../services/entityService";
import { isUnloadingContractorService, LOADING_UNLOADING_LABOUR } from "../data/contractorServices";
import OtpVerificationDialog from "@/components/verification/OtpVerificationDialog";

export default function AddNikasi() {
    const router = useRouter();
    const { data: farmers = [], loading: farmersLoading, error: farmersError } = useFetch(
        () => entityService.getFarmers(),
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
    const { data: lots = [], loading: lotsLoading, error: lotsError } = useFetch(
        () => entityService.getAmadLots(),
        []
    );

    // 0. Dispatch Flow Selection
    const [dispatchFlow, setDispatchFlow] = useState("SELECT"); // "SELECT", "WITHDRAWAL", "SAUDA"
    const [saudaSearchQuery, setSaudaSearchQuery] = useState("");
    const [isFetchingSauda, setIsFetchingSauda] = useState(false);
    const [saudaFetchError, setSaudaFetchError] = useState("");
    const [fetchedSauda, setFetchedSauda] = useState(null);

    // Generate Nikasi number
    const nikasiNumber = useMemo(() => "Auto-generated", []);

    // 1. Basic Dispatch Details
    const [nikasiDate, setNikasiDate] = useState(new Date().toISOString().slice(0, 10));
    const [room, setRoom] = useState("");
    const [dispatchType, setDispatchType] = useState("");
    const operatorName = "Admin"; // Auto-filled from login

    // 2. Farmer Selection
    const [farmerQuery, setFarmerQuery] = useState("");
    const [selectedFarmer, setSelectedFarmer] = useState(null);

    // 3. Available Stock selection
    const [selectedLot, setSelectedLot] = useState(null);

    // 4. Dispatch Details
    const [packetsToDispatch, setPacketsToDispatch] = useState("");
    const [dispatchWeight, setDispatchWeight] = useState("");

    // 5. Destination Details
    const [dispatchTo, setDispatchTo] = useState("");
    const [vendorName, setVendorName] = useState("");
    const [unloadingContractorName, setUnloadingContractorName] = useState("");
    const [vehicleNumber, setVehicleNumber] = useState("");
    const [driverName, setDriverName] = useState("");

    // 7. Remarks
    const [remarkEnglish, setRemarkEnglish] = useState("");
    const [remarkHindi, setRemarkHindi] = useState("");

    // Receipt Modal
    const [showReceiptModal, setShowReceiptModal] = useState(false);
    const [savedNikasiData, setSavedNikasiData] = useState(null);
    const [isSaving, setIsSaving] = useState(false);
    const [saveError, setSaveError] = useState("");
    const [showVerificationDialog, setShowVerificationDialog] = useState(false);
    const [verificationSession, setVerificationSession] = useState(null);

    const getLotPacketsForCurrentFlow = (lot) => {
        if (!lot) return 0;
        if (dispatchFlow === "SAUDA") {
            return Number(lot.packetsDispatchable ?? lot.packetsAvailable ?? 0);
        }

        return Number(lot.packetsFreeForWithdrawal ?? lot.packetsAvailable ?? 0);
    };

    // Farmer search results
    const farmerResults = useMemo(() => {
        const q = farmerQuery.trim().toLowerCase();
        if (!q) return [];
        return farmers.filter(
            (f) =>
                f.name.toLowerCase().includes(q) ||
                (f.phone || "").includes(q) ||
                (f.village || "").toLowerCase().includes(q)
        ).slice(0, 6);
    }, [farmers, farmerQuery]);

    // Get farmer's available stock from Amad entries
    const farmerStock = useMemo(() => {
        if (!selectedFarmer) return [];
        return lots.filter((lot) => {
            if (lot.farmerId !== selectedFarmer.id) {
                return false;
            }

            // Don't filter by room - show all available lots for the farmer
            // if (room && lot.room !== room) {
            //     return false;
            // }

            return getLotPacketsForCurrentFlow(lot) > 0;
        }).map((lot) => ({
            ...lot,
            maxDispatchablePackets: getLotPacketsForCurrentFlow(lot),
        }));
    }, [dispatchFlow, lots, selectedFarmer]);

    const selectFarmer = (farmer) => {
        setSelectedFarmer(farmer);
        setFarmerQuery("");
        setSelectedLot(null);
        setPacketsToDispatch("");
        setDispatchWeight("");
    };

    const selectLot = (lot) => {
        setSelectedLot(lot);
        setRoom(lot.room);
        setPacketsToDispatch("");
        setDispatchWeight("");
    };

    const contractors = useMemo(
        () => vendors.filter(
            (vendor) =>
                (vendor.vendorSubtype || "").toLowerCase() === "contractor" &&
                isUnloadingContractorService(vendor.contractorService)
        ),
        [vendors]
    );
    const isVendorSale = dispatchType.includes("Vendor Sale");
    const selectedVendor = useMemo(
        () => vendors.find((vendor) => vendor.name === vendorName) || null,
        [vendorName, vendors]
    );
    const selectedUnloadingContractor = useMemo(
        () => contractors.find((vendor) => vendor.name === unloadingContractorName) || null,
        [contractors, unloadingContractorName]
    );
    const unloadingChargePerPacket = Number(
        selectedUnloadingContractor?.serviceChargePerPacket || settings?.billing?.unloadingCharge || 0
    );
    const unloadingChargeAmount = Number(((parseInt(packetsToDispatch) || 0) * unloadingChargePerPacket).toFixed(2));

    // 6. Billing calculations
    const billingInfo = useMemo(() => {
        if (!selectedFarmer) return { storageRent: 0, unloadingCharge: 0, totalPayable: 0 };
        const storageRent = selectedFarmer.pendingRent || 0;
        return {
            storageRent,
            unloadingCharge: unloadingChargeAmount,
            totalPayable: storageRent + unloadingChargeAmount,
        };
    }, [selectedFarmer, unloadingChargeAmount]);

    // 8. Summary calculations
    const summary = useMemo(() => {
        const packets = parseInt(packetsToDispatch) || 0;
        const remaining = selectedLot ? (selectedLot.maxDispatchablePackets ?? getLotPacketsForCurrentFlow(selectedLot)) - packets : 0;
        const weight = dispatchWeight || (packets * 0.5).toFixed(1);
        return { packets, remaining, weight };
    }, [packetsToDispatch, dispatchWeight, selectedLot]);

    const maxDispatchablePackets = selectedLot
        ? Number(selectedLot.maxDispatchablePackets ?? getLotPacketsForCurrentFlow(selectedLot))
        : 0;

    // Validation
    const validationError = useMemo(() => {
        if (!selectedLot) return null;
        const packets = parseInt(packetsToDispatch) || 0;

        if (packets > maxDispatchablePackets) {
            return `Cannot dispatch more than ${maxDispatchablePackets} packets available for this Nikasi flow.`;
        }

        if (dispatchFlow === "SAUDA" && fetchedSauda) {
            const remainingSaudaPackets = fetchedSauda.packets - (fetchedSauda.dispatchedPackets || 0);
            if (packets > remainingSaudaPackets) {
                return `Cannot dispatch more than remaining Sauda balance (${remainingSaudaPackets} packets)`;
            }
        }

        return null;
    }, [packetsToDispatch, selectedLot, dispatchFlow, fetchedSauda, maxDispatchablePackets]);

    const approvalPhone = selectedFarmer?.phone || "";
    const verifiedToken = verificationSession?.phone === approvalPhone ? verificationSession.verificationToken : "";

    const submitNikasi = async (verificationToken) => {
        const stripLabel = (value) => value.split(" (")[0];

        try {
            setIsSaving(true);
            setSaveError("");

            const created = await entityService.createNikasi({
                nikasiDate,
                lotId: selectedLot.lotId,
                farmerId: selectedFarmer.id,
                vendorId: selectedVendor?.id || null,
                unloadingContractorId: selectedUnloadingContractor?.id || null,
                dispatchType: dispatchType ? stripLabel(dispatchType) : "Dispatch",
                dispatchTo: selectedVendor?.name || stripLabel(dispatchTo),
                packetsDispatched: summary.packets,
                weightQtl: Number(summary.weight),
                vehicleNumber,
                driverName,
                remarkEnglish,
                remarkHindi,
                verificationToken,
            });

            setSavedNikasiData({
                nikasiNumber: created.nikasiNumber,
                nikasiDate,
                farmer: created.farmer || selectedFarmer,
                lot: {
                    amadNumber: created.lot?.amadNumber || selectedLot.id,
                    commodity: created.lot?.commodity || selectedLot.commodity,
                    variety: created.lot?.kism || selectedLot.variety,
                    room: created.lot?.room?.name || selectedLot.room,
                },
                packetsDispatched: created.packetsDispatched,
                remainingPackets: summary.remaining,
                weight: Number(created.weightQtl).toFixed(1),
                dispatchTo: created.dispatchTo,
                vendorName: created.vendor?.name || selectedVendor?.name || "",
                unloadingContractor: created.unloadingContractor?.name || selectedUnloadingContractor?.name || "",
                unloadingChargeAmount: Number(created.unloadingChargeAmount || unloadingChargeAmount),
                vehicleNumber: created.vehicleNumber,
                driverName: created.driverName,
                dispatchType: created.dispatchType,
                billingInfo,
                remarkHindi: created.remarkHindi,
            });
            setVerificationSession(null);
            setShowReceiptModal(true);
        } catch (error) {
            setVerificationSession(null);
            setSaveError(error.message || "Unable to save Nikasi right now.");
        } finally {
            setIsSaving(false);
        }
    };

    const handleSave = async () => {
        if (!selectedFarmer) {
            alert("कृपया किसान चुनें / Please select a farmer");
            return;
        }
        if (!selectedLot) {
            alert("कृपया माल का लॉट चुनें / Please select a lot to dispatch");
            return;
        }
        if (!packetsToDispatch || parseInt(packetsToDispatch) <= 0) {
            alert("कृपया पैकेट संख्या दर्ज करें / Please enter packets to dispatch");
            return;
        }
        if (validationError) {
            alert(validationError);
            return;
        }
        if (!dispatchTo) {
            alert("कृपया गंतव्य चुनें / Please select destination");
            return;
        }
        if (isVendorSale && !selectedVendor) {
            alert("कृपया व्यापारी चुनें / Please select a vendor for vendor sale");
            return;
        }

        if (!approvalPhone) {
            setSaveError("The selected farmer must have a mobile number for OTP approval.");
            return;
        }

        if (!verifiedToken) {
            setShowVerificationDialog(true);
            return;
        }

        await submitNikasi(verifiedToken);
    };

    const handlePrintReceipt = () => {
        const printContent = document.getElementById("nikasi-receipt");
        const printWindow = window.open("", "_blank");
        printWindow.document.write(`
            <html>
            <head>
                <title>Nikasi Receipt - ${savedNikasiData?.nikasiNumber}</title>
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
                    .totals { background: #E65100; color: white; padding: 15px; border-radius: 5px; margin-top: 15px; }
                    .totals .row { color: white; margin-bottom: 8px; }
                    .totals .row .label { color: rgba(255,255,255,0.8); }
                    .totals .row .value { color: white; font-size: 16px; }
                    .footer { text-align: center; margin-top: 20px; padding-top: 15px; border-top: 1px dashed #ccc; font-size: 11px; color: #666; }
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
        setRoom("");
        setDispatchType("");
        setSelectedFarmer(null);
        setSelectedLot(null);
        setPacketsToDispatch("");
        setDispatchWeight("");
        setDispatchTo("");
        setVendorName("");
        setUnloadingContractorName("");
        setVehicleNumber("");
        setDriverName("");
        setRemarkEnglish("");
        setRemarkHindi("");
        setSaveError("");
        setSaudaSearchQuery("");
        setSaudaFetchError("");
        setFetchedSauda(null);
        setDispatchFlow("SELECT");
    };

    const handleFetchSauda = async () => {
        if (!saudaSearchQuery.trim()) {
            setSaudaFetchError("Please enter a Sauda Number.");
            return;
        }

        try {
            setIsFetchingSauda(true);
            setSaudaFetchError("");

            const fullSaudaNumber = `SD-${saudaSearchQuery.trim()}`;

            // Fetch all sauda entries (in a real app you'd ideally fetch just the single one by ID/number from API)
            const allSaudas = await entityService.getSaudaEntries();
            const sauda = allSaudas.find(s => s.id.toLowerCase() === fullSaudaNumber.toLowerCase());

            if (!sauda) {
                setSaudaFetchError("Sauda not found. Please check the number and try again.");
                return;
            }

            const remainingSaudaPackets = sauda.packets - (sauda.dispatchedPackets || 0);
            if (remainingSaudaPackets <= 0) {
                setSaudaFetchError("This Sauda has already been fully dispatched. No new Nikasi can be created.");
                return;
            }

            // Auto-fill form values
            setFetchedSauda(sauda);
            setDispatchFlow("SAUDA");

            // Populate farmer
            const farmer = farmers.find(f => f.id === sauda.farmerId);
            if (farmer) setSelectedFarmer(farmer);

            // Populate vendor and dispatch type
            setDispatchType("Vendor Sale (व्यापारी बिक्री)");
            setDispatchTo("Vendor (व्यापारी)");
            if (sauda.vendor) setVendorName(sauda.vendor);

            // Populate dispatch quantities (default to remaining sauda balance instead of total if partially dispatched)
            const defaultPacketsToDispatch = Math.min(
                remainingSaudaPackets,
                sauda.packets || 0
            );
            setPacketsToDispatch(String(defaultPacketsToDispatch));

            // Pro-rate weight based on remaining packets vs total
            if (sauda.weightQtl && sauda.packets) {
                const proratedWeight = (sauda.weightQtl / sauda.packets) * defaultPacketsToDispatch;
                setDispatchWeight(proratedWeight.toFixed(1));
            } else {
                setDispatchWeight("");
            }

            // Note: We can't perfectly auto-select the Amad lot if the sauda doesn't provide enough matching info.
            // But if sauda.lotId exists, we can try to match it.
            if (sauda.lotId) {
                const matchingLot = lots.find(l => l.lotId === sauda.lotId || l.id === sauda.lotId);
                if (matchingLot) selectLot(matchingLot);
            }

        } catch (err) {
            setSaudaFetchError("Failed to fetch Sauda details.");
            console.error(err);
        } finally {
            setIsFetchingSauda(false);
        }
    };

    const rooms = [...new Set(lots.map((lot) => lot.room).filter(Boolean))];
    const dispatchTypes = ["Farmer Withdrawal (किसान वापसी)", "Vendor Sale (व्यापारी बिक्री)"];
    const destinations = ["Farmer (किसान)", "Vendor (व्यापारी)"];
    const vendorNames = vendors
        .filter((vendor) => (vendor.vendorSubtype || "").toLowerCase() !== "contractor")
        .map((vendor) => vendor.name);
    const contractorNames = contractors.map((vendor) => vendor.name);
    const isPageLoading = farmersLoading || vendorsLoading || lotsLoading || settingsLoading;
    const pageError = farmersError || vendorsError || lotsError || settingsError;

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

    // --- Selection Screen (Phase 1.8) ---
    if (dispatchFlow === "SELECT") {
        return (
            <div style={{ display: "flex", flexDirection: "column", gap: 20, maxWidth: 800, margin: "0 auto", marginTop: 40 }}>
                <div className="flex items-center" style={{ gap: 12, marginBottom: 10 }}>
                    <button
                        onClick={() => router.push("/dispatch")}
                        className="flex items-center justify-center rounded-lg border border-gray-200 hover:bg-gray-50 transition-colors"
                        style={{ width: 36, height: 36 }}
                    >
                        <ArrowLeft className="w-4 h-4 text-gray-600" />
                    </button>
                    <div>
                        <h2 style={{ fontSize: 22 }} className="font-semibold text-gray-900">Select Nikasi Mode</h2>
                        <p style={{ fontSize: 13, marginTop: 4 }} className="text-gray-500">
                            How would you like to create this dispatch?
                        </p>
                    </div>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
                    {/* Normal Nikasi */}
                    <button
                        onClick={() => setDispatchFlow("WITHDRAWAL")}
                        className="bg-white rounded-xl border border-gray-200 hover:border-orange-400 hover:shadow-md transition-all text-left"
                        style={{ padding: "30px 24px", display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 16 }}
                    >
                        <div className="rounded-full bg-orange-50 flex items-center justify-center" style={{ width: 56, height: 56 }}>
                            <Truck className="w-7 h-7 text-orange-600" />
                        </div>
                        <div>
                            <h3 style={{ fontSize: 18 }} className="font-semibold text-gray-900">Farmer Withdrawal</h3>
                            <p style={{ fontSize: 14, color: "#9ca3af" }}>सामान्य निकासी</p>
                            <p style={{ fontSize: 13, marginTop: 10, lineHeight: 1.5 }} className="text-gray-500">
                                Create a standard dispatch for a farmer taking their stock back or a generic sale.
                            </p>
                        </div>
                    </button>

                    {/* Sauda Nikasi */}
                    <div
                        className="bg-white rounded-xl border border-gray-200 flex flex-col"
                        style={{ padding: "30px 24px", gap: 16 }}
                    >
                        <div className="rounded-full bg-blue-50 flex items-center justify-center" style={{ width: 56, height: 56 }}>
                            <StickyNote className="w-7 h-7 text-blue-600" />
                        </div>
                        <div>
                            <h3 style={{ fontSize: 18 }} className="font-semibold text-gray-900">Sauda Dispatch</h3>
                            <p style={{ fontSize: 14, color: "#9ca3af" }}>सौदा निकासी</p>
                            <p style={{ fontSize: 13, marginTop: 10, lineHeight: 1.5, marginBottom: 16 }} className="text-gray-500">
                                Create a dispatch directly from an existing Sauda agreement.
                            </p>

                            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                                <label style={{ fontSize: 13 }} className="font-medium text-gray-700">Enter Sauda No.</label>
                                <div className="flex gap-2">
                                    <div className="flex items-center w-full bg-white border border-gray-300 rounded-lg focus-within:ring-2 focus-within:ring-blue-200 focus-within:border-blue-400">
                                        <span className="pl-3 pr-1 text-gray-500 font-medium whitespace-nowrap">SD-</span>
                                        <input
                                            type="text"
                                            placeholder="XXXX"
                                            value={saudaSearchQuery}
                                            onChange={(e) => setSaudaSearchQuery(e.target.value.replace(/\D/g, ''))}
                                            className="w-full bg-transparent focus:outline-none"
                                            style={{ padding: "10px 14px 10px 0", fontSize: 14 }}
                                            onKeyDown={(e) => {
                                                if (e.key === "Enter") handleFetchSauda();
                                            }}
                                        />
                                    </div>
                                    <button
                                        onClick={handleFetchSauda}
                                        disabled={isFetchingSauda}
                                        className="bg-blue-600 hover:bg-blue-700 text-white rounded-lg flex items-center justify-center font-medium transition-colors disabled:opacity-50"
                                        style={{ padding: "0 20px", fontSize: 14, whiteSpace: "nowrap" }}
                                    >
                                        {isFetchingSauda ? "Fetching..." : "Fetch"}
                                    </button>
                                </div>
                                {saudaFetchError && (
                                    <p className="text-red-500" style={{ fontSize: 12 }}>{saudaFetchError}</p>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        );
    }
    // --- End Selection Screen ---

    return (
        <>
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
                            onClick={() => router.push("/dispatch")}
                            className="flex items-center justify-center rounded-lg border border-gray-200 hover:bg-gray-50 transition-colors"
                            style={{ width: 36, height: 36 }}
                        >
                            <ArrowLeft className="w-4 h-4 text-gray-600" />
                        </button>
                        <div>
                            <h2 style={{ fontSize: 18 }} className="font-semibold text-gray-900">नई निकासी / Add New Nikasi</h2>
                            <p style={{ fontSize: 12, marginTop: 2 }} className="text-gray-400">
                                Nikasi &gt; <span style={{ color: "#E65100" }} className="font-medium">{nikasiNumber}</span>
                            </p>
                        </div>
                    </div>
                    {/* Summary Card */}
                    <div className="flex items-center bg-orange-50 border border-orange-200 rounded-lg" style={{ padding: "10px 20px", gap: 24 }}>
                        <div className="text-center">
                            <div style={{ fontSize: 11 }} className="text-gray-500 uppercase tracking-wider">Packets Out</div>
                            <div style={{ fontSize: 24 }} className="font-bold text-orange-600">{summary.packets}</div>
                        </div>
                        <div style={{ width: 1, height: 36, backgroundColor: "#E6510030" }} />
                        <div className="text-center">
                            <div style={{ fontSize: 11 }} className="text-gray-500 uppercase tracking-wider">Remaining</div>
                            <div style={{ fontSize: 24 }} className="font-bold text-orange-600">{summary.remaining >= 0 ? summary.remaining : 0}</div>
                        </div>
                        <div style={{ width: 1, height: 36, backgroundColor: "#E6510030" }} />
                        <div className="text-center">
                            <div style={{ fontSize: 11 }} className="text-gray-500 uppercase tracking-wider">Weight</div>
                            <div style={{ fontSize: 24 }} className="font-bold text-orange-600">{summary.weight} Qtl</div>
                        </div>
                    </div>
                </div>

                {/* Form Grid */}
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
                    {/* Left Column */}
                    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                        {/* 1. Basic Dispatch Details */}
                        <Card icon={<Truck className="w-4 h-4" />} title="Basic Dispatch Details / निकासी विवरण" color="#E65100">
                            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
                                <Input label="Nikasi Number / निकासी नंबर" value={nikasiNumber} disabled />
                                <Input label="Date / तारीख" type="date" value={nikasiDate} onChange={(e) => setNikasiDate(e.target.value)} />
                                <Select label="Dispatch Type / निकासी प्रकार" value={dispatchType} onChange={(e) => setDispatchType(e.target.value)} options={dispatchTypes} />
                                <Input label="Operator Name / ऑपरेटर" value={operatorName} disabled />
                            </div>
                        </Card>

                        {/* 2. Farmer Selection */}
                        <Card icon={<User className="w-4 h-4" />} title="Farmer Selection / किसान चयन" color="#E65100">
                            <div style={{ marginBottom: 14 }}>
                                <label style={{ fontSize: 12, marginBottom: 6, display: "block" }} className="font-medium text-gray-500">
                                    Search Farmer / किसान खोजें *
                                </label>
                                <div className="relative">
                                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                                    <input
                                        value={farmerQuery}
                                        onChange={(e) => setFarmerQuery(e.target.value)}
                                        placeholder="Name, phone, or village..."
                                        className="w-full bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-orange-200 focus:border-orange-400"
                                        style={{ paddingLeft: 40, paddingRight: 14, paddingTop: 12, paddingBottom: 12, fontSize: 15 }}
                                    />
                                    {farmerQuery && farmerResults.length > 0 && (
                                        <div className="absolute left-0 right-0 bg-white border border-gray-200 rounded-lg shadow-lg z-20 max-h-48 overflow-auto" style={{ marginTop: 4 }}>
                                            {farmerResults.map((f) => (
                                                <button
                                                    key={f.id}
                                                    onClick={() => selectFarmer(f)}
                                                    className="w-full text-left hover:bg-gray-50 transition-colors"
                                                    style={{ padding: "12px 16px" }}
                                                >
                                                    <div style={{ fontSize: 14 }} className="font-medium text-gray-900">{f.name}</div>
                                                    <div style={{ fontSize: 12, marginTop: 2 }} className="text-gray-400">{f.phone} · {f.village} · Stock: {f.totalStock}</div>
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>

                            {selectedFarmer && (
                                <div className="bg-orange-50 border border-orange-200 rounded-lg" style={{ padding: "14px 16px" }}>
                                    <div className="flex items-center justify-between" style={{ marginBottom: 12 }}>
                                        <div className="flex items-center" style={{ gap: 10 }}>
                                            <div className="rounded-full flex items-center justify-center font-semibold text-white" style={{ width: 36, height: 36, fontSize: 14, backgroundColor: "#E65100" }}>
                                                {selectedFarmer.name.charAt(0)}
                                            </div>
                                            <div>
                                                <div style={{ fontSize: 15 }} className="font-semibold text-gray-900">{selectedFarmer.name}</div>
                                                <div style={{ fontSize: 12 }} className="text-gray-500">{selectedFarmer.village}</div>
                                            </div>
                                        </div>
                                        <button
                                            onClick={() => { setSelectedFarmer(null); setSelectedLot(null); }}
                                            className="text-gray-400 hover:text-gray-600 transition-colors"
                                            style={{ fontSize: 12 }}
                                        >
                                            Change
                                        </button>
                                    </div>
                                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10 }}>
                                        <div className="bg-white rounded-lg" style={{ padding: "8px 12px" }}>
                                            <div style={{ fontSize: 10 }} className="text-gray-400 uppercase">Account</div>
                                            <div style={{ fontSize: 13 }} className="font-medium text-gray-800">{selectedFarmer.accountNumber}</div>
                                        </div>
                                        <div className="bg-white rounded-lg" style={{ padding: "8px 12px" }}>
                                            <div style={{ fontSize: 10 }} className="text-gray-400 uppercase">Mobile</div>
                                            <div style={{ fontSize: 13 }} className="font-medium text-gray-800">{selectedFarmer.phone}</div>
                                        </div>
                                        <div className="bg-white rounded-lg" style={{ padding: "8px 12px" }}>
                                            <div style={{ fontSize: 10 }} className="text-gray-400 uppercase">Total Stock</div>
                                            <div style={{ fontSize: 13 }} className="font-medium text-gray-800">{selectedFarmer.totalStock}</div>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </Card>

                        {/* 5. Destination Details */}
                        <Card icon={<MapPin className="w-4 h-4" />} title="Destination Details / गंतव्य विवरण" color="#E65100">
                            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
                                <Select label="Dispatch To / निकासी को *" value={dispatchTo} onChange={(e) => setDispatchTo(e.target.value)} options={destinations} />
                                {dispatchTo.includes("Vendor") && (
                                    <Select label="Vendor Name / व्यापारी" value={vendorName} onChange={(e) => setVendorName(e.target.value)} options={vendorNames} />
                                )}
                                <Select label="Loading/Unloading Labour / लोडिंग-अनलोडिंग मजदूरी" value={unloadingContractorName} onChange={(e) => setUnloadingContractorName(e.target.value)} options={contractorNames} />
                                <Input label="Vehicle Number / गाड़ी नंबर" value={vehicleNumber} onChange={(e) => setVehicleNumber(e.target.value.toUpperCase())} placeholder="UP80-XX-0000" />
                                <Input label="Driver Name / ड्राइवर (optional)" value={driverName} onChange={(e) => setDriverName(e.target.value)} placeholder="Driver name" />
                            </div>
                            <div className="rounded-lg border border-dashed border-orange-200 bg-orange-50" style={{ marginTop: 12, padding: "10px 12px" }}>
                                <div className="flex items-center justify-between" style={{ gap: 10, flexWrap: "wrap" }}>
                                    <span style={{ fontSize: 12 }} className="text-gray-600">Per-packet unloading charge</span>
                                    <span style={{ fontSize: 14 }} className="font-semibold text-orange-700">Rs. {unloadingChargePerPacket.toLocaleString("en-IN")} / packet</span>
                                </div>
                                <div style={{ fontSize: 12, marginTop: 6 }} className="text-gray-600">
                                    {selectedUnloadingContractor?.contractorService
                                        ? `${selectedUnloadingContractor.contractorService} charges from the selected contractor are billed per packet and added to that contractor's payable account.`
                                        : "Farmer bill includes this amount, and the same amount is recorded as payable to the selected contractor."}
                                </div>
                            </div>
                        </Card>

                    </div>

                    {/* Right Column */}
                    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                        {/* 3. Available Stock from Amad */}
                        <Card icon={<Package className="w-4 h-4" />} title="Available Stock (From Amad) / उपलब्ध माल" color="#E65100">
                            {!selectedFarmer ? (
                                <div className="text-center" style={{ padding: "30px 20px" }}>
                                    <Package className="w-10 h-10 text-gray-300 mx-auto" style={{ marginBottom: 10 }} />
                                    <p style={{ fontSize: 14 }} className="text-gray-400">Select a farmer to view available stock</p>
                                    <p style={{ fontSize: 12 }} className="text-gray-300">किसान चुनें उपलब्ध माल देखने के लिए</p>
                                </div>
                            ) : farmerStock.length === 0 ? (
                                <div className="text-center" style={{ padding: "30px 20px" }}>
                                    <AlertCircle className="w-10 h-10 text-orange-300 mx-auto" style={{ marginBottom: 10 }} />
                                    <p style={{ fontSize: 14 }} className="text-gray-500">No stock available for this farmer</p>
                                </div>
                            ) : (
                                <div style={{ overflowX: "auto" }}>
                                    <table style={{ width: "100%", borderCollapse: "collapse" }}>
                                        <thead>
                                            <tr className="border-b border-gray-200">
                                                {["Select", "Amad No.", "Commodity", "Variety", "Room", "Available"].map((h) => (
                                                    <th key={h} className="text-left font-semibold text-gray-400 uppercase tracking-wider" style={{ padding: "8px 6px", fontSize: 10 }}>{h}</th>
                                                ))}
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {farmerStock.map((stock, idx) => (
                                                <tr
                                                    key={idx}
                                                    className={`border-b border-gray-100 cursor-pointer transition-colors ${selectedLot?.amadNumber === stock.amadNumber ? "bg-orange-50" : "hover:bg-gray-50"}`}
                                                    onClick={() => selectLot(stock)}
                                                >
                                                    <td style={{ padding: "10px 6px" }}>
                                                        <input
                                                            type="radio"
                                                            checked={selectedLot?.amadNumber === stock.amadNumber}
                                                            onChange={() => selectLot(stock)}
                                                            className="w-4 h-4 accent-blue-600 cursor-pointer"
                                                        />
                                                    </td>
                                                    <td style={{ padding: "10px 6px", fontSize: 12 }} className="font-medium text-gray-800">{stock.amadNumber}</td>
                                                    <td style={{ padding: "10px 6px", fontSize: 12 }} className="text-gray-600">{stock.commodity}</td>
                                                    <td style={{ padding: "10px 6px", fontSize: 12 }} className="text-gray-600">{stock.variety}</td>
                                                    <td style={{ padding: "10px 6px", fontSize: 12 }} className="text-gray-600">{stock.room}</td>
                                                    <td style={{ padding: "10px 6px", fontSize: 13 }} className="font-semibold text-orange-600">{stock.maxDispatchablePackets} pkts</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </Card>

                        {/* 4. Dispatch Details */}
                        <Card icon={<Package className="w-4 h-4" />} title="Dispatch Details / निकासी विवरण" color="#E65100">
                            {!selectedLot ? (
                                <div className="text-center" style={{ padding: "20px" }}>
                                    <p style={{ fontSize: 13 }} className="text-gray-400">Select a lot from available stock above</p>
                                </div>
                            ) : (
                                <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                                    <div className="bg-gray-50 rounded-lg" style={{ padding: "12px 16px" }}>
                                        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10 }}>
                                            <div>
                                                <div style={{ fontSize: 10 }} className="text-gray-400 uppercase">Commodity</div>
                                                <div style={{ fontSize: 14 }} className="font-semibold text-gray-800">{selectedLot.commodity}</div>
                                            </div>
                                            <div>
                                                <div style={{ fontSize: 10 }} className="text-gray-400 uppercase">Variety</div>
                                                <div style={{ fontSize: 14 }} className="font-semibold text-gray-800">{selectedLot.variety}</div>
                                            </div>
                                            <div>
                                                <div style={{ fontSize: 10 }} className="text-gray-400 uppercase">Room / Stack</div>
                                                <div style={{ fontSize: 14 }} className="font-semibold text-gray-800">{selectedLot.room}</div>
                                            </div>
                                        </div>
                                    </div>

                                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
                                        <div>
                                            <label style={{ fontSize: 12, marginBottom: 6, display: "block" }} className="font-medium text-gray-500">
                                                Packets to Dispatch / निकासी पैकेट *
                                            </label>
                                            <input
                                                type="number"
                                                value={packetsToDispatch}
                                                onChange={(e) => setPacketsToDispatch(e.target.value)}
                                                placeholder="0"
                                                max={maxDispatchablePackets}
                                                className={`w-full bg-white border rounded-lg text-lg font-semibold focus:outline-none focus:ring-2 transition-all ${validationError ? "border-red-300 focus:ring-red-200 focus:border-red-400" : "border-gray-200 focus:ring-orange-200 focus:border-orange-400"}`}
                                                style={{ padding: "12px 14px" }}
                                            />
                                            {dispatchFlow === "SAUDA" && fetchedSauda ? (
                                                <div style={{ fontSize: 11, marginTop: 4 }} className="text-gray-400">
                                                    Max available in Lot: <span className="font-semibold text-orange-600">{maxDispatchablePackets}</span> |
                                                    Remaining in Sauda: <span className="font-semibold text-blue-600">{fetchedSauda.packets - (fetchedSauda.dispatchedPackets || 0)}</span>
                                                </div>
                                            ) : (
                                                <div style={{ fontSize: 11, marginTop: 4 }} className="text-gray-400">
                                                    Max available: <span className="font-semibold text-orange-600">{maxDispatchablePackets}</span> packets
                                                </div>
                                            )}
                                        </div>
                                        <Input
                                            label="Weight (Qtl) / वज़न"
                                            type="number"
                                            value={dispatchWeight}
                                            onChange={(e) => setDispatchWeight(e.target.value)}
                                            placeholder="Auto-calculated"
                                        />
                                    </div>

                                    {validationError && (
                                        <div className="flex items-center gap-2 bg-red-50 border border-red-200 text-red-600 rounded-lg" style={{ padding: "10px 14px", fontSize: 13 }}>
                                            <AlertCircle className="w-4 h-4" />
                                            {validationError}
                                        </div>
                                    )}
                                </div>
                            )}
                        </Card>

                        {/* 6. Billing Information */}
                        <Card icon={<CreditCard className="w-4 h-4" />} title="Billing Information / बिलिंग जानकारी" color="#E65100">
                            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                                <div className="flex items-center justify-between" style={{ padding: "8px 0", borderBottom: "1px solid #f0f0f0" }}>
                                    <span style={{ fontSize: 13 }} className="text-gray-600">Storage Rent Due / भंडारण किराया</span>
                                    <span style={{ fontSize: 14 }} className="font-semibold text-gray-800">₹{billingInfo.storageRent.toLocaleString()}</span>
                                </div>
                                <div className="flex items-center justify-between" style={{ padding: "8px 0", borderBottom: "1px solid #f0f0f0" }}>
                                    <span style={{ fontSize: 13 }} className="text-gray-600">Unloading Charge / अनलोडिंग शुल्क</span>
                                    <span style={{ fontSize: 14 }} className="font-semibold text-gray-800">₹{billingInfo.unloadingCharge.toLocaleString()}</span>
                                </div>
                                <div className="flex items-center justify-between bg-orange-50 rounded-lg" style={{ padding: "12px 14px", marginTop: 4 }}>
                                    <span style={{ fontSize: 14 }} className="font-semibold text-gray-800">Total Payable / कुल देय</span>
                                    <span style={{ fontSize: 18 }} className="font-bold text-orange-600">₹{billingInfo.totalPayable.toLocaleString()}</span>
                                </div>
                            </div>
                        </Card>

                        {/* 7. Remarks */}
                        <Card icon={<StickyNote className="w-4 h-4" />} title="Remarks / टिप्पणी" color="#E65100">
                            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                                <Textarea label="Remark (English)" value={remarkEnglish} onChange={(e) => setRemarkEnglish(e.target.value)} placeholder="Any special notes..." />
                                <Textarea label="टिप्पणी (हिंदी)" value={remarkHindi} onChange={(e) => setRemarkHindi(e.target.value)} placeholder="कोई विशेष नोट..." />
                            </div>
                        </Card>
                    </div>
                </div>

                {/* 8. Dispatch Summary */}
                <div className="bg-white rounded-xl border border-gray-200 shadow-sm" style={{ padding: "20px 24px" }}>
                    <div className="flex items-center justify-between">
                        <div className="flex items-center" style={{ gap: 24 }}>
                            <div className="flex items-center" style={{ gap: 10 }}>
                                <div className="rounded-lg flex items-center justify-center" style={{ width: 40, height: 40, backgroundColor: "#E6510015" }}>
                                    <Calculator style={{ width: 20, height: 20, color: "#E65100" }} />
                                </div>
                                <div>
                                    <div style={{ fontSize: 11 }} className="text-gray-400 uppercase tracking-wider">Packets Dispatched / निकासी पैकेट</div>
                                    <div style={{ fontSize: 28 }} className="font-bold text-gray-900">{summary.packets}</div>
                                </div>
                            </div>
                            <div style={{ width: 1, height: 48, backgroundColor: "#E5E7EB" }} />
                            <div>
                                <div style={{ fontSize: 11 }} className="text-gray-400 uppercase tracking-wider">Remaining Packets / शेष पैकेट</div>
                                <div style={{ fontSize: 28 }} className={`font-bold ${summary.remaining >= 0 ? "text-green-600" : "text-red-600"}`}>{summary.remaining >= 0 ? summary.remaining : 0}</div>
                            </div>
                            <div style={{ width: 1, height: 48, backgroundColor: "#E5E7EB" }} />
                            <div>
                                <div style={{ fontSize: 11 }} className="text-gray-400 uppercase tracking-wider">Total Weight / कुल वज़न</div>
                                <div style={{ fontSize: 28 }} className="font-bold text-gray-900">{summary.weight} <span style={{ fontSize: 14, fontWeight: 500 }}>Qtl</span></div>
                            </div>
                            <div style={{ width: 1, height: 48, backgroundColor: "#E5E7EB" }} />
                            <div>
                                <div style={{ fontSize: 11 }} className="text-gray-400 uppercase tracking-wider">Farmer / किसान</div>
                                <div style={{ fontSize: 16 }} className="font-semibold text-gray-900">{selectedFarmer?.name || "—"}</div>
                            </div>
                            <div style={{ width: 1, height: 48, backgroundColor: "#E5E7EB" }} />
                            <div>
                                <div style={{ fontSize: 11 }} className="text-gray-400 uppercase tracking-wider">Destination / गंतव्य</div>
                                <div style={{ fontSize: 16 }} className="font-semibold text-gray-900">{dispatchTo ? (dispatchTo.includes("Vendor") && vendorName ? vendorName : dispatchTo.split(" ")[0]) : "—"}</div>
                            </div>
                        </div>
                    </div>
                </div>

                {/* 9. Action Buttons */}
                <div className="flex items-center justify-between" style={{ paddingTop: 4, paddingBottom: 20 }}>
                    <button
                        onClick={handleReset}
                        className="flex items-center gap-2 border border-gray-200 text-gray-600 hover:bg-gray-50 font-medium transition-colors"
                        style={{ padding: "12px 20px", borderRadius: 8, fontSize: 14 }}
                    >
                        <RotateCcw className="w-4 h-4" />
                        Clear / साफ़ करें
                    </button>

                    <div className="flex items-center" style={{ gap: 10 }}>
                        <button
                            onClick={() => router.push("/dispatch")}
                            className="flex items-center gap-2 border border-gray-200 text-gray-600 hover:bg-gray-50 font-medium transition-colors"
                            style={{ padding: "12px 20px", borderRadius: 8, fontSize: 14 }}
                        >
                            Exit / बाहर
                        </button>
                        <button
                            onClick={handleSave}
                            disabled={isSaving}
                            className="flex items-center gap-2 text-white font-medium shadow-sm transition-colors"
                            style={{ padding: "12px 24px", borderRadius: 8, fontSize: 14, backgroundColor: isSaving ? "#F3A05D" : "#E65100" }}
                            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "#BF4400")}
                            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "#E65100")}
                        >
                            <Save className="w-4 h-4" />
                            {isSaving ? "Saving... / सहेज रहे हैं" : "Save Dispatch / निकासी सहेजें"}
                        </button>
                    </div>
                </div>

                {/* Receipt Modal */}
                {showReceiptModal && savedNikasiData && (
                    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" style={{ padding: 20 }}>
                        <div className="bg-white rounded-xl shadow-2xl" style={{ width: 480, maxHeight: "90vh", overflow: "auto" }}>
                            {/* Modal Header */}
                            <div className="flex items-center justify-between border-b border-gray-200" style={{ padding: "16px 20px" }}>
                                <div className="flex items-center" style={{ gap: 10 }}>
                                    <div className="rounded-full flex items-center justify-center" style={{ width: 36, height: 36, backgroundColor: "#E6510015" }}>
                                        <CheckCircle style={{ width: 20, height: 20, color: "#E65100" }} />
                                    </div>
                                    <div>
                                        <h3 style={{ fontSize: 16 }} className="font-semibold text-gray-900">निकासी सहेजी गई! / Dispatch Saved!</h3>
                                        <p style={{ fontSize: 12 }} className="text-gray-500">Print slip for farmer</p>
                                    </div>
                                </div>
                                <button
                                    onClick={() => { setShowReceiptModal(false); router.push("/dispatch"); }}
                                    className="text-gray-400 hover:text-gray-600 transition-colors"
                                >
                                    <X className="w-5 h-5" />
                                </button>
                            </div>

                            {/* Receipt Content */}
                            <div id="nikasi-receipt" style={{ padding: 20 }}>
                                {/* Header */}
                                <div style={{ textAlign: "center", borderBottom: "2px solid #E65100", paddingBottom: 15, marginBottom: 15 }}>
                                    <h1 style={{ margin: 0, fontSize: 20, fontWeight: "bold", color: "#E65100" }}>Manjula Sheetgrah Pvt. Ltd.</h1>
                                    <p style={{ margin: "8px 0 0", fontSize: 16, fontWeight: "600", color: "#333" }}>निकासी रसीद / Dispatch Receipt</p>
                                    <p style={{ margin: "4px 0 0", fontSize: 11, color: "#888" }}>Annsetu</p>
                                </div>

                                {/* Nikasi Number */}
                                <div style={{ background: "#FFF3E0", padding: 12, textAlign: "center", marginBottom: 15, borderRadius: 6 }}>
                                    <span style={{ fontSize: 11, color: "#666", display: "block" }}>निकासी नंबर / NIKASI NO.</span>
                                    <span style={{ fontSize: 20, fontWeight: "bold", color: "#E65100" }}>{savedNikasiData.nikasiNumber}</span>
                                </div>

                                {/* Date & Time */}
                                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 15, fontSize: 12, color: "#666" }}>
                                    <span>Date / तारीख: <strong style={{ color: "#333" }}>{savedNikasiData.nikasiDate}</strong></span>
                                    <span>Time / समय: <strong style={{ color: "#333" }}>{new Date().toLocaleTimeString("hi-IN", { hour: "2-digit", minute: "2-digit" })}</strong></span>
                                </div>

                                {/* Farmer Details */}
                                <div style={{ marginBottom: 15 }}>
                                    <div style={{ fontSize: 11, color: "#666", textTransform: "uppercase", marginBottom: 8, borderBottom: "1px solid #eee", paddingBottom: 5 }}>किसान विवरण / Farmer Details</div>
                                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 5, fontSize: 13 }}>
                                        <span style={{ color: "#666" }}>Name / नाम</span>
                                        <span style={{ fontWeight: 600 }}>{savedNikasiData.farmer.name}</span>
                                    </div>
                                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 5, fontSize: 13 }}>
                                        <span style={{ color: "#666" }}>Mobile / मोबाइल</span>
                                        <span style={{ fontWeight: 600 }}>{savedNikasiData.farmer.phone}</span>
                                    </div>
                                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
                                        <span style={{ color: "#666" }}>Account / खाता</span>
                                        <span style={{ fontWeight: 600 }}>{savedNikasiData.farmer.accountNumber}</span>
                                    </div>
                                </div>

                                {/* Dispatch Details */}
                                <div style={{ marginBottom: 15 }}>
                                    <div style={{ fontSize: 11, color: "#666", textTransform: "uppercase", marginBottom: 8, borderBottom: "1px solid #eee", paddingBottom: 5 }}>निकासी विवरण / Dispatch Details</div>
                                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 5, fontSize: 13 }}>
                                        <span style={{ color: "#666" }}>Amad No. / आमद</span>
                                        <span style={{ fontWeight: 600 }}>{savedNikasiData.lot.amadNumber}</span>
                                    </div>
                                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 5, fontSize: 13 }}>
                                        <span style={{ color: "#666" }}>Commodity / माल</span>
                                        <span style={{ fontWeight: 600 }}>{savedNikasiData.lot.commodity}</span>
                                    </div>
                                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 5, fontSize: 13 }}>
                                        <span style={{ color: "#666" }}>Variety / किस्म</span>
                                        <span style={{ fontWeight: 600 }}>{savedNikasiData.lot.variety}</span>
                                    </div>
                                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
                                        <span style={{ color: "#666" }}>Room / कमरा</span>
                                        <span style={{ fontWeight: 600 }}>{savedNikasiData.lot.room}</span>
                                    </div>
                                </div>

                                {/* Destination */}
                                <div style={{ marginBottom: 15 }}>
                                    <div style={{ fontSize: 11, color: "#666", textTransform: "uppercase", marginBottom: 8, borderBottom: "1px solid #eee", paddingBottom: 5 }}>गंतव्य / Destination</div>
                                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 5, fontSize: 13 }}>
                                        <span style={{ color: "#666" }}>Dispatch To</span>
                                        <span style={{ fontWeight: 600 }}>{savedNikasiData.dispatchTo}</span>
                                    </div>
                                    {savedNikasiData.vendorName && (
                                        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 5, fontSize: 13 }}>
                                            <span style={{ color: "#666" }}>Vendor / व्यापारी</span>
                                            <span style={{ fontWeight: 600 }}>{savedNikasiData.vendorName}</span>
                                        </div>
                                    )}
                                    {savedNikasiData.vehicleNumber && (
                                        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
                                            <span style={{ color: "#666" }}>Vehicle / गाड़ी</span>
                                            <span style={{ fontWeight: 600 }}>{savedNikasiData.vehicleNumber}</span>
                                        </div>
                                    )}
                                </div>

                                {/* Totals Box */}
                                <div style={{ background: "#E65100", color: "white", padding: 15, borderRadius: 6, marginBottom: 15 }}>
                                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 10 }}>
                                        <span style={{ color: "rgba(255,255,255,0.8)", fontSize: 13 }}>निकासी पैकेट / Packets Out</span>
                                        <span style={{ fontWeight: "bold", fontSize: 18 }}>{savedNikasiData.packetsDispatched}</span>
                                    </div>
                                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 10 }}>
                                        <span style={{ color: "rgba(255,255,255,0.8)", fontSize: 13 }}>शेष पैकेट / Remaining</span>
                                        <span style={{ fontWeight: "bold", fontSize: 18 }}>{savedNikasiData.remainingPackets}</span>
                                    </div>
                                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                                        <span style={{ color: "rgba(255,255,255,0.8)", fontSize: 13 }}>कुल वज़न / Weight</span>
                                        <span style={{ fontWeight: "bold", fontSize: 18 }}>{savedNikasiData.weight} Qtl</span>
                                    </div>
                                </div>

                                {/* Footer */}
                                <div style={{ textAlign: "center", marginTop: 20, paddingTop: 15, borderTop: "1px dashed #ccc", fontSize: 11, color: "#666" }}>
                                    <p style={{ margin: "0 0 5px" }}>यह रसीद संभाल कर रखें / Keep this slip safe</p>
                                    <p style={{ margin: 0 }}>धन्यवाद / Thank You</p>
                                </div>
                            </div>

                            {/* Modal Actions */}
                            <div className="flex items-center justify-between border-t border-gray-200" style={{ padding: "16px 20px" }}>
                                <button
                                    onClick={() => { setShowReceiptModal(false); router.push("/dispatch"); }}
                                    className="flex items-center gap-2 border border-gray-200 text-gray-600 hover:bg-gray-50 font-medium transition-colors"
                                    style={{ padding: "10px 18px", borderRadius: 8, fontSize: 14 }}
                                >
                                    Skip / छोड़ें
                                </button>
                                <button
                                    onClick={handlePrintReceipt}
                                    className="flex items-center gap-2 text-white font-medium shadow-sm transition-colors"
                                    style={{ padding: "10px 20px", borderRadius: 8, fontSize: 14, backgroundColor: "#E65100" }}
                                    onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "#BF4400")}
                                    onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "#E65100")}
                                >
                                    <Printer className="w-4 h-4" />
                                    Print Slip / रसीद छापें
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>
            <OtpVerificationDialog
                open={showVerificationDialog}
                phone={approvalPhone}
                purpose="NIKASI_APPROVAL"
                title="Approve Nikasi"
                description="Send an OTP to the farmer before saving this dispatch."
                onClose={() => setShowVerificationDialog(false)}
                onVerified={async ({ verificationToken }) => {
                    setVerificationSession({
                        phone: approvalPhone,
                        verificationToken,
                    });
                    setShowVerificationDialog(false);
                    await submitNikasi(verificationToken);
                }}
            />
        </>
    );
}

/* ─── Reusable Sub-Components ──────────────────────── */

function Card({ icon, title, children, color = "#E65100" }) {
    return (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="flex items-center border-b border-gray-100" style={{ gap: 10, padding: "14px 20px", backgroundColor: "#FAFAFA" }}>
                <div style={{ color }}>{icon}</div>
                <h3 style={{ fontSize: 14 }} className="font-semibold text-gray-800">{title}</h3>
            </div>
            <div style={{ padding: "18px 20px" }}>{children}</div>
        </div>
    );
}

function Input({ label, value, onChange, placeholder, type = "text", disabled = false }) {
    return (
        <div>
            <label style={{ fontSize: 12, marginBottom: 6, display: "block" }} className="font-medium text-gray-500">
                {label}
            </label>
            <input
                type={type}
                value={value}
                onChange={onChange}
                placeholder={placeholder}
                disabled={disabled}
                className={`w-full bg-white border border-gray-200 rounded-lg text-sm text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-orange-200 focus:border-orange-400 transition-all ${disabled ? "bg-gray-100 text-gray-500" : ""}`}
                style={{ padding: "11px 14px" }}
            />
        </div>
    );
}

function Select({ label, value, onChange, options, disabled = false }) {
    return (
        <div>
            <label style={{ fontSize: 12, marginBottom: 6, display: "block" }} className="font-medium text-gray-500">
                {label}
            </label>
            <select
                value={value}
                onChange={onChange}
                disabled={disabled}
                className={`w-full bg-white border border-gray-200 rounded-lg text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-orange-200 focus:border-orange-400 transition-all ${disabled ? "bg-gray-100 text-gray-500" : ""}`}
                style={{ padding: "11px 14px" }}
            >
                <option value="">Select</option>
                {options.map((opt) => (
                    <option key={opt} value={opt}>{opt}</option>
                ))}
            </select>
        </div>
    );
}

function Textarea({ label, value, onChange, placeholder }) {
    return (
        <div>
            <label style={{ fontSize: 12, marginBottom: 6, display: "block" }} className="font-medium text-gray-500">
                {label}
            </label>
            <textarea
                rows={2}
                value={value}
                onChange={onChange}
                placeholder={placeholder}
                className="w-full bg-white border border-gray-200 rounded-lg text-sm text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-orange-200 focus:border-orange-400 transition-all resize-none"
                style={{ padding: "10px 14px" }}
            />
        </div>
    );
}
