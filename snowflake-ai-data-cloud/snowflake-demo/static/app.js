/* SnowPulse Intelligence v2 - Safe Vanilla ES2022 Client
 * Strictly uses createElement, createElementNS, textContent, replaceChildren, and DOMParser.
 */

(() => {
  "use strict";

  const SVG_NS = "http://www.w3.org/2000/svg";

  const ICONS = {
    snowflake:
      '<svg xmlns="http://www.w3.org/2000/svg" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><line x1="2" y1="12" x2="22" y2="12"/><line x1="12" y1="2" x2="12" y2="22"/><path d="m20 16-4-4 4-4"/><path d="m4 8 4 4-4 4"/><path d="m16 4-4 4-4-4"/><path d="m8 20 4-4 4 4"/></svg>',
    sun:
      '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>',
    moon:
      '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>',
    reset:
      '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>',
  };

  const CURATED_PROMPTS = {
    fsi: [
      {
        text: "Qual foi nossa taxa de inadimplencia corporativa no Nordeste no Q3/2026 e nossa politica BACEN 4.966 exige provisionamento adicional?",
        liveSql: false,
      },
      {
        text: "Cruze a exposicao de alto risco com o Apache Iceberg zero-copy bureau e mostre como o Snowflake Horizon protege PII/LGPD.",
        liveSql: false,
      },
      {
        text: "Liste os 5 maiores clientes de Logistics & Ports com score de bureau abaixo de 720, mostrando exposicao e gerente responsavel.",
        liveSql: true,
      },
    ],
    snow_on_snow: [
      {
        text: "Compare a velocidade do funil de contratacao de Solution Engineers vs Account Executives (Snow on Snow) e aponte o maior gargalo tecnico.",
        liveSql: false,
      },
      {
        text: "Quais niveis de senioridade em Brazil - SP tiveram maior media de AI Fluency e maior taxa de contratacao no Q4?",
        liveSql: true,
      },
    ],
  };

  const SAMPLE_POLICY_TEXT =
    "BACEN Circular Draft 2027 - Corporate PIX & High-Risk Credit Limits (Section 7.1):\n" +
    "Effective Q1 2027, Brazilian regulated financial institutions must cap automated Corporate PIX credit disbursements at R$ 5.0M per transaction for borrowers whose Apache Iceberg external bureau score falls below 650.\n\n" +
    "Any Logistics & Ports exposure in the Nordeste region exceeding R$ 50M in aggregate requires real-time Snowpipe Streaming FX hedging verification and mandatory dual-approval by the Regional CRO within 24 hours.";

  const state = {
    view: "cowork",
    pack: "fsi",
    role: "ACCOUNTADMIN_CRO",
    warehouse: "XS",
    audience: "cfo",
    modelChoice: "gemini-3.5-flash-lite",
    theme: "dark",
    lastAgentSql: "",
    deployFiles: [],
    activeDeployIdx: 0,
    presets: [],
    overview: null,
  };

  const $ = (id) => document.getElementById(id);

  function setSvgIcon(targetEl, svgMarkup) {
    if (!targetEl) return;
    const doc = new DOMParser().parseFromString(svgMarkup, "image/svg+xml");
    targetEl.replaceChildren(doc.documentElement);
  }

  function showToast(message, variant = "ok") {
    const region = $("toast-region");
    if (!region) return;
    const item = document.createElement("div");
    item.className = `toast-item ${variant}`;
    item.textContent = message;
    region.appendChild(item);
    window.setTimeout(() => item.remove(), 3800);
  }

  function showTooltip(evt, text) {
    const tip = $("chart-tooltip");
    if (!tip) return;
    tip.textContent = text;
    tip.hidden = false;
    tip.style.left = `${Math.min(window.innerWidth - 260, evt.clientX + 14)}px`;
    tip.style.top = `${Math.max(12, evt.clientY - 12)}px`;
  }

  function hideTooltip() {
    const tip = $("chart-tooltip");
    if (tip) tip.hidden = true;
  }

  const API_BASE = window.location.pathname.replace(/\/index\.html$/, "").replace(/\/+$/, "");
  function withBase(u) { return (typeof u === "string" && u.startsWith("/")) ? API_BASE + u : u; }

  async function apiGet(url) {
    const resp = await fetch(withBase(url), { method: "GET", headers: { Accept: "application/json" } });
    const data = await resp.json();
    if (!resp.ok) throw new Error(data.error || "Request failed");
    return data;
  }

  async function apiPost(url, payload) {
    const resp = await fetch(withBase(url), {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await resp.json();
    if (!resp.ok) throw new Error(data.error || "Request failed");
    return data;
  }

  function renderFormattedMarkdown(container, rawText) {
    container.replaceChildren();
    const lines = String(rawText || "").split("\n");
    lines.forEach((rawLine, lineIdx) => {
      const line = rawLine.replace(/^\s*\*\s+/, "- ");
      const tokens = line.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g);
      for (const tok of tokens) {
        if (!tok) continue;
        if (tok.startsWith("**") && tok.endsWith("**")) {
          const strong = document.createElement("strong");
          strong.textContent = tok.slice(2, -2);
          container.appendChild(strong);
        } else if (tok.startsWith("`") && tok.endsWith("`")) {
          const code = document.createElement("code");
          code.className = "inline-code";
          code.textContent = tok.slice(1, -1);
          container.appendChild(code);
        } else if (tok.startsWith("*") && tok.endsWith("*") && tok.length > 2) {
          const em = document.createElement("em");
          em.textContent = tok.slice(1, -1);
          container.appendChild(em);
        } else {
          container.appendChild(document.createTextNode(tok));
        }
      }
      if (lineIdx < lines.length - 1) {
        container.appendChild(document.createElement("br"));
      }
    });
  }

  function renderDataTable(container, columns, rows, compact = false) {
    container.replaceChildren();
    if (!rows || rows.length === 0) {
      const empty = document.createElement("p");
      empty.className = "section-desc";
      empty.style.padding = "12px";
      empty.textContent = "Zero rows returned under the active Snowflake Horizon policy.";
      container.appendChild(empty);
      return;
    }

    const table = document.createElement("table");
    table.className = compact ? "data-table compact" : "data-table";
    const thead = document.createElement("thead");
    const trHead = document.createElement("tr");
    for (const col of columns) {
      const th = document.createElement("th");
      th.textContent = col === "external_bureau_score" ? "bureau" : col;
      trHead.appendChild(th);
    }
    thead.appendChild(trHead);
    table.appendChild(thead);

    const tbody = document.createElement("tbody");
    for (const row of rows) {
      const tr = document.createElement("tr");
      for (const col of columns) {
        const td = document.createElement("td");
        const val = row[col];
        const text = val === null || val === undefined ? "-" : String(val);
        td.textContent = text;
        if (
          text.includes("REDACTED_") ||
          text.includes("***") ||
          text === "MASKED_RM" ||
          text.includes("BLOCKED BY") ||
          text === "DENIED"
        ) {
          td.className = "cell-masked";
        } else if (compact && col === "legal_name") {
          td.className = "cell-wrap";
        }
        tr.appendChild(td);
      }
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    container.appendChild(table);
  }

  function animateThreeLayerPath(profile, modeLabel) {
    const isHit = profile && String(profile.cache_status || "").startsWith("HIT");
    const wh = (profile && profile.warehouse) || state.warehouse;
    const pruning = profile ? `${profile.pruning_efficiency_pct}% pruned` : "128 Micro-Parts";

    // Mini bar on CoWork Agent
    const ml3 = $("mini-l3");
    const ml2 = $("mini-l2");
    const ml1 = $("mini-l1");
    [ml3, ml2, ml1].forEach((el) => el && el.classList.remove("pulse-compute", "pulse-cache", "bypassed"));

    if (isHit) {
      ml3.classList.add("pulse-cache");
      ml2.classList.add("bypassed");
      ml1.classList.add("bypassed");
      $("mini-l3-state").textContent = "24h Cache HIT (0 cr)";
      $("mini-l2-state").textContent = `Bypassed (${wh} Suspended)`;
      $("mini-l1-state").textContent = "Not Scanned";
      $("hero-live-path").textContent = `3-Layer Path: Cloud Services Result Cache HIT (0.0000 Credits - WH ${wh} Bypassed)`;
    } else {
      ml3.classList.add("pulse-compute");
      ml2.classList.add("pulse-compute");
      ml1.classList.add("pulse-compute");
      $("mini-l3-state").textContent = modeLabel || "Horizon + Analyst";
      $("mini-l2-state").textContent = `WH ${wh} (${profile ? profile.credits_consumed : 0} cr)`;
      $("mini-l1-state").textContent = pruning;
      $("hero-live-path").textContent = `3-Layer Path: Horizon Auth -> WH ${wh} Compute -> ${pruning}`;
    }

    // Full Architecture Diagram tab
    const l3 = $("arch-node-l3");
    const l2 = $("arch-node-l2");
    const l1 = $("arch-node-l1");
    const c32 = $("arch-conn-32");
    const c21 = $("arch-conn-21");
    if (!l3) return;

    [l3, l2, l1].forEach((el) => el.classList.remove("active-compute", "active-cache", "suspended"));
    [c32, c21].forEach((el) => el.classList.remove("lit"));
    document.querySelectorAll(".arch-chip").forEach((c) => c.classList.remove("lit-cyan", "lit-ok"));
    $("arch-wh-size-lbl").textContent = wh;

    if (isHit) {
      l3.classList.add("active-cache");
      l2.classList.add("suspended");
      l1.classList.add("suspended");
      $("chip-cache").classList.add("lit-ok");
      $("chip-horizon").classList.add("lit-ok");
      $("arch-l3-stat").textContent = `HIT (${profile.execution_ms} ms | 0.0000 cr)`;
      $("arch-l2-stat").textContent = "AUTO-SUSPENDED (Bypassed)";
      $("arch-l1-stat").textContent = "Zero Partition Scans";
    } else {
      l3.classList.add("active-compute");
      l2.classList.add("active-compute");
      l1.classList.add("active-compute");
      c32.classList.add("lit");
      c21.classList.add("lit");
      ["chip-horizon", "chip-optimizer", "chip-cortex", "chip-wh-bi", "chip-mp", "chip-iceberg"].forEach((id) => {
        const el = $(id);
        if (el) el.classList.add("lit-cyan");
      });
      $("arch-l3-stat").textContent = `Horizon + Plan (${profile ? profile.execution_ms : 0} ms)`;
      $("arch-l2-stat").textContent = `WH ${wh} Active (${profile ? profile.credits_consumed : 0} cr)`;
      $("arch-l1-stat").textContent = `${pruning} (${profile ? profile.partitions_scanned : 14}/128)`;
    }
  }

  function renderRegionalChart(overview) {
    const stage = $("regional-chart");
    stage.replaceChildren();

    if (state.pack === "snow_on_snow") {
      $("chart-title").textContent = "Solution Engineer Funnel Bottleneck by Stage";
      $("chart-desc").textContent = "Snow on Snow recruiting telemetry: candidate volume & dwell days per stage.";
      const rows = overview.se_stage_bottlenecks || [];
      const maxVol = Math.max(1, ...rows.map((r) => Number(r.volume || 0)));
      for (const r of rows) {
        const rowEl = document.createElement("div");
        rowEl.className = "bar-row";
        const lbl = document.createElement("span");
        lbl.className = "bar-label";
        lbl.textContent = String(r.stage_reached);

        const track = document.createElement("div");
        track.className = "bar-track";
        const fill = document.createElement("div");
        const isHot = String(r.stage_reached).includes("HackerRank");
        fill.className = isHot ? "bar-fill breach" : "bar-fill";
        fill.style.width = `${Math.max(8, Math.round((Number(r.volume) / maxVol) * 100))}%`;
        track.appendChild(fill);

        const val = document.createElement("span");
        val.className = isHot ? "bar-val breach" : "bar-val";
        val.textContent = `${r.volume} (${r.avg_days}d)`;

        rowEl.addEventListener("mousemove", (e) =>
          showTooltip(e, `${r.stage_reached}\nCandidates: ${r.volume}\nAvg Dwell: ${r.avg_days} days`)
        );
        rowEl.addEventListener("mouseleave", hideTooltip);
        rowEl.append(lbl, track, val);
        stage.appendChild(rowEl);
      }
      return;
    }

    $("chart-title").textContent = "Q3/2026 Default Rate by Region";
    $("chart-desc").textContent = "Hover bars for exposure & ECL. BACEN Res. 4.966 Stage 2 threshold at 4.00%.";
    const rows = overview.regional_risk_q3 || [];
    const maxScale = 7.0;
    const thresholdPct = (4.0 / maxScale) * 100;

    for (const r of rows) {
      const rate = Number(r.default_rate_pct || 0);
      const breach = rate > 4.0;
      const rowEl = document.createElement("div");
      rowEl.className = "bar-row";

      const lbl = document.createElement("span");
      lbl.className = "bar-label";
      lbl.textContent = String(r.region);

      const track = document.createElement("div");
      track.className = "bar-track";
      const fill = document.createElement("div");
      fill.className = breach ? "bar-fill breach" : "bar-fill";
      fill.style.width = `${Math.min(100, Math.max(4, (rate / maxScale) * 100))}%`;
      const marker = document.createElement("div");
      marker.className = "bar-threshold";
      marker.style.left = `${thresholdPct}%`;
      track.append(fill, marker);

      const val = document.createElement("span");
      val.className = breach ? "bar-val breach" : "bar-val";
      val.textContent = `${rate.toFixed(2)}%`;

      const statusTxt = breach ? "STAGE 2 BREACH (>4.00%)" : "COMPLIANT (<=4.00%)";
      rowEl.addEventListener("mousemove", (e) =>
        showTooltip(
          e,
          `${r.region} - Q3/2026\nDefault Rate: ${rate.toFixed(2)}% (${statusTxt})\nExposure: R$ ${r.exposure_m_brl}M (${r.loans_count} loans)\nProvisioned ECL: R$ ${r.provisioned_m_brl}M`
        )
      );
      rowEl.addEventListener("mouseleave", hideTooltip);

      rowEl.append(lbl, track, val);
      stage.appendChild(rowEl);
    }
  }

  function renderQuarterlyTrendSvg(overview) {
    const host = $("quarterly-trend-chart");
    host.replaceChildren();
    const rows = overview.quarterly_trend || [];
    if (rows.length === 0) return;

    const W = 500;
    const H = 152;
    const padL = 42;
    const padR = 30;
    const padT = 18;
    const padB = 28;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const maxY = 5.0;

    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    svg.setAttribute("class", "trend-svg");

    const insetX = 14;
    const xAt = (i) => padL + insetX + (rows.length === 1 ? (plotW - insetX * 2) / 2 : (i / (rows.length - 1)) * (plotW - insetX * 2));
    const yAt = (v) => padT + plotH - (Math.min(maxY, Math.max(0, v)) / maxY) * plotH;

    // Horizontal grid lines + 4.0% BACEN line
    [0, 2.0, 4.0].forEach((val) => {
      const y = yAt(val);
      const line = document.createElementNS(SVG_NS, "line");
      line.setAttribute("x1", String(padL));
      line.setAttribute("x2", String(W - padR));
      line.setAttribute("y1", String(y));
      line.setAttribute("y2", String(y));
      line.setAttribute("stroke", val === 4.0 ? "oklch(0.70 0.17 24 / 0.7)" : "oklch(0.6 0.01 240 / 0.18)");
      line.setAttribute("stroke-width", val === 4.0 ? "1.3" : "1");
      if (val === 4.0) line.setAttribute("stroke-dasharray", "4 4");
      svg.appendChild(line);

      const t = document.createElementNS(SVG_NS, "text");
      t.setAttribute("x", String(padL - 6));
      t.setAttribute("y", String(y + 3));
      t.setAttribute("text-anchor", "end");
      t.setAttribute("fill", val === 4.0 ? "oklch(0.70 0.17 24)" : "oklch(0.62 0.01 240)");
      t.setAttribute("font-size", "9.5");
      t.setAttribute("font-family", "JetBrains Mono, monospace");
      t.textContent = `${val.toFixed(0)}%`;
      svg.appendChild(t);
    });

    // Area + Line Path
    const pts = rows.map((r, i) => [xAt(i), yAt(Number(r.default_rate_pct || 0))]);
    const lineD = pts.map((p, i) => `${i === 0 ? "M" : "L"} ${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(" ");
    const areaD = `${lineD} L ${pts[pts.length - 1][0].toFixed(1)} ${(padT + plotH).toFixed(1)} L ${pts[0][0].toFixed(1)} ${(padT + plotH).toFixed(1)} Z`;

    const area = document.createElementNS(SVG_NS, "path");
    area.setAttribute("d", areaD);
    area.setAttribute("fill", "oklch(0.74 0.14 224 / 0.15)");
    svg.appendChild(area);

    const path = document.createElementNS(SVG_NS, "path");
    path.setAttribute("d", lineD);
    path.setAttribute("fill", "none");
    path.setAttribute("stroke", "oklch(0.74 0.14 224)");
    path.setAttribute("stroke-width", "2.2");
    svg.appendChild(path);

    rows.forEach((r, i) => {
      const cx = pts[i][0];
      const cy = pts[i][1];
      const rate = Number(r.default_rate_pct || 0);

      const dot = document.createElementNS(SVG_NS, "circle");
      dot.setAttribute("cx", String(cx));
      dot.setAttribute("cy", String(cy));
      dot.setAttribute("r", "4.5");
      dot.setAttribute("fill", rate > 4.0 ? "oklch(0.80 0.15 76)" : "oklch(0.74 0.14 224)");
      dot.setAttribute("stroke", "oklch(0.18 0.017 248)");
      dot.setAttribute("stroke-width", "1.5");
      dot.style.cursor = "pointer";
      dot.addEventListener("mousemove", (e) =>
        showTooltip(
          e,
          `${r.quarter}\nDefault Rate: ${rate.toFixed(2)}%\nExposure: R$ ${r.exposure_m_brl}M (${r.loans_count} loans)`
        )
      );
      dot.addEventListener("mouseleave", hideTooltip);
      svg.appendChild(dot);

      const valLbl = document.createElementNS(SVG_NS, "text");
      valLbl.setAttribute("x", String(cx));
      valLbl.setAttribute("y", String(cy - 9));
      valLbl.setAttribute("text-anchor", "middle");
      valLbl.setAttribute("fill", "currentColor");
      valLbl.setAttribute("font-size", "9.5");
      valLbl.setAttribute("font-family", "JetBrains Mono, monospace");
      valLbl.textContent = `${rate.toFixed(2)}%`;
      svg.appendChild(valLbl);

      const qLbl = document.createElementNS(SVG_NS, "text");
      qLbl.setAttribute("x", String(cx));
      qLbl.setAttribute("y", String(H - 8));
      qLbl.setAttribute("text-anchor", "middle");
      qLbl.setAttribute("fill", "oklch(0.62 0.01 240)");
      qLbl.setAttribute("font-size", "9.5");
      qLbl.setAttribute("font-family", "JetBrains Mono, monospace");
      qLbl.textContent = String(r.quarter);
      svg.appendChild(qLbl);
    });

    host.appendChild(svg);
  }

  function updateFinOpsSimulator() {
    const users = Number($("rng-users").value);
    const clusters = Number($("rng-clusters").value);
    const hours = Number($("rng-hours").value);
    const cachePct = Number($("rng-cache-sim").value);

    $("val-users").textContent = String(users);
    $("val-clusters").textContent = `${clusters} cluster${clusters > 1 ? "s" : ""}`;
    $("val-hours").textContent = `${hours}h/day`;
    $("val-cache-sim").textContent = `${cachePct}%`;

    const whCreditsPerHr = { XS: 1, S: 2, M: 4, L: 8, XL: 16 }[state.warehouse] || 1;
    const capacityPerCluster = 45;
    const effectiveDemand = users * (1 - cachePct / 100);
    const queueRatio = Math.max(0, effectiveDemand / (clusters * capacityPerCluster) - 1);
    const queueSec = (queueRatio * 4.2).toFixed(1);

    // Effective active billable compute hours/month (22 business days) with Result Cache savings
    const activeClustersAvg = Math.min(clusters, Math.max(1, Math.ceil(effectiveDemand / capacityPerCluster)));
    const monthlyCredits = whCreditsPerHr * activeClustersAvg * hours * 22 * (1 - (cachePct / 100) * 0.55);
    const usdPerCredit = 3.0;
    const fx = state.overview && state.overview.fx ? Number(state.overview.fx.usd_brl) : 5.82;
    const snowBrlK = (monthlyCredits * usdPerCredit * fx) / 1000;
    const legacyBrlK = 148.0;
    const savingsYrM = Math.max(0, ((legacyBrlK - snowBrlK) * 12) / 1000);
    const savingsPct = Math.max(0, Math.round(((legacyBrlK - snowBrlK) / legacyBrlK) * 100));

    const qEl = $("sim-queue");
    qEl.textContent = Number(queueSec) === 0 ? "0.0s (Zero Queue)" : `${queueSec}s (Scale Out!)`;
    qEl.className = Number(queueSec) === 0 ? "finops-val kpi-ok" : "finops-val kpi-warn";
    $("sim-snow-brl").textContent = `R$ ${snowBrlK.toFixed(1)}k`;
    $("sim-savings-yr").textContent = `R$ ${savingsYrM.toFixed(2)}M/yr (${savingsPct}%)`;
  }

  function renderEventFeed(events) {
    const feed = $("event-feed");
    feed.replaceChildren();
    for (const ev of events || []) {
      const item = document.createElement("div");
      item.className = "event-item";
      const meta = document.createElement("div");
      meta.className = "event-meta";
      const left = document.createElement("span");
      left.textContent = `${ev.event_id} - ${ev.event_type}`;
      const right = document.createElement("span");
      right.textContent = `${ev.source_system}`;
      meta.append(left, right);

      const pre = document.createElement("pre");
      pre.className = "event-json";
      pre.textContent = String(ev.payload_json || "{}");

      item.append(meta, pre);
      feed.appendChild(item);
    }
  }

  function renderPromptChips() {
    const container = $("prompt-chips");
    container.replaceChildren();
    const prompts = CURATED_PROMPTS[state.pack] || CURATED_PROMPTS.fsi;
    for (const item of prompts) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = item.liveSql ? "prompt-chip chip-gen" : "prompt-chip";
      btn.textContent = item.liveSql ? `Live SQL: ${item.text}` : item.text;
      btn.addEventListener("click", () => {
        $("agent-input").value = item.text;
        $("chk-force-live-sql").checked = Boolean(item.liveSql);
        executeAgent(item.text);
      });
      container.appendChild(btn);
    }
  }

  function renderCloneState(cs) {
    const box = $("clone-result-box");
    box.replaceChildren();
    if (!cs || !cs.active) {
      const p = document.createElement("p");
      p.className = "section-desc";
      p.textContent = "Click above to execute real DuckDB clone & compare PROD vs SANDBOX CLONE live.";
      box.appendChild(p);
      return;
    }
    const ddl = document.createElement("pre");
    ddl.className = "code-well";
    ddl.textContent = `${cs.ddl}\n-- Execution: ${cs.clone_time_ms} ms | Storage duplicated: ${cs.storage_duplicated_mb} MB`;
    box.appendChild(ddl);

    const rows = [
      {
        environment: "PROD (fsi_loans - untouched)",
        avg_rate_pct: `${cs.prod.avg_rate_pct}%`,
        default_pct: `${cs.prod.default_pct}%`,
        provision_m_brl: `R$ ${cs.prod.provisioned_m_brl}M`,
      },
      {
        environment: `CLONE (+${cs.rate_shock_bps} bps shock)`,
        avg_rate_pct: `${cs.clone.avg_rate_pct}%`,
        default_pct: `${cs.clone.default_pct}% (+${cs.delta_default_pp} pp)`,
        provision_m_brl: `R$ ${cs.clone.provisioned_m_brl}M (+R$ ${cs.delta_provision_m_brl}M)`,
      },
    ];
    const tblWrap = document.createElement("div");
    tblWrap.className = "table-scroll";
    renderDataTable(tblWrap, ["environment", "avg_rate_pct", "default_pct", "provision_m_brl"], rows, true);
    box.appendChild(tblWrap);
  }

  function updateOverviewUI(data) {
    state.overview = data;

    const pill = $("gov-role-badge");
    pill.textContent = data.role;
    pill.className = "gov-pill";
    if (data.role === "REGIONAL_RISK_OFFICER_SP") pill.classList.add("warn");
    if (data.role === "FINOPS_AUDITOR") pill.classList.add("alert");

    $("gov-rap-meta").textContent = `RAP: ${data.horizon.rap_rule}`;
    $("gov-ddm-meta").textContent = `DDM: ${data.horizon.ddm_rule}`;
    $("ribbon-fx").textContent = Number(data.fx.usd_brl).toFixed(4);
    $("ribbon-cache-hit").textContent = `${data.telemetry.cache_hit_rate_pct}%`;
    $("ribbon-credits").textContent = Number(data.telemetry.total_session_credits).toFixed(6);
    $("fx-last-status").textContent = `Live Rate: ${Number(data.fx.usd_brl).toFixed(4)} BRL/USD (${data.fx.source})`;
    $("sql-active-context").textContent = `Active Horizon Role: ${data.role} (${data.horizon.schema}) | Read-Only DuckDB Sandbox`;

    if (state.pack === "snow_on_snow") {
      $("hero-eyebrow").textContent = "SNOW ON SNOW - INTERNAL GTM RECRUITING INTELLIGENCE";
      $("hero-title").textContent = "Hiring Assistant & SE Funnel Velocity";
      const funnel = data.snow_on_snow_funnel || [];
      const totalCand = funnel.reduce((acc, r) => acc + Number(r.candidates || 0), 0);
      const totalHires = funnel.reduce((acc, r) => acc + Number(r.hires || 0), 0);
      const seRow = funnel.find((r) => r.role_family === "Solution Engineer") || {};

      $("kpi-1-label").textContent = "Active GTM Pipeline";
      $("kpi-1-value").textContent = `${totalCand}`;
      $("kpi-1-value").className = "kpi-value";
      $("kpi-1-sub").textContent = `${totalHires} offers accepted across ${funnel.length} role families`;

      $("kpi-2-label").textContent = "SE Avg Stage Dwell";
      $("kpi-2-value").textContent = `${seRow.avg_days_in_stage || "--"}d`;
      $("kpi-2-value").className = "kpi-value kpi-warn";
      $("kpi-2-sub").textContent = "Primary bottleneck: HackerRank Technical stage";

      $("kpi-3-label").textContent = "SE AI Fluency Mean";
      $("kpi-3-value").textContent = `${seRow.avg_ai_fluency || "--"} / 10`;
      $("kpi-3-value").className = "kpi-value kpi-ok";
      $("kpi-3-sub").textContent = "Assessed on Cortex & Agentic GTM rubric";

      $("kpi-4-label").textContent = "Multi-LLM Routing";
      $("kpi-4-value").textContent = "Zero Lock-In";
      $("kpi-4-value").className = "kpi-value";
      $("kpi-4-sub").textContent = "Gemini, Anthropic Claude & OpenAI on Cortex";
    } else {
      $("hero-eyebrow").textContent = "BANCO MERIDIANO S.A. - BACEN RES. 4.966 & LGPD AI DATA CLOUD";
      $("hero-title").textContent = "Enterprise Risk & Compliance CoWork";
      const k = data.kpis || {};
      const expM = Number(k.total_exposure_m_brl || 0);
      const expUsdM = Number(data.fx.exposure_m_usd || 0);
      const defRate = Number(k.portfolio_default_pct || 0);

      $("kpi-1-label").textContent = "Total Credit Exposure";
      $("kpi-1-value").textContent = expM >= 1000 ? `R$ ${(expM / 1000).toFixed(2)}B` : `R$ ${expM.toFixed(1)}M`;
      $("kpi-1-value").className = "kpi-value";
      $("kpi-1-sub").textContent =
        expUsdM >= 1000
          ? `USD ${(expUsdM / 1000).toFixed(2)}B at live FX ${Number(data.fx.usd_brl).toFixed(2)}`
          : `USD ${expUsdM.toFixed(1)}M at live FX ${Number(data.fx.usd_brl).toFixed(2)}`;

      $("kpi-2-label").textContent = "Portfolio Default Rate";
      $("kpi-2-value").textContent = `${defRate.toFixed(2)}%`;
      $("kpi-2-value").className = defRate > 3.2 ? "kpi-value kpi-warn" : "kpi-value kpi-ok";
      $("kpi-2-sub").textContent = `${k.active_facilities || 0} facilities across ${k.active_clients || 0} clients`;

      $("kpi-3-label").textContent = "Provisioned ECL Reserve";
      $("kpi-3-value").textContent = `R$ ${Number(k.provisioned_m_brl || 0).toFixed(1)}M`;
      $("kpi-3-value").className = "kpi-value";
      $("kpi-3-sub").textContent = "BACEN Res. 4.966 governed ledger";

      $("kpi-4-label").textContent = "Horizon Policy Scope";
      $("kpi-4-value").textContent = data.role === "REGIONAL_RISK_OFFICER_SP" ? "SP Only" : "5 Regions";
      $("kpi-4-value").className = "kpi-value";
      $("kpi-4-sub").textContent = data.horizon.badge;
    }

    renderRegionalChart(data);
    renderQuarterlyTrendSvg(data);

    const previewRows = data.governed_customers_preview || [];
    renderDataTable($("horizon-preview-table"), ["legal_name", "cpf_cnpj", "region", "external_bureau_score"], previewRows, true);
    renderDataTable(
      $("governance-diff-table"),
      ["role", "legal_name", "cpf_cnpj", "visible_loans"],
      data.governance_diff || [],
      true
    );
    renderDataTable(
      $("iceberg-table"),
      ["customer_id", "legal_name", "cpf_cnpj", "region", "kyc_risk_tier", "external_bureau_score", "iceberg_snapshot_id"],
      previewRows,
      true
    );
    renderDataTable(
      $("sector-matrix-table"),
      ["sector", "loans_count", "exposure_m_brl", "default_rate_pct"],
      data.sector_matrix_q3 || [],
      true
    );
    renderDataTable(
      $("snapshots-table"),
      ["snapshot_id", "label", "usd_brl", "openflow_events_count", "exposure_m_usd"],
      data.snapshots || [],
      true
    );
    renderCloneState(data.clone_state);
    renderEventFeed(data.openflow_events);

    const docs = data.indexed_docs || [];
    $("rag-count-label").textContent = `${docs.length} policy chunks indexed`;
    renderDataTable($("rag-docs-table"), ["doc_id", "title", "section"], docs, true);

    updateFinOpsSimulator();
  }

  async function refreshOverview() {
    try {
      const qs = new URLSearchParams({ role: state.role, pack: state.pack, warehouse: state.warehouse });
      const data = await apiGet(`/api/overview?${qs.toString()}`);
      updateOverviewUI(data);
    } catch (err) {
      showToast(`Overview sync error: ${err.message}`, "warn");
    }
  }

  async function loadSqlPresets() {
    try {
      const data = await apiGet(`/api/sql-presets?pack=${encodeURIComponent(state.pack)}`);
      state.presets = data.presets || [];
      const bar = $("sql-preset-bar");
      bar.replaceChildren();
      state.presets.forEach((p, idx) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = idx === 0 ? "preset-btn active" : "preset-btn";
        btn.textContent = p.title;
        btn.addEventListener("click", () => {
          bar.querySelectorAll(".preset-btn").forEach((b) => b.classList.remove("active"));
          btn.classList.add("active");
          $("sql-editor").value = p.sql;
          executeSqlLab();
        });
        bar.appendChild(btn);
      });
      if (state.presets.length > 0) {
        $("sql-editor").value = state.presets[0].sql;
      }
    } catch (err) {
      showToast(`Preset load error: ${err.message}`, "warn");
    }
  }

  async function executeSqlLab(overrideBypass = null) {
    const sql = $("sql-editor").value.trim();
    if (!sql) return null;
    const btn = $("btn-run-sql");
    btn.disabled = true;
    btn.textContent = "Executing...";
    try {
      const res = await apiPost("/api/sql/execute", {
        sql,
        role: state.role,
        warehouse: state.warehouse,
        bypass_cache: overrideBypass !== null ? overrideBypass : $("chk-bypass-cache").checked,
      });
      const p = res.profile;
      const cacheEl = $("prof-cache");
      cacheEl.textContent = p.cache_status;
      cacheEl.className = p.cache_status.startsWith("HIT") ? "profile-val hit" : "profile-val";
      $("prof-time").textContent = `${p.execution_ms} ms`;
      $("prof-pruning").textContent = `${p.pruning_efficiency_pct}% (${p.partitions_scanned}/${p.partitions_total})`;
      $("prof-credits").textContent = `${p.credits_consumed} cr ($${p.estimated_cost_usd})`;
      $("prof-spill").textContent = p.spilling_to_disk;
      $("ribbon-cache-hit").textContent = `${p.session_cache_hit_rate}%`;
      $("ribbon-credits").textContent = Number(p.total_session_credits).toFixed(6);

      renderDataTable($("sql-result-table"), res.columns, res.rows);
      animateThreeLayerPath(p, "SQL Worksheet");
      if (p.cache_status.startsWith("HIT")) {
        showToast("24h Result Cache HIT - 0.0000 Snowflake credits ($0.00).", "ok");
      }
      return res;
    } catch (err) {
      showToast(err.message, "warn");
      return null;
    } finally {
      btn.disabled = false;
      btn.textContent = "Run Query";
    }
  }

  async function executeAgent(question) {
    const q = (question || $("agent-input").value || "").trim();
    if (!q) return;
    const btn = $("btn-run-agent");
    btn.disabled = true;
    btn.textContent = "Orchestrating...";
    $("answer-mode-badge").textContent = "Running Cortex Analyst + Search...";

    try {
      const res = await apiPost("/api/agent/ask", {
        question: q,
        role: state.role,
        pack: state.pack,
        warehouse: state.warehouse,
        model_choice: state.modelChoice,
        audience: state.audience,
        force_live_sql: $("chk-force-live-sql").checked,
        lang: window.__APP_LANG || "en",
      });

      state.lastAgentSql = res.sql;
      $("answer-mode-badge").textContent =
        res.synthesis_mode.startsWith("live_") ? `Live AI (${res.synthesis_mode.replace("live_", "")})` : `Grounded Failsafe`;
      $("answer-sql-mode").textContent = res.sql_mode;
      $("answer-guardrail-meta").textContent =
        `Groundedness ${res.guardrails.groundedness_score} | ${res.guardrails.pii_exposure} | ${res.guardrails.total_latency_ms} ms`;
      renderFormattedMarkdown($("agent-answer-body"), res.answer);

      $("trace-container").hidden = false;
      $("trace-vq-label").textContent = res.verified_query_title;
      const traceList = $("trace-list");
      traceList.replaceChildren();
      for (const t of res.trace || []) {
        const row = document.createElement("div");
        row.className = "trace-row";
        const num = document.createElement("span");
        num.className = "trace-step-num";
        num.textContent = `0${t.step}`;
        const tool = document.createElement("span");
        tool.className = "trace-tool";
        tool.textContent = t.tool;
        const det = document.createElement("span");
        det.className = "trace-detail";
        det.textContent = t.detail;
        const st = document.createElement("span");
        st.className = "trace-status";
        st.textContent = t.status;
        row.append(num, tool, det, st);
        traceList.appendChild(row);
      }

      $("agent-sql-container").hidden = false;
      $("agent-sql-code").textContent = res.sql;
      renderDataTable($("agent-sql-table"), res.sql_result.columns, res.sql_result.rows, true);

      $("citations-container").hidden = false;
      const citList = $("citation-list");
      citList.replaceChildren();
      for (const c of res.citations || []) {
        const item = document.createElement("div");
        item.className = "citation-item";
        const head = document.createElement("div");
        head.className = "citation-head";
        const title = document.createElement("span");
        title.className = "citation-title";
        title.textContent = `[${c.doc_id}] ${c.title}`;
        const score = document.createElement("span");
        score.className = "citation-score";
        score.textContent = `Hybrid Score ${c.relevance_score}`;
        head.append(title, score);

        const sec = document.createElement("div");
        sec.className = "citation-sec";
        sec.textContent = c.section;
        const body = document.createElement("div");
        body.className = "citation-text";
        body.textContent = c.snippet;

        item.append(head, sec, body);
        citList.appendChild(item);
      }

      const prof = res.sql_result.profile;
      $("ribbon-cache-hit").textContent = `${prof.session_cache_hit_rate}%`;
      $("ribbon-credits").textContent = Number(prof.total_session_credits).toFixed(6);
      animateThreeLayerPath(prof, res.sql_mode);
    } catch (err) {
      showToast(`Agent error: ${err.message}`, "warn");
    } finally {
      btn.disabled = false;
      btn.textContent = "Run Cortex Agent";
    }
  }

  async function loadDeployPack() {
    try {
      const data = await apiGet("/api/deploy-pack");
      state.deployFiles = data.files || [];
      const tabs = $("deploy-tabs");
      tabs.replaceChildren();
      state.deployFiles.forEach((f, idx) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = idx === 0 ? "deploy-tab active" : "deploy-tab";
        btn.textContent = f.filename;
        btn.addEventListener("click", () => selectDeployFile(idx));
        tabs.appendChild(btn);
      });
      if (state.deployFiles.length > 0) selectDeployFile(0);
    } catch (err) {
      showToast(`Deploy pack error: ${err.message}`, "warn");
    }
  }

  function selectDeployFile(idx) {
    state.activeDeployIdx = idx;
    const f = state.deployFiles[idx];
    if (!f) return;
    $("deploy-tabs").querySelectorAll(".deploy-tab").forEach((b, i) => {
      b.classList.toggle("active", i === idx);
    });
    $("deploy-file-title").textContent = f.title;
    $("deploy-file-desc").textContent = f.description;
    $("deploy-code-well").textContent = f.code;
  }

  function switchView(viewName) {
    state.view = viewName;
    document.querySelectorAll(".nav-tab").forEach((b) => {
      const active = b.dataset.view === viewName;
      b.classList.toggle("active", active);
      b.setAttribute("aria-selected", active ? "true" : "false");
    });
    document.querySelectorAll(".view-pane").forEach((p) => {
      p.classList.toggle("active", p.id === `view-${viewName}`);
    });
    if (viewName === "sql") {
      executeSqlLab();
    }
  }

  function init() {
    setSvgIcon($("brand-icon-slot"), ICONS.snowflake);
    setSvgIcon($("btn-theme"), ICONS.sun);
    setSvgIcon($("btn-reset"), ICONS.reset);

    document.querySelectorAll(".nav-tab").forEach((btn) => {
      btn.addEventListener("click", () => switchView(btn.dataset.view));
    });

    $("btn-jump-arch").addEventListener("click", () => switchView("architecture"));

    $("btn-toggle-diff").addEventListener("click", () => {
      const panel = $("governance-diff-panel");
      panel.hidden = !panel.hidden;
      $("btn-toggle-diff").textContent = panel.hidden ? "Compare 3 Roles" : "Hide 3-Role Diff";
    });

    $("select-pack").addEventListener("change", async (e) => {
      state.pack = e.target.value;
      renderPromptChips();
      await Promise.all([refreshOverview(), loadSqlPresets()]);
      const first = (CURATED_PROMPTS[state.pack] || [])[0];
      if (first) {
        $("agent-input").value = first.text;
        $("chk-force-live-sql").checked = false;
        await executeAgent(first.text);
      }
      showToast(`Context Pack switched to ${state.pack === "fsi" ? "FSI Regulated Bank" : "Snow on Snow GTM Hiring"}.`, "ok");
    });

    $("select-role").addEventListener("change", async (e) => {
      state.role = e.target.value;
      await refreshOverview();
      if ($("agent-input").value.trim()) await executeAgent($("agent-input").value.trim());
      if (state.view === "sql") await executeSqlLab();
      showToast(`Snowflake Horizon Role active: ${state.role}`, "ok");
    });

    $("select-warehouse").addEventListener("change", async (e) => {
      state.warehouse = e.target.value;
      await refreshOverview();
      updateFinOpsSimulator();
      showToast(`Virtual Warehouse resized to ${state.warehouse}.`, "ok");
    });

    $("select-model").addEventListener("change", (e) => {
      state.modelChoice = e.target.value;
      showToast(`Live BFF Model set to ${state.modelChoice}.`, "ok");
    });

    document.querySelectorAll(".seg-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.audience = btn.dataset.audience;
        document.querySelectorAll(".seg-btn").forEach((b) => b.classList.toggle("active", b === btn));
        if ($("agent-input").value.trim()) executeAgent($("agent-input").value.trim());
      });
    });

    $("btn-theme").addEventListener("click", () => {
      state.theme = state.theme === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", state.theme);
      setSvgIcon($("btn-theme"), state.theme === "dark" ? ICONS.sun : ICONS.moon);
    });

    $("btn-reset").addEventListener("click", async () => {
      try {
        await apiPost("/api/session/reset", {});
        await refreshOverview();
        const first = CURATED_PROMPTS[state.pack][0];
        $("agent-input").value = first.text;
        $("chk-force-live-sql").checked = false;
        await executeAgent(first.text);
        showToast("Kiosk session, custom docs & Result Cache reset cleanly.", "ok");
      } catch (err) {
        showToast(err.message, "warn");
      }
    });

    $("agent-form").addEventListener("submit", (e) => {
      e.preventDefault();
      executeAgent();
    });

    $("btn-open-in-sql").addEventListener("click", () => {
      if (state.lastAgentSql) $("sql-editor").value = state.lastAgentSql;
      switchView("sql");
    });

    $("btn-run-sql").addEventListener("click", () => executeSqlLab());
    $("sql-editor").addEventListener("keydown", (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
        e.preventDefault();
        executeSqlLab();
      }
    });

    // Architecture live diagram buttons
    const archDemoSql = "SELECT region, COUNT(*) AS loans, ROUND(AVG(is_default)*100, 2) AS def_pct FROM loans WHERE quarter = '2026-Q3' GROUP BY region ORDER BY def_pct DESC";
    $("btn-sim-cold").addEventListener("click", async () => {
      const res = await apiPost("/api/sql/execute", {
        sql: archDemoSql,
        role: state.role,
        warehouse: state.warehouse,
        bypass_cache: true,
      });
      animateThreeLayerPath(res.profile, "Cold Compute");
      $("ribbon-credits").textContent = Number(res.profile.total_session_credits).toFixed(6);
      showToast(`Cold Query executed on WH ${state.warehouse}: ${res.profile.pruning_efficiency_pct}% micro-partitions pruned.`, "ok");
    });

    $("btn-sim-cache").addEventListener("click", async () => {
      await apiPost("/api/sql/execute", { sql: archDemoSql, role: state.role, warehouse: state.warehouse, bypass_cache: false });
      const res = await apiPost("/api/sql/execute", { sql: archDemoSql, role: state.role, warehouse: state.warehouse, bypass_cache: false });
      animateThreeLayerPath(res.profile, "Result Cache");
      $("ribbon-cache-hit").textContent = `${res.profile.session_cache_hit_rate}%`;
      showToast("Repeat Query hit Layer 3 24h Result Cache - Layer 2 Virtual WH bypassed (0.0000 credits)!", "ok");
    });

    // FinOps Sliders
    ["rng-users", "rng-clusters", "rng-hours", "rng-cache-sim"].forEach((id) => {
      $(id).addEventListener("input", updateFinOpsSimulator);
    });
    $("rng-shock").addEventListener("input", () => {
      $("val-shock").textContent = `+${$("rng-shock").value} bps`;
    });

    // Zero-Copy Clone & Time Travel
    $("btn-run-clone").addEventListener("click", async () => {
      const btn = $("btn-run-clone");
      btn.disabled = true;
      btn.textContent = "Cloning...";
      try {
        const res = await apiPost("/api/warehouse/zero-copy-clone", { rate_shock_bps: Number($("rng-shock").value) });
        renderCloneState(res);
        showToast(`Zero-Copy Clone created in ${res.clone_time_ms} ms (0 MB duplicated). Delta provision: +R$ ${res.delta_provision_m_brl}M.`, "ok");
      } catch (err) {
        showToast(err.message, "warn");
      } finally {
        btn.disabled = false;
        btn.textContent = "Create Zero-Copy Clone & Stress Test";
      }
    });

    $("btn-time-travel").addEventListener("click", async () => {
      try {
        await apiPost("/api/warehouse/time-travel", {});
        await refreshOverview();
        showToast("Time Travel restored Openflow state & FX rate back to SNAP-001.", "ok");
      } catch (err) {
        showToast(err.message, "warn");
      }
    });

    // Live FX REST API
    $("btn-fetch-fx").addEventListener("click", async () => {
      const btn = $("btn-fetch-fx");
      btn.disabled = true;
      btn.textContent = "Fetching Live FX...";
      try {
        const res = await apiPost("/api/ingest/live-fx", {});
        await refreshOverview();
        showToast(
          `Ingested live FX (${res.latest_usd_brl} BRL/USD) into VARIANT. Result Cache invalidated & ${res.snapshot.snapshot_id} recorded.`,
          "ok"
        );
      } catch (err) {
        showToast(err.message, "warn");
      } finally {
        btn.disabled = false;
        btn.textContent = "Ingest Live USD/BRL FX Now";
      }
    });

    // Live RAG Document Upload
    $("btn-load-sample-policy").addEventListener("click", () => {
      $("rag-doc-title").value = "BACEN Circular Draft 2027 - Corporate PIX Limits";
      $("rag-doc-content").value = SAMPLE_POLICY_TEXT;
    });

    $("rag-file-input").addEventListener("change", async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      if (file.size > 65536) {
        showToast("File exceeds 64 KB limit.", "warn");
        return;
      }
      const txt = await file.text();
      $("rag-doc-title").value = file.name;
      $("rag-doc-content").value = txt;
    });

    $("rag-upload-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        const res = await apiPost("/api/rag/upload-doc", {
          title: $("rag-doc-title").value,
          content: $("rag-doc-content").value,
          pack: state.pack,
        });
        await refreshOverview();
        showToast(`Indexed '${res.title}' (${res.chunks_indexed} chunks) into Cortex Search! Ask the CoWork Agent about it now.`, "ok");
      } catch (err) {
        showToast(err.message, "warn");
      }
    });

    // Webhook JSON
    $("webhook-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        const res = await apiPost("/api/ingest/custom-event", {
          region: $("wh-region").value,
          sector: $("wh-sector").value,
          severity: $("wh-severity").value,
          delta_bps: Number($("wh-bps").value || 0),
        });
        await refreshOverview();
        showToast(`Streamed ${res.event_id} to VARIANT & recorded ${res.snapshot.snapshot_id}.`, "ok");
      } catch (err) {
        showToast(err.message, "warn");
      }
    });

    // Deploy Copy
    $("btn-copy-deploy").addEventListener("click", async () => {
      const f = state.deployFiles[state.activeDeployIdx];
      if (!f) return;
      try {
        await navigator.clipboard.writeText(f.code);
        showToast(`Copied ${f.filename} to clipboard.`, "ok");
      } catch {
        showToast("Clipboard unavailable in this browser context.", "warn");
      }
    });

    // Boot
    renderPromptChips();
    const initial = CURATED_PROMPTS.fsi[0];
    $("agent-input").value = initial.text;
    Promise.all([refreshOverview(), loadSqlPresets(), loadDeployPack()]).then(() => {
      executeAgent(initial.text);
    });
  }

  document.addEventListener("DOMContentLoaded", init);
})();
