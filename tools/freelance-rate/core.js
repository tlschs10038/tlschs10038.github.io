/* ==========================================================================
   Freelance hourly rate — calculation core
   No dependencies. Browser: window.FreelanceCore. Node: require().
   ========================================================================== */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.FreelanceCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var WORKDAYS_A_YEAR = 260; // 52 weeks x 5 days; public holidays are subtracted separately

  function clamp(n, lo, hi) { return n < lo ? lo : n > hi ? hi : n; }

  function num(v, fallback) {
    if (v === '' || v === null || v === undefined) return fallback || 0;
    var n = Number(String(v).replace(/[^0-9.\-]/g, ''));
    return isFinite(n) ? n : (fallback || 0);
  }

  /* ------------------------------------------------------------------------ */
  /* One rate model. Given a money target and the time you actually have,      */
  /* work backwards to what an hour has to earn.                              */
  /*                                                                          */
  /*   revenue R must cover:                                                   */
  /*     fixed costs F  +  variable costs vR  +  the profit you keep          */
  /*   and profit before tax P must leave the target after tax t:              */
  /*     P = R(1 - v) - F          net = P(1 - t)  (or gross = P when gross)   */
  /*   so for a take-home target N:                                           */
  /*     R = (N / (1 - t) + F) / (1 - v)                                      */
  /*   for a pre-tax target G:                                                */
  /*     R = (G + F) / (1 - v)                                                */
  /* ------------------------------------------------------------------------ */
  function computeRate(input) {
    var o = input || {};
    var mode = o.mode === 'gross' ? 'gross' : 'net';

    var target = Math.max(0, num(o.target, 80000));
    var taxPct = clamp(num(o.taxPct, 30), 0, 90);
    var vacation = Math.max(0, num(o.vacationDays, 15));
    var holidays = Math.max(0, num(o.holidayDays, 10));
    var sick = Math.max(0, num(o.sickDays, 5));
    var hoursPerDay = clamp(num(o.hoursPerDay, 8), 1, 16);
    var nonBillPct = clamp(num(o.nonBillPct, 30), 0, 95);
    var fixedMonthly = Math.max(0, num(o.fixedMonthly, 500));
    var variablePct = clamp(num(o.variablePct, 3), 0, 40);

    var t = taxPct / 100;
    var v = variablePct / 100;
    var nb = nonBillPct / 100;
    var fixedAnnual = fixedMonthly * 12;

    var billableDays = WORKDAYS_A_YEAR - vacation - holidays - sick;
    var deskHours = billableDays * hoursPerDay;
    var billableHours = deskHours * (1 - nb);

    var base = {
      mode: mode,
      target: target,
      taxPct: taxPct,
      vacationDays: vacation,
      holidayDays: holidays,
      sickDays: sick,
      daysOff: vacation + holidays + sick,
      hoursPerDay: hoursPerDay,
      nonBillPct: nonBillPct,
      fixedMonthly: fixedMonthly,
      fixedAnnual: fixedAnnual,
      variablePct: variablePct,
      workdays: WORKDAYS_A_YEAR,
      billableDays: billableDays,
      deskHours: deskHours,
      billableHours: billableHours,
      valid: billableDays > 0 && billableHours > 1
    };

    if (!base.valid) {
      base.reason = billableDays <= 0
        ? 'You have booked more days off than a year holds: 260 weekdays minus those days is not a working year.'
        : 'Those settings leave no billable hours. Lower the non-billable share or add working hours.';
      base.hourly = 0; base.daily = 0; base.weekly = 0; base.monthly = 0;
      base.revenue = 0; base.expenses = 0; base.profit = 0; base.tax = 0; base.takeHome = 0;
      base.netPerHour = 0;
      return base;
    }

    var revenue = mode === 'net'
      ? (target / (1 - t) + fixedAnnual) / (1 - v)
      : (target + fixedAnnual) / (1 - v);

    var expenses = fixedAnnual + revenue * v;
    var profit = revenue - expenses;
    var tax = profit * t;
    var takeHome = profit - tax;

    var weeksWorked = billableDays / 5;
    var billableHoursPerWeek = weeksWorked > 0 ? billableHours / weeksWorked : 0;

    base.revenue = revenue;
    base.expenses = expenses;
    base.profit = profit;
    base.tax = tax;
    base.takeHome = takeHome;                    // what reaches your account
    base.hourly = revenue / billableHours;
    base.daily = base.hourly * hoursPerDay;      // a full working day, non-billable time included
    base.weekly = base.hourly * billableHoursPerWeek;
    base.monthly = revenue / 12;
    base.billableHoursPerWeek = billableHoursPerWeek;
    base.billableHoursPerMonth = billableHours / 12;
    base.netPerHour = takeHome / billableHours;
    base.takeHomeMonthly = takeHome / 12;
    base.takeHomePerHour = takeHome / billableHours;
    base.effectiveTaxOnRevenue = revenue > 0 ? (tax / revenue) * 100 : 0;
    base.marginPct = revenue > 0 ? (takeHome / revenue) * 100 : 0;
    return base;
  }

  /* A fixed-price quote: hours x rate, plus a risk buffer, rounded up to 5. */
  function quote(rate, hours, bufferPct) {
    var raw = Math.max(0, num(hours, 0)) * Math.max(0, num(rate, 0)) * (1 + Math.max(0, num(bufferPct, 0)) / 100);
    return { raw: raw, rounded: Math.ceil(raw / 5) * 5 };
  }

  /* Same target, different amounts of billable time. The revenue you need does
     not change; the hours you can bill it over does, so the rate moves. */
  function scenarios(input, spread) {
    var s = typeof spread === 'number' ? spread : 10;
    var base = computeRate(input);
    var nb = base.nonBillPct;
    var rows = [
      { key: 'lean', label: 'Lean admin', note: 'Sales, admin and email take ' + s + ' points less of the day', nonBillPct: clamp(nb - s, 0, 95) },
      { key: 'base', label: 'As entered', note: 'Your figures', nonBillPct: nb },
      { key: 'heavy', label: 'Heavy admin', note: 'Sales, admin and email take ' + s + ' points more of the day', nonBillPct: clamp(nb + s, 0, 95) }
    ];
    return rows.map(function (r) {
      var copy = {};
      for (var k in input) if (Object.prototype.hasOwnProperty.call(input, k)) copy[k] = input[k];
      copy.nonBillPct = r.nonBillPct;
      var c = computeRate(copy);
      return {
        key: r.key, label: r.label, note: r.note,
        nonBillPct: r.nonBillPct,
        billableHours: c.billableHours,
        billableHoursPerWeek: c.billableHoursPerWeek,
        hourly: c.hourly, daily: c.daily, monthly: c.monthly, revenue: c.revenue
      };
    });
  }

  /* What if you charge something else? Revenue follows the rate, so the
     take-home moves with it. Used for the rate sensitivity table. */
  function atRate(input, hourly) {
    var b = computeRate(input);
    var rate = Math.max(0, num(hourly, 0));
    var revenue = rate * b.billableHours;
    var expenses = b.fixedAnnual + revenue * (b.variablePct / 100);
    var profit = revenue - expenses;
    var tax = profit > 0 ? profit * (b.taxPct / 100) : 0; // no tax bill on a loss
    var takeHome = profit - tax;
    return {
      hourly: rate,
      revenue: revenue,
      expenses: expenses,
      profit: profit,
      tax: tax,
      takeHome: takeHome,
      takeHomeMonthly: takeHome / 12,
      delta: takeHome - b.target,
      deltaPct: b.target > 0 ? (takeHome - b.target) / b.target * 100 : 0
    };
  }

  return {
    WORKDAYS_A_YEAR: WORKDAYS_A_YEAR,
    computeRate: computeRate,
    quote: quote,
    scenarios: scenarios,
    atRate: atRate,
    num: num
  };
});
