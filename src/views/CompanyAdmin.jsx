"use client";

import { useEffect, useMemo, useState } from "react";
import {
  BadgeCheck,
  Building2,
  CheckCircle2,
  Clock3,
  ShieldAlert,
  ShieldCheck,
  XCircle,
  MessageSquare,
  Image as ImageIcon,
  Mic,
  CheckCircle,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import useFetch from "../hooks/useFetch";
import entityService from "../services/entityService";
import { PageHero } from "@/components/ui/primitives";

const statusMeta = {
  PENDING: { label: "Pending Review", bg: "#FFF7E6", color: "#B76E00", icon: Clock3 },
  APPROVED: { label: "Approved", bg: "#EAF8EC", color: "#1F7A37", icon: CheckCircle2 },
  REJECTED: { label: "Rejected", bg: "#FDECEC", color: "#C0392B", icon: XCircle },
};

function SummaryCard({ icon: Icon, label, value, tint }) {
  return (
    <div className="rounded-2xl border shadow-sm" style={{ padding: 20, background: "linear-gradient(180deg, #FFFFFF 0%, #F7FAFC 100%)", borderColor: "#D9E2EC", boxShadow: "0 14px 30px rgba(15, 23, 42, 0.06)" }}>
      <div className="flex items-center justify-between" style={{ marginBottom: 14 }}>
        <span style={{ fontSize: 13 }} className="text-gray-500">{label}</span>
        <div className="rounded-xl flex items-center justify-center" style={{ width: 42, height: 42, backgroundColor: tint }}>
          <Icon className="w-5 h-5" style={{ color: "#17351F" }} />
        </div>
      </div>
      <div style={{ fontSize: 28, fontWeight: 700, color: "#111827" }}>{value}</div>
    </div>
  );
}

function Section({ title, subtitle, children, action }) {
  return (
    <section className="rounded-xl border shadow-sm" style={{ padding: 24, backgroundColor: "#FFFFFF", borderColor: "#D9E2EC", boxShadow: "0 18px 36px rgba(15, 23, 42, 0.07)" }}>
      <div className="flex items-start justify-between" style={{ gap: 16, marginBottom: 20 }}>
        <div>
          <h3 style={{ fontSize: 18, fontWeight: 700, color: "#111827" }}>{title}</h3>
          {subtitle ? <p style={{ fontSize: 13, color: "#6B7280", marginTop: 4 }}>{subtitle}</p> : null}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function ChecklistItem({ title, description }) {
  return (
    <div className="rounded-2xl border" style={{ padding: 16, borderColor: "#D9E2EC", backgroundColor: "#F8FAFC" }}>
      <div className="flex items-start" style={{ gap: 10 }}>
        <div className="rounded-full flex items-center justify-center" style={{ width: 24, height: 24, backgroundColor: "#EAF8EC", flexShrink: 0 }}>
          <CheckCircle2 className="w-4 h-4" style={{ color: "#1F7A37" }} />
        </div>
        <div>
          <div style={{ fontSize: 14, fontWeight: 700, color: "#111827", marginBottom: 4 }}>{title}</div>
          <div style={{ fontSize: 13, color: "#6B7280", lineHeight: 1.6 }}>{description}</div>
        </div>
      </div>
    </div>
  );
}

function Field({ label, children }) {
  return (
    <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <span style={{ fontSize: 12, fontWeight: 600, color: "#4B5563" }}>{label}</span>
      {children}
    </label>
  );
}

function Input(props) {
  return (
    <input
      {...props}
      className="w-full border border-gray-200 rounded-xl text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#2D5A27]/20 focus:border-[#2D5A27]"
      style={{ padding: "11px 14px", backgroundColor: "#FFFFFF" }}
    />
  );
}

function Textarea(props) {
  return (
    <textarea
      {...props}
      className="w-full border border-gray-200 rounded-xl text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#2D5A27]/20 focus:border-[#2D5A27] resize-none"
      style={{ padding: "11px 14px", backgroundColor: "#FFFFFF" }}
    />
  );
}

function SelectInput({ options, placeholder, ...props }) {
  return (
    <select
      {...props}
      className="w-full border border-gray-200 rounded-xl text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#2D5A27]/20 focus:border-[#2D5A27]"
      style={{ padding: "11px 14px", backgroundColor: "#FFFFFF", opacity: props.disabled ? 0.65 : 1 }}
    >
      <option value="">{placeholder}</option>
      {options.map((option) => (
        <option key={option} value={option}>{option}</option>
      ))}
    </select>
  );
}

function formatDate(value) {
  if (!value) {
    return "-";
  }

  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

export default function CompanyAdmin() {
  const { user } = useAuth();
  const { data, loading, error, refetch } = useFetch(() => entityService.getCompanyColdStorages(), []);
  const { data: supportData, loading: supportLoading, refetch: refetchSupport } = useFetch(() => entityService.getSupportRequests(), []);
  const [feedback, setFeedback] = useState({ type: "", message: "" });
  const [reviewNotes, setReviewNotes] = useState({});
  const [actionState, setActionState] = useState({ id: "", mode: "" });
  const [resolvingId, setResolvingId] = useState("");
  const [lightboxImage, setLightboxImage] = useState(null);

  useEffect(() => {
    if (data?.storages) {
      const nextNotes = {};
      data.storages.forEach((item) => {
        nextNotes[item.id] = item.reviewNotes || "";
      });
      setReviewNotes(nextNotes);
    }
  }, [data]);

  const summary = data?.summary || { total: 0, pending: 0, approved: 0, rejected: 0 };
  const storages = data?.storages || [];
  const pendingStorages = useMemo(
    () => storages.filter((item) => item.status === "PENDING"),
    [storages]
  );
  const normalizedRole = String(user?.role || "").toUpperCase();

  const supportRequests = supportData?.supportRequests || [];
  const pendingSupportRequests = supportRequests.filter((r) => r.status === "PENDING");

  const resolveSupport = async (id) => {
    try {
      setResolvingId(id);
      await entityService.resolveSupportRequest(id);
      setFeedback({ type: "success", message: "Support request marked as resolved." });
      await refetchSupport();
    } catch (resolveError) {
      setFeedback({ type: "error", message: resolveError.message || "Unable to resolve support request." });
    } finally {
      setResolvingId("");
    }
  };

  const updateStatus = async (id, status) => {
    try {
      setFeedback({ type: "", message: "" });
      setActionState({ id, mode: status });
      await entityService.updateCompanyColdStorageStatus(id, {
        status,
        reviewNotes: reviewNotes[id] || "",
      });
      setFeedback({
        type: "success",
        message: status === "APPROVED"
          ? "Registration request approved and assigned to the current company admin reviewer."
          : "Registration request rejected successfully.",
      });
      await refetch();
    } catch (actionError) {
      setFeedback({
        type: "error",
        message: actionError.message || "Unable to update registration request status.",
      });
    } finally {
      setActionState({ id: "", mode: "" });
    }
  };

  if (normalizedRole !== "COMPANY_ADMIN") {
    return (
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm" style={{ padding: 28 }}>
        <div className="flex items-center" style={{ gap: 12, marginBottom: 10 }}>
          <ShieldAlert className="w-5 h-5 text-amber-600" />
          <h2 style={{ fontSize: 20, fontWeight: 700, color: "#111827" }}>Company Admin Access Required</h2>
        </div>
        <p style={{ fontSize: 14, color: "#6B7280", maxWidth: 640 }}>
          This panel is reserved for Ann Setu company administrators who review, authorize, and onboard partner cold storages.
        </p>
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <PageHero
        tone="green"
        badge="Network Operations Workspace"
        badgeIcon={ShieldCheck}
        title="Company Admin Console"
        description="Review public registration requests, approve cold storages, and keep the onboarding pipeline controlled from one queue."
        meta={[
          { label: `Role: ${normalizedRole}` },
          { label: `Pending queue: ${summary.pending}` },
          { label: `Authorized network: ${summary.approved}` },
        ]}
        aside={{
          label: "Console Focus",
          content: (
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div>
                <div style={{ fontSize: 13, color: "rgba(248,250,252,0.7)", marginBottom: 4 }}>Review authority</div>
                <div style={{ fontSize: 16, fontWeight: 700 }}>Approve or reject new facility onboarding requests</div>
              </div>
              <div>
                <div style={{ fontSize: 13, color: "rgba(248,250,252,0.7)", marginBottom: 4 }}>Registration pipeline</div>
                <div style={{ fontSize: 16, fontWeight: 700 }}>Public registration requests land here automatically for review</div>
              </div>
              <div>
                <div style={{ fontSize: 13, color: "rgba(248,250,252,0.7)", marginBottom: 4 }}>Network objective</div>
                <div style={{ fontSize: 16, fontWeight: 700 }}>Expand the Ann Setu storage network under controlled approvals</div>
              </div>
            </div>
          ),
        }}
      />

      {feedback.type === "error" ? (
        <div className="bg-red-50 border border-red-200 rounded-xl text-red-700" style={{ padding: "14px 16px" }}>
          {feedback.message}
        </div>
      ) : null}
      {feedback.type === "success" ? (
        <div className="bg-green-50 border border-green-200 rounded-xl text-green-700" style={{ padding: "14px 16px" }}>
          {feedback.message}
        </div>
      ) : null}
      {error ? (
        <div className="bg-red-50 border border-red-200 rounded-xl text-red-700" style={{ padding: "14px 16px" }}>
          {error}
        </div>
      ) : null}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 16 }}>
        <SummaryCard icon={Building2} label="Total Requests" value={summary.total} tint="#DCEBFF" />
        <SummaryCard icon={Clock3} label="Pending Review" value={summary.pending} tint="#FFF1D6" />
        <SummaryCard icon={BadgeCheck} label="Approved" value={summary.approved} tint="#DCFCE7" />
        <SummaryCard icon={XCircle} label="Rejected" value={summary.rejected} tint="#FDE2E2" />
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 20, alignItems: "start" }}>
        <Section title="Onboarding Intake" subtitle="Registration requests are submitted from the public registration page and appear here automatically.">
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div className="rounded-2xl border" style={{ padding: 16, borderColor: "#D9E2EC", backgroundColor: "#F8FAFC" }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: "#17351F", marginBottom: 6 }}>How this works now</div>
              <p style={{ fontSize: 13, color: "#6B7280", lineHeight: 1.7 }}>
                Cold storages create their own registration request from the public signup flow. The company admin console is now only for review, approval, and rejection of those incoming requests.
              </p>
            </div>
            <div className="rounded-2xl border" style={{ padding: 16, borderColor: "#D9E2EC", backgroundColor: "#FFFFFF" }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: "#111827", marginBottom: 8 }}>Approval outcome</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: 13, color: "#6B7280", lineHeight: 1.6 }}>
                <div>Approved requests are marked with the current signed-in company admin as reviewer.</div>
                <div>Reviewed requests are locked from being approved or rejected again through this endpoint.</div>
                <div>Use review notes to capture approval remarks, follow-ups, or rejection reasons.</div>
              </div>
            </div>
          </div>
        </Section>

        <Section
          title="Initial Access Checklist"
          subtitle="At the start, each cold storage receives only two platform access roles."
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <ChecklistItem
              title="Owner / Manager Access"
              description="Primary operational access for the cold storage owner or manager to supervise facility activity and approvals."
            />
            <ChecklistItem
              title="Data Operator Access"
              description="Operational entry access for daily data handling such as inventory updates, amad, nikasi, and routine records."
            />
            <div className="rounded-2xl border" style={{ padding: 16, borderColor: "#D9E2EC", backgroundColor: "#FFF9E8" }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: "#8A5B00", marginBottom: 6 }}>Access policy note</div>
              <p style={{ fontSize: 13, color: "#6B7280", lineHeight: 1.6 }}>
                During initial onboarding, only these two accesses are issued per cold storage. Any additional user roles should be enabled later through a separate approval or rollout decision.
              </p>
            </div>
          </div>
        </Section>

        <Section
          title="Authorization Queue"
          subtitle="Review pending cold storage requests and approve facilities that are ready for onboarding."
          action={
            <div className="rounded-full bg-[#EDF7EF] text-[#2D5A27] font-medium" style={{ fontSize: 12, padding: "6px 12px" }}>
              {loading ? "Refreshing..." : `${pendingStorages.length} pending`}
            </div>
          }
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            {storages.length === 0 ? (
              <div className="rounded-xl border border-dashed border-gray-300 text-gray-500" style={{ padding: 24, textAlign: "center" }}>
                No cold storage requests yet.
              </div>
            ) : (
              storages.map((item) => {
                const meta = statusMeta[item.status] || statusMeta.PENDING;
                const Icon = meta.icon;
                const busy = actionState.id === item.id;

                return (
                  <div key={item.id} className="rounded-2xl border border-gray-200" style={{ padding: 18, backgroundColor: item.status === "PENDING" ? "#FFFCF5" : "#FFFFFF" }}>
                    <div className="flex items-start justify-between" style={{ gap: 16, marginBottom: 12 }}>
                      <div>
                        <div className="flex items-center" style={{ gap: 10, marginBottom: 6, flexWrap: "wrap" }}>
                          <h4 style={{ fontSize: 17, fontWeight: 700, color: "#111827" }}>{item.displayName}</h4>
                          <span className="rounded-full flex items-center" style={{ gap: 6, padding: "5px 10px", backgroundColor: meta.bg, color: meta.color, fontSize: 12, fontWeight: 700 }}>
                            <Icon className="w-3.5 h-3.5" /> {meta.label}
                          </span>
                          <span className="rounded-full bg-gray-100 text-gray-500" style={{ padding: "4px 9px", fontSize: 11, fontWeight: 700 }}>
                            {item.storageCode}
                          </span>
                        </div>
                        <p style={{ fontSize: 13, color: "#4B5563", marginBottom: 3 }}>{item.legalName}</p>
                        <p style={{ fontSize: 13, color: "#6B7280" }}>
                          {item.contactPerson} · {item.phone} · {item.email}
                        </p>
                      </div>
                      <div style={{ fontSize: 12, color: "#6B7280", textAlign: "right" }}>
                        <div>Requested: {formatDate(item.requestedAt)}</div>
                        <div>Reviewed: {formatDate(item.reviewedAt)}</div>
                      </div>
                    </div>

                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 12, marginBottom: 14 }}>
                      <div className="rounded-xl bg-gray-50" style={{ padding: 12 }}>
                        <div style={{ fontSize: 11, color: "#6B7280", marginBottom: 4 }}>Location</div>
                        <div style={{ fontSize: 13, fontWeight: 600, color: "#111827" }}>{item.city}, {item.state}</div>
                      </div>
                      <div className="rounded-xl bg-gray-50" style={{ padding: 12 }}>
                        <div style={{ fontSize: 11, color: "#6B7280", marginBottom: 4 }}>Capacity (Packets)</div>
                        <div style={{ fontSize: 13, fontWeight: 600, color: "#111827" }}>{item.capacityQtl} packets</div>
                      </div>
                      <div className="rounded-xl bg-gray-50" style={{ padding: 12 }}>
                        <div style={{ fontSize: 11, color: "#6B7280", marginBottom: 4 }}>Rooms</div>
                        <div style={{ fontSize: 13, fontWeight: 600, color: "#111827" }}>{item.roomCount}</div>
                      </div>
                      <div className="rounded-xl bg-gray-50" style={{ padding: 12 }}>
                        <div style={{ fontSize: 11, color: "#6B7280", marginBottom: 4 }}>Reviewer</div>
                        <div style={{ fontSize: 13, fontWeight: 600, color: "#111827" }}>{item.reviewer?.name || "Unassigned"}</div>
                      </div>
                    </div>

                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12, marginBottom: 12 }}>
                      <div>
                        <div style={{ fontSize: 12, fontWeight: 600, color: "#4B5563", marginBottom: 5 }}>Address</div>
                        <p style={{ fontSize: 13, color: "#6B7280", lineHeight: 1.6 }}>{item.address}</p>
                      </div>
                      <div>
                        <div style={{ fontSize: 12, fontWeight: 600, color: "#4B5563", marginBottom: 5 }}>Compliance</div>
                        <p style={{ fontSize: 13, color: "#6B7280", lineHeight: 1.6 }}>
                          License: {item.licenseNumber}<br />GST: {item.gstNumber}
                        </p>
                      </div>
                    </div>

                    <Field label="Review Notes">
                      <Textarea
                        rows="2"
                        value={reviewNotes[item.id] || ""}
                        onChange={(event) => setReviewNotes((current) => ({ ...current, [item.id]: event.target.value }))}
                        placeholder="Add approval or rejection notes"
                        disabled={item.status !== "PENDING"}
                      />
                    </Field>

                    {item.status !== "PENDING" && item.reviewNotes ? (
                      <div className="rounded-xl border" style={{ marginTop: 12, padding: 12, borderColor: "#E5E7EB", backgroundColor: "#F8FAFC" }}>
                        <div style={{ fontSize: 11, color: "#6B7280", marginBottom: 4, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em" }}>Stored Review Note</div>
                        <div style={{ fontSize: 13, color: "#4B5563", lineHeight: 1.6 }}>{item.reviewNotes}</div>
                      </div>
                    ) : null}

                    {item.status === "PENDING" ? (
                      <div className="flex items-center justify-end" style={{ gap: 10, marginTop: 14 }}>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => updateStatus(item.id, "REJECTED")}
                          className="rounded-xl border border-red-200 text-red-700 font-medium transition-colors"
                          style={{ padding: "10px 14px", backgroundColor: busy ? "#FDECEC" : "#FFFFFF" }}
                        >
                          {busy && actionState.mode === "REJECTED" ? "Rejecting..." : "Reject"}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => updateStatus(item.id, "APPROVED")}
                          className="rounded-xl text-white font-medium transition-colors"
                          style={{ padding: "10px 14px", backgroundColor: busy ? "#6F9270" : "#2D5A27" }}
                        >
                          {busy && actionState.mode === "APPROVED" ? "Approving..." : "Approve & Authorize"}
                        </button>
                      </div>
                    ) : null}
                  </div>
                );
              })
            )}
          </div>
        </Section>
      </div>

      {/* Support Requests Queue */}
      <Section
        title="Support Requests Queue"
        subtitle="Review and resolve support requests submitted by facility users."
        action={
          <div className="rounded-full bg-[#EDF7EF] text-[#2D5A27] font-medium" style={{ fontSize: 12, padding: "6px 12px" }}>
            {supportLoading ? "Loading..." : `${pendingSupportRequests.length} pending`}
          </div>
        }
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {supportRequests.length === 0 ? (
            <div className="rounded-xl border border-dashed border-gray-300 text-gray-500" style={{ padding: 24, textAlign: "center" }}>
              <MessageSquare className="w-5 h-5 mx-auto" style={{ marginBottom: 8, color: "#9CA3AF" }} />
              No support requests yet.
            </div>
          ) : (
            supportRequests.map((req) => {
              const isPending = req.status === "PENDING";
              const busy = resolvingId === req.id;

              return (
                <div
                  key={req.id}
                  className="rounded-2xl border border-gray-200"
                  style={{ padding: 18, backgroundColor: isPending ? "#FFFCF5" : "#FFFFFF" }}
                >
                  <div className="flex items-start justify-between" style={{ gap: 16, marginBottom: 12 }}>
                    <div>
                      <div className="flex items-center" style={{ gap: 10, marginBottom: 6, flexWrap: "wrap" }}>
                        <h4 style={{ fontSize: 15, fontWeight: 700, color: "#111827" }}>
                          {req.user?.name || "Unknown User"}
                        </h4>
                        <span
                          className="rounded-full flex items-center"
                          style={{
                            gap: 6,
                            padding: "5px 10px",
                            backgroundColor: isPending ? "#FFF7E6" : "#EAF8EC",
                            color: isPending ? "#B76E00" : "#1F7A37",
                            fontSize: 12,
                            fontWeight: 700,
                          }}
                        >
                          {isPending ? <Clock3 className="w-3.5 h-3.5" /> : <CheckCircle className="w-3.5 h-3.5" />}
                          {isPending ? "Pending" : "Resolved"}
                        </span>
                        <span className="rounded-full bg-gray-100 text-gray-500" style={{ padding: "4px 9px", fontSize: 11, fontWeight: 700 }}>
                          ID: {req.id.slice(-8).toUpperCase()}
                        </span>
                      </div>
                      <p style={{ fontSize: 13, color: "#6B7280" }}>
                        {req.user?.email || "-"} · {req.user?.phone || "-"} · {req.user?.role || "-"}
                      </p>
                    </div>
                    <div style={{ fontSize: 12, color: "#6B7280", textAlign: "right", flexShrink: 0 }}>
                      <div>Submitted: {formatDate(req.createdAt)}</div>
                      {req.resolvedAt ? <div>Resolved: {formatDate(req.resolvedAt)}</div> : null}
                    </div>
                  </div>

                  {/* Subject */}
                  {req.subject ? (
                    <div style={{ marginBottom: 10 }}>
                      <span
                        className="rounded-full"
                        style={{
                          display: "inline-block",
                          padding: "5px 12px",
                          fontSize: 12,
                          fontWeight: 700,
                          backgroundColor: "#EDF7EF",
                          color: "#2D5A27",
                        }}
                      >
                        {req.subject}
                      </span>
                    </div>
                  ) : null}

                  {/* Description */}
                  <div className="rounded-xl bg-gray-50" style={{ padding: 14, marginBottom: 14 }}>
                    <div style={{ fontSize: 11, color: "#6B7280", marginBottom: 6, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em" }}>Description</div>
                    <p style={{ fontSize: 13, color: "#374151", lineHeight: 1.7, whiteSpace: "pre-wrap" }}>{req.description}</p>
                  </div>

                  {/* Attachments */}
                  {(req.imageUrls?.length > 0 || req.voiceMemoUrl) ? (
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12, marginBottom: 14 }}>
                      {req.imageUrls?.length > 0 ? (
                        <div className="rounded-xl bg-gray-50" style={{ padding: 14 }}>
                          <div className="flex items-center" style={{ gap: 6, marginBottom: 10 }}>
                            <ImageIcon className="w-3.5 h-3.5" style={{ color: "#6B7280" }} />
                            <span style={{ fontSize: 11, color: "#6B7280", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em" }}>Images ({req.imageUrls.length})</span>
                          </div>
                          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                            {req.imageUrls.map((url, idx) => (
                              <button
                                key={idx}
                                type="button"
                                onClick={() => setLightboxImage(url)}
                                style={{ border: "2px solid #E5E7EB", borderRadius: 10, overflow: "hidden", cursor: "pointer", background: "none", padding: 0 }}
                              >
                                <img src={url} alt={`Attachment ${idx + 1}`} style={{ width: 72, height: 72, objectFit: "cover", display: "block" }} />
                              </button>
                            ))}
                          </div>
                        </div>
                      ) : null}

                      {req.voiceMemoUrl ? (
                        <div className="rounded-xl bg-gray-50" style={{ padding: 14 }}>
                          <div className="flex items-center" style={{ gap: 6, marginBottom: 10 }}>
                            <Mic className="w-3.5 h-3.5" style={{ color: "#6B7280" }} />
                            <span style={{ fontSize: 11, color: "#6B7280", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em" }}>Voice Memo</span>
                          </div>
                          <audio controls src={req.voiceMemoUrl} style={{ width: "100%", height: 36 }} />
                        </div>
                      ) : null}
                    </div>
                  ) : null}

                  {isPending ? (
                    <div className="flex items-center justify-end" style={{ gap: 10, marginTop: 6 }}>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => resolveSupport(req.id)}
                        className="rounded-xl text-white font-medium transition-colors"
                        style={{ padding: "10px 14px", backgroundColor: busy ? "#6F9270" : "#2D5A27" }}
                      >
                        {busy ? "Resolving..." : "Mark as Resolved"}
                      </button>
                    </div>
                  ) : null}
                </div>
              );
            })
          )}
        </div>
      </Section>

      {/* Image Lightbox */}
      {lightboxImage ? (
        <div
          onClick={() => setLightboxImage(null)}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 9999,
            backgroundColor: "rgba(0,0,0,0.8)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            cursor: "pointer",
          }}
        >
          <img
            src={lightboxImage}
            alt="Attachment preview"
            style={{ maxWidth: "90vw", maxHeight: "90vh", borderRadius: 12, objectFit: "contain" }}
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      ) : null}
    </div>
  );
}
