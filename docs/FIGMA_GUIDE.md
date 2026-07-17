# Annsetu Figma Integration & Design System Guide

This document is the consolidated single reference for the Annsetu user interface design system, design specifications, component layouts, and implementation guidelines derived from the Figma design files.

---

## 🎨 1. Core Design Tokens (Design System)

### A. Color Palette
Annsetu uses a customized HSL color system optimized for day/night contrast, clarity, and visual aesthetics suitable for industrial warehouse settings.

- **Primary (Green/Forest)**: `#2D5A27` | HSL `117, 39%, 25%` (represents agriculture, trust, growth)
  - Light variation: `#E8F0E8` (backgrounds, highlights)
  - Hover state: `#1E3F1A`
- **Secondary (Warm Sand)**: `#FFFaf0` | HSL `38, 100%, 97%` (background for shell, cozy/premium feel)
- **Neutral (Gray Scale)**:
  - Dark Slate (Text/Headers): `#1A202C` | HSL `220, 26%, 14%`
  - Slate Gray (Secondary Text): `#4A5568`
  - Muted Gray (Borders): `#CBD5E0`
  - Light Gray (Card backgrounds): `#F7FAFC`
- **Semantic Indicators**:
  - Success (Approved/Paid): `#2F855A` (Green)
  - Warning (Pending/Partial): `#DD6B20` (Orange)
  - Danger (Cancelled/Rejected): `#C53030` (Red)

### B. Typography
We use **Inter** or **Outfit** as the primary font family. Browser fallback is `system-ui, -apple-system, sans-serif`.
- **Display 1 (Headers)**: `28px`, Bold (`font-weight: 700`), Line height `1.1`
- **Sub-headers**: `18px`, Semi-bold (`font-weight: 600`)
- **Body Text**: `14px`, Regular/Medium (`font-weight: 400`/`500`), Line height `1.5`
- **Micro-labels (Table headings, cards)**: `11px`, Bold, Uppercase, Letter-spacing `0.05em`

### C. Spacing & Grid System
- **Grid Layout**: 12-column grid for page layouts.
- **Margins**: `24px` on desktop, `16px` on mobile/tablet.
- **Card Padding**: `20px` to `22px` padding on stats and info panels.
- **Gaps**: `16px` or `20px` uniform spacing between grid items.

---

## 📐 2. Design Specifications & Component Layouts

### A. StatsCard (Metric Indicators)
- **Container**: White background, `rounded-xl` (`12px` border radius), subtle shadow (`shadow-sm`), light gray border (`border-gray-200`).
- **Interaction**: Slight translateY on hover, `hover:shadow-md transition-shadow`.
- **Structure**:
  - Title (Micro-label style, uppercase, gray-400)
  - Value (Large bold 28px text, dark slate)
  - Progress bar (Optional, 5px height, light background, green/forest fill)
  - Trend indicator (Green upward arrow or red downward arrow + percent label)

### B. Data Tables
- **Container**: Elevated panel, `overflow-x-auto`, no borders on columns.
- **Header**: Light gray background (`bg-gray-50`), uppercase `text-xs` font, `text-gray-500`.
- **Rows**: Alternating background or white background with border-bottom (`border-gray-100`), padding `12px 16px` vertical/horizontal. Hover state: `hover:bg-gray-50`.

### C. Status Badges
Status indicators must use pill tags (`rounded-full`) with a soft background and dark text for legibility:
- **Success / Settled / Paid**: Soft Green background (`bg-green-100`), Green text (`text-green-800`).
- **Pending / Partial**: Soft Orange background (`bg-orange-100`), Orange text (`text-orange-800`).
- **Cancelled / Rejected**: Soft Red background (`bg-red-100`), Red text (`text-red-800`).

---

## 🛠️ 3. UI-to-Code Implementation Guidelines

1. **Keep Shell Padding Consistent**:
   - The shell layout (`src/app/[locale]/(dashboard)/layout.jsx`) automatically applies padding based on screen size:
     - Mobile: `16px 16px 28px`
     - Desktop: `24px 24px 32px`
2. **Avoid Plain Colors**: Always use tailwind shades or tailwind palette variables (`text-gray-900`, `bg-gray-100`, `text-green-600`) to maintain a unified color harmony.
3. **Use Premium Glassmorphism & Subtle Accents**:
   - Give overlays/dialogs (`src/components/verification/OtpVerificationDialog.jsx`) glassmorphism backgrounds: `backdrop-blur-sm bg-white/80`.
   - Incorporate micro-animations (`transition-all duration-300`) for buttons, hover states, and expanders.
