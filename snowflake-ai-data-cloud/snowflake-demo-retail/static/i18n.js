/* Solis Ops Ledger - Safe Lossless EN/PT Bilingual Engine (Zero innerHTML) */
(function () {
  'use strict';

  const STORAGE_KEY = 'solisops_lang';
  const EXACT_PT = {
    'Omnichannel Retail': 'Varejo Omnichannel',
    'Inventory': 'Estoque',
    'VoC Signals': 'Sinais VoC',
    'Demand ML': 'Demanda ML',
    'SQL & AI': 'SQL & IA',
    'Deploy': 'Deploy',
    'All Regions': 'Todas Regioes',
    'Simulate Event': 'Simular Evento',
    '14d Omnichannel GMV': 'GMV Omnichannel 14d',
    '14d Gross Margin': 'Margem Bruta 14d',
    'Stockout Margin at Risk': 'Margem em Risco (Ruptura)',
    'Negative VoC Share': 'VoC Negativo',
    'All SKUs': 'Todos SKUs',
    'Critical': 'Critico',
    'Warning': 'Alerta',
    'Healthy': 'Saudavel',
    'Filter SKU, category, or VoC signal...': 'Filtrar SKU, categoria ou sinal VoC...',
    'Product / SKU': 'Produto / SKU',
    '14d Demand Trend': 'Tendencia 14d',
    'Velocity': 'Velocidade',
    'On Hand': 'Estoque',
    'Supply Cover': 'Cobertura',
    '14d Margin Risk': 'Risco Margem 14d',
    'Cortex AISQL Signal': 'Sinal Cortex AISQL',
    'Status': 'Status',
    'Action': 'Acao',
    'Replenish': 'Repor',
    'Inspect': 'Inspecionar',
    'CRITICAL': 'CRITICO',
    'WARNING': 'ALERTA',
    'HEALTHY': 'SAUDAVEL',
    'Clean': 'Limpo',
    '14-Day Omnichannel Revenue & Gross Margin': 'Receita e Margem Bruta Omnichannel (14 Dias)',
    'Hover chart to inspect daily Silver Dynamic Table totals': 'Passe o mouse no grafico para inspecionar totais diarios da Dynamic Table Silver',
    'Net GMV': 'GMV Liquido',
    'Gross Margin': 'Margem Bruta',
    '14d Demand': 'Demanda 14d',
    'Stockout Cliff': 'Dia da Ruptura',
    'Recoverable': 'Recuperavel',
    'Recommended Express Transfer': 'Transferencia Expressa Recomendada',
    'Inter-DC Arrival ETA': 'Prazo Chegada Inter-CD',
    'Margin at Risk (No Action)': 'Margem em Risco (Sem Acao)',
    'Inter-DC Freight Cost': 'Custo Frete Inter-CD',
    'Net Margin Recovered': 'Margem Liquida Recuperada',
    'Open Full Demand ML Workbench': 'Abrir Workbench Completo de Demanda ML',
    'Snowpipe Streaming & Dynamic Tables': 'Snowpipe Streaming & Dynamic Tables',
    'Inject Live POS Burst': 'Injetar Pico de Vendas POS',
    'Run AISQL Enrichment': 'Executar Enriquecimento AISQL',
    'Run Forecast': 'Rodar Previsao ML',
    'Ask Retail Analyst': 'Perguntar ao Analista',
    'Execute SQL': 'Executar SQL',
    'Copy Active File': 'Copiar Arquivo Ativo',
    'Cortex AISQL Unstructured Voice-of-Customer': 'Cortex AISQL - Voz do Cliente Nao-Estruturada',
    'Snowpark ML Demand Forecasting & Replenishment': 'Previsao de Demanda Snowpark ML & Reposicao',
    'Live Cortex Analyst & SQL Sandbox': 'Cortex Analyst ao Vivo & Sandbox SQL',
    'Native Snowsight Production Deployment Pack': 'Pacote Nativo de Deploy Snowsight',
  };

  const PARTIAL_PT = [
    [' units', ' unid'],
    [' blended', ' margem'],
    [' crit', ' crit'],
    [' warn', ' alerta'],
    [' AISQL tickets', ' tickets AISQL'],
    ['Dispatch +', 'Despachar +'],
    [' Express Transfer', ' Transf. Expressa'],
    ['Day +', 'Dia +'],
    [' days', ' dias'],
    [' rows · ', ' linhas · '],
    [' lag', ' lag'],
    ['Walk-Forward MAPE ', 'MAPE Walk-Forward '],
    ['WH: Small', 'WH: Pequeno'],
    ['WH: Medium', 'WH: Medio'],
    ['WH: Large', 'WH: Grande'],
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
