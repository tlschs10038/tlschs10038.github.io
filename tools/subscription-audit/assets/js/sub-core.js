/**
 * sub-core.js — pure model for the subscription audit.
 * Amounts are stored in dollars per month (already normalised from a
 * monthly or annual billing period).
 */

export const INVEST_RATE = 8;

/** Typical US list prices, late 2025. Labels only; no logos or artwork. */
export const PRESETS = Object.freeze([
  { id: 'netflix', name: 'Netflix', amount: 17.99 },
  { id: 'spotify', name: 'Spotify Premium', amount: 11.99 },
  { id: 'chatgpt', name: 'ChatGPT Plus', amount: 20 },
  { id: 'gym', name: 'Gym membership', amount: 45 },
  { id: 'disney', name: 'Disney+', amount: 9.99 },
  { id: 'youtube', name: 'YouTube Premium', amount: 13.99 },
  { id: 'prime', name: 'Amazon Prime', amount: 14.99 },
  { id: 'icloud', name: 'iCloud+ 200GB', amount: 2.99 },
  { id: 'adobe', name: 'Adobe Creative Cloud', amount: 59.99 },
  { id: 'hulu', name: 'Hulu', amount: 18.99 }
]);

export function monthlyAmount(amount, period = 'month') {
  const n = Number(amount) || 0;
  return period === 'year' ? n / 12 : n;
}

/** Future value of a level end-of-month contribution. */
export function investFutureValue(monthly, annualPct, years) {
  const i = annualPct / 100 / 12;
  const n = Math.round(years * 12);
  if (i === 0) return monthly * n;
  return monthly * ((Math.pow(1 + i, n) - 1) / i);
}

export function totalMonthly(items) {
  return items.reduce((sum, it) => sum + (Number(it.amount) || 0), 0);
}

/**
 * @param items [{name, amount (per month), period, cut}]
 */
export function summarize(items, years = 10, rate = INVEST_RATE) {
  const all = totalMonthly(items);
  const kept = totalMonthly(items.filter((it) => !it.cut));
  const cut = all - kept;
  const yearCost = (monthly, y) => monthly * 12 * y;

  return {
    monthly: all,
    annual: yearCost(all, 1),
    fiveYear: yearCost(all, 5),
    tenYear: yearCost(all, 10),
    keptMonthly: kept,
    keptTenYear: yearCost(kept, 10),
    cutMonthly: cut,
    cutAnnual: yearCost(cut, 1),
    cutFiveYear: yearCost(cut, 5),
    cutTenYear: yearCost(cut, 10),
    cutInvested: investFutureValue(cut, rate, years),
    allInvested: investFutureValue(all, rate, years),
    keptInvested: investFutureValue(kept, rate, years),
    annualValue: yearCost(all, 1),
    investedGain: investFutureValue(all, rate, years) - yearCost(all, years),
    rate
  };
}

/** Cumulative spending vs invested value, year by year. */
export function growthSeries(monthly, years = 10, rate = INVEST_RATE) {
  const rows = [];
  for (let y = 1; y <= years; y += 1) {
    rows.push({
      year: y,
      spent: monthly * 12 * y,
      invested: investFutureValue(monthly, rate, y)
    });
  }
  return rows;
}

export function round2(n) {
  return Math.round(n * 100) / 100;
}

export function formatMoney(n, digits = 2) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency', currency: 'USD',
    minimumFractionDigits: digits, maximumFractionDigits: digits
  }).format(n || 0);
}
