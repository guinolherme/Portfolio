# DESIGN.md - SnowFlow Retail & Margin Radar (Snowflake AI Data Cloud Executive Demo #2)

**Standard:** Cloud Space Gold Standard (2026 Anti-Slop Governance) fused with Snowflake Snowsight Daylight Editorial DNA.
**Suite Continuity:** Companion to Demo #1 (`SnowPulse Intelligence`, Dark Arctic Frost). Shares typography (`Plus Jakarta Sans` + `JetBrains Mono`), `1px` hairline structural rhythm, `tabular-nums` precision, zero-emoji Lucide SVG iconography, and spring motion physics, while shifting to a **Daylight Editorial Frost** default canvas and **Asymmetric Merchandising Split-Canvas** layout tailored to Retail & Omnichannel Operations.
**Target Viewport:** 1440x900 / 1920x1080 Kiosk & Executive Laptop (responsive down to 1200px, zero horizontal overflow, single-line top command rail).

---

## 1. Perceptual Color System (OKLCH)

Strictly zero pure black and zero generic neon purple. Anchored on crisp Snowsight daylight frost with Snowflake Ice Cyan (`#29B5E8` darkened to AA-compliant `oklch(0.55 0.155 228)` on light surfaces) paired with semantic retail accents: Warm Terracotta for stockout/negative sentiment alerts and Forest Emerald for recovered gross margin.

### Light Mode Default (Snowsight Daylight Editorial Frost)
- `--bg-canvas`: `oklch(0.985 0.004 235)` (clean snow-frost editorial paper)
- `--bg-surface`: `oklch(1 0 0)` (pure elevated workspace sheet)
- `--bg-elevated`: `oklch(0.962 0.007 232)` (interactive pills, active table headers)
- `--bg-inset`: `oklch(0.946 0.009 235)` (SQL/AISQL code wells & telemetry strips)
- `--hairline`: `oklch(0.20 0.02 245 / 0.10)` (1px structural divider)
- `--hairline-strong`: `oklch(0.20 0.02 245 / 0.19)` (focused inputs, active mode tabs)
- `--text-primary`: `oklch(0.18 0.022 248)` (deep slate ink, contrast > 14:1)
- `--text-secondary`: `oklch(0.41 0.018 245)` (editorial secondary copy, contrast > 7:1)
- `--text-muted`: `oklch(0.53 0.014 245)` (micro labels & metadata, contrast >= 4.6:1)
- `--accent-snow`: `oklch(0.54 0.155 228)` (AA-verified Snowflake Cyan on light)
- `--accent-snow-soft`: `oklch(0.54 0.155 228 / 0.10)`
- `--status-ok`: `oklch(0.50 0.14 160)` (Healthy Supply / Margin Recovered / Positive Sentiment)
- `--status-warn`: `oklch(0.58 0.15 70)` (Low Days-of-Supply Warning / Dynamic Table Lag)
- `--status-alert`: `oklch(0.55 0.175 28)` (Stockout Imminent / Critical Negative Review)

### Dark Mode Toggle (Midnight Merchandising Slate)
- `--bg-canvas`: `oklch(0.152 0.013 245)`
- `--bg-surface`: `oklch(0.190 0.015 245)`
- `--bg-elevated`: `oklch(0.230 0.017 245)`
- `--bg-inset`: `oklch(0.130 0.012 245)`
- `--hairline`: `oklch(1 0 0 / 0.09)`
- `--hairline-strong`: `oklch(1 0 0 / 0.17)`
- `--text-primary`: `oklch(0.96 0.004 240)`
- `--text-secondary`: `oklch(0.75 0.012 240)`
- `--text-muted`: `oklch(0.58 0.012 240)`
- `--accent-snow`: `oklch(0.74 0.14 224)`
- `--accent-snow-soft`: `oklch(0.74 0.14 224 / 0.13)`
- `--status-ok`: `oklch(0.75 0.14 162)`
- `--status-warn`: `oklch(0.79 0.15 75)`
- `--status-alert`: `oklch(0.69 0.17 28)`

---

## 2. Typography & Editorial Scale

- **Primary Sans:** `"Plus Jakarta Sans"`, `-apple-system`, `BlinkMacSystemFont`, sans-serif
- **Code / SQL / Telemetry Mono:** `"JetBrains Mono"`, `ui-monospace`, `SFMono-Regular`, `Menlo`, monospace
- **3x+ Editorial Scale Jump:**
  - Hero KPI Display: `36px`, weight `300` / `600`, `tabular-nums`, `letter-spacing: -0.03em`
  - View Title: `21px`, weight `600`, `letter-spacing: -0.02em`
  - Body Copy: `13.5px`, `line-height: 1.55`
  - Structural Micro-Labels: `11px`, weight `600`, `letter-spacing: 0.06em`, `text-transform: uppercase`

---

## 3. Layout Topology: Editorial Top Rail + Horizontal Mode Strip + Split Canvas

Unlike Demo #1's dark sidebar console, **SnowFlow** uses a **horizontal editorial navigation strip** directly beneath a single-line top command bar (`height <= 58px` at `1440px`), opening into a wide **12-column asymmetric split canvas** (`7fr / 5fr`) separated cleanly by `1px` hairlines.
- **Zero nested boxes-inside-boxes**, zero colored left-border accent stripes, zero emojis, zero cyberpunk brackets, zero `alert()`/`confirm()`/`prompt()`, zero `innerHTML`/`outerHTML`/`insertAdjacentHTML`.
- All icons are inline Lucide-style SVGs (`stroke-width="1.6"`), rendered exclusively via safe `DOMParser` (`image/svg+xml`) and `createElementNS`.
- Non-blocking Sonner-style toasts and smooth spring curves (`cubic-bezier(0.22, 1, 0.36, 1)`).
