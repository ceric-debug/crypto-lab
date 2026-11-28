const coins = [
  ['BTC', 'Bitcoin', 'bitcoin', 'XBTUSD'],
  ['XRP', 'XRP', 'ripple', 'XRPUSD'],
  ['HBAR', 'Hedera', 'hedera-hashgraph', 'HBARUSD'],
  ['WLFI', 'World Liberty Financial', 'world-liberty-financial', 'WLFIUSD'],
  ['DOGE', 'Dogecoin', 'dogecoin', 'XDGUSD'],
  ['ADA', 'Cardano', 'cardano', 'ADAUSD'],
];
const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
const pending = new Map();
const cached = new Map();
const cooldowns = new Map();

function finite(value, minimum = -Infinity) {
  return typeof value === 'number' && Number.isFinite(value) && value >= minimum ? value : null;
}

function iso(value) {
  if (typeof value !== 'string' || !Number.isFinite(Date.parse(value))) return null;
  return new Date(value).toISOString();
}

async function request(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const response = await fetch(url, { signal: controller.signal, credentials: 'omit', redirect: 'error' });
    if (!response.ok) {
      const error = new Error('Source de marché temporairement indisponible');
      const seconds = Number(response.headers.get('retry-after'));
      error.pause = response.status === 429 ? Math.max(30 * MINUTE, seconds * 1000 || 0) : 5 * MINUTE;
      throw error;
    }
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

function once(key, lifetime, load) {
  const time = Date.now();
  const previous = cached.get(key);
  if (previous && time - previous.time < lifetime) return Promise.resolve(previous.value);
  if (time < (cooldowns.get(key) ?? 0)) return Promise.resolve(previous?.value ?? null);
  if (pending.has(key)) return pending.get(key);

  const job = load().then((value) => {
    if (value) cached.set(key, { time: Date.now(), value });
    else cooldowns.set(key, Date.now() + 5 * MINUTE);
    return value ?? previous?.value ?? null;
  }).catch((error) => {
    cooldowns.set(key, Date.now() + (error.pause ?? 5 * MINUTE));
    return previous?.value ?? null;
  }).finally(() => pending.delete(key));
  pending.set(key, job);
  return job;
}

function change(row, period) {
  return finite(row[`price_change_percentage_${period}_in_currency`] ??
    (period === '24h' ? row.price_change_percentage_24h : null));
}

function latest(a, b) {
  return a && b ? (a > b ? a : b) : a ?? b;
}

function marketUrl(currency) {
  const query = new URLSearchParams({
    vs_currency: currency,
    ids: coins.map((coin) => coin[2]).join(','),
    price_change_percentage: '1h,24h,7d,30d,1y',
  });
  return `https://api.coingecko.com/api/v3/coins/markets?${query}`;
}

export function loadLiveMarkets() {
  return once('coingecko', 5 * MINUTE, async () => {
    const [usd, eur] = await Promise.all([request(marketUrl('usd')), request(marketUrl('eur'))]);
    if (!Array.isArray(usd) || !Array.isArray(eur)) return null;
    const assets = coins.flatMap(([symbol, name, id]) => {
      const dollar = usd.find((row) => row?.id === id);
      const euro = eur.find((row) => row?.id === id);
      if (!dollar || !euro) return [];
      const usdAt = iso(dollar.last_updated);
      const eurAt = iso(euro.last_updated);
      if (!usdAt || !eurAt || !finite(dollar.current_price, 0) || !finite(euro.current_price, 0)) return [];
      return [{
        symbol, name, image: null,
        market: {
          usd: dollar.current_price,
          eur: euro.current_price,
          change1h: change(dollar, '1h'),
          change24h: change(dollar, '24h'),
          change7d: change(dollar, '7d'),
          change30d: change(dollar, '30d'),
          change1y: change(dollar, '1y'),
          change1hEur: change(euro, '1h'),
          change24hEur: change(euro, '24h'),
          change7dEur: change(euro, '7d'),
          change30dEur: change(euro, '30d'),
          change1yEur: change(euro, '1y'),
          marketCapUsd: finite(dollar.market_cap, 0),
          marketCapEur: finite(euro.market_cap, 0),
          volumeUsd: finite(dollar.total_volume, 0),
          volumeEur: finite(euro.total_volume, 0),
          circulatingSupply: finite(dollar.circulating_supply, 0),
          maxSupply: finite(dollar.max_supply, 0),
          totalSupply: finite(dollar.total_supply, 0),
          fullyDilutedValuationUsd: finite(dollar.fully_diluted_valuation, 0),
          fullyDilutedValuationEur: finite(euro.fully_diluted_valuation, 0),
          athUsd: finite(dollar.ath, 0),
          athEur: finite(euro.ath, 0),
          athChangeUsd: finite(dollar.ath_change_percentage),
          athChangeEur: finite(euro.ath_change_percentage),
          updatedAt: usdAt < eurAt ? usdAt : eurAt,
          currencyTimestamps: { USD: usdAt, EUR: eurAt },
          source: 'CoinGecko',
          url: `https://www.coingecko.com/en/coins/${id}`,
        },
      }];
    });
    if (!assets.length) return null;
    return { marketUpdatedAt: assets.reduce((result, item) => latest(result, item.market.updatedAt), null), assets };
  });
}

export function loadLiveHistory(symbol) {
  const coin = coins.find((item) => item[0] === symbol);
  if (!coin) return Promise.resolve(null);
  const pair = coin[3];
  return once(`kraken:${pair}`, DAY, async () => {
    const payload = await request(`https://api.kraken.com/0/public/OHLC?pair=${pair}&interval=1440`);
    if (!Array.isArray(payload?.error) || payload.error.length || !payload.result) return null;
    const records = Object.entries(payload.result).find(([key, value]) => key !== 'last' && Array.isArray(value))?.[1];
    if (!records || records.length < 2) return null;
    const points = records.slice(0, -1).flatMap((record) => {
      if (!Array.isArray(record) || record.length !== 8) return [];
      const [time, open, high, low, close, vwap, amount] = record.map(Number);
      if (![time, open, high, low, close].every((value) => finite(value, 0) > 0)
        || high < Math.max(open, close) || low > Math.min(open, close)
        || time > Date.now() / 1000 || time < 1_200_000_000) return [];
      const date = new Date(time * 1000).toISOString().slice(0, 10);
      return [{ date, open, high, low, close, volume: finite(vwap * amount, 0), marketCap: null }];
    }).sort((left, right) => left.date.localeCompare(right.date));
    if (!points.length) return null;
    return {
      symbol, source: 'Kraken · marché au comptant USD',
      url: 'https://docs.kraken.com/api-reference/market-data/get-ohlc-data',
      updatedAt: new Date().toISOString(),
      frequency: '1d', currency: 'USD', volumeUnit: 'USD (VWAP × quantité)', points,
    };
  });
}
