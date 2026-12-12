/* ==========================================================================
   Mortgage payoff — calculation core
   No dependencies. Browser: window.MortgageCore. Node: require().
   ========================================================================== */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MortgageCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var MAX_MONTHS = 1200;

  function num(v, fallback) {
    if (v === '' || v === null || v === undefined) return fallback || 0;
    var n = Number(String(v).replace(/[^0-9.\-]/g, ''));
    return isFinite(n) ? n : (fallback || 0);
  }

  /* The payment a lender sets for a fixed-rate loan. */
  function monthlyPayment(principal, annualRatePct, years) {
    var r = annualRatePct / 100 / 12;
    var n = Math.round(years * 12);
    if (principal <= 0 || n <= 0) return 0;
    if (r === 0) return principal / n;
    var f = Math.pow(1 + r, -n);
    return (principal * r) / (1 - f);
  }

  /* Run the loan month by month, with an optional extra on every payment and
     an optional lump sum once a year (applied at the end of month 12, 24, ...).
     Returns the schedule, the year-by-year totals and the headline numbers. */
  function payoff(input) {
    var o = input || {};
    var principal = Math.max(0, num(o.principal, 320000));
    var ratePct = Math.max(0, num(o.ratePct, 6.5));
    var years = Math.max(0, num(o.years, 30));
    var extraMonthly = Math.max(0, num(o.extraMonthly, 200));
    var annualLump = Math.max(0, num(o.annualLump, 0));
    var basePayment = monthlyPayment(principal, ratePct, years);
    var n = Math.round(years * 12);
    var r = ratePct / 100 / 12;

    var out = {
      principal: principal,
      ratePct: ratePct,
      years: years,
      monthsContracted: n,
      basePayment: basePayment,
      extraMonthly: extraMonthly,
      annualLump: annualLump,
      valid: principal > 0 && n > 0 && basePayment > 0,
      reason: ''
    };

    if (!out.valid) {
      out.reason = principal <= 0 ? 'Enter the amount still owed.' : 'Enter a term of at least one month.';
      out.monthsPlan = 0; out.monthsSaved = 0; out.interestBase = 0; out.interestPlan = 0;
      out.interestSaved = 0; out.schedule = []; out.yearsTable = []; out.extraPaid = 0;
      return out;
    }

    /* Baseline: the loan untouched, for comparison. */
    var bal = principal, m = 0, interestBase = 0, firstInterest = principal * r;
    while (bal > 0.005 && m < MAX_MONTHS) {
      var i = bal * r;
      var p = basePayment - i;
      if (p <= 0 && r > 0) { break; }          // a payment that never touches principal
      if (p > bal) p = bal;
      bal -= p;
      interestBase += i;
      m++;
    }
    var monthsBase = m;
    out.interestBase = interestBase;
    out.monthsBase = monthsBase;

    /* The plan: same payment, plus the extra, plus the annual lump sum. */
    bal = principal;
    var month = 0, interestPlan = 0, principalPlan = 0, extraPaid = 0;
    var schedule = [], yearRows = [], currentYear = { year: 1, interest: 0, principal: 0, balance: principal, payments: 0 };
    var firstMonthInterest = 0, firstMonthPrincipal = 0;

    while (bal > 0.005 && month < MAX_MONTHS) {
      month++;
      var interest = bal * r;
      var pay = basePayment + extraMonthly;
      var paid = Math.min(bal + interest, pay);
      var principalPart = paid - interest;
      if (principalPart < 0) principalPart = 0;
      bal = Math.max(0, bal - principalPart);
      interestPlan += interest;
      principalPlan += principalPart;
      extraPaid += Math.max(0, paid - basePayment);
      if (month === 1) { firstMonthInterest = interest; firstMonthPrincipal = principalPart; }

      if (month % 12 === 0 && bal > 0.005 && annualLump > 0) {
        var lump = Math.min(bal, annualLump);
        bal -= lump;
        principalPlan += lump;
        extraPaid += lump;
        currentYear.principal += lump;
        currentYear.payments += lump;
      }

      currentYear.interest += interest;
      currentYear.principal += principalPart;
      currentYear.payments += paid;
      currentYear.balance = bal;
      schedule.push({ month: month, interest: interest, principal: principalPart, balance: bal });

      if (month % 12 === 0 || bal <= 0.005) {
        yearRows.push(currentYear);
        currentYear = { year: currentYear.year + 1, interest: 0, principal: 0, balance: bal, payments: 0 };
      }
    }

    out.monthsPlan = month;
    out.interestPlan = interestPlan;
    out.interestSaved = interestBase - interestPlan;
    out.monthsSaved = monthsBase - month;
    out.extraPaid = extraPaid;
    out.firstMonthInterest = firstMonthInterest;
    out.firstMonthPrincipal = firstMonthPrincipal;
    out.firstInterestSharePct = basePayment > 0 ? (firstMonthInterest / basePayment) * 100 : 0;
    out.interestSharePct = (interestPlan + principalPlan) > 0 ? (interestPlan / (interestPlan + principalPlan)) * 100 : 0;
    out.schedule = schedule;
    out.yearsTable = yearRows;
    out.paysOffEarly = out.monthsSaved > 0;

    /* Year rows: keep the calendar year number relative to the loan, up to 40. */
    return out;
  }

  /* Same loan, different extra monthly amounts. The annual lump sum is held at
     the value entered, so each row isolates the monthly decision. */
  function compareExtra(input, amounts) {
    var list = amounts || [0, 50, 100, 250, 500];
    var seen = {};
    var rows = [];
    list.concat([num(input && input.extraMonthly, 0)])
      .map(function (x) { return Math.round(x); })
      .filter(function (x) { return x >= 0; })
      .sort(function (a, b) { return a - b; })
      .forEach(function (x) {
        if (seen[x]) return;
        seen[x] = 1;
        var copy = {};
        for (var k in input) if (Object.prototype.hasOwnProperty.call(input, k)) copy[k] = input[k];
        copy.extraMonthly = x;
        var p = payoff(copy);
        rows.push({
          extra: x,
          current: x === Math.round(num(input && input.extraMonthly, 0)),
          monthsPlan: p.monthsPlan,
          monthsSaved: p.monthsSaved,
          interestPlan: p.interestPlan,
          interestSaved: p.interestSaved
        });
      });
    return rows;
  }

  function addMonths(date, months) {
    var d = new Date(date.getTime());
    var day = d.getDate();
    d.setDate(1);
    d.setMonth(d.getMonth() + months);
    var last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    d.setDate(Math.min(day, last));
    return d;
  }

  return {
    monthlyPayment: monthlyPayment,
    payoff: payoff,
    compareExtra: compareExtra,
    addMonths: addMonths
  };
});
