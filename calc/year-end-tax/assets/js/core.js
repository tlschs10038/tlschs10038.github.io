/**
 * core.js — 2026년 귀속 연말정산 계산 (순수 함수, 의존성 없음)
 *
 * 기준일 2026-12-09. 2026년에 번 소득을 2027년 1~2월에 정산하는 '2026년 귀속' 기준입니다.
 *  - 소득세법 제47조(근로소득공제), 제50조(기본공제), 제51조(연금보험료공제),
 *    제52조(특별소득공제: 보험료), 제55조(기본세율), 제59조(근로소득세액공제),
 *    제59조의2(자녀세액공제), 제59조의3(연금계좌 세액공제), 제59조의4(표준세액공제)
 *  - 조세특례제한법 제126조의2(신용카드 등 소득공제, 2026년 사용분 한도, 문화체육 30%·총급여 7,000만 원 이하),
 *    제95조의2(월세 세액공제), 제87조(주택청약종합저축 소득공제)
 *  - 2026년 4대보험 근로자 부담률: 국민연금 4.75%(기준소득월액 41만~659만, 1~6월 상한 637만),
 *    건강보험 3.595%(2026년 7.19%의 절반), 장기요양 건강보험료의 13.14%, 고용보험 0.9%
 *
 * 모든 금액 단위는 원. 브라우저 밖(테스트)에서도 require로 쓸 수 있습니다.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ETaxCore = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var YEAR = 2026;
  var LOCAL_RATE = 0.1;

  /* ---------- 기본세율: 소득세법 제55조 ---------- */
  var TAX_BRACKETS = [
    { upTo: 14000000, rate: 0.06, progressive: 0 },
    { upTo: 50000000, rate: 0.15, progressive: 1260000 },
    { upTo: 88000000, rate: 0.24, progressive: 5760000 },
    { upTo: 150000000, rate: 0.35, progressive: 15440000 },
    { upTo: 300000000, rate: 0.38, progressive: 19940000 },
    { upTo: 500000000, rate: 0.4, progressive: 25940000 },
    { upTo: 1000000000, rate: 0.42, progressive: 35940000 },
    { upTo: Infinity, rate: 0.45, progressive: 65940000 }
  ];

  /* ---------- 4대보험 (2026년, 근로자 부담분) ---------- */
  var SOCIAL = {
    pensionRate: 0.0475,
    pensionMonthMin: 410000,
    pensionMonthMaxH1: 6370000, // 2025.7~2026.6 적용
    pensionMonthMax: 6590000, // 2026.7~2027.6 적용
    healthRate: 0.03595,
    healthMonthMax: 4591740, // 2026년 보수월액보험료 상한 9,183,480원의 근로자 절반
    healthMonthMin: 10080, // 2026년 보험료 하한 20,160원의 근로자 절반
    ltcRatio: 0.9448 / 7.19, // 장기요양보험료율 ÷ 건강보험료율
    employmentRate: 0.009
  };

  /* ---------- 공제 요건 ---------- */
  var CARD = {
    threshold: 0.25,
    creditRate: 0.15,
    debitRate: 0.3,
    marketRate: 0.4,
    transitRate: 0.4,
    cultureRate: 0.3,
    cultureGrossCap: 70000000
  };

  var PENSION = {
    savingsCap: 6000000,
    totalCap: 9000000,
    highThreshold: 55000000,
    highRate: 0.15,
    baseRate: 0.12
  };

  var RENT = {
    grossCap: 80000000,
    highThreshold: 55000000,
    highRate: 0.17,
    baseRate: 0.15,
    yearlyCap: 10000000
  };

  var SAVINGS = {
    grossCap: 70000000,
    payCap: 3000000,
    rate: 0.4
  };

  var PERSONAL_UNIT = 1500000;
  var STANDARD_CREDIT = 130000;
  var CHILD_CREDIT = { first: 250000, second: 300000, third: 400000 };

  /* ---------- 도우미 ---------- */
  function num(v) {
    var n = Number(v);
    return isFinite(n) && n > 0 ? n : 0;
  }

  function int(v) {
    return Math.floor(Number(v) || 0);
  }

  /* 정수 내림 나눗셈: floor(n / d)를 부동소수점 오차 없이 구한다. n·d는 정수. */
  function floorDiv(n, d) {
    var q = Math.floor(n / d);
    if (q * d > n) q -= 1;
    else if ((q + 1) * d <= n) q += 1;
    return q;
  }

  /* 금액(원) × 비율 num/den을 정확히 내림한다.
   * 예) 55,000,000 × 0.9%는 JS에서 494,999.999…가 돼 Math.floor가 1원 모자란다.
   * 몫과 나머지로 나눠 곱해 큰 금액에서도 오차가 생기지 않게 한다. */
  function floorRate(amount, num, den) {
    var a = Math.floor(amount);
    var q = floorDiv(a, den);
    var r = a - q * den;
    return q * num + floorDiv(r * num, den);
  }

  /* 금액 × 비율을 반올림한다(0.5 이상 올림, JS Math.round와 같은 방향). */
  function roundRate(amount, num, den) {
    return floorDiv(Math.floor(amount) * num + floorDiv(den, 2), den);
  }

  function clampInt(v, min, max) {
    var n = Math.floor(Number(v) || 0);
    return Math.min(max, Math.max(min, n));
  }

  function rateToText(rate) {
    return Math.round(rate * 1000) / 10;
  }

  /* ---------- 근로소득공제 ---------- */
  function earnedIncomeDeduction(gross) {
    var g = Math.floor(num(gross));
    var d;
    if (g <= 5000000) d = floorRate(g, 70, 100);
    else if (g <= 15000000) d = 3500000 + floorRate(g - 5000000, 40, 100);
    else if (g <= 45000000) d = 7500000 + floorRate(g - 15000000, 15, 100);
    else if (g <= 100000000) d = 12000000 + floorRate(g - 45000000, 5, 100);
    else d = 14750000 + floorRate(g - 100000000, 2, 100);
    return Math.min(d, 20000000, g);
  }

  /* ---------- 과세표준·산출세액 ---------- */
  function bracketOf(base) {
    var t = num(base);
    for (var i = 0; i < TAX_BRACKETS.length; i++) {
      if (t <= TAX_BRACKETS[i].upTo) return TAX_BRACKETS[i];
    }
    return TAX_BRACKETS[TAX_BRACKETS.length - 1];
  }

  function taxOn(base) {
    var t = Math.floor(Math.max(0, num(base)));
    var b = bracketOf(t);
    var pct = Math.round(b.rate * 100);
    return Math.max(0, floorRate(t, pct, 100) - b.progressive);
  }

  function marginalRate(base) {
    return bracketOf(base).rate;
  }

  /* ---------- 근로소득세액공제 ---------- */
  function wageCreditLimit(gross) {
    var g = Math.floor(num(gross));
    var limit;
    if (g <= 33000000) limit = 740000;
    else if (g <= 70000000) limit = Math.max(660000, floorDiv(740000 * 1000 - (g - 33000000) * 8, 1000));
    else if (g <= 120000000) limit = Math.max(500000, floorDiv(660000 * 1000 - (g - 70000000) * 500, 1000));
    else limit = Math.max(200000, floorDiv(500000 * 1000 - (g - 120000000) * 500, 1000));
    return limit;
  }

  function wageTaxCredit(calculatedTax, gross) {
    var t = Math.floor(num(calculatedTax));
    var calc = t <= 1300000 ? floorRate(t, 55, 100) : 715000 + floorRate(t - 1300000, 30, 100);
    return Math.min(calc, wageCreditLimit(gross));
  }

  /* ---------- 4대보험료 (연간, 근로자 부담분) ---------- */
  function socialInsurance(gross) {
    var g = Math.floor(num(gross));
    var pension = 0;
    var health = 0;
    var ltc = 0;
    var employment = 0;
    if (g > 0) {
      /* 2026년은 7월에 기준소득월액 상한이 637만 → 659만 원으로 바뀌어 상반기·하반기를 나눠 계산한다.
         연간 기준소득월액(월 상·하한 × 12)으로 바꿔 정수로 비교한 뒤 두 기간 합의 절반이 연간 기준소득월액이다. */
      var m1Year = Math.min(Math.max(g, SOCIAL.pensionMonthMin * 12), SOCIAL.pensionMonthMaxH1 * 12);
      var m2Year = Math.min(Math.max(g, SOCIAL.pensionMonthMin * 12), SOCIAL.pensionMonthMax * 12);
      /* 연금보험료 = (상반기+하반기 기준소득월액)÷2 × 6개월 × 4.75% = 합 × 19/800 */
      pension = floorRate(m1Year + m2Year, 19, 800);
      /* 건강보험료 = 연 보수 × 3.595%(= 719/20000), 하한 10,080×12 ~ 상한 4,591,740×12, 원 단위 절사 */
      var healthNum = g * 719;
      var healthMinNum = SOCIAL.healthMonthMin * 12 * 20000;
      var healthMaxNum = SOCIAL.healthMonthMax * 12 * 20000;
      if (healthNum < healthMinNum) healthNum = healthMinNum;
      if (healthNum > healthMaxNum) healthNum = healthMaxNum;
      health = floorDiv(healthNum, 20000);
      /* 장기요양보험료 = 건강보험료 × 13.14%(= 0.9448% ÷ 7.19% = 2362/17975) */
      ltc = floorRate(health, 2362, 17975);
      /* 고용보험 실업급여 0.9% = 9/1000 */
      employment = floorRate(g, 9, 1000);
    }
    return {
      pension: pension,
      health: health,
      ltc: ltc,
      employment: employment,
      total: pension + health + ltc + employment
    };
  }

  /* ---------- 신용카드 등 소득공제: 조특법 제126조의2 ---------- */
  function cardBaseLimit(gross, children) {
    var g = num(gross);
    var kids = clampInt(children, 0, 10);
    if (g <= 70000000) return 3000000 + (kids >= 2 ? 1000000 : kids === 1 ? 500000 : 0);
    return 2500000 + (kids >= 2 ? 500000 : kids === 1 ? 250000 : 0);
  }

  function cardDeduction(input) {
    var gross = Math.floor(num(input.gross));
    var credit = Math.floor(num(input.credit));
    var debit = Math.floor(num(input.debit));
    var market = Math.floor(num(input.market));
    var transit = Math.floor(num(input.transit));
    var culture = Math.floor(num(input.culture));
    /* 문화체육사용분(도서·공연·영화·체육시설) 30% 공제는 총급여 7,000만 원 이하만 적용한다.
       총급여가 7,000만 원을 넘으면 문화체육 사용분을 신용카드사용분(15%)에 합쳐 계산한다(조특법 제126조의2 제2항). */
    var cultureEligible = gross > 0 && gross <= CARD.cultureGrossCap;
    var cultureUse = cultureEligible ? culture : 0;
    var creditUse = credit + (cultureEligible ? 0 : culture);
    var usage = creditUse + debit + market + transit + cultureUse;
    var minUse = floorRate(gross, 25, 100);

    var creditDed = floorRate(creditUse, 15, 100);
    /* 체크·현금영수증과 문화체육은 둘 다 30%라 최저사용금액을 채울 때 한 묶음으로 본다. */
    var debitDed = floorRate(debit + cultureUse, 30, 100);
    var marketDed = floorRate(market, 40, 100);
    var transitDed = floorRate(transit, 40, 100);
    var grossDeduction = creditDed + debitDed + marketDed + transitDed;

    /* 최저사용금액(총급여 25%)은 공제율이 낮은 신용카드 → 체크·현금·문화체육 → 전통시장·대중교통 순으로 채운다. */
    var filled;
    var afterCredit = creditUse;
    var afterMid = creditUse + debit + cultureUse;
    if (minUse <= afterCredit) filled = floorRate(minUse, 15, 100);
    else if (minUse <= afterMid) filled = creditDed + floorRate(minUse - afterCredit, 30, 100);
    else if (minUse <= usage) filled = creditDed + debitDed + floorRate(minUse - afterMid, 40, 100);
    else filled = grossDeduction;

    var raw = Math.max(0, grossDeduction - filled);
    var baseLimit = cardBaseLimit(gross, input.children);
    var extraLimit = gross <= CARD.cultureGrossCap ? 3000000 : 2000000;
    /* 추가공제 한도(총급여 7,000만 원 이하 300만 원·초과 200만 원)는 전통시장·대중교통·문화체육이 함께 쓴다(제11항). */
    var extraPool = Math.min(marketDed + transitDed + floorRate(cultureUse, 30, 100), extraLimit);
    var over = Math.max(0, raw - baseLimit);
    var extra = over > 0 ? Math.min(over, extraPool) : 0;
    var baseAmount = Math.min(raw, baseLimit);

    return {
      usage: usage,
      minUse: minUse,
      raw: raw,
      baseLimit: baseLimit,
      baseAmount: baseAmount,
      extra: extra,
      amount: baseAmount + extra,
      remaining: Math.max(0, baseLimit - baseAmount),
      thresholdShort: Math.max(0, minUse - usage),
      thresholdRate: CARD.threshold,
      cultureEligible: cultureEligible,
      cultureUse: cultureUse
    };
  }

  /* ---------- 연금계좌 세액공제: 소득세법 제59조의3 ---------- */
  function pensionBase(pension, irp) {
    var p = Math.min(Math.floor(num(pension)), PENSION.savingsCap);
    var i = Math.min(Math.floor(num(irp)), Math.max(0, PENSION.totalCap - p));
    return { pension: p, irp: i, base: p + i, room: PENSION.totalCap - (p + i) };
  }

  function pensionRate(gross) {
    return num(gross) <= PENSION.highThreshold ? PENSION.highRate : PENSION.baseRate;
  }

  /* ---------- 월세 세액공제: 조특법 제95조의2 ---------- */
  function rentCredit(input) {
    var gross = Math.floor(num(input.gross));
    var yearly = Math.floor(num(input.monthly)) * clampInt(input.months, 0, 12);
    var eligible = !!input.homeless && gross > 0 && gross <= RENT.grossCap;
    var rate = gross <= RENT.highThreshold ? RENT.highRate : RENT.baseRate;
    var target = eligible ? Math.min(yearly, RENT.yearlyCap) : 0;
    return {
      yearly: yearly,
      eligible: eligible,
      rate: rate,
      target: target,
      amount: eligible ? roundRate(target, Math.round(rate * 100), 100) : 0,
      overCap: eligible && yearly > RENT.yearlyCap ? yearly - RENT.yearlyCap : 0
    };
  }

  /* ---------- 주택청약종합저축 소득공제: 조특법 제87조 ---------- */
  function savingsDeduction(input) {
    var gross = Math.floor(num(input.gross));
    var eligible = !!input.homeless && gross > 0 && gross <= SAVINGS.grossCap;
    var base = eligible ? Math.min(Math.floor(num(input.paid)), SAVINGS.payCap) : 0;
    return {
      eligible: eligible,
      base: base,
      amount: roundRate(base, 40, 100),
      room: Math.max(0, SAVINGS.payCap - base)
    };
  }

  /* ---------- 자녀세액공제: 소득세법 제59조의2 (2026년 귀속은 9세 이상) ---------- */
  function childCredit(children) {
    var n = clampInt(children, 0, 10);
    if (n <= 0) return 0;
    if (n === 1) return CHILD_CREDIT.first;
    if (n === 2) return CHILD_CREDIT.first + CHILD_CREDIT.second;
    return (
      CHILD_CREDIT.first + CHILD_CREDIT.second + CHILD_CREDIT.third * (n - 2)
    );
  }

  /* ---------- 한 번에 계산 ---------- */
  function simulate(input) {
    input = input || {};
    var gross = Math.max(0, Math.round(num(input.gross)));
    var dependents = clampInt(input.dependents === undefined ? 1 : input.dependents, 1, 11);
    /* 자녀 두 제도 분리: children=자녀세액공제 대상(2026년 귀속 9세 이상 기본공제 자녀),
       childrenCard=신용카드 소득공제 한도 가산 대상(나이 하한 없는 기본공제 대상 자녀 전체).
       childrenCard 미입력 시 기존 동작대로 children을 쓴다. */
    var children = clampInt(input.children, 0, 10);
    if (children > dependents - 1) children = Math.max(0, dependents - 1);
    var childrenCard = clampInt(input.childrenCard === undefined ? children : input.childrenCard, 0, 10);
    if (childrenCard > dependents - 1) childrenCard = Math.max(0, dependents - 1);
    if (children > childrenCard) children = childrenCard;

    var earnedDeduction = earnedIncomeDeduction(gross);
    var earnedIncome = Math.max(0, gross - earnedDeduction);

    var personal = dependents * PERSONAL_UNIT;
    var social = socialInsurance(gross);
    var card = cardDeduction({
      gross: gross,
      credit: input.credit,
      debit: input.debit,
      market: input.market,
      transit: input.transit,
      culture: input.culture,
      children: childrenCard
    });
    var savings = savingsDeduction({ gross: gross, paid: input.paid, homeless: input.homeless });

    var incomeDeductions = personal + social.total + card.amount + savings.amount;
    if (incomeDeductions > earnedIncome) incomeDeductions = earnedIncome;
    var taxBase = Math.max(0, earnedIncome - incomeDeductions);

    var calculatedTax = taxOn(taxBase);
    var wageCredit = wageTaxCredit(calculatedTax, gross);

    var pen = pensionBase(input.pension, input.irp);
    var pRate = pensionRate(gross);
    var penCredit = roundRate(pen.base, Math.round(pRate * 100), 100);

    var rent = rentCredit({
      gross: gross,
      monthly: input.monthly,
      months: input.months,
      homeless: input.homeless
    });

    var kidsCredit = childCredit(children);
    /* 표준세액공제는 특별세액공제(여기서는 월세)를 받지 않을 때 13만 원 */
    var standardCredit = rent.target > 0 ? 0 : STANDARD_CREDIT;

    var creditTotal = wageCredit + penCredit + rent.amount + kidsCredit + standardCredit;
    var creditApplied = Math.min(creditTotal, calculatedTax);
    var determinedTax = calculatedTax - creditApplied;
    var localDetermined = roundRate(determinedTax, 10, 100);

    return {
      gross: gross,
      dependents: dependents,
      children: children,

      earnedDeduction: earnedDeduction,
      earnedIncome: earnedIncome,
      personal: personal,
      social: social,
      card: card,
      savings: savings,

      incomeDeductions: incomeDeductions,
      taxBase: taxBase,
      marginalRate: marginalRate(taxBase),

      calculatedTax: calculatedTax,
      wageCredit: wageCredit,
      wageLimit: Math.floor(wageCreditLimit(gross)),
      pensionBase: pen.base,
      pensionRoom: pen.room,
      pensionRate: pRate,
      pensionCredit: penCredit,
      rent: rent,
      childCredit: kidsCredit,
      standardCredit: standardCredit,
      creditTotal: creditTotal,
      creditApplied: creditApplied,
      determinedTax: determinedTax,
      localDetermined: localDetermined,
      effectiveRate: gross > 0 ? (determinedTax + localDetermined) / gross : 0
    };
  }

  /* ---------- 기납부세액·환급액 ---------- */
  function evaluate(input) {
    input = input || {};
    var sim = simulate(input);

    /* 기납부세액 자동 추정: 카드·연금·월세·청약 공제 없이 원천징수된 것으로 본다. */
    var base = simulate({
      gross: input.gross,
      dependents: input.dependents,
      children: input.children,
      homeless: false,
      credit: 0,
      debit: 0,
      market: 0,
      transit: 0,
      pension: 0,
      irp: 0,
      paid: 0,
      monthly: 0,
      months: 0
    });

    var manual = input.withheldMode === 'manual' && num(input.withheld) > 0;
    var withheld = manual ? Math.round(num(input.withheld)) : base.determinedTax;
    var taxDiff = withheld - sim.determinedTax;
    var localDiff = roundRate(taxDiff, 10, 100);

    return {
      gross: sim.gross,
      dependents: sim.dependents,
      children: sim.children,
      earnedDeduction: sim.earnedDeduction,
      earnedIncome: sim.earnedIncome,
      personal: sim.personal,
      social: sim.social,
      card: sim.card,
      savings: sim.savings,
      incomeDeductions: sim.incomeDeductions,
      taxBase: sim.taxBase,
      marginalRate: sim.marginalRate,
      calculatedTax: sim.calculatedTax,
      wageCredit: sim.wageCredit,
      wageLimit: sim.wageLimit,
      pensionBase: sim.pensionBase,
      pensionRoom: sim.pensionRoom,
      pensionRate: sim.pensionRate,
      pensionCredit: sim.pensionCredit,
      rent: sim.rent,
      childCredit: sim.childCredit,
      standardCredit: sim.standardCredit,
      creditTotal: sim.creditTotal,
      creditApplied: sim.creditApplied,
      determinedTax: sim.determinedTax,
      localDetermined: sim.localDetermined,
      effectiveRate: sim.effectiveRate,

      baseDeterminedTax: base.determinedTax,
      withheld: withheld,
      withheldEstimated: !manual,
      taxDiff: taxDiff,
      localDiff: localDiff,
      refundTotal: taxDiff + localDiff,
      refund: taxDiff >= 0
    };
  }

  return {
    YEAR: YEAR,
    LOCAL_RATE: LOCAL_RATE,
    TAX_BRACKETS: TAX_BRACKETS,
    SOCIAL: SOCIAL,
    CARD: CARD,
    PENSION: PENSION,
    RENT: RENT,
    SAVINGS: SAVINGS,
    PERSONAL_UNIT: PERSONAL_UNIT,
    STANDARD_CREDIT: STANDARD_CREDIT,
    earnedIncomeDeduction: earnedIncomeDeduction,
    bracketOf: bracketOf,
    taxOn: taxOn,
    marginalRate: marginalRate,
    wageCreditLimit: wageCreditLimit,
    wageTaxCredit: wageTaxCredit,
    socialInsurance: socialInsurance,
    cardBaseLimit: cardBaseLimit,
    cardDeduction: cardDeduction,
    pensionBase: pensionBase,
    pensionRate: pensionRate,
    rentCredit: rentCredit,
    savingsDeduction: savingsDeduction,
    childCredit: childCredit,
    simulate: simulate,
    evaluate: evaluate,
    rateToText: rateToText
  };
});
