import {
  technicalAnalysis, getConsensus, consensusDates, consensusScore, priceScenarios,
  analystRanking, backtest, simulate, buildPillars, DEFAULT_WEIGHTS, PROJECTION_DAYS,
  defaultWeightsFor, projectionHorizons, dilutionRisk, derivedAlerts, institutionalAlerts,
  SIMULATIONS
} from './analytics.js';
import { loadLiveMarkets, loadLiveHistory } from './market-live.js';

const $ = selector => document.querySelector(selector);
const app = $('#main');
const config = window.CRYPTO_LAB_CONFIG ?? {};
const assets = [
  ['BTC', 'Bitcoin', '₿'], ['XRP', 'XRP', 'xrp'], ['HBAR', 'Hedera', 'ℏ'],
  ['WLFI', 'World Liberty Financial', 'W'], ['DOGE', 'Dogecoin', 'Ð'], ['ADA', 'Cardano', 'ada']
].map(([symbol, name, mark]) => ({ symbol, name, mark }));
const navGroups = [
  ['Marché', [
    ['market', 'Vue de marché', 'grid'], ['institution', 'Consensus institutionnel', 'bank'],
    ['targets', 'Objectifs de prix', 'target'], ['technical', 'Analyse technique', 'chart']
  ]],
  ['Recherche', [
    ['onchain', 'Analyse on-chain', 'chain'], ['fundamental', 'Fondamentaux', 'file'],
    ['macro', 'Macroéconomie', 'globe'], ['tokenomics', 'Tokenomics', 'stack'],
    ['ranking', 'Classement des analystes', 'rank']
  ]],
  ['Outils', [
    ['calendar', 'Calendrier des catalyseurs', 'calendar'], ['simulation', 'Laboratoire de simulation', 'calc'],
    ['history', 'Historique et backtests', 'history'], ['alerts', 'Alertes de marché', 'bell'],
    ['settings', 'Paramètres', 'settings']
  ]]
];
const labels = Object.fromEntries(navGroups.flatMap(([, entries]) => entries.map(([key, label]) => [key, label])));
const pillarLabels = {
  institution: 'Consensus institutionnel', fundamental: 'Fondamentaux', onchain: 'Analyse on-chain',
  technical: 'Analyse technique', macro: 'Macroéconomie', tokenomics: 'Tokenomics'
};
const periods = [['7', '7 J'], ['30', '30 J'], ['90', '3 M'], ['365', '1 A'], ['all', 'Tout']];
const changes = [['change1h', '1 h'], ['change24h', '24 h'], ['change7d', '7 j'], ['change30d', '30 j'], ['change1y', '1 an']];
const monitoring = {
  BTC: ['Flux des ETF au comptant', 'Adoption institutionnelle et réserves souveraines', 'Réserves d’entreprises', 'Halving et activité minière', 'Cycles historiques, MVRV et liquidité'],
  XRP: ['Activité démontrable du XRP Ledger', 'Paiements transfrontaliers, tokenisation et stablecoins', 'ETF et réglementation', 'Escrow et offre', 'Effets mesurables des activités de Ripple sur XRP'],
  HBAR: ['Transactions et revenus réseau', 'Governing Council', 'Tokenisation et stablecoins', 'Déploiements opérationnels', 'Distribution des HBAR'],
  WLFI: ['Adoption d’USD1', 'Droits économiques du token et gouvernance', 'Concentration, liquidité et déblocages', 'Revenus et réglementation'],
  DOGE: ['Paiements opérationnels et annonces officielles', 'Activité réseau et des grands détenteurs', 'Inflation monétaire et liquidité', 'Sentiment et dynamique spéculative'],
  ADA: ['Staking et gouvernance', 'Transactions et activité des développeurs', 'Applications décentralisées et TVL', 'Mises à jour et tokenisation', 'Évolution de l’offre']
};
const icons = {
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  bank: '<path d="m3 9 9-5 9 5H3Zm2 11h14M6 11v6m6-6v6m6-6v6"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  chart: '<path d="M3 5v15h18M7 15l4-5 4 2 5-6"/>',
  chain: '<path d="m10 14 4-4m-6 6-1 1a3 3 0 0 1-4-4l4-4a3 3 0 0 1 4 0m5-1 1-1a3 3 0 0 1 4 4l-4 4a3 3 0 0 1-4 0"/>',
  file: '<path d="M6 3h8l4 4v14H6zm8 0v5h4M9 12h6m-6 4h6"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18m-9-9c4 4 4 14 0 18m0-18c-4 4-4 14 0 18"/>',
  stack: '<path d="m3 8 9-4 9 4-9 4zm0 4 9 4 9-4m-18 4 9 4 9-4"/>',
  rank: '<path d="M3 19h18M5 19v-6h4v6m1 0V6h4v13m1 0V9h4v10"/>',
  calendar: '<rect x="4" y="5" width="16" height="16" rx="2"/><path d="M8 3v4m8-4v4M4 10h16m-12 5h2m4 0h2"/>',
  calc: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8m-8 5h1m3 0h1m3 0h.1M8 16h1m3 0h1m3 0h.1"/>',
  history: '<path d="M4 11a8 8 0 1 1 2 6m-2-7v-5m0 5h5m3-3v5l3 2"/>',
  bell: '<path d="M5 17h14l-2-3V9a5 5 0 0 0-10 0v5zm5 3h4"/>',
  settings: '<path d="M3 6h18M3 12h18M3 18h18"/><circle cx="8" cy="6" r="2" fill="var(--surface)"/><circle cx="15" cy="12" r="2" fill="var(--surface)"/><circle cx="11" cy="18" r="2" fill="var(--surface)"/>',
  refresh: '<path d="M20 7v5h-5M4 17v-5h5m-3 .5a6 6 0 0 1 11-4L20 12m-2-.5a6 6 0 0 1-11 4L4 12"/>',
  theme: '<path d="M20 14a8 8 0 0 1-10-10 8 8 0 1 0 10 10Z"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  xrp: '<path d="M3 5h2l4.7 4.8a3.2 3.2 0 0 0 4.6 0L19 5h2m-18 14h2l4.7-4.8a3.2 3.2 0 0 1 4.6 0L19 19h2"/>',
  ada: '<g fill="currentColor" stroke="none"><circle cx="12" cy="8" r="1.6"/><circle cx="8.3" cy="10" r="1.6"/><circle cx="8.3" cy="14" r="1.6"/><circle cx="12" cy="16" r="1.6"/><circle cx="15.7" cy="10" r="1.6"/><circle cx="15.7" cy="14" r="1.6"/><circle cx="12" cy="4" r="1"/><circle cx="12" cy="20" r="1"/><circle cx="5" cy="8" r="1"/><circle cx="5" cy="16" r="1"/><circle cx="19" cy="8" r="1"/><circle cx="19" cy="16" r="1"/></g>'
};
const icon = name => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name] ?? ''}</svg>`;
const assetIcon = item => `<span class="asset-icon" data-symbol="${item.symbol}" aria-hidden="true">${icons[item.mark] ? icon(item.mark) : item.mark}</span>`;
const empty = '—';
const quotePeriod = 5 * 60_000;
const institutionalPeriod = 60 * 60_000;
const configSource = typeof config.dataBase === 'string' ? config.dataBase : './data/';
const base = new URL(configSource.endsWith('/') ? configSource : `${configSource}/`, location.href);
const bundled = new URL('./data/', location.href);
const str = (value, limit = 2000) => typeof value === 'string' ? value.trim().slice(0, limit) : '';
const arr = value => Array.isArray(value) ? value : [];
const isNum = value => typeof value === 'number' && Number.isFinite(value);
const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[char]));
const show = value => escape(value || empty);
function safeLink(value) {
  if (!str(value)) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}
const ext = (url, label = 'Source') => {
  const href = safeLink(url);
  return href ? `<a href="${escape(href)}" target="_blank" rel="noopener noreferrer">${escape(label)}</a>` : show(label);
};
const sourceText = source => typeof source === 'string' ? str(source) : str(source?.label ?? source?.name);
const sourceLink = (source, url) => ext(url ?? source?.url, sourceText(source) || 'Source');
const decimals = n => Math.abs(n) >= 1 ? 2 : Math.abs(n) >= .001 ? 4 : 8;
const nf = (n, options = {}) => isNum(n) ? new Intl.NumberFormat('fr-FR', options).format(n) : empty;
const number = n => nf(n, { maximumFractionDigits: 2 });
const compact = n => nf(n, { notation: 'compact', maximumFractionDigits: 2 });
const percent = n => isNum(n) ? `${nf(n, { maximumFractionDigits: 2, minimumFractionDigits: 1, signDisplay: 'exceptZero' })} %` : empty;
const share = n => isNum(n) ? `${nf(n, { maximumFractionDigits: 1 })} %` : empty;
const money = (n, currency = state.currency, short = false) => !isNum(n) ? empty : nf(n, {
  style: 'currency', currency, ...(short ? { notation: 'compact', maximumFractionDigits: 2 } : { maximumFractionDigits: decimals(n) })
});
const dateFormatter = new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
const timeFormatter = new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
const date = value => str(value) && Number.isFinite(Date.parse(value)) ? dateFormatter.format(new Date(value)) : empty;
const time = value => {
  if (!str(value) || !Number.isFinite(Date.parse(value))) return empty;
  return value.length === 10 ? date(value) : timeFormatter.format(new Date(value));
};
const changeClass = n => !isNum(n) || n === 0 ? 'dim' : n < 0 ? 'neg' : 'pos';
const pctHtml = n => `<span class="${changeClass(n)}">${percent(n)}</span>`;
const ageMs = value => str(value) && Number.isFinite(Date.parse(value)) ? Date.now() - Date.parse(value) : Infinity;
const getLocal = (key, fallback) => {
  try { return JSON.parse(localStorage.getItem(`crypto-lab:${key}`)) ?? fallback; }
  catch { return fallback; }
};
const setLocal = (key, value) => {
  try { localStorage.setItem(`crypto-lab:${key}`, JSON.stringify(value)); }
  catch { /* Terminals with blocked storage remain usable for this session. */ }
};
const state = {
  symbol: 'BTC', currency: getLocal('currency', 'EUR') === 'USD' ? 'USD' : 'EUR',
  theme: getLocal('theme', 'dark') === 'light' ? 'light' : 'dark',
  compact: getLocal('compact', false) === true,
  weights: getLocal('weights', {}), weightHorizon: 'general', period: '90', zoom: 1,
  snapshot: null, institutions: null, series: new Map(), publicSeries: new Map(),
  live: null, liveRequestedAt: 0, institutionRequestedAt: 0, dashboardLoaded: false,
  loading: false, refreshing: false, route: 'market', targetDate: '', institutionalScenario: 'central',
  projection: '', simulation: 'marketcap', historyMode: 'price', backtestDays: '30',
  alertFilter: 'asset', comparison: 'XRP'
};
if (!state.weights || typeof state.weights !== 'object' || Array.isArray(state.weights)) state.weights = {};
let dbOpen;
function openDB() {
  if (!dbOpen) dbOpen = new Promise(resolve => {
    try {
      const request = indexedDB.open('crypto-lab-public', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('downloads');
      request.onsuccess = () => resolve(request.result);
      request.onerror = request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbOpen;
}
async function cacheRead(key) {
  const db = await openDB();
  if (!db) return null;
  return new Promise(resolve => {
    try {
      const request = db.transaction('downloads').objectStore('downloads').get(key);
      request.onsuccess = () => resolve(request.result ?? null);
      request.onerror = () => resolve(null);
    } catch { resolve(null); }
  });
}
async function cacheWrite(key, value) {
  const db = await openDB();
  if (!db) return;
  try { db.transaction('downloads', 'readwrite').objectStore('downloads').put(value, key); }
  catch { /* The network response remains available for this session. */ }
}
const permittedAsset = symbol => assets.some(asset => asset.symbol === symbol);
const validators = {
  snapshot: value => value?.schemaVersion === 1 && Array.isArray(value.assets) && value.assets.every(item =>
    item && permittedAsset(item.symbol) && item.market !== null && typeof item.market === 'object'),
  institutions: value => value?.schemaVersion === 1 && Array.isArray(value.records),
  history: value => permittedAsset(value?.symbol) && Array.isArray(value.points),
  timeline: value => value?.schemaVersion === 1 && Array.isArray(value.days),
  alerts: value => value?.schemaVersion === 1 && Array.isArray(value.alerts)
};
async function jsonFrom(url, predicate) {
  const signal = typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(8500) : undefined;
  const response = await fetch(url, { cache: 'no-cache', ...(signal ? { signal } : {}) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const value = await response.json();
  if (!predicate(value)) throw new Error('Schéma de données invalide');
  return value;
}
function estimateStamp(value) {
  for (const candidate of [value?.marketUpdatedAt, value?.updatedAt, value?.generatedAt]) {
    if (str(candidate) && Number.isFinite(Date.parse(candidate))) return Date.parse(candidate);
  }
  return 0;
}
async function publicData(path, type) {
  const url = new URL(path, base);
  const predicate = validators[type];
  const cached = await cacheRead(String(url));
  try {
    const value = await jsonFrom(url, predicate);
    if (predicate(cached) && estimateStamp(cached) > estimateStamp(value)) return cached;
    void cacheWrite(String(url), value);
    return value;
  } catch {
    if (predicate(cached)) return cached;
    if (base.href !== bundled.href) {
      try { return await jsonFrom(new URL(path, bundled), predicate); }
      catch { return null; }
    }
    return null;
  }
}
const asset = (symbol = state.symbol) => assets.find(item => item.symbol === symbol) ?? assets[0];
const rawMarket = (symbol = state.symbol) => arr(state.snapshot?.assets).find(item => item.symbol === symbol)?.market ?? {};
function liveAsset(symbol) {
  const entries = Array.isArray(state.live) ? state.live : arr(state.live?.assets);
  return entries.find(item => item?.symbol === symbol)?.market ?? state.live?.[symbol] ?? null;
}
function market(symbol = state.symbol) {
  const original = rawMarket(symbol);
  const live = liveAsset(symbol);
  if (!live || (!isNum(live.usd) && !isNum(live.eur)) || ageMs(live.updatedAt) > ageMs(original.updatedAt)) return original;
  return Object.assign({}, original, Object.fromEntries(Object.entries(live).filter(([,value]) => value != null)));
}
const records = () => arr(state.institutions?.records).filter(item => item && permittedAsset(item.symbol));
const series = (symbol = state.symbol) => state.series.get(symbol) ?? state.publicSeries.get(symbol);
const points = () => arr(series()?.points);
const publicHistory = () => state.publicSeries.get(state.symbol) ?? series();
const marketMove = (marketRow, key) => marketRow?.[state.currency === 'EUR' ? `${key}Eur` : key];
const currentTechnical = () => technicalAnalysis(series());
const displayPrice = (values, currency = state.currency) => values?.[currency.toLowerCase()];
const marketMoney = (values, field, short = false) => money(values?.[`${field}${state.currency === 'EUR' ? 'Eur' : 'Usd'}`], state.currency, short);
const fxRate = () => {
  const liveRate = state.live?.fx?.usdToEur;
  if (isNum(liveRate) && liveRate > 0 && ageMs(state.live.fx.updatedAt) < 30 * 60_000) return liveRate;
  const stored = state.snapshot?.fx?.usdToEur;
  return isNum(stored) && stored > 0 && ageMs(state.snapshot?.fx?.updatedAt) < 4 * 86_400_000 ? stored : null;
};
async function refreshData({ reloadInstitution = false } = {}) {
  if (state.refreshing) return;
  state.refreshing = true;
  $('#refresh').disabled = true;
  const now = Date.now();
  const jobs = [];
  jobs.push(publicData('snapshot.json', 'snapshot').then(value => { if (value) state.snapshot = value; }));
  if (reloadInstitution || now - state.institutionRequestedAt >= institutionalPeriod) {
    state.institutionRequestedAt = now;
    jobs.push(publicData('institutions.json', 'institutions').then(value => { if (value) state.institutions = value; }));
  }
  if (navigator.onLine && now - state.liveRequestedAt >= quotePeriod) {
    state.liveRequestedAt = now;
    jobs.push(Promise.resolve().then(loadLiveMarkets).then(value => {
      if (value && !value.error) state.live = value;
    }));
  }
  await Promise.allSettled(jobs);
  state.dashboardLoaded = true;
  if (state.route === 'institution') updateRanking();
  state.refreshing = false;
  $('#refresh').disabled = false;
  repaintWithForm();
}
const seriesPending = new Map();
function fetchSeries(symbol, allowLive = true) {
  if (seriesPending.has(symbol)) return seriesPending.get(symbol);
  if (state.series.has(symbol) || (!allowLive && state.publicSeries.has(symbol))) return Promise.resolve();
  const background = publicData(`history/${symbol}.json`, 'history').then(value => {
    if (value && value.symbol === symbol) state.publicSeries.set(symbol, value);
    if (state.symbol === symbol && ['market','asset','history','technical','targets','settings','ranking','alerts'].includes(state.route)) repaintWithForm();
  });
  const live = allowLive && navigator.onLine ? Promise.resolve().then(() => loadLiveHistory(symbol)).then(value => {
    if (value?.symbol === symbol && arr(value.points).length) state.series.set(symbol, value);
  }) : Promise.resolve();
  const completed = Promise.allSettled([background, live]).then(() => {
    seriesPending.delete(symbol);
    if (state.symbol === symbol && ['market','asset','history','technical','targets','settings','ranking','alerts'].includes(state.route)) repaintWithForm();
  });
  seriesPending.set(symbol, completed);
  return completed;
}
function activeDates() {
  return consensusDates(records(), { symbol: state.symbol });
}
function getInstitutional(currency = state.currency, scenario = 'central', expiration = '') {
  const dates = activeDates();
  return getConsensus(records(), {
    symbol: state.symbol, targetDate: expiration || (dates.includes(state.targetDate) ? state.targetDate : dates[0]),
    scenario, currency, fx: fxRate(), ranks: state.reliabilityRank
  });
}
function effectiveWeights() {
  const grouped = state.weights[`${state.symbol}:${state.weightHorizon}`] ?? state.weights[`${state.symbol}:general`];
  return grouped && Object.keys(DEFAULT_WEIGHTS).every(key => isNum(grouped[key]))
    ? grouped : defaultWeightsFor({ symbol: state.symbol, days: Number(state.weightHorizon) });
}
function scoreData(technical = currentTechnical(), consensus = getInstitutional('USD')) {
  const pillars = buildPillars({ symbol: state.symbol, market: market(), technical, consensus, snapshot: state.snapshot ?? {}, history: series(), asOf: new Date().toISOString() });
  return consensusScore(pillars, effectiveWeights());
}
const scorePercent = share;
function stat(label, value) {
  return `<div class="metric"><dt>${escape(label)}</dt><dd>${value}</dd></div>`;
}
const stats = entries => `<dl class="metric-grid">${entries.map(([label, value]) => stat(label, value)).join('')}</dl>`;
const details = entries => `<dl class="detail-list">${entries.map(([key, value]) =>
  `<div><dt>${escape(key)}</dt><dd>${value}</dd></div>`).join('')}</dl>`;
const panel = (title, body, secondary = '', controls = '') => `<section class="panel">
  <header class="panel-head"><div><h2>${escape(title)}</h2>${secondary ? `<p>${escape(secondary)}</p>` : ''}</div>${controls}</header>
  <div class="panel-body">${body}</div></section>`;
const emptyText = label => `<p class="panel-note">${escape(label)}</p>`;
const note = (label, warning = false) => `<p class="note${warning ? ' warn' : ''}">${escape(label)}</p>`;
const heading = (title, subtitle = '', extra = '') => `<div class="page-head"><div><h1>${escape(title)}</h1>${subtitle ? `<p>${escape(subtitle)}</p>` : ''}</div>${extra}</div>`;
const controls = (key, values, selected, label) => `<div class="segmented" aria-label="${escape(label)}">${values.map(([value, text]) =>
  `<button type="button" data-${key}="${escape(value)}" aria-pressed="${String(value) === String(selected)}">${escape(text)}</button>`).join('')}</div>`;
const dropdown = (id, name, values, selected) => `<label class="form-label"><span>${escape(name)}</span><select id="${id}">
  ${values.map(([value, label]) => `<option value="${escape(value)}"${String(value) === String(selected) ? ' selected' : ''}>${escape(label)}</option>`).join('')}
</select></label>`;
const assetDropdown = () => dropdown('asset-choice', 'Actif', assets.map(item => [item.symbol, item.name]), state.symbol);
const table = (headers, rows) => `<div class="table-scroll" role="region" tabindex="0" aria-label="Tableau défilant"><table>
  <thead><tr>${headers.map(item => Array.isArray(item) ? `<th scope="col" class="${item[1]}">${escape(item[0])}</th>` : `<th scope="col">${escape(item)}</th>`).join('')}</tr></thead>
  <tbody>${rows.map(row => `<tr>${row.map(item => Array.isArray(item) ? `<td class="${item[1]}">${item[0]}</td>` : `<td>${item}</td>`).join('')}</tr>`).join('')}</tbody>
</table></div>`;
function marketTimestamp() {
  const stamps = assets.map(({ symbol }) => market(symbol).updatedAt).filter(stamp => ageMs(stamp) !== Infinity);
  return stamps.sort((first, second) => Date.parse(second) - Date.parse(first))[0];
}
function watchTiles() {
  return `<div class="market-tiles" aria-label="Six actifs suivis">${assets.map(item => {
    const prices = market(item.symbol);
    return `<button class="market-tile" type="button" data-watch="${item.symbol}" aria-pressed="${item.symbol === state.symbol}">
      <span class="tile-head">${assetIcon(item)}<span class="tile-label"><strong class="tile-symbol">${item.symbol}</strong><span class="tile-name">${item.name}</span></span></span>
      <span class="tile-price">${money(displayPrice(prices))}</span>
      <span class="tile-change ${changeClass(marketMove(prices, 'change24h'))}">${percent(marketMove(prices, 'change24h'))} <small>24 h</small></span>
    </button>`;
  }).join('')}</div>`;
}
function chartPanel({ title = 'Évolution du prix', withAsset = true, field = 'close' } = {}) {
  const item = asset();
  const mkt = market();
  const quote = displayPrice(mkt);
  const seriesInfo = field === 'close' && state.route === 'technical' ? series() : publicHistory();
  const useEur = field === 'close' && state.currency === 'EUR' && arr(seriesInfo?.points).some(item => isNum(item.closeEur));
  const chartCurrency = field === 'close' ? useEur ? 'EUR' : 'USD' : ['marketCap','centralUsd'].includes(field) ? 'USD' : '';
  const charts = {
    close: [`Historique journalier en ${chartCurrency}`, money(quote), marketMove(mkt, 'change24h')],
    marketCap: ['Capitalisation historique en USD', marketMoney(mkt, 'marketCap', true), null],
    volume: ['Volume journalier en USD selon la source indiquée', '', null],
    circulatingSupply: ['Offre totale historique publiée', compact(mkt.totalSupply), null],
    score: ['Score directionnel journalier · 0–100', '', null],
    centralUsd: ['Médiane historique en USD par échéance publiée', '', null],
    comparison: [`Indice 100 au premier jour de la fenêtre · ${state.symbol} et ${comparisonSymbol()}`, '', null]
  };
  const [subtitle, headline, move] = charts[field];
  const provider = ['score','centralUsd'].includes(field) ? 'Journal Crypto Lab' : sourceText(seriesInfo?.source);
  return `<section class="panel chart-panel" data-chart-field="${field}" data-chart-currency="${chartCurrency}">
    <header class="panel-head"><div class="asset-headline">${withAsset ? assetIcon(item) : ''}<div><h2>${escape(title)}${withAsset ? ` · ${item.symbol}` : ''}</h2><p>${subtitle}${provider ? ` · ${escape(provider)}` : ''}</p></div></div>
      ${controls('period', periods, state.period, 'Période du graphique')}</header>
    ${headline ? `<div class="chart-statline"><strong>${headline}</strong>${isNum(move) ? `<span class="${changeClass(move)}">${percent(move)} sur 24 h</span>` : ''}</div>` : ''}
    ${field === 'comparison' ? `<div class="compare-legend"><span class="pos">● ${state.symbol}</span><span>${comparisonSymbol()} ●</span></div>` : ''}
    <div class="chart-wrap"><canvas id="price-chart" tabindex="0" role="img" aria-label="${escape(`${title}, ${item.symbol}. Utilisez les flèches pour parcourir les valeurs.`)}"></canvas>
      <div class="chart-empty" id="chart-empty" hidden>Historique indisponible pour cette période</div>
      <output class="chart-tip" id="chart-tip" aria-live="polite" hidden></output></div>
    <div class="chart-controls"><button type="button" title="Zoom arrière" aria-label="Zoom arrière" data-zoom="-1">−</button>
      <button type="button" title="Zoom avant" aria-label="Zoom avant" data-zoom="1">+</button><output id="chart-count"></output></div>
  </section>`;
}
function scorePanel(current) {
  const value = isNum(current.score) ? Math.round(current.score) : null;
  const quality = current.quality;
  return `<section class="panel"><header class="panel-head"><div><h2>Score Crypto Lab</h2><p>${asset().symbol} · six piliers</p></div><span class="label">0–100</span></header>
    <div class="score-top"><div class="score-ring ${value === null ? 'dim' : changeClass(value - 50)}" aria-hidden="true">
      <svg viewBox="0 0 100 100"><circle class="arc-base" cx="50" cy="50" r="43" fill="none" stroke-width="5"/>
        <circle class="arc-value" cx="50" cy="50" r="43" fill="none" stroke-width="5" pathLength="100" stroke-dasharray="${value ?? 0} 100" stroke-linecap="round"/></svg>
      <span>${value ?? empty}</span></div>
      <span class="score-qualifier">${value === null ? 'Score directionnel indisponible' : show(current.classification)}</span>
    </div>
    <div class="score-rows">${[
      ['Couverture', scorePercent(current.coverage)], ['Qualité des données', scorePercent(quality)],
      ['Sources comptabilisées', number(current.sourceCount)], ['Confiance', show(current.confidence)]
    ].map(([title, description]) => `<div class="score-row"><span>${title}</span><strong>${description}</strong></div>`).join('')}</div>
    <a class="panel-link" href="#institution">Détail du consensus <span aria-hidden="true">↗</span></a>
  </section>`;
}
function marketTable() {
  const day = 24 * 60 * 60_000;
  const header = ['Actif','Prix EUR','Prix USD', ...changes.map(([, label], index) => index === 1 ? label : [label,'optional-column']),
    'Capitalisation','Volume 24 h',['Offre en circulation','optional-column'],['Offre maximale','optional-column'],
    ['Plus haut historique','optional-column'],['Écart au plus haut','optional-column'], 'Relevé'];
  const rows = assets.map(item => {
    const m = market(item.symbol);
    return [
      `<button class="asset-link asset-label" type="button" data-detail="${item.symbol}">${assetIcon(item)}<span><strong>${item.symbol}</strong><small class="cell-sub">${item.name}</small></span></button>`,
      `<strong>${money(m.eur, 'EUR')}</strong>`, money(m.usd, 'USD'),
      ...changes.map(([key], index) => index === 1 ? pctHtml(marketMove(m,key)) : [pctHtml(marketMove(m,key)),'optional-column']),
      marketMoney(m, 'marketCap', true), marketMoney(m, 'volume', true),
      [compact(m.circulatingSupply),'optional-column'], [compact(m.maxSupply),'optional-column'],
      [marketMoney(m, 'ath'),'optional-column'], [pctHtml(m[state.currency === 'EUR' ? 'athChangeEur' : 'athChangeUsd']),'optional-column'],
      `<span${m.updatedAt && ageMs(m.updatedAt) > day ? ' class="caution"' : ''}>${time(m.updatedAt)}</span>`
    ];
  });
  return `<section class="panel"><header class="panel-head"><div><h2>Marché des actifs</h2><p>Ouvrez un actif pour consulter son analyse.</p></div><span class="scroll-hint">Faire défiler →</span></header>${table(header, rows)}</section>`;
}
function marketPage() {
  const stamp = marketTimestamp();
  const latest = stamp ? `<div class="page-meta"><span>Dernier relevé</span><strong>${time(stamp)}</strong></div>` : '';
  const technical = currentTechnical();
  const consensus = getInstitutional(state.currency);
  const current = scoreData(technical);
  const m = market();
  const spot = displayPrice(m);
  const offset = price => isNum(price) && isNum(spot) && spot > 0 ? (price / spot - 1) * 100 : null;
  return `<div class="stack">
    <div>${heading('Vue de marché', 'Cours, tendances et consensus des six actifs suivis.', latest)}
    ${watchTiles()}
    <div class="layout-market">${chartPanel()}${scorePanel(current)}</div>
    ${marketTable()}</div>
    ${panel(`Perspectives · ${state.symbol}`, stats([
      ['Momentum', pctHtml(technical.momentum)], ['Tendance', show(technical.trends?.medium)],
      ['Consensus', escape(number(consensus.count)) + ' sources'], ['Objectif central', money(aggregate(consensus, 'median'))],
      ['Potentiel (borne haute)', pctHtml(offset(aggregate(consensus, 'max')))], ['Écart (borne basse)', pctHtml(offset(aggregate(consensus,'min')))]
    ]), activeDates().length ? `Échéance institutionnelle · ${date(state.targetDate || activeDates()[0])}` : '', `<a href="#asset/${state.symbol}">Analyse de l’actif ↗</a>`)}
  </div>`;
}
const typeBadge = (label, type = '') => `<span class="badge ${type}">${escape(label)}</span>`;
function assetPage() {
  const a = asset();
  const m = market();
  const technical = currentTechnical();
  const row = getInstitutional(state.currency);
  return `<div class="stack">
    <div>${heading(`${a.name} · ${a.symbol}`, `Relevé ${time(m.updatedAt)} · ${sourceText(m.source) || 'Source indisponible'}`)}
    <div class="layout-market">${chartPanel()}${scorePanel(scoreData(technical))}</div>
    </div>
    ${panel('Marché et valorisation', stats([
      ['Cours EUR', money(m.eur, 'EUR')], ['Cours USD', money(m.usd, 'USD')],
      ...changes.map(([key, label]) => [`Variation ${label}`, pctHtml(marketMove(m,key))]),
      ['Capitalisation', marketMoney(m, 'marketCap', true)], ['Volume sur 24 h', marketMoney(m, 'volume', true)],
      ['Offre en circulation', compact(m.circulatingSupply)], ['Offre maximale', compact(m.maxSupply)],
      ['Plus haut historique', marketMoney(m, 'ath')], ['Écart au plus haut', pctHtml(m[state.currency === 'EUR' ? 'athChangeEur' : 'athChangeUsd'])],
      ['Momentum', pctHtml(technical.momentum)], ['Tendance à moyen terme', show(technical.trends?.medium)],
      ['Objectif institutionnel médian', money(aggregate(row,'median'))]
    ]), str(m.notes) || (m.dailyMetricsAt ? `Autres mesures au ${date(m.dailyMetricsAt)}` : ''), m.url ? sourceLink(m.source,m.url) : '')}
    <div class="two-col">${panel('Indicateurs suivis', `<ul class="event-rows">${monitoring[a.symbol].map(value => `<li>${escape(value)}</li>`).join('')}</ul>`)}
    ${panel('Espace de recherche', `<div class="controls">
      ${['institution','targets','technical','onchain','fundamental','tokenomics'].map(key => `<a class="action-button" href="#${key}/${a.symbol}">${labels[key]}</a>`).join('')}
    </div>`)}</div>
  </div>`;
}
const aggregate = (consensus,key) => consensus.count >= 2 ? consensus[key] : null;
const scenarioLabels = { central: 'Central', bull: 'Haussier', bear: 'Baissier' };
const verificationBadge = stateValue => {
  const wording = { verified: ['Vérifié', 'verified'], review: ['À vérifier', 'pending'], unavailable: ['Indisponible', ''] };
  return typeBadge(...(wording[stateValue] ?? wording.unavailable));
};
function filterInstitution() {
  const dates = activeDates();
  const expiration = dates.includes(state.targetDate) ? state.targetDate : dates[0] ?? '';
  return {
    expiration,
    widgets: `<div class="controls">${assetDropdown()}
      ${dropdown('institution-date','Échéance exacte', dates.length ? dates.map(item => [item,date(item)]) : [['','Indisponible']], expiration)}
      ${dropdown('institution-scenario','Scénario', Object.entries(scenarioLabels), state.institutionalScenario)}
      </div>`
  };
}
const listText = value => Array.isArray(value) ? value.map(item => show(item)).join('<br>') || empty : show(value);
function forecastTable(items) {
  if (!items.length) return emptyText('Aucune prévision structurée pour cet affichage.');
  return table(['Institution','Analyste','Publication','Échéance','Scénario','Objectif publié','Vérification','Source et hypothèses'], items.map(record => [
    `<strong>${show(record.institution)}</strong>`, show(record.analyst), date(record.publishedAt), `${date(record.targetDate)}${record.datePrecision === 'year' ? '<span class="cell-sub">Année publiée</span>' : ''}${record.kind === 'peak' ? '<span class="cell-sub">Sommet avant échéance</span>' : ''}`,
    show(scenarioLabels[record.scenario]), money(record.price, ['USD','EUR'].includes(record.currency) ? record.currency : 'USD'),
    verificationBadge(record.verification), `<details class="forecast-detail"><summary>Publication et révision</summary>
      ${details([
        ['Source originale', sourceLink(record.source || record.institution, record.sourceUrl)],
        ['Vérifiée le', date(record.checkedAt)], ['Justification', show(record.reasoning)], ['Hypothèses', listText(record.assumptions)],
        ['Objectif précédent', money(record.previousPrice, ['USD','EUR'].includes(record.currency) ? record.currency : 'USD')],
        ['Révision', show(record.revision)], ['Référence précédente', show(record.revisedFrom)]
      ])}</details>`
  ]));
}
function institutionPage() {
  const { expiration, widgets } = filterInstitution();
  const consensus = getInstitutional(state.currency, state.institutionalScenario, expiration);
  const sourceRecords = records().filter(item => item.symbol === state.symbol);
  const exact = sourceRecords.filter(item => item.targetDate === expiration && item.scenario === state.institutionalScenario && item.kind !== 'peak');
  const detections = arr(state.institutions?.publications);
  const current = scoreData();
  const coverage = arr(state.institutions?.coverage);
  return `<div class="stack">${heading('Consensus institutionnel', 'Objectifs publiés et agrégats par échéance exacte.')}
    ${panel('Consensus calculé', `${stats([
      ['Sources indépendantes', number(consensus.count)], ['Médiane', money(aggregate(consensus,'median'))], ['Moyenne', money(aggregate(consensus,'mean'))],
      ['Borne basse', money(aggregate(consensus,'min'))], ['Borne haute', money(aggregate(consensus,'max'))], ['Dispersion', money(aggregate(consensus,'dispersion'))],
      ['Ancienneté moyenne', isNum(consensus.ageDays) ? `${number(consensus.ageDays)} j` : empty],
      ['Moyenne pondérée par historique', money(aggregate(consensus,'weightedMean'))]
    ])}${consensus.count >= 2 ? '' : note(consensus.count === 1 ? 'Un objectif vérifié est disponible. Deux sources indépendantes sont nécessaires pour afficher un consensus.' : 'Aucun objectif vérifié et comparable pour cette échéance.')}`, '', widgets)}
    ${panel('Prévisions publiées', forecastTable(exact))}
    ${panel('Couverture des six piliers', `${stats([
      ['Score directionnel', number(current.score)], ['Couverture totale', scorePercent(current.coverage)],
      ['Qualité des données', scorePercent(current.quality)], ['Confiance méthodologique', show(current.confidence)]
    ])}${table(['Pilier','Pondération','Score','Qualité','Sources'],
      Object.entries(pillarLabels).map(([key, label]) => {
        const pillar = Array.isArray(current.pillars) ? current.pillars.find(item => item.key === key || item.id === key) : current.pillars?.[key];
        const weight = effectiveWeights()[key];
        const sources = arr(pillar?.sources).length;
        return [label, scorePercent(weight), number(pillar?.score), scorePercent(pillar?.quality), number(sources)];
      }))}`)}
    ${panel('Publications à examiner', detections.length ? table(['Institution','Publication','Date','État'], detections.slice(0, 30).map(item => [
      show(item?.institution), ext(item?.sourceUrl, str(item?.title) || 'Ouvrir la publication'),
      date(item?.publishedAt), verificationBadge(item?.status)
    ])) : emptyText('Aucune publication ambiguë enregistrée dans le flux.'), '', '<a href="#settings">Préparer une validation locale ↗</a>')}
    ${panel('Couverture des sources institutionnelles', coverage.length ? table(['Source','Statut technique','Dernier contrôle'], coverage.map(item => [
      sourceLink(item?.institution ?? item?.name ?? item?.source, item?.sourceUrl ?? item?.url ?? item?.reference),
      show(item?.status ?? item?.reason ?? item?.state), time(item?.checkedAt ?? item?.updatedAt)
    ])) : emptyText('Aucun état de collecte disponible.'))}
  </div>`;
}
const projectionLabels = {
  7: '7 jours', 30: '30 jours', 90: '3 mois', 180: '6 mois', 365: '12 mois'
};
function projectionOptions() {
  const allowed = Array.isArray(PROJECTION_DAYS) ? PROJECTION_DAYS.map(value => Array.isArray(value) ? value[0] : value?.days ?? value) :
    Object.values(PROJECTION_DAYS ?? {}).map(value => value?.days ?? value);
  return allowed.filter(days => Object.hasOwn(projectionLabels, days)).map(days => [String(days), projectionLabels[days]]);
}
function targetPage() {
  const m = market();
  const candidates = projectionHorizons(m.updatedAt ?? new Date().toISOString())
    .filter(item => item.days > 0 && item.days <= 366);
  const history = publicHistory();
  const priceInput = { symbol: state.symbol, spot: m.usd, fx: fxRate(),
    supply: m.circulatingSupply, maxSupply: m.maxSupply, asOf: m.updatedAt };
  const estimates = new Map();
  for (const candidate of candidates) {
    if (!estimates.has(candidate.days)) estimates.set(candidate.days, priceScenarios(history, { ...priceInput, days: candidate.days }));
  }
  const supported = candidates.filter(candidate => arr(estimates.get(candidate.days)?.scenarios).length);
  const calendarOptions = supported.map(item => [item.label, `${item.label} · ${date(item.targetDate)}`]);
  const selected = supported.find(item => item.label === state.projection)
    ?? supported.find(item => item.days === 30) ?? supported[0];
  const result = estimates.get(selected?.days) ?? estimates.get(7) ?? { scenarios: [] };
  const dates = activeDates();
  const activeDate = dates.includes(state.targetDate) ? state.targetDate : dates[0];
  const reference = getInstitutional(state.currency, 'central', activeDate);
  const institution = stats([
    ['Échéance publiée', date(activeDate)], ['Médiane', money(aggregate(reference,'median'))],
    ['Bornes des objectifs', reference.count >= 2 ? `${money(reference.min)} à ${money(reference.max)}` : empty],
    ['Sources', number(reference.count)]
  ]);
  const projections = arr(result.scenarios);
  const model = [str(result.model), result.baseDate ? `Origine ${date(result.baseDate)}` : '', result.targetDate ? date(result.targetDate) : '', isNum(result.observations) ? `${number(result.observations)} observations` : ''].filter(Boolean).join(' · ');
  const chartValues = projections.map(item => item[state.currency.toLowerCase()]).filter(isNum);
  const maximum = Math.max(...chartValues,0);
  const graphic = maximum ? `<div class="scenario-graphic" aria-label="Comparaison des cibles calculées">
    ${projections.filter(item => isNum(item[state.currency.toLowerCase()])).map(item => {
      const value = item[state.currency.toLowerCase()];
      return `<div><span>${show(item.label)}</span><meter min="0" max="${maximum}" value="${value}" aria-label="${escape(item.label)}"></meter><strong>${money(value)}</strong></div>`;
    }).join('')}</div>` : '';
  const cards = projections.map(item => `<article class="panel scenario-card">
    <h3>${show(item.label)}</h3>${typeBadge('Projection quantitative', 'quant')}
    <div class="scenario-price">${money(item[state.currency.toLowerCase()])}</div>
    <p class="panel-note">${money(item[state.currency === 'EUR' ? 'usd' : 'eur'], state.currency === 'EUR' ? 'USD' : 'EUR')} · ${pctHtml(item.changePercent)}</p>
    ${details([
      ['Capitalisation', money(item[state.currency === 'EUR' ? 'marketCapEur' : 'marketCapUsd'], state.currency, true)],
      ['Offre à l’échéance', compact(item.estimatedSupply)],
      ['Hypothèses', listText(item.assumptions)], ['Catalyseurs', listText(item.catalysts)], ['Risques', listText(item.risks)],
      ['Invalidation', listText(item.invalidation)], ['Confiance', show(item.confidence ?? result.confidence)],
      ['Sources', listText(arr(item.sources).map(source => sourceText(source)))]
    ])}
  </article>`).join('');
  return `<div class="stack">${heading('Objectifs de prix', 'Échéances documentées, scénarios quantitatifs et hypothèses locales.', `<div class="controls">${assetDropdown()}</div>`)}
    ${panel('Consensus institutionnel calculé', institution, '', `<div class="controls">${dropdown('institution-date','Échéance exacte', dates.length ? dates.map(item => [item,date(item)]) : [['','Indisponible']], activeDate)} <a href="#institution">Publications ↗</a></div>`)}
    ${panel('Scénarios quantitatifs', projections.length ? `${graphic}<div class="three-col">${cards}</div>` : note(str(result.reason) || 'Les données disponibles ne permettent pas de produire une projection pour cet horizon.'), model,
      calendarOptions.length ? dropdown('projection-horizon', 'Horizon du modèle', calendarOptions, selected?.label) : '')}
    ${panel('Simulation hypothétique', emptyText('Choisissez vos propres scénarios et tailles de position dans les calculateurs locaux.'), '', '<a href="#simulation">Ouvrir le laboratoire ↗</a>')}
  </div>`;
}
function technicalPage() {
  const t = currentTechnical();
  const provider = sourceText(series()?.source);
  return `<div class="stack">${heading('Analyse technique', '', `<div class="controls">${assetDropdown()}</div>`)}
    ${chartPanel()}
    ${panel('Tendance et momentum', stats([
      ['Tendance court terme', show(t.trends?.short)], ['Tendance moyen terme', show(t.trends?.medium)], ['Tendance long terme', show(t.trends?.long)],
      ['RSI (14)', number(t.rsi)], ['MACD', money(t.macd?.value, 'USD')], ['Signal MACD', money(t.macd?.signal, 'USD')],
      ['Histogramme MACD', money(t.macd?.histogram, 'USD')], ['Momentum', pctHtml(t.momentum)],
      ['Volatilité', share(t.volatility)], ['Volume récent', compact(t.volume?.last)],
      ['Volume moyen (20 j)', compact(t.volume?.average20)], ['Ratio volume', isNum(t.volume?.ratio) ? `${number(t.volume.ratio)} ×` : empty],
      ['ATR', money(t.atr, 'USD')], ['Support', money(t.support, 'USD')], ['Résistance', money(t.resistance, 'USD')]
    ]), `Calcul au ${date(t.asOf)} · ${number(t.observations)} observations${provider ? ` · ${provider}` : ''}`)}
    ${panel('Moyennes, bandes et retracements', stats([
      ...[20,50,100,200].map(length => [`Moyenne mobile ${length} j`, money(t.sma?.[length], 'USD')]),
      ['Bollinger — maximum', money(t.bollinger?.upper, 'USD')], ['Bollinger — moyenne', money(t.bollinger?.middle, 'USD')],
      ['Bollinger — minimum', money(t.bollinger?.lower, 'USD')],
      ...arr(t.fibonacci).map(value => [`Fibonacci ${nf(value?.ratio * 100, { maximumFractionDigits: 1 })} %`, money(value?.price, 'USD')])
    ]))}
  </div>`;
}
function metricsTable(values) {
  const items = arr(values).filter(item => item?.label);
  if (!items.length) return emptyText('Aucune mesure validée pour cet affichage.');
  return table(['Indicateur','Valeur','Date du relevé','Source'], items.map(item => [
    show(item.label), isNum(item.value) ? `<strong>${number(item.value)}</strong> ${escape(item.unit ?? '')}` : show(item.value),
    time(item.updatedAt), sourceLink(item.source, item.url)
  ]));
}
function researchPage(route) {
  const mapping = { onchain: 'onchain', fundamental: 'fundamentals', macro: 'macro', tokenomics: 'tokenomics' };
  const m = market();
  const section = state.snapshot?.[mapping[route]];
  const items = route === 'macro' ? section : section?.[state.symbol];
  const dilution = dilutionRisk(m);
  const supply = route === 'tokenomics' ? panel('Offre et valorisation', stats([
    ['Offre en circulation', compact(m.circulatingSupply)], ['Offre totale', compact(m.totalSupply)], ['Offre maximale', compact(m.maxSupply)],
    ['Capitalisation', marketMoney(m, 'marketCap', true)],
    ['Valorisation totalement diluée', marketMoney(m, 'fullyDilutedValuation', true)],
    ['Offre totale hors circulation', isNum(m.totalSupply) && isNum(m.circulatingSupply) && m.totalSupply >= m.circulatingSupply ? compact(m.totalSupply - m.circulatingSupply) : empty],
    ...(state.symbol === 'WLFI' ? [['Offre hors circulation', share(dilution?.uncirculatedShare)],
      ['Risque d’offre WLFI', show(dilution?.level)], ['Base du risque', show(dilution?.basis)]] : [])
  ]), '', '<a href="#simulation">Simuler une dilution ↗</a>') : '';
  const tracked = route !== 'macro' ? panel(`Points suivis · ${state.symbol}`, `<ul class="event-rows">${monitoring[state.symbol].map(value => `<li>${escape(value)}</li>`).join('')}</ul>`) : '';
  return `<div class="stack">${heading(labels[route], '', route !== 'macro' ? `<div class="controls">${assetDropdown()}</div>` : '')}
    ${supply}${panel('Dernières publications de données', metricsTable(items))}
    ${route === 'fundamental' ? panel('Veille des publications', eventList(arr(state.institutions?.publications).filter(item =>
      arr(item?.symbols).includes(state.symbol) && ['project','protocol','regulation','fundamental','research'].includes(item?.category)).slice(0,20),
      'Aucune publication de veille relative à cet actif dans le flux actuel.')) : ''}${tracked}
  </div>`;
}
function rankingPage() {
  const histories = Object.fromEntries(assets.flatMap(({ symbol }) => {
    const item = state.publicSeries.get(symbol) ?? state.series.get(symbol);
    return item ? [[symbol, arr(item.points)]] : [];
  }));
  const rows = arr(analystRanking(records(), histories, { symbol: state.symbol }));
  const results = rows.length ? table(['Institution','Analyste','Horizon','Prévisions','Révisions','Erreur moyenne','Erreur médiane','Erreur absolue','Touché en cours','Atteint à échéance','Biais','Éligibilité'], rows.map(item => [
    show(item.institution), show(item.analyst), show(item.horizon), number(item.count), number(item.revisions),
    money(item.meanError, item.currency === 'EUR' ? 'EUR' : 'USD'), money(item.medianError,item.currency === 'EUR' ? 'EUR' : 'USD'), share(item.mape), scorePercent(item.touchRate), scorePercent(item.endpointRate),
    typeof item.bias === 'string' ? show(item.bias) : percent(item.bias), item.eligible ? typeBadge('Éligible','verified') : typeBadge('Échantillon insuffisant','pending')
  ])) : emptyText('Aucune prévision échue comparable avec un cours observé. Les classements nécessitent un historique suffisant.');
  return `<div class="stack">${heading('Classement des analystes', 'Évaluation des prévisions vérifiées à leur échéance publiée.', `<div class="controls">${assetDropdown()}</div>`)}
    ${panel('Résultats historiques', results)}
    ${panel('Méthode', emptyText('Le suivi distingue un prix touché en cours de période et un objectif atteint à échéance. Le consensus pondéré utilise uniquement les historiques admissibles.'))}
  </div>`;
}
function eventBadge(item) {
  const stateValue = item?.status ?? (item?.confirmed === true ? 'confirmed' : item?.confirmed === false ? 'hypothetical' : '');
  if (['confirmed','confirmé','confirmée'].includes(stateValue)) return typeBadge('Confirmé', 'verified');
  if (['hypothetical','hypothétique'].includes(stateValue)) return typeBadge('Hypothétique', 'pending');
  return item?.severity ? typeBadge(str(item.severity), 'pending') : stateValue === 'verified' || stateValue === 'review' ? verificationBadge(stateValue) : typeBadge(str(stateValue) || 'Statut indisponible');
}
function eventList(items, noData) {
  if (!items.length) return emptyText(noData);
  return `<ul class="event-rows">${items.map(item => {
    const stamp = item.time ?? item.date ?? item.at ?? item.createdAt ?? item.updatedAt ?? item.detectedAt ?? item.publishedAt;
    const stampLabel = typeof stamp === 'string' && stamp.includes('T') ? time(stamp) : date(stamp);
    const related = arr(item.assets ?? item.symbols).filter(permittedAsset);
    const support = item?.impact ?? item?.impactPotential ?? item?.description ?? item?.detail ?? item?.message;
    return `<li><div class="event-main"><div><h3>${show(item.title ?? item.label)}</h3>
      <p>${stampLabel}${related.length ? ` · ${related.join(', ')}` : permittedAsset(item.symbol) ? ` · ${item.symbol}` : ''}${str(item.importance) ? ` · ${escape(item.importance)}` : ''}</p>
      ${str(support) ? `<p>${show(support)}</p>` : ''}
      ${item.source || item.url || item.sourceUrl ? `<p>${sourceLink(item.source, item.url ?? item.sourceUrl)}</p>` : ''}</div>${eventBadge(item)}</div></li>`;
  }).join('')}</ul>`;
}
function calendarPage() {
  const upcoming = [], past = [];
  const today = new Date().toISOString().slice(0, 10);
  for (const item of arr(state.snapshot?.events).filter(Boolean).sort((a,b) => String(a.date).localeCompare(String(b.date)))) {
    (str(item.date).slice(0,10) >= today ? upcoming : past).push(item);
  }
  return `<div class="stack">${heading('Calendrier des catalyseurs')}
    ${panel('À venir', eventList(upcoming, 'Aucun événement à venir dans les sources chargées.'))}
    ${panel('Historique des événements', eventList(past.reverse(), 'Aucun événement passé enregistré.'))}
  </div>`;
}
function alertsPage() {
  const collected = [
    ...arr(state.snapshot?.alerts), ...arr(state.marketAlerts?.alerts),
    ...derivedAlerts(series(), { symbol: state.symbol }), ...institutionalAlerts(records())
  ].filter(Boolean);
  const all = [...new Map(collected.map(item => [item.id ?? `${item.symbol}:${item.date}:${item.title}`,item])).values()]
    .sort((a,b) => String(b.date).localeCompare(String(a.date)));
  const applies = item => item.symbol === state.symbol || arr(item.assets ?? item.symbols).includes(state.symbol) ||
    (!item.symbol && !arr(item.assets ?? item.symbols).length);
  const filtered = state.alertFilter === 'all' ? all : all.filter(applies);
  return `<div class="stack">${heading('Alertes de marché', '', `<div class="controls">${assetDropdown()}</div>`)}
    ${panel('Journal des alertes', eventList(filtered, 'Aucune alerte collectée pour ce filtre.'), '',
      controls('alert-filter', [['asset',state.symbol],['all','Tous']], state.alertFilter, 'Filtrer les alertes'))}
    ${panel('Notifications', emptyText('Les alertes disponibles apparaissent dans ce journal. Le fonctionnement des notifications en arrière-plan reste à valider sur les appareils concernés.'))}
  </div>`;
}
function simFormat(value, format) {
  if (format === 'money') return money(value);
  if (format === 'usd' || format === 'eur') return money(value, format.toUpperCase());
  if (format === 'percent') return pctHtml(value);
  if (format === 'points') return isNum(value) ? `${number(value)} pts` : empty;
  if (format === 'multiple') return isNum(value) ? `${number(value)} ×` : empty;
  return number(value);
}
function simulationPage() {
  const calculator = SIMULATIONS.find(item => item.id === state.simulation) ?? SIMULATIONS[0];
  const fields = calculator.fields.map(field => `<label class="form-label"><span>${escape(field.label)}</span>
    <input data-sim-number type="number" inputmode="decimal" name="${field.name}" value="${escape(field.default)}" min="${escape(field.min)}"
      ${isNum(field.max) ? `max="${field.max}"` : ''} step="${field.step}" autocomplete="off">
    ${field.slider ? `<input data-slider="${field.name}" type="range" aria-label="${escape(field.label)} (curseur)" min="0" max="1000" step="1" value="0">` : ''}</label>`).join('');
  return `<div class="stack">${heading('Laboratoire de simulation', 'Calculs exécutés sur cet appareil.', `<div class="controls">${assetDropdown()}</div>`)}
    <div class="two-col">${panel(calculator.label, `
      <form id="simulation-form" autocomplete="off">
        <div class="form-grid">${fields}</div>
        <div class="form-action"><button class="action-button primary" type="submit">Calculer</button><button class="action-button" id="fill-market" type="button">Insérer les données du marché</button></div>
      </form>`, calculator.description, dropdown('simulation-choice', 'Calculateur', SIMULATIONS.map(({id,label}) => [id,label]), calculator.id))}
      ${panel('Résultats hypothétiques', `<div id="sim-results" aria-live="polite">${stats(calculator.outputs.map(item => [item.label,empty]))}</div>
        ${calculator.id === 'marketcap' ? note('La variation de capitalisation mesure un changement de valorisation. Par elle-même, elle ne mesure pas les flux de capitaux.') : ''}`)}
    </div></div>`;
}
function calculateSimulation() {
  const calculator = SIMULATIONS.find(item => item.id === state.simulation);
  const form = $('#simulation-form');
  const output = $('#sim-results');
  if (!form || !calculator || !output) return;
  const data = Object.fromEntries(new FormData(form));
  const result = form.checkValidity() ? simulate(calculator.id, data) : null;
  output.innerHTML = `${stats(calculator.outputs.map(item => [item.label, simFormat(result?.[item.key], item.format)]))}
    ${result?.exceptionallyHigh ? note('La capitalisation ciblée atteint ou dépasse la référence Bitcoin saisie.', true) : ''}`;
}
function sliderMax(key) {
  const m = market();
  const input = $('#simulation-form')?.elements.namedItem(key);
  const configured = isNum(input?.valueAsNumber) ? input.valueAsNumber : 0;
  if (key === 'futureSupply') return Math.max(m.maxSupply ?? 0, m.totalSupply ?? 0, (m.circulatingSupply ?? 0)*2, configured, 100);
  return Math.max((displayPrice(m) ?? 0)*10, configured, .0001);
}
function changeSlider(slider) {
  const key = slider.dataset.slider;
  const input = $('#simulation-form')?.elements.namedItem(key);
  if (!input) return;
  const value = sliderMax(key) * Number(slider.value) / 1000;
  input.value = String(key === 'futureSupply' ? Math.round(value) : Number(value.toPrecision(7)));
  calculateSimulation();
}
function syncSliders() {
  for (const slider of app.querySelectorAll('input[data-slider]')) {
    const input = $('#simulation-form')?.elements.namedItem(slider.dataset.slider);
    if (input) slider.value = isNum(input.valueAsNumber) ? String(Math.min(1000, Math.round(1000*input.valueAsNumber/sliderMax(slider.dataset.slider)))) : '0';
  }
}
function fillMarket() {
  const form = $('#simulation-form');
  if (!form) return;
  const m = market(), btc = market('BTC');
  const suffix = state.currency === 'EUR' ? 'Eur' : 'Usd';
  const a = displayPrice(m);
  const referenceHistory = arr(state.publicSeries.get(state.symbol)?.points).map(row => row?.[`marketCap${state.currency === 'EUR' ? 'Eur' : ''}`]).filter(isNum);
  const values = {
    currentPrice: a, price: a, circulatingSupply: m.circulatingSupply, supply: m.circulatingSupply,
    maxSupply: m.maxSupply ?? m.totalSupply, btcMarketCap: btc[`marketCap${suffix}`],
    historicalMarketCap: referenceHistory.length ? Math.max(...referenceHistory) : null,
    usdToEur: fxRate(), rate: fxRate()
  };
  for (const [name, value] of Object.entries(values)) {
    const input = form.elements.namedItem(name);
    if (input && isNum(value)) input.value = String(value);
  }
  syncSliders();
  calculateSimulation();
}
const comparisonSymbol = () => state.comparison !== state.symbol ? state.comparison : state.symbol === 'BTC' ? 'XRP' : 'BTC';
const archiveModes = [
  ['price','Cours'],['marketCap','Capitalisation'],['volume','Volume'],['circulatingSupply','Offre totale'],
  ['score','Score'],['centralUsd','Consensus institutionnel'],['comparison','Comparaison de cours']
];
function historyPage() {
  const backtestReport = backtest(publicHistory(), Number(state.backtestDays), { symbol: state.symbol });
  const archive = arr(state.timeline?.days).slice().reverse().slice(0,30);
  const historyRows = archive.flatMap(entry => {
    const observed = arr(entry?.assets).find(item => item?.symbol === state.symbol);
    if (!observed) return [];
    const previews = arr(observed.projection30).map(item => `${show(item.label)} ${money(item.usd,'USD')}`).join(' · ');
    return [[date(entry.date),number(observed.score),share(observed.coverage),share(observed.quality),date(observed.consensusDate),
      money(observed.centralUsd,'USD'), previews || empty]];
  });
  const mode = state.historyMode;
  const historicalDates = [...new Set(archive.flatMap(entry => arr(entry?.assets)
    .filter(item => item?.symbol === state.symbol).map(item => item.consensusDate)).filter(Boolean))].sort();
  const matchingDate = historicalDates.includes(state.targetDate) ? state.targetDate : historicalDates[0];
  return `<div class="stack">${heading('Historique et backtests', '', `<div class="controls">${assetDropdown()}
    ${dropdown('history-mode','Série',archiveModes,mode)}
    ${mode === 'comparison' ? dropdown('compare-symbol','Comparer à',assets.filter(item => item.symbol !== state.symbol).map(item => [item.symbol,item.name]),comparisonSymbol()) : ''}
    ${mode === 'centralUsd' && historicalDates.length ? dropdown('institution-date','Échéance',historicalDates.map(item => [item,date(item)]),matchingDate) : ''}
    </div>`)}
    ${chartPanel({ title: mode === 'price' ? 'Historique du cours' : archiveModes.find(([key]) => key === mode)?.[1], field: mode === 'price' ? 'close' : mode })}
    ${panel('Journal des calculs publiés', historyRows.length ? table(['Date','Score','Couverture','Qualité','Échéance exacte','Médiane USD','Projections à 30 j USD'],historyRows)
      : emptyText('Le journal se remplit à partir des collectes. Aucune valeur historique du score ou du consensus n’est reconstruite en l’absence d’une observation publiée.'))}
    ${panel('Validation historique du modèle', `
      ${backtestReport.training ? `<p class="panel-note">Entraînement initial du ${date(backtestReport.training.start)} au ${date(backtestReport.training.end)} · ${number(backtestReport.training.observations)} observations.</p>` : ''}
      ${table(['Segment','Début','Fin','Observations','Erreur moyenne USD','Erreur relative','Référence USD','Référence relative'],
        [['Validation',backtestReport.validation],['Test',backtestReport.test]].map(([label, entry]) =>
          [label,date(entry?.start),date(entry?.end),number(entry?.count),money(entry?.mae,'USD'),share(entry?.mape),money(entry?.persistenceMae,'USD'),share(entry?.persistenceMape)]))}
      ${emptyText('La référence prolonge le dernier cours connu. L’échantillon glisse dans le temps et utilise uniquement les données disponibles à l’origine de chaque prévision.')}`,
      '', dropdown('backtest-horizon','Horizon',projectionOptions(),state.backtestDays))}
    ${panel('Archives des objectifs publiés', forecastTable(records().filter(item => item.symbol === state.symbol).sort((a,b) => String(b.publishedAt).localeCompare(String(a.publishedAt)))))}
  </div>`;
}
const weightHorizons = [['general','Pondération générale'],['7','7 jours'],['30','30 jours'],['90','3 mois'],['180','6 mois'],['365','12 mois']];
function settingsPage() {
  const weights = effectiveWeights();
  const review = arr(state.institutions?.publications).filter(item => item?.status === 'review' && safeLink(item.sourceUrl));
  const escapedOptions = review.slice(0,100).map((item,index) => [String(index), `${item.institution ?? ''} · ${str(item.title,100)}`]);
  const widget = new URL('widget.json', base);
  const feeds = [
    ['Marché Coin Metrics', sourceLink('Coin Metrics — CC BY-NC 4.0', 'https://docs.coinmetrics.io/community-data')],
    ['Cotations récentes', sourceLink('Données de marché fournies par CoinGecko', 'https://www.coingecko.com/en/api')],
    ['Chandeliers', sourceLink('Kraken — données de la paire USD lorsque disponible', 'https://docs.kraken.com/api/docs/rest-api/get-ohlc-data/')],
    ['Flux Übersicht', widget.protocol === 'https:' ? ext(widget.href, 'Ouvrir le flux JSON public') : '<a href="./data/widget.json">Ouvrir le flux JSON public</a>']
  ];
  return `<div class="stack">${heading('Paramètres')}
    <div class="two-col">${panel('Affichage', `<div class="form-grid">
      ${dropdown('settings-theme','Thème',[['dark','Sombre'],['light','Clair']],state.theme)}
      ${dropdown('settings-currency','Devise principale',[['EUR','EUR — euro'],['USD','USD — dollar']],state.currency)}
      <label><input type="checkbox" id="settings-compact"${state.compact ? ' checked' : ''}> Tableau de marché compact</label>
    </div>`)}
    ${panel('Sources et intégrations', details(feeds), '', '<a href="./data/snapshot.json">Relevé inclus ↗</a>')}</div>
    ${panel('Pondérations des six piliers', `<form id="weights-form">
      <div class="form-grid">${Object.entries(pillarLabels).map(([key,label]) => `<label class="form-label"><span>${label} (%)</span>
        <input type="number" name="${key}" min="0" max="100" required step="0.1" value="${escape(weights[key])}"></label>`).join('')}</div>
      <div class="form-action"><button class="action-button primary" type="submit">Enregistrer</button><button class="action-button" id="reset-weights" type="button">Rétablir les valeurs initiales</button><output id="weights-message"></output></div>
      </form>`, 'Le total doit être égal à 100 %. Les données absentes restent visibles dans la couverture.',
      `<div class="controls">${assetDropdown()}${dropdown('weight-horizon','Horizon des poids',weightHorizons,state.weightHorizon)}</div>`)}
    ${panel('Relecture locale d’une publication', escapedOptions.length ? `
      <form id="review-form" autocomplete="off">
        <div class="form-grid">
          <div class="span-all">${dropdown('review-candidate','Publication détectée',[['','Choisir une publication'],...escapedOptions], '')}</div>
          <label class="form-label">Institution<input name="institution" required maxlength="200"></label>
          <label class="form-label">Analyste<input name="analyst" maxlength="200"></label>
          <label class="form-label">Actif<select name="symbol">${assets.map(item => `<option value="${item.symbol}">${item.symbol}</option>`).join('')}</select></label>
          <label class="form-label">Scénario<select name="scenario">${Object.entries(scenarioLabels).map(([key,label]) => `<option value="${key}">${label}</option>`).join('')}</select></label>
          <label class="form-label">Objectif<input name="price" type="number" step="any" min="0" required></label>
          <label class="form-label">Devise<select name="currency"><option>USD</option><option>EUR</option></select></label>
          <label class="form-label">Date de publication<input name="publishedAt" type="date" required></label>
          <label class="form-label">Échéance de la publication<input name="targetDate" type="date" required></label>
          <label class="form-label">Type d’objectif<select name="kind"><option value="endpoint">Objectif à échéance</option><option value="peak">Sommet pendant une période</option></select></label>
          <label class="form-label">Début de période pour un sommet<input name="windowStart" type="date"></label>
          <label class="form-label span-all">Lien de la source originale<input name="sourceUrl" type="url" required></label>
          <label class="form-label span-all">Justification tirée de la source<textarea name="reasoning" required maxlength="1400"></textarea></label>
        </div>
        <div class="form-action"><button class="action-button primary" type="submit">Exporter la proposition JSON</button><output id="review-message"></output></div>
      </form>` : emptyText('Aucune publication à relire dans le flux actuel.'),
      'La proposition est exportée sur cet appareil pour contrôle avant intégration aux données publiques.')}
    ${panel('État du service', details([
      ['Base JSON', escape(base.href)], ['Collecte du marché', time(state.snapshot?.generatedAt)],
      ['Collecte institutionnelle', time(state.institutions?.generatedAt)], ['Taux USD vers EUR', number(fxRate())],
      ['Date et source du taux', `${time(state.snapshot?.fx?.updatedAt)} · ${show(sourceText(state.snapshot?.fx?.source))}`],
      ['Actualisation en session', 'Cours toutes les 5 min · publications toutes les 60 min'],
      ['Historique de collecte', time(state.timeline?.updatedAt)]
    ]))}
    ${panel('Dernier passage des collecteurs', table(['Source','État','Requêtes ce mois','Dernière réussite','Pause jusqu’au'],
       Object.entries(state.snapshot?.collection ?? {}).map(([name,value]) => [
         show(name), show({ok:'Collectée',cached:'En cache',error:'Erreur',paused:'En pause'}[value?.status] ?? value?.status),
         number(value?.requests), time(value?.lastSuccessAt ?? value?.lastAttemptAt), time(value?.pauseUntil)
       ])))}
  </div>`;
}
function fillReview() {
  const form = $('#review-form');
  const rawChoice = $('#review-candidate')?.value;
  if (!form || rawChoice === '') return;
  const choice = Number(rawChoice);
  const candidates = arr(state.institutions?.publications).filter(item => item?.status === 'review' && safeLink(item.sourceUrl));
  const item = candidates[choice];
  if (!item) return;
  const candidate = item.candidate ?? {};
  const editable = {
    institution: candidate.institution ?? item.institution, analyst: candidate.analyst,
    symbol: candidate.symbol ?? arr(item.symbols).find(permittedAsset), sourceUrl: candidate.sourceUrl ?? item.sourceUrl,
    publishedAt: str(candidate.publishedAt ?? item.publishedAt).slice(0,10), reasoning: candidate.reasoning,
    targetDate: str(candidate.targetDate).slice(0,10), price: candidate.price, currency: candidate.currency ?? 'USD',
    scenario: candidate.scenario ?? 'central', kind: candidate.kind === 'peak' ? 'peak' : 'endpoint', windowStart: candidate.windowStart
  };
  for (const [key, value] of Object.entries(editable)) form.elements.namedItem(key).value = value ?? '';
}
function exportReview(form) {
  const output = $('#review-message');
  const values = Object.fromEntries(new FormData(form));
  const published = Date.parse(values.publishedAt);
  const target = Date.parse(values.targetDate);
  const original = safeLink(values.sourceUrl);
  const windowStart = Date.parse(values.windowStart);
  const validWindow = values.kind !== 'peak' || (windowStart >= published && windowStart <= target);
  if (!(Number(values.price) > 0 && Number.isFinite(published) && target > published && original && permittedAsset(values.symbol) && validWindow)) {
    output.textContent = 'Vérifiez le montant, le lien HTTPS et les deux dates.';
    return;
  }
  const source = values.institution;
  const proposal = { schemaVersion: 1, records: [{
    id: 'manuel-' + [values.symbol,values.publishedAt,values.targetDate,values.scenario,source].join('-').normalize('NFKD').toLowerCase().replace(/[^a-z0-9-]+/g,'-').slice(0,130),
    institution: str(source), analyst: str(values.analyst) || null, symbol: values.symbol,
    price: Number(values.price), currency: values.currency, publishedAt: values.publishedAt,
    targetDate: values.targetDate, scenario: values.scenario, kind: values.kind, windowStart: values.kind === 'peak' ? values.windowStart : null, previousPrice: null, revisedFrom: null, revision: null,
    reasoning: str(values.reasoning) || null, assumptions: [], source, sourceUrl: original, verification: 'review',
    checkedAt: new Date().toISOString()
  }] };
  const url = URL.createObjectURL(new Blob([JSON.stringify(proposal,null,2)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'crypto-lab-proposition.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  output.textContent = 'Proposition exportée.';
}
let chartCleanup;
function chartRows(field, currency) {
  let input = field === 'close' && state.route === 'technical' ? points() : arr(publicHistory()?.points);
  if (field === 'score' || field === 'centralUsd') {
    const entries = arr(state.timeline?.days).flatMap(day => {
      const entry = arr(day?.assets).find(item => item?.symbol === state.symbol);
      return entry ? [{ date: day.date, consensusDate: entry.consensusDate, [field]: entry[field] }] : [];
    });
    const dates = [...new Set(entries.map(item => item.consensusDate).filter(Boolean))].sort();
    const matchingDate = dates.includes(state.targetDate) ? state.targetDate : dates[0];
    input = field === 'centralUsd' ? entries.filter(item => item.consensusDate === matchingDate) : entries;
  }
  if (field === 'comparison') {
    const secondary = state.publicSeries.get(comparisonSymbol());
    const byDate = new Map(arr(secondary?.points).filter(item => isNum(item?.close) && item.close > 0).map(item => [item.date,item.close]));
    input = arr(publicHistory()?.points).filter(item => isNum(item?.close) && item.close > 0 && byDate.has(item.date))
      .map(item => ({ date: item.date, comparison: item.close, second: byDate.get(item.date) }));
  }
  const select = field === 'close' && currency === 'EUR' ? 'closeEur' : field === 'circulatingSupply' ? 'totalSupply' : field;
  const sorted = input.filter(p => str(p?.date) && isNum(p[select])).map(p => ({
    stamp: Date.parse(p.date), date: p.date, y: p[select], second: p.second
  })).filter(p => Number.isFinite(p.stamp)).sort((a,b) => a.stamp - b.stamp);
  if (!sorted.length) return { shown: [], total: 0 };
  const anchor = sorted.at(-1).stamp;
  const full = state.period === 'all' ? sorted : sorted.filter(p => p.stamp > anchor - Number(state.period)*86_400_000);
  const count = Math.max(2, Math.ceil(full.length / state.zoom));
  const window = full.slice(-count);
  const first = window[0];
  const shown = field === 'comparison' && first ? window.map(item => ({
    ...item, y: 100*item.y/first.y, second: 100*item.second/first.second
  })) : window;
  return { shown, total: full.length };
}
function drawChart() {
  const canvas = $('#price-chart');
  if (!(canvas instanceof HTMLCanvasElement) || !canvas.getContext) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const section = canvas.closest('[data-chart-field]');
  const field = section.dataset.chartField;
  const currency = section.dataset.chartCurrency;
  const { shown, total } = chartRows(field, currency);
  const tip = $('#chart-tip');
  const valueFormat = n => currency ? money(n, currency, field !== 'close') : field === 'volume' ? money(n,'USD',true) : compact(n);
  const sourceCount = `${number(shown.length)} observation${shown.length === 1 ? '' : 's'}`;
  $('#chart-count').textContent = shown.length ? sourceCount : '';
  $('#chart-empty').hidden = shown.length > 0;
  section.querySelector('[data-zoom="-1"]').disabled = state.zoom <= 1;
  section.querySelector('[data-zoom="1"]').disabled = shown.length <= 4 || state.zoom >= 16;
  let index = -1;
  let layout;
  function paint() {
    const view = canvas.getBoundingClientRect();
    const width = Math.floor(view.width), height = Math.floor(view.height);
    if (!width || !height) return;
    const scale = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.floor(width * scale);
    canvas.height = Math.floor(height * scale);
    ctx.setTransform(scale,0,0,scale,0,0);
    const theme = getComputedStyle(document.documentElement);
    const accent = theme.getPropertyValue(field === 'score' ? '--purple' : '--accent').trim();
    const border = theme.getPropertyValue('--grid').trim();
    const muted = theme.getPropertyValue('--muted').trim();
    const fill = theme.getPropertyValue('--surface').trim();
    const left = 15, right = width - Math.min(70,Math.max(50,width*.13)), top = 14, bottom = height - 31;
    layout = { width, left, right };
    const plotted = shown.flatMap(item => isNum(item.second) ? [item.y,item.second] : [item.y]);
    const bottomValue = plotted.length ? Math.min(...plotted) : 0;
    const topValue = plotted.length ? Math.max(...plotted) : 1;
    const margin = Math.max((topValue-bottomValue)*.08, Math.abs(topValue)*.004, .0000000001);
    const min = bottomValue - margin;
    const max = topValue + margin;
    const yt = y => bottom-(bottom-top)*(y-min)/(max-min);
    const first = shown[0]?.stamp ?? 0, last = shown.at(-1)?.stamp ?? first;
    const xt = item => first === last ? (left+right)/2 : left+(right-left)*(item.stamp-first)/(last-first);
    ctx.font = '10px ui-monospace, monospace';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 1;
    for (let tick = 0; tick <= 4; tick += 1) {
      const y = top+(bottom-top)*tick/4;
      ctx.strokeStyle = border;
      ctx.beginPath();
      ctx.moveTo(left,y+.5);
      ctx.lineTo(right,y+.5);
      ctx.stroke();
      if (shown.length) {
        ctx.fillStyle = muted;
        ctx.fillText(valueFormat(max-(max-min)*tick/4),right+6,y);
      }
    }
    const count = width > 500 ? 6 : 4;
    for (let tick = 0; tick < count; tick += 1) {
      const x = left+(right-left)*tick/(count-1);
      ctx.strokeStyle = border;
      ctx.beginPath();
      ctx.moveTo(x+.5,top);
      ctx.lineTo(x+.5,bottom);
      ctx.stroke();
      if (shown.length) {
        const stamp = first + (last - first) * tick/(count-1);
        const label = new Intl.DateTimeFormat('fr-FR',{ day:'numeric',month:'short',timeZone:'UTC' }).format(new Date(stamp));
        ctx.fillStyle = muted;
        ctx.fillText(label,x-(tick === 0 ? 0 : ctx.measureText(label).width/2),bottom+15);
      }
    }
    if (!shown.length) return;
    ctx.beginPath();
    shown.forEach((item,i) => i ? ctx.lineTo(xt(item),yt(item.y)) : ctx.moveTo(xt(item),yt(item.y)));
    if (shown.length > 1) {
      ctx.lineTo(xt(shown.at(-1)),bottom);
      ctx.lineTo(xt(shown[0]),bottom);
      ctx.closePath();
      const shade = ctx.createLinearGradient(0,top,0,bottom);
      shade.addColorStop(0,`${accent}40`);
      shade.addColorStop(1,`${accent}04`);
      ctx.fillStyle = shade;
      ctx.fill();
      ctx.beginPath();
      shown.forEach((item,i) => i ? ctx.lineTo(xt(item),yt(item.y)) : ctx.moveTo(xt(item),yt(item.y)));
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.65;
      ctx.lineJoin = 'round';
      ctx.stroke();
    } else {
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(xt(shown[0]),yt(shown[0].y),3,0,Math.PI*2);
      ctx.fill();
    }
    if (field === 'comparison' && shown.length > 1) {
      ctx.strokeStyle = theme.getPropertyValue('--purple').trim();
      ctx.lineWidth = 1.65;
      ctx.setLineDash([4,3]);
      ctx.beginPath();
      shown.forEach((item,i) => i ? ctx.lineTo(xt(item),yt(item.second)) : ctx.moveTo(xt(item),yt(item.second)));
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (index < 0) return;
    const point = shown[index];
    ctx.strokeStyle = muted;
    ctx.lineWidth = 1;
    ctx.setLineDash([3,4]);
    ctx.beginPath();
    ctx.moveTo(xt(point),top);
    ctx.lineTo(xt(point),bottom);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = accent;
    ctx.strokeStyle = fill;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(xt(point),yt(point.y),4,0,Math.PI*2);
    ctx.fill();
    ctx.stroke();
  }
  function select(indexNew) {
    if (index === indexNew) return;
    index = indexNew;
    const point = shown[index];
    tip.hidden = !point;
    if (point) tip.textContent = field === 'comparison'
      ? `${date(point.date)} · ${state.symbol} ${number(point.y)} · ${comparisonSymbol()} ${number(point.second)}`
      : `${date(point.date)} · ${valueFormat(point.y)}`;
    paint();
  }
  canvas.addEventListener('pointermove', event => {
    if (!layout || !shown.length) return;
    const fraction = Math.max(0,Math.min(1,(event.offsetX-layout.left)/(layout.right-layout.left)));
    const stamp = shown[0].stamp + fraction*(shown.at(-1).stamp-shown[0].stamp);
    const closest = shown.reduce((best,item,i) => Math.abs(item.stamp-stamp) < Math.abs(shown[best].stamp-stamp) ? i : best, 0);
    select(closest);
  });
  canvas.addEventListener('pointerleave', () => select(-1));
  canvas.addEventListener('blur', () => select(-1));
  canvas.addEventListener('keydown', event => {
    if (!shown.length || !['ArrowLeft','ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    if (index < 0) select(shown.length-1);
    else select(Math.max(0,Math.min(shown.length-1,index+(event.key === 'ArrowRight' ? 1 : -1))));
  });
  const resize = new ResizeObserver(paint);
  resize.observe(canvas);
  chartCleanup = () => resize.disconnect();
  if (total) paint();
  else requestAnimationFrame(paint);
}
const routePages = { market: marketPage, asset: assetPage, institution: institutionPage, targets: targetPage,
  technical: technicalPage, onchain: researchPage, fundamental: researchPage, macro: researchPage, tokenomics: researchPage,
  ranking: rankingPage, calendar: calendarPage, simulation: simulationPage, history: historyPage, alerts: alertsPage, settings: settingsPage };
function navRender() {
  const active = state.route === 'asset' ? 'market' : state.route;
  $('#navigation').innerHTML = navGroups.map(([group, entries]) =>
    `<div class="nav-group"><p class="nav-caption">${group}</p>${entries.map(([key,label,image]) =>
      `<a href="#${key}" class="nav-item"${active === key ? ' aria-current="page"' : ''}>${icon(image)}${label}</a>`).join('')}</div>`).join('');
}
function setTheme(theme) {
  state.theme = theme === 'light' ? 'light' : 'dark';
  document.documentElement.dataset.theme = state.theme;
  const toggle = $('#theme');
  toggle.setAttribute('aria-label', state.theme === 'dark' ? 'Activer le thème clair' : 'Activer le thème sombre');
  toggle.title = toggle.getAttribute('aria-label');
  setLocal('theme', state.theme);
}
function actionStatus() {
  const stamp = marketTimestamp();
  const age = ageMs(stamp);
  const notice = $('#live-status');
  let [status, label] = ['missing', state.dashboardLoaded ? 'Données indisponibles' : 'Chargement'];
  if (stamp) {
    if (age <= 15*60_000 && navigator.onLine) [status,label] = ['fresh','Relevé récent'];
    else if (age < 30*60_000 && navigator.onLine) [status,label] = ['stale','Actualisation retardée'];
    else [status,label] = ['stale','Données périmées'];
  }
  if (!navigator.onLine) [status,label] = ['offline','Hors connexion'];
  notice.dataset.status = status;
  notice.querySelector('span + span').textContent = label;
  notice.title = `${label}${stamp ? ` · ${time(stamp)}` : ''}`;
  notice.setAttribute('aria-label', notice.title);
  const liveProviders = assets.map(item => sourceText(market(item.symbol).source));
  const coingecko = liveProviders.some(item => /coingecko/i.test(item)) ?
    ext('https://www.coingecko.com/en/api','Données de marché fournies par CoinGecko') : '';
  const coinmetrics = state.snapshot ? ext('https://docs.coinmetrics.io/community-data','Coin Metrics — CC BY-NC 4.0') : '';
  $('#footer-source').innerHTML = [coingecko,coinmetrics].filter(Boolean).join(' · ');
}
function render({ syncNav = false } = {}) {
  chartCleanup?.();
  chartCleanup = null;
  const page = routePages[state.route] ?? marketPage;
  app.classList.toggle('compact', state.compact);
  document.documentElement.dataset.theme = state.theme;
  for (const button of $('#currency').querySelectorAll('button')) button.setAttribute('aria-pressed', String(button.dataset.currency === state.currency));
  const breadcrumb = state.route === 'asset' ? asset().name : labels[state.route];
  $('#breadcrumb').textContent = breadcrumb ?? labels.market;
  document.title = `${breadcrumb ?? labels.market} | Crypto Lab — Institutional Intelligence`;
  if (syncNav) navRender();
  actionStatus();
  app.innerHTML = page(state.route);
  drawChart();
}
function repaintWithForm() {
  const drafts = ['simulation-form','review-form','weights-form'].flatMap(id => {
    const form = document.getElementById(id);
    if (!form) return [];
    const entries = Object.fromEntries(new FormData(form));
    return [{ id, entries, selected: id === 'review-form' ? $('#review-candidate')?.value : null }];
  });
  const active = document.activeElement;
  const focus = active?.form?.id && active?.name ? [active.form.id,active.name] : null;
  render();
  for (const { id, entries, selected } of drafts) {
    const form = document.getElementById(id);
    if (!form) continue;
    for (const [name,value] of Object.entries(entries)) {
      const input = form.elements.namedItem(name);
      if (input) input.value = value;
    }
    if (id === 'review-form' && selected) $('#review-candidate').value = selected;
  }
  if (drafts.some(item => item.id === 'simulation-form')) {
    syncSliders();
    calculateSimulation();
  }
  if (focus) document.getElementById(focus[0])?.elements.namedItem(focus[1])?.focus({ preventScroll: true });
}
function drawer(open, focusMenu = false) {
  document.body.classList.toggle('drawer-open',open);
  $('#drawer-overlay').hidden = !open;
  $('#mobile-menu').setAttribute('aria-expanded',String(open));
  $('#mobile-menu').setAttribute('aria-label',open ? 'Fermer la navigation' : 'Ouvrir la navigation');
  if (open) $('#sidebar a')?.focus();
  else if (focusMenu && $('#mobile-menu').getClientRects().length) $('#mobile-menu').focus();
}
function setCurrency(value) {
  if (!['EUR','USD'].includes(value)) return;
  state.currency = value;
  setLocal('currency',state.currency);
  repaintWithForm();
}
function setAsset(symbol) {
  if (!permittedAsset(symbol) || symbol === state.symbol) return;
  state.symbol = symbol;
  state.targetDate = '';
  state.zoom = 1;
}
function currentRoute({ initial = false } = {}) {
  const [route, symbol] = location.hash.slice(1).split('/');
  if (route === 'main') return;
  state.route = Object.hasOwn(routePages,route) ? route : 'market';
  setAsset(symbol);
  drawer(false);
  render({ syncNav: true });
  if (!initial) {
    window.scrollTo({ top: 0, behavior: 'auto' });
    app.focus({ preventScroll: true });
  }
  loadViewData();
}
let archivePending;
function loadArchive() {
  if (archivePending || (state.timeline && state.marketAlerts)) return;
  archivePending = Promise.allSettled([
    publicData('analysis-history.json','timeline').then(value => { if (value) state.timeline = value; }),
    publicData('market-alerts.json','alerts').then(value => { if (value) state.marketAlerts = value; })
  ]).finally(() => {
    archivePending = null;
    if (['history','alerts','settings'].includes(state.route)) repaintWithForm();
  });
}
function updateRanking() {
  const history = state.publicSeries.get(state.symbol) ?? series();
  state.reliabilityRank = analystRanking(records(), { [state.symbol]: history }, { symbol: state.symbol });
}
function loadViewData() {
  const route = state.route;
  if (!['macro','calendar'].includes(route)) void fetchSeries(state.symbol, route !== 'ranking');
  if (['history','alerts','settings'].includes(route)) loadArchive();
  if (route === 'history' && state.historyMode === 'comparison') void fetchSeries(comparisonSymbol(),false).then(() => {
    if (state.route === 'history' && state.historyMode === 'comparison') repaintWithForm();
  });
  if (route === 'institution') {
    void fetchSeries(state.symbol, false).then(() => {
      updateRanking();
      if (state.route === 'institution') repaintWithForm();
    });
  }
}
function formAction(event) {
  const target = event.target;
  if (!(target instanceof HTMLFormElement)) return;
  event.preventDefault();
  if (target.id === 'simulation-form') calculateSimulation();
  if (target.id === 'review-form') exportReview(target);
  if (target.id === 'weights-form') {
    const output = $('#weights-message');
    const weights = Object.fromEntries([...new FormData(target)].map(([key,value]) => [key,Number(value)]));
    if (Math.abs(Object.values(weights).reduce((a,b) => a+b,0) - 100) > .001) {
      output.textContent = 'Le total des poids doit être égal à 100 %.';
      return;
    }
    state.weights[`${state.symbol}:${state.weightHorizon}`] = weights;
    setLocal('weights',state.weights);
    output.textContent = 'Pondérations enregistrées.';
  }
}
const controlValues = {
  'institution-date':'targetDate', 'institution-scenario':'institutionalScenario', 'projection-horizon':'projection',
  'simulation-choice':'simulation', 'backtest-horizon':'backtestDays', 'history-mode':'historyMode',
  'weight-horizon':'weightHorizon', 'compare-symbol':'comparison'
};
app.addEventListener('submit', formAction);
app.addEventListener('input', event => {
  if (event.target.matches('[data-slider]')) changeSlider(event.target);
  if (event.target.matches('[data-sim-number]')) { syncSliders(); calculateSimulation(); }
});
app.addEventListener('change', event => {
  const { id, value } = event.target;
  if (id === 'asset-choice' && permittedAsset(value)) {
    location.hash = `${state.route}/${value}`;
    return;
  }
  if (id === 'settings-currency') return setCurrency(value);
  if (id === 'settings-theme') { setTheme(value); render(); return; }
  if (id === 'settings-compact') { state.compact = event.target.checked; setLocal('compact',state.compact); return; }
  if (id === 'review-candidate') return fillReview();
  if (controlValues[id]) {
    state[controlValues[id]] = value;
    state.zoom = 1;
    render();
    document.getElementById(id)?.focus({ preventScroll: true });
    if (id === 'compare-symbol' || id === 'history-mode') loadViewData();
  }
});
app.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  const { watch, detail, period, zoom, alertFilter } = button.dataset;
  if (watch) {
    setAsset(watch);
    render();
    app.querySelector(`[data-watch="${watch}"]`)?.focus({ preventScroll: true });
    loadViewData();
  }
  if (detail && permittedAsset(detail)) location.hash = `asset/${detail}`;
  if (period) {
    state.period = period;
    state.zoom = 1;
    render();
    app.querySelector(`[data-period="${period}"]`)?.focus({ preventScroll: true });
  }
  if (zoom) {
    state.zoom = Math.max(1, Math.min(16, state.zoom * (zoom === '1' ? 2 : .5)));
    render();
    app.querySelector(`[data-zoom="${zoom}"]:not(:disabled)`)?.focus({ preventScroll: true });
  }
  if (alertFilter) { state.alertFilter = alertFilter; render(); }
  if (button.id === 'fill-market') fillMarket();
  if (button.id === 'reset-weights') {
    delete state.weights[`${state.symbol}:${state.weightHorizon}`];
    setLocal('weights',state.weights);
    render();
    $('#reset-weights')?.focus();
  }
});
$('#navigation').addEventListener('click', event => {
  const item = event.target.closest('a');
  if (item && item.hash === location.hash) drawer(false,true);
});
$('.skip-link').addEventListener('click', event => { event.preventDefault(); app.focus(); });
$('#currency').addEventListener('click', event => setCurrency(event.target.closest('button')?.dataset.currency));
$('#theme').innerHTML = icon('theme');
$('#theme').addEventListener('click', () => { setTheme(state.theme === 'dark' ? 'light' : 'dark'); repaintWithForm(); });
$('#refresh').innerHTML = icon('refresh');
$('#refresh').addEventListener('click', () => {
  void refreshData({reloadInstitution:true});
  loadViewData();
});
$('#mobile-menu').innerHTML = icon('menu');
$('#mobile-menu').addEventListener('click', () => drawer(!document.body.classList.contains('drawer-open'),true));
$('#drawer-overlay').addEventListener('click', () => drawer(false,true));
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && document.body.classList.contains('drawer-open')) drawer(false,true);
});
window.addEventListener('hashchange', () => currentRoute());
window.addEventListener('online', () => { void refreshData(); loadViewData(); });
window.addEventListener('offline', actionStatus);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) void refreshData();
});
setInterval(() => { if (!document.hidden) void refreshData(); }, quotePeriod);
setInterval(actionStatus, 60_000);
setTheme(state.theme);
currentRoute({ initial: true });
void refreshData();
