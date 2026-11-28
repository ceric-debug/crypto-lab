function field(name, label, options = {}) {
  return { name, label, default: '', min: 0, step: 'any', ...options };
}

const optional = { default: 0, optional: true };
const capped = { min: -100, max: 100 };
const output = (key, label, format = 'number') => ({ key, label, format });

export const SIMULATIONS = [
  {
    id: 'average', label: 'Nouveau prix moyen',
    description: 'Ajoutez un achat à une position existante. Les frais d’achat augmentent son coût de revient.',
    fields: [
      field('quantity', 'Quantité déjà détenue'), field('averagePrice', 'Ancien prix moyen'),
      field('newQuantity', 'Nouvelle quantité'), field('newPrice', 'Prix du nouvel achat'),
      field('fees', 'Frais du nouvel achat', optional),
    ],
    outputs: [
      output('averagePrice', 'Nouveau prix moyen', 'money'), output('totalCost', 'Coût de revient', 'money'),
      output('quantity', 'Quantité totale'),
    ],
  },
  {
    id: 'dca', label: 'Achats périodiques (DCA)',
    description: 'Jusqu’à trois groupes d’achats, chacun défini par un montant, un nombre d’ordres et un prix.',
    fields: [
      field('amount1', 'Montant par achat 1'), field('price1', 'Prix d’achat 1'),
      field('count1', 'Nombre d’achats 1', { min: 1, step: 1, default: 1 }),
      field('amount2', 'Montant par achat 2', optional), field('price2', 'Prix d’achat 2', optional),
      field('count2', 'Nombre d’achats 2', { ...optional, step: 1 }),
      field('amount3', 'Montant par achat 3', optional), field('price3', 'Prix d’achat 3', optional),
      field('count3', 'Nombre d’achats 3', { ...optional, step: 1 }),
      field('feePercent', 'Frais proportionnels (%)', { ...optional, max: 100 }),
    ],
    outputs: [
      output('totalCost', 'Montant investi', 'money'), output('quantity', 'Quantité achetée'),
      output('averagePrice', 'Coût moyen frais compris', 'money'), output('fees', 'Frais', 'money'),
    ],
  },
  {
    id: 'breakeven', label: 'Seuil de rentabilité',
    description: 'Prix de vente par token nécessaire pour récupérer le coût de revient, frais de vente inclus.',
    fields: [
      field('quantity', 'Quantité'), field('totalCost', 'Coût de revient'),
      field('feePercent', 'Frais de vente (%)', { ...optional, max: 99.99 }),
      field('fixedFee', 'Frais fixes de vente', optional),
    ],
    outputs: [output('price', 'Prix de vente au seuil', 'money'), output('gross', 'Produit brut requis', 'money')],
  },
  {
    id: 'valuation', label: 'Valorisation future',
    description: 'Valorisez une quantité de tokens à votre propre prix cible.',
    fields: [
      field('quantity', 'Quantité'), field('targetPrice', 'Prix cible'),
      field('currentPrice', 'Prix actuel', optional),
    ],
    outputs: [
      output('value', 'Valeur future', 'money'), output('currentValue', 'Valeur actuelle', 'money'),
      output('change', 'Variation', 'percent'),
    ],
  },
  {
    id: 'profit', label: 'Plus-value et moins-value',
    description: 'Comparez le produit net de la vente au coût de revient, avant fiscalité.',
    fields: [
      field('quantity', 'Quantité'), field('totalCost', 'Coût de revient'),
      field('sellPrice', 'Prix de vente'), field('fees', 'Frais de vente', optional),
    ],
    outputs: [
      output('netProceeds', 'Produit net', 'money'), output('profit', 'Plus ou moins-value', 'money'),
      output('return', 'Rendement', 'percent'),
    ],
  },
  {
    id: 'annualized', label: 'Rendement annualisé',
    description: 'Rendement composé équivalent pour un placement sans flux intermédiaires, sur une base de 365 jours.',
    fields: [field('initial', 'Valeur de départ'), field('final', 'Valeur finale'), field('days', 'Durée en jours', { min: 1, step: 1 })],
    outputs: [output('annualized', 'Rendement annualisé', 'percent'), output('total', 'Rendement total', 'percent')],
  },
  {
    id: 'marketcap', label: 'Objectif de capitalisation',
    description: 'Multipliez le prix cible par l’offre future et comparez le résultat à vos références.',
    fields: [
      field('targetPrice', 'Prix cible', { slider: true }), field('circulatingSupply', 'Offre actuelle'),
      field('futureSupply', 'Offre future', { ...optional, slider: true }), field('maxSupply', 'Offre maximale ou totale', optional),
      field('currentPrice', 'Prix actuel', optional), field('btcMarketCap', 'Capitalisation actuelle de Bitcoin', optional),
      field('otherMarketCap', 'Capitalisation de référence', optional),
      field('historicalMarketCap', 'Capitalisation historique de référence', optional),
    ],
    outputs: [
      output('marketCap', 'Capitalisation nécessaire', 'money'), output('currentMarketCap', 'Capitalisation actuelle', 'money'),
      output('fdv', 'Valorisation entièrement diluée', 'money'), output('priceMultiple', 'Multiple de prix requis', 'multiple'),
      output('btcMultiple', 'Multiple de la capitalisation de Bitcoin', 'multiple'),
      output('otherMultiple', 'Multiple de la référence', 'multiple'),
      output('historicalMultiple', 'Multiple de la capitalisation historique', 'multiple'),
      output('supply', 'Offre retenue'),
    ],
  },
  {
    id: 'dilution', label: 'Simulation de dilution',
    description: 'Prix théorique après variation de l’offre, avec une capitalisation inchangée.',
    fields: [field('price', 'Prix actuel'), field('supply', 'Offre actuelle'), field('futureSupply', 'Offre future')],
    outputs: [
      output('price', 'Prix théorique', 'money'), output('priceChange', 'Effet mécanique sur le prix', 'percent'),
      output('supplyChange', 'Variation d’offre', 'percent'), output('marketCap', 'Capitalisation constante', 'money'),
    ],
  },
  {
    id: 'unlocks', label: 'Impact des déblocages',
    description: 'Simulez une mise en circulation de tokens, en fixant vous-même l’évolution de la capitalisation.',
    fields: [
      field('price', 'Prix actuel'), field('supply', 'Offre actuelle'), field('unlocked', 'Tokens débloqués'),
      field('marketCapChange', 'Variation de capitalisation (%)', { ...optional, min: -100 }),
    ],
    outputs: [
      output('newSupply', 'Offre après déblocage'), output('supplyChange', 'Hausse de l’offre', 'percent'),
      output('price', 'Prix théorique', 'money'), output('priceChange', 'Variation de prix', 'percent'),
    ],
  },
  {
    id: 'comparison', label: 'Comparaison de deux actifs',
    description: 'Comparez les rendements et les capitalisations cibles de deux actifs dans une même devise.',
    fields: [
      field('priceA', 'Prix actuel A'), field('targetA', 'Prix cible A'), field('supplyA', 'Offre future A'),
      field('priceB', 'Prix actuel B'), field('targetB', 'Prix cible B'), field('supplyB', 'Offre future B'),
    ],
    outputs: [
      output('returnA', 'Rendement A', 'percent'), output('marketCapA', 'Capitalisation cible A', 'money'),
      output('returnB', 'Rendement B', 'percent'), output('marketCapB', 'Capitalisation cible B', 'money'),
      output('spread', 'Écart de rendement A moins B', 'points'),
    ],
  },
  {
    id: 'portfolio', label: 'Simulation de portefeuille',
    description: 'Projetez jusqu’à trois positions dans une même devise. Les champs de la troisième position sont facultatifs.',
    fields: [
      field('qty1', 'Quantité A'), field('price1', 'Prix actuel A'), field('target1', 'Prix cible A'),
      field('qty2', 'Quantité B'), field('price2', 'Prix actuel B'), field('target2', 'Prix cible B'),
      field('qty3', 'Quantité C', optional), field('price3', 'Prix actuel C', optional), field('target3', 'Prix cible C', optional),
    ],
    outputs: [
      output('currentValue', 'Valeur actuelle', 'money'), output('futureValue', 'Valeur projetée', 'money'),
      output('change', 'Variation', 'percent'), output('profit', 'Gain ou perte', 'money'),
      output('firstWeight', 'Poids actuel de A', 'percent'),
    ],
  },
  {
    id: 'fx', label: 'Conversion EUR/USD',
    description: 'Indiquez le nombre d’euros pour un dollar. Le calcul simule les deux sens de conversion.',
    fields: [field('amount', 'Montant à convertir'), field('rate', 'Euros par dollar')],
    outputs: [output('euros', 'Montant USD converti en euros', 'eur'), output('dollars', 'Montant EUR converti en dollars', 'usd')],
  },
  {
    id: 'drawdown', label: 'Récupération après une baisse',
    description: 'Hausse nécessaire après une baisse pour revenir à la valeur de départ.',
    fields: [field('decline', 'Baisse (%)', { max: 100 }), field('value', 'Valeur initiale', optional)],
    outputs: [output('recovery', 'Hausse requise', 'percent'), output('remaining', 'Valeur après la baisse', 'money')],
  },
  {
    id: 'ladder', label: 'Ventes progressives',
    description: 'Simulez jusqu’à trois paliers. Les allocations s’appliquent à la position initiale.',
    fields: [
      field('quantity', 'Quantité initiale'), field('entryPrice', 'Prix de revient unitaire'),
      field('share1', 'Part vendue au palier 1 (%)', { max: 100 }), field('price1', 'Prix au palier 1'),
      field('share2', 'Part vendue au palier 2 (%)', { ...optional, max: 100 }), field('price2', 'Prix au palier 2', optional),
      field('share3', 'Part vendue au palier 3 (%)', { ...optional, max: 100 }), field('price3', 'Prix au palier 3', optional),
      field('feePercent', 'Frais de vente (%)', { ...optional, max: 100 }),
    ],
    outputs: [
      output('sold', 'Quantité vendue'), output('remaining', 'Quantité restante'),
      output('averagePrice', 'Prix brut moyen de vente', 'money'), output('proceeds', 'Produit net', 'money'),
      output('profit', 'Plus ou moins-value réalisée', 'money'),
    ],
  },
  {
    id: 'scenarios', label: 'Scénarios hypothétiques',
    description: 'Définissez trois variations de prix. Ces hypothèses sont saisies et calculées localement.',
    fields: [
      field('currentPrice', 'Prix actuel'), field('quantity', 'Quantité'),
      field('down', 'Variation basse (%)', capped), field('middle', 'Variation centrale (%)', { min: -100 }),
      field('up', 'Variation haute (%)', { min: -100 }),
    ],
    outputs: [
      output('priceDown', 'Prix bas', 'money'), output('valueDown', 'Valeur basse', 'money'),
      output('priceMiddle', 'Prix central', 'money'), output('valueMiddle', 'Valeur centrale', 'money'),
      output('priceUp', 'Prix haut', 'money'), output('valueUp', 'Valeur haute', 'money'),
    ],
  },
];

const positive = value => value > 0;
const relative = (next, previous) => previous > 0 ? 100 * (next / previous - 1) : null;
const apply = (amount, change) => amount * (1 + change / 100);
const add = values => values.reduce((total, value) => total + value, 0);

function averagePurchase({ quantity, averagePrice, newQuantity, newPrice, fees }) {
  const totalQuantity = quantity + newQuantity;
  const totalCost = quantity * averagePrice + newQuantity * newPrice + fees;
  return { averagePrice: totalQuantity > 0 ? totalCost / totalQuantity : null,
    totalCost, quantity: totalQuantity };
}

function periodicPurchases(values) {
  const entries = [1, 2, 3].map(index => ({
    cost: values['amount' + index] * values['count' + index],
    price: values['price' + index],
    count: values['count' + index],
  }));
  if (entries.some(entry => !Number.isInteger(entry.count) || (entry.cost > 0 && !positive(entry.price)))) {
    return null;
  }
  const spent = add(entries.map(entry => entry.cost));
  const fees = spent * values.feePercent / 100;
  const quantity = add(entries.map(entry => entry.cost > 0
    ? entry.cost * (1 - values.feePercent / 100) / entry.price : 0));
  return { totalCost: spent, quantity, averagePrice: quantity > 0 ? spent / quantity : null, fees };
}

function marketCap(values) {
  const supply = values.futureSupply || values.circulatingSupply;
  if (!positive(supply)) return null;
  const capitalization = values.targetPrice * supply;
  const btcMultiple = positive(values.btcMarketCap) ? capitalization / values.btcMarketCap : null;
  return {
    supply, marketCap: capitalization,
    currentMarketCap: positive(values.currentPrice) ? values.currentPrice * values.circulatingSupply : null,
    fdv: positive(values.maxSupply) && values.maxSupply >= supply ? values.targetPrice * values.maxSupply : null,
    priceMultiple: positive(values.currentPrice) ? values.targetPrice / values.currentPrice : null,
    btcMultiple, exceptionallyHigh: btcMultiple !== null && btcMultiple >= 1,
    otherMultiple: positive(values.otherMarketCap) ? capitalization / values.otherMarketCap : null,
    historicalMultiple: positive(values.historicalMarketCap) ? capitalization / values.historicalMarketCap : null,
  };
}

function portfolio(values) {
  const current = [1, 2, 3].map(index => values['qty' + index] * values['price' + index]);
  const future = [1, 2, 3].map(index => values['qty' + index] * values['target' + index]);
  const currentValue = add(current);
  const futureValue = add(future);
  return { currentValue, futureValue, change: relative(futureValue, currentValue),
    profit: futureValue - currentValue, firstWeight: currentValue > 0 ? 100 * current[0] / currentValue : null };
}

function ladder(values) {
  const shares = [1, 2, 3].map(index => values['share' + index] / 100);
  if (add(shares) > 1 + Number.EPSILON) return null;
  const sold = values.quantity * Math.min(1, add(shares));
  const gross = add(shares.map((share, index) => share * values.quantity * values['price' + (index + 1)]));
  const proceeds = gross * (1 - values.feePercent / 100);
  return {
    sold, proceeds, averagePrice: sold > 0 ? gross / sold : null,
    remaining: Math.max(0, values.quantity - sold), profit: proceeds - sold * values.entryPrice,
  };
}

const functions = {
  average: averagePurchase,
  dca: periodicPurchases,
  breakeven: ({ quantity, totalCost, feePercent, fixedFee }) => {
    if (!positive(quantity)) return null;
    const gross = (totalCost + fixedFee) / (1 - feePercent / 100);
    return { price: gross / quantity, gross };
  },
  valuation: ({ quantity, targetPrice, currentPrice }) => ({
    value: quantity * targetPrice,
    currentValue: positive(currentPrice) ? quantity * currentPrice : null,
    change: relative(targetPrice, currentPrice),
  }),
  profit: ({ quantity, totalCost, sellPrice, fees }) => {
    const netProceeds = quantity * sellPrice - fees;
    return { netProceeds, profit: netProceeds - totalCost, return: relative(netProceeds, totalCost) };
  },
  annualized: ({ initial, final, days }) => positive(initial) && Number.isInteger(days)
    ? { annualized: 100 * ((final / initial) ** (365 / days) - 1), total: relative(final, initial) } : null,
  marketcap: marketCap,
  dilution: ({ price, supply, futureSupply }) => {
    if (!positive(supply) || !positive(futureSupply)) return null;
    const marketCap = price * supply;
    const next = marketCap / futureSupply;
    return { price: next, priceChange: relative(next, price), supplyChange: relative(futureSupply, supply), marketCap };
  },
  unlocks: ({ price, supply, unlocked, marketCapChange }) => {
    if (!positive(supply)) return null;
    const newSupply = supply + unlocked;
    const next = apply(price * supply, marketCapChange) / newSupply;
    return { newSupply, supplyChange: relative(newSupply, supply), price: next, priceChange: relative(next, price) };
  },
  comparison: ({ priceA, targetA, supplyA, priceB, targetB, supplyB }) => {
    if (!positive(priceA) || !positive(priceB)) return null;
    const returnA = relative(targetA, priceA);
    const returnB = relative(targetB, priceB);
    return { returnA, returnB, marketCapA: targetA * supplyA, marketCapB: targetB * supplyB,
      spread: returnA - returnB };
  },
  portfolio,
  fx: ({ amount, rate }) => positive(rate) ? { euros: amount * rate, dollars: amount / rate } : null,
  drawdown: ({ decline, value }) => ({
    recovery: decline < 100 ? 100 * (1 / (1 - decline / 100) - 1) : null,
    remaining: value * (1 - decline / 100),
  }),
  ladder,
  scenarios: ({ down, middle, up, currentPrice, quantity }) => {
    if (down > middle || middle > up) return null;
    const priceDown = apply(currentPrice, down);
    const priceMiddle = apply(currentPrice, middle);
    const priceUp = apply(currentPrice, up);
    return { priceDown, priceMiddle, priceUp,
      valueDown: priceDown * quantity, valueMiddle: priceMiddle * quantity, valueUp: priceUp * quantity };
  },
};

function parseNumber(input) {
  if (typeof input === 'number') return input;
  if (typeof input !== 'string' || !input.trim()) return null;
  const value = input.trim().replace(/\s/g, '').replace(',', '.');
  if (!/^[-+]?\d*(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(value) || !/[0-9]/.test(value)) return null;
  return Number(value);
}

export function simulate(kind, values = {}) {
  const spec = SIMULATIONS.find(item => item.id === kind);
  if (!spec) return null;
  const normalized = {};
  for (const entry of spec.fields) {
    const raw = values[entry.name];
    const missing = raw == null || (typeof raw === 'string' && !raw.trim());
    const value = missing && entry.optional ? entry.default : parseNumber(raw);
    if (!Number.isFinite(value) || value < entry.min || value > (entry.max ?? Infinity)) return null;
    normalized[entry.name] = value;
  }
  const result = functions[kind](normalized);
  return result && Object.fromEntries(Object.entries(result).map(([key, value]) => [
    key, typeof value === 'number' && !Number.isFinite(value) ? null : value,
  ]));
}
