export { SIMULATIONS, simulate } from './simulations.js';

const DAY = 86_400_000;
const STANDARD_LOOKBACK = 1460;
const MIN_WINDOWS = 30;
const MIN_NON_OVERLAPPING = 6;
const MIN_RANK = 5;
const CLOCK = () => new Date().toISOString();
const PILLARS = ['institution', 'fundamental', 'onchain', 'technical', 'macro', 'tokenomics'];

export const DEFAULT_WEIGHTS = Object.freeze({
  institution: 30, fundamental: 20, onchain: 15, technical: 15, macro: 10, tokenomics: 10,
});

export const PROJECTION_DAYS = Object.freeze([7, 30, 90, 180, 365]);
export const SCENARIOS = Object.freeze([
  { id: 'capitulation', label: 'Capitulation', quantile: .05 },
  { id: 'bearish', label: 'Baissier', quantile: .20 },
  { id: 'conservative', label: 'Conservateur', quantile: .35 },
  { id: 'central', label: 'Central', quantile: .50 },
  { id: 'bullish', label: 'Haussier', quantile: .80 },
  { id: 'euphoria', label: 'Euphorie', quantile: .95 },
]);

const FUNDAMENTALS = {
  BTC: {
    catalysts: ['Adoption institutionnelle mesurable', 'Flux nets durables vers les ETF spot'],
    risks: ['Retournement de la liquidité', 'Concentration des flux et dépendance au cycle du minage'],
    invalidation: 'Réexaminer le modèle après un changement du régime réglementaire, des ETF ou des règles d’émission.',
  },
  XRP: {
    catalysts: ['Hausse documentée des transactions économiques utilisant XRP'],
    risks: ['Libérations d’escrow', 'Décorrélation entre activité de Ripple et demande de XRP'],
    invalidation: 'Réexaminer après un changement d’offre, d’accès aux marchés ou d’usage effectif de XRP.',
  },
  HBAR: {
    catalysts: ['Passage de projets pilotes à des usages en production mesurables'],
    risks: ['Concentration des transactions', 'Écart entre annonces et usage observé', 'Distribution de l’offre'],
    invalidation: 'Réexaminer si les sources de transactions ou le régime de distribution changent.',
  },
  WLFI: {
    catalysts: ['Clarification des droits économiques de WLFI', 'Amélioration vérifiable de la liquidité de WLFI'],
    risks: ['Concentration des détenteurs', 'Déblocages et dilution', 'Évolution des règles de transfert'],
    invalidation: 'Réexaminer après un déblocage, un changement de transférabilité ou un changement des droits du token.',
  },
  DOGE: {
    catalysts: ['Usage de paiement observable', 'Hausse durable de la liquidité'],
    risks: ['Sensibilité au sentiment', 'Concentration', 'Émission continue'],
    invalidation: 'Réexaminer après une rupture du régime de liquidité ou un changement des règles d’émission.',
  },
  ADA: {
    catalysts: ['Croissance mesurable de l’activité économique des applications Cardano'],
    risks: ['Risque d’exécution du protocole', 'Concurrence', 'Faible profondeur de marché'],
    invalidation: 'Réexaminer après un changement significatif de l’usage, du staking ou de l’émission.',
  },
};

function positive(value) {
  return Number.isFinite(value) && value > 0;
}

function bounded(value, min, max) {
  return Number.isFinite(value) && value >= min && value <= max;
}

function dayNumber(input) {
  const text = input instanceof Date && !Number.isNaN(input.getTime())
    ? input.toISOString()
    : input;
  if (typeof text !== 'string' || !/^\d{4}-\d{2}-\d{2}(?:$|T)/.test(text)) {
    return null;
  }
  if (text.length > 10 && !Number.isFinite(Date.parse(text))) return null;
  const date = text.slice(0, 10);
  const number = Date.parse(date + 'T00:00:00Z') / DAY;
  if (!Number.isFinite(number) || new Date(number * DAY).toISOString().slice(0, 10) !== date) {
    return null;
  }
  return number;
}

function iso(day) {
  return new Date(day * DAY).toISOString().slice(0, 10);
}

function quantile(sorted, q) {
  if (!sorted.length) return null;
  const index = (sorted.length - 1) * q;
  const below = Math.floor(index);
  const above = Math.ceil(index);
  return sorted[below] + (sorted[above] - sorted[below]) * (index - below);
}

function sortedNumbers(values) {
  return [...values].sort((a, b) => a - b);
}

function average(values) {
  return values.length ? values.reduce((total, value) => total + value, 0) / values.length : null;
}

function stddev(values, sample = false) {
  if (values.length <= Number(sample)) return null;
  const center = average(values);
  return Math.sqrt(values.reduce((total, value) => total + (value - center) ** 2, 0)
    / (values.length - Number(sample)));
}

function percent(next, previous) {
  return positive(previous) && Number.isFinite(next) ? 100 * (next / previous - 1) : null;
}

function normalizeHistory(input) {
  const byDay = new Map();
  const points = Array.isArray(input) ? input : input?.points;
  for (const point of Array.isArray(points) ? points : []) {
    const day = dayNumber(point?.date);
    if (day === null || !positive(point.close)) continue;
    const consistent = positive(point.low) && positive(point.high)
      && point.low <= point.close && point.high >= point.close;
    byDay.set(day, {
      ...point,
      day,
      date: iso(day),
      high: consistent ? point.high : null,
      low: consistent ? point.low : null,
      volume: Number.isFinite(point.volume) && point.volume >= 0 ? point.volume : null,
    });
  }
  return [...byDay.values()].sort((a, b) => a.day - b.day);
}

function contiguousTail(series) {
  let start = series.length - 1;
  while (start > 0 && series[start].day === series[start - 1].day + 1) start--;
  return series.slice(Math.max(0, start));
}

function emaSeries(values, period) {
  if (values.length < period) return [];
  const alpha = 2 / (period + 1);
  const output = [average(values.slice(0, period))];
  for (const value of values.slice(period)) {
    const previous = output.at(-1);
    output.push(previous + alpha * (value - previous));
  }
  return output;
}

function wilderAverage(values, period) {
  if (values.length < period) return null;
  let smoothed = average(values.slice(0, period));
  for (const value of values.slice(period)) {
    smoothed += (value - smoothed) / period;
  }
  return smoothed;
}

function relativeStrength(prices) {
  const changes = prices.slice(1).map((value, index) => value - prices[index]);
  const gains = wilderAverage(changes.map(value => Math.max(value, 0)), 14);
  const losses = wilderAverage(changes.map(value => Math.max(-value, 0)), 14);
  if (gains === null || losses === null) return null;
  if (losses === 0) return gains === 0 ? 50 : 100;
  return 100 - 100 / (1 + gains / losses);
}

function macdAnalysis(prices) {
  const fast = emaSeries(prices, 12);
  const slow = emaSeries(prices, 26);
  const line = slow.map((value, index) => fast[index + 14] - value);
  const value = line.at(-1) ?? null;
  const signal = emaSeries(line, 9).at(-1) ?? null;
  return { value, signal, histogram: signal === null ? null : value - signal };
}

function trend(change) {
  if (change === null) return null;
  if (change > .5) return 'Haussière';
  if (change < -.5) return 'Baissière';
  return 'Latérale';
}

export function technicalAnalysis(input) {
  const all = normalizeHistory(input);
  const series = contiguousTail(all);
  const closes = series.map(point => point.close);
  const last = series.at(-1);
  const sma = Object.fromEntries([20, 50, 100, 200]
    .map(period => [period, closes.length >= period ? average(closes.slice(-period)) : null]));
  const window20 = closes.slice(-20);
  const spread = window20.length === 20 ? stddev(window20) : null;
  const bollinger = { middle: sma[20], upper: null, lower: null };
  if (spread !== null) {
    bollinger.upper = sma[20] + 2 * spread;
    bollinger.lower = sma[20] - 2 * spread;
  }
  const rsi = relativeStrength(closes);
  const macd = macdAnalysis(closes);
  const recentCloses = closes.slice(-31);
  const dailyLogReturns = recentCloses.slice(1)
    .map((value, index) => Math.log(value / recentCloses[index]));
  const volatility = dailyLogReturns.length === 30
    ? 100 * Math.sqrt(365) * stddev(dailyLogReturns, true)
    : null;
  const momentum = closes.length > 14 ? percent(closes.at(-1), closes.at(-15)) : null;

  const atrDays = contiguousTail(series.filter(point => point.high !== null && point.low !== null));
  const ranges = atrDays.slice(1).map((point, index) => Math.max(
    point.high - point.low,
    Math.abs(point.high - atrDays[index].close),
    Math.abs(point.low - atrDays[index].close),
  ));
  const atr = atrDays.at(-1)?.day === last?.day ? wilderAverage(ranges, 14) : null;
  const ohlc20 = atrDays.at(-1)?.day === last?.day && atrDays.length >= 20 ? atrDays.slice(-20) : [];
  const support = ohlc20.length ? Math.min(...ohlc20.map(point => point.low)) : null;
  const resistance = ohlc20.length ? Math.max(...ohlc20.map(point => point.high)) : null;
  const fibonacci = support === null ? [] : [.236, .382, .5, .618, .786]
    .map(ratio => ({ ratio, price: resistance - (resistance - support) * ratio }));

  const priorVolumes = series.slice(-21, -1).map(point => point.volume);
  const average20 = priorVolumes.length === 20 && priorVolumes.every(value => value !== null)
    ? average(priorVolumes)
    : null;
  const volume = {
    last: last?.volume ?? null,
    average20,
    ratio: last?.volume != null && positive(average20) ? last.volume / average20 : null,
  };
  const differences = [20, 50, 200].map(period => percent(last?.close, sma[period]));
  const trends = {
    short: trend(differences[0]), medium: trend(differences[1]), long: trend(differences[2]),
  };
  const movingScore = differences.every(Number.isFinite)
    ? 50 + 50 * average(differences.map(value => Math.tanh(value / 10)))
    : null;
  const macdScore = last && macd.histogram !== null
    ? 50 + 50 * Math.tanh((macd.histogram / last.close) / .02)
    : null;
  const score = [rsi, movingScore, macdScore].every(Number.isFinite)
    ? .25 * rsi + .5 * movingScore + .25 * macdScore
    : null;

  return {
    asOf: last?.date ?? null, observations: series.length,
    rsi, macd, sma, bollinger, atr, volatility, momentum, volume,
    support, resistance, fibonacci, trends, score, close: last?.close ?? null,
  };
}

function first(...fields) {
  return fields.find(field => field != null && field !== '') ?? null;
}

function pin(value) {
  return String(value ?? '').normalize('NFKD').replace(/\p{Diacritic}/gu, '')
    .toLowerCase().trim().replace(/[^a-z0-9]+/g, ' ').trim();
}

function scenarioKey(value) {
  const key = pin(value);
  if (['central', 'base', 'base case', 'consensus central', 'scenario central'].includes(key)) return 'central';
  if (['bull', 'bull case', 'bullish', 'haussier', 'scenario haussier'].includes(key)) return 'bull';
  if (['bear', 'bear case', 'bearish', 'baissier', 'scenario baissier'].includes(key)) return 'bear';
  return key || null;
}

function https(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password;
  } catch {
    return false;
  }
}

function validRecords(input, asOf) {
  const now = Date.parse(asOf);
  if (!Number.isFinite(now)) return [];
  const records = Array.isArray(input) ? input : input?.records ?? input?.forecasts;
  const output = [];
  for (const record of Array.isArray(records) ? records : []) {
    if (!record || typeof record !== 'object') continue;
    const symbol = String(first(record.symbol, record.asset, record.ticker) ?? '').toUpperCase();
    const institution = first(record.institution, record.organisation, record.organization);
    const institutionKey = pin(first(record.sourceGroup, record.institutionId, institution));
    const price = first(record.price, record.targetPrice, record.target);
    const currency = String(first(record.currency, record.devise) ?? '').toUpperCase();
    const publishedAt = first(record.publishedAt, record.publicationDate, record.published);
    const publicationDay = dayNumber(publishedAt);
    const timestamp = Date.parse(publishedAt);
    const target = dayNumber(first(record.targetDate, record.horizonDate, record.deadline));
    const scenario = scenarioKey(record.scenario);
    const verification = pin(first(record.verification, record.status, record.verificationStatus));
    const kind = pin(record.kind) === 'peak' ? 'peak' : 'endpoint';
    const sourceUrl = first(record.sourceUrl, record.publicationUrl, record.url, record.source?.url);
    if (!symbol || !institutionKey || !positive(price) || !['USD', 'EUR'].includes(currency)
      || publicationDay === null || !Number.isFinite(timestamp) || timestamp > now || target === null
      || target <= publicationDay || !scenario || !['verified', 'verifie'].includes(verification)
      || !https(sourceUrl)) continue;
    output.push({
      ...record, symbol, institution, institutionKey, analyst: first(record.analyst, record.author),
      price, currency, publishedAt, publicationDay, timestamp, target, targetDate: iso(target),
      scenario, kind, verification: 'verified', sourceUrl,
    });
  }
  return output.sort((left, right) => left.timestamp - right.timestamp);
}

function fxRate(fx) {
  const rate = typeof fx === 'number' ? fx : fx?.usdToEur;
  return positive(rate) ? rate : null;
}

function convert(price, from, to, fx) {
  if (from === to) return price;
  const rate = fxRate(fx);
  if (rate === null) return null;
  return from === 'USD' ? price * rate : price / rate;
}

function horizonBucket(days) {
  if (days <= 30) return '≤ 30 j';
  if (days <= 90) return '31–90 j';
  if (days <= 180) return '91–180 j';
  if (days <= 366) return '181–366 j';
  return '> 366 j';
}

export function consensusDates(input, { symbol, asOf = CLOCK(), kind = 'endpoint', scenario } = {}) {
  const today = dayNumber(asOf);
  return [...new Set(validRecords(input, asOf)
    .filter(record => (!symbol || record.symbol === symbol) && record.target >= today
      && record.kind === kind && (!scenario || record.scenario === scenarioKey(scenario)))
    .map(record => record.targetDate))].sort();
}

export function getConsensus(input, {
  symbol, targetDate, currency = 'USD', scenario = 'central', asOf = CLOCK(), fx, ranks = [],
} = {}) {
  const date = dayNumber(targetDate);
  const key = scenarioKey(scenario);
  const groups = new Map();
  if (symbol && date !== null && date >= dayNumber(asOf) && ['USD', 'EUR'].includes(currency)) {
    for (const record of validRecords(input, asOf)) {
      if (record.symbol !== symbol || record.target !== date || record.scenario !== key
        || record.kind !== 'endpoint') continue;
      const group = groups.get(record.institutionKey);
      if (!group || group[0].timestamp < record.timestamp) {
        groups.set(record.institutionKey, [record]);
      } else if (group[0].timestamp === record.timestamp) {
        group.push(record);
      }
    }
  }
  let conflicts = 0;
  const records = [];
  for (const group of groups.values()) {
    const targets = new Set(group.map(record => JSON.stringify([record.price, record.currency])));
    if (targets.size > 1) {
      conflicts++;
      continue;
    }
    const record = group[0];
    const converted = convert(record.price, record.currency, currency, fx);
    if (positive(converted)) records.push({ ...record, converted });
  }

  const prices = sortedNumbers(records.map(record => record.converted));
  const weights = records.map(record => {
    const rank = ranks.find(item => item.eligible && item.institutionKey === record.institutionKey
      && item.analyst === record.analyst && item.symbol === record.symbol
      && item.currency === record.currency
      && item.horizon === horizonBucket(record.target - record.publicationDay));
    return rank && Number.isFinite(rank.mape) ? 1 / (1 + rank.mape / 100) : null;
  });
  const weightedMean = records.length >= 2 && weights.every(positive)
    ? records.reduce((total, record, index) => total + weights[index] * record.converted, 0)
      / weights.reduce((total, weight) => total + weight, 0)
    : null;
  const ageDays = average(records.map(record => dayNumber(asOf) - record.publicationDay));

  return {
    count: records.length, currency, targetDate: date === null ? null : iso(date),
    scenario: key, records, conflicts, fxApplied: records.some(record => record.currency !== currency),
    mean: average(prices), median: quantile(prices, .5),
    min: prices[0] ?? null, max: prices.at(-1) ?? null, dispersion: stddev(prices), ageDays, weightedMean,
  };
}

export function classifyScore(score) {
  if (!bounded(score, 0, 100)) return null;
  if (score < 20) return 'Extrêmement baissier';
  if (score < 40) return 'Baissier';
  if (score < 60) return 'Neutre';
  if (score < 80) return 'Haussier';
  return 'Extrêmement haussier';
}

export function defaultWeightsFor({ symbol, days } = {}) {
  const weights = { ...DEFAULT_WEIGHTS };
  if (Number.isFinite(days) && days <= 30) {
    weights.institution -= 5;
    weights.technical += 5;
  }
  if (Number.isFinite(days) && days >= 180) {
    weights.technical -= 5;
    weights.fundamental += 5;
  }
  if (symbol === 'WLFI') {
    weights.institution -= 5;
    weights.tokenomics += 5;
  }
  return weights;
}

function uniqueSources(sources) {
  const names = sources.map(source => (typeof source === 'string' ? source
    : first(source?.sourceGroup, source?.name, source?.source, source?.url))).filter(Boolean);
  return [...new Set(names)];
}

export function consensusScore(pillars = {}, weights = DEFAULT_WEIGHTS) {
  const selected = PILLARS.map(key => {
    const entry = pillars[key] ?? {};
    return {
      key, weight: bounded(weights[key], 0, 100) ? weights[key] : 0,
      score: bounded(entry.score, 0, 100) ? entry.score : null,
      quality: bounded(entry.quality, 0, 100) ? entry.quality : null,
      sources: uniqueSources(Array.isArray(entry.sources) ? entry.sources : []),
    };
  });
  const total = selected.reduce((sum, entry) => sum + entry.weight, 0);
  const available = selected.filter(entry => entry.weight > 0 && entry.score !== null);
  const observedWeight = available.reduce((sum, entry) => sum + entry.weight, 0);
  const qualityWeight = available.reduce((sum, entry) => sum + (entry.quality ?? 0) * entry.weight, 0);
  const coverage = total > 0 ? 100 * observedWeight / total : 0;
  const quality = total > 0 ? qualityWeight / total : null;
  const observedScore = observedWeight > 0
    ? available.reduce((sum, entry) => sum + entry.score * entry.weight, 0) / observedWeight
    : null;
  const score = coverage >= 70 && available.length >= 3 ? observedScore : null;
  const sourceCount = uniqueSources(selected.flatMap(entry => entry.sources)).length;
  const confidence = score === null ? 'Insuffisante'
    : coverage >= 90 && quality >= 80 && sourceCount >= 4 ? 'Élevée'
    : quality >= 55 && sourceCount >= 2 ? 'Modérée' : 'Faible';

  return {
    score, observedScore, coverage, quality, confidence, sourceCount,
    classification: classifyScore(score), pillars: selected,
    coveredPillars: available.length, eligiblePillars: selected.filter(entry => entry.weight > 0).length,
  };
}

function metricRows(input) {
  const rows = Array.isArray(input) ? input : input?.rows ?? input?.metrics;
  return Array.isArray(rows) ? rows : [];
}

function sourcedPillar(input) {
  const sources = uniqueSources([
    ...metricRows(input).map(row => first(row?.source, row?.url)),
    ...(Array.isArray(input?.sources) ? input.sources : []),
  ]);
  return {
    score: sources.length && bounded(input?.score, 0, 100) ? input.score : null,
    quality: bounded(input?.quality, 0, 100) ? input.quality : null,
    sources,
  };
}

function directionFromMetrics(input, scales, latestDay) {
  const basic = sourcedPillar(input);
  if (basic.score !== null) return basic;
  const comparable = new Map();
  for (const row of metricRows(input)) {
    const metric = row?.metricId;
    const scale = Object.hasOwn(scales, metric) ? scales[metric] : null;
    const observed = dayNumber(row?.updatedAt);
    const prior = dayNumber(row?.comparisonAt);
    if (!scale || !Number.isFinite(row.value) || !Number.isFinite(row.comparisonValue)
      || typeof row.source !== 'string' || !https(row.url)
      || observed === null || prior === null
      || observed - prior < scale.minInterval || observed - prior > scale.maxInterval
      || (latestDay !== null && (latestDay - observed > scale.maxAge || observed > latestDay))) continue;
    const change = scale.percentage
      ? percent(row.value, row.comparisonValue)
      : row.value - row.comparisonValue;
    if (change === null || !Number.isFinite(change)) continue;
    const existing = comparable.get(metric);
    if (!existing || observed > existing.observed) {
      comparable.set(metric, { observed, score: 50 + 50 * Math.tanh(change / scale.units), source: row.source });
    }
  }
  const observations = [...comparable.values()];
  if (!observations.length) return basic;
  return {
    score: average(observations.map(metric => metric.score)),
    quality: 75 * observations.length / Object.keys(scales).length,
    sources: basic.sources,
  };
}

const NETWORK_SCALE = {
  activeAddresses: { units: 35, percentage: true, maxAge: 7, minInterval: 7, maxInterval: 7 },
  transactions: { units: 35, percentage: true, maxAge: 7, minInterval: 7, maxInterval: 7 },
};
const MACRO_SCALE = {
  fedFunds: { units: -.50, maxAge: 45, minInterval: 28, maxInterval: 33 },
  treasury10y: { units: -.75, maxAge: 15, minInterval: 28, maxInterval: 33 },
  broadDollar: { units: -5, percentage: true, maxAge: 15, minInterval: 28, maxInterval: 33 },
};

export function buildPillars({
  symbol, market = {}, technical = {}, consensus, snapshot = {}, history, asOf,
} = {}) {
  const sources = uniqueSources((consensus?.records ?? []).map(record => record.institution));
  const today = dayNumber(asOf ?? snapshot.generatedAt ?? market.updatedAt ?? CLOCK());
  const quoteDay = dayNumber(market.updatedAt);
  const usableQuote = today !== null && quoteDay !== null && today - quoteDay >= 0 && today - quoteDay <= 1;
  const spot = consensus?.currency === 'EUR' ? market.eur : market.usd;
  const change = consensus?.count >= 2 && usableQuote ? percent(consensus.median, spot) : null;
  const historySource = typeof history?.source === 'string' ? history.source
    : first(history?.source?.name, history?.source?.url);
  const technicalDay = dayNumber(technical.asOf);
  const hasTech = Number.isFinite(technical.score) && (technicalDay === null || today === null
    || (technicalDay <= today && today - technicalDay <= 3));
  const tokenomics = sourcedPillar(snapshot.tokenomics?.[symbol]);
  const marketDay = dayNumber(market.dailyMetricsAt ?? market.updatedAt);
  const dilution = dilutionRisk(market);
  if (symbol === 'WLFI' && tokenomics.score === null && dilution && market.source
    && today !== null && marketDay !== null && today - marketDay >= 0 && today - marketDay <= 7) {
    tokenomics.score = 50 * (1 - dilution.uncirculatedShare / 100);
    tokenomics.quality = dilution.basis === 'Offre totale publiée' ? 65 : 40;
    tokenomics.sources = uniqueSources([...tokenomics.sources, market.source]);
  }
  return {
    institution: {
      score: change === null ? null : 50 + 50 * Math.tanh(change / 50),
      quality: change === null ? null : 100 * Math.min(1, consensus.count / 4)
        * Math.exp(-Math.max(0, consensus.ageDays ?? 0) / 365),
      sources,
    },
    fundamental: sourcedPillar(snapshot.fundamentals?.[symbol]),
    onchain: directionFromMetrics(snapshot.onchain?.[symbol], NETWORK_SCALE, today),
    technical: {
      score: hasTech ? technical.score : null,
      quality: hasTech ? (technical.atr == null ? 75 : 100) : null,
      sources: uniqueSources([historySource]),
    },
    macro: directionFromMetrics(snapshot.macro?.[symbol] ?? snapshot.macro, MACRO_SCALE, today),
    tokenomics,
  };
}

function rankingIdentity(record) {
  return JSON.stringify([record.institutionKey, record.analyst, record.symbol, record.target,
    record.scenario, record.kind]);
}

function historicalRate(fxByDate, day) {
  const value = fxByDate instanceof Map ? fxByDate.get(iso(day)) : fxByDate?.[iso(day)];
  return fxRate(value);
}

function rankForecast(record, byDay, fxByDate) {
  const closeInCurrency = point => {
    if (!point) return null;
    if (record.currency === 'USD') return point.close;
    return positive(point.closeEur) ? point.closeEur
      : convert(point.close, 'USD', 'EUR', historicalRate(fxByDate, point.day));
  };
  const origin = byDay.get(record.publicationDay - 1);
  const originPrice = closeInCurrency(origin);
  let direction = positive(originPrice) ? Math.sign(record.price - originPrice) : null;
  if (direction === 0) direction = null;

  const last = byDay.get(record.target);
  const close = closeInCurrency(last);
  const error = record.kind === 'endpoint' && positive(close) ? record.price - close : null;
  const signedPercentError = error !== null ? 100 * error / close : null;
  const atExpiry = error !== null && direction !== null
    ? direction * (close - record.price) >= 0
    : null;

  const statedStart = record.kind === 'peak'
    ? dayNumber(first(record.intervalStart, record.windowStart, record.startDate))
    : record.publicationDay + 1;
  const firstDay = statedStart !== null && statedStart >= record.publicationDay
    ? Math.max(statedStart, record.publicationDay + 1)
    : null;
  let touched = null;
  if (direction !== null && firstDay !== null) {
    let complete = true;
    for (let day = firstDay; day <= record.target; day++) {
      const point = byDay.get(day);
      const field = direction > 0 ? 'high' : 'low';
      const observed = record.currency === 'USD' ? point?.[field] : point?.[field + 'Eur'];
      const intraday = positive(observed) ? observed : null;
      const availableBound = intraday ?? closeInCurrency(point);
      if (positive(availableBound) && direction * (availableBound - record.price) >= 0) {
        touched = true;
        break;
      }
      // A closing print can prove a hit. It cannot prove that no intraday hit occurred.
      // An EUR quote requires EUR intraday data to rule out a same-session hit.
      if (intraday === null) complete = false;
    }
    if (touched === null && complete && firstDay <= record.target) touched = false;
  }
  return { error, signedPercentError, atExpiry, touched, start: record.publicationDay, end: record.target };
}

export function analystRanking(input, histories, { asOf = CLOCK(), symbol, fxByDate } = {}) {
  const today = dayNumber(asOf);
  const forecasts = new Map();
  for (const record of validRecords(input, asOf)) {
    if (record.target >= today || (symbol && record.symbol !== symbol)) continue;
    const identity = rankingIdentity(record);
    const list = forecasts.get(identity) ?? [];
    if (!list.some(prior => prior.timestamp === record.timestamp && prior.price === record.price
      && prior.currency === record.currency)) list.push(record);
    forecasts.set(identity, list);
  }

  const assets = new Map();
  const groups = new Map();
  for (const records of forecasts.values()) {
    const initial = records[0];
    if (records.some(record => record.timestamp === initial.timestamp
      && (record.price !== initial.price || record.currency !== initial.currency))) continue;
    if (!assets.has(initial.symbol)) {
      const raw = histories instanceof Map ? histories.get(initial.symbol) : histories?.[initial.symbol];
      assets.set(initial.symbol, new Map(normalizeHistory(raw).map(point => [point.day, point])));
    }

    const horizon = horizonBucket(initial.target - initial.publicationDay);
    const groupKey = JSON.stringify([initial.institutionKey, initial.analyst, initial.symbol, horizon,
      initial.scenario, initial.kind, initial.currency]);
    const row = groups.get(groupKey) ?? {
      institution: initial.institution, institutionKey: initial.institutionKey, analyst: initial.analyst,
      symbol: initial.symbol, horizon, scenario: initial.scenario, kind: initial.kind,
      currency: initial.currency, records: [], revisions: 0,
    };
    row.revisions += records.slice(1).filter((record, index) => (
      record.price !== records[index].price || record.currency !== records[index].currency
    )).length;
    row.records.push(rankForecast(initial, assets.get(initial.symbol), fxByDate));
    groups.set(groupKey, row);
  }

  return [...groups.values()].map(({ records, ...group }) => {
    const errors = records.map(item => item.error).filter(Number.isFinite);
    const percentageErrors = records.map(item => item.signedPercentError).filter(Number.isFinite);
    const endpoint = records.map(item => item.atExpiry).filter(item => item !== null);
    const touches = records.map(item => item.touched).filter(item => item !== null);
    const count = group.kind === 'endpoint' ? errors.length : touches.length;
    let completedThrough = -Infinity;
    let independentCount = 0;
    for (const item of [...records].sort((a, b) => a.end - b.end)) {
      if (item.error !== null && item.start >= completedThrough) {
        independentCount++;
        completedThrough = item.end;
      }
    }
    return {
      ...group, count, independentCount,
      eligible: group.kind === 'endpoint' && group.scenario === 'central' && independentCount >= MIN_RANK,
      pendingEvaluations: records.length - count,
      revisionFrequency: group.revisions / records.length,
      meanError: average(errors),
      medianError: quantile(sortedNumbers(errors), .5),
      mape: average(percentageErrors.map(Math.abs)),
      bias: average(percentageErrors),
      endpointRate: endpoint.length ? 100 * endpoint.filter(Boolean).length / endpoint.length : null,
      touchRate: touches.length ? 100 * touches.filter(Boolean).length / touches.length : null,
      endpointCount: endpoint.length,
      touchCount: touches.length,
    };
  }).sort((a, b) => Number(b.eligible) - Number(a.eligible)
    || (a.mape ?? Infinity) - (b.mape ?? Infinity) || b.count - a.count
    || a.institution.localeCompare(b.institution));
}

function retSample(byDay, observationDay, days, firstDay) {
  const values = [];
  let nonOverlapping = 0;
  let oldestAssigned = Infinity;
  const lookback = Math.max(STANDARD_LOOKBACK, (MIN_NON_OVERLAPPING + 1) * days);
  const earliest = Math.max(firstDay, observationDay - lookback);
  for (let closeDay = observationDay; closeDay >= earliest + days; closeDay--) {
    const entry = byDay.get(closeDay - days)?.close;
    const exit = byDay.get(closeDay)?.close;
    if (!positive(entry) || !positive(exit)) continue;
    values.push(Math.log(exit) - Math.log(entry));
    if (closeDay <= oldestAssigned) {
      nonOverlapping++;
      oldestAssigned = closeDay - days;
    }
  }
  return { returns: sortedNumbers(values), nonOverlapping };
}

function enoughSample(sample) {
  return sample.returns.length >= MIN_WINDOWS && sample.nonOverlapping >= MIN_NON_OVERLAPPING;
}

function summarizes(points) {
  const absoluteErrors = points.map(item => Math.abs(item.forecast - item.actual));
  const relative = points.map((item, index) => 100 * absoluteErrors[index] / item.actual);
  const baseline = points.map(item => Math.abs(item.baseline - item.actual));
  const baselineRelative = points.map((item, index) => 100 * baseline[index] / item.actual);
  const mae = average(absoluteErrors);
  const persistenceMae = average(baseline);
  return {
    count: points.length,
    mae, mape: average(relative), persistenceMae, persistenceMape: average(baselineRelative),
    improvesOnPersistence: mae === null ? null : mae < persistenceMae,
  };
}

export function backtest(input, days, { symbol, detailed = false } = {}) {
  const series = normalizeHistory(input);
  const report = {
    symbol: symbol ?? input?.symbol ?? null,
    days, model: 'rendements-empiriques-v1',
    training: null, validation: summarizes([]), test: summarizes([]),
  };
  if (!Number.isInteger(days) || days < 1 || days > 366 || series.length < 3) return report;
  const byDay = new Map(series.map(point => [point.day, point]));
  const firstDay = series[0].day;
  const lastDay = series.at(-1).day;
  const span = lastDay - firstDay + 1;
  const validationDay = firstDay + Math.floor(span * .60);
  const testDay = firstDay + Math.floor(span * .80);
  report.training = { start: iso(firstDay), end: iso(validationDay - 1),
    observations: series.filter(point => point.day < validationDay).length };
  const runs = { validation: [], test: [] };
  // Single origin per non-overlapping block, fixed relative to the partition start.
  for (const [partition, start, end] of [
    ['validation', validationDay, testDay - 1],
    ['test', testDay, lastDay],
  ]) {
    for (let originDay = start; originDay + days <= end; originDay += days) {
      const origin = byDay.get(originDay);
      const outcome = byDay.get(originDay + days);
      if (!origin || !outcome) continue;
      const sample = retSample(byDay, originDay, days, firstDay);
      if (!enoughSample(sample)) continue;
      runs[partition].push({
        date: origin.date, targetDate: outcome.date, trainingThrough: origin.date,
        forecast: origin.close * Math.exp(quantile(sample.returns, .5)),
        baseline: origin.close, actual: outcome.close,
      });
    }
    report[partition] = { ...summarizes(runs[partition]), start: iso(start), end: iso(end) };
    if (detailed) report[partition].observations = runs[partition];
  }
  return report;
}

function addMonths(day, months) {
  const date = new Date(day * DAY);
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + months;
  const lastInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return Date.UTC(year, month, Math.min(date.getUTCDate(), lastInMonth)) / DAY;
}

export function projectionHorizons(asOf = CLOCK()) {
  const start = dayNumber(asOf);
  if (start === null) return [];
  const year = new Date(start * DAY).getUTCFullYear();
  const endOfYear = value => Date.UTC(value, 11, 31) / DAY;
  return [
    ['7 jours', start + 7], ['30 jours', start + 30],
    ['3 mois', addMonths(start, 3)], ['6 mois', addMonths(start, 6)],
    ['12 mois', addMonths(start, 12)],
    ['Fin de l’année', endOfYear(year)],
    ['Fin de l’année suivante', endOfYear(year + 1)],
    ...[2030, 2035, 2040, 2050].map(value => [String(value), endOfYear(value)]),
  ].filter(([, target]) => target > start).map(([label, target]) => ({
    label, targetDate: iso(target), days: target - start,
  }));
}

function bitcoinSupply(supply, days) {
  const epoch = 210_000;
  let current = supply;
  let remainingBlocks = days * 144;
  let issued = 0;
  for (let i = 0; i < 33 && remainingBlocks > 0; i++) {
    const subsidy = Math.floor(5_000_000_000 / 2 ** i) / 100_000_000;
    const epochIssuance = subsidy * epoch;
    if (current >= epochIssuance) {
      current -= epochIssuance;
      continue;
    }
    const capacity = epoch - current / subsidy;
    const blocks = Math.min(capacity, remainingBlocks);
    issued += blocks * subsidy;
    remainingBlocks -= blocks;
    current = 0;
  }
  return Math.min(21_000_000, supply + issued);
}

function getSupply({ symbol, supply, maxSupply, estimatedSupply, days }) {
  if (positive(estimatedSupply)) {
    if (positive(maxSupply) && estimatedSupply > maxSupply) return { amount: null,
      assumption: 'L’offre renseignée dépasse le maximum publié.' };
    return { amount: estimatedSupply, assumption: 'Offre future renseignée explicitement.' };
  }
  if (!positive(supply)) return { amount: null, assumption: 'Offre future indisponible.' };
  if (symbol === 'BTC' && supply < 21_000_000) {
    return {
      amount: bitcoinSupply(supply, days),
      assumption: 'Émission Bitcoin estimée selon le calendrier des subventions, à 144 blocs par jour.',
      source: 'https://developer.bitcoin.org/reference/block_chain.html#block-chain',
    };
  }
  return { amount: supply, assumption: 'Capitalisation indicative à offre en circulation constante.' };
}

export function dilutionRisk({ circulatingSupply, totalSupply, maxSupply, usd } = {}) {
  if (!positive(circulatingSupply)) return null;
  const fullyCirculating = positive(totalSupply) && totalSupply >= circulatingSupply
    ? totalSupply : positive(maxSupply) && maxSupply >= circulatingSupply ? maxSupply : null;
  if (fullyCirculating === null) return null;
  const uncirculatedShare = 100 * (fullyCirculating - circulatingSupply) / fullyCirculating;
  return {
    estimatedTotal: fullyCirculating,
    uncirculatedSupply: fullyCirculating - circulatingSupply,
    uncirculatedShare,
    incrementalSupplyPercent: percent(fullyCirculating, circulatingSupply),
    impliedPriceUsd: positive(usd) ? usd * circulatingSupply / fullyCirculating : null,
    basis: fullyCirculating === totalSupply ? 'Offre totale publiée' : 'Offre maximale publiée',
    level: uncirculatedShare >= 30 ? 'Élevé' : uncirculatedShare >= 10 ? 'Modéré' : 'Faible',
  };
}

export function priceScenarios(input, {
  symbol = input?.symbol, days, spot, fx, supply, maxSupply, estimatedSupply, asOf,
  historySource = input?.source,
} = {}) {
  const series = normalizeHistory(input);
  const last = series.at(-1);
  const latestDate = dayNumber(asOf ?? (positive(spot) ? CLOCK() : last?.date));
  const output = {
    model: 'rendements-empiriques-v1', kind: 'quantitative', targetDate: null,
    confidence: 'Indisponible', observations: 0, independentWindows: 0, scenarios: [], reason: null,
  };
  if (!Number.isInteger(days) || days < 1 || days > 366 || latestDate === null) {
    return { ...output, reason: 'Méthode disponible uniquement pour des intervalles de 1 à 366 jours.' };
  }
  output.targetDate = iso(latestDate + days);
  const eligible = series.filter(point => point.day <= latestDate);
  const base = eligible.at(-1);
  if (!base || latestDate - base.day > 3) {
    return { ...output, reason: 'Série quotidienne indisponible ou trop ancienne pour cette date de référence.' };
  }
  const byDay = new Map(eligible.map(point => [point.day, point]));
  const sample = retSample(byDay, base.day, days, eligible[0].day);
  output.observations = sample.returns.length;
  output.independentWindows = sample.nonOverlapping;
  if (!enoughSample(sample)) {
    return { ...output, reason: 'Échantillon inférieur à 30 fenêtres et 6 fenêtres sans chevauchement.' };
  }

  const referencePrice = positive(spot) ? spot : base.close;
  const rate = fxRate(fx);
  const fundamentals = FUNDAMENTALS[symbol] ?? {};
  const futureSupply = getSupply({ symbol, supply, maxSupply, estimatedSupply, days });
  const report = backtest(eligible, days, { symbol });
  const confidence = report.test.count >= 5 && report.test.improvesOnPersistence ? 'Modérée' : 'Faible';
  const scenarioSources = uniqueSources([historySource, futureSupply.source]);
  const scenarios = SCENARIOS.map(item => {
    const historicalReturn = quantile(sample.returns, item.quantile);
    const usd = referencePrice * Math.exp(historicalReturn);
    const eur = rate === null ? null : usd * rate;
    const bearish = item.quantile < .5;
    const bullish = item.quantile > .5;
    return {
      ...item, kind: 'quantitative', targetDate: output.targetDate,
      usd, eur, changePercent: percent(usd, referencePrice),
      marketCapUsd: futureSupply.amount === null ? null : usd * futureSupply.amount,
      marketCapEur: futureSupply.amount === null || eur === null ? null : eur * futureSupply.amount,
      estimatedSupply: futureSupply.amount,
      assumptions: [
        'Comparaison des amplitudes historiques sur l’intervalle exact.',
        futureSupply.assumption,
        ...(rate ? ['Conversion au taux de change fourni.'] : []),
      ],
      catalysts: bearish ? ['Détérioration de la liquidité ou de la demande', ...(fundamentals.risks ?? []).slice(0, 1)]
        : bullish ? (fundamentals.catalysts ?? ['Hausse durable de la demande'])
          : ['Poursuite du régime de marché observé'],
      risks: fundamentals.risks ?? ['Rupture du régime historique', 'Modification des conditions de liquidité'],
      invalidation: fundamentals.invalidation ?? 'Réexaminer après un changement durable du marché ou de l’offre.',
      confidence,
      sources: scenarioSources,
    };
  });
  return {
    ...output, confidence, baseDate: iso(latestDate), historyAsOf: base.date,
    baseUsd: referencePrice, scenarios, backtest: report,
  };
}

export function derivedAlerts(input, { symbol = input?.symbol, source = input?.source } = {}) {
  const series = normalizeHistory(input);
  const last = series.at(-1);
  const prior = series.at(-2);
  if (!last || !prior || prior.day + 1 !== last.day || !symbol) return [];
  const previous = technicalAnalysis(series.slice(0, -1));
  const current = technicalAnalysis(series);
  const alerts = [];
  function add(type, title, detail, importance) {
    alerts.push({ id: [symbol, last.date, type].join('-'), type, title, detail, importance,
      symbol, date: last.date, source });
  }

  if (positive(previous.resistance) && last.close > previous.resistance && prior.close <= previous.resistance) {
    add('resistance', 'Franchissement de résistance', 'Clôture supérieure au plus haut des 20 séances précédentes.', 'Élevée');
  }
  if (positive(previous.support) && last.close < previous.support && prior.close >= previous.support) {
    add('support', 'Rupture de support', 'Clôture inférieure au plus bas des 20 séances précédentes.', 'Élevée');
  }
  if (current.volume.ratio >= 2) {
    add('volume', 'Hausse du volume', 'Volume au moins deux fois supérieur à la moyenne des 20 observations précédentes.', 'Modérée');
  }
  if ([current.momentum, previous.momentum].every(Number.isFinite)
    && Math.abs(current.momentum - previous.momentum) >= 8) {
    add('momentum', 'Variation du momentum', 'Variation du rendement à 14 jours d’au moins 8 points.', 'Modérée');
  }
  if (current.trends.medium && previous.trends.medium && current.trends.medium !== previous.trends.medium) {
    add('trend', 'Changement de tendance à moyen terme',
      'Changement de catégorie du cours par rapport à la moyenne mobile à 50 jours.', 'Modérée');
  }
  return alerts;
}

export function institutionalAlerts(input, { asOf = CLOCK(), threshold = 10 } = {}) {
  const records = validRecords(input, asOf);
  const byId = new Map(records.map(record => [record.id, record]));
  const output = [];
  for (const record of records) {
    const prior = byId.get(record.revisedFrom);
    if (!prior || prior.timestamp >= record.timestamp || prior.institutionKey !== record.institutionKey
      || prior.currency !== record.currency || prior.symbol !== record.symbol
      || prior.target !== record.target || prior.kind !== record.kind || prior.scenario !== record.scenario) continue;
    const change = percent(record.price, prior.price);
    if (!Number.isFinite(change) || Math.abs(change) < threshold) continue;
    const direction = change > 0 ? 'hausse' : 'baisse';
    output.push({
      id: 'institution-' + record.id, type: 'institution', date: record.publishedAt, symbol: record.symbol,
      title: record.institution + ' révise son objectif à la ' + direction,
      detail: 'Variation ' + (change > 0 ? '+' : '')
        + change.toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + ' % à échéance identique.',
      severity: Math.abs(change) >= 25 ? 'élevée' : 'vigilance', source: record.source, url: record.sourceUrl,
    });
  }
  return output.reverse();
}
