/* Freelance rate — page behaviour. Reads the form, calls the core, paints the page. */
(function () {
  'use strict';

  var Core = window.FreelanceCore;
  var M = window.Money;
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  var DEFAULTS = {
    mode: 'net', target: '80,000', taxPct: '30', vacationDays: '15', holidayDays: '10', sickDays: '5',
    hoursPerDay: '8', nonBillPct: '30', fixedMonthly: '500', variablePct: '3',
    currency: 'USD', quoteHours: '40', quoteBuffer: '15'
  };

  var form = $('#rateForm');
  var currency = $('#currency');
  var mode = DEFAULTS.mode;
  var toastTimer = null;

  function numText(el) { return el ? el.value : ''; }

  function readInputs() {
    return {
      mode: mode,
      target: numText($('#target')),
      taxPct: numText($('#taxPct')),
      vacationDays: numText($('#vacationDays')),
      holidayDays: numText($('#holidayDays')),
      sickDays: numText($('#sickDays')),
      hoursPerDay: numText($('#hoursPerDay')),
      nonBillPct: numText($('#nonBillPct')),
      fixedMonthly: numText($('#fixedMonthly')),
      variablePct: numText($('#variablePct'))
    };
  }

  function money(n, digits) { return M.fmt(n, currency.value, typeof digits === 'number' ? digits : 0); }
  function hours(n) { return M.group(Math.round(n), 0); }
  function set(el, text) { if (el) el.textContent = text; }

  function toast(msg) {
    var t = $('#toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('is-on'); }, 2200);
  }

  function render() {
    var input = readInputs();
    var r = Core.computeRate(input);
    var sym = M.SYMBOLS[currency.value] || '$';
    $$('[data-cur]').forEach(function (el) { el.textContent = sym; });

    if (!r.valid) {
      set($('[data-out="hourly"]'), sym + '—');
      set($('[data-out="daily"]'), sym + '—');
      set($('[data-out="netHour"]'), sym + '—');
      set($('[data-out="weekly"]'), '—');
      set($('[data-out="monthly"]'), '—');
      set($('#summaryNote'), r.reason || 'Check the inputs.');
      set($('#liveResult'), r.reason || 'Check the inputs.');
      return;
    }

    set($('[data-out="hourly"]'), money(r.hourly));
    set($('[data-out="daily"]'), money(r.daily));
    set($('[data-out="netHour"]'), money(r.netPerHour));
    set($('[data-out="weekly"]'), money(r.weekly));
    set($('[data-out="monthly"]'), money(r.monthly));
    set($('[data-out="billableHours"]'), hours(r.billableHours));

    /* split bar */
    var total = r.revenue || 1;
    var costsShare = (r.expenses / total) * 100;
    var taxShare = (r.tax / total) * 100;
    var takeShare = (r.takeHome / total) * 100;
    $('#barCosts').style.width = costsShare.toFixed(1) + '%';
    $('#barTax').style.width = taxShare.toFixed(1) + '%';
    $('#barTake').style.width = takeShare.toFixed(1) + '%';
    set($('#footCosts'), Math.round(costsShare) + '% costs');
    set($('#footTax'), Math.round(taxShare) + '% tax');
    set($('#footTake'), Math.round(takeShare) + '% you keep');

    set($('#summaryNote'), 'To keep ' + money(r.target) + ' at ' + M.pct(r.taxPct, 0) + ' tax and ' +
      money(r.fixedMonthly) + ' a month in costs, you have to invoice about ' + money(r.revenue) + '.');

    /* money breakdown */
    set($('[data-out="revenue"]'), money(r.revenue));
    set($('[data-out="expenses"]'), money(r.expenses));
    set($('[data-out="tax"]'), money(r.tax));
    set($('[data-out="takeHome"]'), money(r.takeHome));
    set($('[data-out="takeHomeMonthly"]'), money(r.takeHomeMonthly));
    set($('#breakdownNote'), 'Costs include ' + money(r.fixedAnnual) + ' of fixed costs a year' +
      (r.variablePct > 0 ? ' and ' + M.pct(r.variablePct, 0) + ' of revenue in fees.' : '.'));

    /* working year */
    set($('[data-out="daysOff"]'), hours(r.daysOff));
    set($('[data-out="billableDays"]'), hours(r.billableDays));
    set($('[data-out="deskHours"]'), hours(r.deskHours));
    set($('[data-out="nonBillHours"]'), hours(r.deskHours - r.billableHours));
    set($('[data-out="billableHours2"]'), hours(r.billableHours));
    set($('[data-out="billableWeek"]'), M.group(r.billableHoursPerWeek, 1) + ' h');

    /* quote */
    var qh = Number(String($('#quoteHours').value).replace(/[^0-9.]/g, '')) || 0;
    var qb = Number(String($('#quoteBuffer').value).replace(/[^0-9.]/g, '')) || 0;
    var q = Core.quote(r.hourly, qh, qb);
    set($('[data-out="quote"]'), money(q.rounded));
    set($('[data-out="quoteBasis"]'), hours(qh) + ' hours at ' + money(r.hourly) + ' plus ' + M.pct(qb, 0));

    /* scenarios */
    var rows = Core.scenarios(input, 10);
    var body = $('#scenarioBody');
    body.textContent = '';
    rows.forEach(function (s) {
      var tr = document.createElement('tr');
      if (s.key === 'base') tr.className = 'is-now';
      tr.setAttribute('data-key', s.key);
      tr.innerHTML = '<td class="name">' + s.label + '<small>' + s.note + '</small></td>' +
        '<td class="num" data-label="Billable hours a year">' + hours(s.billableHours) + '</td>' +
        '<td class="num" data-label="Billable hours a week">' + M.group(s.billableHoursPerWeek, 1) + '</td>' +
        '<td class="num" data-label="Hourly">' + money(s.hourly) + '</td>' +
        '<td class="num" data-label="Day">' + money(s.daily) + '</td>';
      body.appendChild(tr);
    });

    /* rate sensitivity */
    var rbody = $('#rateBody');
    rbody.textContent = '';
    [0.85, 0.925, 1, 1.075, 1.15].forEach(function (mult) {
      var at = Core.atRate(input, r.hourly * mult);
      var tr = document.createElement('tr');
      if (mult === 1) tr.className = 'is-now';
      var delta = at.delta;
      var sign = delta > 0 ? '+' : delta < 0 ? '−' : '';
      tr.innerHTML = '<td class="name num" style="text-align:left">' + money(at.hourly) + '</td>' +
        '<td class="num" data-label="Revenue">' + money(at.revenue) + '</td>' +
        '<td class="num" data-label="You keep">' + money(at.takeHome) + '</td>' +
        '<td class="num" data-label="A month">' + money(at.takeHomeMonthly) + '</td>' +
        '<td class="num" data-label="Vs target">' + sign + money(Math.abs(delta)) + ' <small>' + M.pct(Math.abs(at.deltaPct), 0) + '</small></td>';
      rbody.appendChild(tr);
    });
    set($('[data-out="billableHours3"]'), hours(r.billableHours));

    /* reality check */
    /* A salaried job that pays the same amount costs an employer about a third
       more once payroll tax, insurance and pension are added. Spread over the
       billable hours you have, that is the rate at which you would only break
       even; everything above it is the margin self-employment has to carry. */
    var employerCost = r.takeHome * 1.3;
    var breakEven = employerCost / r.billableHours;
    var above = (r.hourly / breakEven - 1) * 100;
    set($('[data-out="employerCost"]'), money(employerCost));
    set($('[data-out="breakEven"]'), money(breakEven) + ' (' + (above >= 0 ? '+' : '') + Math.round(above) + '%)');
    set($('[data-out="daysMonth"]'), M.group(r.billableDays / 12, 1) + ' days');
    set($('#checkNote'), 'An employer hiring for ' + money(r.takeHome) + ' would spend about ' + money(employerCost) +
      ' a year on the role. Spread over your ' + hours(r.billableHours) + ' billable hours, that is ' + money(breakEven) +
      ' an hour, so ' + money(r.hourly) + ' leaves ' + Math.round(above) + '% for the tools, gaps between clients and risk you now carry alone.');

    set($('#liveResult'), 'Your rate: ' + money(r.hourly) + ' an hour, ' + money(r.daily) +
      ' a day, ' + money(r.monthly) + ' a month. You keep ' + money(r.takeHome) + ' a year.');
  }

  /* ---------------- wiring ---------------- */

  $$('[data-mode]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      mode = btn.getAttribute('data-mode');
      $$('[data-mode]').forEach(function (b) {
        var on = b === btn;
        b.classList.toggle('is-on', on);
        b.setAttribute('aria-pressed', String(on));
      });
      $('#targetHint').textContent = mode === 'net'
        ? 'What you want to keep in a year, after tax.'
        : 'What you want to earn before tax is taken off.';
      render();
    });
  });

  form.addEventListener('input', render);
  form.addEventListener('change', render);
  currency.addEventListener('change', render);

  function link(el, other) {
    el.addEventListener('input', function () { other.value = el.value; render(); });
    other.addEventListener('input', function () { el.value = other.value; render(); });
  }
  link($('#hoursRange'), $('#hoursPerDay'));
  link($('#nonBillRange'), $('#nonBillPct'));

  $('#resetBtn').addEventListener('click', function () {
    Object.keys(DEFAULTS).forEach(function (key) {
      var el = document.getElementById(key);
      if (el) el.value = DEFAULTS[key];
    });
    mode = DEFAULTS.mode;
    $$('[data-mode]').forEach(function (b) {
      var on = b.getAttribute('data-mode') === 'net';
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', String(on));
    });
    $('#hoursRange').value = DEFAULTS.hoursPerDay;
    $('#nonBillRange').value = DEFAULTS.nonBillPct;
    if (history.replaceState) history.replaceState(null, '', location.pathname);
    render();
    toast('Back to the default figures.');
  });

  $('#shareBtn').addEventListener('click', function () {
    var q = new URLSearchParams();
    var map = {
      mode: mode, target: $('#target').value, taxPct: $('#taxPct').value,
      vacationDays: $('#vacationDays').value, holidayDays: $('#holidayDays').value, sickDays: $('#sickDays').value,
      hoursPerDay: $('#hoursPerDay').value, nonBillPct: $('#nonBillPct').value,
      fixedMonthly: $('#fixedMonthly').value, variablePct: $('#variablePct').value,
      currency: currency.value, quoteHours: $('#quoteHours').value, quoteBuffer: $('#quoteBuffer').value
    };
    Object.keys(map).forEach(function (k) { q.set(k, String(map[k]).replace(/,/g, '')); });
    var url = location.origin + location.pathname + '?' + q.toString();
    var done = function () { toast('Link copied. The numbers are in it.'); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(done, function () { window.prompt('Copy this link', url); });
    } else {
      window.prompt('Copy this link', url);
    }
  });

  /* a shared link carries the numbers back in */
  (function restore() {
    if (!location.search) return;
    var q = new URLSearchParams(location.search);
    var fields = ['target', 'taxPct', 'vacationDays', 'holidayDays', 'sickDays', 'hoursPerDay', 'nonBillPct', 'fixedMonthly', 'variablePct', 'quoteHours', 'quoteBuffer'];
    fields.forEach(function (key) {
      var v = q.get(key);
      var el = document.getElementById(key);
      if (v !== null && el) el.value = v;
    });
    var m = q.get('mode');
    if (m === 'gross' || m === 'net') {
      mode = m;
      $$('[data-mode]').forEach(function (b) {
        var on = b.getAttribute('data-mode') === m;
        b.classList.toggle('is-on', on);
        b.setAttribute('aria-pressed', String(on));
      });
    }
    var c = q.get('currency');
    if (c && M.SYMBOLS[c]) currency.value = c;
    $('#hoursRange').value = $('#hoursPerDay').value;
    $('#nonBillRange').value = $('#nonBillPct').value;
  })();

  $$('[data-year]').forEach(function (el) { el.textContent = new Date().getFullYear(); });
  render();
})();
