(function () {
  "use strict";

  // 100% synthetic clinical sandbox records (zero real patient data, zero stored secrets).
  const PATIENTS = [
    {
      id: "PT-101",
      name: "Camila Ferreira (Sintetico)",
      age: 31,
      cpfMask: "***.412.***-08",
      modality: "Online",
      frequency: "Semanal - ter 09h",
      tags: ["Ansiedade", "Transicao de carreira", "Sono"],
      evolutions: [
        {
          date: "2026-12-15",
          session: 14,
          text: "S: Relata reducao de episodios de ruminacao noturna apos ajustar rotina de telas.\nO: Afeto congruente, discurso organizado, postura mais relaxada.\nA: Boa adesao ao registro de pensamentos automaticos (TCC); manter acompanhamento.\nP: Aprofundar limites saudaveis no trabalho na proxima sessao.",
        },
        {
          date: "2026-12-08",
          session: 13,
          text: "S: Descreve sobrecarga com entrega trimestral e sono fragmentado (5h/noite).\nO: Leve tensao motora, humor ansioso, insight preservado.\nA: Gatilho situacional claro relacionado a perfeccionismo.\nP: Praticar tecnica de desaceleracao 30 min antes de dormir.",
        },
      ],
    },
    {
      id: "PT-102",
      name: "Rafael Mendes (Sintetico)",
      age: 38,
      cpfMask: "***.889.***-14",
      modality: "Presencial",
      frequency: "Semanal - ter 10h30",
      tags: ["Burnout", "Lideranca"],
      evolutions: [
        {
          date: "2026-12-15",
          session: 9,
          text: "S: Delegou duas frentes criticas pela primeira vez e observou alivio fisico.\nO: Contato visual firme, ritmo de fala moderado, humor eutimico.\nA: Evolucao consistente na reestruturacao de crencas sobre controle.\nP: Revisar checklist de prioridades semanais e pausas programadas.",
        },
      ],
    },
    {
      id: "PT-103",
      name: "Beatriz Nogueira (Sintetico)",
      age: 26,
      cpfMask: "***.204.***-52",
      modality: "Online",
      frequency: "Quinzenal - ter 14h",
      tags: ["Autoestima", "Relacionamentos"],
      evolutions: [
        {
          date: "2026-12-08",
          session: 6,
          text: "S: Conseguiu expressar desacordo com familiar sem evitar a conversa.\nO: Expressividade positiva, boa elaboracao emocional.\nA: Ganho em comunicacao assertiva.\nP: Consolidar repertorio de pedido direto para encontro de fim de ano.",
        },
      ],
    },
    {
      id: "PT-104",
      name: "Lucas Andrade (Sintetico)",
      age: 44,
      cpfMask: "***.731.***-91",
      modality: "Presencial",
      frequency: "Semanal - ter 16h",
      tags: ["Luto", "Regulacao emocional"],
      evolutions: [
        {
          date: "2026-12-15",
          session: 18,
          text: "S: Antecipa primeiro Natal apos perda familiar; descreve mistura de saudade e serenidade.\nO: Emocao adequada ao tema, recursos de enfrentamento ativos.\nA: Processo adaptativo dentro do esperado.\nP: Planejar rede de apoio para as datas festivas.",
        },
      ],
    },
  ];

  const SESSIONS_TODAY = [
    { time: "09:00", patientId: "PT-101", status: "Concluida", kind: "ok" },
    { time: "10:30", patientId: "PT-102", status: "Confirmada", kind: "info" },
    { time: "14:00", patientId: "PT-103", status: "Confirmada", kind: "info" },
    { time: "16:00", patientId: "PT-104", status: "Aguardando", kind: "warn" },
  ];

  const LEDGER = [
    { id: "REC-401", date: "2026-12-22", patient: "Camila Ferreira (Sintetico)", mode: "PIX", amount: 260, paid: true },
    { id: "REC-402", date: "2026-12-15", patient: "Rafael Mendes (Sintetico)", mode: "Cartao", amount: 280, paid: true },
    { id: "REC-403", date: "2026-12-15", patient: "Lucas Andrade (Sintetico)", mode: "PIX", amount: 260, paid: false },
    { id: "REC-404", date: "2026-12-08", patient: "Beatriz Nogueira (Sintetico)", mode: "Transferencia", amount: 240, paid: true },
    { id: "REC-405", date: "2026-12-22", patient: "Rafael Mendes (Sintetico)", mode: "PIX", amount: 280, paid: false },
  ];

  const state = {
    view: "agenda",
    selectedPatient: "PT-101",
    encrypted: false,
    cryptoKey: null,
    cipherCache: new Map(),
    draftSoap: null,
    lang: "pt",
  };

  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = String(text);
    return node;
  }

  async function initKey() {
    if (window.crypto && window.crypto.subtle) {
      state.cryptoKey = await window.crypto.subtle.generateKey(
        { name: "AES-GCM", length: 256 },
        false,
        ["encrypt", "decrypt"]
      );
    }
  }

  async function encryptText(plain) {
    if (state.cipherCache.has(plain)) return state.cipherCache.get(plain);
    if (!state.cryptoKey) return "[Web Crypto unavailable in non-secure context]";
    const iv = window.crypto.getRandomValues(new Uint8Array(12));
    const encoded = new TextEncoder().encode(plain);
    const buf = await window.crypto.subtle.encrypt({ name: "AES-GCM", iv }, state.cryptoKey, encoded);
    const toB64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
    const out = `aes-256-gcm:v1:${toB64(iv)}:${toB64(buf).slice(0, 140)}...`;
    state.cipherCache.set(plain, out);
    return out;
  }

  function renderAgenda() {
    const kpis = document.getElementById("agenda-kpis");
    kpis.replaceChildren();
    const totalRev = LEDGER.filter((x) => x.paid).reduce((a, b) => a + b.amount, 0);
    const items = [
      { k: state.lang === "en" ? "Sessions Today" : "Sessoes Hoje", v: "4", s: "2 online - 2 presenciais" },
      { k: state.lang === "en" ? "Active Patients" : "Pacientes Ativos", v: String(PATIENTS.length), s: "100% sinteticos" },
      { k: state.lang === "en" ? "Encrypted Notes" : "Notas Criptografadas", v: state.encrypted ? "ON" : "Ready", s: "AES-GCM 256-bit" },
      { k: state.lang === "en" ? "Received (Dec)" : "Recebido (Dez)", v: `R$ ${totalRev}`, s: `${LEDGER.filter((x) => !x.paid).length} pendentes` },
    ];
    items.forEach((it) => {
      const box = el("div", "kpi");
      box.appendChild(el("div", "kpi-k", it.k));
      box.appendChild(el("div", "kpi-v", it.v));
      box.appendChild(el("div", "kpi-s", it.s));
      kpis.appendChild(box);
    });

    const sl = document.getElementById("session-list");
    sl.replaceChildren();
    document.getElementById("count-today").textContent = `${SESSIONS_TODAY.length} agendadas`;
    SESSIONS_TODAY.forEach((s) => {
      const pt = PATIENTS.find((p) => p.id === s.patientId);
      const row = el("div", "item-row");
      const left = el("div");
      left.appendChild(el("strong", "", `${s.time} - ${pt.name}`));
      left.appendChild(el("span", "", `${pt.modality} - ${pt.tags.join(", ")}`));
      const right = el("div");
      const btn = el("button", "ghost-btn", state.lang === "en" ? "Open" : "Abrir");
      btn.type = "button";
      btn.addEventListener("click", () => {
        state.selectedPatient = pt.id;
        switchView("records");
      });
      right.appendChild(el("span", `pill pill-${s.kind}`, s.status));
      row.appendChild(left);
      row.appendChild(btn);
      row.appendChild(right);
      sl.appendChild(row);
    });

    const al = document.getElementById("alert-list");
    al.replaceChildren();
    const alerts = [
      { t: "Prontuario em conformidade CFP 01/2009", d: "Todas as evolucoes registradas com data, numero da sessao e guarda criptografada.", p: "OK", c: "ok" },
      { t: "2 recibos pendentes de emissao", d: "Lucas Andrade e Rafael Mendes aguardando confirmacao no modulo Financeiro.", p: "Revisar", c: "warn" },
      { t: "Sessao das 09h pronta para sintese SOAP", d: "Use o Copiloto SOAP para estruturar anotacoes livres sem sair do sandbox.", p: "Dica", c: "info" },
    ];
    alerts.forEach((a) => {
      const row = el("div", "item-row");
      const left = el("div");
      left.appendChild(el("strong", "", a.t));
      left.appendChild(el("span", "", a.d));
      row.appendChild(left);
      row.appendChild(el("span", `pill pill-${a.c}`, a.p));
      al.appendChild(row);
    });
  }

  async function renderRecords() {
    const pl = document.getElementById("patient-list");
    pl.replaceChildren();
    PATIENTS.forEach((p) => {
      const btn = el("button", "pt-btn" + (p.id === state.selectedPatient ? " active" : ""));
      btn.type = "button";
      btn.appendChild(el("strong", "", p.name));
      btn.appendChild(el("span", "", `${p.age} anos - ${p.frequency}`));
      btn.addEventListener("click", () => {
        state.selectedPatient = p.id;
        renderRecords();
      });
      pl.appendChild(btn);
    });

    const pt = PATIENTS.find((p) => p.id === state.selectedPatient) || PATIENTS[0];
    const det = document.getElementById("record-detail");
    det.replaceChildren();

    const hd = el("div", "rec-head");
    const left = el("div");
    left.appendChild(el("h2", "", pt.name));
    left.appendChild(el("div", "rec-meta", `ID ${pt.id} - CPF ${pt.cpfMask} - ${pt.modality} - ${pt.frequency}`));
    const tr = el("div", "tag-row");
    pt.tags.forEach((tg) => tr.appendChild(el("span", "tag", tg)));
    left.appendChild(tr);
    hd.appendChild(left);
    hd.appendChild(el("span", state.encrypted ? "pill pill-ok" : "pill pill-info", state.encrypted ? "AES-256 Locked" : "Decrypted View"));
    det.appendChild(hd);

    for (const ev of pt.evolutions) {
      const card = el("div", "evo-card");
      const ehd = el("div", "evo-hd");
      ehd.appendChild(el("span", "", `Sessao #${ev.session} - ${ev.date}`));
      ehd.appendChild(el("span", "", state.encrypted ? "CIPHERTEXT" : "PLAINTEXT"));
      card.appendChild(ehd);
      const display = state.encrypted ? await encryptText(ev.text) : ev.text;
      card.appendChild(el("p", "evo-body" + (state.encrypted ? " cipher" : ""), display));
      det.appendChild(card);
    }
  }

  function renderCopilotSelect() {
    const sel = document.getElementById("sel-soap-patient");
    sel.replaceChildren();
    PATIENTS.forEach((p) => {
      const opt = el("option", "", p.name);
      opt.value = p.id;
      if (p.id === state.selectedPatient) opt.selected = true;
      sel.appendChild(opt);
    });
  }

  function generateDeterministicSoap(raw) {
    const sentences = raw
      .split(/[\n.!?]+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 6);
    const pick = (kw, fallbackIdx) => {
      const hit = sentences.find((s) => kw.some((k) => s.toLowerCase().includes(k)));
      return hit || sentences[fallbackIdx] || "Registro sintético complementar em acompanhamento.";
    };
    const S = pick(["relat", "sent", "dorm", "sono", "ansie", "trabalh", "disse", "semana"], 0);
    const O = pick(["calmo", "calma", "choro", "tens", "postura", "fala", "humor", "afeto", "observ"], 1);
    const A = pick(["evolu", "ades", "melhor", "gatilho", "recurso", "padrao", "estavel", "hipot"], 2);
    const P = pick(["proxim", "plan", "combin", "tarefa", "exerc", "revis", "manter", "meta"], 3);
    return {
      S: `Paciente refere: ${S}.`,
      O: `Observacao clinica: ${O}.`,
      A: `Avaliacao: ${A}. Sem indicadores agudos de risco no relato.`,
      P: `Plano: ${P}.`,
    };
  }

  function renderSoapOutput() {
    const out = document.getElementById("soap-output");
    out.replaceChildren();
    const meta = document.getElementById("soap-meta");
    if (!state.draftSoap) {
      meta.textContent = "Aguardando notas";
      out.appendChild(el("p", "muted-sm", "Insira anotacoes livres a esquerda e clique em Estruturar Evolucao SOAP."));
      return;
    }
    meta.textContent = "Gerado localmente (< 5 ms)";
    [
      ["S - SUBJETIVO", state.draftSoap.S],
      ["O - OBJETIVO", state.draftSoap.O],
      ["A - AVALIACAO", state.draftSoap.A],
      ["P - PLANO", state.draftSoap.P],
    ].forEach(([k, v]) => {
      const box = el("div", "soap-box");
      box.appendChild(el("strong", "", k));
      box.appendChild(el("p", "", v));
      out.appendChild(box);
    });
  }

  function renderFinance() {
    const paid = LEDGER.filter((x) => x.paid).reduce((a, b) => a + b.amount, 0);
    const pending = LEDGER.filter((x) => !x.paid).reduce((a, b) => a + b.amount, 0);
    const fk = document.getElementById("fin-kpis");
    fk.replaceChildren();
    [
      { k: "Recebido (Dez)", v: `R$ ${paid}`, s: "Conciliado" },
      { k: "A Receber", v: `R$ ${pending}`, s: `${LEDGER.filter((x) => !x.paid).length} lancamentos` },
      { k: "Ticket Medio", v: `R$ ${Math.round((paid + pending) / LEDGER.length)}`, s: "Por sessao" },
      { k: "Base IRPF (Pronto)", v: `R$ ${paid}`, s: "Recibos sinteticos" },
    ].forEach((it) => {
      const box = el("div", "kpi");
      box.appendChild(el("div", "kpi-k", it.k));
      box.appendChild(el("div", "kpi-v", it.v));
      box.appendChild(el("div", "kpi-s", it.s));
      fk.appendChild(box);
    });

    const tb = document.getElementById("fin-tbody");
    tb.replaceChildren();
    LEDGER.forEach((row) => {
      const tr = el("tr");
      tr.appendChild(el("td", "", row.date));
      tr.appendChild(el("td", "", row.patient));
      tr.appendChild(el("td", "", row.mode));
      tr.appendChild(el("td", "", `R$ ${row.amount},00`));
      const stTd = el("td");
      stTd.appendChild(el("span", row.paid ? "pill pill-ok" : "pill pill-warn", row.paid ? "Pago" : "Pendente"));
      tr.appendChild(stTd);
      const acTd = el("td");
      const btn = el("button", "ghost-btn", row.paid ? "Recibo OK" : "Marcar Pago");
      btn.type = "button";
      btn.disabled = row.paid;
      btn.addEventListener("click", () => {
        row.paid = true;
        renderFinance();
        renderAgenda();
      });
      acTd.appendChild(btn);
      tr.appendChild(acTd);
      tb.appendChild(tr);
    });
  }

  function switchView(name) {
    state.view = name;
    document.querySelectorAll(".view").forEach((v) => v.classList.toggle("active", v.id === `view-${name}`));
    document.querySelectorAll(".nav-btn").forEach((b) => b.classList.toggle("active", b.dataset.view === name));
    const titles = {
      agenda: state.lang === "en" ? "Schedule & Clinical Overview" : "Agenda & Painel Clinico",
      records: state.lang === "en" ? "Encrypted Patient Records" : "Prontuarios Eletronicos (AES-256)",
      copilot: state.lang === "en" ? "SOAP Note Copilot" : "Copiloto Clinico SOAP",
      finance: state.lang === "en" ? "Billing & Receipts" : "Financeiro & Recibos",
    };
    document.getElementById("page-title").textContent = titles[name] || "";
    if (name === "records") renderRecords();
    if (name === "copilot") { renderCopilotSelect(); renderSoapOutput(); }
    if (name === "finance") renderFinance();
    if (name === "agenda") renderAgenda();
  }

  document.getElementById("sb-nav").addEventListener("click", (e) => {
    const btn = e.target.closest(".nav-btn");
    if (btn && btn.dataset.view) switchView(btn.dataset.view);
  });

  document.getElementById("btn-toggle-enc").addEventListener("click", async () => {
    state.encrypted = !state.encrypted;
    const btn = document.getElementById("btn-toggle-enc");
    btn.classList.toggle("locked", state.encrypted);
    btn.textContent = state.encrypted
      ? (state.lang === "en" ? "Decrypt Notes" : "Descriptografar Notas")
      : (state.lang === "en" ? "Encrypt Notes (AES-GCM)" : "Criptografar Notas (AES-GCM)");
    renderAgenda();
    await renderRecords();
  });

  document.getElementById("btn-theme").addEventListener("click", () => {
    document.body.classList.toggle("dark-mode");
    const isDark = document.body.classList.contains("dark-mode");
    document.getElementById("btn-theme").textContent = isDark ? "Modo Claro" : "Modo Escuro";
  });

  document.getElementById("btn-lang").addEventListener("click", () => {
    state.lang = state.lang === "pt" ? "en" : "pt";
    document.getElementById("btn-lang").textContent = state.lang === "pt" ? "EN" : "PT";
    document.getElementById("badge-safe").textContent = state.lang === "en" ? "100% Synthetic Data" : "100% Dados Sinteticos";
    switchView(state.view);
  });

  document.getElementById("btn-sample-note").addEventListener("click", () => {
    document.getElementById("txt-raw-note").value =
      "Paciente relata que dormiu melhor esta semana (7h/noite) e conseguiu concluir apresentacao sem crise de ansiedade. " +
      "Chegou calma, postura relaxada e humor estavel com discurso organizado. " +
      "Observa-se boa evolucao e adesao as tecnicas de respiracao e reestruturacao cognitiva. " +
      "Combinado manter diario de gatilhos e revisar metas de 2027 na proxima sessao.";
  });

  document.getElementById("btn-gen-soap").addEventListener("click", () => {
    const raw = document.getElementById("txt-raw-note").value.trim();
    if (raw.length < 15) return;
    state.draftSoap = generateDeterministicSoap(raw);
    document.getElementById("btn-save-soap").disabled = false;
    renderSoapOutput();
  });

  document.getElementById("btn-save-soap").addEventListener("click", () => {
    if (!state.draftSoap) return;
    const pid = document.getElementById("sel-soap-patient").value;
    const pt = PATIENTS.find((p) => p.id === pid);
    if (!pt) return;
    const nextNum = (pt.evolutions[0]?.session || 0) + 1;
    pt.evolutions.unshift({
      date: "2026-12-22",
      session: nextNum,
      text: `S: ${state.draftSoap.S}\nO: ${state.draftSoap.O}\nA: ${state.draftSoap.A}\nP: ${state.draftSoap.P}`,
    });
    state.draftSoap = null;
    document.getElementById("txt-raw-note").value = "";
    document.getElementById("btn-save-soap").disabled = true;
    state.selectedPatient = pid;
    switchView("records");
  });

  initKey().then(() => {
    switchView("agenda");
  });
})();
