"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";

const heroTones = {
  green: {
    background: "linear-gradient(135deg, #13642D 0%, #1A7435 42%, #69A33C 100%)",
    shadow: "0 24px 60px rgba(20, 83, 45, 0.18)",
  },
  ocean: {
    background: "linear-gradient(135deg, #0F172A 0%, #12314C 50%, #1B5B76 100%)",
    shadow: "0 24px 60px rgba(15, 23, 42, 0.18)",
  },
};

const buttonVariants = {
  primary: {
    backgroundColor: "#2D5A27",
    color: "#FFFFFF",
    border: "1px solid #2D5A27",
  },
  secondary: {
    backgroundColor: "#FFFFFF",
    color: "#1F2937",
    border: "1px solid #D1D5DB",
  },
  subtle: {
    backgroundColor: "#F8FAFC",
    color: "#334155",
    border: "1px solid #E2E8F0",
  },
  danger: {
    backgroundColor: "#FFF5F5",
    color: "#B42318",
    border: "1px solid #FECACA",
  },
};

const buttonSizes = {
  sm: { padding: "8px 12px", fontSize: 12 },
  md: { padding: "10px 16px", fontSize: 13 },
  lg: { padding: "12px 18px", fontSize: 14 },
};

export function Button({
  children,
  icon: Icon,
  iconRight: IconRight,
  variant = "primary",
  size = "md",
  style,
  ...props
}) {
  const variantStyle = buttonVariants[variant] || buttonVariants.primary;
  const sizeStyle = buttonSizes[size] || buttonSizes.md;

  return (
    <button
      {...props}
      className="app-focus-ring inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60"
      style={{
        ...sizeStyle,
        ...variantStyle,
        ...style,
      }}
    >
      {Icon ? <Icon className="h-4 w-4" aria-hidden="true" /> : null}
      <span>{children}</span>
      {IconRight ? <IconRight className="h-4 w-4" aria-hidden="true" /> : null}
    </button>
  );
}

export function PageHero({
  title,
  description,
  badge,
  badgeIcon: BadgeIcon,
  tone = "green",
  backAction,
  meta = [],
  aside,
}) {
  const toneStyle = heroTones[tone] || heroTones.green;

  return (
    <section
      className="rounded-2xl overflow-hidden"
      style={{
        padding: 28,
        color: "#F8FAFC",
        position: "relative",
        background: toneStyle.background,
        boxShadow: toneStyle.shadow,
      }}
    >
      <div style={{ position: "absolute", right: -28, top: -36, width: 168, height: 168, borderRadius: "999px", backgroundColor: "rgba(255,255,255,0.10)" }} />
      <div style={{ position: "absolute", left: -74, bottom: -112, width: 270, height: 270, borderRadius: "999px", backgroundColor: "rgba(255,255,255,0.07)" }} />
      <div className="flex flex-wrap items-start justify-between" style={{ gap: 20, position: "relative", zIndex: 1 }}>
        <div style={{ display: "flex", gap: 18, alignItems: "flex-start", flex: "1 1 420px" }}>
          {backAction ? (
            <button
              type="button"
              onClick={backAction.onClick}
              aria-label={backAction.label || "Go back"}
              className="app-focus-ring rounded-2xl flex items-center justify-center"
              style={{ width: 44, height: 44, backgroundColor: "rgba(255,255,255,0.12)", color: "#FFFFFF", backdropFilter: "blur(6px)" }}
            >
              <ChevronLeft className="h-5 w-5" aria-hidden="true" />
            </button>
          ) : null}

          <div>
            {badge ? (
              <div className="inline-flex items-center rounded-full" style={{ gap: 8, padding: "7px 12px", backgroundColor: "rgba(255,255,255,0.14)", fontSize: 12, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", marginBottom: 14 }}>
                {BadgeIcon ? <BadgeIcon className="h-3.5 w-3.5" aria-hidden="true" /> : null}
                {badge}
              </div>
            ) : null}

            <h1 style={{ fontSize: 30, fontWeight: 700, lineHeight: 1.1 }}>{title}</h1>
            {description ? <p style={{ fontSize: 14, color: "rgba(248,250,252,0.78)", marginTop: 8, maxWidth: 720 }}>{description}</p> : null}

            {meta.length > 0 ? (
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 16 }}>
                {meta.map((item) => (
                  <span key={`${item.label}-${item.icon?.displayName || item.label}`} className="inline-flex items-center rounded-full" style={{ gap: 8, padding: "8px 12px", backgroundColor: "rgba(255,255,255,0.14)", fontSize: 12, fontWeight: 600 }}>
                    {item.icon ? <item.icon className="h-3.5 w-3.5" aria-hidden="true" /> : null}
                    {item.label}
                  </span>
                ))}
              </div>
            ) : null}
          </div>
        </div>

        {aside ? (
          <div className="rounded-xl" style={{ padding: 18, minWidth: 220, maxWidth: 360, backgroundColor: "rgba(255,255,255,0.14)", border: "1px solid rgba(255,255,255,0.06)", backdropFilter: "blur(8px)", flex: "0 1 320px" }}>
            {aside.label ? <div style={{ fontSize: 12, color: "rgba(248,250,252,0.68)", marginBottom: 6 }}>{aside.label}</div> : null}
            {aside.value ? <div style={{ fontSize: 18, fontWeight: 700 }}>{aside.value}</div> : null}
            {aside.description ? <div style={{ fontSize: 13, color: "rgba(248,250,252,0.74)", marginTop: 10 }}>{aside.description}</div> : null}
            {aside.content ? <div style={{ marginTop: aside.description || aside.value ? 10 : 0 }}>{aside.content}</div> : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}

export function SurfaceCard({ title, description, icon: Icon, action, children, style }) {
  return (
    <section className="rounded-xl border bg-white shadow-sm" style={{ padding: 20, borderColor: "#E5E7EB", boxShadow: "0 16px 36px rgba(15, 23, 42, 0.05)", ...style }}>
      {(title || action) ? (
        <div className="flex items-start justify-between" style={{ gap: 12, marginBottom: 16, flexWrap: "wrap" }}>
          <div>
            {title ? (
              <h3 className="font-semibold text-gray-900 flex items-center gap-2" style={{ fontSize: 16 }}>
                {Icon ? <Icon className="h-4.5 w-4.5 text-[#166534]" aria-hidden="true" /> : null}
                {title}
              </h3>
            ) : null}
            {description ? <p style={{ fontSize: 13, color: "#6B7280", marginTop: 4 }}>{description}</p> : null}
          </div>
          {action}
        </div>
      ) : null}
      {children}
    </section>
  );
}

export function MetricCard({ icon: Icon, label, value, hint, accent = "#E8F5E9", iconColor = "#2D5A27" }) {
  return (
    <div className="rounded-xl border bg-white shadow-sm" style={{ padding: 18, borderColor: "#E5E7EB", boxShadow: "0 14px 30px rgba(15, 23, 42, 0.05)" }}>
      <div className="flex items-start justify-between" style={{ gap: 14 }}>
        <div>
          <div style={{ fontSize: 12, color: "#6B7280", marginBottom: 8 }}>{label}</div>
          <div style={{ fontSize: 24, fontWeight: 700, color: "#111827", lineHeight: 1.2 }}>{value}</div>
          {hint ? <div style={{ fontSize: 12, color: "#9CA3AF", marginTop: 8 }}>{hint}</div> : null}
        </div>
        {Icon ? (
          <div className="rounded-2xl flex items-center justify-center" style={{ width: 48, height: 48, backgroundColor: accent, color: iconColor }}>
            <Icon className="h-5 w-5" aria-hidden="true" />
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function StatusPill({ label, tone = "neutral", icon: Icon, style }) {
  const tones = {
    success: { backgroundColor: "#DCFCE7", color: "#166534" },
    warning: { backgroundColor: "#FEF3C7", color: "#B45309" },
    danger: { backgroundColor: "#FEE2E2", color: "#B91C1C" },
    info: { backgroundColor: "#DBEAFE", color: "#1D4ED8" },
    neutral: { backgroundColor: "#F3F4F6", color: "#4B5563" },
  };
  const toneStyle = tones[tone] || tones.neutral;

  return (
    <span className="inline-flex items-center rounded-full font-medium" style={{ gap: 6, fontSize: 12, padding: "4px 12px", ...toneStyle, ...style }}>
      {Icon ? <Icon className="h-3.5 w-3.5" aria-hidden="true" /> : null}
      {label}
    </span>
  );
}

export function PageTabs({ tabs, activeTab, onChange, tone = "green" }) {
  const activeColor = tone === "ocean" ? "#1D4ED8" : "#166534";
  const activeBg = tone === "ocean" ? "#EFF6FF" : "#ECFDF3";

  return (
    <div className="rounded-xl border bg-white shadow-sm" style={{ borderColor: "#E5E7EB", boxShadow: "0 18px 40px rgba(15, 23, 42, 0.05)" }}>
      <div role="tablist" aria-label="Page sections" className="flex flex-wrap gap-2" style={{ padding: 10 }}>
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            onClick={() => onChange(tab.id)}
            className="app-focus-ring flex items-center gap-2 rounded-2xl font-medium transition-colors"
            style={{
              padding: "10px 16px",
              backgroundColor: activeTab === tab.id ? activeBg : "transparent",
              color: activeTab === tab.id ? activeColor : "#4B5563",
            }}
          >
            {tab.icon ? <tab.icon className="h-4 w-4" aria-hidden="true" /> : null}
            {tab.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function EmptyState({ icon: Icon, title, description, actionLabel, onAction }) {
  return (
    <div className="rounded-xl border border-dashed border-gray-300 bg-white" style={{ padding: 48, textAlign: "center" }}>
      {Icon ? <Icon className="h-12 w-12 mx-auto text-gray-300" aria-hidden="true" /> : null}
      <h2 style={{ fontSize: 20, fontWeight: 700, color: "#111827", marginTop: 16 }}>{title}</h2>
      {description ? <p style={{ fontSize: 14, color: "#6B7280", marginTop: 8 }}>{description}</p> : null}
      {actionLabel && onAction ? (
        <Button type="button" onClick={onAction} style={{ marginTop: 20 }}>
          {actionLabel}
        </Button>
      ) : null}
    </div>
  );
}

export function FormSection({ title, description, action, children }) {
  return (
    <SurfaceCard title={title} description={description} action={action}>
      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>{children}</div>
    </SurfaceCard>
  );
}

export function FormGroup({ title, description, children }) {
  return (
    <div className="rounded-2xl border" style={{ padding: 16, borderColor: "#E5E7EB", backgroundColor: "#FAFBFC" }}>
      {(title || description) ? (
        <div style={{ marginBottom: 14 }}>
          {title ? <div style={{ fontSize: 14, fontWeight: 700, color: "#111827" }}>{title}</div> : null}
          {description ? <div style={{ fontSize: 12, color: "#6B7280", marginTop: 4 }}>{description}</div> : null}
        </div>
      ) : null}
      {children}
    </div>
  );
}

export function FormField({ label, hint, error, required, htmlFor, children }) {
  return (
    <label htmlFor={htmlFor} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <span style={{ fontSize: 12, fontWeight: 600, color: "#4B5563" }}>
        {label}
        {required ? <span aria-hidden="true" style={{ color: "#B42318", marginLeft: 4 }}>*</span> : null}
      </span>
      {children}
      {error ? <span style={{ fontSize: 12, color: "#B42318" }}>{error}</span> : null}
      {!error && hint ? <span style={{ fontSize: 11, color: "#94A3B8" }}>{hint}</span> : null}
    </label>
  );
}

export function TextInput({ style, ...props }) {
  return (
    <input
      {...props}
      className="app-focus-ring w-full rounded-xl border text-sm text-gray-900"
      style={{ padding: "11px 14px", borderColor: props["aria-invalid"] ? "#FCA5A5" : "#D1D5DB", backgroundColor: props.disabled ? "#F8FAFC" : "#FFFFFF", ...style }}
    />
  );
}

export function TextArea({ style, ...props }) {
  return (
    <textarea
      {...props}
      className="app-focus-ring w-full rounded-xl border text-sm text-gray-900 resize-none"
      style={{ padding: "11px 14px", borderColor: props["aria-invalid"] ? "#FCA5A5" : "#D1D5DB", backgroundColor: props.disabled ? "#F8FAFC" : "#FFFFFF", ...style }}
    />
  );
}

export function SelectInput({ options, placeholder, style, ...props }) {
  return (
    <select
      {...props}
      className="app-focus-ring w-full rounded-xl border text-sm text-gray-900"
      style={{ padding: "11px 14px", borderColor: props["aria-invalid"] ? "#FCA5A5" : "#D1D5DB", backgroundColor: "#FFFFFF", opacity: props.disabled ? 0.65 : 1, ...style }}
    >
      {placeholder !== undefined ? <option value="">{placeholder}</option> : null}
      {(options || []).map((option) => {
        const normalized = typeof option === "string" ? { value: option, label: option } : option;
        return <option key={normalized.value} value={normalized.value}>{normalized.label}</option>;
      })}
    </select>
  );
}

export function StickyActionBar({ children }) {
  return (
    <div className="sticky bottom-0" style={{ paddingTop: 12, background: "linear-gradient(180deg, rgba(255,255,255,0) 0%, #FFFFFF 28%)" }}>
      <div className="rounded-2xl border bg-white shadow-sm" style={{ padding: 14, borderColor: "#E5E7EB", boxShadow: "0 12px 24px rgba(15, 23, 42, 0.06)" }}>
        <div className="flex items-center justify-end" style={{ gap: 10, flexWrap: "wrap" }}>
          {children}
        </div>
      </div>
    </div>
  );
}

export function DataTableCard({
  title,
  description,
  icon: Icon,
  countLabel,
  toolbar,
  headers,
  children,
  emptyLabel,
  rows = [],
  tableWrapperClassName = "rounded-2xl",
}) {
  const hasRows = rows.length > 0;

  return (
    <SurfaceCard
      title={title}
      description={description}
      icon={Icon}
      action={
        <div className="flex items-center gap-3 flex-wrap">
          {toolbar}
          {countLabel ? <span className="rounded-full bg-[#F8FAFC] border border-gray-200 text-gray-700 font-medium" style={{ fontSize: 12, padding: "6px 12px" }}>{countLabel}</span> : null}
        </div>
      }
      style={{ padding: "22px 24px" }}
    >
      {hasRows ? (
        <div className={`overflow-x-auto border border-gray-200 ${tableWrapperClassName}`}>
          <table className="w-full bg-white">
            <thead>
              <tr className="bg-gray-50">
                {headers.map((header) => (
                  <th key={header} className="sticky top-0 text-left font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap" style={{ padding: "12px 14px", fontSize: 11, backgroundColor: "#F8FAFC" }}>{header}</th>
                ))}
              </tr>
            </thead>
            <tbody>{children}</tbody>
          </table>
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-gray-300 text-gray-500 text-center" style={{ padding: 36 }}>
          {Icon ? <Icon className="h-10 w-10 mx-auto mb-3 text-gray-300" aria-hidden="true" /> : null}
          <p>{emptyLabel}</p>
        </div>
      )}
    </SurfaceCard>
  );
}

export function InlinePagination({ page, totalPages, onPrevious, onNext }) {
  if (totalPages <= 1) {
    return null;
  }

  return (
    <div className="flex items-center gap-2">
      <Button type="button" variant="secondary" size="sm" icon={ChevronLeft} onClick={onPrevious} disabled={page <= 1}>
        Prev
      </Button>
      <span style={{ fontSize: 12, color: "#6B7280", minWidth: 72, textAlign: "center" }}>
        {page} / {totalPages}
      </span>
      <Button type="button" variant="secondary" size="sm" iconRight={ChevronRight} onClick={onNext} disabled={page >= totalPages}>
        Next
      </Button>
    </div>
  );
}