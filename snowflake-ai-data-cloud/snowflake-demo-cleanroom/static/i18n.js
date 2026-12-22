/* SnowShield Clean Room - Safe Lossless EN/PT Bilingual Engine (Zero innerHTML) */
(function () {
  'use strict';

  const STORAGE_KEY = 'snowshield_lang';
  const EXACT_PT = {
    'Topology & Overlap': 'Topologia & Overlap',
    'Firewall & Audit': 'Firewall & Auditoria',
    'Economics': 'Economia & ROI',
    'Deploy': 'Deploy',
    'Cortex Advisor': 'Consultor Cortex',
    'Closed-Loop Retail Media Attribution & ROAS': 'Atribuicao Retail Media Closed-Loop & ROAS',
    'Privacy-Protected Cohort Output': 'Saida de Coortes Protegidas (Privacidade)',
    'Privacy Gate Controls': 'Controles do Portao de Privacidade',
    'Analysis Template': 'Template de Analise',
    'Retail Media Attribution & ROAS': 'Atribuicao Retail Media & ROAS',
    'Fraud Ring & Device Overlap': 'Anel de Fraude & Overlap de Dispositivos',
    'Co-Branded Card Audience Sizing': 'Sizing de Audiencia Cartao Co-Branded',
    'Calibrated Laplace DP': 'DP Laplace Calibrado',
    'Run Template': 'Executar Template',
    'View Snowflake Clean Room SQL Call': 'Ver Chamada SQL do Clean Room',
    'Cohort': 'Coorte',
    'Matched': 'Matches',
    'Ad Spend': 'Midia',
    'Card Spend': 'Gasto Cartao',
    'Avg Ticket': 'Ticket Medio',
    'Privacy Gate': 'Portao Privacidade',
    'ZERO-TRUST ENCLAVE GUARDRAIL': 'GUARDRAIL ENCLAVE ZERO-TRUST',
    'Cortex Clean Room Advisor': 'Consultor Cortex Clean Room',
    'Model': 'Modelo',
    'Ask an enclave question or test PII refusal...': 'Faca uma pergunta ou teste bloqueio de PII...',
    'Execute Enclave Query': 'Executar Consulta no Enclave',
    'Architecture & Monetization Inputs': 'Parametros de Arquitetura & Monetizacao',
    'Shared Dataset': 'Volume Compartilhado',
    'Ecosystem Partners': 'Parceiros no Ecossistema',
    'Daily Syncs': 'Sincronizacoes Diarias',
    'Marketplace Monthly Fee': 'Assinatura Mensal Marketplace',
    'Copy Active File': 'Copiar Arquivo Ativo',
    'Run 5-Vector LGPD Suite': 'Rodar Suite LGPD (5 Vetores)',
    'Evaluate SQL': 'Avaliar SQL',
    'Snowflake Data Clean Room & Native App Production Pack': 'Pacote Producao Data Clean Room & Native App',
  };

  const PARTIAL_PT = [
    ['REDACTED - Below k-anonymity floor', 'OFUSCADO - Abaixo do piso k-anonymity'],
    ['SUPPRESSED < ', 'SUPRIMIDO < '],
    [' Cohorts Visible', ' Coortes Visiveis'],
    ['Visible: ', 'Visiveis: '],
    ['Suppressed: ', 'Suprimidos: '],
    ['Raw PII: ', 'PII Bruto: '],
    [' rows', ' linhas'],
    ['Raw PII Exported: ', 'PII Bruto Exportado: '],
    ['Token Overlap', 'Overlap de Tokens'],
    ['Overlap Rate: ', 'Taxa de Overlap: '],
    ['Cross-Cloud Egress: ', 'Egress Cross-Cloud: '],
    ['Auto-Redacted (<k): ', 'Auto-Ofuscado (<k): '],
    ['Max Noise Shift: ', 'Desvio Max Ruido: '],
    ['Click -> Inspect Firewall Lab', 'Clique -> Abrir Firewall Lab'],
    ['Click -> Ask Cortex Advisor', 'Clique -> Consultor Cortex'],
    [' visible · ', ' visiveis · '],
    [' redacted', ' ofuscado'],
    [' partners', ' parceiros'],
    [' / day', ' / dia'],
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
