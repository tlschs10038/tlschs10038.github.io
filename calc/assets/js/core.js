/* ==========================================================================
   생활 계산기 — 계산 로직
   2026년 기준 요율. 외부 라이브러리 없음.
   브라우저에서는 window.CalcCore, Node 에서는 require() 로 쓴다.
   ========================================================================== */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CalcCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var RATES = {
    year: 2026,
    /* 근로자 부담률 (2026년) */
    pension: 0.0475,            /* 국민연금 총 9.5% 의 절반 */
    pensionMinBase: 410000,     /* 기준소득월액 하한 (2026.7~2027.6) */
    pensionMaxBase: 6590000,    /* 기준소득월액 상한 (2026.7~2027.6) */
    health: 0.03595,            /* 건강보험 총 7.19% 의 절반 */
    ltcOfHealth: 0.1314,        /* 장기요양 = 건강보험료의 13.14% */
    employment: 0.009,          /* 고용보험 실업급여분 총 1.8% 의 절반 */
    localTax: 0.1,              /* 지방소득세 = 소득세의 10% */
    taxFreeMealMax: 200000,     /* 식대 비과세 한도 (월) */
    personalDeduction: 1500000, /* 인적공제 1인당 (연) */
    standardCredit: 130000,     /* 표준세액공제 (연) */
    minimumWage: 10320,         /* 2026년 최저임금 (시급) — 실업급여 하한액 기준 */
    minimumWage2027: 10700,     /* 2027년 최저임금 (시급, 고용노동부고시 제2026-60호, 2027.1.1 적용) */
    weeksPerMonth: 365 / 7 / 12,
    /* 2026년 구직급여(실업급여) — 2026.1.1 이후 이직자 기준 */
    jobseekerCap: 68100,        /* 2026년 이직자 1일 상한액 (기초일액 상한 113,500원의 60%) */
    jobseekerCap2027: 70568,    /* 2027년 이직자 1일 상한액 약 70,568원 — 고용보험법 시행령 제37052호(2026-12-31 공포)로 하한 연동, 최저임금 10,700×8×1,374/1,000×60% 산식 계산값(정부 발표 금액 아님) */
    jobseekerFloorRate: 0.8,    /* 하한액 = 최저임금 × 1일 소정근로시간 × 80% */
    /* 2026-11-26 기준 한국은행 기준금리 (전월세 전환 상한) */
    baseRate: 3.25,
    rentCapRate: 2               /* 주택임대차보호법 시행령: 기준금리 + 2%p, 연 10% 중 낮은 값 */
  };

  function num(v) {
    var n = typeof v === 'string' ? Number(v.replace(/[^0-9.\-]/g, '')) : Number(v);
    return isFinite(n) ? n : 0;
  }
  function floor10(v) { return Math.floor(v / 10 + 1e-9) * 10; }
  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
  function roundTo(v, unit) { return Math.round(v / unit) * unit; }

  /* ---------- 근로소득공제 (소득세법 제47조) ---------- */
  function earnedIncomeDeduction(gross) {
    var g = Math.max(0, gross), d;
    if (g <= 5000000) d = g * 0.7;
    else if (g <= 15000000) d = 3500000 + (g - 5000000) * 0.4;
    else if (g <= 45000000) d = 7500000 + (g - 15000000) * 0.15;
    else if (g <= 100000000) d = 12000000 + (g - 45000000) * 0.05;
    else d = 14750000 + (g - 100000000) * 0.02;
    return Math.min(d, 20000000);
  }

  /* ---------- 기본세율 (2026년) ---------- */
  var BRACKETS = [
    [14000000, 0.06, 0],
    [50000000, 0.15, 1260000],
    [88000000, 0.24, 5760000],
    [150000000, 0.35, 15440000],
    [300000000, 0.38, 19940000],
    [500000000, 0.40, 25940000],
    [1000000000, 0.42, 35940000],
    [Infinity, 0.45, 65940000]
  ];

  function basicTax(base) {
    var b = Math.max(0, base);
    for (var k = 0; k < BRACKETS.length; k++) {
      if (b <= BRACKETS[k][0]) return b * BRACKETS[k][1] - BRACKETS[k][2];
    }
    return 0;
  }

  /* ---------- 근로소득세액공제 ---------- */
  function wageTaxCredit(calculatedTax, grossAnnual) {
    var c = Math.max(0, calculatedTax), credit;
    if (c <= 1300000) credit = c * 0.55;
    else credit = 715000 + (c - 1300000) * 0.3;
    var cap; /* 소득세법 제59조 제2항: 구간별 점감 한도 */
    if (grossAnnual <= 33000000) cap = 740000;
    else if (grossAnnual <= 70000000) cap = Math.max(660000, 740000 - (grossAnnual - 33000000) * 0.008);
    else if (grossAnnual <= 120000000) cap = Math.max(500000, 660000 - (grossAnnual - 70000000) * 0.5);
    else cap = Math.max(200000, 500000 - (grossAnnual - 120000000) * 0.5);
    return Math.min(credit, cap);
  }

  /* ---------- 4대보험 (근로자 부담분) ---------- */
  function fourInsurance(taxableMonthly) {
    var base = Math.max(0, num(taxableMonthly));
    if (base === 0) {
      return { pension: 0, health: 0, ltc: 0, employment: 0, total: 0 };
    }
    var pensionBase = clamp(base, RATES.pensionMinBase, RATES.pensionMaxBase);
    var pension = floor10(pensionBase * RATES.pension);
    var health = floor10(base * RATES.health);
    var ltc = floor10(health * RATES.ltcOfHealth);
    var employment = floor10(base * RATES.employment);
    return {
      pension: pension,
      health: health,
      ltc: ltc,
      employment: employment,
      total: pension + health + ltc + employment
    };
  }

  /* ---------- 연봉·월급 실수령액 ---------- */
  /* opts: gross(월 세전급여, 원), dependents(본인 포함 인원), meal(월 비과세 식대) */
  function salary(opts) {
    opts = opts || {};
    var gross = Math.max(0, num(opts.gross));
    var dependents = Math.max(1, Math.round(num(opts.dependents) || 1));
    var meal = clamp(num(opts.meal), 0, RATES.taxFreeMealMax);
    var taxable = Math.max(0, gross - meal);

    var ins = fourInsurance(taxable);
    var grossAnnual = taxable * 12;
    var earnedDed = earnedIncomeDeduction(grossAnnual);
    var earnedIncome = grossAnnual - earnedDed;
    var pensionDed = ins.pension * 12; /* 연금보험료공제(제51조의3) */
    /* 건강·장기요양·고용보험료 특별소득공제(제52조)와 표준세액공제 13만원
       (제59조의4 제9항)은 택일이라 세액이 적은 쪽만 적용한다. */
    var specialDed = (ins.health + ins.ltc + ins.employment) * 12;
    var personalDed = dependents * RATES.personalDeduction;
    function branch(insuranceDed, standardCredit, mode) {
      var base = Math.max(0, earnedIncome - personalDed - insuranceDed);
      var calc = basicTax(base);
      var wageCredit = wageTaxCredit(calc, grossAnnual);
      return { base: base, calculated: calc, credit: wageCredit,
        standardCredit: standardCredit, deductionMode: mode,
        determined: Math.max(0, Math.floor(calc - wageCredit - standardCredit)) };
    }
    var special = branch(pensionDed + specialDed, 0, 'special');
    var standard = branch(pensionDed, RATES.standardCredit, 'standard');
    var chosen = special.determined <= standard.determined ? special : standard;
    var taxBase = chosen.base;
    var calculated = chosen.calculated;
    var credit = chosen.credit;
    var determined = chosen.determined;
    if (determined < 1000) determined = 0; /* 소액부징수 */

    var localAnnual = Math.floor(determined * RATES.localTax);
    var incomeMonthly = floor10(determined / 12);
    var localMonthly = floor10(localAnnual / 12);

    var totalDeduction = ins.total + incomeMonthly + localMonthly;
    var net = Math.max(0, gross - totalDeduction);

    return {
      gross: gross,
      taxable: taxable,
      mealExempt: meal,
      insurance: ins,
      tax: {
        base: taxBase,
        calculated: calculated,
        credit: credit,
        standardCredit: chosen.standardCredit,
        deductionMode: chosen.deductionMode,
        determined: determined,
        localAnnual: localAnnual,
        incomeMonthly: incomeMonthly,
        localMonthly: localMonthly,
        totalMonthly: incomeMonthly + localMonthly
      },
      totalDeduction: totalDeduction,
      net: net,
      netAnnual: net * 12,
      grossAnnual: gross * 12,
      deductibleAnnual: taxable * 12
    };
  }

  /* ---------- 대출 ---------- */
  /* opts: principal(원), annualRate(%), months(개월), type: equal | principal | bullet */
  function loan(opts) {
    opts = opts || {};
    var P = Math.max(0, num(opts.principal));
    /* 기간·금리 상한: 연도를 기간 칸에 잘못 넣는 등 과도한 입력에서 상환표 수천 행이
       만들어져 모바일이 멈추는 것을 막는다 (50년·연 100%면 실제 상품 범위를 덮는다) */
    var ratePct = clamp(num(opts.annualRate), 0, 100);
    var rate = ratePct / 100;
    var rawMonths = Math.round(num(opts.months));
    var n = clamp(rawMonths, 1, 600);
    var clamped = rawMonths > 600 || num(opts.annualRate) > 100;
    var type = opts.type || 'equal';
    var i = rate / 12;

    var balance = P;
    var totalInterest = 0;
    var paidPrincipal = 0;
    var first = 0;
    var last = 0;
    var yearly = [];
    var year = { principal: 0, interest: 0, balance: P };

    for (var m = 1; m <= n; m++) {
      var interest = balance * i;
      var principalPart = 0;
      if (type === 'equal') {
        var pay = i === 0 ? P / n : P * i / (1 - Math.pow(1 + i, -n));
        principalPart = pay - interest;
        if (m === n) principalPart = balance; /* 마지막 회차 잔액 정리 */
      } else if (type === 'principal') {
        principalPart = m === n ? balance : P / n;
      } else {
        principalPart = m === n ? balance : 0;
      }
      var payment = principalPart + interest;
      if (m === 1) first = payment;
      if (m === n) last = payment;

      balance -= principalPart;
      paidPrincipal += principalPart;
      totalInterest += interest;

      year.principal += principalPart;
      year.interest += interest;
      year.balance = Math.max(0, balance);

      if (m % 12 === 0 || m === n) {
        yearly.push({
          year: Math.ceil(m / 12),
          principal: year.principal,
          interest: year.interest,
          balance: Math.max(0, balance)
        });
        year = { principal: 0, interest: 0, balance: balance };
      }
    }

    return {
      type: type,
      principal: P,
      months: n,
      annualRate: rate * 100,
      monthlyFirst: first,
      monthlyLast: last,
      monthlyAverage: (paidPrincipal + totalInterest) / n,
      totalInterest: totalInterest,
      totalPayment: paidPrincipal + totalInterest,
      clamped: clamped,
      schedule: yearly
    };
  }

  /* ---------- 날짜 유틸 (UTC 기준, 시간대 영향 없음) ---------- */
  function parseDay(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '').trim());
    if (!m) return null;
    var y = Number(m[1]), mo = Number(m[2]) - 1, d = Number(m[3]);
    var t = Date.UTC(y, mo, d);
    var chk = new Date(t);
    if (chk.getUTCFullYear() !== y || chk.getUTCMonth() !== mo || chk.getUTCDate() !== d) return null;
    return t;
  }
  function subMonthsUTC(t, months) {
    var d = new Date(t);
    var y = d.getUTCFullYear();
    var m = d.getUTCMonth() - months;
    var day = d.getUTCDate();
    var target = new Date(Date.UTC(y, m, 1));
    var lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
    target.setUTCDate(Math.min(day, lastDay));
    return target.getTime();
  }
  var DAY = 86400000;

  /* ---------- 퇴직금 ---------- */
  /* opts: start, end ('YYYY-MM-DD'), monthlySalary(원), annualBonus(원) */
  function severance(opts) {
    opts = opts || {};
    var start = parseDay(opts.start);
    var end = parseDay(opts.end);
    var monthly = Math.max(0, num(opts.monthlySalary));
    var bonus = Math.max(0, num(opts.annualBonus));

    if (start === null || end === null || end < start) {
      return { valid: false, reason: 'date', pay: 0, tax: 0, localTax: 0, net: 0 };
    }

    var days = Math.round((end - start) / DAY) + 1;
    var years = days / 365;

    /* 퇴직일 직전 3개월의 달력 일수 */
    var from3m = subMonthsUTC(end, 3);
    var periodDays = Math.max(1, Math.round((end - from3m) / DAY));
    var totalWage3m = monthly * 3 + bonus * (3 / 12);

    var avgDaily = totalWage3m / periodDays;
    var ordinaryMonthly = monthly;
    var ordinaryDaily = ordinaryMonthly / 209 * 8; /* 주 40시간 기준 통상임금 일액 */
    var appliedDaily = Math.max(avgDaily, ordinaryDaily);

    var eligible = days >= 365;
    var pay = eligible ? appliedDaily * 30 * (days / 365) : 0;

    var result = {
      valid: true,
      days: days,
      years: years,
      periodDays: periodDays,
      totalWage3m: totalWage3m,
      avgDaily: avgDaily,
      ordinaryDaily: ordinaryDaily,
      appliedDaily: appliedDaily,
      appliedIsOrdinary: ordinaryDaily > avgDaily,
      eligible: eligible,
      pay: pay,
      taxDetail: null,
      tax: 0,
      localTax: 0,
      net: pay
    };

    /* 퇴직소득세 근속연수: 만 연수 + 잔여기간 있으면 +1 (소득세법 제48조, 1년 미만 기간은 1년) */
    var taxYears = (function () {
      var s = new Date(start), e = new Date(end);
      var y = e.getUTCFullYear() - s.getUTCFullYear();
      var anniv = Date.UTC(e.getUTCFullYear(), s.getUTCMonth(), s.getUTCDate());
      if (end < anniv) y -= 1;
      var lastAnniv = Date.UTC(s.getUTCFullYear() + y, s.getUTCMonth(), s.getUTCDate());
      return Math.max(1, y + (end > lastAnniv ? 1 : 0));
    })();
    result.taxYears = taxYears;

    if (pay > 0) {
      var t = severanceTax(pay, taxYears);
      result.taxDetail = t;
      result.tax = t.incomeTax;
      result.localTax = t.localTax;
      result.net = pay - t.incomeTax - t.localTax;
    }
    return result;
  }

  /* 퇴직소득세: 근속연수공제 → 환산급여 → 환산급여공제 → 기본세율 (소득세법 제48조)
     years는 세법상 근속연수(1년 미만 기간은 1년으로 올림한 정수) */
  function severanceTax(pay, years) {
    var y = Math.max(0, Math.ceil(years));
    var deduction;
    if (y <= 5) deduction = 1000000 * y;
    else if (y <= 10) deduction = 5000000 + 2000000 * (y - 5);
    else if (y <= 20) deduction = 15000000 + 2500000 * (y - 10);
    else deduction = 40000000 + 3000000 * (y - 20);
    deduction = Math.min(deduction, pay);

    var converted = y > 0 ? (pay - deduction) / y * 12 : 0;
    /* 환산급여공제 법령표 (소득세법 제48조 제1항 제2호) */
    var convDed;
    if (converted <= 8000000) convDed = converted;
    else if (converted <= 70000000) convDed = 8000000 + (converted - 8000000) * 0.6;
    else if (converted <= 100000000) convDed = 45200000 + (converted - 70000000) * 0.55;
    else if (converted <= 300000000) convDed = 61700000 + (converted - 100000000) * 0.45;
    else convDed = 151700000 + (converted - 300000000) * 0.35;
    convDed = Math.max(0, Math.min(convDed, converted));

    var base = Math.max(0, converted - convDed);
    var convertedTax = basicTax(base);
    var incomeTax = Math.floor(convertedTax / 12 * y);
    var localTax = Math.floor(incomeTax * RATES.localTax);
    return {
      taxYears: y,
      deduction: deduction,
      converted: converted,
      convertedDeduction: convDed,
      base: base,
      convertedTax: convertedTax,
      incomeTax: incomeTax,
      localTax: localTax
    };
  }

  /* ---------- 예금·적금 ---------- */
  /* opts: product('deposit'|'installment'), amount(원, 적금은 월납입), months, annualRate(%), compound(bool), taxable(bool) */
  function savings(opts) {
    opts = opts || {};
    var product = opts.product === 'installment' ? 'installment' : 'deposit';
    var amount = Math.max(0, num(opts.amount));
    /* 대출과 같은 이유의 상한 (50년·연 100%): 초과 입력은 overflow로 이자가 0이 되는 대신 상한 계산+경고 */
    var rawMonths = Math.round(num(opts.months));
    var months = clamp(rawMonths, 1, 600);
    var ratePct = clamp(num(opts.annualRate), 0, 100);
    var rate = ratePct / 100;
    var clamped = rawMonths > 600 || num(opts.annualRate) > 100;
    var compound = !!opts.compound;
    var taxable = opts.taxable !== false;
    var i = rate / 12;

    var principal, interest;
    if (product === 'deposit') {
      principal = amount;
      interest = compound
        ? amount * (Math.pow(1 + i, months) - 1)
        : amount * rate * months / 12;
    } else {
      principal = amount * months;
      /* 월초 납입 전제(단리식 n(n+1)/2와 동일): 연금선불 FV = 납입액×((1+i)^n−1)/i×(1+i).
         (1+i)를 빼면 1개월 이자가 0이 되고 복리가 단리보다 작아진다. */
      interest = compound
        ? (i === 0 ? 0 : amount * ((Math.pow(1 + i, months) - 1) / i) * (1 + i) - principal)
        : amount * i * months * (months + 1) / 2;
    }
    if (!isFinite(interest) || interest < 0) interest = 0;

    var tax = taxable ? interest * 0.154 : 0;
    var netInterest = interest - tax;

    return {
      product: product,
      principal: principal,
      interest: interest,
      tax: tax,
      netInterest: netInterest,
      maturity: principal + netInterest,
      months: months,
      annualRate: rate * 100,
      compound: compound,
      taxable: taxable,
      clamped: clamped,
      effectiveYield: principal > 0 ? netInterest / principal : 0
    };
  }

  /* ---------- 시급·주휴수당 ---------- */
  /* opts: wage(원), weeklyHours(주 소정근로시간) */
  function hourly(opts) {
    opts = opts || {};
    var wage = Math.max(0, num(opts.wage));
    var rawHours = num(opts.weeklyHours);
    var weeklyHours = clamp(rawHours, 0, 52);
    var eligible = weeklyHours >= 15;
    var holidayHours = eligible ? Math.min(8, weeklyHours / 40 * 8) : 0;
    var weeklyPay = wage * weeklyHours;
    var weeklyHolidayPay = wage * holidayHours;
    /* 급여 실무는 (주 소정 + 주휴) × 4.345 를 시간 단위로 반올림해 쓴다. 주 40시간이면 209시간. */
    var monthlyHours = Math.round((weeklyHours + holidayHours) * RATES.weeksPerMonth);
    var monthlyPay = wage * monthlyHours;

    return {
      wage: wage,
      weeklyHours: weeklyHours,
      eligible: eligible,
      holidayHours: holidayHours,
      weeklyPay: weeklyPay,
      weeklyHolidayPay: weeklyHolidayPay,
      weeklyTotal: weeklyPay + weeklyHolidayPay,
      monthlyHours: monthlyHours,
      monthlyPay: monthlyPay,
      annualPay: monthlyPay * 12,
      belowMinimum: wage > 0 && wage < RATES.minimumWage2027,
      clamped: rawHours > 52,
      minimumWage: RATES.minimumWage2027
    };
  }

  /* ---------- 실업급여(구직급여) ---------- */
  /* opts: monthlyWage(퇴직 전 3개월 월평균 세전), dailyHours(1일 소정근로시간), age(만 나이), insuredYears(피보험기간 년) */
  function unemployment(opts) {
    opts = opts || {};
    var monthlyWage = Math.max(0, num(opts.monthlyWage));
    /* 이직 전 1일 소정근로시간: 소수점은 올림, 8시간 이상은 8시간
       (고용노동부예규 「급여기초임금일액 산정규정」 제3조②③) */
    var hours = clamp(Math.ceil(num(opts.dailyHours) || 8), 1, 8);
    var age = Math.max(15, Math.round(num(opts.age) || 30));
    var years = Math.max(0, num(opts.insuredYears));

    /* 1일 평균임금 = 퇴직 전 3개월 임금총액 ÷ 3개월 총일수(92일) */
    var dailyAvg = monthlyWage > 0 ? (monthlyWage * 3) / 92 : 0;
    var sixty = dailyAvg * 0.6;
    /* 하한액만 1일 소정근로시간에 비례한다(고용보험법 제45조④·제46조①2).
       상한액은 근로시간과 무관하게 고정된다(고용보험법 제45조⑤·제46조①1, 시행령 제68조①). */
    /* 이직연도별 최저임금: 2026년 10,320원 / 2027년 10,700원(고용노동부고시 제2026-60호).
       상한액은 2026년 이직자 68,100원(기초일액 상한 113,500원 × 60%),
       2027년 이직자는 고용보험법 시행령 제37052호(2026-12-31 공포·2027-01-01 시행)로
       하한에 연동돼 약 70,568원(최저임금 × 8 × 1,374/1,000 × 60% 산식 계산값)이다. */
    var leaveYear = num(opts.leaveYear) >= 2027 ? 2027 : 2026;
    var minWage = leaveYear >= 2027 ? RATES.minimumWage2027 : RATES.minimumWage;
    var floor = minWage * hours * RATES.jobseekerFloorRate;
    var cap = leaveYear >= 2027 ? RATES.jobseekerCap2027 : RATES.jobseekerCap;
    /* 임금을 넣지 않았으면 0원(하한액을 채워 넣지 않는다). */
    var daily = monthlyWage > 0 ? Math.max(floor, Math.min(sixty, cap)) : 0;
    var basis = monthlyWage <= 0 ? '—' : (daily <= floor ? '하한액' : (daily >= cap ? '상한액' : '평균임금의 60%'));

    var days;
    if (years < 1) days = 120;
    else if (years < 3) days = age >= 50 ? 180 : 150;
    else if (years < 5) days = age >= 50 ? 210 : 180;
    else if (years < 10) days = age >= 50 ? 240 : 210;
    else days = age >= 50 ? 270 : 240;

    return {
      monthlyWage: monthlyWage,
      dailyAvg: dailyAvg,
      sixty: sixty,
      floor: floor,
      cap: cap,
      dailyBenefit: daily,
      basis: basis,
      benefitDays: days,
      total: daily * days,
      monthly30: daily * 30,
      hours: hours,
      leaveYear: leaveYear,
      age: age,
      insuredYears: years
    };
  }

  /* ---------- 전월세 전환율 ---------- */
  /* opts: deposit(전세보증금), keepDeposit(남길 보증금), monthlyRent(월세), rate(전환율 %) */
  function rentConversion(opts) {
    opts = opts || {};
    var deposit = Math.max(0, num(opts.deposit));
    var keep = Math.max(0, num(opts.keepDeposit));
    var monthly = Math.max(0, num(opts.monthlyRent));
    var rate = Math.max(0, num(opts.rate));
    var legalCap = Math.min(10, RATES.baseRate + RATES.rentCapRate);

    /* 전세 → 월세: (전세보증금 - 남길 보증금) × 전환율 ÷ 12 */
    var gap = Math.max(0, deposit - keep);
    var convertedMonthly = gap > 0 ? gap * (rate / 100) / 12 : 0;
    /* 월세 → 전세: 보증금 + (월세 × 12 ÷ 전환율) */
    var convertedDeposit = rate > 0 ? keep + (monthly * 12) / (rate / 100) : 0;

    return {
      deposit: deposit,
      keepDeposit: keep,
      monthlyRent: monthly,
      rate: rate,
      legalCap: legalCap,
      overCap: rate > legalCap + 1e-9,
      gap: gap,
      convertedMonthly: convertedMonthly,
      convertedDeposit: convertedDeposit,
      annualInterest: gap * (rate / 100),
      yearlyRent: convertedMonthly * 12
    };
  }

  /* ---------- 부동산 중개보수(주택) ---------- */
  /* opts: kind('sale'|'lease'), price(매매가), deposit, monthlyRent, rateOverride(%), vat(bool) */
  function brokerage(opts) {
    opts = opts || {};
    var kind = opts.kind === 'lease' ? 'lease' : 'sale';
    var price = Math.max(0, num(opts.price));
    var deposit = Math.max(0, num(opts.deposit));
    var monthly = Math.max(0, num(opts.monthlyRent));

    var amount = price;
    if (kind === 'lease') {
      if (monthly > 0) {
        amount = deposit + monthly * 100;
        if (amount < 50000000) amount = deposit + monthly * 70;
      } else {
        amount = deposit;
      }
    }

    /* [거래금액 상한, 요율, 한도액] — 공인중개사법 시행규칙 별표 1 */
    var TABLE = kind === 'sale'
      ? [[50000000, 0.006, 250000], [200000000, 0.005, 800000], [900000000, 0.004, 0], [1200000000, 0.005, 0], [1500000000, 0.006, 0], [Infinity, 0.007, 0]]
      : [[50000000, 0.005, 200000], [100000000, 0.004, 300000], [600000000, 0.003, 0], [1200000000, 0.004, 0], [1500000000, 0.005, 0], [Infinity, 0.006, 0]];

    var row = TABLE[TABLE.length - 1];
    for (var i = 0; i < TABLE.length; i++) {
      if (amount < TABLE[i][0]) { row = TABLE[i]; break; }
    }
    var ratePct = row[1] * 100;
    var limit = row[2];
    if (opts.rateOverride !== undefined && opts.rateOverride !== null && num(opts.rateOverride) > 0) {
      ratePct = Math.min(num(opts.rateOverride), ratePct);
    }
    var fee = Math.floor(amount * (ratePct / 100));
    var capped = limit > 0 && fee > limit;
    if (capped) fee = limit;
    var vat = opts.vat === false ? 0 : Math.floor(fee * 0.1);

    return {
      kind: kind,
      amount: amount,
      ratePct: ratePct,
      tableRate: row[1] * 100,
      limit: limit,
      capped: capped,
      fee: fee,
      vat: vat,
      total: fee + vat
    };
  }


  /* ---------- 증여세 (2026년 현행 상속세 및 증여세법) ---------- */
  /* opts: relation('spouse'|'ascendant'|'descendant'|'relative'|'other'),
     minor(bool), skipGeneration(bool), parentDeceased(bool), gift(원),
     priorGift(원, 10년 내 동일인 사전증여 합산액), priorDeduction(원, 이미 공제받은 증여재산공제),
     marriageGift(bool, 혼인·출산 증여), marriageUsed(원, 이미 공제받은 혼인·출산 공제), filed(bool, 기한 내 신고) */
  var GIFT_BRACKETS = [
    [100000000, 0.10, 0],           /* 1억원 이하 10% */
    [500000000, 0.20, 10000000],    /* 1억 초과 ~ 5억 이하 20%, 누진공제 1천만원 */
    [1000000000, 0.30, 60000000],   /* 5억 초과 ~ 10억 이하 30%, 누진공제 6천만원 */
    [3000000000, 0.40, 160000000],  /* 10억 초과 ~ 30억 이하 40%, 누진공제 1억 6천만원 */
    [Infinity, 0.50, 460000000]     /* 30억 초과 50%, 누진공제 4억 6천만원 */
  ];
  var GIFT_DEDUCTION = {
    spouse: 600000000,        /* 배우자 6억원 (10년 누계) */
    ascendant: 50000000,      /* 직계존속 5천만원 (미성년 2천만원) */
    ascendantMinor: 20000000,
    descendant: 50000000,     /* 직계비속 5천만원 */
    relative: 10000000,       /* 기타친족(4촌 이내 혈족·3촌 이내 인척) 1천만원 */
    other: 0
  };
  var MARRIAGE_BIRTH_DEDUCTION = 100000000; /* 혼인·출산 증여재산 공제 평생 1억원 */
  var GIFT_MIN_TAXABLE = 500000;            /* 과세최저한: 과세표준 50만원 미만은 과세 안 함 */

  function giftTax(opts) {
    opts = opts || {};
    var relation = ['spouse', 'ascendant', 'descendant', 'relative', 'other'].indexOf(opts.relation) >= 0 ? opts.relation : 'ascendant';
    var minor = !!opts.minor;
    var gift = Math.max(0, num(opts.gift));
    var prior = Math.max(0, num(opts.priorGift));
    var priorDeduction = Math.max(0, num(opts.priorDeduction));
    var marriageUsed = clamp(num(opts.marriageUsed), 0, MARRIAGE_BIRTH_DEDUCTION);
    var filed = opts.filed !== false;

    /* 10년 이내 동일인 증여 합산: 합계 1천만원 이상일 때만 가산(법 제47조②) */
    var priorAdded = prior >= 10000000 ? prior : 0;
    var giftBase = gift + priorAdded;

    /* 증여재산공제: 관계별 10년 누계 한도, 이미 공제받은 금액 차감(법 제53조) */
    var limit = relation === 'spouse' ? GIFT_DEDUCTION.spouse
      : relation === 'ascendant' ? (minor ? GIFT_DEDUCTION.ascendantMinor : GIFT_DEDUCTION.ascendant)
      : relation === 'descendant' ? GIFT_DEDUCTION.descendant
      : relation === 'relative' ? GIFT_DEDUCTION.relative
      : GIFT_DEDUCTION.other;
    var remaining = Math.max(0, limit - priorDeduction);
    var deduction = Math.min(giftBase, remaining);

    /* 혼인·출산 증여재산 공제: 직계존속 증여만, 증여재산공제와 별도, 평생 1억(법 제53조의2) */
    var marriageApplied = !!opts.marriageGift && relation === 'ascendant';
    var marriageLimit = marriageApplied ? Math.max(0, MARRIAGE_BIRTH_DEDUCTION - marriageUsed) : 0;
    var afterBase = Math.max(0, giftBase - deduction);
    var marriageDeduction = Math.min(afterBase, marriageLimit);
    var totalDeduction = deduction + marriageDeduction;

    var taxable = Math.max(0, giftBase - totalDeduction);
    var noTax = taxable > 0 && taxable < GIFT_MIN_TAXABLE;

    /* 세율·누진공제 (제26조·제56조) */
    var rate = 0, quick = 0;
    if (taxable > 0) {
      for (var k = 0; k < GIFT_BRACKETS.length; k++) {
        if (taxable <= GIFT_BRACKETS[k][0]) { rate = GIFT_BRACKETS[k][1]; quick = GIFT_BRACKETS[k][2]; break; }
      }
    }
    var computed = (taxable > 0 && !noTax) ? Math.max(0, taxable * rate - quick) : 0;

    /* 세대생략 할증(제57조): 증여자의 자녀가 아닌 직계비속 30%, 미성년·증여재산가액 20억 초과 40% */
    var skip = !!opts.skipGeneration && relation === 'ascendant' && !opts.parentDeceased;
    var surchargeRate = skip ? ((minor && giftBase > 2000000000) ? 0.40 : 0.30) : 0;
    var surcharge = computed * surchargeRate;

    /* 신고세액공제 3% (제69조②, 2019년 이후 증여분) — 할증 포함 산출세액 기준 */
    var taxBeforeCredit = computed + surcharge;
    var filingCredit = filed ? taxBeforeCredit * 0.03 : 0;
    var finalTax = Math.max(0, taxBeforeCredit - filingCredit);

    return {
      relation: relation,
      minor: minor,
      skipGeneration: skip,
      filed: filed,
      gift: gift,
      priorGift: prior,
      priorAdded: priorAdded,
      giftBase: giftBase,
      deductionLimit: limit,
      priorDeduction: Math.min(priorDeduction, limit),
      deduction: deduction,
      marriageApplied: marriageApplied,
      marriageUsed: marriageUsed,
      marriageLimit: marriageLimit,
      marriageDeduction: marriageDeduction,
      totalDeduction: totalDeduction,
      taxable: taxable,
      noTax: noTax,
      rate: rate,
      quick: quick,
      computed: computed,
      surchargeRate: surchargeRate,
      surcharge: surcharge,
      taxBeforeCredit: taxBeforeCredit,
      filingCredit: filingCredit,
      finalTax: finalTax,
      effectiveRate: gift > 0 ? finalTax / gift : 0
    };
  }

  /* ---------- 표시용 서식 ---------- */
  function comma(n) {
    var v = Math.round(num(n));
    return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  function won(n) { return comma(n) + '원'; }
  /* 만원 단위 (반올림) + 단위 표기 */
  function manwon(n) {
    var man = num(n) / 10000;
    var fixed = Math.abs(man) >= 100 ? Math.round(man) : Math.round(man * 10) / 10;
    return String(fixed).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '만원';
  }
  function percent(n, digits) {
    var d = digits === undefined ? 2 : digits;
    var v = num(n);
    return v.toFixed(d).replace(/\.0+$/, '').replace(/(\.\d*?)0+$/, '$1') + '%';
  }

  return {
    RATES: RATES,
    salary: salary,
    fourInsurance: fourInsurance,
    earnedIncomeDeduction: earnedIncomeDeduction,
    basicTax: basicTax,
    wageTaxCredit: wageTaxCredit,
    loan: loan,
    severance: severance,
    severanceTax: severanceTax,
    savings: savings,
    hourly: hourly,
    unemployment: unemployment,
    rentConversion: rentConversion,
    brokerage: brokerage,
    giftTax: giftTax,
    parseDay: parseDay,
    format: { comma: comma, won: won, manwon: manwon, percent: percent }
  };
});
