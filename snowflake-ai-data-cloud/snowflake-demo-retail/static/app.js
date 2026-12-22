"use strict";

/* Solis Ops - Ramp / Stripe Operational Ledger Client (Pure DOM, Zero Unsafe Sinks) */

const ICONS = {
  snow: '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="2" y1="12" x2="22" y2="12"/><line x1="12" y1="2" x2="12" y2="22"/><path d="m20 16-4-4 4-4"/><path d="m4 8 4 4-4 4"/></svg>',
  zap: '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>',
  sparkles: '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"/></svg>',
  truck: '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/></svg>',
  moon: '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>',
  sun: '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/></svg>',
  reset: '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>',
  x: '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>',
};

const AISQL_PRESETS = [
  { label: "Hardware Defect (PT)", sku: "SKU-104", region: "Sudeste - SP", channel: "SAC Ticket", text: "Comprei 2 unidades do Fone ANC Pulse X2 para o escritorio e os dois cabos USB-C do lote 24B vieram sem passar carga." },
  { label: "BOPIS Stockout (PT)", sku: "SKU-101", region: "Nordeste", channel: "App Review", text: "O app mostrava 3 Cafeteiras Barista Pro disponiveis na loja de Recife, mas quando cheguei para retirar estava zerado ha 2 dias." },
  { label: "Carrier Delay (EN)", sku: "SKU-108", region: "Sul", channel: "Marketplace", text: "Air Fryer 6.5L arrived 7 days late in Porto Alegre with water damage on the outer box from the regional carrier." },
];

const ANALYST_PROMPTS = [
  "Quais 3 SKUs tem maior margem em risco nos proximos 14 dias?",
  "Compare GMV e margem bruta por regiao nos ultimos 14 dias.",
  "Qual SKU concentra mais tickets negativos de Product Defect?",
  "Compare receita e desconto medio entre App / Web e Physical Store.",
];

const state = {
  region: "All Regions",
  warehouse: "Small",
  model: "gemini-3.5-flash-lite",
  statusFilter: "ALL",
  searchQuery: "",
  overview: null,
  deployFiles: [],
  activeDeployIdx: 0,
  selectedMlSku: "SKU-101",
  lastForecast: null,
};

function el(tag, attrs, text) {
  const node = document.createElement(tag);
  if (attrs) {
    Object.entries(attrs).forEach(([k, v]) => {
      if (k === "class") node.className = v;
      else node.setAttribute(k, String(v));
    });
  }
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

function mountSvg(container, markup) {
  if (!container) return;
  const doc = new DOMParser().parseFromString(markup, "image/svg+xml");
  const svg = doc.documentElement;
  if (svg && svg.tagName.toLowerCase() === "svg") {
    container.replaceChildren(document.importNode(svg, true));
  }
}

function showToast(msg) {
  const stack = document.getElementById("toast-stack");
  const item = el("div", { class: "toast-item" }, msg);
  stack.appendChild(item);
  setTimeout(() => item.remove(), 3000);
}

function formatBRL(val) {
  const num = Number(val || 0);
  if (Math.abs(num) >= 1_000_000) return "R$ " + (num / 1_000_000).toFixed(2) + "M";
  if (Math.abs(num) >= 1_000) return "R$ " + (num / 1_000).toFixed(1) + "k";
  return "R$ " + num.toFixed(0);
}

function formatFullBRL(val) {
  return "R$ " + Number(val || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function renderFormattedMarkdown(container, rawText) {
  container.replaceChildren();
  const lines = String(rawText || "").split(/\r?\n/);
  let list = null;
  function appendInline(parent, str) {
    const re = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g;
    let last = 0;
    let m;
    while ((m = re.exec(str)) !== null) {
      if (m.index > last) parent.appendChild(document.createTextNode(str.slice(last, m.index)));
      const tok = m[0];
      if (tok.startsWith("**")) parent.appendChild(el("strong", null, tok.slice(2, -2)));
      else if (tok.startsWith("`")) parent.appendChild(el("code", { class: "mono" }, tok.slice(1, -1)));
      else parent.appendChild(el("em", null, tok.slice(1, -1)));
      last = re.lastIndex;
    }
    if (last < str.length) parent.appendChild(document.createTextNode(str.slice(last)));
  }
  for (const line of lines) {
    const t = line.trim();
    if (!t) { list = null; continue; }
    if (/^[-*]\s+/.test(t)) {
      if (!list) { list = el("ul"); container.appendChild(list); }
      const li = el("li");
      appendInline(li, t.replace(/^[-*]\s+/, ""));
      list.appendChild(li);
    } else {
      list = null;
      const p = el("p");
      appendInline(p, t);
      container.appendChild(p);
    }
  }
}

const API_BASE = window.location.pathname.replace(/\/index\.html$/, "").replace(/\/+$/, "");
function withBase(u) { return (typeof u === "string" && u.startsWith("/")) ? API_BASE + u : u; }

async function apiGet(url) {
  const res = await fetch(withBase(url));
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Request failed");
  return data;
}

async function apiPost(url, payload) {
  const res = await fetch(withBase(url), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload || {}),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Request failed");
  return data;
}

function hydrateIcons() {
  mountSvg(document.getElementById("brand-icon"), ICONS.snow);
  mountSvg(document.getElementById("theme-icon"), ICONS.moon);
  mountSvg(document.getElementById("reset-icon"), ICONS.reset);
  document.querySelectorAll("[data-icon]").forEach((n) => {
    const k = n.getAttribute("data-icon");
    if (ICONS[k]) mountSvg(n, ICONS[k]);
  });
}

function closeAllDrawers() {
  document.getElementById("drawer-backdrop").classList.add("hidden");
  document.getElementById("sku-drawer").classList.add("hidden");
  document.getElementById("sim-drawer").classList.add("hidden");
}

function openDrawer(id) {
  closeAllDrawers();
  document.getElementById("drawer-backdrop").classList.remove("hidden");
  document.getElementById(id).classList.remove("hidden");
}

function switchView(name) {
  closeAllDrawers();
  document.querySelectorAll(".mode-tab").forEach((b) => {
    const act = b.getAttribute("data-view") === name;
    b.classList.toggle("active", act);
    b.setAttribute("aria-selected", act ? "true" : "false");
  });
  document.querySelectorAll(".view-pane").forEach((p) => {
    p.classList.toggle("active", p.id === `view-${name}`);
  });
  if (name === "forecast") runMlForecast();
  else if (name === "deploy" && state.deployFiles.length === 0) loadDeployPack();
}

function buildSparklineSvg(values, status) {
  const NS = "http://www.w3.org/2000/svg";
  const W = 96;
  const H = 24;
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.setAttribute("class", "spark-svg");
  if (!values || values.length < 2) return svg;

  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(1, max - min);
  const pts = values.map((v, i) => {
    const x = 2 + (i / (values.length - 1)) * (W - 4);
    const y = H - 3 - ((v - min) / span) * (H - 6);
    return [x, y];
  });

  const strokeColor = status === "CRITICAL" ? "var(--alert)" : status === "WARNING" ? "var(--warn)" : "var(--brand-blue)";
  const line = document.createElementNS(NS, "polyline");
  line.setAttribute("points", pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" "));
  line.setAttribute("fill", "none");
  line.setAttribute("stroke", strokeColor);
  line.setAttribute("stroke-width", "1.6");
  line.setAttribute("stroke-linecap", "round");
  line.setAttribute("stroke-linejoin", "round");
  svg.appendChild(line);

  const [lx, ly] = pts[pts.length - 1];
  const dot = document.createElementNS(NS, "circle");
  dot.setAttribute("cx", lx.toFixed(1));
  dot.setAttribute("cy", ly.toFixed(1));
  dot.setAttribute("r", "2.2");
  dot.setAttribute("fill", strokeColor);
  svg.appendChild(dot);
  return svg;
}

function renderSummaryBar(kpis) {
  const bar = document.getElementById("kpi-strip");
  const items = [
    { lbl: "14d Omnichannel GMV", val: formatBRL(kpis.gmv_14d_brl), delta: `${Number(kpis.units_14d).toLocaleString("pt-BR")} units`, cls: "delta-muted" },
    { lbl: "14d Gross Margin", val: formatBRL(kpis.margin_14d_brl), delta: `${kpis.gross_margin_pct}% blended`, cls: "delta-ok" },
    { lbl: "Stockout Margin at Risk", val: formatBRL(kpis.margin_at_risk_14d_brl), delta: `${kpis.critical_skus} crit · ${kpis.warning_skus} warn`, cls: kpis.critical_skus > 0 ? "delta-alert" : "delta-ok" },
    { lbl: "Negative VoC Share", val: `${kpis.negative_review_pct}%`, delta: `${kpis.total_reviews} AISQL tickets`, cls: kpis.negative_review_pct > 45 ? "delta-alert" : "delta-muted" },
  ];
  bar.replaceChildren(
    ...items.map((it) => {
      const c = el("div", { class: "sum-cell" });
      c.appendChild(el("span", { class: "sum-lbl" }, it.lbl));
      const row = el("div", { class: "sum-val-row" });
      row.appendChild(el("span", { class: "sum-val" }, it.val));
      row.appendChild(el("span", { class: `sum-delta ${it.cls}` }, it.delta));
      c.appendChild(row);
      return c;
    })
  );
}

function renderSkuTable(skus) {
  const allCnt = skus.length;
  const critCnt = skus.filter((s) => s.stockout_status === "CRITICAL").length;
  const warnCnt = skus.filter((s) => s.stockout_status === "WARNING").length;
  const okCnt = skus.filter((s) => s.stockout_status === "HEALTHY").length;
  document.getElementById("cnt-all").textContent = String(allCnt);
  document.getElementById("cnt-crit").textContent = String(critCnt);
  document.getElementById("cnt-warn").textContent = String(warnCnt);
  document.getElementById("cnt-ok").textContent = String(okCnt);

  const q = state.searchQuery.trim().toLowerCase();
  const filtered = skus.filter((s) => {
    if (state.statusFilter !== "ALL" && s.stockout_status !== state.statusFilter) return false;
    if (q) {
      const hay = `${s.sku_id} ${s.sku_name} ${s.category} ${s.top_issue ? s.top_issue.entity : ""}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const tbody = document.getElementById("sku-radar-body");
  if (filtered.length === 0) {
    const tr = el("tr");
    const td = el("td", { colspan: "9" }, "No matching SKUs.");
    td.style.color = "var(--ink-muted)";
    tr.appendChild(td);
    tbody.replaceChildren(tr);
    return;
  }

  // Keep table tight on default unfiltered view (top 7 visible so revenue crosshair chart fits cleanly above 900px fold!)
  const visible = state.statusFilter === "ALL" && !q ? filtered.slice(0, 7) : filtered;
  tbody.replaceChildren(
    ...visible.map((s) => {
      const tr = el("tr", { class: "clickable-row" });
      tr.addEventListener("click", () => openSkuInspectorDrawer(s.sku_id));

      const tdProd = el("td");
      tdProd.appendChild(el("span", { class: "sku-name" }, s.sku_name));
      tdProd.appendChild(el("span", { class: "sku-meta" }, `${s.sku_id} · ${s.category} · ${s.gross_margin_pct}% GM`));
      tr.appendChild(tdProd);

      const tdSpark = el("td", { class: "spark-cell" });
      tdSpark.appendChild(buildSparklineSvg(s.sparkline, s.stockout_status));
      tr.appendChild(tdSpark);

      const sign = s.velocity_trend_pct > 0 ? "+" : "";
      const tdVel = el("td", { class: "num mono" });
      tdVel.appendChild(el("div", null, `${s.daily_velocity_14d}/d`));
      const trendEl = el("div", { class: "sku-meta" }, `${sign}${s.velocity_trend_pct}%`);
      if (s.velocity_trend_pct > 25) trendEl.style.color = "var(--alert)";
      tdVel.appendChild(trendEl);
      tr.appendChild(tdVel);

      tr.appendChild(el("td", { class: "num mono" }, `${s.current_stock_units}u`));

      const tdSup = el("td");
      const wrap = el("div", { class: "supply-wrap" });
      const track = el("div", { class: "supply-track" });
      const fill = el("div", {
        class: `supply-fill ${s.stockout_status === "CRITICAL" ? "supply-crit" : s.stockout_status === "WARNING" ? "supply-warn" : "supply-ok"}`,
      });
      fill.style.width = `${Math.min(100, Math.round((s.days_of_supply / 15) * 100))}%`;
      track.appendChild(fill);
      wrap.appendChild(track);
      wrap.appendChild(el("span", { class: "supply-num" }, `${s.days_of_supply}d`));
      tdSup.appendChild(wrap);
      tr.appendChild(tdSup);

      const tdRisk = el("td", { class: "num mono" }, s.margin_at_risk_14d_brl > 0 ? formatBRL(s.margin_at_risk_14d_brl) : "R$ 0");
      if (s.margin_at_risk_14d_brl > 150000) tdRisk.style.fontWeight = "600";
      tr.appendChild(tdRisk);

      const tdVoc = el("td");
      if (s.top_issue) {
        tdVoc.appendChild(el("span", { class: "voc-tag", title: `${s.top_issue.category}: ${s.top_issue.entity}` }, `${s.top_issue.count}x ${s.top_issue.entity}`));
      } else {
        tdVoc.appendChild(el("span", { class: "voc-clean" }, "Clean"));
      }
      tr.appendChild(tdVoc);

      const tdSt = el("td");
      const stCls = s.stockout_status === "CRITICAL" ? "st-critical" : s.stockout_status === "WARNING" ? "st-warning" : "st-healthy";
      const badge = el("span", { class: `status-badge ${stCls}` });
      badge.appendChild(el("span", { class: "st-dot" }));
      badge.appendChild(document.createTextNode(s.stockout_status));
      tdSt.appendChild(badge);
      tr.appendChild(tdSt);

      const tdAct = el("td", { class: "num" });
      const actBtn = el("button", { class: "row-action-btn", type: "button" }, s.stockout_status === "HEALTHY" ? "Inspect" : "Replenish");
      actBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        openSkuInspectorDrawer(s.sku_id);
      });
      tdAct.appendChild(actBtn);
      tr.appendChild(tdAct);

      return tr;
    })
  );
}

function renderCrosshairTrendChart(dailyTrend) {
  const container = document.getElementById("trend-chart-container");
  const readout = document.getElementById("chart-hover-readout");
  if (!dailyTrend || dailyTrend.length === 0) return;

  const W = 1320;
  const H = 162;
  const pad = { top: 14, right: 18, bottom: 24, left: 64 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const maxVal = Math.max(...dailyTrend.map((d) => d.gmv_brl)) * 1.12 || 1;
  const xAt = (i) => pad.left + (i / Math.max(1, dailyTrend.length - 1)) * plotW;
  const yAt = (v) => pad.top + plotH - (v / maxVal) * plotH;

  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);

  for (let t = 0; t <= 3; t++) {
    const val = (maxVal / 3) * t;
    const y = yAt(val);
    const l = document.createElementNS(NS, "line");
    l.setAttribute("x1", String(pad.left));
    l.setAttribute("x2", String(W - pad.right));
    l.setAttribute("y1", String(y));
    l.setAttribute("y2", String(y));
    l.setAttribute("stroke", "var(--border)");
    svg.appendChild(l);

    const lbl = document.createElementNS(NS, "text");
    lbl.setAttribute("x", String(pad.left - 8));
    lbl.setAttribute("y", String(y + 3));
    lbl.setAttribute("text-anchor", "end");
    lbl.setAttribute("fill", "var(--ink-muted)");
    lbl.setAttribute("font-size", "10.5");
    lbl.setAttribute("font-family", "JetBrains Mono, monospace");
    lbl.textContent = formatBRL(val);
    svg.appendChild(lbl);
  }

  const areaD =
    `M ${xAt(0).toFixed(1)},${(pad.top + plotH).toFixed(1)} ` +
    dailyTrend.map((d, i) => `L ${xAt(i).toFixed(1)},${yAt(d.gmv_brl).toFixed(1)}`).join(" ") +
    ` L ${xAt(dailyTrend.length - 1).toFixed(1)},${(pad.top + plotH).toFixed(1)} Z`;

  const area = document.createElementNS(NS, "path");
  area.setAttribute("d", areaD);
  area.setAttribute("fill", "var(--brand-blue-soft)");
  svg.appendChild(area);

  const gmvLine = document.createElementNS(NS, "polyline");
  gmvLine.setAttribute("points", dailyTrend.map((d, i) => `${xAt(i).toFixed(1)},${yAt(d.gmv_brl).toFixed(1)}`).join(" "));
  gmvLine.setAttribute("fill", "none");
  gmvLine.setAttribute("stroke", "var(--brand-blue)");
  gmvLine.setAttribute("stroke-width", "2");
  svg.appendChild(gmvLine);

  const mLine = document.createElementNS(NS, "polyline");
  mLine.setAttribute("points", dailyTrend.map((d, i) => `${xAt(i).toFixed(1)},${yAt(d.margin_brl).toFixed(1)}`).join(" "));
  mLine.setAttribute("fill", "none");
  mLine.setAttribute("stroke", "var(--ok)");
  mLine.setAttribute("stroke-width", "1.8");
  mLine.setAttribute("stroke-dasharray", "4 3");
  svg.appendChild(mLine);

  dailyTrend.forEach((d, i) => {
    if (i % 2 === 0 || i === dailyTrend.length - 1) {
      const xl = document.createElementNS(NS, "text");
      xl.setAttribute("x", xAt(i).toFixed(1));
      xl.setAttribute("y", String(H - 6));
      xl.setAttribute("text-anchor", "middle");
      xl.setAttribute("fill", "var(--ink-muted)");
      xl.setAttribute("font-size", "10.5");
      xl.setAttribute("font-family", "JetBrains Mono, monospace");
      xl.textContent = d.sale_day.slice(5);
      svg.appendChild(xl);
    }
  });

  // Interactive Vertical Crosshair & Snap Dots
  const crossLine = document.createElementNS(NS, "line");
  crossLine.setAttribute("y1", String(pad.top));
  crossLine.setAttribute("y2", String(pad.top + plotH));
  crossLine.setAttribute("stroke", "var(--ink-primary)");
  crossLine.setAttribute("stroke-width", "1");
  crossLine.setAttribute("stroke-dasharray", "3 3");
  crossLine.style.opacity = "0";
  svg.appendChild(crossLine);

  const dotGmv = document.createElementNS(NS, "circle");
  dotGmv.setAttribute("r", "4");
  dotGmv.setAttribute("fill", "var(--brand-blue)");
  dotGmv.style.opacity = "0";
  svg.appendChild(dotGmv);

  const dotMgn = document.createElementNS(NS, "circle");
  dotMgn.setAttribute("r", "3.5");
  dotMgn.setAttribute("fill", "var(--ok)");
  dotMgn.style.opacity = "0";
  svg.appendChild(dotMgn);

  svg.addEventListener("mousemove", (ev) => {
    const rect = svg.getBoundingClientRect();
    const relX = ((ev.clientX - rect.left) / rect.width) * W;
    const norm = Math.max(0, Math.min(1, (relX - pad.left) / plotW));
    const idx = Math.round(norm * (dailyTrend.length - 1));
    const d = dailyTrend[idx];
    const cx = xAt(idx);
    crossLine.setAttribute("x1", cx.toFixed(1));
    crossLine.setAttribute("x2", cx.toFixed(1));
    crossLine.style.opacity = "0.55";
    dotGmv.setAttribute("cx", cx.toFixed(1));
    dotGmv.setAttribute("cy", yAt(d.gmv_brl).toFixed(1));
    dotGmv.style.opacity = "1";
    dotMgn.setAttribute("cx", cx.toFixed(1));
    dotMgn.setAttribute("cy", yAt(d.margin_brl).toFixed(1));
    dotMgn.style.opacity = "1";
    readout.textContent = `${d.sale_day} · GMV ${formatFullBRL(d.gmv_brl)} · Margin ${formatFullBRL(d.margin_brl)} · ${d.units} units`;
  });

  svg.addEventListener("mouseleave", () => {
    crossLine.style.opacity = "0";
    dotGmv.style.opacity = "0";
    dotMgn.style.opacity = "0";
    readout.textContent = "Hover chart to inspect daily Silver Dynamic Table totals";
  });

  container.replaceChildren(svg);
}

async function openSkuInspectorDrawer(skuId) {
  state.selectedMlSku = skuId;
  openDrawer("sku-drawer");
  document.getElementById("drawer-sku-id").textContent = skuId;
  document.getElementById("drawer-sku-name").textContent = "Computing Snowpark Python Forecast...";
  const body = document.getElementById("drawer-sku-body");
  body.replaceChildren(el("div", { class: "mono-subtle" }, "Running walk-forward Holt-Winters EWMA on 90-day DuckDB series..."));

  try {
    const res = await apiPost("/api/ml/forecast", { sku_id: skuId, promo_lift_pct: 15, safety_days: 4 });
    state.lastForecast = res;
    document.getElementById("drawer-sku-id").textContent = `${res.sku.sku_id} · ${res.sku.category} · Walk-Forward MAPE ${res.model_diagnostics.mape_pct}%`;
    document.getElementById("drawer-sku-name").textContent = res.sku.sku_name;

    const fin = res.financial_impact;
    const stats = el("div", { class: "mini-stat-row" });
    [
      ["On Hand", `${fin.current_stock_units}u`],
      ["14d Demand", `${fin.forecast_14d_units}u`],
      ["Stockout Cliff", fin.stockout_day_index ? `Day +${fin.stockout_day_index}` : "Safe"],
      ["Recoverable", formatBRL(fin.recovered_net_margin_brl)],
    ].forEach(([l, v]) => {
      const c = el("div", { class: "mini-stat-cell" });
      c.appendChild(el("div", { class: "f-label" }, l));
      c.appendChild(el("div", { class: "mini-stat-val" }, v));
      stats.appendChild(c);
    });

    const chartHost = el("div", { class: "crosshair-chart-stage" });
    renderMlChartInto(chartHost, res, 420, 170);

    const econ = el("div", { class: "econ-list" });
    [
      ["Recommended Express Transfer", `${fin.recommended_replenishment_units} units`, false],
      ["Inter-DC Arrival ETA", `${res.simulation_inputs.express_transfer_days} days`, false],
      ["Margin at Risk (No Action)", formatFullBRL(fin.lost_margin_no_action_brl), false],
      ["Inter-DC Freight Cost", formatFullBRL(fin.express_freight_cost_brl), false],
      ["Net Margin Recovered", formatFullBRL(fin.recovered_net_margin_brl), true],
    ].forEach(([k, v, hi]) => {
      const r = el("div", { class: `econ-row ${hi ? "hi" : ""}` });
      r.appendChild(el("span", null, k));
      r.appendChild(el("span", { class: "mono" }, v));
      econ.appendChild(r);
    });

    const btnRow = el("div", { class: "ops-form" });
    const execBtn = el("button", { class: "ops-btn ops-btn-ok full-width", type: "button" }, fin.recommended_replenishment_units > 0 ? `Dispatch +${fin.recommended_replenishment_units}u Express Transfer` : "Inventory Fully Covered");
    execBtn.disabled = fin.recommended_replenishment_units <= 0;
    execBtn.addEventListener("click", async () => {
      execBtn.disabled = true;
      const rep = await apiPost("/api/inventory/replenish", { sku_id: skuId, transfer_units: fin.recommended_replenishment_units, source_dc: "CD Cajamar Hub" });
      showToast(`${rep.sku_id}: ${rep.before_status} -> ${rep.after_status} (${formatBRL(rep.margin_protected_brl)} protected)`);
      await refreshOverview();
      await openSkuInspectorDrawer(skuId);
    });

    const openFullBtn = el("button", { class: "ops-btn ops-btn-secondary full-width", type: "button" }, "Open Full Demand ML Workbench");
    openFullBtn.addEventListener("click", () => {
      document.getElementById("ml-sku").value = skuId;
      switchView("forecast");
    });

    btnRow.appendChild(execBtn);
    btnRow.appendChild(openFullBtn);
    body.replaceChildren(stats, chartHost, econ, btnRow);
  } catch (err) {
    body.replaceChildren(el("div", { class: "mono-subtle" }, err.message));
  }
}

function renderPipelineDiagram(pipeline) {
  const wrap = document.getElementById("pipeline-diagram");
  const lastRun = (pipeline.runs && pipeline.runs[0]) || { silver_refresh_ms: 2.5, gold_refresh_ms: 1.8 };
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 420 82");

  const boxes = [
    { x: 4, w: 120, tier: "BRONZE", count: Number(pipeline.bronze_rows).toLocaleString("pt-BR"), sub: "Snowpipe Live" },
    { x: 150, w: 120, tier: "SILVER DT", count: Number(pipeline.silver_rows).toLocaleString("pt-BR"), sub: `${lastRun.silver_refresh_ms}ms` },
    { x: 296, w: 120, tier: "GOLD DT", count: `${pipeline.gold_rows} SKUs`, sub: `${lastRun.gold_refresh_ms}ms` },
  ];

  [[124, 150], [270, 296]].forEach(([x1, x2]) => {
    const line = document.createElementNS(NS, "line");
    line.setAttribute("x1", String(x1));
    line.setAttribute("x2", String(x2 - 4));
    line.setAttribute("y1", "41");
    line.setAttribute("y2", "41");
    line.setAttribute("stroke", "var(--brand-blue)");
    line.setAttribute("stroke-width", "1.8");
    line.setAttribute("class", "animated-flow-line");
    svg.appendChild(line);
  });

  boxes.forEach((b) => {
    const r = document.createElementNS(NS, "rect");
    r.setAttribute("x", String(b.x));
    r.setAttribute("y", "6");
    r.setAttribute("width", String(b.w));
    r.setAttribute("height", "70");
    r.setAttribute("rx", "6");
    r.setAttribute("fill", "var(--bg-surface)");
    r.setAttribute("stroke", "var(--border-strong)");
    svg.appendChild(r);

    const t1 = document.createElementNS(NS, "text");
    t1.setAttribute("x", String(b.x + 10));
    t1.setAttribute("y", "23");
    t1.setAttribute("fill", "var(--brand-blue)");
    t1.setAttribute("font-size", "9.5");
    t1.setAttribute("font-weight", "700");
    t1.textContent = b.tier;
    svg.appendChild(t1);

    const t2 = document.createElementNS(NS, "text");
    t2.setAttribute("x", String(b.x + 10));
    t2.setAttribute("y", "45");
    t2.setAttribute("fill", "var(--ink-primary)");
    t2.setAttribute("font-size", "13.5");
    t2.setAttribute("font-weight", "700");
    t2.setAttribute("font-family", "JetBrains Mono, monospace");
    t2.textContent = b.count;
    svg.appendChild(t2);

    const t3 = document.createElementNS(NS, "text");
    t3.setAttribute("x", String(b.x + 10));
    t3.setAttribute("y", "63");
    t3.setAttribute("fill", "var(--ink-muted)");
    t3.setAttribute("font-size", "9.5");
    t3.textContent = b.sub;
    svg.appendChild(t3);
  });
  wrap.replaceChildren(svg);

  const runsList = document.getElementById("dt-runs-list");
  runsList.replaceChildren(
    ...pipeline.runs.slice(0, 6).map((run) => {
      const row = el("div", { class: "run-row" });
      const left = el("div");
      left.appendChild(el("div", { class: "sku-name" }, `${run.run_id} · ${run.trigger_source}`));
      left.appendChild(el("div", { class: "sku-meta" }, `Silver ${run.silver_refresh_ms}ms -> Gold ${run.gold_refresh_ms}ms`));
      row.appendChild(left);
      row.appendChild(el("span", { class: "status-badge st-healthy" }, run.status));
      return row;
    })
  );
}

function renderVocSection(vocCategories, recentReviews) {
  const bars = document.getElementById("voc-bars");
  const maxCnt = Math.max(...vocCategories.map((c) => c.count), 1);
  bars.replaceChildren(
    ...vocCategories.map((c) => {
      const row = el("div", { class: "bar-row" });
      const head = el("div", { class: "bar-label-line" });
      head.appendChild(el("span", null, c.category));
      head.appendChild(el("span", { class: "mono" }, `${c.count} (${c.avg_sentiment})`));
      row.appendChild(head);
      const track = el("div", { class: "bar-track" });
      const fill = el("div", { class: `bar-fill ${c.avg_sentiment < -0.15 ? "neg" : c.avg_sentiment > 0.25 ? "pos" : ""}` });
      fill.style.width = `${Math.round((c.count / maxCnt) * 100)}%`;
      track.appendChild(fill);
      row.appendChild(track);
      return row;
    })
  );

  document.getElementById("voc-count-label").textContent = `${recentReviews.length} latest records`;
  const feed = document.getElementById("voc-feed");
  feed.replaceChildren(
    ...recentReviews.map((r) => {
      const item = el("div", { class: "voc-item" });
      const head = el("div", { class: "voc-item-head" });
      head.appendChild(el("span", { class: "mono-subtle" }, `${r.review_id} · ${r.sku_id} · ${r.region}`));
      const cls = r.ai_sentiment_label === "Negative" ? "st-critical" : r.ai_sentiment_label === "Positive" ? "st-healthy" : "st-neutral";
      head.appendChild(el("span", { class: `status-badge ${cls}` }, `${r.ai_category} (${r.ai_sentiment_score})`));
      item.appendChild(head);
      item.appendChild(el("div", { class: "voc-quote" }, `"${r.review_text}"`));
      item.appendChild(el("div", { class: "voc-summary" }, `${r.ai_entity_issue} · ${r.ai_summary}`));
      return item;
    })
  );
}

function populateSelectors(data) {
  const regionSel = document.getElementById("region-select");
  if (regionSel.options.length <= 1) {
    regionSel.replaceChildren(...data.allowed_regions.map((r) => el("option", { value: r }, r)));
    regionSel.value = state.region;
  }
  const whSel = document.getElementById("warehouse-select");
  if (whSel.options.length <= 1) {
    whSel.replaceChildren(...data.warehouse_sizes.map((w) => el("option", { value: w }, `WH: ${w}`)));
    whSel.value = state.warehouse;
  }
  const modSel = document.getElementById("model-select");
  if (modSel.options.length <= 1) {
    modSel.replaceChildren(...Object.entries(data.allowed_models).map(([id, lbl]) => el("option", { value: id }, lbl.replace(/\s*\([^)]*\)/, ""))));
    modSel.value = state.model;
  }
  ["stream-sku", "aisql-sku", "ml-sku"].forEach((id) => {
    const sel = document.getElementById(id);
    const prev = sel.value;
    sel.replaceChildren(...data.sku_radar.map((s) => el("option", { value: s.sku_id }, `${s.sku_id} · ${s.sku_name.split(" ").slice(0, 3).join(" ")}`)));
    if (prev) sel.value = prev;
    else if (id === "aisql-sku") sel.value = "SKU-104";
    else sel.value = state.selectedMlSku;
  });

  const sqlChips = document.getElementById("sql-preset-chips");
  if (sqlChips.childElementCount === 0 && data.sql_presets) {
    sqlChips.replaceChildren(
      ...data.sql_presets.map((p) => {
        const b = el("button", { class: "chip-btn", type: "button" }, p.title);
        b.addEventListener("click", () => {
          document.getElementById("sql-editor").value = p.sql;
          runSqlWorksheet();
        });
        return b;
      })
    );
    document.getElementById("sql-editor").value = data.sql_presets[0].sql;
  }
}

async function refreshOverview() {
  const qs = new URLSearchParams({ region: state.region, warehouse: state.warehouse });
  const data = await apiGet(`/api/overview?${qs.toString()}`);
  state.overview = data;
  populateSelectors(data);
  renderSummaryBar(data.kpis);
  renderSkuTable(data.sku_radar);
  renderCrosshairTrendChart(data.daily_trend);
  renderPipelineDiagram(data.pipeline);
  renderVocSection(data.voc_categories, data.recent_reviews);
  document.getElementById("telemetry-text").textContent =
    `Dynamic Tables · ${Number(data.pipeline.bronze_rows).toLocaleString("pt-BR")} rows · 60s lag`;
}

function renderMlChartInto(container, data, W, H) {
  const actuals = data.recent_actuals || [];
  const forecast = data.forecast_14d || [];
  const total = actuals.length + forecast.length;
  if (total === 0) return;

  const pad = { top: 16, right: 16, bottom: 24, left: 42 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;
  const maxY = Math.max(...actuals.map((a) => a.units), ...forecast.map((f) => f.upper_90)) * 1.12 || 10;
  const xAt = (i) => pad.left + (i / Math.max(1, total - 1)) * plotW;
  const yAt = (v) => pad.top + plotH - (v / maxY) * plotH;

  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);

  for (let i = 0; i <= 3; i++) {
    const val = (maxY / 3) * i;
    const y = yAt(val);
    const l = document.createElementNS(NS, "line");
    l.setAttribute("x1", String(pad.left));
    l.setAttribute("x2", String(W - pad.right));
    l.setAttribute("y1", String(y));
    l.setAttribute("y2", String(y));
    l.setAttribute("stroke", "var(--border)");
    svg.appendChild(l);

    const t = document.createElementNS(NS, "text");
    t.setAttribute("x", String(pad.left - 6));
    t.setAttribute("y", String(y + 3));
    t.setAttribute("text-anchor", "end");
    t.setAttribute("fill", "var(--ink-muted)");
    t.setAttribute("font-size", "9.5");
    t.setAttribute("font-family", "JetBrains Mono, monospace");
    t.textContent = `${Math.round(val)}u`;
    svg.appendChild(t);
  }

  const bandTop = forecast.map((f, j) => `${xAt(actuals.length + j).toFixed(1)},${yAt(f.upper_90).toFixed(1)}`);
  const bandBot = forecast.slice().reverse().map((f, j) => `${xAt(actuals.length + (forecast.length - 1 - j)).toFixed(1)},${yAt(f.lower_90).toFixed(1)}`);
  const poly = document.createElementNS(NS, "polygon");
  poly.setAttribute("points", [...bandTop, ...bandBot].join(" "));
  poly.setAttribute("fill", "var(--brand-blue-soft)");
  svg.appendChild(poly);

  const actLine = document.createElementNS(NS, "polyline");
  actLine.setAttribute("points", actuals.map((a, i) => `${xAt(i).toFixed(1)},${yAt(a.units).toFixed(1)}`).join(" "));
  actLine.setAttribute("fill", "none");
  actLine.setAttribute("stroke", "var(--ink-muted)");
  actLine.setAttribute("stroke-width", "1.8");
  svg.appendChild(actLine);

  const fcLine = document.createElementNS(NS, "polyline");
  fcLine.setAttribute(
    "points",
    [
      `${xAt(actuals.length - 1).toFixed(1)},${yAt(actuals[actuals.length - 1].units).toFixed(1)}`,
      ...forecast.map((f, j) => `${xAt(actuals.length + j).toFixed(1)},${yAt(f.forecast_units).toFixed(1)}`),
    ].join(" ")
  );
  fcLine.setAttribute("fill", "none");
  fcLine.setAttribute("stroke", "var(--brand-blue)");
  fcLine.setAttribute("stroke-width", "2.2");
  svg.appendChild(fcLine);

  const cliff = data.financial_impact.stockout_day_index;
  if (cliff !== null && cliff !== undefined) {
    const cx = xAt(actuals.length + cliff - 1);
    const sLine = document.createElementNS(NS, "line");
    sLine.setAttribute("x1", cx.toFixed(1));
    sLine.setAttribute("x2", cx.toFixed(1));
    sLine.setAttribute("y1", String(pad.top));
    sLine.setAttribute("y2", String(pad.top + plotH));
    sLine.setAttribute("stroke", "var(--alert)");
    sLine.setAttribute("stroke-width", "1.8");
    sLine.setAttribute("stroke-dasharray", "3 2");
    svg.appendChild(sLine);
  }

  container.replaceChildren(svg);
}

async function runMlForecast(ev) {
  if (ev) ev.preventDefault();
  const skuId = document.getElementById("ml-sku").value || state.selectedMlSku;
  const promo = Number(document.getElementById("ml-promo").value || 15);
  const safety = Number(document.getElementById("ml-safety").value || 4);
  const lead = Number(document.getElementById("ml-lead").value || 6);

  const res = await apiPost("/api/ml/forecast", { sku_id: skuId, promo_lift_pct: promo, safety_days: safety, lead_time_days: lead });
  state.lastForecast = res;
  document.getElementById("ml-mape-badge").textContent = `Walk-Forward MAPE ${res.model_diagnostics.mape_pct}%`;
  document.getElementById("ml-chart-title").textContent = `${res.sku.sku_id} · ${res.sku.sku_name}`;
  document.getElementById("ml-algo-label").textContent = `Holt-Winters EWMA · Regime x${res.model_diagnostics.regime_multiplier}`;

  const fin = res.financial_impact;
  const kpiGrid = document.getElementById("ml-kpi-grid");
  kpiGrid.replaceChildren(
    ...[
      ["14d Demand", `${fin.forecast_14d_units}u`],
      ["Stockout Cliff", fin.stockout_day_index ? `Day +${fin.stockout_day_index}` : "None (Safe)"],
      ["Margin at Risk", formatBRL(fin.lost_margin_no_action_brl)],
      ["Net Recovered", formatBRL(fin.recovered_net_margin_brl)],
    ].map(([l, v]) => {
      const c = el("div", { class: "mini-stat-cell" });
      c.appendChild(el("div", { class: "f-label" }, l));
      c.appendChild(el("div", { class: "mini-stat-val" }, v));
      return c;
    })
  );

  renderMlChartInto(document.getElementById("ml-chart-container"), res, 760, 210);

  const tbody = document.getElementById("ml-schedule-body");
  tbody.replaceChildren(
    ...res.forecast_14d.map((d) => {
      const tr = el("tr");
      tr.appendChild(el("td", { class: "mono" }, `D+${d.day_index} (${d.weekday})`));
      tr.appendChild(el("td", { class: "mono" }, d.date));
      tr.appendChild(el("td", { class: "num mono" }, d.forecast_units));
      tr.appendChild(el("td", { class: "num mono" }, `${d.lower_90} - ${d.upper_90}`));
      tr.appendChild(el("td", { class: "num mono" }, `${d.projected_stock_no_action}u`));
      const tx = el("td", { class: "num mono" }, `${d.projected_stock_with_transfer}u`);
      tx.style.color = "var(--ok)";
      tr.appendChild(tx);
      const un = el("td", { class: "num mono" }, d.unmet_units > 0 ? `-${d.unmet_units}u` : "0");
      if (d.unmet_units > 0) un.style.color = "var(--alert)";
      tr.appendChild(un);
      return tr;
    })
  );

  const econ = document.getElementById("ml-economics-panel");
  econ.replaceChildren(
    ...[
      ["Current Stock", `${fin.current_stock_units}u`, false],
      ["Express Transfer Qty", `${fin.recommended_replenishment_units}u`, false],
      ["Express Arrival ETA", `${res.simulation_inputs.express_transfer_days} days`, false],
      ["Margin at Risk", formatFullBRL(fin.lost_margin_no_action_brl), false],
      ["Freight Cost", formatFullBRL(fin.express_freight_cost_brl), false],
      ["Net Margin Recovered", formatFullBRL(fin.recovered_net_margin_brl), true],
    ].map(([k, v, hi]) => {
      const r = el("div", { class: `econ-row ${hi ? "hi" : ""}` });
      r.appendChild(el("span", null, k));
      r.appendChild(el("span", { class: "mono" }, v));
      return r;
    })
  );

  const repBtn = document.getElementById("replenish-exec-btn");
  const repLbl = document.getElementById("replenish-btn-label");
  if (fin.recommended_replenishment_units > 0) {
    repBtn.disabled = false;
    repLbl.textContent = `Dispatch +${fin.recommended_replenishment_units}u Express Transfer`;
  } else {
    repBtn.disabled = true;
    repLbl.textContent = "Inventory Fully Covered";
  }
}

async function handleStreamSubmit(ev) {
  ev.preventDefault();
  const res = await apiPost("/api/stream/ingest", {
    sku_id: document.getElementById("stream-sku").value,
    region: document.getElementById("stream-region").value,
    channel: document.getElementById("stream-channel").value,
    burst_units: Number(document.getElementById("stream-units").value || 45),
  });
  const fb = document.getElementById("stream-feedback");
  fb.classList.remove("hidden");
  fb.textContent = `${res.dynamic_table_run.run_id}: +${res.units_ingested}u on ${res.sku_id} -> stock ${res.new_stock}u (${res.gold_snapshot.days_of_supply}d, ${res.gold_snapshot.stockout_status})`;
  showToast(`Dynamic Tables refreshed (${res.dynamic_table_run.silver_refresh_ms}ms)`);
  await refreshOverview();
}

async function handleAisqlSubmit(ev) {
  ev.preventDefault();
  const btn = document.getElementById("aisql-submit");
  btn.disabled = true;
  try {
    const res = await apiPost("/api/aisql/analyze", {
      sku_id: document.getElementById("aisql-sku").value,
      region: document.getElementById("aisql-region").value,
      source_channel: document.getElementById("aisql-channel").value,
      review_text: document.getElementById("aisql-text").value,
      persist: document.getElementById("aisql-persist").checked,
      model: state.model,
      lang: window.__APP_LANG || "en",
    });
    const out = document.getElementById("aisql-output-panel");
    out.classList.remove("hidden");
    const o = res.aisql_output;
    out.replaceChildren(
      el("div", { class: "panel-head-row" }, `${o.category} · ${o.sentiment_label} (${o.sentiment_score}) · ${res.latency_ms}ms`),
      el("div", null, `Root Cause: ${o.entity_issue} - ${o.summary}`),
      el("div", { class: "mono-subtle" }, `Action: ${o.recommended_action}`),
      el("pre", { class: "code-snippet" }, res.native_snowflake_aisql)
    );
    showToast(`AISQL classified: ${o.category}`);
    if (res.persisted_record) await refreshOverview();
  } finally {
    btn.disabled = false;
  }
}

function renderSqlResultTable(container, sqlRes) {
  container.replaceChildren();
  const tag = sqlRes.cache_hit ? "24h Cache HIT · 0 credits" : `${sqlRes.execution_ms}ms · ${sqlRes.credits_consumed} cr`;
  container.appendChild(el("div", { class: "mono-subtle" }, `${sqlRes.row_count} rows · ${tag}`));
  if (!sqlRes.rows || sqlRes.rows.length === 0) return;

  const wrap = el("div", { class: "table-scroll-sm mt-12" });
  const tbl = el("table", { class: "ops-table" });
  const thead = el("thead");
  const hr = el("tr");
  sqlRes.columns.forEach((c) => hr.appendChild(el("th", null, c)));
  thead.appendChild(hr);
  tbl.appendChild(thead);
  const tbody = el("tbody");
  sqlRes.rows.slice(0, 20).forEach((row) => {
    const tr = el("tr");
    sqlRes.columns.forEach((c) => tr.appendChild(el("td", { class: typeof row[c] === "number" ? "num mono" : "" }, String(row[c] ?? "-"))));
    tbody.appendChild(tr);
  });
  tbl.appendChild(tbody);
  wrap.appendChild(tbl);
  container.appendChild(wrap);
}

async function handleAnalystAsk(ev) {
  ev.preventDefault();
  const q = document.getElementById("analyst-input").value.trim();
  if (!q) return;
  const btn = document.getElementById("analyst-submit");
  btn.disabled = true;
  try {
    const res = await apiPost("/api/analyst/ask", { question: q, warehouse: state.warehouse, model: state.model, lang: window.__APP_LANG || "en" });
    const out = document.getElementById("analyst-response");
    out.classList.remove("hidden");
    const prose = el("div", { class: "analyst-prose" });
    renderFormattedMarkdown(prose, res.answer);
    const tblBox = el("div");
    renderSqlResultTable(tblBox, res.sql_result);
    out.replaceChildren(prose, el("pre", { class: "code-snippet" }, res.sql_result.sql_executed), tblBox);
    document.getElementById("sql-editor").value = res.sql_result.sql_executed;
  } finally {
    btn.disabled = false;
  }
}

async function runSqlWorksheet(ev) {
  if (ev) ev.preventDefault();
  const wrap = document.getElementById("sql-results-wrap");
  try {
    const res = await apiPost("/api/sql/execute", { sql: document.getElementById("sql-editor").value.trim(), warehouse: state.warehouse, use_cache: true });
    document.getElementById("sql-telemetry").textContent = res.cache_hit ? `Cache HIT · 0 cr` : `${res.execution_ms}ms · ${res.credits_consumed} cr`;
    renderSqlResultTable(wrap, res);
  } catch (err) {
    wrap.replaceChildren(el("div", { class: "voc-tag" }, err.message));
  }
}

async function loadDeployPack() {
  const data = await apiGet("/api/deploy-pack");
  state.deployFiles = data.files || [];
  renderDeployPack();
}

function renderDeployPack() {
  const tabs = document.getElementById("deploy-tabs");
  tabs.replaceChildren(
    ...state.deployFiles.map((f, idx) => {
      const b = el("button", { class: `chip-btn ${idx === state.activeDeployIdx ? "active" : ""}`, type: "button" }, f.filename);
      b.addEventListener("click", () => { state.activeDeployIdx = idx; renderDeployPack(); });
      return b;
    })
  );
  const active = state.deployFiles[state.activeDeployIdx];
  if (active) {
    document.getElementById("deploy-meta").textContent = `${active.title} · ${active.description}`;
    document.getElementById("deploy-code-view").textContent = active.code;
  }
}

function initListeners() {
  document.querySelectorAll(".mode-tab").forEach((b) => b.addEventListener("click", () => switchView(b.getAttribute("data-view"))));

  document.querySelectorAll("#status-filter-pills .filter-pill").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.statusFilter = btn.getAttribute("data-filter");
      document.querySelectorAll("#status-filter-pills .filter-pill").forEach((p) => p.classList.toggle("active", p === btn));
      if (state.overview) renderSkuTable(state.overview.sku_radar);
    });
  });

  document.getElementById("sku-search-input").addEventListener("input", (e) => {
    state.searchQuery = e.target.value;
    if (state.overview) renderSkuTable(state.overview.sku_radar);
  });

  document.getElementById("open-sim-drawer").addEventListener("click", () => openDrawer("sim-drawer"));
  document.getElementById("pipeline-pill-btn").addEventListener("click", () => openDrawer("sim-drawer"));
  document.getElementById("close-sku-drawer").addEventListener("click", closeAllDrawers);
  document.getElementById("close-sim-drawer").addEventListener("click", closeAllDrawers);
  document.getElementById("drawer-backdrop").addEventListener("click", closeAllDrawers);

  document.getElementById("region-select").addEventListener("change", (e) => { state.region = e.target.value; refreshOverview(); });
  document.getElementById("warehouse-select").addEventListener("change", (e) => { state.warehouse = e.target.value; refreshOverview(); });
  document.getElementById("model-select").addEventListener("change", (e) => { state.model = e.target.value; });

  document.getElementById("theme-toggle").addEventListener("click", () => {
    const html = document.documentElement;
    const isDark = html.getAttribute("data-theme") === "dark";
    html.setAttribute("data-theme", isDark ? "light" : "dark");
    mountSvg(document.getElementById("theme-icon"), isDark ? ICONS.moon : ICONS.sun);
  });

  document.getElementById("reset-btn").addEventListener("click", async () => {
    await apiPost("/api/session/reset", {});
    closeAllDrawers();
    showToast("Data baseline restored");
    await refreshOverview();
  });

  document.getElementById("stream-form").addEventListener("submit", handleStreamSubmit);
  document.getElementById("aisql-form").addEventListener("submit", handleAisqlSubmit);
  document.getElementById("ml-form").addEventListener("submit", runMlForecast);
  document.getElementById("analyst-form").addEventListener("submit", handleAnalystAsk);
  document.getElementById("sql-form").addEventListener("submit", runSqlWorksheet);

  document.getElementById("replenish-exec-btn").addEventListener("click", async () => {
    if (!state.lastForecast) return;
    const fin = state.lastForecast.financial_impact;
    const rep = await apiPost("/api/inventory/replenish", { sku_id: state.lastForecast.sku.sku_id, transfer_units: fin.recommended_replenishment_units });
    const fb = document.getElementById("replenish-feedback");
    fb.classList.remove("hidden");
    fb.textContent = `${rep.sku_id}: ${rep.before_status} -> ${rep.after_status} (${formatFullBRL(rep.margin_protected_brl)} protected)`;
    await refreshOverview();
    await runMlForecast();
  });

  document.getElementById("ml-promo").addEventListener("input", (e) => { document.getElementById("ml-promo-val").textContent = `${Number(e.target.value) >= 0 ? "+" : ""}${e.target.value}%`; });
  document.getElementById("ml-safety").addEventListener("input", (e) => { document.getElementById("ml-safety-val").textContent = `${e.target.value} days`; });
  document.getElementById("ml-lead").addEventListener("input", (e) => { document.getElementById("ml-lead-val").textContent = `${e.target.value} days`; });
  document.getElementById("ml-sku").addEventListener("change", () => runMlForecast());

  const aisqlChips = document.getElementById("aisql-presets");
  aisqlChips.replaceChildren(
    ...AISQL_PRESETS.map((p) => {
      const b = el("button", { class: "chip-btn", type: "button" }, p.label);
      b.addEventListener("click", () => {
        document.getElementById("aisql-sku").value = p.sku;
        document.getElementById("aisql-region").value = p.region;
        document.getElementById("aisql-channel").value = p.channel;
        document.getElementById("aisql-text").value = p.text;
      });
      return b;
    })
  );
  document.getElementById("aisql-text").value = AISQL_PRESETS[0].text;

  const anChips = document.getElementById("analyst-prompts");
  anChips.replaceChildren(
    ...ANALYST_PROMPTS.map((q) => {
      const b = el("button", { class: "chip-btn", type: "button" }, q);
      b.addEventListener("click", () => { document.getElementById("analyst-input").value = q; document.getElementById("analyst-form").requestSubmit(); });
      return b;
    })
  );

  document.getElementById("copy-deploy-btn").addEventListener("click", async () => {
    const active = state.deployFiles[state.activeDeployIdx];
    if (active) { try { await navigator.clipboard.writeText(active.code); showToast(`Copied ${active.filename}`); } catch {} }
  });
}

window.addEventListener("DOMContentLoaded", async () => {
  hydrateIcons();
  initListeners();
  await refreshOverview();
});
