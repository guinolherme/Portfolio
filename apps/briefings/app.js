"use strict";

(function () {
  const STAGES = ["Discovery", "Prep", "Ready", "Delivered"];

  const ASSET_KEYS = [
    { key: "internalAgenda", label: "Internal Agenda" },
    { key: "externalPdf", label: "External PDF" },
    { key: "masterDeck", label: "Master Deck" },
    { key: "speakersConfirmed", label: "Speakers" }
  ];

  const INITIAL_BRIEFINGS = [
    {
      id: "BRF-101",
      account: "Veloce Pay",
      vertical: "Fintech",
      date: "2026-12-10",
      tier: "C-Suite (CTO + CRO)",
      hostLead: "Renata Duarte",
      stage: "Delivered",
      csat: 4.8,
      objective: "Evaluate real-time fraud scoring latency and unified governance across acquiring pipelines.",
      attendees: ["Henrique Bastos (CTO)", "Livia Ramos (CRO)", "Tiago Moura (VP Data)"],
      assets: { internalAgenda: true, externalPdf: true, masterDeck: true, speakersConfirmed: true },
      agenda: [
        { time: "09:30", title: "Executive Welcome & Priorities", owner: "Renata Duarte", track: "Executive Host", confirmed: true },
        { time: "10:00", title: "Low-Latency AI Risk Architecture", owner: "Bruno Salgado", track: "AI Architecture", confirmed: true },
        { time: "11:00", title: "LGPD & Audit Lineage Workshop", owner: "Helena Prado", track: "Security & LGPD", confirmed: true }
      ]
    },
    {
      id: "BRF-102",
      account: "Horizonte Agro",
      vertical: "Agribusiness",
      date: "2026-12-16",
      tier: "C-Suite (COO + CIO)",
      hostLead: "Marcos Teles",
      stage: "Delivered",
      csat: 4.6,
      objective: "Align seasonal demand forecasting and regional cooperative telemetry onto one analytics layer.",
      attendees: ["Eduardo Leme (COO)", "Beatriz Naves (CIO)"],
      assets: { internalAgenda: true, externalPdf: true, masterDeck: true, speakersConfirmed: true },
      agenda: [
        { time: "14:00", title: "Strategic Framing: 2027 Harvest", owner: "Marcos Teles", track: "Executive Host", confirmed: true },
        { time: "14:35", title: "Forecasting Copilot Walkthrough", owner: "Sofia Alencar", track: "Data Governance", confirmed: true }
      ]
    },
    {
      id: "BRF-103",
      account: "Norte Energia",
      vertical: "Utilities",
      date: "2026-12-23",
      tier: "VP / Director",
      hostLead: "Camila Nogueira",
      stage: "Ready",
      csat: null,
      objective: "Demonstrate predictive substation maintenance and FinOps guardrails for regulated workloads.",
      attendees: ["Andre Vasconcelos (VP Ops)", "Paula Queiroz (Head of IT)"],
      assets: { internalAgenda: true, externalPdf: true, masterDeck: true, speakersConfirmed: true },
      agenda: [
        { time: "10:00", title: "Grid Modernization Roadmap", owner: "Camila Nogueira", track: "Executive Host", confirmed: true },
        { time: "10:40", title: "FinOps & Unit Economics Review", owner: "Rafael Esteves", track: "FinOps & ROI", confirmed: true }
      ]
    },
    {
      id: "BRF-104",
      account: "Clara Saude",
      vertical: "Healthcare",
      date: "2027-01-08",
      tier: "C-Suite (CMO + CIO)",
      hostLead: "Renata Duarte",
      stage: "Prep",
      csat: null,
      objective: "Explore clinical documentation assistants under strict de-identification and access controls.",
      attendees: ["Dra. Lucia Ferraz (CMO)", "Carlos Peixoto (CIO)"],
      assets: { internalAgenda: true, externalPdf: false, masterDeck: true, speakersConfirmed: false },
      agenda: [
        { time: "09:00", title: "Care Journey Discovery Recap", owner: "Renata Duarte", track: "Executive Host", confirmed: true },
        { time: "09:45", title: "Privacy-First AI Copilots", owner: "Helena Prado", track: "Security & LGPD", confirmed: false }
      ]
    },
    {
      id: "BRF-105",
      account: "Atlas Varejo",
      vertical: "Retail",
      date: "2027-01-12",
      tier: "VP / Director",
      hostLead: "Diego Farias",
      stage: "Prep",
      csat: null,
      objective: "Connect omnichannel inventory alerts with assisted store-clienteling prototypes.",
      attendees: ["Mariana Salles (VP Digital)", "Gustavo Pinto (Dir. Supply)"],
      assets: { internalAgenda: true, externalPdf: false, masterDeck: false, speakersConfirmed: false },
      agenda: [
        { time: "14:00", title: "Omnichannel Margin Priorities", owner: "Diego Farias", track: "Executive Host", confirmed: true },
        { time: "14:40", title: "Applied Retail AI Demo", owner: "Bruno Salgado", track: "AI Architecture", confirmed: false }
      ]
    },
    {
      id: "BRF-106",
      account: "Mundi Cargo",
      vertical: "Logistics",
      date: "2027-01-19",
      tier: "VP / Director",
      hostLead: "Marcos Teles",
      stage: "Discovery",
      csat: null,
      objective: "Scope a 60-day pilot for cross-border freight visibility and exception routing.",
      attendees: ["Rodrigo Braga (VP Supply Chain)"],
      assets: { internalAgenda: false, externalPdf: false, masterDeck: false, speakersConfirmed: false },
      agenda: [
        { time: "11:00", title: "Initial Pain-Point Discovery", owner: "Marcos Teles", track: "Executive Host", confirmed: false }
      ]
    }
  ];

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function clearEl(el) {
    while (el.firstChild) el.removeChild(el.firstChild);
  }

  function h(tag, attrs, text) {
    const el = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (k === "className") el.className = v;
        else if (k === "disabled") el.disabled = Boolean(v);
        else el.setAttribute(k, String(v));
      }
    }
    if (text !== undefined && text !== null) el.textContent = String(text);
    return el;
  }

  const state = {
    briefings: clone(INITIAL_BRIEFINGS),
    view: "kanban",
    vertical: "All",
    search: "",
    selectedId: null,
    packsGenerated: 2
  };

  let toastTimer = null;
  function showToast(msg, isOk) {
    const el = document.getElementById("toast");
    el.textContent = msg;
    el.className = "toast" + (isOk ? " is-ok" : "");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add("is-hidden"), 2800);
  }

  function assetCount(b) {
    let done = 0;
    for (const item of ASSET_KEYS) {
      if (b.assets[item.key]) done += 1;
    }
    return done;
  }

  function syncSpeakersAsset(b) {
    if (!b.agenda.length) return;
    b.assets.speakersConfirmed = b.agenda.every((slot) => slot.confirmed);
  }

  function filteredBriefings() {
    const q = state.search.trim().toLowerCase();
    return state.briefings.filter((b) => {
      if (state.vertical !== "All" && b.vertical !== state.vertical) return false;
      if (q) {
        const hay = (b.account + " " + b.hostLead + " " + b.vertical + " " + b.id).toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function populateVerticalFilter() {
    const select = document.getElementById("filter-vertical");
    clearEl(select);
    select.appendChild(h("option", { value: "All" }, "All verticals"));
    const verticals = Array.from(new Set(INITIAL_BRIEFINGS.map((b) => b.vertical))).sort();
    for (const v of verticals) {
      select.appendChild(h("option", { value: v }, v));
    }
    select.value = state.vertical;
  }

  function renderKpis() {
    const total = state.briefings.length;
    const delivered = state.briefings.filter((b) => b.stage === "Delivered");
    const active = total - delivered.length;

    let doneAssets = 0;
    const totalAssets = total * ASSET_KEYS.length;
    for (const b of state.briefings) doneAssets += assetCount(b);
    const pct = totalAssets ? Math.round((doneAssets / totalAssets) * 100) : 0;

    const scored = delivered.filter((b) => typeof b.csat === "number");
    const avgCsat = scored.length
      ? (scored.reduce((acc, b) => acc + b.csat, 0) / scored.length).toFixed(1)
      : "n/a";

    const hrsSaved = doneAssets * 1.5 + state.packsGenerated * 4;

    document.getElementById("kpi-active").textContent = String(active);
    document.getElementById("kpi-active-sub").textContent = total + " total briefings (" + delivered.length + " delivered)";
    document.getElementById("kpi-readiness").textContent = pct + "%";
    document.getElementById("kpi-readiness-bar").style.width = pct + "%";
    document.getElementById("kpi-csat").textContent = avgCsat === "n/a" ? "n/a" : avgCsat + " / 5.0";
    document.getElementById("kpi-csat-sub").textContent = scored.length + " rated executive session" + (scored.length === 1 ? "" : "s");
    document.getElementById("kpi-hours").textContent = Math.round(hrsSaved) + " hrs";
  }

  function renderKanban() {
    const board = document.getElementById("section-kanban");
    clearEl(board);
    const list = filteredBriefings();

    for (let sIdx = 0; sIdx < STAGES.length; sIdx += 1) {
      const stage = STAGES[sIdx];
      const items = list.filter((b) => b.stage === stage);

      const col = h("div", { className: "kanban-col" });
      const head = h("div", { className: "col-head" });
      const titleWrap = h("div", { className: "col-title-wrap" });
      titleWrap.appendChild(h("span", { className: "stage-dot s-" + stage.toLowerCase() }));
      titleWrap.appendChild(h("h2", { className: "col-title" }, stage));
      head.appendChild(titleWrap);
      head.appendChild(h("span", { className: "col-count" }, String(items.length)));
      col.appendChild(head);

      const cardsWrap = h("div", { className: "col-cards" });
      if (items.length === 0) {
        cardsWrap.appendChild(h("div", { className: "col-empty" }, "No briefings"));
      } else {
        for (const b of items) {
          cardsWrap.appendChild(buildBriefingCard(b, sIdx));
        }
      }
      col.appendChild(cardsWrap);
      board.appendChild(col);
    }
  }

  function buildBriefingCard(b, sIdx) {
    const done = assetCount(b);
    const complete = done === ASSET_KEYS.length;

    const card = h("article", { className: "b-card" });

    const top = h("div", { className: "b-top" });
    top.appendChild(h("span", { className: "b-vertical" }, b.id + " / " + b.vertical));
    top.appendChild(h("span", { className: "b-date" }, b.date));
    card.appendChild(top);

    card.appendChild(h("h3", { className: "b-account" }, b.account));
    card.appendChild(h("p", { className: "b-meta" }, b.tier + " - Lead: " + b.hostLead));

    const aHead = h("div", { className: "asset-header" + (complete ? " is-complete" : "") });
    aHead.appendChild(h("span", null, "4-Asset Readiness"));
    aHead.appendChild(h("span", null, done + " / " + ASSET_KEYS.length));
    card.appendChild(aHead);

    const track = h("div", { className: "progress-track" });
    const fill = h("div", { className: "progress-fill" + (complete ? " is-complete" : "") });
    fill.style.width = (done / ASSET_KEYS.length) * 100 + "%";
    track.appendChild(fill);
    card.appendChild(track);

    const grid = h("div", { className: "asset-grid" });
    for (const item of ASSET_KEYS) {
      const checked = Boolean(b.assets[item.key]);
      const btn = h("button", {
        type: "button",
        className: "asset-toggle" + (checked ? " is-done" : ""),
        "aria-pressed": String(checked)
      });
      btn.appendChild(h("span", { className: "asset-mark" }, checked ? "[x]" : "[ ]"));
      btn.appendChild(h("span", null, item.label));
      btn.addEventListener("click", () => {
        b.assets[item.key] = !checked;
        if (item.key === "speakersConfirmed") {
          for (const slot of b.agenda) slot.confirmed = b.assets.speakersConfirmed;
        }
        renderAll();
      });
      grid.appendChild(btn);
    }
    card.appendChild(grid);

    const actions = h("div", { className: "b-actions" });
    const moveGroup = h("div", { className: "move-group" });
    const prevBtn = h("button", {
      type: "button",
      className: "btn-move",
      disabled: sIdx === 0,
      "aria-label": "Move " + b.account + " backward"
    }, "<-");
    prevBtn.addEventListener("click", () => moveStage(b, -1));

    const nextBtn = h("button", {
      type: "button",
      className: "btn-move",
      disabled: sIdx === STAGES.length - 1,
      "aria-label": "Move " + b.account + " forward"
    }, "->");
    nextBtn.addEventListener("click", () => moveStage(b, 1));
    moveGroup.appendChild(prevBtn);
    moveGroup.appendChild(nextBtn);

    const ctaGroup = h("div", { className: "cta-group" });
    const detailsBtn = h("button", { type: "button", className: "btn btn-ghost btn-xs" }, "Details");
    detailsBtn.addEventListener("click", () => openDrawer(b.id));

    const packBtn = h("button", { type: "button", className: "btn btn-amber btn-xs" }, "JSON Pack");
    packBtn.addEventListener("click", () => openPackModal(b.id));

    ctaGroup.appendChild(detailsBtn);
    ctaGroup.appendChild(packBtn);

    actions.appendChild(moveGroup);
    actions.appendChild(ctaGroup);
    card.appendChild(actions);

    return card;
  }

  function moveStage(b, delta) {
    const idx = STAGES.indexOf(b.stage);
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= STAGES.length) return;
    const nextStage = STAGES[nextIdx];
    b.stage = nextStage;
    const done = assetCount(b);
    if ((nextStage === "Ready" || nextStage === "Delivered") && done < ASSET_KEYS.length) {
      showToast(b.account + " moved to " + nextStage + " (" + done + "/4 assets complete - review gaps).", false);
    } else {
      showToast(b.account + " moved to " + nextStage + ".", true);
    }
    renderAll();
  }

  function renderSpeakers() {
    const tbody = document.getElementById("speaker-tbody");
    clearEl(tbody);
    const list = filteredBriefings();
    let totalSlots = 0;
    let confirmedSlots = 0;

    for (const b of list) {
      for (const slot of b.agenda) {
        totalSlots += 1;
        if (slot.confirmed) confirmedSlots += 1;
        const tr = h("tr");
        tr.appendChild(h("td", null, slot.owner));
        tr.appendChild(h("td", null, slot.track));
        tr.appendChild(h("td", null, b.account));
        tr.appendChild(h("td", null, b.stage));
        tr.appendChild(h("td", null, b.date + " " + slot.time + " - " + slot.title));

        const stTd = h("td");
        stTd.appendChild(
          h(
            "span",
            { className: "status-pill " + (slot.confirmed ? "is-confirmed" : "is-pending") },
            slot.confirmed ? "Confirmed" : "Pending"
          )
        );
        tr.appendChild(stTd);

        const actTd = h("td");
        const toggleBtn = h(
          "button",
          { type: "button", className: "btn btn-ghost btn-xs" },
          slot.confirmed ? "Set Pending" : "Confirm"
        );
        toggleBtn.addEventListener("click", () => {
          slot.confirmed = !slot.confirmed;
          syncSpeakersAsset(b);
          renderAll();
        });
        actTd.appendChild(toggleBtn);
        tr.appendChild(actTd);

        tbody.appendChild(tr);
      }
    }

    document.getElementById("speaker-summary").textContent =
      confirmedSlots + " / " + totalSlots + " slots confirmed";
  }

  function openDrawer(id) {
    state.selectedId = id;
    const b = state.briefings.find((item) => item.id === id);
    if (!b) return;

    document.getElementById("drawer-vertical").textContent = b.id + " / " + b.vertical;
    document.getElementById("drawer-title").textContent = b.account;
    document.getElementById("drawer-meta").textContent =
      b.stage + " - " + b.date + " - Host: " + b.hostLead;

    const body = document.getElementById("drawer-body");
    clearEl(body);

    const objSec = h("div", { className: "d-section" });
    objSec.appendChild(h("h3", null, "Executive Objective"));
    objSec.appendChild(h("p", { className: "d-text" }, b.objective));
    body.appendChild(objSec);

    const attSec = h("div", { className: "d-section" });
    attSec.appendChild(h("h3", null, "Expected Attendees"));
    for (const person of b.attendees) {
      attSec.appendChild(h("p", { className: "d-text" }, "- " + person));
    }
    body.appendChild(attSec);

    const agSec = h("div", { className: "d-section" });
    agSec.appendChild(h("h3", null, "Planned Agenda"));
    for (const slot of b.agenda) {
      const row = h("div", { className: "agenda-item" });
      row.appendChild(h("span", { className: "agenda-time" }, slot.time));
      const info = h("div");
      info.appendChild(h("div", { className: "agenda-title" }, slot.title));
      info.appendChild(
        h(
          "div",
          { className: "agenda-owner" },
          slot.owner + " (" + slot.track + ") - " + (slot.confirmed ? "Confirmed" : "Pending")
        )
      );
      row.appendChild(info);
      agSec.appendChild(row);
    }
    body.appendChild(agSec);

    const packBtn = h("button", { type: "button", className: "btn btn-amber" }, "Generate Context Pack JSON");
    packBtn.addEventListener("click", () => openPackModal(b.id));
    body.appendChild(packBtn);

    document.getElementById("drawer-backdrop").classList.remove("is-hidden");
    document.getElementById("detail-drawer").classList.remove("is-hidden");
  }

  function closeDrawer() {
    document.getElementById("drawer-backdrop").classList.add("is-hidden");
    document.getElementById("detail-drawer").classList.add("is-hidden");
  }

  function openPackModal(id) {
    const b = state.briefings.find((item) => item.id === id);
    if (!b) return;
    state.packsGenerated += 1;
    renderKpis();

    const pack = {
      schemaVersion: "briefingops.context-pack.v1",
      syntheticData: true,
      generatedAt: new Date().toISOString(),
      briefing: {
        id: b.id,
        account: b.account,
        vertical: b.vertical,
        stage: b.stage,
        scheduledDate: b.date,
        executiveTier: b.tier,
        hostLead: b.hostLead
      },
      objective: b.objective,
      attendees: b.attendees,
      readiness: {
        completed: assetCount(b),
        total: ASSET_KEYS.length,
        assets: b.assets
      },
      agenda: b.agenda
    };

    document.getElementById("pack-title").textContent = b.account + " - Context Pack";
    document.getElementById("pack-sub").textContent = b.id + " (" + assetCount(b) + "/4 readiness assets complete)";
    document.getElementById("pack-json").textContent = JSON.stringify(pack, null, 2);
    document.getElementById("pack-modal").classList.remove("is-hidden");
  }

  function closePackModal() {
    document.getElementById("pack-modal").classList.add("is-hidden");
  }

  function renderViewSwitch() {
    const isKanban = state.view === "kanban";
    document.getElementById("view-kanban").classList.toggle("is-active", isKanban);
    document.getElementById("view-speakers").classList.toggle("is-active", !isKanban);
    document.getElementById("view-kanban").setAttribute("aria-selected", String(isKanban));
    document.getElementById("view-speakers").setAttribute("aria-selected", String(!isKanban));
    document.getElementById("section-kanban").classList.toggle("is-hidden", !isKanban);
    document.getElementById("section-speakers").classList.toggle("is-hidden", isKanban);
  }

  function renderAll() {
    renderKpis();
    renderViewSwitch();
    renderKanban();
    renderSpeakers();
  }

  document.getElementById("view-kanban").addEventListener("click", () => {
    state.view = "kanban";
    renderViewSwitch();
  });
  document.getElementById("view-speakers").addEventListener("click", () => {
    state.view = "speakers";
    renderViewSwitch();
  });
  document.getElementById("filter-vertical").addEventListener("change", (ev) => {
    state.vertical = ev.target.value;
    renderAll();
  });
  document.getElementById("filter-search").addEventListener("input", (ev) => {
    state.search = ev.target.value;
    renderAll();
  });
  document.getElementById("btn-reset").addEventListener("click", () => {
    state.briefings = clone(INITIAL_BRIEFINGS);
    state.vertical = "All";
    state.search = "";
    state.packsGenerated = 2;
    document.getElementById("filter-search").value = "";
    populateVerticalFilter();
    closeDrawer();
    renderAll();
    showToast("Board reset to baseline synthetic briefings.", true);
  });

  document.getElementById("btn-close-drawer").addEventListener("click", closeDrawer);
  document.getElementById("drawer-backdrop").addEventListener("click", closeDrawer);
  document.getElementById("btn-close-pack").addEventListener("click", closePackModal);
  document.getElementById("pack-modal").addEventListener("click", (ev) => {
    if (ev.target === document.getElementById("pack-modal")) closePackModal();
  });
  document.getElementById("btn-copy-pack").addEventListener("click", () => {
    const text = document.getElementById("pack-json").textContent;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(
        () => showToast("Context Pack JSON copied.", true),
        () => showToast("Copy unavailable in this browser context.", false)
      );
    } else {
      showToast("Copy unavailable in this browser context.", false);
    }
  });

  populateVerticalFilter();
  renderAll();
})();
