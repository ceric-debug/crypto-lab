const feed = 'https://VOTRE-COMPTE.github.io/crypto-lab/widget.json';

export const command = `/usr/bin/curl --silent --show-error --fail --max-time 8 '${feed}'`;
export const refreshFrequency = 15 * 60 * 1000;

export const className = `
  top: 48px; right: 28px; width: 260px; padding: 14px 16px;
  color: #e9effb; background: rgba(16,21,33,.92); border: 1px solid #344263;
  border-radius: 12px; font-family: -apple-system, sans-serif; font-size: 13px;
  & h2 { margin: 0 0 8px; font-size: 14px; }
  & p { margin: 4px 0; }
  & small { color: #aebfda; }
`;

const currency = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 5 });
const price = value => Number.isFinite(value) ? currency.format(value) : 'Indisponible';

export const render = ({ output }) => {
  let data;
  try { data = JSON.parse(output); } catch { return <div>Crypto Lab · flux inaccessible</div>; }
  if (!Array.isArray(data?.assets)) return <div>Crypto Lab · données indisponibles</div>;
  const bitcoin = data.assets.find(asset => asset.symbol === 'BTC');
  const timestamp = Date.parse(data.updatedAt);
  const stale = !Number.isFinite(timestamp) || Date.now() - timestamp > 45 * 60_000;
  return <div>
    <h2>Crypto Lab · Marchés</h2>
    {data.assets.map(asset => <p key={asset.symbol}>{asset.symbol} · {price(asset.eur)}</p>)}
    <p>Objectif BTC · {price(bitcoin?.centralEur)} {bitcoin?.targetDate ?? ''}</p>
    <small>{stale ? 'Données à actualiser · ' : ''}{Number.isFinite(timestamp) ? new Date(timestamp).toLocaleString('fr-FR') : 'Date indisponible'}</small>
    <p><small>Données Coin Metrics Community</small></p>
  </div>;
};
