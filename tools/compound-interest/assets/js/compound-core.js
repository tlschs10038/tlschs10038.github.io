/**
 * compound-core.js — pure compound-interest model.
 * No DOM access: the page and the unit tests both use these functions.
 *
 * Monthly model, contributions at the end of each month, returns spread
 * evenly through the year. All rates are annual percentages.
 */

export const DEFAULTS = Object.freeze({
  principal: 10000,
  monthly: 500,
  annualReturn: 8,
  years: 30,
  inflation: 2.5,
  fee: 0.05,
  dividend: 1.4,
  drip: true,
  tax: 0
});

export const LIMITS = Object.freeze({
  principal: [0, 10000000],
  monthly: [0, 100000],
  annualReturn: [-5, 20],
  years: [1, 40],
  inflation: [0, 12],
  fee: [0, 3],
  dividend: [0, 6],
  tax: [0, 50]
});

const num = (v, fallback) => {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(/[^0-9.\-]/g, ''));
  return Number.isFinite(n) ? n : fallback;
};

export function clamp(value, [min, max]) {
  return Math.min(max, Math.max(min, value));
}

/** Normalise arbitrary input (URL, form values) into a safe state. */
export function normalizeState(raw = {}) {
  const s = { ...DEFAULTS, ...raw };
  return {
    principal: clamp(num(s.principal, DEFAULTS.principal), LIMITS.principal),
    monthly: clamp(num(s.monthly, DEFAULTS.monthly), LIMITS.monthly),
    annualReturn: clamp(num(s.annualReturn, DEFAULTS.annualReturn), LIMITS.annualReturn),
    years: Math.round(clamp(num(s.years, DEFAULTS.years), LIMITS.years)),
    inflation: clamp(num(s.inflation, DEFAULTS.inflation), LIMITS.inflation),
    fee: clamp(num(s.fee, DEFAULTS.fee), LIMITS.fee),
    dividend: clamp(num(s.dividend, DEFAULTS.dividend), LIMITS.dividend),
    drip: s.drip === false || s.drip === 'false' || s.drip === '0' ? false : true,
    tax: clamp(num(s.tax, DEFAULTS.tax), LIMITS.tax)
  };
}

/**
 * Project a portfolio month by month.
 *
 * - Fee is taken off the gross return each year (a 0.05% expense ratio on an
 *   8% return leaves 7.95%).
 * - Dividend yield is part of the total return. With DRIP on, dividends are
 *   reinvested and compound. With DRIP off, they accumulate as idle cash.
 * - Tax is charged once, at the end, on the realised gain. It is a planning
 *   assumption, not a tax return.
 */
export function simulate(rawState) {
  const s = normalizeState(rawState);
  const months = s.years * 12;
  const netAnnual = s.annualReturn - s.fee;
  const monthlyRate = netAnnual / 100 / 12;
  const dividendRate = s.dividend / 100 / 12;
  const priceRate = (netAnnual - s.dividend) / 100 / 12;
  const inflation = s.inflation / 100;

  let invested = s.principal;
  let cash = 0;
  let contributed = s.principal;
  const yearly = [];

  for (let m = 1; m <= months; m += 1) {
    if (s.drip) {
      invested *= 1 + monthlyRate;
    } else {
      cash += invested * dividendRate;
      invested *= 1 + priceRate;
    }
    invested += s.monthly;
    contributed += s.monthly;

    if (m % 12 === 0) {
      const total = invested + cash;
      const year = m / 12;
      yearly.push({
        year,
        contributed: round2(contributed),
        total: round2(total),
        growth: round2(total - contributed),
        real: round2(total / Math.pow(1 + inflation, year))
      });
    }
  }

  const total = invested + cash;
  const growth = total - contributed;
  const taxAmount = growth > 0 ? growth * (s.tax / 100) : 0;
  const afterTax = total - taxAmount;
  const deflator = Math.pow(1 + inflation, s.years);

  const out = {
    state: s,
    months,
    contributed: round2(contributed),
    total: round2(total),
    growth: round2(growth),
    tax: round2(taxAmount),
    afterTax: round2(afterTax),
    real: round2(total / deflator),
    realAfterTax: round2(afterTax / deflator),
    growthShare: total > 0 ? growth / total : 0,
    multiple: contributed > 0 ? total / contributed : 0,
    yearly
  };
  return out;
}

/** Future value of a present sum plus a level end-of-month contribution. */
export function futureValue(principal, monthly, annualPct, years) {
  const i = annualPct / 100 / 12;
  const n = years * 12;
  if (i === 0) return principal + monthly * n;
  const factor = Math.pow(1 + i, n);
  return principal * factor + monthly * ((factor - 1) / i);
}

export function round2(n) {
  return Math.round(n * 100) / 100;
}

/* ------------------------------ chart helpers ------------------------------ */

const NICE = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];

/** Round an axis maximum up to something readable. */
export function niceMax(value) {
  if (value <= 0) return 1;
  const exp = Math.pow(10, Math.floor(Math.log10(value)));
  const f = value / exp;
  const pick = NICE.find((n) => n >= f - 1e-9) ?? 10;
  return pick * exp;
}

/** Series used by the chart, in nominal or inflation-adjusted dollars. */
export function chartSeries(result, units = 'nominal') {
  const rows = result.yearly;
  if (!rows.length) return [];
  const firstYear = new Date().getFullYear();
  return rows.map((r) => ({
    year: r.year,
    label: firstYear + r.year,
    contributed: units === 'real' ? r.contributed / Math.pow(1 + result.state.inflation / 100, r.year) : r.contributed,
    growth: units === 'real'
      ? (r.total - r.contributed) / Math.pow(1 + result.state.inflation / 100, r.year)
      : r.total - r.contributed,
    total: units === 'real' ? r.real : r.total
  }));
}
