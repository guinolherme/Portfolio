"use strict";

(function () {
  const SVG_NS = "http://www.w3.org/2000/svg";

  const INITIAL_NODES = [
    {
      id: "hg:SUB-NE-01",
      type: "Substation",
      label: "Sobral East 138kV",
      x: 112,
      y: 92,
      props: { region: "NE-Grid-A", capacityMW: 84, minFirmware: 4.2, status: "ACTIVE" }
    },
    {
      id: "hg:CRT-5501",
      type: "ISOCert",
      label: "ISO-55001 (A)",
      x: 112,
      y: 196,
      props: { standard: "ISO-55001", status: "VALID", expires: "2027-09-30" }
    },
    {
      id: "hg:SUB-NE-02",
      type: "Substation",
      label: "Mossoro North 69kV",
      x: 112,
      y: 302,
      props: { region: "NE-Grid-B", capacityMW: 52, minFirmware: 4.2, status: "ACTIVE" }
    },
    {
      id: "hg:CRT-5502",
      type: "ISOCert",
      label: "ISO-55001 (B)",
      x: 112,
      y: 406,
      props: { standard: "ISO-55001", status: "EXPIRED", expires: "2026-11-30" }
    },
    {
      id: "hg:INV-101",
      type: "Inverter",
      label: "String Array A1",
      x: 365,
      y: 92,
      props: { model: "HG-X450", status: "ACTIVE", thermalDeltaC: 11, firmware: 4.4 }
    },
    {
      id: "hg:INV-104",
      type: "Inverter",
      label: "String Array B4",
      x: 365,
      y: 230,
      props: { model: "HG-X450", status: "ACTIVE", thermalDeltaC: 24, firmware: 4.3 }
    },
    {
      id: "hg:INV-209",
      type: "Inverter",
      label: "Central Block C2",
      x: 365,
      y: 368,
      props: { model: "HG-C900", status: "ACTIVE", thermalDeltaC: 13, firmware: 3.9 }
    },
    {
      id: "hg:FRT-881",
      type: "FreightBatch",
      label: "Lot Pecem #881",
      x: 615,
      y: 92,
      props: { carrier: "SolVia Rail", units: 18, status: "DELIVERED", eta: "2026-12-08" }
    },
    {
      id: "hg:FRT-884",
      type: "FreightBatch",
      label: "Lot Suape #884",
      x: 615,
      y: 230,
      props: { carrier: "Duna Freight", units: 12, status: "DELIVERED", eta: "2026-12-16" }
    },
    {
      id: "hg:FRT-889",
      type: "FreightBatch",
      label: "Lot Natal #889",
      x: 615,
      y: 368,
      props: { carrier: "SolVia Rail", units: 10, status: "DELIVERED", eta: "2026-12-12" }
    },
    {
      id: "hg:INS-401",
      type: "Inspection",
      label: "Thermal Gate #401",
      x: 855,
      y: 92,
      props: { inspector: "Lab-Cert-02", passed: true, recorded: "2026-12-09" }
    },
    {
      id: "hg:INS-409",
      type: "Inspection",
      label: "Thermal Gate #409",
      x: 855,
      y: 230,
      props: { inspector: "Lab-Cert-05", passed: false, recorded: "2026-12-17" }
    },
    {
      id: "hg:INS-412",
      type: "Inspection",
      label: "Thermal Gate #412",
      x: 855,
      y: 368,
      props: { inspector: "Lab-Cert-01", passed: true, recorded: "2026-12-13" }
    }
  ];

  const INITIAL_EDGES = [
    { id: "e1", source: "hg:INV-101", target: "hg:SUB-NE-01", predicate: "hg:feedsSubstation" },
    { id: "e2", source: "hg:INV-104", target: "hg:SUB-NE-01", predicate: "hg:feedsSubstation" },
    { id: "e3", source: "hg:INV-209", target: "hg:SUB-NE-02", predicate: "hg:feedsSubstation" },
    { id: "e4", source: "hg:INV-101", target: "hg:FRT-881", predicate: "hg:suppliedBy" },
    { id: "e5", source: "hg:INV-104", target: "hg:FRT-884", predicate: "hg:suppliedBy" },
    { id: "e10", source: "hg:INV-209", target: "hg:FRT-889", predicate: "hg:suppliedBy" },
    { id: "e6", source: "hg:FRT-881", target: "hg:INS-401", predicate: "hg:hasInspection" },
    { id: "e7", source: "hg:FRT-884", target: "hg:INS-409", predicate: "hg:hasInspection" },
    { id: "e11", source: "hg:FRT-889", target: "hg:INS-412", predicate: "hg:hasInspection" },
    { id: "e8", source: "hg:SUB-NE-01", target: "hg:CRT-5501", predicate: "hg:holdsCert" },
    { id: "e9", source: "hg:SUB-NE-02", target: "hg:CRT-5502", predicate: "hg:holdsCert" }
  ];

  const SHAPES = [
    {
      id: "sh:InverterThermalShape",
      short: "Thermal <= 18 C",
      desc: "Active inverters must stay at or below 18 C thermal delta.",
      turtle: [
        "@prefix sh: <http://www.w3.org/ns/shacl#> .",
        "@prefix hg: <https://helios.example/grid#> .",
        "",
        "hg:InverterThermalShape a sh:NodeShape ;",
        "  sh:targetClass hg:Inverter ;",
        "  sh:property [",
        "    sh:path hg:thermalDeltaC ;",
        "    sh:maxInclusive 18 ;",
        "    sh:severity sh:Violation ;",
        "    sh:message \"Thermal delta exceeds 18 C limit.\"",
        "  ] ."
      ].join("\n"),
      evaluate(nodes) {
        const hits = [];
        for (const n of nodes) {
          if (n.type === "Inverter" && n.props.status === "ACTIVE" && n.props.thermalDeltaC > 18) {
            hits.push({
              key: "thermal:" + n.id,
              shapeId: this.id,
              focusNode: n.id,
              edgeId: null,
              severity: "sh:Violation",
              path: "hg:thermalDeltaC",
              value: n.props.thermalDeltaC + " C",
              message: "Active inverter reports " + n.props.thermalDeltaC + " C delta (max 18 C). Derate and rebalance coolant loop.",
              fixLabel: "Apply Derate & Cooling Patch (14 C)",
              applyFix(state) {
                const target = state.nodes.find((item) => item.id === n.id);
                if (target) {
                  target.props.thermalDeltaC = 14;
                }
                return "Derated " + n.id + " thermal delta from 24 C to 14 C.";
              }
            });
          }
        }
        return hits;
      }
    },
    {
      id: "sh:CertExpiryShape",
      short: "Valid ISO-55001",
      desc: "Each substation must link to an active VALID ISO certificate.",
      turtle: [
        "hg:CertExpiryShape a sh:NodeShape ;",
        "  sh:targetClass hg:Substation ;",
        "  sh:property [",
        "    sh:path ( hg:holdsCert hg:status ) ;",
        "    sh:hasValue \"VALID\" ;",
        "    sh:minCount 1 ;",
        "    sh:severity sh:Violation ;",
        "    sh:message \"Substation certificate is expired.\"",
        "  ] ."
      ].join("\n"),
      evaluate(nodes, edges) {
        const hits = [];
        const byId = new Map(nodes.map((n) => [n.id, n]));
        for (const n of nodes) {
          if (n.type !== "Substation") continue;
          const certEdge = edges.find((e) => e.source === n.id && e.predicate === "hg:holdsCert");
          const cert = certEdge ? byId.get(certEdge.target) : null;
          if (!cert || cert.props.status !== "VALID") {
            hits.push({
              key: "cert:" + n.id,
              shapeId: this.id,
              focusNode: n.id,
              relatedNode: cert ? cert.id : null,
              edgeId: certEdge ? certEdge.id : null,
              severity: "sh:Violation",
              path: "hg:holdsCert / hg:status",
              value: cert ? cert.props.status : "MISSING",
              message: "Linked certificate " + (cert ? cert.id : "none") + " is not VALID (expired " + (cert ? cert.props.expires : "n/a") + ").",
              fixLabel: "Renew & Attest ISO-55001 (2027-11-30)",
              applyFix(state) {
                const c = cert ? state.nodes.find((item) => item.id === cert.id) : null;
                if (c) {
                  c.props.status = "VALID";
                  c.props.expires = "2027-11-30";
                }
                return "Renewed " + (c ? c.id : "certificate") + " for " + n.id + " through 2027-11-30.";
              }
            });
          }
        }
        return hits;
      }
    },
    {
      id: "sh:FreightCustodyShape",
      short: "Passed Gate Check",
      desc: "Delivered freight batches require a passed thermal inspection.",
      turtle: [
        "hg:FreightCustodyShape a sh:NodeShape ;",
        "  sh:targetClass hg:FreightBatch ;",
        "  sh:property [",
        "    sh:path ( hg:hasInspection hg:passed ) ;",
        "    sh:hasValue true ;",
        "    sh:severity sh:Violation ;",
        "    sh:message \"Delivered lot lacks passed check.\"",
        "  ] ."
      ].join("\n"),
      evaluate(nodes, edges) {
        const hits = [];
        const byId = new Map(nodes.map((n) => [n.id, n]));
        for (const n of nodes) {
          if (n.type !== "FreightBatch" || n.props.status !== "DELIVERED") continue;
          const insEdge = edges.find((e) => e.source === n.id && e.predicate === "hg:hasInspection");
          const ins = insEdge ? byId.get(insEdge.target) : null;
          if (!ins || ins.props.passed !== true) {
            hits.push({
              key: "freight:" + n.id,
              shapeId: this.id,
              focusNode: n.id,
              relatedNode: ins ? ins.id : null,
              edgeId: insEdge ? insEdge.id : null,
              severity: "sh:Violation",
              path: "hg:hasInspection / hg:passed",
              value: ins ? String(ins.props.passed) : "MISSING",
              message: "Delivered batch " + n.id + " points to failed gate check " + (ins ? ins.id : "none") + ". Release hold only after re-test.",
              fixLabel: "Record Re-Inspection Pass (passed = true)",
              applyFix(state) {
                const targetIns = ins ? state.nodes.find((item) => item.id === ins.id) : null;
                if (targetIns) {
                  targetIns.props.passed = true;
                  targetIns.props.recorded = "2026-12-22";
                }
                return "Recorded verified re-inspection pass on " + (targetIns ? targetIns.id : "gate") + " for " + n.id + ".";
              }
            });
          }
        }
        return hits;
      }
    },
    {
      id: "sh:FirmwareParityShape",
      short: "Firmware >= 4.2",
      desc: "Connected inverters must meet substation minFirmware baseline.",
      turtle: [
        "hg:FirmwareParityShape a sh:NodeShape ;",
        "  sh:targetClass hg:Inverter ;",
        "  sh:property [",
        "    sh:path hg:firmware ;",
        "    sh:minInclusive 4.2 ;",
        "    sh:severity sh:Violation ;",
        "    sh:message \"Firmware trails substation baseline.\"",
        "  ] ."
      ].join("\n"),
      evaluate(nodes, edges) {
        const hits = [];
        const byId = new Map(nodes.map((n) => [n.id, n]));
        for (const n of nodes) {
          if (n.type !== "Inverter") continue;
          const subEdge = edges.find((e) => e.source === n.id && e.predicate === "hg:feedsSubstation");
          const sub = subEdge ? byId.get(subEdge.target) : null;
          const minFw = sub ? sub.props.minFirmware : 4.2;
          if (n.props.firmware < minFw) {
            hits.push({
              key: "fw:" + n.id,
              shapeId: this.id,
              focusNode: n.id,
              edgeId: subEdge ? subEdge.id : null,
              severity: "sh:Violation",
              path: "hg:firmware",
              value: "v" + n.props.firmware,
              message: "Inverter runs firmware v" + n.props.firmware + " while " + (sub ? sub.id : "grid") + " requires >= v" + minFw + ".",
              fixLabel: "Roll Out Signed Firmware v4.4",
              applyFix(state) {
                const target = state.nodes.find((item) => item.id === n.id);
                if (target) {
                  const prev = target.props.firmware;
                  target.props.firmware = 4.4;
                  return "Upgraded " + n.id + " firmware from v" + prev + " to v4.4.";
                }
                return "Updated firmware.";
              }
            });
          }
        }
        return hits;
      }
    }
  ];

  const ENTITY_TYPES = ["All", "Substation", "Inverter", "FreightBatch", "Inspection", "ISOCert"];

  function cloneData(val) {
    return JSON.parse(JSON.stringify(val));
  }

  function clearEl(el) {
    while (el.firstChild) {
      el.removeChild(el.firstChild);
    }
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
    if (text !== undefined && text !== null) {
      el.textContent = String(text);
    }
    return el;
  }

  function svgEl(tag, attrs, text) {
    const el = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        el.setAttribute(k, String(v));
      }
    }
    if (text !== undefined && text !== null) {
      el.textContent = String(text);
    }
    return el;
  }

  function nowTime() {
    return new Date().toLocaleTimeString("en-GB", { hour12: false });
  }

  const state = {
    nodes: cloneData(INITIAL_NODES),
    edges: cloneData(INITIAL_EDGES),
    enabledShapes: new Set(SHAPES.map((s) => s.id)),
    selectedShapeId: SHAPES[0].id,
    selectedNodeId: "hg:INV-104",
    selectedEdgeId: null,
    activeType: "All",
    activeTab: "violations",
    violations: [],
    auditLog: [
      { time: "09:00:00", action: "Loaded synthetic Helios Grid Logistics graph (13 entities, 11 predicates)." }
    ],
    lastValidated: nowTime()
  };

  let toastTimer = null;
  function showToast(msg) {
    const el = document.getElementById("toast");
    el.textContent = msg;
    el.classList.remove("is-hidden");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add("is-hidden"), 2600);
  }

  function evaluateGraph(flash) {
    const allHits = [];
    for (const shape of SHAPES) {
      if (!state.enabledShapes.has(shape.id)) continue;
      const hits = shape.evaluate(state.nodes, state.edges);
      for (const hit of hits) allHits.push(hit);
    }
    state.violations = allHits;
    state.lastValidated = nowTime();
    if (flash) {
      const wrap = document.getElementById("svg-wrap");
      wrap.classList.remove("is-flashing");
      void wrap.offsetWidth;
      wrap.classList.add("is-flashing");
      setTimeout(() => wrap.classList.remove("is-flashing"), 420);
    }
    renderAll();
  }

  function violationsForNode(nodeId) {
    return state.violations.filter((v) => v.focusNode === nodeId || v.relatedNode === nodeId);
  }

  function renderHeader() {
    const total = state.nodes.length;
    const violatedNodes = new Set();
    for (const v of state.violations) {
      violatedNodes.add(v.focusNode);
      if (v.relatedNode) violatedNodes.add(v.relatedNode);
    }
    const pct = total === 0 ? 100 : Math.round(((total - violatedNodes.size) / total) * 100);
    const readout = document.getElementById("score-readout");
    document.getElementById("score-value").textContent = pct + "%";
    document.getElementById("score-meta").textContent =
      state.violations.length === 0
        ? "All active shapes conform"
        : state.violations.length + " open violation" + (state.violations.length === 1 ? "" : "s");
    readout.classList.toggle("is-clean", state.violations.length === 0);
    document.getElementById("last-validated").textContent = "Evaluated: " + state.lastValidated;
    document.getElementById("graph-stats").textContent =
      state.nodes.length + " nodes - " + state.edges.length + " RDF predicates - " + state.enabledShapes.size + " active shapes";
  }

  function renderRules() {
    const container = document.getElementById("rules-list");
    clearEl(container);
    document.getElementById("rules-count").textContent = state.enabledShapes.size + " active";

    for (const shape of SHAPES) {
      const enabled = state.enabledShapes.has(shape.id);
      const count = state.violations.filter((v) => v.shapeId === shape.id).length;
      const card = h("div", {
        className:
          "rule-item" +
          (state.selectedShapeId === shape.id ? " is-selected" : "") +
          (!enabled ? " is-disabled" : "")
      });
      card.addEventListener("click", (ev) => {
        if (ev.target && ev.target.tagName === "INPUT") return;
        state.selectedShapeId = shape.id;
        renderRules();
      });

      const top = h("div", { className: "rule-top" });
      const label = h("label", { className: "rule-label" });
      const cb = h("input", { type: "checkbox", checked: enabled, "aria-label": "Toggle " + shape.id });
      cb.addEventListener("change", () => {
        if (cb.checked) state.enabledShapes.add(shape.id);
        else state.enabledShapes.delete(shape.id);
        state.selectedShapeId = shape.id;
        evaluateGraph(true);
      });
      label.appendChild(cb);
      label.appendChild(document.createTextNode(shape.id.replace("sh:", "")));

      const badge = h(
        "span",
        { className: "rule-badge " + (!enabled ? "" : count > 0 ? "is-err" : "is-ok") },
        !enabled ? "OFF" : count > 0 ? count + " ERR" : "PASS"
      );

      top.appendChild(label);
      top.appendChild(badge);
      card.appendChild(top);
      card.appendChild(h("p", { className: "rule-desc" }, shape.desc));
      container.appendChild(card);
    }

    const activeShape = SHAPES.find((s) => s.id === state.selectedShapeId) || SHAPES[0];
    document.getElementById("selected-shape-tag").textContent = activeShape.short;
    document.getElementById("shape-turtle").textContent = activeShape.turtle;
  }

  function renderTypeFilters() {
    const container = document.getElementById("type-filters");
    clearEl(container);
    for (const typeName of ENTITY_TYPES) {
      const btn = h(
        "button",
        {
          type: "button",
          className: "pill-btn" + (state.activeType === typeName ? " is-active" : "")
        },
        typeName
      );
      btn.addEventListener("click", () => {
        state.activeType = typeName;
        renderTypeFilters();
        renderGraph();
      });
      container.appendChild(btn);
    }
  }

  function renderGraph() {
    const svg = document.getElementById("graph-svg");
    clearEl(svg);

    const defs = svgEl("defs");
    const markerSpecs = [
      { id: "arrow-std", color: "#9ca3af" },
      { id: "arrow-err", color: "#c2410c" },
      { id: "arrow-sel", color: "#1d4ed8" }
    ];
    for (const m of markerSpecs) {
      const marker = svgEl("marker", {
        id: m.id,
        viewBox: "0 0 10 10",
        refX: "8",
        refY: "5",
        markerWidth: "6",
        markerHeight: "6",
        orient: "auto-start-reverse"
      });
      marker.appendChild(svgEl("path", { d: "M 0 1 L 10 5 L 0 9 z", fill: m.color }));
      defs.appendChild(marker);
    }
    svg.appendChild(defs);

    const byId = new Map(state.nodes.map((n) => [n.id, n]));
    const violatedEdges = new Set(state.violations.map((v) => v.edgeId).filter(Boolean));
    const nodeW = 140;
    const nodeH = 58;

    const edgeLayer = svgEl("g");
    const nodeLayer = svgEl("g");

    for (const edge of state.edges) {
      const src = byId.get(edge.source);
      const dst = byId.get(edge.target);
      if (!src || !dst) continue;

      const isViol = violatedEdges.has(edge.id);
      const isSel = state.selectedEdgeId === edge.id;
      const matchesFilter =
        state.activeType === "All" || src.type === state.activeType || dst.type === state.activeType;

      const dx = dst.x - src.x;
      const dy = dst.y - src.y;
      const dist = Math.hypot(dx, dy) || 1;
      const padSrc = Math.abs(dx) > Math.abs(dy) ? nodeW / 2 + 2 : nodeH / 2 + 2;
      const padDst = Math.abs(dx) > Math.abs(dy) ? nodeW / 2 + 6 : nodeH / 2 + 6;
      const x1 = src.x + (dx / dist) * padSrc;
      const y1 = src.y + (dy / dist) * padSrc;
      const x2 = dst.x - (dx / dist) * padDst;
      const y2 = dst.y - (dy / dist) * padDst;

      const cls =
        "graph-edge" +
        (isViol ? " is-violation" : "") +
        (isSel ? " is-selected" : "") +
        (!matchesFilter ? " is-dimmed" : "");

      const line = svgEl("line", {
        x1: x1.toFixed(1),
        y1: y1.toFixed(1),
        x2: x2.toFixed(1),
        y2: y2.toFixed(1),
        class: cls,
        "marker-end": isSel ? "url(#arrow-sel)" : isViol ? "url(#arrow-err)" : "url(#arrow-std)"
      });
      line.addEventListener("click", () => {
        state.selectedEdgeId = edge.id;
        state.selectedNodeId = edge.source;
        renderGraph();
        renderInspector();
      });
      edgeLayer.appendChild(line);

      const mx = (x1 + x2) / 2;
      const my = (y1 + y2) / 2 - 7;
      const isVertical = Math.abs(dx) < 10;
      const lbl = svgEl(
        "text",
        {
          x: (isVertical ? mx + 40 : mx).toFixed(1),
          y: (isVertical ? my + 9 : my).toFixed(1),
          class: "edge-label" + (!matchesFilter ? " is-dimmed" : "")
        },
        edge.predicate.replace("hg:", "")
      );
      edgeLayer.appendChild(lbl);
    }

    for (const node of state.nodes) {
      const hits = violationsForNode(node.id);
      const isViol = hits.length > 0;
      const isSel = state.selectedNodeId === node.id;
      const dimmed = state.activeType !== "All" && node.type !== state.activeType;

      const g = svgEl("g", {
        class:
          "graph-node" +
          (isViol ? " is-violation" : "") +
          (isSel ? " is-selected" : "") +
          (dimmed ? " is-dimmed" : ""),
        transform: "translate(" + node.x + "," + node.y + ")"
      });
      g.addEventListener("click", () => {
        state.selectedNodeId = node.id;
        state.selectedEdgeId = null;
        renderGraph();
        renderInspector();
      });

      const rx = node.type === "FreightBatch" ? 14 : node.type === "ISOCert" ? 8 : 2;
      g.appendChild(
        svgEl("rect", {
          class: "node-ring",
          x: -(nodeW / 2) - 5,
          y: -(nodeH / 2) - 5,
          width: nodeW + 10,
          height: nodeH + 10,
          rx: rx + 2
        })
      );
      g.appendChild(
        svgEl("rect", {
          class: "node-shell",
          x: -(nodeW / 2),
          y: -(nodeH / 2),
          width: nodeW,
          height: nodeH,
          rx: rx
        })
      );

      g.appendChild(svgEl("text", { class: "node-type", x: 0, y: -14 }, node.type));
      g.appendChild(svgEl("text", { class: "node-iri", x: 0, y: 3 }, node.id));
      g.appendChild(svgEl("text", { class: "node-cap", x: 0, y: 18 }, node.label));

      const bx = nodeW / 2 - 4;
      const by = -(nodeH / 2) + 4;
      g.appendChild(
        svgEl("circle", {
          class: "node-badge-circle" + (isViol ? "" : " is-ok"),
          cx: bx,
          cy: by,
          r: 8.5
        })
      );
      g.appendChild(
        svgEl("text", { class: "node-badge-text", x: bx, y: by }, isViol ? String(hits.length) : "OK")
      );

      nodeLayer.appendChild(g);
    }

    svg.appendChild(edgeLayer);
    svg.appendChild(nodeLayer);
  }

  function renderLedger() {
    document.getElementById("tab-violations-count").textContent = String(state.violations.length);
    document.getElementById("tab-triples-count").textContent = String(state.edges.length);
    document.getElementById("tab-audit-count").textContent = String(state.auditLog.length);

    document.getElementById("tab-violations").classList.toggle("is-active", state.activeTab === "violations");
    document.getElementById("tab-triples").classList.toggle("is-active", state.activeTab === "triples");
    document.getElementById("tab-audit").classList.toggle("is-active", state.activeTab === "audit");

    const body = document.getElementById("ledger-body");
    clearEl(body);

    if (state.activeTab === "violations") {
      if (state.violations.length === 0) {
        body.appendChild(h("div", { className: "empty-state" }, "sh:conforms true - zero open SHACL violations."));
        return;
      }
      const tbl = h("table", { className: "data-table" });
      const thead = h("thead");
      const hr = h("tr");
      for (const col of ["Focus Node", "Shape", "Observed", "Message"]) {
        hr.appendChild(h("th", null, col));
      }
      thead.appendChild(hr);
      tbl.appendChild(thead);

      const tbody = h("tbody");
      for (const v of state.violations) {
        const tr = h("tr", { className: "is-clickable" });
        tr.addEventListener("click", () => {
          state.selectedNodeId = v.focusNode;
          state.selectedEdgeId = v.edgeId || null;
          state.selectedShapeId = v.shapeId;
          renderRules();
          renderGraph();
          renderInspector();
        });
        tr.appendChild(h("td", { className: "mono" }, v.focusNode));
        tr.appendChild(h("td", { className: "mono" }, v.shapeId.replace("sh:", "")));
        tr.appendChild(h("td", { className: "mono" }, v.value));
        tr.appendChild(h("td", null, v.message));
        tbody.appendChild(tr);
      }
      tbl.appendChild(tbody);
      body.appendChild(tbl);
      return;
    }

    if (state.activeTab === "triples") {
      const tbl = h("table", { className: "data-table" });
      const thead = h("thead");
      const hr = h("tr");
      for (const col of ["Subject", "Predicate", "Object"]) hr.appendChild(h("th", null, col));
      thead.appendChild(hr);
      tbl.appendChild(thead);

      const tbody = h("tbody");
      for (const e of state.edges) {
        const tr = h("tr", { className: "is-clickable" });
        tr.addEventListener("click", () => {
          state.selectedNodeId = e.source;
          state.selectedEdgeId = e.id;
          renderGraph();
          renderInspector();
        });
        tr.appendChild(h("td", { className: "mono" }, e.source));
        tr.appendChild(h("td", { className: "mono" }, e.predicate));
        tr.appendChild(h("td", { className: "mono" }, e.target));
        tbody.appendChild(tr);
      }
      tbl.appendChild(tbody);
      body.appendChild(tbl);
      return;
    }

    const tbl = h("table", { className: "data-table" });
    const thead = h("thead");
    const hr = h("tr");
    for (const col of ["Time", "Event"]) hr.appendChild(h("th", null, col));
    thead.appendChild(hr);
    tbl.appendChild(thead);

    const tbody = h("tbody");
    for (const entry of state.auditLog) {
      const tr = h("tr");
      tr.appendChild(h("td", { className: "mono" }, entry.time));
      tr.appendChild(h("td", null, entry.action));
      tbody.appendChild(tr);
    }
    tbl.appendChild(tbody);
    body.appendChild(tbl);
  }

  function renderInspector() {
    const content = document.getElementById("inspector-content");
    const statusBadge = document.getElementById("inspector-status");
    clearEl(content);

    const node = state.nodes.find((n) => n.id === state.selectedNodeId) || state.nodes[0];
    if (!node) return;

    const hits = violationsForNode(node.id);
    statusBadge.textContent = hits.length > 0 ? hits.length + " Violation" : "Compliant";
    statusBadge.className = "status-badge " + (hits.length > 0 ? "is-err" : "is-ok");

    const head = h("div", { className: "entity-head" });
    head.appendChild(h("p", { className: "entity-iri" }, node.id));
    head.appendChild(h("p", { className: "entity-name" }, node.label));
    head.appendChild(h("span", { className: "entity-kind" }, "rdf:type hg:" + node.type));
    content.appendChild(head);

    content.appendChild(h("h3", { className: "sub-head" }, "Properties"));
    const kv = h("table", { className: "kv-table" });
    for (const [k, v] of Object.entries(node.props)) {
      const tr = h("tr");
      tr.appendChild(h("td", { className: "kv-key" }, "hg:" + k));
      tr.appendChild(h("td", { className: "kv-val" }, String(v)));
      kv.appendChild(tr);
    }
    content.appendChild(kv);

    content.appendChild(h("h3", { className: "sub-head" }, "SHACL Findings"));
    if (hits.length === 0) {
      content.appendChild(
        h("div", { className: "ok-card" }, "No violations attached to this node under currently enabled shapes.")
      );
    } else {
      for (const v of hits) {
        const card = h("div", { className: "violation-card" });
        card.appendChild(h("div", { className: "violation-shape" }, v.shapeId + " (" + v.severity + ")"));
        card.appendChild(h("p", { className: "violation-msg" }, v.message));
        const btn = h("button", { type: "button", className: "btn btn-fix" }, v.fixLabel);
        btn.addEventListener("click", () => {
          const summary = v.applyFix(state);
          state.auditLog.unshift({ time: nowTime(), action: summary });
          evaluateGraph(true);
          showToast("Fix applied: " + v.focusNode);
        });
        card.appendChild(btn);
        content.appendChild(card);
      }
    }

    if (state.violations.length > 0) {
      const fixAll = h(
        "button",
        { type: "button", className: "btn btn-fix-all" },
        "Apply All Remediations (" + state.violations.length + ")"
      );
      fixAll.addEventListener("click", () => {
        const count = state.violations.length;
        for (const v of state.violations) {
          const summary = v.applyFix(state);
          state.auditLog.unshift({ time: nowTime(), action: summary });
        }
        evaluateGraph(true);
        showToast("Resolved " + count + " violation" + (count === 1 ? "" : "s") + ".");
      });
      content.appendChild(fixAll);
    }

    content.appendChild(h("h3", { className: "sub-head" }, "Connected Triples"));
    const links = h("div", { className: "link-list" });
    const related = state.edges.filter((e) => e.source === node.id || e.target === node.id);
    for (const e of related) {
      const outgoing = e.source === node.id;
      const peerId = outgoing ? e.target : e.source;
      const row = h("button", { type: "button", className: "link-row" });
      row.appendChild(h("span", null, (outgoing ? "OUT " : "IN  ") + e.predicate.replace("hg:", "")));
      row.appendChild(h("span", null, peerId));
      row.addEventListener("click", () => {
        state.selectedNodeId = peerId;
        state.selectedEdgeId = e.id;
        renderGraph();
        renderInspector();
      });
      links.appendChild(row);
    }
    content.appendChild(links);
  }

  function buildJsonLdReport() {
    return {
      "@context": {
        sh: "http://www.w3.org/ns/shacl#",
        hg: "https://helios.example/grid#"
      },
      "@type": "sh:ValidationReport",
      "sh:conforms": state.violations.length === 0,
      evaluatedAt: state.lastValidated,
      activeShapes: Array.from(state.enabledShapes),
      syntheticData: true,
      "sh:result": state.violations.map((v) => ({
        "@type": "sh:ValidationResult",
        "sh:resultSeverity": v.severity,
        "sh:focusNode": v.focusNode,
        "sh:resultPath": v.path,
        "sh:sourceShape": v.shapeId,
        "sh:resultMessage": v.message
      }))
    };
  }

  function renderAll() {
    renderHeader();
    renderRules();
    renderTypeFilters();
    renderGraph();
    renderLedger();
    renderInspector();
  }

  document.getElementById("btn-validate").addEventListener("click", () => {
    state.auditLog.unshift({
      time: nowTime(),
      action: "Manual SHACL pass executed (" + state.enabledShapes.size + " shapes)."
    });
    evaluateGraph(true);
    showToast("SHACL validation complete.");
  });

  document.getElementById("btn-reset").addEventListener("click", () => {
    state.nodes = cloneData(INITIAL_NODES);
    state.edges = cloneData(INITIAL_EDGES);
    state.enabledShapes = new Set(SHAPES.map((s) => s.id));
    state.selectedNodeId = "hg:INV-104";
    state.selectedEdgeId = null;
    state.activeType = "All";
    state.auditLog = [{ time: nowTime(), action: "Reset graph to baseline synthetic state." }];
    evaluateGraph(true);
    showToast("Graph reset to baseline.");
  });

  document.getElementById("tab-violations").addEventListener("click", () => {
    state.activeTab = "violations";
    renderLedger();
  });
  document.getElementById("tab-triples").addEventListener("click", () => {
    state.activeTab = "triples";
    renderLedger();
  });
  document.getElementById("tab-audit").addEventListener("click", () => {
    state.activeTab = "audit";
    renderLedger();
  });

  const modal = document.getElementById("export-modal");
  document.getElementById("btn-export").addEventListener("click", () => {
    document.getElementById("export-json").textContent = JSON.stringify(buildJsonLdReport(), null, 2);
    modal.classList.remove("is-hidden");
  });
  document.getElementById("btn-close-modal").addEventListener("click", () => {
    modal.classList.add("is-hidden");
  });
  modal.addEventListener("click", (ev) => {
    if (ev.target === modal) modal.classList.add("is-hidden");
  });
  document.getElementById("btn-copy-json").addEventListener("click", () => {
    const text = document.getElementById("export-json").textContent;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(
        () => showToast("JSON-LD report copied."),
        () => showToast("Copy unavailable in this browser context.")
      );
    } else {
      showToast("Copy unavailable in this browser context.");
    }
  });

  evaluateGraph(false);
})();
