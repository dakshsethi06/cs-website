"use client";

import { Building2, CreditCard, Save, Shield, UserPlus, Users } from "lucide-react";
import { useEffect, useState } from "react";
import { indiaLocations, indiaStates } from "../data/indiaLocations";
import entityService from "../services/entityService";
import useFetch from "../hooks/useFetch";
import { useShell } from "@/components/layout/ShellContext";

const storageChargeUnitOptions = [
  { value: "MONTH", label: "Per Month" },
  { value: "YEAR", label: "Per Year" },
  { value: "SEASON", label: "Per Season" },
];

const billingCycleOptions = [
  { value: "YEARLY", label: "Yearly" },
  { value: "HALF_YEARLY", label: "Half Yearly" },
  { value: "QUARTERLY", label: "Quarterly" },
  { value: "MONTHLY", label: "Monthly" },
  { value: "CUSTOM", label: "Custom" },
];

const employeeStatusOptions = [
  { value: "ACTIVE", label: "Active" },
  { value: "INACTIVE", label: "Inactive" },
];

const defaultEmployeeForm = {
  fullName: "",
  phoneNumber: "",
  aadhaarNumber: "",
  address: "",
  position: "",
  joiningDate: "",
  monthlySalary: "",
  status: "ACTIVE",
};

function buildRoomProfiles(facility = {}) {
  const roomCount = Math.max(1, Number(facility.roomCount || facility.operationalRooms || 1));
  const existingProfiles = Array.isArray(facility.roomProfiles) ? facility.roomProfiles : [];

  return Array.from({ length: roomCount }, (_, index) => {
    const existing = existingProfiles[index] || {};
    return {
      id: existing.id || "",
      code: existing.code || `R-${String(index + 1).padStart(2, "0")}`,
      name: existing.name || `Room ${index + 1}`,
      floor: existing.floor || "",
      capacityPackets: String(existing.capacityPackets ?? facility.capacityPerRoomPackets ?? ""),
      currentPackets: Number(existing.currentPackets || 0),
    };
  });
}

function normalizeSettingsPayload(payload) {
  return {
    ...payload,
    facility: {
      ...payload.facility,
      roomProfiles: buildRoomProfiles(payload.facility),
    },
  };
}

function SettingsSection({ icon: Icon, title, subtitle, action, children }) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-sm" style={{ padding: "22px 24px" }}>
      <div className="flex items-start justify-between" style={{ gap: 14, marginBottom: 18 }}>
        <div className="flex items-center" style={{ gap: 10 }}>
          <div className="rounded-lg flex items-center justify-center" style={{ width: 38, height: 38, backgroundColor: "#E8F5E9" }}>
            <Icon className="w-4.5 h-4.5" style={{ color: "#2D5A27", width: 18, height: 18 }} />
          </div>
          <div>
            <h3 style={{ fontSize: 16 }} className="font-semibold text-gray-900">{title}</h3>
            {subtitle ? <p style={{ fontSize: 12, marginTop: 2 }} className="text-gray-500">{subtitle}</p> : null}
          </div>
        </div>
        {action}
      </div>
      {children}
    </div>
  );
}

function Field({ label, hint, children }) {
  return (
    <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <span style={{ fontSize: 12 }} className="font-medium text-gray-500">{label}</span>
      {children}
      {hint ? <span style={{ fontSize: 11 }} className="text-gray-400">{hint}</span> : null}
    </label>
  );
}

function TextInput({ value, onChange, type = "text", placeholder, readOnly = false, inputMode, maxLength }) {
  return (
    <input
      type={type}
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      readOnly={readOnly}
      inputMode={inputMode}
      maxLength={maxLength}
      className="w-full border border-gray-200 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#2D5A27]/20 focus:border-[#2D5A27]"
      style={{ padding: "10px 12px", backgroundColor: readOnly ? "#F9FAFB" : "white" }}
    />
  );
}

function TextArea({ value, onChange, placeholder, rows = 3 }) {
  return (
    <textarea
      rows={rows}
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      className="w-full border border-gray-200 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#2D5A27]/20 focus:border-[#2D5A27] resize-none"
      style={{ padding: "10px 12px", backgroundColor: "white" }}
    />
  );
}

function SelectInput({ value, onChange, options }) {
  return (
    <select
      value={value}
      onChange={onChange}
      className="w-full border border-gray-200 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#2D5A27]/20 focus:border-[#2D5A27]"
      style={{ padding: "10px 12px", backgroundColor: "white" }}
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>{option.label}</option>
      ))}
    </select>
  );
}

function formatCurrency(value) {
  return new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: 0,
  }).format(Number(value || 0));
}

function formatMetricTon(value) {
  return `${Number(value || 0).toFixed(2)} MT`;
}

export default function Settings() {
  const { data, loading, error, refetch } = useFetch(() => entityService.getSettings(), []);
  const { isMobile } = useShell();
  const [form, setForm] = useState(null);
  const [isEditing, setIsEditing] = useState(false);
  const [employeeForm, setEmployeeForm] = useState(defaultEmployeeForm);
  const [employeeDrafts, setEmployeeDrafts] = useState({});
  const [saveState, setSaveState] = useState({ saving: false, error: "", success: "" });
  const [employeeState, setEmployeeState] = useState({ saving: false, error: "", success: "", updatingId: "" });

  useEffect(() => {
    if (data) {
      setForm(normalizeSettingsPayload(data));
      setIsEditing(false);
      setEmployeeDrafts(
        Object.fromEntries((data.employees || []).map((employee) => [employee.id, { ...employee }]))
      );
    }
  }, [data]);

  const setSectionField = (section, field, value) => {
    setForm((current) => ({
      ...current,
      [section]: {
        ...current[section],
        [field]: value,
      },
    }));
  };

  const setRoomCount = (value) => {
    const safeCount = Math.max(1, Number(value || 1));

    setForm((current) => {
      const currentProfiles = buildRoomProfiles(current.facility);
      const nextProfiles = Array.from({ length: safeCount }, (_, index) => {
        const existing = currentProfiles[index];
        return existing || {
          id: "",
          code: `R-${String(index + 1).padStart(2, "0")}`,
          name: `Room ${index + 1}`,
          floor: "",
          capacityPackets: "",
          currentPackets: 0,
        };
      });

      return {
        ...current,
        facility: {
          ...current.facility,
          roomCount: String(value),
          roomProfiles: nextProfiles,
        },
      };
    });
  };

  const setRoomProfileField = (index, field, value) => {
    setForm((current) => ({
      ...current,
      facility: {
        ...current.facility,
        roomProfiles: buildRoomProfiles(current.facility).map((room, roomIndex) => (
          roomIndex === index ? { ...room, [field]: value } : room
        )),
      },
    }));
  };

  const setEmployeeFormField = (field, value) => {
    setEmployeeForm((current) => ({ ...current, [field]: value }));
  };

  const setEmployeeDraftField = (id, field, value) => {
    setEmployeeDrafts((current) => ({
      ...current,
      [id]: {
        ...current[id],
        [field]: value,
      },
    }));
  };

  const handleSaveSettings = async () => {
    if (!form) {
      return;
    }

    try {
      setSaveState({ saving: true, error: "", success: "" });
      const updated = await entityService.updateSettings({
        facility: {
          name: form.facility.name,
          ownerName: form.facility.ownerName,
          licenseNumber: form.facility.licenseNumber,
          panNumber: form.facility.panNumber,
          mobileNumber: form.facility.mobileNumber,
          emailId: form.facility.emailId,
          state: form.facility.state,
          district: form.facility.district,
          pinCode: form.facility.pinCode,
          villageTown: form.facility.villageTown,
          landmark: form.facility.landmark,
          buildingName: form.facility.buildingName,
          roomCount: Number(form.facility.roomCount || 0),
          packetWeightKg: Number(form.facility.packetWeightKg || 0),
          roomProfiles: buildRoomProfiles(form.facility).map((room) => ({
            id: room.id || undefined,
            code: room.code.trim(),
            name: room.name.trim(),
            floor: room.floor.trim(),
            capacityPackets: Number(room.capacityPackets || 0),
          })),
        },
        billing: {
          rentPerPacket: Number(form.billing.rentPerPacket || 0),
          storageChargeUnit: form.billing.storageChargeUnit,
          loadingCharge: Number(form.billing.loadingCharge || 0),
          unloadingCharge: Number(form.billing.unloadingCharge || 0),
          gstRate: Number(form.billing.gstRate || 0),
          lateFee: Number(form.billing.lateFee || 0),
          billingCycle: form.billing.billingCycle,
          customCycleStart: form.billing.customCycleStart || "",
          customCycleEnd: form.billing.customCycleEnd || "",
        },
      });
      setForm(normalizeSettingsPayload(updated));
      setIsEditing(false);
      setEmployeeDrafts(
        Object.fromEntries((updated.employees || []).map((employee) => [employee.id, { ...employee }]))
      );
      setSaveState({ saving: false, error: "", success: "Settings saved successfully." });
      await refetch();
    } catch (saveError) {
      setSaveState({ saving: false, error: saveError.message || "Unable to save settings.", success: "" });
    }
  };

  const handleAddEmployee = async () => {
    try {
      setEmployeeState({ saving: true, error: "", success: "", updatingId: "" });
      await entityService.createEmployee({
        fullName: employeeForm.fullName.trim(),
        phoneNumber: employeeForm.phoneNumber.trim(),
        aadhaarNumber: employeeForm.aadhaarNumber.trim(),
        address: employeeForm.address.trim(),
        position: employeeForm.position.trim(),
        joiningDate: employeeForm.joiningDate,
        monthlySalary: Number(employeeForm.monthlySalary || 0),
        status: employeeForm.status,
      });
      setEmployeeForm(defaultEmployeeForm);
      setEmployeeState({ saving: false, error: "", success: "Employee added successfully.", updatingId: "" });
      await refetch();
    } catch (saveError) {
      setEmployeeState({ saving: false, error: saveError.message || "Unable to add employee.", success: "", updatingId: "" });
    }
  };

  const handleUpdateEmployee = async (id) => {
    const employee = employeeDrafts[id];
    if (!employee) {
      return;
    }

    try {
      setEmployeeState({ saving: false, error: "", success: "", updatingId: id });
      await entityService.updateEmployee(id, {
        fullName: employee.fullName.trim(),
        phoneNumber: employee.phoneNumber.trim(),
        aadhaarNumber: employee.aadhaarNumber.trim(),
        address: employee.address.trim(),
        position: employee.position.trim(),
        joiningDate: employee.joiningDate,
        monthlySalary: Number(employee.monthlySalary || 0),
        status: employee.status,
      });
      setEmployeeState({ saving: false, error: "", success: "Employee record updated.", updatingId: "" });
      await refetch();
    } catch (saveError) {
      setEmployeeState({ saving: false, error: saveError.message || "Unable to update employee.", success: "", updatingId: "" });
    }
  };

  if (loading || !form) {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
        <div className="bg-white rounded-xl border border-gray-200 animate-pulse" style={{ padding: "22px 24px", height: 500 }} />
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-xl text-red-700" style={{ padding: "16px 18px" }}>
        {error}
      </div>
    );
  }

  const roleStyles = {
    "Company Admin": { bg: "#EAF2FF", color: "#1D4ED8" },
    Administrator: { bg: "#E8F5E9", color: "#2D5A27" },
    Manager: { bg: "#E3F2FD", color: "#1565C0" },
    Accountant: { bg: "#FFF3E0", color: "#E65100" },
    Operator: { bg: "#F3E5F5", color: "#7B1FA2" },
  };
  const districtOptions = form.facility.state ? indiaLocations[form.facility.state] || [] : [];
  const roomProfiles = buildRoomProfiles(form.facility);
  const derivedTotalCapacityMt = (
    roomProfiles.reduce((sum, room) => sum + Number(room.capacityPackets || 0), 0) *
    Number(form.facility.packetWeightKg || 0)
  ) / 1000;
  const derivedLocationSummary = [
    form.facility.buildingName,
    form.facility.landmark,
    form.facility.villageTown,
    form.facility.district,
    form.facility.state,
    form.facility.pinCode,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      {saveState.error ? <div className="bg-red-50 border border-red-200 rounded-xl text-red-700" style={{ padding: "14px 16px" }}>{saveState.error}</div> : null}
      {saveState.success ? <div className="bg-green-50 border border-green-200 rounded-xl text-green-700" style={{ padding: "14px 16px" }}>{saveState.success}</div> : null}
      {employeeState.error ? <div className="bg-red-50 border border-red-200 rounded-xl text-red-700" style={{ padding: "14px 16px" }}>{employeeState.error}</div> : null}
      {employeeState.success ? <div className="bg-green-50 border border-green-200 rounded-xl text-green-700" style={{ padding: "14px 16px" }}>{employeeState.success}</div> : null}

      <div className="flex items-center justify-between" style={{ gap: 12, flexWrap: "wrap" }}>
        <div>
          <h2 style={{ fontSize: 20 }} className="font-bold text-gray-900">Settings</h2>
          <p style={{ fontSize: 12, marginTop: 3 }} className="text-gray-500">Manage facility setup, packet billing, and employee records.</p>
        </div>
        <div className="flex items-center" style={{ gap: 10 }}>
          {isEditing ? (
            <button
              type="button"
              onClick={() => {
                setForm(normalizeSettingsPayload(data));
                setSaveState({ saving: false, error: "", success: "" });
                setIsEditing(false);
              }}
              className="rounded-lg border border-gray-200 text-gray-700 font-medium hover:bg-gray-50 transition-colors"
              style={{ padding: "9px 16px", fontSize: 14 }}
            >
              Cancel
            </button>
          ) : null}
          <button
            type="button"
            onClick={isEditing ? handleSaveSettings : () => setIsEditing(true)}
            className="flex items-center gap-2 bg-[#2D5A27] text-white rounded-lg font-medium hover:bg-[#234a1f] transition-colors"
            style={{ padding: "9px 18px", fontSize: 14, opacity: saveState.saving ? 0.8 : 1 }}
          >
            <Save className="w-4 h-4" /> {isEditing ? (saveState.saving ? "Saving..." : "Save Settings") : "Edit Settings"}
          </button>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "repeat(auto-fit, minmax(320px, 1fr))", gap: 16 }}>
        <SettingsSection icon={Building2} title="Facility Information" subtitle="Cold storage profile and facility structure.">
          <fieldset disabled={!isEditing} style={{ border: "none", padding: 0, margin: 0, opacity: isEditing ? 1 : 0.72 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 14 }}>
            <Field label="Cold Storage Name">
              <TextInput value={form.facility.name} onChange={(e) => setSectionField("facility", "name", e.target.value)} />
            </Field>
            <Field label="Owner Name">
              <TextInput value={form.facility.ownerName} onChange={(e) => setSectionField("facility", "ownerName", e.target.value)} />
            </Field>
            <Field label="License Number">
              <TextInput value={form.facility.licenseNumber} onChange={(e) => setSectionField("facility", "licenseNumber", e.target.value)} />
            </Field>
            <Field label="PAN Number">
              <TextInput value={form.facility.panNumber} onChange={(e) => setSectionField("facility", "panNumber", e.target.value.toUpperCase())} />
            </Field>
            <Field label="Mobile Number">
              <TextInput value={form.facility.mobileNumber} onChange={(e) => setSectionField("facility", "mobileNumber", e.target.value.replace(/[^0-9]/g, ""))} inputMode="numeric" maxLength={10} />
            </Field>
            <Field label="Email ID">
              <TextInput type="email" value={form.facility.emailId} onChange={(e) => setSectionField("facility", "emailId", e.target.value)} />
            </Field>
            <Field label="State">
              <SelectInput
                value={form.facility.state}
                onChange={(e) => {
                  setSectionField("facility", "state", e.target.value);
                  setSectionField("facility", "district", "");
                }}
                options={[
                  { value: "", label: "Select State" },
                  ...indiaStates.map((state) => ({ value: state, label: state })),
                ]}
              />
            </Field>
            <Field label="District">
              <SelectInput
                value={form.facility.district}
                onChange={(e) => setSectionField("facility", "district", e.target.value)}
                options={[
                  { value: "", label: districtOptions.length > 0 ? "Select District" : "Select State First" },
                  ...districtOptions.map((district) => ({ value: district, label: district })),
                ]}
              />
            </Field>
            <Field label="Pincode">
              <TextInput value={form.facility.pinCode} onChange={(e) => setSectionField("facility", "pinCode", e.target.value.replace(/[^0-9]/g, ""))} inputMode="numeric" maxLength={6} />
            </Field>
            <Field label="Vill / Town">
              <TextInput value={form.facility.villageTown} onChange={(e) => setSectionField("facility", "villageTown", e.target.value)} />
            </Field>
            <Field label="Landmark">
              <TextInput value={form.facility.landmark} onChange={(e) => setSectionField("facility", "landmark", e.target.value)} />
            </Field>
            <Field label="Building Name">
              <TextInput value={form.facility.buildingName} onChange={(e) => setSectionField("facility", "buildingName", e.target.value)} />
            </Field>
            <Field label="Configured No. of Rooms" hint="Editable facility setting for this cold storage.">
              <TextInput type="number" value={String(form.facility.roomCount)} onChange={(e) => setRoomCount(e.target.value)} />
            </Field>
            <Field label="Wt. Per Packet" hint="In Kg.">
              <TextInput type="number" value={String(form.facility.packetWeightKg)} onChange={(e) => setSectionField("facility", "packetWeightKg", e.target.value)} />
            </Field>
            <Field label="Total Capacity" hint="Automatically reflected in Metric Ton.">
              <TextInput value={formatMetricTon(derivedTotalCapacityMt)} readOnly onChange={() => {}} />
            </Field>
            <Field label="Operational Rooms" hint="Current room records available in inventory.">
              <TextInput value={String(roomProfiles.length || 0)} readOnly onChange={() => {}} />
            </Field>
            <Field label="Address" hint="Auto-built from the location details above.">
              <TextInput value={derivedLocationSummary} readOnly onChange={() => {}} />
            </Field>
          </div>

          <div className="rounded-lg border border-dashed border-[#2D5A27]/20 bg-[#F7FBF7]" style={{ marginTop: 16, padding: 14 }}>
            <div className="flex items-center justify-between" style={{ gap: 10, marginBottom: 12, flexWrap: "wrap" }}>
              <div>
                <h4 style={{ fontSize: 14 }} className="font-semibold text-gray-900">Room-wise Capacity</h4>
                <p style={{ fontSize: 12, marginTop: 2 }} className="text-gray-500">Set packet capacity separately for each room.</p>
              </div>
              <div className="rounded-full bg-white border border-[#2D5A27]/15 text-[#2D5A27] font-medium" style={{ fontSize: 12, padding: "5px 10px" }}>
                Total: {formatMetricTon(derivedTotalCapacityMt)}
              </div>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {roomProfiles.map((room, index) => (
                <div key={room.id || room.code || index} className="rounded-lg border border-gray-200 bg-white" style={{ padding: 12 }}>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12 }}>
                    <Field label={`Room ${index + 1} Code`}>
                      <TextInput value={room.code} onChange={(e) => setRoomProfileField(index, "code", e.target.value.toUpperCase())} />
                    </Field>
                    <Field label="Room Name">
                      <TextInput value={room.name} onChange={(e) => setRoomProfileField(index, "name", e.target.value)} />
                    </Field>
                    <Field label="Floor">
                      <TextInput value={room.floor} onChange={(e) => setRoomProfileField(index, "floor", e.target.value)} />
                    </Field>
                    <Field label="Capacity Packets">
                      <TextInput type="number" value={String(room.capacityPackets)} onChange={(e) => setRoomProfileField(index, "capacityPackets", e.target.value)} />
                    </Field>
                    <Field label="Current Stock">
                      <TextInput value={String(room.currentPackets || 0)} readOnly onChange={() => {}} />
                    </Field>
                  </div>
                </div>
              ))}
            </div>
          </div>
          </fieldset>
        </SettingsSection>

        <SettingsSection icon={CreditCard} title="Billing Configuration" subtitle="Packet-based storage billing with flexible storage and billing periods.">
          <fieldset disabled={!isEditing} style={{ border: "none", padding: 0, margin: 0, opacity: isEditing ? 1 : 0.72 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 14 }}>
            <Field label="Rent Per Packet">
              <TextInput type="number" value={String(form.billing.rentPerPacket)} onChange={(e) => setSectionField("billing", "rentPerPacket", e.target.value)} />
            </Field>
            <Field label="Storage Period Basis" hint="Season means Feb to Dec, billed until commodity dispatch.">
              <SelectInput value={form.billing.storageChargeUnit} onChange={(e) => setSectionField("billing", "storageChargeUnit", e.target.value)} options={storageChargeUnitOptions} />
            </Field>
            <Field label="Loading Charge">
              <TextInput type="number" value={String(form.billing.loadingCharge)} onChange={(e) => setSectionField("billing", "loadingCharge", e.target.value)} />
            </Field>
            <Field label="Unloading Charge">
              <TextInput type="number" value={String(form.billing.unloadingCharge)} onChange={(e) => setSectionField("billing", "unloadingCharge", e.target.value)} />
            </Field>
            <Field label="GST Rate">
              <TextInput type="number" value={String(form.billing.gstRate)} onChange={(e) => setSectionField("billing", "gstRate", e.target.value)} />
            </Field>
            <Field label="Late Fee">
              <TextInput type="number" value={String(form.billing.lateFee)} onChange={(e) => setSectionField("billing", "lateFee", e.target.value)} />
            </Field>
            <Field label="Billing Cycle" hint="Choose how invoice periods are generated.">
              <SelectInput value={form.billing.billingCycle} onChange={(e) => setSectionField("billing", "billingCycle", e.target.value)} options={billingCycleOptions} />
            </Field>
          </div>

          {form.billing.billingCycle === "CUSTOM" ? (
            <div className="rounded-lg border border-dashed border-[#2D5A27]/25 bg-[#F7FBF7]" style={{ marginTop: 16, padding: 14 }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 14 }}>
                <Field label="Custom Start Date" hint="Pick from calendar in DD/MM/YYYY flow.">
                  <TextInput type="date" value={form.billing.customCycleStart || ""} onChange={(e) => setSectionField("billing", "customCycleStart", e.target.value)} />
                </Field>
                <Field label="Custom End Date" hint="Pick from calendar in DD/MM/YYYY flow.">
                  <TextInput type="date" value={form.billing.customCycleEnd || ""} onChange={(e) => setSectionField("billing", "customCycleEnd", e.target.value)} />
                </Field>
              </div>
            </div>
          ) : null}
          </fieldset>
        </SettingsSection>
      </div>

      <SettingsSection icon={UserPlus} title="Employee Management" subtitle="Add employees and keep their operational records in one place.">
        <div className="rounded-xl border border-gray-200 bg-[#FAFAFA]" style={{ padding: 18, marginBottom: 18 }}>
          <div className="flex items-center justify-between" style={{ gap: 10, marginBottom: 14, flexWrap: "wrap" }}>
            <h4 style={{ fontSize: 15 }} className="font-semibold text-gray-900">Add Employee</h4>
            <div className="rounded-full bg-[#E8F5E9] text-[#2D5A27] font-medium" style={{ fontSize: 12, padding: "5px 10px" }}>
              Employee ID auto-generated
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 14 }}>
            <Field label="Full Name">
              <TextInput value={employeeForm.fullName} onChange={(e) => setEmployeeFormField("fullName", e.target.value)} />
            </Field>
            <Field label="Phone Number">
              <TextInput value={employeeForm.phoneNumber} onChange={(e) => setEmployeeFormField("phoneNumber", e.target.value.replace(/\D/g, "").slice(0, 10))} inputMode="numeric" maxLength={10} />
            </Field>
            <Field label="Aadhaar Number">
              <TextInput value={employeeForm.aadhaarNumber} onChange={(e) => setEmployeeFormField("aadhaarNumber", e.target.value.replace(/\D/g, "").slice(0, 12))} inputMode="numeric" maxLength={12} />
            </Field>
            <Field label="Position / Role">
              <TextInput value={employeeForm.position} onChange={(e) => setEmployeeFormField("position", e.target.value)} />
            </Field>
            <Field label="Joining Date">
              <TextInput type="date" value={employeeForm.joiningDate} onChange={(e) => setEmployeeFormField("joiningDate", e.target.value)} />
            </Field>
            <Field label="Monthly Salary">
              <TextInput type="number" value={employeeForm.monthlySalary} onChange={(e) => setEmployeeFormField("monthlySalary", e.target.value)} />
            </Field>
            <Field label="Status">
              <SelectInput value={employeeForm.status} onChange={(e) => setEmployeeFormField("status", e.target.value)} options={employeeStatusOptions} />
            </Field>
            <Field label="Address">
              <TextArea rows={2} value={employeeForm.address} onChange={(e) => setEmployeeFormField("address", e.target.value)} />
            </Field>
          </div>

          <div className="flex justify-end" style={{ marginTop: 14 }}>
            <button onClick={handleAddEmployee} disabled={employeeState.saving} className="flex items-center gap-2 rounded-lg text-white font-medium transition-colors" style={{ padding: "10px 16px", backgroundColor: employeeState.saving ? "#6F9270" : "#2D5A27" }}>
              <UserPlus className="w-4 h-4" />
              {employeeState.saving ? "Adding Employee..." : "Add Employee"}
            </button>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {(form.employees || []).map((employee) => {
            const draft = employeeDrafts[employee.id] || employee;
            const statusStyle = draft.status === "ACTIVE"
              ? { bg: "#E8F5E9", color: "#2D5A27" }
              : { bg: "#F3F4F6", color: "#6B7280" };

            return (
              <div key={employee.id} className="rounded-xl border border-gray-200" style={{ padding: 18 }}>
                <div className="flex items-start justify-between" style={{ gap: 12, marginBottom: 14, flexWrap: "wrap" }}>
                  <div>
                    <div className="flex items-center" style={{ gap: 10, flexWrap: "wrap" }}>
                      <h4 style={{ fontSize: 15 }} className="font-semibold text-gray-900">{draft.fullName}</h4>
                      <span className="rounded-full font-medium" style={{ fontSize: 11, padding: "3px 10px", backgroundColor: statusStyle.bg, color: statusStyle.color }}>
                        {draft.status}
                      </span>
                    </div>
                    <p style={{ fontSize: 12, marginTop: 4 }} className="text-gray-500">Employee ID: {draft.employeeId}</p>
                  </div>
                  <button onClick={() => handleUpdateEmployee(employee.id)} disabled={employeeState.updatingId === employee.id} className="rounded-lg border border-gray-200 text-gray-700 font-medium hover:bg-gray-50 transition-colors" style={{ padding: "8px 14px", fontSize: 13 }}>
                    {employeeState.updatingId === employee.id ? "Updating..." : "Update Record"}
                  </button>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 14 }}>
                  <Field label="Full Name">
                    <TextInput value={draft.fullName} onChange={(e) => setEmployeeDraftField(employee.id, "fullName", e.target.value)} />
                  </Field>
                  <Field label="Phone Number">
                    <TextInput value={draft.phoneNumber} onChange={(e) => setEmployeeDraftField(employee.id, "phoneNumber", e.target.value.replace(/\D/g, "").slice(0, 10))} inputMode="numeric" maxLength={10} />
                  </Field>
                  <Field label="Aadhaar Number">
                    <TextInput value={draft.aadhaarNumber} onChange={(e) => setEmployeeDraftField(employee.id, "aadhaarNumber", e.target.value.replace(/\D/g, "").slice(0, 12))} inputMode="numeric" maxLength={12} />
                  </Field>
                  <Field label="Position / Role">
                    <TextInput value={draft.position} onChange={(e) => setEmployeeDraftField(employee.id, "position", e.target.value)} />
                  </Field>
                  <Field label="Joining Date">
                    <TextInput type="date" value={draft.joiningDate} onChange={(e) => setEmployeeDraftField(employee.id, "joiningDate", e.target.value)} />
                  </Field>
                  <Field label="Monthly Salary">
                    <TextInput type="number" value={String(draft.monthlySalary)} onChange={(e) => setEmployeeDraftField(employee.id, "monthlySalary", e.target.value)} />
                  </Field>
                  <Field label="Status">
                    <SelectInput value={draft.status} onChange={(e) => setEmployeeDraftField(employee.id, "status", e.target.value)} options={employeeStatusOptions} />
                  </Field>
                  <Field label="Address">
                    <TextArea rows={2} value={draft.address} onChange={(e) => setEmployeeDraftField(employee.id, "address", e.target.value)} />
                  </Field>
                </div>

                <div className="flex items-center justify-between" style={{ marginTop: 12, flexWrap: "wrap", gap: 10 }}>
                  <span style={{ fontSize: 12 }} className="text-gray-500">Salary: Rs. {formatCurrency(draft.monthlySalary)}</span>
                </div>
              </div>
            );
          })}

          {(form.employees || []).length === 0 ? (
            <div className="rounded-xl border border-dashed border-gray-300 text-gray-500" style={{ padding: 18, textAlign: "center" }}>
              No employees added yet.
            </div>
          ) : null}
        </div>
      </SettingsSection>

      <SettingsSection icon={Users} title="User Management" subtitle="Existing platform users with their access roles.">
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {form.users.map((user) => {
            const rs = roleStyles[user.role] || roleStyles.Operator;
            return (
              <div key={user.id} className="flex items-center rounded-lg hover:bg-gray-50 transition-colors" style={{ gap: 14, padding: "12px 14px" }}>
                <div className="rounded-full bg-[#2D5A27] flex items-center justify-center text-white font-semibold flex-shrink-0" style={{ width: 36, height: 36, fontSize: 14 }}>
                  {user.name.charAt(0)}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center" style={{ gap: 8, flexWrap: "wrap" }}>
                    <span style={{ fontSize: 14 }} className="font-medium text-gray-900">{user.name}</span>
                    <span className="rounded-full font-medium" style={{ fontSize: 11, padding: "2px 10px", backgroundColor: rs.bg, color: rs.color }}>
                      {user.role}
                    </span>
                  </div>
                  <p style={{ fontSize: 12, marginTop: 2 }} className="text-gray-400">{user.email} - Last login: {user.lastLogin}</p>
                </div>
                <Shield className="w-4 h-4 text-gray-300" />
              </div>
            );
          })}
        </div>
      </SettingsSection>
    </div>
  );
}
