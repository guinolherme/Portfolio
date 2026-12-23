"use strict";

(function () {
  const LOOKS = [
    {
      id: "executive",
      code: "LOOK-01",
      indexLabel: "LOOK 01 / 03",
      title: "The Boardroom Edit",
      season: "TAILORING - EDITION 04",
      image: "./assets/look_executive.jpg",
      alt: "Editorial look featuring a charcoal double-breasted wool blazer, ivory silk shirt, espresso wide-leg trousers, and black loafers",
      occasion: "Executive",
      climate: "Temperate",
      palette: "Charcoal & Espresso",
      copy: "Sharp double-breasted structure balanced by fluid espresso tailoring and an unlined ivory silk shirt. Built for long executive sessions that move straight into evening dinners.",
      fabrics: ["Virgin Wool", "Mulberry Silk", "Full-Grain Calfskin"],
      tones: [
        { label: "Charcoal", suffix: "CHR" },
        { label: "Midnight", suffix: "MDN" },
        { label: "Warm Slate", suffix: "SLT" }
      ],
      items: [
        { sku: "LM-101", name: "Double-Breasted Wool Blazer", category: "Outerwear", price: 1890, isHero: true },
        { sku: "LM-102", name: "Ivory Silk Button-Down Shirt", category: "Shirting", price: 740 },
        { sku: "LM-103", name: "Espresso Wide-Leg Tailored Trousers", category: "Trousers", price: 980 },
        { sku: "LM-104", name: "Black Leather Penny Loafers", category: "Footwear", price: 1120 }
      ]
    },
    {
      id: "minimal",
      code: "LOOK-02",
      indexLabel: "LOOK 02 / 03",
      title: "Quiet Architecture",
      season: "MINIMALIST - EDITION 04",
      image: "./assets/look_minimal.jpg",
      alt: "Editorial look featuring a camel trench coat over a sand merino turtleneck, off-white pleated trousers, and a tan leather tote",
      occasion: "Minimalist",
      climate: "Mild-Cool",
      palette: "Camel & Ivory",
      copy: "Monochromatic neutrals anchored by a belted gabardine trench and crisp pleated trousers. High piece versatility lets clients re-wear every layer across three seasons.",
      fabrics: ["Cotton Gabardine", "Fine Merino", "Vegetable-Tanned Leather"],
      tones: [
        { label: "Camel", suffix: "CML" },
        { label: "Oatmeal", suffix: "OAT" },
        { label: "Dark Khaki", suffix: "KHK" }
      ],
      items: [
        { sku: "LM-201", name: "Belted Gabardine Trench Coat", category: "Outerwear", price: 2150, isHero: true },
        { sku: "LM-202", name: "Sand Fine-Merino Turtleneck", category: "Knitwear", price: 620 },
        { sku: "LM-203", name: "Off-White Pleated Wide Trousers", category: "Trousers", price: 890 },
        { sku: "LM-204", name: "Tan Structured Leather Tote", category: "Leather Goods", price: 1480 },
        { sku: "LM-205", name: "Chestnut Leather Ankle Boots", category: "Footwear", price: 1240 }
      ]
    },
    {
      id: "resort",
      code: "LOOK-03",
      indexLabel: "LOOK 03 / 03",
      title: "Coastal Linen Study",
      season: "RESORT - EDITION 04",
      image: "./assets/look_resort.jpg",
      alt: "Editorial look featuring an olive-sage linen overshirt, white ribbed tank, stone linen drawstring trousers, and woven brown sandals",
      occasion: "Resort",
      climate: "Warm-Coastal",
      palette: "Olive & Stone",
      copy: "Breathable washed linen paired with natural woven leather for effortless warm-weather travel. Ideal for weekend retreats and relaxed hospitality environments.",
      fabrics: ["Washed European Linen", "Organic Ribbed Cotton", "Woven Calfskin"],
      tones: [
        { label: "Olive-Sage", suffix: "OLV" },
        { label: "Sandstone", suffix: "SND" },
        { label: "Raw Ecru", suffix: "ECR" }
      ],
      items: [
        { sku: "LM-301", name: "Washed Linen Overshirt", category: "Layering", price: 540, isHero: true },
        { sku: "LM-302", name: "White Ribbed Cotton Tank", category: "Essentials", price: 210 },
        { sku: "LM-303", name: "Stone Linen Drawstring Trousers", category: "Trousers", price: 680 },
        { sku: "LM-304", name: "Cognac Woven Leather Sandals", category: "Footwear", price: 590 }
      ]
    }
  ];

  const OCCASIONS = ["All", "Executive", "Minimalist", "Resort"];
  const CLIMATES = ["Any", "Temperate", "Mild-Cool", "Warm-Coastal"];
  const PALETTES = ["Any", "Charcoal & Espresso", "Camel & Ivory", "Olive & Stone"];

  const state = {
    occasion: "All",
    climate: "Any",
    palette: "Any",
    selectedLookId: "executive",
    checkedSkus: new Set(LOOKS[0].items.map((i) => i.sku)),
    selectedToneByLook: {
      executive: LOOKS[0].tones[0].label,
      minimal: LOOKS[1].tones[0].label,
      resort: LOOKS[2].tones[0].label
    },
    savedEdits: []
  };

  function clearEl(el) {
    while (el.firstChild) el.removeChild(el.firstChild);
  }

  function h(tag, attrs, text) {
    const el = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (k === "className") el.className = v;
        else if (k === "checked") el.checked = Boolean(v);
        else el.setAttribute(k, String(v));
      }
    }
    if (text !== undefined && text !== null) el.textContent = String(text);
    return el;
  }

  function formatBRL(val) {
    return "R$ " + Math.round(val).toLocaleString("pt-BR");
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = document.getElementById("toast");
    el.textContent = msg;
    el.classList.remove("is-hidden");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add("is-hidden"), 2500);
  }

  function scoreLook(look) {
    let score = 68;
    if (state.occasion === "All") score += 10;
    else if (look.occasion === state.occasion) score += 16;
    else score -= 12;

    if (state.climate === "Any") score += 10;
    else if (look.climate === state.climate) score += 10;
    else score -= 8;

    if (state.palette === "Any") score += 6;
    else if (look.palette === state.palette) score += 6;
    else score -= 6;

    return Math.max(42, Math.min(99, score));
  }

  function pickTopLook() {
    let best = LOOKS[0];
    let bestScore = -1;
    for (const look of LOOKS) {
      const sc = scoreLook(look);
      if (sc > bestScore) {
        bestScore = sc;
        best = look;
      }
    }
    selectLook(best.id);
  }

  function selectLook(id) {
    const look = LOOKS.find((l) => l.id === id) || LOOKS[0];
    state.selectedLookId = look.id;
    state.checkedSkus = new Set(look.items.map((i) => i.sku));
    renderStudio();
  }

  function renderChipRow(containerId, options, activeVal, onSelect) {
    const wrap = document.getElementById(containerId);
    clearEl(wrap);
    for (const opt of options) {
      const btn = h(
        "button",
        {
          type: "button",
          className: "chip" + (opt === activeVal ? " is-active" : "")
        },
        opt
      );
      btn.addEventListener("click", () => onSelect(opt));
      wrap.appendChild(btn);
    }
  }

  function renderStudio() {
    const look = LOOKS.find((l) => l.id === state.selectedLookId) || LOOKS[0];
    const score = scoreLook(look);
    const activeToneLabel = state.selectedToneByLook[look.id] || look.tones[0].label;
    const activeTone = look.tones.find((t) => t.label === activeToneLabel) || look.tones[0];

    renderChipRow("chips-occasion", OCCASIONS, state.occasion, (val) => {
      state.occasion = val;
      pickTopLook();
    });
    renderChipRow("chips-climate", CLIMATES, state.climate, (val) => {
      state.climate = val;
      pickTopLook();
    });
    renderChipRow("chips-palette", PALETTES, state.palette, (val) => {
      state.palette = val;
      pickTopLook();
    });

    const rationaleParts = [];
    rationaleParts.push(state.occasion === "All" ? "Full capsule ranked" : "Occasion: " + state.occasion);
    if (state.climate !== "Any") rationaleParts.push("Climate: " + state.climate);
    if (state.palette !== "Any") rationaleParts.push("Palette: " + state.palette);
    document.getElementById("curator-rationale").textContent = rationaleParts.join(" - ");

    const heroImg = document.getElementById("hero-image");
    heroImg.setAttribute("src", look.image);
    heroImg.setAttribute("alt", look.alt);
    document.getElementById("hero-index").textContent = look.indexLabel;
    document.getElementById("hero-score").textContent = score + "% Curator Match";

    const thumbs = document.getElementById("thumb-strip");
    clearEl(thumbs);
    for (const candidate of LOOKS) {
      const cScore = scoreLook(candidate);
      const card = h("button", {
        type: "button",
        className: "thumb-card" + (candidate.id === look.id ? " is-active" : "")
      });
      card.appendChild(h("img", { src: candidate.image, alt: candidate.title }));
      const meta = h("div", { className: "thumb-meta" });
      meta.appendChild(h("span", null, candidate.occasion));
      meta.appendChild(h("span", null, cScore + "%"));
      card.appendChild(meta);
      card.appendChild(h("div", { className: "thumb-title" }, candidate.title));
      card.addEventListener("click", () => selectLook(candidate.id));
      thumbs.appendChild(card);
    }

    document.getElementById("look-season").textContent = look.season;
    document.getElementById("look-code").textContent = look.code;
    document.getElementById("look-title").textContent = look.title;
    document.getElementById("look-copy").textContent = look.copy;

    const fabrics = document.getElementById("look-fabrics");
    clearEl(fabrics);
    for (const f of look.fabrics) {
      fabrics.appendChild(h("span", { className: "fabric-tag" }, f));
    }

    renderChipRow(
      "tone-chips",
      look.tones.map((t) => t.label),
      activeTone.label,
      (val) => {
        state.selectedToneByLook[look.id] = val;
        renderStudio();
      }
    );

    const list = document.getElementById("item-list");
    clearEl(list);
    let selectedCount = 0;
    let rawTotal = 0;

    for (const item of look.items) {
      const checked = state.checkedSkus.has(item.sku);
      if (checked) {
        selectedCount += 1;
        rawTotal += item.price;
      }
      const row = h("label", { className: "item-row" + (!checked ? " is-unchecked" : "") });
      const cb = h("input", { type: "checkbox", checked: checked });
      cb.addEventListener("change", () => {
        if (cb.checked) state.checkedSkus.add(item.sku);
        else state.checkedSkus.delete(item.sku);
        renderStudio();
      });

      const info = h("div");
      const displayName = item.isHero ? item.name + " (" + activeTone.label + ")" : item.name;
      const displaySku = item.isHero ? item.sku + "-" + activeTone.suffix : item.sku;
      info.appendChild(h("div", { className: "item-name" }, displayName));
      info.appendChild(h("div", { className: "item-sub" }, displaySku + " - " + item.category));

      row.appendChild(cb);
      row.appendChild(info);
      row.appendChild(h("span", { className: "item-price" }, formatBRL(item.price)));
      list.appendChild(row);
    }

    const isFull = selectedCount === look.items.length;
    const finalTotal = isFull ? rawTotal * 0.9 : rawTotal;
    document.getElementById("basket-count").textContent =
      selectedCount + " of " + look.items.length + " pieces selected";
    document.getElementById("basket-upt").textContent =
      "UPT: " + selectedCount.toFixed(1) + " vs 1.8 single-SKU baseline";
    const tagEl = document.getElementById("basket-tag");
    tagEl.textContent = isFull
      ? "Full-look bundle applied (-10%)"
      : "Select all " + look.items.length + " pieces for -10% bundle";
    tagEl.className = "basket-tag" + (isFull ? " is-full" : "");
    document.getElementById("basket-total").textContent = formatBRL(finalTotal);
  }

  function renderSaved() {
    const grid = document.getElementById("saved-grid");
    clearEl(grid);
    document.getElementById("saved-count").textContent =
      state.savedEdits.length + " saved edit" + (state.savedEdits.length === 1 ? "" : "s");

    if (state.savedEdits.length === 0) {
      grid.appendChild(
        h(
          "div",
          { className: "saved-empty" },
          "No clienteling edits saved yet. Click Generate Clienteling Note to shortlist a curated basket."
        )
      );
      return;
    }

    for (const entry of state.savedEdits) {
      const card = h("article", { className: "saved-card" });
      card.appendChild(h("h3", null, entry.title));
      card.appendChild(
        h(
          "p",
          null,
          entry.pieces + " pieces - Tone: " + entry.tone + " - Total: " + entry.total
        )
      );
      grid.appendChild(card);
    }
  }

  function renderImpact() {
    const sessions = Number(document.getElementById("in-sessions").value);
    const ticket = Number(document.getElementById("in-ticket").value);
    const conv = Number(document.getElementById("in-conv").value);
    const uplift = Number(document.getElementById("in-uplift").value);

    const orders = Math.round(sessions * (conv / 100));
    const deltaTicket = ticket * (uplift / 100);
    const newTicket = ticket + deltaTicket;
    const monthlyLift = orders * deltaTicket;
    const annualLift = monthlyLift * 12;

    document.getElementById("val-sessions").textContent = sessions.toLocaleString("en-US");
    document.getElementById("val-ticket").textContent = formatBRL(ticket);
    document.getElementById("val-conv").textContent = conv + "%";
    document.getElementById("val-uplift").textContent = uplift + "%";

    document.getElementById("out-ticket").textContent = formatBRL(newTicket);
    document.getElementById("out-ticket-delta").textContent = "+" + formatBRL(deltaTicket) + " per converted basket";
    document.getElementById("out-monthly").textContent = formatBRL(monthlyLift);
    document.getElementById("out-orders").textContent = orders.toLocaleString("en-US") + " assisted orders / month";
    document.getElementById("out-annual").textContent = formatBRL(annualLift);
  }

  function openClientelingNote() {
    const look = LOOKS.find((l) => l.id === state.selectedLookId) || LOOKS[0];
    const activeToneLabel = state.selectedToneByLook[look.id] || look.tones[0].label;
    const activeTone = look.tones.find((t) => t.label === activeToneLabel) || look.tones[0];
    const chosen = look.items.filter((i) => state.checkedSkus.has(i.sku));
    if (chosen.length === 0) {
      showToast("Select at least one piece first.");
      return;
    }
    const rawTotal = chosen.reduce((acc, i) => acc + i.price, 0);
    const isFull = chosen.length === look.items.length;
    const finalTotal = isFull ? rawTotal * 0.9 : rawTotal;

    const lines = [
      "ATELIER LUMINA - CLIENTELING EDIT (" + look.code + ")",
      "Curated Look: " + look.title + " (" + look.occasion + " / " + look.climate + ")",
      "Hero Colorway: " + activeTone.label,
      "",
      "Selected Pieces:",
      ...chosen.map((i) => {
        const sku = i.isHero ? i.sku + "-" + activeTone.suffix : i.sku;
        const name = i.isHero ? i.name + " (" + activeTone.label + ")" : i.name;
        return "- [" + sku + "] " + name + " - " + formatBRL(i.price);
      }),
      "",
      "Subtotal: " + formatBRL(rawTotal),
      isFull ? "Full-Look Bundle (-10%): " + formatBRL(finalTotal) : "Total: " + formatBRL(finalTotal),
      "",
      "Note: Synthetic demo catalog entry - no real inventory or payment attached."
    ];

    state.savedEdits.unshift({
      title: look.title,
      pieces: chosen.length,
      tone: activeTone.label,
      total: formatBRL(finalTotal)
    });
    if (state.savedEdits.length > 3) state.savedEdits.pop();
    renderSaved();

    document.getElementById("note-text").textContent = lines.join("\n");
    document.getElementById("note-modal").classList.remove("is-hidden");
  }

  document.getElementById("btn-save-brief").addEventListener("click", openClientelingNote);
  document.getElementById("btn-select-all").addEventListener("click", () => {
    const look = LOOKS.find((l) => l.id === state.selectedLookId) || LOOKS[0];
    state.checkedSkus = new Set(look.items.map((i) => i.sku));
    renderStudio();
  });
  document.getElementById("btn-reset").addEventListener("click", () => {
    state.occasion = "All";
    state.climate = "Any";
    state.palette = "Any";
    state.selectedToneByLook = {
      executive: LOOKS[0].tones[0].label,
      minimal: LOOKS[1].tones[0].label,
      resort: LOOKS[2].tones[0].label
    };
    state.savedEdits = [];
    selectLook("executive");
    renderSaved();
    showToast("Studio reset to default edit.");
  });

  const modal = document.getElementById("note-modal");
  document.getElementById("btn-close-note").addEventListener("click", () => modal.classList.add("is-hidden"));
  modal.addEventListener("click", (ev) => {
    if (ev.target === modal) modal.classList.add("is-hidden");
  });
  document.getElementById("btn-copy-note").addEventListener("click", () => {
    const text = document.getElementById("note-text").textContent;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(
        () => showToast("Clienteling note copied."),
        () => showToast("Copy unavailable in this browser context.")
      );
    } else {
      showToast("Copy unavailable in this browser context.");
    }
  });

  for (const id of ["in-sessions", "in-ticket", "in-conv", "in-uplift"]) {
    document.getElementById(id).addEventListener("input", renderImpact);
  }

  renderStudio();
  renderSaved();
  renderImpact();
})();
