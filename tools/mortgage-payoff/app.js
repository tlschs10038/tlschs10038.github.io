/* Mortgage payoff — page behaviour. */
(function () {
  'use strict';

  var Core = window.MortgageCore;
  var Chart = window.MortgageChart;
  var M = window.Money;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var DEFAULTS = {
    principal: '320,000', ratePct: '6.5', years: '30', extraMonthly: '200', annualLump: '0', currency: 'USD'
  };

  var form = $('#mortForm');
  var currency = $('#currency');
  var chartUnit = 'amount';
  var lastYears = [];
  var toastTimer = null;

  function money(n, digits) { return M.fmt(n, currency.value, typeof digits === 'number' ? digits : 0); }
  function set(el, text) { if (el) el.textContent = text; }

  function span(months) {
    if (months <= 0) return '0 months';
    var y = Math.floor(months / 12);
    var m = months % 12;
    var parts = [];
    if (y) parts.push(y + (y === 1 ? ' year' : ' years'));
    if (m) parts.push(m + (m === 1 ? ' month' : ' months'));
    return parts.join(' ');
  }

  function monthYear(date) {
    try {
      return new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(date);
    } catch (e) {
      return String(date.getFullYear());
    }
  }

  function toast(msg) {
    var t = $('#toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('is-on'); }, 2200);
  }

  function readInputs() {
    return {
      principal: $('#principal').value,
      ratePct: $('#ratePct').value,
      years: $('#years').value,
      extraMonthly: $('#extraMonthly').value,
      annualLump: $('#annualLump').value
    };
  }

  function render() {
    var input = readInputs();
    var p = Core.payoff(input);
    var sym = M.SYMBOLS[currency.value] || '$';
    $$('[data-cur]').forEach(function (el) { el.textContent = sym; });

    set($('#paymentHint'), p.valid
      ? 'Your lender\'s payment works out to ' + money(p.basePayment, 2) + ' a month.'
      : 'Enter a balance and a term to see the payment.');

    if (!p.valid) {
      set($('[data-out="payoffTime"]'), '—');
      set($('[data-out="payoffLine"]'), p.reason || 'Check the inputs.');
      set($('#liveResult'), p.reason || 'Check the inputs.');
      return;
    }

    var start = new Date();
    start.setDate(1);
    var payoffDate = Core.addMonths(start, p.monthsPlan);
    var baseDate = Core.addMonths(start, p.monthsBase);

    set($('[data-out="payoffTime"]'), span(p.monthsPlan) === '0 months' ? 'This month' : span(p.monthsPlan));
    set($('[data-out="payoffLine"]'), p.paysOffEarly
      ? 'Around ' + monthYear(payoffDate) + ', instead of ' + monthYear(baseDate) + ' on the original schedule.'
      : 'Around ' + monthYear(payoffDate) + ', which is the schedule your lender set.');

    set($('[data-out="interestSaved"]'), p.interestSaved > 0.5 ? money(p.interestSaved) : 'None');
    set($('[data-out="timeSaved"]'), p.monthsSaved > 0 ? span(p.monthsSaved) : 'Under a month');
    set($('[data-out="interestPlan"]'), money(p.interestPlan));

    var paidTotal = p.interestPlan + p.principal;
    var intShare = paidTotal > 0 ? (p.interestPlan / paidTotal) * 100 : 0;
    $('#barInterest').style.width = intShare.toFixed(1) + '%';
    $('#barPrincipal').style.width = (100 - intShare).toFixed(1) + '%';
    set($('#footInterest'), Math.round(intShare) + '% interest');
    set($('#footPrincipal'), Math.round(100 - intShare) + '% principal');

    set($('#summaryNote'), p.interestSaved > 0.5
      ? 'Extra payments of ' + money(p.extraPaid) + ' over the life of the loan remove ' + money(p.interestSaved) +
        ' of interest. Total paid, principal included: ' + money(paidTotal) + '.'
      : 'Without extra payments you pay ' + money(p.interestPlan) + ' of interest on this loan. Total paid, principal included: ' + money(paidTotal) + '.');

    set($('[data-out="basePayment"]'), money(p.basePayment, 2));
    set($('[data-out="firstInterest"]'), money(p.firstMonthInterest, 2) + ' (' + Math.round(p.firstInterestSharePct) + '%)');
    set($('[data-out="firstPrincipal"]'), money(p.firstMonthPrincipal, 2));
    set($('[data-out="extraPaid"]'), money(p.extraPaid));
    set($('[data-out="interestBase"]'), money(p.interestBase));
    set($('[data-out="totalCost"]'), money(paidTotal));

    /* chart */
    lastYears = p.yearsTable.map(function (y) {
      return { year: y.year, payments: y.payments, interest: y.interest, principal: y.principal, balance: y.balance };
    });
    Chart.draw($('#chart'), lastYears, { unit: chartUnit, symbol: sym, money: function (n) { return money(n); } });
    Chart.attach($('#chart'), $('#tooltip'));
    set($('#legendNote'), 'Year 1 to ' + lastYears.length);
    set($('#chartSub'), chartUnit === 'share'
      ? 'Each bar is that year\'s payment split between interest and principal.'
      : 'Interest falls and principal rises as the balance drops.');

    /* yearly table */
    var body = $('#yearBody');
    body.textContent = '';
    p.yearsTable.forEach(function (y) {
      var tr = document.createElement('tr');
      tr.innerHTML = '<td>Year ' + y.year + '</td>' +
        '<td data-label="Paid">' + money(y.payments) + '</td>' +
        '<td data-label="Interest">' + money(y.interest) + '</td>' +
        '<td data-label="Principal">' + money(y.principal) + '</td>' +
        '<td data-label="Balance">' + money(y.balance) + '</td>';
      body.appendChild(tr);
    });
    set($('#rowCount'), String(p.yearsTable.length));

    /* comparison */
    var cmp = Core.compareExtra(input);
    var cbody = $('#cmpBody');
    cbody.textContent = '';
    cmp.forEach(function (row) {
      var tr = document.createElement('tr');
      if (row.current) tr.className = 'is-now';
      tr.innerHTML = '<td class="name num" style="text-align:left">' + (row.extra === 0 ? 'No extra' : money(row.extra)) +
        (row.current ? ' <small>your plan</small>' : '') + '</td>' +
        '<td class="num" data-label="Paid off in">' + span(row.monthsPlan) + '</td>' +
        '<td class="num" data-label="Time saved">' + (row.monthsSaved > 0 ? span(row.monthsSaved) : '—') + '</td>' +
        '<td class="num" data-label="Interest saved">' + (row.interestSaved > 0 ? money(row.interestSaved) : '—') + '</td>';
      cbody.appendChild(tr);
    });

    set($('#liveResult'), 'Paid off in ' + span(p.monthsPlan) + '. Interest ' + money(p.interestPlan) +
      ', saving ' + money(p.interestSaved) + ' and ' + span(p.monthsSaved) + ' of payments.');
  }

  form.addEventListener('input', render);
  form.addEventListener('change', render);
  currency.addEventListener('change', function () { render(); });

  $('#yearsRange').addEventListener('input', function () {
    $('#years').value = $('#yearsRange').value;
    render();
  });
  $('#years').addEventListener('input', function () {
    $('#yearsRange').value = $('#years').value;
  });

  $$('[data-unit]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      chartUnit = btn.getAttribute('data-unit');
      $$('[data-unit]').forEach(function (b) {
        var on = b === btn;
        b.classList.toggle('is-on', on);
        b.setAttribute('aria-pressed', String(on));
      });
      render();
    });
  });

  $('#copyCsv').addEventListener('click', function () {
    var lines = ['year,paid,interest,principal,balance'];
    lastYears.forEach(function (y) {
      lines.push([y.year, Math.round(y.payments || 0), Math.round(y.interest), Math.round(y.principal), Math.round(y.balance)].join(','));
    });
    var text = lines.join('\n');
    var done = function () { toast('Table copied as CSV.'); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { window.prompt('Copy this CSV', text); });
    } else {
      window.prompt('Copy this CSV', text);
    }
  });

  $('#resetBtn').addEventListener('click', function () {
    Object.keys(DEFAULTS).forEach(function (key) {
      var el = document.getElementById(key);
      if (el) el.value = DEFAULTS[key];
    });
    $('#yearsRange').value = DEFAULTS.years;
    if (history.replaceState) history.replaceState(null, '', location.pathname);
    render();
    toast('Back to the default loan.');
  });

  $('#shareBtn').addEventListener('click', function () {
    var q = new URLSearchParams();
    var map = {
      principal: $('#principal').value, ratePct: $('#ratePct').value, years: $('#years').value,
      extraMonthly: $('#extraMonthly').value, annualLump: $('#annualLump').value, currency: currency.value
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

  (function restore() {
    if (!location.search) return;
    var q = new URLSearchParams(location.search);
    ['principal', 'ratePct', 'years', 'extraMonthly', 'annualLump'].forEach(function (key) {
      var v = q.get(key);
      var el = document.getElementById(key);
      if (v !== null && el) el.value = v;
    });
    var c = q.get('currency');
    if (c && M.SYMBOLS[c]) currency.value = c;
    $('#yearsRange').value = $('#years').value;
  })();

  $$('[data-year]').forEach(function (el) { el.textContent = new Date().getFullYear(); });
  render();

  var resizeTimer = null;
  window.addEventListener('resize', function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      Chart.draw($('#chart'), lastYears, { unit: chartUnit, symbol: M.SYMBOLS[currency.value] || '$', money: function (n) { return money(n); } });
    }, 140);
  });
})();
