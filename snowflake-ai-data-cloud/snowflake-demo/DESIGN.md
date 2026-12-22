# DESIGN.md - SnowPulse Intelligence (Snowflake AI Data Cloud Executive Demo)

**Standard:** Cloud Space Gold Standard (2026 Anti-Slop Governance) fused with Snowflake Snowsight & CoWork Visual DNA.
**Target Viewport:** 1440x900 / 1920x1080 Kiosk & Executive Laptop (responsive down to 1200px with zero horizontal overflow or vertical viewport clipping).

---

## 1. Perceptual Color System (OKLCH)

Strictly zero `#000000` pure black and zero "generic neon purple" (`#7C3AED` / `#6366F1`). Single contained Snowflake Ice Cyan brand accent (`#29B5E8`) with semantic status tokens verified at WCAG AA (`>= 4.5:1` contrast).

### Dark Mode Default (Arctic Midnight Frost)
- `--bg-canvas`: `oklch(0.145 0.014 248)` (deep obsidian-slate frost)
- `--bg-surface`: `oklch(0.185 0.016 248)` (primary workspace plane)
- `--bg-elevated`: `oklch(0.225 0.018 248)` (interactive control / active table header)
- `--bg-inset`: `oklch(0.125 0.012 248)` (SQL editor & JSON payload well)
- `--hairline`: `oklch(1 0 0 / 0.09)` (1px structural divider)
- `--hairline-strong`: `oklch(1 0 0 / 0.16)` (focused inputs / active tabs)
- `--text-primary`: `oklch(0.96 0.004 240)`
- `--text-secondary`: `oklch(0.75 0.012 240)`
- `--text-muted`: `oklch(0.58 0.012 240)`
- `--accent-snow`: `oklch(0.74 0.14 224)` (Snowflake Ice Cyan `#29B5E8`)
- `--accent-snow-soft`: `oklch(0.74 0.14 224 / 0.12)`
- `--status-ok`: `oklch(0.75 0.14 162)` (Verified / Governance Pass / Cache Hit)
- `--status-warn`: `oklch(0.79 0.15 75)` (Threshold Breach / Provisioning Trigger)
- `--status-alert`: `oklch(0.68 0.17 24)` (Policy Violation / Masked PII)

### Light Mode Toggle (Snowsight Crisp Frost)
- `--bg-canvas`: `oklch(0.982 0.004 235)`
- `--bg-surface`: `oklch(1 0 0)`
- `--bg-elevated`: `oklch(0.958 0.008 235)`
- `--bg-inset`: `oklch(0.945 0.010 235)`
- `--hairline`: `oklch(0.18 0.02 245 / 0.10)`
- `--hairline-strong`: `oklch(0.18 0.02 245 / 0.18)`
- `--text-primary`: `oklch(0.18 0.02 248)`
- `--text-secondary`: `oklch(0.42 0.018 245)`
- `--text-muted`: `oklch(0.54 0.015 245)`
- `--accent-snow`: `oklch(0.57 0.155 228)` (high-contrast cyan on white, WCAG AA >= 4.5:1)

---

## 2. Typography & Editorial Scale

- **Primary Sans:** `"Plus Jakarta Sans"`, `"Google Sans"`, `-apple-system`, `BlinkMacSystemFont`, sans-serif
- **Code / SQL / Telemetry Mono:** `"JetBrains Mono"`, `ui-monospace`, `SFMono-Regular`, `Menlo`, monospace
- **Dramatic Scale Jump (3x+ Display vs Micro):**
  - Hero KPI Display: `36px - 42px`, weight `300` (Light) or `600` (SemiBold), `font-variant-numeric: tabular-nums`, `letter-spacing: -0.03em`
  - Section Title: `22px`, weight `600`, `letter-spacing: -0.02em`
  - Body Copy: `14px`, weight `400`, `line-height: 1.55`
  - Structural Labels: `11px`, weight `600`, `letter-spacing: 0.06em`, `text-transform: uppercase`
- **Strict Non-Truncation:** Zero `text-overflow: ellipsis` cutting off key executive titles or metric labels.

---

## 3. Layout Topology: Editorial Poster Framing & Cardless Structuring

1. **Cardless Structuring:** Segregate KPI strips, agent reasoning steps, and SQL tables via generous negative space and `1px` hairline dividers (`var(--hairline)`), NOT nested boxes inside boxes.
2. **Negative Blocklist (STRICTLY FORBIDDEN):**
   - ZERO `border-left: 3px solid` colored accent stripes on cards or rows.
   - ZERO floating emojis anywhere in UI labels, buttons, tabs, or toasts.
   - ZERO cyberpunk brackets (`[ STATUS ]`, `// MODULE`) in UI headings.
   - ZERO repetitive 3-column generic SaaS card grids.
   - ZERO native `alert()`, `confirm()`, or `prompt()` dialogs (use non-blocking Sonner-style toasts).
   - ZERO `innerHTML` / `outerHTML` / `insertAdjacentHTML` in client JavaScript.
3. **Iconography:** Exclusively crisp inline Lucide-style SVGs (`stroke-width="1.6"`, `stroke-linecap="round"`, `stroke-linejoin="round"`), rendered via safe `DOMParser` / `createElementNS`.
4. **Motion Physics:** Spring curves (`cubic-bezier(0.22, 1, 0.36, 1)`) for view transitions, role-switch masking animations, and toast notifications.
5. **Kiosk Reset & Fail-Safe Bar:** Top command bar includes live Context Pack selector, Horizon RBAC Role selector, Warehouse size selector, Light/Dark Snowsight toggle, and discrete Session Reset button.
