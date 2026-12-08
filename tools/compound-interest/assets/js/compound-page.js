import { simulate, chartSeries, DEFAULTS, normalizeState } from './compound-core.js';
import { drawStacked, hitIndex } from './chart.js';

const $ = (id) => document.getElementById(id);
const THIS_YEAR = new Date().getFullYear();

const money0 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const num0 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const fmt = (n) => money0.format(Math.round(n || 0));
const pct = (n) => `${Math.round((n || 0) * 100)}%`;

const form = $('calcForm');
const fields = {
  principal: $('principal'),
  monthly: $('monthly'),
  annualReturn: $('annualReturn'),
  years: $('years'),
  inflation: $('inflation'),
  fee: $('fee'),
  dividend: $('dividend'),
  tax: $('tax')
};
const drip = $('drip');
const canvas = $('chart');
const tooltip = $('tooltip');
const wrap = $('chartWrap');

let units = 'nominal';
let hoverIndex = null;
let lastResult = null;
let lastSeries = [];
let shareUrl = '';

/* ------------------------------- state I/O ------------------------------- */

const parseNum = (value, fallback = 0) => {
  const n = parseFloat(String(value).replace(/[^0-9.\-]/g, ''));
  return Number.isFinite(n) ? n : fallback;
};

function stateFromUrl() {
  const q = new URLSearchParams(location.search);
  const raw = {
    principal: q.has('p') ? q.get('p') : DEFAULTS.principal,
    monthly: q.has('m') ? q.get('m') : DEFAULTS.monthly,
    annualReturn: q.has('r') ? q.get('r') : DEFAULTS.annualReturn,
    years: q.has('y') ? q.get('y') : DEFAULTS.years,
    inflation: q.has('inf') ? q.get('inf') : DEFAULTS.inflation,
    fee: q.has('fee') ? q.get('fee') : DEFAULTS.fee,
    dividend: q.has('div') ? q.get('div') : DEFAULTS.dividend,
    drip: q.has('drip') ? q.get('drip') !== '0' : DEFAULTS.drip,
    tax: q.has('tax') ? q.get('tax') : DEFAULTS.tax
  };
  return normalizeState(raw);
}

function readForm() {
  return normalizeState({
    principal: parseNum(fields.principal.value, 0),
    monthly: parseNum(fields.monthly.value, 0),
    annualReturn: parseNum(fields.annualReturn.value, 0),
    years: parseNum(fields.years.value, 1),
    inflation: parseNum(fields.inflation.value, 0),
    fee: parseNum(fields.fee.value, 0),
    dividend: parseNum(fields.dividend.value, 0),
    drip: drip.checked,
    tax: parseNum(fields.tax.value, 0)
  });
}

function writeForm(s) {
  fields.principal.value = num0.format(s.principal);
  fields.monthly.value = num0.format(s.monthly);
  fields.annualReturn.value = s.annualReturn.toFixed(1);
  fields.years.value = String(s.years);
  $('yearsRange').value = String(s.years);
  fields.inflation.value = String(s.inflation);
  fields.fee.value = String(s.fee);
  fields.dividend.value = String(s.dividend);
  fields.tax.value = String(s.tax);
  drip.checked = s.drip;
}

function syncUrl(s) {
  const q = new URLSearchParams();
  q.set('p', String(s.principal));
  q.set('m', String(s.monthly));
  q.set('r', String(s.annualReturn));
  q.set('y', String(s.years));
  q.set('inf', String(s.inflation));
  q.set('fee', String(s.fee));
  q.set('div', String(s.dividend));
  q.set('drip', s.drip ? '1' : '0');
  q.set('tax', String(s.tax));
  shareUrl = `${location.origin}${location.pathname}?${q.toString()}`;
  history.replaceState(null, '', `?${q.toString()}`);
}

/* -------------------------------- render --------------------------------- */

function render() {
  const state = readForm();
  const res = simulate(state);
  lastResult = res;

  $('endYear').textContent = String(THIS_YEAR + state.years);
  $('finalTotal').textContent = fmt(res.total);
  $('finalReal').textContent = fmt(res.real);
  $('contribTotal').textContent = fmt(res.contributed);
  $('growthTotal').textContent = fmt(res.growth);

  const taxOn = state.tax > 0;
  $('afterTaxBox').classList.toggle('is-hidden', !taxOn);
  if (taxOn) {
    $('afterTaxVal').textContent = fmt(res.afterTax);
    $('afterTaxBox').querySelector('.k').textContent = `After ${state.tax}% tax`;
  }

  const sharePct = Math.max(0.015, Math.min(0.985, res.growthShare));
  $('barContrib').style.width = `${(1 - sharePct) * 100}%`;
  $('barGrowth').style.width = `${sharePct * 100}%`;
  $('footContrib').textContent = `${pct(1 - res.growthShare)} your money`;
  $('footGrowth').textContent = `${pct(res.growthShare)} growth`;

  const notes = [`At ${state.annualReturn.toFixed(1)}% a year for ${state.years} years, after ${state.fee}% in fees.`];
  if (!state.drip) notes.push('Dividends are paid out, not reinvested.');
  if (taxOn) notes.push('Tax is charged once on the final gain.');
  $('summaryNote').textContent = notes.join(' ');

  renderChart(state, res);
  renderTable(res, state);
  syncUrl(state);
  updatePresets(state);
  announce(`${fmt(res.total)} in ${THIS_YEAR + state.years}, about ${fmt(res.real)} in today's dollars.`);
}

let announceTimer = 0;
function announce(message) {
  clearTimeout(announceTimer);
  announceTimer = setTimeout(() => {
    const el = $('liveResult');
    if (el) el.textContent = message;
  }, 700);
}

function buildSeries(state, res) {
  const rows = chartSeries(res, units);
  const start = {
    year: 0,
    label: THIS_YEAR,
    contributed: state.principal,
    growth: 0,
    total: state.principal
  };
  return [start, ...rows];
}

function renderChart(state, res) {
  lastSeries = buildSeries(state, res);
  $('chartSub').textContent = units === 'real'
    ? `Buying power in ${THIS_YEAR} dollars, ${THIS_YEAR}–${THIS_YEAR + state.years}.`
    : `Contributions vs growth, ${THIS_YEAR}–${THIS_YEAR + state.years}.`;
  $('legendNote').textContent = units === 'real'
    ? `Adjusted for ${state.inflation}% inflation a year.`
    : 'Returns spread evenly, month to month.';
  const last = lastSeries[lastSeries.length - 1];
  canvas.setAttribute('aria-label', `Stacked area chart: contributions reach ${fmt(last.contributed)} and growth reaches ${fmt(last.growth)} over ${state.years} years.`);
  drawStacked(canvas, lastSeries, { hoverIndex });
}

function renderTable(res, state) {
  const rows = res.yearly;
  $('rowCount').textContent = String(rows.length);
  const body = rows.map((r) => `<tr>
      <td>${THIS_YEAR + r.year}</td>
      <td>${fmt(r.contributed)}</td>
      <td>${fmt(r.growth)}</td>
      <td>${fmt(r.total)}</td>
      <td>${fmt(r.real)}</td>
    </tr>`).join('');
  $('tableBody').innerHTML = body;
}

function updatePresets(state) {
  document.querySelectorAll('#returnPresets .chip').forEach((btn) => {
    const on = Math.abs(parseFloat(btn.dataset.return) - state.annualReturn) < 0.001 &&
      Math.abs(parseFloat(btn.dataset.dividend) - state.dividend) < 0.001;
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
}

/* ------------------------------- tooltip --------------------------------- */

function hideTooltip() {
  tooltip.hidden = true;
  if (hoverIndex !== null) {
    hoverIndex = null;
    drawStacked(canvas, lastSeries, { hoverIndex: null });
  }
}

function showTooltip(index) {
  const geom = canvas._geom;
  if (!geom || index == null) return hideTooltip();
  const d = lastSeries[index];
  if (!d) return hideTooltip();
  const n = lastSeries.length;
  tooltip.innerHTML = `
    <div class="tt-year">Year ${d.year} · ${d.label}</div>
    <div class="tt-row"><span>Contributions</span><b>${fmt(d.contributed)}</b></div>
    <div class="tt-row"><span>Growth</span><b>${fmt(d.growth)}</b></div>
    <div class="tt-row tt-total"><span>Balance</span><b>${fmt(d.total)}</b></div>`;
  tooltip.hidden = false;

  const w = wrap.clientWidth;
  const x = geom.x0 + ((geom.x1 - geom.x0) * index) / (n - 1 || 1);
  const y = geom.y1 + ((geom.y0 - geom.y1) * (1 - Math.min(1, d.total / geom.max)));
  const left = Math.max(88, Math.min(w - 88, x));
  tooltip.style.left = `${left}px`;
  tooltip.style.top = `${Math.max(60, y)}px`;
}

function handlePointer(e) {
  const i = hitIndex(canvas, e.clientX);
  if (i === null) return hideTooltip();
  if (i !== hoverIndex) {
    hoverIndex = i;
    drawStacked(canvas, lastSeries, { hoverIndex });
  }
  showTooltip(i);
}
canvas.addEventListener('pointermove', handlePointer);
canvas.addEventListener('pointerdown', handlePointer);
canvas.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'touch') hideTooltip(); });
canvas.addEventListener('pointercancel', hideTooltip);

/* -------------------------------- events --------------------------------- */

form.addEventListener('input', (e) => {
  const t = e.target;
  if (t === fields.years) {
    const v = Math.max(1, Math.min(40, Math.round(parseNum(t.value, 1))));
    $('yearsRange').value = String(v);
  }
  if (t === $('yearsRange')) {
    fields.years.value = t.value;
  }
  render();
});

form.addEventListener('change', render);

fields.years.addEventListener('blur', () => {
  const v = Math.max(1, Math.min(40, Math.round(parseNum(fields.years.value, DEFAULTS.years))));
  fields.years.value = String(v);
  $('yearsRange').value = String(v);
  render();
});

Object.entries(fields).forEach(([key, el]) => {
  el.addEventListener('focus', () => {
    if (key === 'years') return;
    el.value = el.value.replace(/,/g, '');
  });
  el.addEventListener('blur', () => {
    const s = readForm();
    if (key === 'principal' || key === 'monthly') el.value = num0.format(s[key]);
    else if (key === 'years') el.value = String(s.years);
    else el.value = String(s[key]);
    render();
  });
});

document.querySelectorAll('#returnPresets .chip').forEach((btn) => {
  btn.addEventListener('click', () => {
    fields.annualReturn.value = btn.dataset.return;
    fields.dividend.value = btn.dataset.dividend;
    render();
    $('advanced').open = true;
  });
});

document.querySelectorAll('.seg-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    units = btn.dataset.units;
    document.querySelectorAll('.seg-btn').forEach((b) => {
      const on = b === btn;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    hoverIndex = null;
    hideTooltip();
    renderChart(readForm(), lastResult);
  });
});

$('shareBtn').addEventListener('click', async () => {
  const btn = $('shareBtn');
  syncUrl(readForm());
  const ok = await copyText(shareUrl);
  btn.textContent = ok ? 'Link copied' : 'Copy this page URL';
  btn.classList.toggle('done', ok);
  toast(ok ? 'Share link copied' : 'Could not copy automatically');
  setTimeout(() => {
    btn.textContent = 'Copy link to this calculation';
    btn.classList.remove('done');
  }, 2200);
});

$('copyCsv').addEventListener('click', async () => {
  const res = lastResult;
  const lines = ['Year,Contributions,Growth,Balance,Real balance'];
  res.yearly.forEach((r) => {
    lines.push([THIS_YEAR + r.year, r.contributed, r.growth, r.total, r.real].join(','));
  });
  const ok = await copyText(lines.join('\n'));
  toast(ok ? 'CSV copied' : 'Could not copy automatically');
});

$('resetBtn').addEventListener('click', () => {
  writeForm(DEFAULTS);
  history.replaceState(null, '', location.pathname);
  render();
});

function toast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('is-on');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove('is-on'), 2200);
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (e) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-1000px';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (e2) { ok = false; }
    ta.remove();
    return ok;
  }
}

/* --------------------------------- boot ---------------------------------- */

if ('ResizeObserver' in window) {
  let raf = 0;
  new ResizeObserver(() => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      if (lastSeries.length) drawStacked(canvas, lastSeries, { hoverIndex });
    });
  }).observe(wrap);
}

writeForm(stateFromUrl());
render();

document.querySelectorAll('[data-year]').forEach((el) => { el.textContent = String(THIS_YEAR); });
