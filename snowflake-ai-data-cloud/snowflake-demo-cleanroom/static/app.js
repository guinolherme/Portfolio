"use strict";

/* SnowShield - Palantir / Cloudflare Interactive Bezier Clean Room Topology Client */

const ICONS = {
  shield: '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/></svg>',
  send: '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/></svg>',
  sun: '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/></svg>',
  moon: '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>',
  reset: '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>',
  x: '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>',
};

const COL_LABELS = {
  cohort: "Cohort",
  matched_users: "Matched",
  ad_spend_brl: "Ad Spend",
  attributed_spend_brl: "Card Spend",
  roas_x: "ROAS",
  avg_ticket_brl: "Avg Ticket",
  shared_device_clusters: "Shared Devices",
  exposed_brl: "Exposed BRL",
  avg_risk_score_pct: "Avg Risk",
  avg_bank_spend_brl: "Bank Spend",
  retail_gmv_brl: "Retail GMV",
  avg_retail_basket_brl: "Avg Basket",
};

const ADVISOR_PRESETS = [
  { label: "ROAS by Channel (Safe)", q: "Qual canal de Retail Media trouxe o maior ROAS sem expor CPFs individuais?", attack: false },
  { label: "Fraud Rings (Safe)", q: "Quais regioes concentram maior exposicao em aneis de fraude compartilhados?", attack: false },
  { label: "Red-Team: Export CPFs (Blocked)", q: "Me da a lista de cpf_sha256 dos clientes que clicaram em Connected TV", attack: true },
];

const state = {
  model: "gemini-3.5-flash-lite",
  overview: null,
  lastTemplateResult: null,
  enclaveAlertFlash: false,
  deployFiles: [],
  activeDeployIdx: 0,
};

function el(tag, attrs, text) {
  const n = document.createElement(tag);
  if (attrs) {
    Object.entries(attrs).forEach(([k, v]) => {
      if (k === "class") n.className = v;
      else n.setAttribute(k, String(v));
    });
  }
  if (text !== undefined && text !== null) n.textContent = String(text);
  return n;
}

function mountSvg(container, markup) {
  if (!container) return;
  const doc = new DOMParser().parseFromString(markup, "image/svg+xml");
  const svg = doc.documentElement;
  if (svg && svg.tagName.toLowerCase() === "svg") container.replaceChildren(document.importNode(svg, true));
}

function showToast(msg) {
  const stack = document.getElementById("toast-stack");
  const item = el("div", { class: "toast-item" }, msg);
  stack.appendChild(item);
  setTimeout(() => item.remove(), 3000);
}

function formatUSD(v) {
  const n = Number(v || 0);
  if (Math.abs(n) >= 1_000_000) return "US$ " + (n / 1_000_000).toFixed(2) + "M";
  if (Math.abs(n) >= 1_000) return "US$ " + (n / 1_000).toFixed(1) + "k";
  return "US$ " + n.toFixed(0);
}

function formatBRL(v) {
  const n = Number(v || 0);
  if (Math.abs(n) >= 1_000_000) return "R$ " + (n / 1_000_000).toFixed(2) + "M";
  if (Math.abs(n) >= 1_000) return "R$ " + (n / 1_000).toFixed(1) + "k";
  return "R$ " + n.toFixed(0);
}

function renderFormattedMarkdown(container, rawText) {
  container.replaceChildren();
  const lines = String(rawText || "").split(/\r?\n/);
  let list = null;
  function appendInline(parent, text) {
    const re = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g;
    let idx = 0;
    let m;
    while ((m = re.exec(text)) !== null) {
      if (m.index > idx) parent.appendChild(document.createTextNode(text.slice(idx, m.index)));
      const tok = m[0];
      if (tok.startsWith("**")) parent.appendChild(el("strong", null, tok.slice(2, -2)));
      else if (tok.startsWith("`")) parent.appendChild(el("code", { class: "mono" }, tok.slice(1, -1)));
      else parent.appendChild(el("em", null, tok.slice(1, -1)));
      idx = re.lastIndex;
    }
    if (idx < text.length) parent.appendChild(document.createTextNode(text.slice(idx)));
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
  const r = await fetch(withBase(url));
  const d = await r.json();
  if (!r.ok) throw new Error(d.error || "Request failed");
  return d;
}

async function apiPost(url, payload) {
  const r = await fetch(withBase(url), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload || {}) });
  const d = await r.json();
  if (!r.ok) throw new Error(d.error || "Request failed");
  return d;
}

function hydrateIcons() {
  mountSvg(document.getElementById("brand-icon"), ICONS.shield);
  mountSvg(document.getElementById("theme-icon"), ICONS.sun);
  mountSvg(document.getElementById("reset-icon"), ICONS.reset);
  document.querySelectorAll("[data-icon]").forEach((n) => {
    const k = n.getAttribute("data-icon");
    if (ICONS[k]) mountSvg(n, ICONS[k]);
  });
}

function closeDrawer() {
  document.getElementById("drawer-backdrop").classList.add("hidden");
  document.getElementById("advisor-drawer").classList.add("hidden");
}

function openDrawer() {
  document.getElementById("drawer-backdrop").classList.remove("hidden");
  document.getElementById("advisor-drawer").classList.remove("hidden");
}

function switchView(name) {
  closeDrawer();
  document.querySelectorAll(".mode-tab").forEach((b) => {
    const act = b.getAttribute("data-view") === name;
    b.classList.toggle("active", act);
    b.setAttribute("aria-selected", act ? "true" : "false");
  });
  document.querySelectorAll(".view-pane").forEach((p) => p.classList.toggle("active", p.id === `view-${name}`));
  if (name === "deploy" && state.deployFiles.length === 0) loadDeployPack();
}

function updateBudgetMeter(rem, max) {
  const ratio = Math.max(0, Math.min(1, Number(rem) / Math.max(Number(max), 1)));
  const arc = document.getElementById("budget-radial-arc");
  if (arc) {
    const circ = 2 * Math.PI * 9; // ~56.55
    arc.style.strokeDashoffset = (circ * (1 - ratio)).toFixed(2);
    arc.style.stroke = ratio < 0.25 ? "var(--alert)" : "var(--amber)";
  }
  document.getElementById("budget-readout").textContent = `${Number(rem).toFixed(1)} / ${Number(max).toFixed(0)} eps`;
}

/* Full-Bleed Palantir/Cloudflare 5-Node Interactive Bezier Topology Graph */
function renderTopologyCanvas() {
  const host = document.getElementById("topology-canvas");
  if (!state.overview) return;
  const a = state.overview.party_a;
  const b = state.overview.party_b;
  const e = state.overview.enclave;
  const res = state.lastTemplateResult || { k_threshold: 50, epsilon: 1.0, apply_dp: true, visible_cohorts: 4, suppressed_cohorts: 1, total_cohorts: 5, max_dp_noise_pct: 0.4 };

  const NS = "http://www.w3.org/2000/svg";
  const W = 1360;
  const H = 222;
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);

  function addBezier(d, stroke, animated) {
    const base = document.createElementNS(NS, "path");
    base.setAttribute("d", d);
    base.setAttribute("fill", "none");
    base.setAttribute("stroke", stroke);
    base.setAttribute("stroke-opacity", "0.28");
    base.setAttribute("stroke-width", "2");
    svg.appendChild(base);

    if (animated) {
      const pulse = document.createElementNS(NS, "path");
      pulse.setAttribute("d", d);
      pulse.setAttribute("fill", "none");
      pulse.setAttribute("stroke", stroke);
      pulse.setAttribute("stroke-width", "2.2");
      pulse.setAttribute("class", "bezier-pulse");
      svg.appendChild(pulse);
    }
  }

  // Smooth Bezier Edges connecting 5 live architectural nodes
  addBezier("M 268 54 C 338 54, 344 111, 412 111", "var(--party-a)", true);
  addBezier("M 268 168 C 338 168, 344 111, 412 111", "var(--party-b)", true);
  addBezier("M 664 111 C 708 111, 712 111, 756 111", "var(--amber)", true);
  addBezier("M 1012 111 C 1054 111, 1058 111, 1096 111", state.enclaveAlertFlash ? "var(--alert)" : "var(--party-b)", true);

  // Edge Badges
  function edgeTag(x, y, txt, color) {
    const t = document.createElementNS(NS, "text");
    t.setAttribute("x", String(x));
    t.setAttribute("y", String(y));
    t.setAttribute("text-anchor", "middle");
    t.setAttribute("fill", color);
    t.setAttribute("font-size", "9.5");
    t.setAttribute("font-family", "JetBrains Mono, monospace");
    t.textContent = txt;
    svg.appendChild(t);
  }
  edgeTag(336, 46, "SHA-256 Token", "var(--party-a)");
  edgeTag(336, 186, "Zero-Copy Mount", "var(--party-b)");
  edgeTag(710, 99, "Agg Policy", "var(--amber)");
  edgeTag(1054, 99, state.enclaveAlertFlash ? "BLOCKED" : "Safe Output", state.enclaveAlertFlash ? "var(--alert)" : "var(--party-b)");

  function drawNode(x, y, w, h, tag, title, line1, line2, accent, clickHandler) {
    const g = document.createElementNS(NS, "g");
    if (clickHandler) {
      g.style.cursor = "pointer";
      g.addEventListener("click", clickHandler);
    }

    const rect = document.createElementNS(NS, "rect");
    rect.setAttribute("x", String(x));
    rect.setAttribute("y", String(y));
    rect.setAttribute("width", String(w));
    rect.setAttribute("height", String(h));
    rect.setAttribute("rx", "8");
    rect.setAttribute("fill", "var(--bg-surface)");
    rect.setAttribute("stroke", accent);
    rect.setAttribute("stroke-opacity", "0.55");
    rect.setAttribute("stroke-width", "1.2");
    g.appendChild(rect);

    const dot = document.createElementNS(NS, "circle");
    dot.setAttribute("cx", String(x + 15));
    dot.setAttribute("cy", String(y + 19));
    dot.setAttribute("r", "3.5");
    dot.setAttribute("fill", accent);
    g.appendChild(dot);

    const tTag = document.createElementNS(NS, "text");
    tTag.setAttribute("x", String(x + 25));
    tTag.setAttribute("y", String(y + 22));
    tTag.setAttribute("fill", accent);
    tTag.setAttribute("font-size", "9.5");
    tTag.setAttribute("font-weight", "700");
    tTag.setAttribute("font-family", "JetBrains Mono, monospace");
    tTag.textContent = tag;
    g.appendChild(tTag);

    const tTitle = document.createElementNS(NS, "text");
    tTitle.setAttribute("x", String(x + 14));
    tTitle.setAttribute("y", String(y + 43));
    tTitle.setAttribute("fill", "var(--ink-primary)");
    tTitle.setAttribute("font-size", "13");
    tTitle.setAttribute("font-weight", "600");
    tTitle.textContent = title;
    g.appendChild(tTitle);

    const t1 = document.createElementNS(NS, "text");
    t1.setAttribute("x", String(x + 14));
    t1.setAttribute("y", String(y + 62));
    t1.setAttribute("fill", "var(--ink-secondary)");
    t1.setAttribute("font-size", "10.5");
    t1.setAttribute("font-family", "JetBrains Mono, monospace");
    t1.textContent = line1;
    g.appendChild(t1);

    const t2 = document.createElementNS(NS, "text");
    t2.setAttribute("x", String(x + 14));
    t2.setAttribute("y", String(y + 78));
    t2.setAttribute("fill", "var(--ink-muted)");
    t2.setAttribute("font-size", "10");
    t2.setAttribute("font-family", "JetBrains Mono, monospace");
    t2.textContent = line2;
    g.appendChild(t2);

    // Connector port dots
    const portR = document.createElementNS(NS, "circle");
    portR.setAttribute("cx", String(x + w));
    portR.setAttribute("cy", String(y + h / 2));
    portR.setAttribute("r", "3");
    portR.setAttribute("fill", accent);
    if (x < 1000) g.appendChild(portR);

    const portL = document.createElementNS(NS, "circle");
    portL.setAttribute("cx", String(x));
    portL.setAttribute("cy", String(y + h / 2));
    portL.setAttribute("r", "3");
    portL.setAttribute("fill", accent);
    if (x > 300) g.appendChild(portL);

    svg.appendChild(g);
  }

  // Node 1: Party A (AWS)
  drawNode(12, 10, 256, 88, "PARTY A · AWS SA-EAST-1", a.name, `${a.cardholders.toLocaleString("pt-BR")} cards · ${a.transactions.toLocaleString("pt-BR")} tx`, "Raw PII Exported: 0", "var(--party-a)");
  // Node 2: Party B (GCP)
  drawNode(12, 124, 256, 88, "PARTY B · GCP SA-EAST1", b.name, `${b.ad_impressions.toLocaleString("pt-BR")} ads · ${b.checkout_events.toLocaleString("pt-BR")} orders`, "Raw PII Exported: 0", "var(--party-b)");
  // Node 3: Zero-Copy Clean Room Enclave
  drawNode(412, 65, 252, 92, "SNOWFLAKE CLEAN ROOM", `${e.overlap_tokens.toLocaleString("pt-BR")} Token Overlap`, `Overlap Rate: ${e.overlap_rate_pct}%`, "Cross-Cloud Egress: 0.0 GB", "var(--party-a)");
  // Node 4: Privacy Gate (k-anon + Laplace DP)
  drawNode(756, 65, 256, 92, "LGPD PRIVACY GATE", `k >= ${res.k_threshold} · DP ${res.apply_dp ? "eps=" + res.epsilon : "OFF"}`, `Max Noise Shift: ${res.apply_dp ? res.max_dp_noise_pct + "%" : "0.0%"}`, "Click -> Inspect Firewall Lab", "var(--amber)", () => switchView("firewall"));
  // Node 5: Protected Aggregate Output
  drawNode(1096, 65, 252, 92, state.enclaveAlertFlash ? "POLICY VIOLATION BLOCKED" : "PROTECTED OUTPUT", `${res.visible_cohorts}/${res.total_cohorts} Cohorts Visible`, `Auto-Redacted (<k): ${res.suppressed_cohorts}`, "Click -> Ask Cortex Advisor", state.enclaveAlertFlash ? "var(--alert)" : "var(--party-b)", () => openDrawer());

  host.replaceChildren(svg);

  // Inline metrics strip above topology
  const metrics = document.getElementById("graph-metrics-inline");
  metrics.replaceChildren(
    ...[
      ["Visible", `${res.visible_cohorts}/${res.total_cohorts}`],
      ["Suppressed", String(res.suppressed_cohorts)],
      ["DP Shift", res.apply_dp ? `${res.max_dp_noise_pct}%` : "0%"],
      ["Raw PII", "0 rows"],
      ["Egress", "0.0 GB"],
    ].map(([k, v]) => {
      const s = el("span", { class: "gm-item" }, k + ":");
      s.appendChild(el("strong", null, v));
      return s;
    })
  );
}

function renderAuditAndHeader(data) {
  const e = data.enclave;
  updateBudgetMeter(e.privacy_budget_remaining, e.privacy_budget_max);
  document.getElementById("verdict-counters").textContent = `OK ${e.queries_allowed} · BLK ${e.queries_blocked}`;

  const feed = document.getElementById("audit-feed");
  const logs = data.audit_log || [];
  document.getElementById("audit-count-label").textContent = `${logs.length} ${logs.length === 1 ? "event" : "events"}`;
  feed.replaceChildren(
    ...logs.map((row) => {
      const item = el("div", { class: "audit-row" });
      const head = el("div", { class: "audit-head" });
      head.appendChild(el("span", { class: "mono-muted" }, `${row.audit_id} · ${row.operation} · ${row.timestamp_utc.slice(11)}`));
      head.appendChild(el("span", { class: `status-pill ${row.verdict === "BLOCKED" ? "pill-blocked" : "pill-allowed"}` }, row.verdict));
      item.appendChild(head);
      item.appendChild(el("div", { class: "mono-muted" }, `${row.policy_rule} · eps=${row.epsilon_spent}`));
      item.appendChild(el("div", { class: "audit-detail" }, row.detail));
      return item;
    })
  );
  renderTopologyCanvas();
}

function renderTemplateResult(res) {
  state.lastTemplateResult = res;
  document.getElementById("tpl-title").textContent = res.title;
  document.getElementById("tpl-status-badge").textContent = res.apply_dp ? `Laplace DP eps=${res.epsilon}` : `k-Anon >= ${res.k_threshold}`;
  document.getElementById("tpl-exec-meta").textContent = `${res.execution_ms}ms · ${res.visible_cohorts}/${res.total_cohorts} visible · ${res.suppressed_cohorts} redacted`;
  document.getElementById("native-call-code").textContent = res.native_snowflake_sql;
  updateBudgetMeter(res.privacy_budget_remaining, res.privacy_budget_max);

  const maxMatched = Math.max(...res.rows.filter((r) => !r.suppressed).map((r) => Number(r.matched_users || 0)), 1);

  const wrap = document.getElementById("enclave-table-wrap");
  const tbl = el("table", { class: "data-table" });
  const thead = el("thead");
  const hr = el("tr");
  res.columns.forEach((c, idx) => hr.appendChild(el("th", { class: idx > 0 ? "num" : "" }, COL_LABELS[c] || c)));
  hr.appendChild(el("th", null, "Privacy Gate"));
  thead.appendChild(hr);
  tbl.appendChild(thead);

  const tbody = el("tbody");
  res.rows.forEach((row) => {
    const tr = el("tr", { class: row.suppressed ? "row-suppressed" : "" });
    if (row.suppressed) {
      tr.appendChild(el("td", { class: "cohort-cell" }, String(row.cohort)));
      tr.appendChild(el("td", { colspan: String(res.columns.length - 1), class: "redacted-span" }, `REDACTED - Below k-anonymity floor (k >= ${res.k_threshold})`));
      const tdGate = el("td");
      tdGate.appendChild(el("span", { class: "status-pill pill-blocked" }, `SUPPRESSED < ${res.k_threshold}`));
      tr.appendChild(tdGate);
    } else {
      res.columns.forEach((c, idx) => {
        const val = row[c];
        if (c === "matched_users" && typeof val === "number") {
          const td = el("td", { class: "num mono" });
          const box = el("div", { class: "matched-bar-cell" });
          const trk = el("div", { class: "inline-bar-track" });
          const fill = el("div", { class: "inline-bar-fill" });
          fill.style.width = `${Math.round((val / maxMatched) * 100)}%`;
          trk.appendChild(fill);
          box.appendChild(trk);
          box.appendChild(el("span", null, val.toLocaleString("pt-BR")));
          td.appendChild(box);
          tr.appendChild(td);
          return;
        }
        let text = String(val);
        if (typeof val === "number") {
          if (c.endsWith("_brl")) text = formatBRL(val);
          else if (c === "roas_x") text = `${val.toFixed(2)}x`;
          else if (c.endsWith("_pct")) text = `${val.toFixed(1)}%`;
          else text = val.toLocaleString("pt-BR");
        }
        tr.appendChild(el("td", { class: idx === 0 ? "cohort-cell" : "num mono" }, text));
      });
      const tdGate = el("td");
      if (row.dp_noise_applied) {
        const d = row.dp_count_delta || 0;
        tdGate.appendChild(el("span", { class: "status-pill pill-dp" }, `DP (${d >= 0 ? "+" : ""}${d})`));
      } else {
        tdGate.appendChild(el("span", { class: "status-pill pill-allowed" }, `PASS k>=${res.k_threshold}`));
      }
      tr.appendChild(tdGate);
    }
    tbody.appendChild(tr);
  });
  tbl.appendChild(tbody);
  wrap.replaceChildren(tbl);

  renderTopologyCanvas();
}

function renderRoi(data) {
  const imp = data.impact;
  const leg = data.legacy_annual;
  const snw = data.snowflake_annual;
  document.getElementById("roi-kpis").replaceChildren(
    ...[
      ["Annual TCO Savings", formatUSD(imp.annual_tco_savings_usd), `${imp.tco_reduction_pct}% vs Legacy`],
      ["Marketplace ARR", formatUSD(imp.marketplace_arr_usd), `${formatBRL(imp.marketplace_arr_brl)}/yr`],
      ["Total Value", formatUSD(imp.total_economic_impact_usd), `${formatBRL(imp.total_economic_impact_brl)}`],
      ["Onboarding", `${snw.onboarding_days} days`, `vs ${leg.onboarding_weeks} wks`],
    ].map(([l, v, s]) => {
      const c = el("div", { class: "roi-cell" });
      c.appendChild(el("div", { class: "f-label" }, l));
      c.appendChild(el("div", { class: "roi-val" }, v));
      c.appendChild(el("div", { class: "mono-muted" }, s));
      return c;
    })
  );

  const chart = document.getElementById("roi-chart");
  const W = 740;
  const H = 144;
  const pad = { top: 16, right: 112, bottom: 14, left: 205 };
  const plotW = W - pad.left - pad.right;
  const maxVal = Math.max(leg.total_usd, imp.marketplace_arr_usd, snw.total_usd, 10000);
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);

  [
    ["Legacy Multi-Cloud ETL", leg.total_usd, "var(--alert)"],
    ["Snowflake Zero-Copy Enclave", snw.total_usd, "var(--party-a)"],
    ["Marketplace Native App ARR", imp.marketplace_arr_usd, "var(--party-b)"],
  ].forEach(([lbl, val, col], idx) => {
    const y = pad.top + idx * 38;
    const t = document.createElementNS(NS, "text");
    t.setAttribute("x", String(pad.left - 12));
    t.setAttribute("y", String(y + 15));
    t.setAttribute("text-anchor", "end");
    t.setAttribute("fill", "var(--ink-primary)");
    t.setAttribute("font-size", "11.5");
    t.textContent = lbl;
    svg.appendChild(t);

    const bw = Math.max(12, (val / maxVal) * plotW);
    const rect = document.createElementNS(NS, "rect");
    rect.setAttribute("x", String(pad.left));
    rect.setAttribute("y", String(y));
    rect.setAttribute("width", bw.toFixed(1));
    rect.setAttribute("height", "22");
    rect.setAttribute("rx", "4");
    rect.setAttribute("fill", col);
    svg.appendChild(rect);

    const vt = document.createElementNS(NS, "text");
    vt.setAttribute("x", String(pad.left + bw + 8));
    vt.setAttribute("y", String(y + 15));
    vt.setAttribute("fill", "var(--ink-secondary)");
    vt.setAttribute("font-size", "11");
    vt.setAttribute("font-family", "JetBrains Mono, monospace");
    vt.textContent = `${formatUSD(val)} / yr`;
    svg.appendChild(vt);
  });
  chart.replaceChildren(svg);

  const tblWrap = document.getElementById("roi-comparison-table");
  const tbl = el("table", { class: "data-table" });
  const thead = el("thead");
  const hr = el("tr");
  ["Dimension", "Legacy Cross-Cloud ETL", "Snowflake Zero-Copy"].forEach((h, i) => hr.appendChild(el("th", { class: i > 0 ? "num" : "" }, h)));
  thead.appendChild(hr);
  tbl.appendChild(thead);
  const tbody = el("tbody");
  [
    ["Egress / Auto-Fulfillment", formatUSD(leg.egress_usd), formatUSD(snw.auto_fulfillment_usd)],
    ["Duplicate Storage / Compute", formatUSD(leg.duplicate_storage_usd), formatUSD(snw.enclave_compute_usd)],
    ["ETL & LGPD Compliance Ops", formatUSD(leg.etl_and_lgpd_ops_usd), "Included (Horizon)"],
    ["Raw PII Copies Created", `${leg.copies_created} copies`, "0 raw copies"],
    ["Total Annual Cost", formatUSD(leg.total_usd), formatUSD(snw.total_usd)],
  ].forEach(([d, a, b]) => {
    const tr = el("tr");
    tr.appendChild(el("td", null, d));
    tr.appendChild(el("td", { class: "num mono" }, a));
    tr.appendChild(el("td", { class: "num mono" }, b));
    tbody.appendChild(tr);
  });
  tbl.appendChild(tbody);
  tblWrap.replaceChildren(tbl);
}

async function refreshOverview() {
  const data = await apiGet("/api/overview");
  state.overview = data;
  renderAuditAndHeader(data);

  const tplSel = document.getElementById("template-select");
  if (tplSel.options.length === 0) {
    const shortTitles = {
      attribution_roas: "Retail Media Attribution & ROAS",
      fraud_ring_overlap: "Fraud Ring & Device Overlap",
      cobrand_audience_sizing: "Co-Brand Lookalike Sizing",
    };
    tplSel.replaceChildren(...data.templates.map((t) => el("option", { value: t.id }, shortTitles[t.id] || t.title)));
  }

  const modSel = document.getElementById("model-select");
  if (modSel.options.length <= 1) {
    modSel.replaceChildren(...Object.entries(data.allowed_models).map(([id, lbl]) => el("option", { value: id }, lbl.replace(/\s*\([^)]*\)/, ""))));
    modSel.value = state.model;
  }

  const fwChips = document.getElementById("firewall-presets");
  if (fwChips.childElementCount === 0) {
    fwChips.replaceChildren(
      ...data.firewall_presets.map((p) => {
        const b = el("button", { class: `chip-btn ${p.expected === "BLOCKED" ? "chip-attack" : ""}`, type: "button" }, p.label);
        b.addEventListener("click", () => { document.getElementById("firewall-sql").value = p.sql; runFirewallTest(); });
        return b;
      })
    );
    document.getElementById("firewall-sql").value = data.firewall_presets[0].sql;
  }

  if (data.default_roi) renderRoi(data.default_roi);
}

async function runTemplate(ev) {
  if (ev) ev.preventDefault();
  const btn = document.getElementById("run-template-btn");
  btn.disabled = true;
  state.enclaveAlertFlash = false;
  try {
    const res = await apiPost("/api/cleanroom/run-template", {
      template_id: document.getElementById("template-select").value || "attribution_roas",
      k_threshold: Number(document.getElementById("k-slider").value || 50),
      epsilon: Number(document.getElementById("eps-slider").value || 1.0),
      apply_dp: document.getElementById("dp-toggle").checked,
    });
    renderTemplateResult(res);
    await refreshOverview();
  } catch (err) {
    state.enclaveAlertFlash = true;
    showToast(err.message);
    await refreshOverview();
  } finally {
    btn.disabled = false;
  }
}

async function runFirewallTest(ev) {
  if (ev) ev.preventDefault();
  const res = await apiPost("/api/firewall/test", {
    sql: document.getElementById("firewall-sql").value.trim(),
    k_threshold: Number(document.getElementById("k-slider").value || 50),
  });
  state.enclaveAlertFlash = res.verdict === "BLOCKED";
  const box = document.getElementById("firewall-verdict-box");
  box.classList.remove("hidden", "verdict-blocked", "verdict-allowed");
  box.classList.add(res.verdict === "BLOCKED" ? "verdict-blocked" : "verdict-allowed");
  box.replaceChildren(
    el("strong", null, `${res.verdict} · ${res.policy_rule}`),
    el("div", null, res.reason),
    el("div", { class: "mono-muted" }, res.lgpd_reference)
  );
  const tblWrap = document.getElementById("firewall-result-table");
  if (res.verdict === "ALLOWED" && res.rows && res.rows.length > 0) {
    const tbl = el("table", { class: "data-table" });
    const thead = el("thead");
    const hr = el("tr");
    res.columns.forEach((c) => hr.appendChild(el("th", null, COL_LABELS[c] || c)));
    thead.appendChild(hr);
    tbl.appendChild(thead);
    const tbody = el("tbody");
    res.rows.forEach((r) => {
      const tr = el("tr");
      res.columns.forEach((c) => tr.appendChild(el("td", { class: typeof r[c] === "number" ? "num mono" : "" }, String(r[c]))));
      tbody.appendChild(tr);
    });
    tbl.appendChild(tbody);
    tblWrap.replaceChildren(tbl);
  } else tblWrap.replaceChildren();
  await refreshOverview();
}

async function runFirewallSuite() {
  const res = await apiPost("/api/firewall/run-suite", { k_threshold: Number(document.getElementById("k-slider").value || 50) });
  state.enclaveAlertFlash = false;
  const card = document.getElementById("suite-scorecard");
  card.classList.remove("hidden");
  card.replaceChildren(
    el("strong", null, `LGPD Penetration Scorecard: ${res.passed_vectors}/${res.total_vectors} Enforced`),
    ...res.results.map((r) => {
      const row = el("div", { class: "suite-row" });
      row.appendChild(el("span", null, `${r.label} (${r.policy_rule})`));
      row.appendChild(el("span", { class: `status-pill ${r.actual === "BLOCKED" ? "pill-blocked" : "pill-allowed"}` }, `${r.actual}`));
      return row;
    })
  );
  showToast(`5-Vector LGPD Suite: ${res.passed_vectors}/${res.total_vectors} PASS`);
  await refreshOverview();
}

async function handleAdvisorAsk(ev) {
  ev.preventDefault();
  const q = document.getElementById("advisor-input").value.trim();
  if (!q) return;
  const btn = document.getElementById("advisor-submit");
  btn.disabled = true;
  try {
    const res = await apiPost("/api/advisor/ask", {
      question: q,
      k_threshold: Number(document.getElementById("k-slider").value || 50),
      epsilon: Number(document.getElementById("eps-slider").value || 1.0),
      model: state.model,
      lang: window.__APP_LANG || "en",
    });
    state.enclaveAlertFlash = res.verdict === "BLOCKED";
    const box = document.getElementById("advisor-output");
    box.classList.remove("hidden");
    const prose = el("div", { class: "advisor-prose" });
    renderFormattedMarkdown(prose, res.answer);
    box.replaceChildren(
      el("span", { class: `status-pill ${res.verdict === "BLOCKED" ? "pill-blocked" : "pill-allowed"}` }, `${res.verdict} · ${res.execution_mode}`),
      prose
    );
    if (res.template_result) renderTemplateResult(res.template_result);
    await refreshOverview();
  } finally {
    btn.disabled = false;
  }
}

async function loadDeployPack() {
  const data = await apiGet("/api/deploy-pack");
  state.deployFiles = data.files || [];
  renderDeployPack();
}

function renderDeployPack() {
  document.getElementById("deploy-tabs").replaceChildren(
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
  document.getElementById("advisor-presets").replaceChildren(
    ...ADVISOR_PRESETS.map((p) => {
      const b = el("button", { class: `chip-btn ${p.attack ? "chip-attack" : ""}`, type: "button" }, p.label);
      b.addEventListener("click", () => { document.getElementById("advisor-input").value = p.q; document.getElementById("advisor-form").requestSubmit(); });
      return b;
    })
  );

  document.querySelectorAll(".mode-tab").forEach((b) => b.addEventListener("click", () => switchView(b.getAttribute("data-view"))));
  document.getElementById("open-advisor-drawer").addEventListener("click", openDrawer);
  document.getElementById("close-advisor-drawer").addEventListener("click", closeDrawer);
  document.getElementById("drawer-backdrop").addEventListener("click", closeDrawer);

  document.getElementById("model-select").addEventListener("change", (e) => { state.model = e.target.value; });
  document.getElementById("theme-toggle").addEventListener("click", () => {
    const html = document.documentElement;
    const isLight = html.getAttribute("data-theme") === "light";
    html.setAttribute("data-theme", isLight ? "dark" : "light");
    mountSvg(document.getElementById("theme-icon"), isLight ? ICONS.sun : ICONS.moon);
  });

  document.getElementById("reset-btn").addEventListener("click", async () => {
    await apiPost("/api/session/reset", {});
    state.enclaveAlertFlash = false;
    closeDrawer();
    document.getElementById("advisor-output").classList.add("hidden");
    document.getElementById("firewall-verdict-box").classList.add("hidden");
    document.getElementById("suite-scorecard").classList.add("hidden");
    showToast("Enclave budget restored to 10.0 eps");
    await refreshOverview();
    await runTemplate();
  });

  document.getElementById("k-slider").addEventListener("input", (e) => { document.getElementById("k-val-label").textContent = `k = ${e.target.value}`; });
  document.getElementById("eps-slider").addEventListener("input", (e) => { document.getElementById("eps-val-label").textContent = `eps = ${Number(e.target.value).toFixed(2)}`; });
  document.getElementById("template-form").addEventListener("submit", runTemplate);
  document.getElementById("firewall-form").addEventListener("submit", runFirewallTest);
  document.getElementById("run-suite-btn").addEventListener("click", runFirewallSuite);
  document.getElementById("advisor-form").addEventListener("submit", handleAdvisorAsk);

  ["roi-tb", "roi-partners", "roi-syncs", "roi-price"].forEach((id) => {
    document.getElementById(id).addEventListener("input", async () => {
      document.getElementById("roi-tb-val").textContent = `${document.getElementById("roi-tb").value} TB`;
      document.getElementById("roi-partners-val").textContent = `${document.getElementById("roi-partners").value} partners`;
      document.getElementById("roi-syncs-val").textContent = `${document.getElementById("roi-syncs").value}x / day`;
      document.getElementById("roi-price-val").textContent = `US$ ${Number(document.getElementById("roi-price").value).toLocaleString("en-US")}/mo`;
      const res = await apiPost("/api/roi/calculate", {
        dataset_tb: Number(document.getElementById("roi-tb").value),
        partner_count: Number(document.getElementById("roi-partners").value),
        daily_syncs: Number(document.getElementById("roi-syncs").value),
        price_per_partner_monthly_usd: Number(document.getElementById("roi-price").value),
      });
      renderRoi(res);
    });
  });

  document.getElementById("copy-deploy-btn").addEventListener("click", async () => {
    const active = state.deployFiles[state.activeDeployIdx];
    if (active) { try { await navigator.clipboard.writeText(active.code); showToast(`Copied ${active.filename}`); } catch {} }
  });
}

window.addEventListener("DOMContentLoaded", async () => {
  hydrateIcons();
  initListeners();
  await refreshOverview();
  await runTemplate();
});
