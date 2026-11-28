import { readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  buildPillars, consensusDates, consensusScore, defaultWeightsFor, derivedAlerts,
  getConsensus, priceScenarios, technicalAnalysis,
} from '../analytics.js';

const base = process.argv[2] || 'data';
async function read(name, fallback) {
  try {
    return JSON.parse(await readFile(join(base, name), 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return fallback;
    throw error;
  }
}

async function write(name, value) {
  const file = join(base, name);
  const tmp = file + '.tmp';
  await writeFile(tmp, JSON.stringify(value, null, 2) + '\n');
  await rename(tmp, file);
}

const snapshot = await read('snapshot.json', null);
if (!snapshot?.assets?.length) throw new Error('Snapshot public sans actifs.');
const now = new Date().toISOString();
const date = now.slice(0, 10);
const institutions = await read('institutions.json', { records: [], publications: [] });
const [archive, savedAlerts] = await Promise.all([
  read('analysis-history.json', { days: [] }),
  read('market-alerts.json', { alerts: [] }),
]);
const alerts = new Map((savedAlerts.alerts ?? []).map(alert => [alert.id, alert]));
const widgetAssets = [];
const daily = [];
function addAlert(alert) {
  if (alert?.id && alert.date && !alerts.has(alert.id)) alerts.set(alert.id, alert);
}

for (const asset of snapshot.assets) {
  const { symbol, name, market = {} } = asset;
  if (!/^[A-Z0-9]{2,8}$/.test(symbol)) continue;
  const history = await read('history/' + symbol + '.json', null);
  const technical = technicalAnalysis(history);
  const dates = consensusDates(institutions, { symbol, asOf: date, scenario: 'central' });
  const institutional = dates.map(targetDate => getConsensus(institutions, { symbol, targetDate, asOf: date }))
    .find(result => result.count >= 2);
  const global = consensusScore(
    buildPillars({ symbol, market, technical, consensus: institutional, snapshot, history }),
    defaultWeightsFor({ symbol })
  );
  const priceUsd = Number.isFinite(market.usd) && market.usd > 0 ? market.usd : null;
  const fx = Number.isFinite(snapshot.fx?.usdToEur) ? snapshot.fx.usdToEur : null;
  const fresh = market.updatedAt && Date.parse(now) - Date.parse(market.updatedAt) <= 45 * 60_000
    && Date.parse(market.updatedAt) <= Date.parse(now) + 120_000;
  const fxFresh = fx && snapshot.fx.updatedAt && Date.parse(now) - Date.parse(snapshot.fx.updatedAt) < 4 * 86_400_000;
  const revision = (institutions.records ?? [])
    .filter(record => record.symbol === symbol && record.verification === 'verified' && record.revision)
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))[0];
  const central = institutional?.median ?? null;
  const projection = fresh ? priceScenarios(history, {
    symbol, days: 30, asOf: date, spot: priceUsd, fx: fxFresh ? fx : null,
    supply: market.circulatingSupply, maxSupply: market.maxSupply,
  }) : null;
  widgetAssets.push({
    symbol, name, usd: priceUsd, eur: market.eur ?? null, updatedAt: market.updatedAt ?? null,
    stale: !fresh, marketSource: market.source ?? null, change24h: market.change24h ?? null,
    consensusScore: global.score, coverage: global.coverage, quality: global.quality,
    momentum: technical.momentum ?? null, centralUsd: central, centralEur: central && fxFresh ? central * fx : null,
    targetDate: institutional?.targetDate ?? null, sourcesCount: institutional?.count ?? 0,
    upsidePct: central && priceUsd && fresh ? (central / priceUsd - 1) * 100 : null,
    latestRevision: revision ? {
      institution: revision.institution, publishedAt: revision.publishedAt, direction: revision.revision,
      previousPrice: revision.previousPrice, price: revision.price, currency: revision.currency,
      targetDate: revision.targetDate, sourceUrl: revision.sourceUrl
    } : null,
  });
  daily.push({ symbol, score: global.score, coverage: global.coverage, quality: global.quality,
    consensusDate: institutional?.targetDate ?? null, centralUsd: central,
    projection30: (projection?.rows ?? projection?.scenarios ?? []).map(row => ({
      id: row.id ?? row.key, label: row.label, usd: row.usd ?? row.priceUsd ?? null
    })) });
  for (const alert of derivedAlerts(history, { symbol })) {
    addAlert({ ...alert, symbol, date: alert.date ?? alert.at,
      description: alert.description ?? alert.detail });
  }
  if (revision && Math.abs(revision.price / revision.previousPrice - 1) >= .1) {
    addAlert({ id: 'revision-' + revision.id, symbol, type: 'revision', title: 'Révision institutionnelle',
      date: revision.publishedAt, description: revision.institution + ' · ' + revision.targetDate, sourceUrl: revision.sourceUrl });
  }
}
for (const publication of institutions.publications ?? []) {
  if (!publication.publishedAt || publication.category !== 'regulatory') continue;
  addAlert({ id: 'regulatory-' + publication.id, symbol: publication.symbols?.join(', ') || null,
    type: 'regulatory', date: publication.publishedAt, title: publication.title, description: publication.institution,
    source: publication.institution, sourceUrl: publication.sourceUrl });
}

const marketReady = widgetAssets.some(asset => !asset.stale);
const days = archive.days ?? [];
if (marketReady && !days.some(day => day.date === date)) days.push({ date, assets: daily });
const updatedAt = snapshot.marketUpdatedAt ?? snapshot.generatedAt ?? null;
await write('widget.json', { schemaVersion: 1, updatedAt, generatedAt: now,
  assets: widgetAssets, attribution: 'Coin Metrics Community · CC BY-NC 4.0',
  source: 'https://coinmetrics.io/community-network-data/' });
await write('analysis-history.json', { schemaVersion: 1, updatedAt, days });
await write('market-alerts.json', { schemaVersion: 1, updatedAt,
  alerts: [...alerts.values()].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 1000) });
console.log(`Flux Übersicht prêt pour ${widgetAssets.length} actifs.`);
