import { PRESETS, monthlyAmount, summarize, growthSeries, INVEST_RATE, formatMoney } from './sub-core.js';
import { drawLines } from './chart.js';

const $ = (id) => document.getElementById(id);
const THIS_YEAR = new Date().getFullYear();
const STORE_KEY = 'tools.subaudit.v2';
const CHART_YEARS = 10;

const money2 = (n) => formatMoney(n, 2);
const money0 = (n) => formatMoney(n, 0);

const listEl = $('subList');
const chipsEl = $('presetChips');
const emptyEl = $('emptyState');
let items = load();
let hoverIndex = null;
let lastMonthly = 0;

/* ------------------------------- storage --------------------------------- */

function load() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((it) => it && typeof it.name === 'string')
      .map((it) => ({
        id: String(it.id || uid()),
        name: it.name.slice(0, 60),
        amount: Math.max(0, Number(it.amount) || 0),
        period: it.period === 'year' ? 'year' : 'month',
        cut: !!it.cut
      }))
      .slice(0, 60);
  } catch (e) {
    return [];
  }
}

function save() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(items));
  } catch (e) { /* storage may be full or blocked; the calculator still works */ }
}

function uid() {
  if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
  return `s${Date.now()}${Math.random().toString(16).slice(2)}`;
}

/* ------------------------------- helpers --------------------------------- */

const monthlyOf = (it) => monthlyAmount(it.amount, it.period);
const monthlyItems = () => items.map((it) => ({ ...it, amount: monthlyOf(it) }));

function nameExists(name) {
  const n = name.trim().toLowerCase();
  return items.some((it) => it.name.trim().toLowerCase() === n);
}

/* -------------------------------- render --------------------------------- */

function renderList() {
  listEl.innerHTML = items.map((it) => `
    <li class="sub-row${it.cut ? ' is-cut' : ''}" data-id="${it.id}">
      <input type="checkbox" class="cutbox" ${it.cut ? 'checked' : ''} aria-label="Cut ${escapeAttr(it.name)}">
      <div class="sub-name"><input type="text" value="${escapeAttr(it.name)}" maxlength="60" aria-label="Subscription name"></div>
      <div class="money-mini"><span>$</span><input type="text" inputmode="decimal" value="${formatNum(it.amount)}" aria-label="Amount for ${escapeAttr(it.name)}"></div>
      <select class="period" aria-label="Billing period for ${escapeAttr(it.name)}">
        <option value="month"${it.period === 'month' ? ' selected' : ''}>/mo</option>
        <option value="year"${it.period === 'year' ? ' selected' : ''}>/yr</option>
      </select>
      <button type="button" class="icon-btn" data-action="remove" aria-label="Remove ${escapeAttr(it.name)}">
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
          <path d="M3 3l8 8M11 3l-8 8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
        </svg>
      </button>
    </li>`).join('');
  emptyEl.style.display = items.length ? 'none' : 'block';
}

function renderChips() {
  chipsEl.innerHTML = PRESETS.map((p) => {
    const on = nameExists(p.name);
    return `<button type="button" class="chip" data-preset="${p.id}" aria-pressed="${on}">
      <span class="plus" aria-hidden="true">${on ? '✓' : '+'}</span>${p.name}
    </button>`;
  }).join('');
}

function updateTotals() {
  const s = summarize(monthlyItems(), CHART_YEARS, INVEST_RATE);
  const cutCount = items.filter((it) => it.cut).length;

  $('monthlyTotal').textContent = money2(s.monthly);
  $('annualTotal').textContent = money2(s.annual);
  $('fiveTotal').textContent = money0(s.fiveYear);
  $('tenTotal').textContent = money0(s.tenYear);
  $('countTotal').textContent = `${items.length}`;

  $('investedTotal').textContent = money0(s.allInvested);
  $('paidIn').textContent = money0(s.tenYear);
  $('growthTotal').textContent = money0(s.investedGain);

  $('subNote').textContent = items.length
    ? `Prices held flat. At 8% a year the same money is worth ${money0(s.allInvested)} after ten years.`
    : 'Add a subscription to see what it costs over time.';

  const savings = $('savings');
  if (cutCount > 0) {
    savings.classList.add('is-on');
    $('savingsTitle').textContent = `Cutting ${cutCount} subscription${cutCount > 1 ? 's' : ''} frees ${money2(s.cutMonthly)} a month`;
    $('savingsText').innerHTML = `That is ${money0(s.cutAnnual)} a year and ${money0(s.cutTenYear)} over ten years. Invested at ${INVEST_RATE}% a year, it would be about <b>${money0(s.cutInvested)}</b>. Your bill would drop to ${money2(s.keptMonthly)} a month.`;
  } else {
    savings.classList.remove('is-on');
    $('savingsTitle').textContent = 'If you cut the ticked ones';
    $('savingsText').textContent = 'Tick the ones you would cancel to see what it frees up.';
  }

  renderChart(s.monthly);
  announce(`${money2(s.monthly)} a month, ${money0(s.tenYear)} over ten years.`);
}

let announceTimer = 0;
function announce(message) {
  clearTimeout(announceTimer);
  announceTimer = setTimeout(() => {
    const el = $('liveResult');
    if (el) el.textContent = message;
  }, 700);
}

function renderChart(monthly) {
  lastMonthly = monthly;
  const series = growthSeries(monthly, CHART_YEARS, INVEST_RATE).map((r) => ({
    year: r.year,
    label: THIS_YEAR + r.year - 1,
    spent: r.spent,
    invested: r.invested
  }));
  $('subChartSub').textContent = monthly > 0
    ? `${money2(monthly)} a month, ${CHART_YEARS} years.`
    : 'Add a subscription to see the comparison.';
  $('subChart').setAttribute('aria-label',
    `Line chart over ten years: spending ${money0(series[series.length - 1].spent)} versus ${money0(series[series.length - 1].invested)} invested at 8%.`);
  drawLines($('subChart'), series, { hoverIndex });
}

function renderAll() {
  renderList();
  renderChips();
  updateTotals();
  save();
}

/* -------------------------------- events --------------------------------- */

chipsEl.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-preset]');
  if (!btn) return;
  const preset = PRESETS.find((p) => p.id === btn.dataset.preset);
  if (!preset) return;
  if (nameExists(preset.name)) {
    const row = [...listEl.querySelectorAll('.sub-row')].find((li) =>
      li.querySelector('.sub-name input').value.trim().toLowerCase() === preset.name.toLowerCase());
    if (row) {
      row.scrollIntoView({ block: 'center', behavior: 'smooth' });
      row.querySelector('.money-mini input').focus();
    }
    return;
  }
  items.push({ id: uid(), name: preset.name, amount: preset.amount, period: 'month', cut: false });
  renderAll();
  if (window.matchMedia('(hover: hover)').matches) {
    const rows = listEl.querySelectorAll('.sub-row');
    const last = rows[rows.length - 1];
    if (last) last.querySelector('.money-mini input').focus();
  }
});

$('subForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const nameEl = $('newName');
  const amountEl = $('newAmount');
  const periodEl = $('newPeriod');
  const name = nameEl.value.trim();
  const amount = parseFloat(amountEl.value.replace(/[^0-9.]/g, ''));
  if (!name) { nameEl.focus(); return; }
  if (!Number.isFinite(amount) || amount <= 0) { amountEl.focus(); return; }
  items.push({ id: uid(), name: name.slice(0, 60), amount, period: periodEl.value, cut: false });
  nameEl.value = '';
  amountEl.value = '';
  periodEl.value = 'month';
  renderAll();
  nameEl.focus();
});

listEl.addEventListener('input', (e) => {
  const row = e.target.closest('.sub-row');
  if (!row) return;
  const it = items.find((x) => x.id === row.dataset.id);
  if (!it) return;
  if (e.target.matches('.sub-name input')) {
    it.name = e.target.value.slice(0, 60);
  } else if (e.target.matches('.money-mini input')) {
    const n = parseFloat(e.target.value.replace(/[^0-9.]/g, ''));
    it.amount = Number.isFinite(n) ? Math.max(0, n) : 0;
    row.classList.toggle('is-cut', it.cut);
  }
  save();
  updateTotals();
});

listEl.addEventListener('change', (e) => {
  const row = e.target.closest('.sub-row');
  if (!row) return;
  const it = items.find((x) => x.id === row.dataset.id);
  if (!it) return;
  if (e.target.matches('.cutbox')) {
    it.cut = e.target.checked;
    row.classList.toggle('is-cut', it.cut);
    save();
    updateTotals();
    renderChips();
  } else if (e.target.matches('.period')) {
    it.period = e.target.value;
    save();
    updateTotals();
  }
});

listEl.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-action="remove"]');
  if (!btn) return;
  const row = btn.closest('.sub-row');
  items = items.filter((it) => it.id !== row.dataset.id);
  renderAll();
});

listEl.addEventListener('blur', (e) => {
  if (e.target.matches('.sub-name input')) {
    renderChips();
    return;
  }
  if (!e.target.matches('.money-mini input')) return;
  const n = parseFloat(e.target.value.replace(/[^0-9.]/g, ''));
  e.target.value = Number.isFinite(n) ? formatNum(n) : '0.00';
}, true);

$('clearBtn').addEventListener('click', () => {
  if (!items.length) return;
  if (!window.confirm('Remove all subscriptions from this browser?')) return;
  items = [];
  renderAll();
  toast('List cleared');
});

/* -------------------------------- tooltip -------------------------------- */

const canvas = $('subChart');
const wrap = $('subChartWrap');
const tooltip = $('subTooltip');

function hideTooltip() {
  tooltip.hidden = true;
  if (hoverIndex !== null) {
    hoverIndex = null;
    renderChart(lastMonthly);
  }
}

function handlePointer(e) {
  const idx = hitIndexSafe(e.clientX);
  const geom = canvas._geom;
  if (idx === null || !geom || !lastMonthly) return hideTooltip();
  const series = growthSeries(lastMonthly, CHART_YEARS, INVEST_RATE);
  const d = series[idx];
  if (!d) return hideTooltip();
  if (idx !== hoverIndex) {
    hoverIndex = idx;
    renderChart(lastMonthly);
    drawTooltip(d, idx, geom);
  } else {
    drawTooltip(d, idx, geom);
  }
}
canvas.addEventListener('pointermove', handlePointer);
canvas.addEventListener('pointerdown', handlePointer);

function drawTooltip(d, idx, geom) {
  const n = geom.n;
  tooltip.innerHTML = `
    <div class="tt-year">Year ${d.year} · ${THIS_YEAR + d.year - 1}</div>
    <div class="tt-row"><span>Spent</span><b>${money0(d.spent)}</b></div>
    <div class="tt-row"><span>If invested</span><b>${money0(d.invested)}</b></div>
    <div class="tt-row tt-total"><span>Difference</span><b>${money0(d.invested - d.spent)}</b></div>`;
  tooltip.hidden = false;
  const w = wrap.clientWidth;
  const x = geom.x0 + ((geom.x1 - geom.x0) * idx) / (n - 1 || 1);
  const top = Math.min(geom.y0, geom.y1 + (geom.y0 - geom.y1) * (1 - Math.min(1, d.invested / geom.max)));
  tooltip.style.left = `${Math.max(88, Math.min(w - 88, x))}px`;
  tooltip.style.top = `${Math.max(64, top)}px`;
}

function hitIndexSafe(clientX) {
  const geom = canvas._geom;
  if (!geom) return null;
  const rect = canvas.getBoundingClientRect();
  const x = clientX - rect.left;
  if (x < geom.x0 - 12 || x > geom.x1 + 12) return null;
  const step = (geom.x1 - geom.x0) / (geom.n - 1 || 1);
  return Math.max(0, Math.min(geom.n - 1, Math.round((x - geom.x0) / step)));
}

canvas.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'touch') hideTooltip(); });
canvas.addEventListener('pointercancel', hideTooltip);

/* ------------------------------- utilities -------------------------------- */

function escapeAttr(s) {
  return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function formatNum(n) {
  const v = Number(n) || 0;
  return Number.isInteger(v) ? v.toFixed(2) : v.toFixed(2);
}

function toast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('is-on');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove('is-on'), 2200);
}

/* --------------------------------- boot ---------------------------------- */

if ('ResizeObserver' in window) {
  let raf = 0;
  new ResizeObserver(() => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => renderChart(lastMonthly));
  }).observe(wrap);
}

renderAll();
document.querySelectorAll('[data-year]').forEach((el) => { el.textContent = String(THIS_YEAR); });
