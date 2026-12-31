/**
 * core.js — 2027년 연봉 실수령액·이직 비교 계산 (순수 함수, 의존성 없음)
 *
 * 기준일 2026-12-31. 2027년 요율 기준입니다(2027.1.1 적용).
 *  - 국민연금 10%(근로자 5.0%, 국민연금법 부칙 법률 제20903호), 기준소득월액 41만~659만 원 (2026.7~2027.6)
 *  - 건강보험 7.19% 동결(근로자 3.595%), 장기요양 0.9994%(건강보험료의 13.90%, 국민건강보험공단 2027년도 보험료율 안내)
 *  - 고용보험 실업급여 총 2.0%(근로자·사업주 각 1.0%, 고용산재보험료징수법 시행령 대통령령 제37053호 2026-12-31 공포·2027-01-01 시행)
 *  - 건강보험료 상한 본인 4,715,790원·하한 본인 10,080원(보건복지부 고시 제2026-280호, 2027-01-01 시행)
 *  - 소득세: 근로소득공제 + 기본공제 + 연금보험료공제(국민연금) + 근로소득세액공제.
 *    건강·장기요양·고용보험료 특별소득공제(소득세법 제52조)와 표준세액공제 13만원
 *    (제59조의4 제9항)은 택일이라 둘 중 세액이 적은 쪽만 적용합니다.
 *  - 비과세 식대 월 20만 원(소득세법 제12조 제3호 러목)
 *
 * 월 원천징수액은 연간 세액을 12로 나눈 추정치입니다. 실제 회사 원천징수는
 * 근로소득 간이세액표(선택 비율 80·100·120%)를 따르므로 급여명세서와 차이가 날 수 있습니다.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SalaryCore = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var YEAR = 2027;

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

  var SOCIAL = {
    pensionRate: 0.05,
    pensionMonthMin: 410000,
    pensionMonthMax: 6590000,
    healthRate: 0.03595,
    healthMonthMax: 4715790, // 2027년 보험료 상한 총 9,431,580원의 절반 (보건복지부 고시 제2026-280호)
    healthMonthMin: 10080, // 2027년 보험료 하한 총 20,160원의 절반 (유지)
    ltcRatio: 0.139, // 노인장기요양보험법 제9조: 건강보험료율 대비 비율을 소수점 이하 다섯째자리에서 반올림 → 0.9994 ÷ 7.19 = 0.1390
    employmentRate: 0.01 // 총 2.0%의 근로자 몫 (대통령령 제37053호)
  };

  var MEAL_CAP = 200000;
  var PERSONAL_UNIT = 1500000;
  var STANDARD_CREDIT = 130000;
  var LOCAL_RATE = 0.1;

  function num(v) {
    var n = Number(v);
    return isFinite(n) && n > 0 ? n : 0;
  }

  function clampInt(v, min, max) {
    var n = Math.floor(Number(v) || 0);
    return Math.min(max, Math.max(min, n));
  }

  /* 부동소수점 오차로 정수 경계에서 1원/10원 모자라게 절사되는 것을 방지
   * (예: 3133333 * 0.01 = 31333.329999999998 → 고용보험 31,330원 절사 오차) */
  function floorInt(v) {
    return Math.floor(v + 1e-6);
  }

  function floor10(v) {
    return Math.floor(v / 10 + 1e-7) * 10;
  }

  function earnedIncomeDeduction(gross) {
    var g = num(gross);
    var d;
    if (g <= 5000000) d = g * 0.7;
    else if (g <= 15000000) d = 3500000 + (g - 5000000) * 0.4;
    else if (g <= 45000000) d = 7500000 + (g - 15000000) * 0.15;
    else if (g <= 100000000) d = 12000000 + (g - 45000000) * 0.05;
    else d = 14750000 + (g - 100000000) * 0.02;
    return floorInt(Math.min(d, 20000000, g));
  }

  function bracketOf(base) {
    var t = num(base);
    for (var i = 0; i < TAX_BRACKETS.length; i++) {
      if (t <= TAX_BRACKETS[i].upTo) return TAX_BRACKETS[i];
    }
    return TAX_BRACKETS[TAX_BRACKETS.length - 1];
  }

  function taxOn(base) {
    var t = Math.max(0, num(base));
    var b = bracketOf(t);
    return Math.max(0, floorInt(t * b.rate - b.progressive));
  }

  function marginalRate(base) {
    return bracketOf(base).rate;
  }

  function wageCreditLimit(gross) {
    var g = num(gross);
    var limit;
    if (g <= 33000000) limit = 740000;
    else if (g <= 70000000) limit = Math.max(660000, 740000 - (g - 33000000) * 0.008);
    else if (g <= 120000000) limit = Math.max(500000, 660000 - (g - 70000000) * 0.5);
    else limit = Math.max(200000, 500000 - (g - 120000000) * 0.5);
    return floorInt(limit);
  }

  function wageTaxCredit(calculatedTax, gross) {
    var t = num(calculatedTax);
    var calc = t <= 1300000 ? t * 0.55 : 715000 + (t - 1300000) * 0.3;
    return floorInt(Math.min(calc, wageCreditLimit(gross)));
  }

  /* 월 급여에서 근로자 부담 4대보험료
   * 법정 끝수는 10원 미만 절사다(국민연금법 제117조·국민건강보험법 제107조 → 국고금 관리법 제47조 제1항).
   * 국민연금·건강보험·장기요양·고용보험 모두 10원 미만을 버려 4대보험료 계산기(social-insurance.html)와 맞춘다. */
  function monthlyInsurance(taxableMonthly) {
    var base = num(taxableMonthly);
    var pensionBase = base > 0 ? Math.min(Math.max(base, SOCIAL.pensionMonthMin), SOCIAL.pensionMonthMax) : 0;
    var pension = floor10(pensionBase * SOCIAL.pensionRate);
    var healthRaw = base > 0
      ? Math.max(SOCIAL.healthMonthMin, Math.min(base * SOCIAL.healthRate, SOCIAL.healthMonthMax))
      : 0;
    var health = floor10(healthRaw);
    var ltc = floor10(health * SOCIAL.ltcRatio);
    var employment = floor10(base * SOCIAL.employmentRate);
    return {
      pension: pension,
      health: health,
      ltc: ltc,
      employment: employment,
      total: pension + health + ltc + employment
    };
  }

  /* 연간 소득세(소득세만) — 기본공제·연금보험료공제·근로소득세액공제 반영.
   * 건강·장기요양·고용보험료 특별소득공제(제52조)와 표준세액공제 13만원
   * (제59조의4 제9항)은 함께 받을 수 없어(택일), 두 방식 중 세액이 적은 쪽을 씁니다.
   * 국민연금 연금보험료공제(제51조의3)는 어느 쪽이든 적용됩니다. */
  function annualIncomeTax(annualGross, dependents, insurance) {
    var gross = num(annualGross);
    if (gross <= 0) {
      return { earnedDeduction: 0, taxBase: 0, calculatedTax: 0, wageCredit: 0, standardCredit: 0, tax: 0 };
    }
    var earnedDeduction = earnedIncomeDeduction(gross);
    var earnedIncome = gross - earnedDeduction;
    var personal = clampInt(dependents, 1, 11) * PERSONAL_UNIT;
    var pensionDed = insurance ? insurance.pension * 12 : 0;
    var specialDed = insurance ? (insurance.health + insurance.ltc + insurance.employment) * 12 : 0;
    function branch(insuranceDeduction, standardCredit, mode) {
      var deductions = personal + insuranceDeduction;
      if (deductions > earnedIncome) deductions = earnedIncome;
      var taxBase = Math.max(0, earnedIncome - deductions);
      var calculatedTax = taxOn(taxBase);
      var wageCredit = wageTaxCredit(calculatedTax, gross);
      return {
        earnedDeduction: earnedDeduction,
        personal: personal,
        insuranceDeduction: insuranceDeduction,
        taxBase: taxBase,
        calculatedTax: calculatedTax,
        wageCredit: wageCredit,
        standardCredit: standardCredit,
        deductionMode: mode,
        tax: Math.max(0, calculatedTax - wageCredit - standardCredit)
      };
    }
    var special = branch(pensionDed + specialDed, 0, 'special');
    var standard = branch(pensionDed, STANDARD_CREDIT, 'standard');
    return special.tax <= standard.tax ? special : standard;
  }

  /**
   * 연봉 → 월 실수령액
   * @param {object} input { salary: 연봉(원), dependents: 부양가족 수(본인 포함), meal: 식대 비과세 적용 }
   */
  function calc(input) {
    input = input || {};
    var salary = Math.max(0, Math.round(num(input.salary)));
    var dependents = clampInt(input.dependents === undefined ? 1 : input.dependents, 1, 11);
    var useMeal = input.meal !== false;

    var monthlyGross = floorInt(salary / 12);
    var mealExempt = useMeal ? Math.min(MEAL_CAP, monthlyGross) : 0;
    var taxableMonthly = Math.max(0, monthlyGross - mealExempt);
    var annualGross = taxableMonthly * 12;

    var insurance = monthlyInsurance(taxableMonthly);
    var taxInfo = annualIncomeTax(annualGross, dependents, insurance);

    var incomeTax = floor10(taxInfo.tax / 12);
    var localTax = floor10(incomeTax * LOCAL_RATE);

    var taxTotal = incomeTax + localTax;
    var netMonthly = monthlyGross - insurance.total - taxTotal;

    var bracket = bracketOf(taxInfo.taxBase);
    var nextBracket = null;
    for (var i = 0; i < TAX_BRACKETS.length; i++) {
      if (TAX_BRACKETS[i].upTo > taxInfo.taxBase) {
        nextBracket = {
          rate: TAX_BRACKETS[i].rate,
          upTo: TAX_BRACKETS[i].upTo,
          remaining: TAX_BRACKETS[i].upTo - taxInfo.taxBase
        };
        break;
      }
    }

    return {
      salary: salary,
      monthlyGross: monthlyGross,
      mealExempt: mealExempt,
      useMeal: useMeal,
      taxableMonthly: taxableMonthly,
      annualGross: annualGross,
      dependents: dependents,

      pension: insurance.pension,
      health: insurance.health,
      ltc: insurance.ltc,
      employment: insurance.employment,
      insuranceTotal: insurance.total,

      incomeTax: incomeTax,
      localTax: localTax,
      taxTotal: taxTotal,

      netMonthly: netMonthly,
      netAnnual: netMonthly * 12,
      annualTakeHomeRate: monthlyGross > 0 ? netMonthly / monthlyGross : 0,
      deductionRate: monthlyGross > 0 ? (monthlyGross - netMonthly) / monthlyGross : 0,
      monthlyDeduction: monthlyGross - netMonthly,

      taxBase: taxInfo.taxBase,
      calculatedTax: taxInfo.calculatedTax,
      wageCredit: taxInfo.wageCredit,
      standardCredit: taxInfo.standardCredit,
      deductionMode: taxInfo.deductionMode,
      earnedDeduction: taxInfo.earnedDeduction,
      marginalRate: bracket.rate,
      bracketUpTo: bracket.upTo,
      nextBracket: nextBracket
    };
  }

  /** 두 연봉 비교 */
  function compare(currentSalary, offerSalary, options) {
    options = options || {};
    var base = { dependents: options.dependents, meal: options.meal };
    var current = calc(Object.assign({}, base, { salary: currentSalary }));
    var offer = calc(Object.assign({}, base, { salary: offerSalary }));
    return {
      current: current,
      offer: offer,
      diff: {
        salary: offer.salary - current.salary,
        monthlyGross: offer.monthlyGross - current.monthlyGross,
        insurance: offer.insuranceTotal - current.insuranceTotal,
        tax: offer.taxTotal - current.taxTotal,
        incomeTax: offer.incomeTax - current.incomeTax,
        netMonthly: offer.netMonthly - current.netMonthly,
        netAnnual: offer.netAnnual - current.netAnnual,
        takeHomeShare: offer.salary > current.salary ? (offer.netMonthly - current.netMonthly) / ((offer.salary - current.salary) / 12) : 0,
        rateFrom: current.marginalRate,
        rateTo: offer.marginalRate
      }
    };
  }

  return {
    YEAR: YEAR,
    TAX_BRACKETS: TAX_BRACKETS,
    SOCIAL: SOCIAL,
    MEAL_CAP: MEAL_CAP,
    LOCAL_RATE: LOCAL_RATE,
    earnedIncomeDeduction: earnedIncomeDeduction,
    bracketOf: bracketOf,
    taxOn: taxOn,
    marginalRate: marginalRate,
    wageCreditLimit: wageCreditLimit,
    wageTaxCredit: wageTaxCredit,
    monthlyInsurance: monthlyInsurance,
    annualIncomeTax: annualIncomeTax,
    calc: calc,
    compare: compare
  };
});
