/* SnowPulse Intelligence - Safe Lossless EN/PT Bilingual Engine (Zero innerHTML) */
(function () {
  'use strict';

  const STORAGE_KEY = 'snowpulse_lang';
  const EXACT_PT = {
    'Institutional FSI Desk': 'Mesa FSI Institucional',
    'Workspaces': 'Modulos',
    'CoWork Agent': 'Agente CoWork',
    'Architecture & FinOps': 'Arquitetura & FinOps',
    'SQL Lab': 'Lab SQL',
    'Openflow & RAG': 'Openflow & RAG',
    'Deploy Pack': 'Pacote Snowsight',
    'Horizon & Compute': 'Horizon & Compute',
    'Context Pack': 'Pacote de Contexto',
    'Horizon Role': 'Perfil Horizon',
    'Virtual Warehouse': 'Warehouse Virtual',
    'Enterprise Risk & Compliance CoWork': 'CoWork de Risco & Compliance Enterprise',
    '3-Layer Simulator': 'Simulador 3 Camadas',
    'Total Credit Exposure': 'Exposicao Total de Credito',
    'Portfolio Default Rate': 'Inadimplencia da Carteira',
    'Provisioned ECL Reserve': 'Reserva ECL Provisionada',
    'Horizon Policy Scope': 'Escopo Politica Horizon',
    '5 Regions': '5 Regioes',
    '1 Region (SP)': '1 Regiao (SP)',
    'All Regions | Partial PII Safe': 'Todas Regioes | PII Mascarado',
    'BACEN Res. 4.966 governed ledger': 'Livro governado BACEN Res. 4.966',
    'Cortex Agent Orchestrator': 'Orquestrador Cortex Agent',
    'CFO Lens': 'Visao CFO',
    'CTO Lens': 'Visao CTO',
    'Force Live SQL': 'Forcar SQL Live',
    'Run Cortex Agent': 'Executar Agente',
    'Q3/2026 Default Rate by Region': 'Inadimplencia por Regiao (Q3/2026)',
    'Quarterly Portfolio Trend (2025-Q4 to 2026-Q4)': 'Tendencia Trimestral da Carteira (2025-Q4 a 2026-Q4)',
    'Live Horizon Governance Proof': 'Prova Viva de Governanca Horizon',
    'Compare 3 Roles': 'Comparar 3 Perfis',
    'AGENT EXECUTION TRACE': 'RASTRO DE EXECUCAO DO AGENTE',
    'Agent Execution Trace': 'Rastro de Execucao do Agente',
    'SQL Executed by Cortex Analyst': 'SQL Executado pelo Cortex Analyst',
    'Cortex Search Grounded Citations': 'Citacoes Grounded (Cortex Search)',
    'Copy Active File': 'Copiar Arquivo Ativo',
    'Execute Query': 'Executar Query',
    'Reset': 'Resetar',
    'Fetch Live FX Rate': 'Buscar Cambio FX Live',
    'Upload Policy Document': 'Subir Documento de Politica',
    'Zero-Copy Clone': 'Clone Zero-Copy',
    'Snowflake Architecture & FinOps Control Tower': 'Torre de Arquitetura Snowflake & FinOps',
    'Live DuckDB SQL Worksheet (Horizon Sandboxed)': 'Worksheet SQL DuckDB ao Vivo (Sandbox Horizon)',
    'Openflow Ingestion & Live Cortex Search RAG': 'Ingestao Openflow & Cortex Search RAG ao Vivo',
    'Native Snowsight Production Deployment Pack': 'Pacote Nativo de Deploy Snowsight',
  };

  const PARTIAL_PT = [
    ['Result Cache ', 'Cache 24h '],
    ['Credits ', 'Creditos '],
    ['facilities across ', 'contratos em '],
    [' clients', ' clientes'],
    ['at live FX ', 'no cambio live '],
    ['Verified Query:', 'Query Verificada:'],
    ['Live Gemini 3.5 Flash-Lite (Sub-Second / FinOps)', 'Gemini 3.5 Flash-Lite (Sub-Segundo / FinOps)'],
    ['Live Gemini 3.8 Flash (Frontier Agentic)', 'Gemini 3.8 Flash (Fronteira Agente)'],
    ['3-Layer Path: Cloud Services Result Cache HIT', 'Caminho 3 Camadas: Result Cache 24h HIT'],
    ['3-Layer Path: Cloud Services -> Virtual WH', 'Caminho 3 Camadas: Cloud Services -> WH Virtual'],
    ['24h Cache HIT (0 cr)', 'Cache 24h HIT (0 cr)'],
    ['Bypassed (XS Suspended)', 'Ignorado (WH Suspenso)'],
    ['Not Scanned', 'Sem Scan'],
  ];

  const origText = new WeakMap();
  const origPlaceholder = new WeakMap();
  let currentLang = localStorage.getItem(STORAGE_KEY) === 'pt' ? 'pt' : 'en';
  let applying = false;
  window.__APP_LANG = currentLang;

  function translateString(raw, lang) {
    if (lang !== 'pt' || !raw) return raw;
    const trimmed = raw.trim();
    if (!trimmed) return raw;
    if (Object.prototype.hasOwnProperty.call(EXACT_PT, trimmed)) {
      return raw.replace(trimmed, EXACT_PT[trimmed]);
    }
    let out = raw;
    for (let i = 0; i < PARTIAL_PT.length; i++) {
      if (out.includes(PARTIAL_PT[i][0])) {
        out = out.split(PARTIAL_PT[i][0]).join(PARTIAL_PT[i][1]);
      }
    }
    return out;
  }

  function walkAndTranslate(root, lang) {
    if (!root) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    let node;
    while ((node = walker.nextNode())) {
      const parent = node.parentElement;
      if (!parent) continue;
      const tag = parent.tagName;
      if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'CODE' || tag === 'PRE' || tag === 'TEXTAREA') continue;
      if (parent.closest && parent.closest('.lang-toggle')) continue;
      if (!origText.has(node)) {
        origText.set(node, node.nodeValue || '');
      }
      const base = origText.get(node);
      const next = lang === 'pt' ? translateString(base, 'pt') : base;
      if (node.nodeValue !== next) {
        node.nodeValue = next;
      }
    }
    root.querySelectorAll('input[placeholder], textarea[placeholder]').forEach((el) => {
      if (!origPlaceholder.has(el)) {
        origPlaceholder.set(el, el.getAttribute('placeholder') || '');
      }
      const base = origPlaceholder.get(el);
      const next = lang === 'pt' ? translateString(base, 'pt') : base;
      if (el.getAttribute('placeholder') !== next) {
        el.setAttribute('placeholder', next);
      }
    });
  }

  function syncToggleButtons() {
    document.querySelectorAll('.lang-btn').forEach((btn) => {
      const isAct = btn.getAttribute('data-lang') === currentLang;
      btn.classList.toggle('active', isAct);
      btn.setAttribute('aria-pressed', isAct ? 'true' : 'false');
    });
  }

  function applyLang(lang) {
    currentLang = lang === 'pt' ? 'pt' : 'en';
    window.__APP_LANG = currentLang;
    document.documentElement.setAttribute('lang', currentLang === 'pt' ? 'pt-BR' : 'en');
    try { localStorage.setItem(STORAGE_KEY, currentLang); } catch (_) {}
    applying = true;
    try {
      walkAndTranslate(document.body, currentLang);
    } finally {
      applying = false;
    }
    syncToggleButtons();
  }

  function init() {
    document.querySelectorAll('.lang-btn').forEach((btn) => {
      btn.addEventListener('click', () => applyLang(btn.getAttribute('data-lang')));
    });
    const observer = new MutationObserver(() => {
      if (applying || currentLang !== 'pt') return;
      applying = true;
      try {
        walkAndTranslate(document.body, 'pt');
      } finally {
        applying = false;
      }
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    applyLang(currentLang);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
