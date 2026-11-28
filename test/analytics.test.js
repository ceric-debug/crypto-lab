import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import {
  SIMULATIONS, analystRanking, backtest, buildPillars, consensusDates, consensusScore, derivedAlerts,
  dilutionRisk, getConsensus, institutionalAlerts, priceScenarios, projectionHorizons, simulate, technicalAnalysis,
} from '../analytics.js';

const dayMs = 86_400_000;
const startMillis = Date.parse('2020-01-01');
const dateAt = day => new Date(startMillis + dayMs * day).toISOString().slice(0, 10);

function syntheticSeries(length, gain = 0, ohlc = true) {
  return Array.from({ length }, (_, i) => {
    const close = 100 * Math.exp(i * gain);
    return {
      date: dateAt(i), close,
      high: ohlc ? close + 2 : null,
      low: ohlc ? close - 2 : null,
      volume: 1000,
    };
  });
}

const record = overrides => ({
  id: 'record-original', institution: 'Institution A', analyst: 'Analyste A', symbol: 'BTC',
  price: 110, currency: 'USD', publishedAt: '2020-01-05', targetDate: '2020-01-20',
  scenario: 'central', verification: 'verified', sourceUrl: 'https://example.org/source',
  ...overrides,
});

test('uses the newest exact date, explicit scenario and independent institution; flags conflicts', () => {
  const original = record({ targetDate: '2026-12-31', publishedAt: '2024-01-01' });
  const newer = { ...original, id: 'r2', price: 140, publishedAt: '2025-01-01' };
  const independent = record({
    id: 'r3', institution: 'Institution B', price: 90, currency: 'EUR',
    targetDate: original.targetDate,
  });
  const records = [
    newer,
    record({ ...independent, id: 'r4', institution: 'Institution C', verification: 'review' }),
    record({ ...independent, id: 'r5', institution: 'Institution D', kind: 'peak' }),
    record({ ...independent, id: 'r6', targetDate: '2027-12-31' }),
    record({ ...independent, id: 'r7', institution: 'Institution F', scenario: 'bear' }),
    record({ ...independent, id: 'r8', institution: 'Institution G', price: 200, publishedAt: '2026-11-10' }),
    original,
    independent,
  ];
  const options = { symbol: 'BTC', targetDate: '2026-12-31', asOf: '2026-11-01', fx: .9 };
  const stats = getConsensus(records, options);
  assert.equal(stats.count, 2);
  assert.equal(stats.median, 120);
  assert.equal(stats.conflicts, 0);
  assert.equal(stats.fxApplied, true);
  assert.deepEqual(consensusDates(records, { symbol: 'BTC', asOf: '2026-11-01' }),
    ['2026-12-31', '2027-12-31']);
  const conflict = getConsensus([...records, { ...newer, id: 'r9', price: 150 }], options);
  assert.equal(conflict.count, 1);
  assert.equal(conflict.median, 100);
  assert.equal(conflict.conflicts, 1);
});

test('the bundled records have real HTTPS citation fields and financial horizons stay distinct', () => {
  const dataset = JSON.parse(readFileSync(new URL('../data/institutions.json', import.meta.url)));
  const now = '2026-11-28T12:00:00Z';
  const d2030 = getConsensus(dataset, { symbol: 'BTC', targetDate: '2030-12-31', asOf: now });
  const d2050 = getConsensus(dataset, { symbol: 'BTC', targetDate: '2050-12-31', asOf: now });
  assert.ok(d2030.count >= 2);
  assert.ok(d2050.count >= 1);
  for (const result of [d2030, d2050]) {
    assert.ok(result.records.every(item => item.targetDate === result.targetDate && item.price > 0
      && item.verification === 'verified' && item.sourceUrl.startsWith('https://') && item.kind === 'endpoint'));
  }
});

test('keeps indicator gaps and distinguishes flat-market RSI from unavailable data', () => {
  const flat = technicalAnalysis(syntheticSeries(235));
  assert.equal(flat.rsi, 50);
  assert.equal(flat.macd.value, 0);
  assert.equal(flat.sma[200], 100);
  assert.equal(flat.volatility, 0);
  assert.equal(flat.momentum, 0);
  assert.equal(flat.atr, 4);
  assert.equal(flat.score, 50);

  const missing = syntheticSeries(235, .003, false).filter((_, index) => index !== 225);
  const result = technicalAnalysis(missing);
  assert.equal(result.observations, 9);
  assert.equal(result.sma[20], null);
  assert.equal(result.rsi, null);
  assert.equal(result.support, null);
  assert.equal(result.atr, null);
  assert.equal(result.score, null);
});

test('incomplete quality and weights remain explicit', () => {
  const technical = { score: 78, quality: 75, sources: ['A'] };
  const sparse = consensusScore({ technical });
  assert.equal(sparse.score, null);
  assert.equal(sparse.observedScore, 78);
  assert.equal(sparse.coverage, 15);
  assert.equal(sparse.quality, 11.25);
  const supported = consensusScore({
    technical,
    institution: { score: 65, quality: 80, sources: ['A', 'B'] },
    fundamental: { score: 55, quality: 90, sources: ['C'] },
    onchain: { score: 60, quality: 70, sources: ['D'] },
  });
  assert.equal(supported.coverage, 80);
  assert.equal(supported.coveredPillars, 4);
  assert.equal(supported.sourceCount, 4);
  assert.ok(supported.score > 60);
});

test('uses comparable source-dated on-chain, macro and WLFI supply information', () => {
  const observed = {
    source: 'Source primaire', url: 'https://example.org/source', value: 120,
    comparisonValue: 100, updatedAt: '2026-11-27',
  };
  const market = {
    usd: 2, eur: 1.8, circulatingSupply: 25, totalSupply: 100,
    source: 'Source de marché', updatedAt: '2026-11-28', dailyMetricsAt: '2026-11-27',
  };
  const snapshot = {
    generatedAt: '2026-11-28',
    onchain: { WLFI: [
      { ...observed, metricId: 'transactions', comparisonAt: '2026-11-20' },
      { ...observed, metricId: 'activeAddresses', comparisonAt: '2026-11-21' },
    ] },
    macro: [
      { ...observed, metricId: 'fedFunds', value: 4, comparisonValue: 5, comparisonAt: '2026-10-29' },
    ],
  };
  const result = buildPillars({ symbol: 'WLFI', market, snapshot, consensus: {
    count: 2, median: 1.8, currency: 'EUR', records: [],
  } });
  assert.ok(result.onchain.score > 50);
  assert.equal(result.onchain.quality, 37.5);
  assert.ok(result.macro.score > 50);
  assert.equal(result.macro.quality, 25);
  assert.equal(result.tokenomics.score, 12.5);
  assert.equal(result.institution.score, 50);
  assert.equal(dilutionRisk(market).uncirculatedShare, 75);

  assert.equal(buildPillars({ symbol: 'WLFI', market, snapshot, asOf: '2026-12-15' }).onchain.score, null);
});

test('separates intraday target reaches from expiry and never scores a missing expiry', () => {
  const history = syntheticSeries(60);
  history[9].high = 150;
  const original = record({});
  const revision = { ...original, id: 'r2', publishedAt: '2020-01-15', price: 130, revisedFrom: original.id };
  const [row] = analystRanking([revision, original], { BTC: history }, { asOf: '2020-03-01' });
  assert.equal(row.meanError, 10);
  assert.equal(row.touchRate, 100);
  assert.equal(row.endpointRate, 0);
  assert.equal(row.revisions, 1);
  assert.equal(row.eligible, false);
  const [missing] = analystRanking([original], { BTC: history.filter(point => point.date !== original.targetDate) },
    { asOf: '2020-03-01' });
  assert.equal(missing.count, 0);
  assert.equal(missing.endpointRate, null);
});

test('peak forecasts require a complete forward interval definition and are never ranked as endpoints', () => {
  const history = syntheticSeries(60);
  history[9].high = 150;
  const peak = record({ kind: 'peak', windowStart: '2020-01-07' });
  const [qualified] = analystRanking([peak], { BTC: history }, { asOf: '2020-03-01' });
  assert.equal(qualified.touchRate, 100);
  assert.equal(qualified.endpointRate, null);
  assert.equal(qualified.eligible, false);
  const [ambiguous] = analystRanking([{ ...peak, windowStart: null }], { BTC: history },
    { asOf: '2020-03-01' });
  assert.equal(ambiguous.touchRate, null);
  assert.equal(ambiguous.count, 0);
  const [startsOnPublication] = analystRanking([{ ...peak, windowStart: peak.publishedAt }], { BTC: history },
    { asOf: '2020-03-01' });
  assert.equal(startsOnPublication.touchRate, 100);
  const [startedEarlier] = analystRanking([{ ...peak, windowStart: '2020-01-04' }], { BTC: history },
    { asOf: '2020-03-01' });
  assert.equal(startedEarlier.touchRate, null);
});

test('does not turn a USD intraday spike into an EUR touch using the daily exchange rate', () => {
  const history = syntheticSeries(60).map(point => ({ ...point, closeEur: 90 }));
  history[9].high = 180;
  const [rank] = analystRanking([record({ currency: 'EUR', price: 110 })], { BTC: history },
    { asOf: '2020-03-01' });
  assert.equal(rank.touchRate, null);
  assert.equal(rank.meanError, 20);
  assert.equal(rank.endpointRate, 0);
});

test('backtest reports disjoint slices and collection through origin only', () => {
  const history = syntheticSeries(900, .001);
  const report = backtest(history, 7, { detailed: true });
  assert.ok(report.test.count >= 5);
  assert.ok(report.test.improvesOnPersistence);
  assert.ok(report.validation.end < report.test.start);
  for (const segment of [report.validation, report.test]) {
    for (const point of segment.observations) {
      assert.equal(point.trainingThrough, point.date);
      assert.ok(point.date < point.targetDate);
      assert.ok(point.targetDate <= segment.end);
    }
  }
  const start = report.test.observations[0].date;
  const modified = history.map(point => point.date > start ? { ...point, close: point.close * 50 } : point);
  const reportModified = backtest(modified, 7, { detailed: true });
  assert.equal(reportModified.test.observations[0].forecast, report.test.observations[0].forecast);
  assert.notEqual(reportModified.test.observations[0].actual, report.test.observations[0].actual);
});

test('creates date-bounded empirical scenarios and leaves sparse or stale estimates unavailable', () => {
  const history = syntheticSeries(270, .001);
  const asOf = history.at(-1).date;
  const projections = priceScenarios(history, {
    symbol: 'BTC', days: 7, asOf, spot: 200, fx: .9, supply: 19_995_000,
    historySource: 'Données de test',
  });
  assert.equal(projections.scenarios.length, 6);
  assert.ok(projections.scenarios.every(scenario => scenario.kind === 'quantitative'
    && scenario.estimatedSupply > 19_995_000
    && scenario.estimatedSupply < 21_000_000));
  assert.equal(projections.scenarios[3].eur, projections.scenarios[3].usd * .9);
  assert.equal(priceScenarios(history, { days: 90, asOf }).scenarios.length, 0);
  assert.equal(priceScenarios(history, { days: 1000, asOf }).scenarios.length, 0);
  assert.equal(priceScenarios(history, { days: 7, asOf: dateAt(299) }).scenarios.length, 0);
  assert.equal(projectionHorizons('2024-01-31').find(item => item.label === '3 mois').targetDate, '2024-04-30');
});

test('raises only observed chart breaks and strictly related institutional revisions', () => {
  const points = syntheticSeries(240);
  const last = points.at(-1);
  Object.assign(last, { close: 120, low: 98, high: 125, volume: 3_000 });
  const alerts = derivedAlerts({ symbol: 'BTC', points });
  assert.ok(alerts.some(item => item.type === 'resistance'));
  assert.ok(alerts.some(item => item.type === 'volume'));
  const original = record({});
  const revised = record({ id: 'r2', revisedFrom: original.id, publishedAt: '2020-01-07', price: 80 });
  const futureDeadline = { ...revised, id: 'r3', targetDate: '2020-01-30' };
  assert.deepEqual(institutionalAlerts([original, revised, futureDeadline]).map(item => item.id),
    ['institution-r2']);
});

test('all 15 simulations parse form inputs and reject impossible arithmetic', () => {
  assert.equal(SIMULATIONS.length, 15);
  for (const spec of SIMULATIONS) {
    assert.equal(simulate(spec.id, {}), null);
  }
  assert.deepEqual(simulate('average', {
    quantity: 2, averagePrice: '10,50', newQuantity: 3, newPrice: 20, fees: 4,
  }), { averagePrice: 17, totalCost: 85, quantity: 5 });
  assert.deepEqual(simulate('dca', { amount1: 100, count1: 2, price1: 10, feePercent: 1 }),
    { totalCost: 200, quantity: 19.8, averagePrice: 200 / 19.8, fees: 2 });
  assert.equal(simulate('breakeven', { quantity: 2, totalCost: 99, feePercent: 1 }).price, 50);
  assert.equal(simulate('valuation', { quantity: 10, currentPrice: 2, targetPrice: 3 }).value, 30);
  assert.equal(simulate('profit', { quantity: 10, totalCost: 20, sellPrice: 3, fees: 5 }).profit, 5);
  assert.equal(simulate('annualized', { days: 365, initial: 20, final: 30 }).annualized, 50);
  assert.equal(simulate('marketcap', { targetPrice: 10, circulatingSupply: 100, btcMarketCap: 900 }).exceptionallyHigh, true);
  assert.equal(simulate('dilution', { price: 10, supply: 100, futureSupply: 200 }).price, 5);
  assert.equal(simulate('unlocks', { price: 10, supply: 100, unlocked: 100 }).price, 5);
  assert.equal(simulate('comparison', { priceA: 2, targetA: 4, supplyA: 100, priceB: 2, targetB: 3, supplyB: 100 }).spread, 50);
  assert.equal(simulate('portfolio', { qty1: 2, qty2: 3, price1: 1, price2: 2, target1: 3, target2: 4 }).futureValue, 18);
  assert.deepEqual(simulate('fx', { amount: 100, rate: .8 }), { euros: 80, dollars: 125 });
  assert.equal(simulate('drawdown', { decline: 50, value: 1_000 }).recovery, 100);
  assert.equal(simulate('drawdown', { decline: 100 }).recovery, null);
  assert.equal(simulate('ladder', { quantity: 100, entryPrice: 10, share1: 30, price1: 15 }).profit, 150);
  assert.equal(simulate('ladder', { quantity: 100, entryPrice: 10, share1: 40, price1: 15, share2: 70 }), null);
  assert.equal(simulate('scenarios', { currentPrice: 100, quantity: 1, down: -30, middle: 0, up: 60 }).valueDown, 70);
});
