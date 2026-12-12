/* Mortgage chart — stacked bars of interest and principal, one bar per year.
   Drawn on a canvas with the colours the stylesheet already defines, with a
   tooltip for pointer devices. The table under it carries the same numbers. */
(function () {
  'use strict';

  function css(name, fallback) {
    var v = getComputedStyle(document.documentElement).getPropertyValue(name);
    return (v && v.trim()) || fallback;
  }

  function compact(n) {
    var sym = arguments.length > 1 ? arguments[1] : '$';
    if (n >= 1e6) return sym + (n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + 'M';
    if (n >= 1e3) return sym + Math.round(n / 1e3) + 'k';
    return sym + Math.round(n);
  }

  function draw(canvas, rows, opts) {
    var o = opts || {};
    var money = o.money || function (n) { return '$' + Math.round(n); };
    var sym = o.symbol || '$';
    var unit = o.unit === 'share' ? 'share' : 'amount';
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var cssW = canvas.clientWidth || canvas.parentNode.clientWidth || 600;
    var cssH = canvas.clientHeight || 320;
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    var ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);

    if (!rows.length) return;

    var colorCost = css('--chart-cost', '#949b91');
    var colorGrowth = css('--chart-growth', '#3f9d78');
    var colorGrid = css('--chart-grid', '#eae7df');
    var colorAxis = css('--chart-axis', '#6b726b');
    var colorMuted = css('--muted', '#5f665f');
    var colorInk = css('--ink', '#141815');

    var isSmall = cssW < 520;
    var pad = { l: isSmall ? 44 : 56, r: 8, t: 10, b: 26 };
    var plotW = cssW - pad.l - pad.r;
    var plotH = cssH - pad.t - pad.b;

    var max = 0;
    rows.forEach(function (r) {
      var v = r.interest + r.principal;
      if (v > max) max = v;
    });
    if (max <= 0) max = 1;
    max = max * 1.04;

    var ticks = 4;
    ctx.font = '11px Inter, system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    for (var t = 0; t <= ticks; t++) {
      var frac = t / ticks;
      var y = pad.t + plotH - frac * plotH;
      ctx.strokeStyle = colorGrid;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pad.l, Math.round(y) + 0.5);
      ctx.lineTo(pad.l + plotW, Math.round(y) + 0.5);
      ctx.stroke();
      ctx.fillStyle = colorAxis;
      ctx.textAlign = 'right';
      var label = unit === 'share' ? Math.round(frac * 100) + '%' : compact(frac * max, sym);
      ctx.fillText(label, pad.l - 8, y);
    }

    var n = rows.length;
    var slot = plotW / n;
    var bw = Math.max(2, Math.min(slot * 0.68, 26));
    var geom = [];

    rows.forEach(function (r, i) {
      var total = r.interest + r.principal;
      var x = pad.l + slot * i + (slot - bw) / 2;
      var hTotal = unit === 'share' ? plotH : (total / max) * plotH;
      var interestShare = total > 0 ? r.interest / total : 0;
      var hInterest = hTotal * interestShare;
      var hPrincipal = hTotal - hInterest;
      var yBase = pad.t + plotH;

      ctx.fillStyle = colorCost;
      ctx.fillRect(x, yBase - hInterest, bw, hInterest);
      ctx.fillStyle = colorGrowth;
      ctx.fillRect(x, yBase - hInterest - hPrincipal, bw, hPrincipal);
      geom.push({ x: x, w: bw, y: yBase - hTotal, h: hTotal, row: r, i: i });
    });

    /* x labels */
    ctx.fillStyle = colorMuted;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    var every = Math.max(1, Math.ceil(n / (isSmall ? 4 : 8)));
    rows.forEach(function (r, i) {
      if (i % every !== 0 && i !== n - 1) return;
      var cx = pad.l + slot * i + slot / 2;
      ctx.fillText('Y' + r.year, cx, pad.t + plotH + 8);
    });

    canvas._geom = { geom: geom, pad: pad, plotW: plotW, plotH: plotH, money: money, unit: unit, colorInk: colorInk };
    canvas.setAttribute('aria-label', 'Interest and principal paid each year, ' + n + ' years, ' +
      (unit === 'share' ? 'shown as a share of each year' : 'largest year ' + money(max)));
  }

  function attach(canvas, tooltip) {
    if (!canvas || canvas._wired) return;
    canvas._wired = true;

    function show(ev) {
      var g = canvas._geom;
      if (!g) return;
      var rect = canvas.getBoundingClientRect();
      var x = ev.clientX - rect.left;
      var y = ev.clientY - rect.top;
      var hit = null;
      g.geom.forEach(function (b) {
        if (x >= b.x - 2 && x <= b.x + b.w + 2 && y >= b.y - 6 && y <= g.pad.t + g.plotH + 6) hit = b;
      });
      if (!hit) { hide(); return; }
      var r = hit.row;
      tooltip.innerHTML = '<div class="tt-year">Year ' + r.year + '</div>' +
        '<div class="tt-row"><span>Interest</span><b>' + g.money(r.interest) + '</b></div>' +
        '<div class="tt-row"><span>Principal</span><b>' + g.money(r.principal) + '</b></div>' +
        '<div class="tt-row tt-total"><span>Balance</span><b>' + g.money(r.balance) + '</b></div>';
      tooltip.hidden = false;
      var cx = hit.x + hit.w / 2;
      tooltip.style.left = Math.max(8, Math.min(canvas.clientWidth - 8, cx)) + 'px';
      tooltip.style.top = Math.max(28, hit.y) + 'px';
    }

    function hide() { tooltip.hidden = true; }

    canvas.addEventListener('pointermove', show);
    canvas.addEventListener('pointerdown', show);
    canvas.addEventListener('pointerleave', hide);
    canvas.addEventListener('pointercancel', hide);
  }

  window.MortgageChart = { draw: draw, attach: attach, compact: compact };
})();
