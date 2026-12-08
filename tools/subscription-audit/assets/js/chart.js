/**
 * chart.js — small canvas chart helpers shared by both calculators.
 * Two shapes: a stacked area (contributions + growth) and a two-line chart.
 * Everything is drawn in device pixels so text stays sharp on phones.
 */

export function compactMoney(n, currency = '$') {
  const v = Math.abs(n);
  let out;
  if (v >= 1e9) out = `${trim(v / 1e9)}B`;
  else if (v >= 1e6) out = `${trim(v / 1e6)}M`;
  else if (v >= 1e3) out = `${trim(v / 1e3)}k`;
  else out = String(Math.round(v));
  return (n < 0 ? '-' : '') + currency + out;
}

function trim(n) {
  const s = n >= 100 ? n.toFixed(0) : n >= 10 ? n.toFixed(0) : n.toFixed(1);
  return s.replace(/\.0$/, '');
}

function emptyState(ctx, w, h, message) {
  ctx.fillStyle = css('--muted', '#5f665f');
  ctx.font = '13px "Inter", ui-sans-serif, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(message, w / 2, h / 2);
}

function css(name, fallback) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fallback;
}

function setup(canvas) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  const w = canvas.clientWidth || canvas.parentElement.clientWidth || 600;
  const h = canvas.clientHeight || 300;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  return { ctx, w, h };
}

function frame(w, h) {
  const pad = { l: 50, r: 12, t: 14, b: 26 };
  return { pad, x0: pad.l, x1: w - pad.r, y0: h - pad.b, y1: pad.t };
}

function niceMax(value) {
  if (value <= 0) return 1;
  const exp = Math.pow(10, Math.floor(Math.log10(value)));
  const f = value / exp;
  const steps = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];
  const pick = steps.find((s) => s >= f - 1e-9) ?? 10;
  return pick * exp;
}

function drawAxes({ ctx, w, h }, max, labels, { yFormat, xLabel }) {
  const g = frame(w, h);
  ctx.font = '11px ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  ctx.fillStyle = css('--chart-axis', '#767d76');
  ctx.strokeStyle = css('--chart-grid', '#eae7df');
  ctx.lineWidth = 1;

  const ticks = 4;
  for (let i = 0; i <= ticks; i += 1) {
    const v = (max / ticks) * i;
    const y = Math.round(g.y0 - ((g.y0 - g.y1) * i) / ticks) + 0.5;
    ctx.beginPath();
    ctx.moveTo(g.x0, y);
    ctx.lineTo(g.x1, y);
    ctx.stroke();
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(yFormat(v), g.x0 - 8, y);
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  if (xLabel) {
    ctx.fillText(xLabel, (g.x0 + g.x1) / 2, g.y0 + 14);
  }
  ctx.textAlign = 'center';
  const n = labels.length;
  const step = n <= 8 ? 1 : n <= 16 ? 2 : n <= 26 ? 5 : 10;
  labels.forEach((lab, i) => {
    if (i % step !== 0 && i !== n - 1) return;
    const x = g.x0 + ((g.x1 - g.x0) * i) / (n - 1 || 1);
    ctx.fillText(String(lab), x, g.y0 + 8);
  });
  ctx.strokeStyle = css('--line', '#e8e5dd');
  ctx.beginPath();
  ctx.moveTo(g.x0, g.y0 + 0.5);
  ctx.lineTo(g.x1, g.y0 + 0.5);
  ctx.stroke();
  return g;
}

function xAt(g, i, n) {
  return g.x0 + ((g.x1 - g.x0) * i) / (n - 1 || 1);
}
function yAt(g, v, max) {
  return g.y0 - ((g.y0 - g.y1) * Math.max(0, v)) / max;
}

/**
 * Stacked area: contributions at the bottom, growth on top.
 * series: [{label, contributed, growth, total}] in order.
 * Returns nothing; the geometry is stored on the canvas for hit testing.
 */
export function drawStacked(canvas, series, opts = {}) {
  const { ctx, w, h } = setup(canvas);
  if (!series.length) { canvas._geom = null; return; }
  const maxTotal = Math.max(...series.map((d) => d.total));
  if (maxTotal <= 0) {
    emptyState(ctx, w, h, 'Enter an amount to see the projection');
    canvas._geom = null;
    return;
  }
  const max = niceMax(maxTotal);
  const labels = series.map((d) => d.label);
  const g = drawAxes({ ctx, w, h }, max, labels, { yFormat: (v) => compactMoney(v) });
  const n = series.length;
  const growthColor = css('--chart-growth', '#3f9d78');
  const contribColor = css('--chart-contrib', '#cdd1c8');

  // contributions area
  ctx.beginPath();
  ctx.moveTo(xAt(g, 0, n), g.y0);
  series.forEach((d, i) => ctx.lineTo(xAt(g, i, n), yAt(g, d.contributed, max)));
  ctx.lineTo(xAt(g, n - 1, n), g.y0);
  ctx.closePath();
  ctx.fillStyle = contribColor;
  ctx.fill();

  // growth area, stacked on top of contributions
  ctx.beginPath();
  series.forEach((d, i) => {
    const x = xAt(g, i, n);
    const y = yAt(g, d.contributed + d.growth, max);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  for (let i = n - 1; i >= 0; i -= 1) {
    ctx.lineTo(xAt(g, i, n), yAt(g, series[i].contributed, max));
  }
  ctx.closePath();
  ctx.fillStyle = growthColor;
  ctx.globalAlpha = 0.92;
  ctx.fill();
  ctx.globalAlpha = 1;

  // outline of the top edge for definition
  ctx.beginPath();
  series.forEach((d, i) => {
    const x = xAt(g, i, n);
    const y = yAt(g, d.contributed + d.growth, max);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.strokeStyle = growthColor;
  ctx.lineWidth = 1.5;
  ctx.lineJoin = 'round';
  ctx.stroke();

  drawHover(ctx, g, n, series, max, opts.hoverIndex, (d) => d.contributed + d.growth, growthColor);
  canvas._geom = { x0: g.x0, x1: g.x1, y0: g.y0, y1: g.y1, n, max };
}

/**
 * Two lines with a soft fill between them (cost vs invested value).
 * series: [{label, spent, invested}]
 */
export function drawLines(canvas, series, opts = {}) {
  const { ctx, w, h } = setup(canvas);
  if (!series.length) { canvas._geom = null; return; }
  const top = Math.max(...series.map((d) => Math.max(d.spent, d.invested)));
  if (top <= 0) {
    emptyState(ctx, w, h, 'Add a subscription to compare paying and investing');
    canvas._geom = null;
    return;
  }
  const max = niceMax(top);
  const labels = series.map((d) => d.label);
  const g = drawAxes({ ctx, w, h }, max, labels, { yFormat: (v) => compactMoney(v) });
  const n = series.length;
  const costColor = css('--chart-cost', '#a9b0a5');
  const invColor = css('--chart-growth', '#3f9d78');

  // gap fill
  ctx.beginPath();
  series.forEach((d, i) => {
    const x = xAt(g, i, n);
    const y = yAt(g, d.invested, max);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  for (let i = n - 1; i >= 0; i -= 1) {
    ctx.lineTo(xAt(g, i, n), yAt(g, series[i].spent, max));
  }
  ctx.closePath();
  ctx.fillStyle = invColor;
  ctx.globalAlpha = 0.15;
  ctx.fill();
  ctx.globalAlpha = 1;

  const line = (key, color, width) => {
    ctx.beginPath();
    series.forEach((d, i) => {
      const x = xAt(g, i, n);
      const y = yAt(g, d[key], max);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineJoin = 'round';
    ctx.stroke();
  };
  line('spent', costColor, 2);
  line('invested', invColor, 2.25);

  drawHover(ctx, g, n, series, max, opts.hoverIndex, (d) => d.invested, invColor);
  canvas._geom = { x0: g.x0, x1: g.x1, y0: g.y0, y1: g.y1, n, max };
}

function drawHover(ctx, g, n, series, max, index, topFn, color) {
  if (index == null || index < 0) return;
  const x = Math.round(xAt(g, index, n)) + 0.5;
  ctx.strokeStyle = css('--chart-axis', '#767d76');
  ctx.globalAlpha = 0.4;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x, g.y0);
  ctx.lineTo(x, g.y1);
  ctx.stroke();
  ctx.globalAlpha = 1;

  const y = yAt(g, topFn(series[index]), max);
  ctx.beginPath();
  ctx.arc(x, y, 4, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x, y, 2, 0, Math.PI * 2);
  ctx.fillStyle = css('--panel', '#fff');
  ctx.fill();
}

/** Which data point a pointer is over, using the geometry of the last draw. */
export function hitIndex(canvas, clientX) {
  const geom = canvas._geom;
  if (!geom) return null;
  const rect = canvas.getBoundingClientRect();
  const x = clientX - rect.left;
  const step = (geom.x1 - geom.x0) / (geom.n - 1 || 1);
  const i = Math.round((x - geom.x0) / step);
  if (x < geom.x0 - 12 || x > geom.x1 + 12) return null;
  return Math.max(0, Math.min(geom.n - 1, i));
}
