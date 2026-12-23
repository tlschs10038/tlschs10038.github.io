/**
 * edge.test.js — 생활 계산기 경계값·극단값 방어 테스트.
 *   node tests/edge.test.js
 * 0원, 음수, 아주 큰 수, NaN/Infinity, 구간 경계(>=/<)에서 결과가 NaN·Infinity 없이
 * 유한한 값으로 떨어지는지 확인한다. 외부 패키지 없이 assert 만 쓴다.
 */
const assert = require('node:assert');
const C = require('../assets/js/core.js');

let pass = 0;
const ok = (name, cond) => {
  if (!cond) { console.error(`✗ ${name}`); assert.ok(cond, name); }
  pass++;
};
const finiteDeep = (name, obj) => {
  const bad = [];
  (function walk(v, path) {
    if (typeof v === 'number' && !Number.isFinite(v)) bad.push(path + '=' + v);
    else if (v && typeof v === 'object') for (const k of Object.keys(v)) walk(v[k], path + '.' + k);
  })(obj, name);
  ok(`${name}: 모든 수치 유한(JSON 직렬화 가능)`, bad.length === 0 || (() => { console.error(bad.join('\n')); return false; })());
  ok(`${name}: NaN/Infinity 문자열 없음`, !/NaN|Infinity/.test(JSON.stringify(obj)));
};

/* ---------- salary (연봉·월급 실수령액) ---------- */
{
  const zero = C.salary({ gross: 0 });
  ok('salary 0원 → 실수령 0', zero.net === 0 && zero.totalDeduction === 0);
  finiteDeep('salary 0원', zero);

  const neg = C.salary({ gross: -5000000, dependents: -3, meal: -100 });
  ok('salary 음수 → 0으로 보정', neg.gross === 0 && neg.net === 0 && neg.net >= 0);
  finiteDeep('salary 음수', neg);

  const nan = C.salary({ gross: NaN, dependents: NaN, meal: NaN });
  ok('salary NaN → 0원 처리', nan.gross === 0 && nan.net === 0);
  finiteDeep('salary NaN', nan);

  const inf = C.salary({ gross: Infinity });
  ok('salary Infinity → 0원 처리', inf.gross === 0 && inf.net === 0);
  finiteDeep('salary Infinity', inf);

  const str = C.salary({ gross: '3,500,000', dependents: '2', meal: '200,000' });
  const numCase = C.salary({ gross: 3500000, dependents: 2, meal: 200000 });
  ok('salary 콤마 문자열 = 숫자', str.net === numCase.net);

  const mealOver = C.salary({ gross: 3000000, meal: 999999 });
  ok('salary 식대 비과세 20만원 상한', mealOver.mealExempt === 200000);

  const mealAll = C.salary({ gross: 100000, meal: 200000 });
  ok('salary 식대가 급여보다 커도 과세소득 0', mealAll.taxable === 0 && mealAll.net === 100000);
  finiteDeep('salary 식대>급여', mealAll);

  const huge = C.salary({ gross: 1e12, dependents: 1, meal: 0 });
  finiteDeep('salary 월 1조', huge);
  ok('salary 월 1조 → 국민연금 상한 고정', huge.insurance.pension === Math.floor(6590000 * 0.0475 / 10 + 1e-9) * 10);
  ok('salary 실수령 ≤ 세전', huge.net <= huge.gross && huge.net > 0);
  ok('salary deduction = 보험 + 세금', huge.totalDeduction === huge.insurance.total + huge.tax.totalMonthly);
  ok('salary netAnnual = net × 12', huge.netAnnual === huge.net * 12);

  const dep0 = C.salary({ gross: 3000000, dependents: 0 });
  ok('salary 부양가족 0 → 본인 1명으로 보정', dep0.tax.base === C.salary({ gross: 3000000, dependents: 1 }).tax.base);

  const small = C.salary({ gross: 100 });
  finiteDeep('salary 월 100원', small);
  ok('salary 월 100원 → 실수령 0 미만 없음', small.net >= 0);
}

/* ---------- fourInsurance (4대보험) ---------- */
{
  const z = C.fourInsurance(0);
  ok('fourInsurance 0원 → 전부 0', z.pension === 0 && z.health === 0 && z.ltc === 0 && z.employment === 0 && z.total === 0);
  const n = C.fourInsurance(NaN);
  ok('fourInsurance NaN → 전부 0', n.total === 0);
  const i = C.fourInsurance(Infinity);
  ok('fourInsurance Infinity → 전부 0', i.total === 0);
  const neg = C.fourInsurance(-1000000);
  ok('fourInsurance 음수 → 전부 0', neg.total === 0);
  const low = C.fourInsurance(100000);
  ok('fourInsurance 최저 기준소득월액 410,000 적용', low.pension === 19470);
  const high = C.fourInsurance(1e9);
  ok('fourInsurance 국민연금 기준소득월액 상한 6,590,000', high.pension === 313020 && Number.isFinite(high.total));
  const st = C.fourInsurance('2,500,000');
  ok('fourInsurance 콤마 문자열 허용', st.pension > 0 && Number.isFinite(st.total));
}

/* ---------- earnedIncomeDeduction / basicTax / wageTaxCredit ---------- */
{
  ok('earnedIncomeDeduction 0 → 0', C.earnedIncomeDeduction(0) === 0);
  ok('earnedIncomeDeduction 음수 → 0', C.earnedIncomeDeduction(-100) === 0);
  ok('earnedIncomeDeduction 5천만원 구간값(1,225만원)', C.earnedIncomeDeduction(50000000) === 12250000);
  ok('earnedIncomeDeduction 4,500만원 경계 연속', Math.abs(C.earnedIncomeDeduction(45000000) - (7500000 + 30000000 * 0.15)) < 1e-6
    && Math.abs(C.earnedIncomeDeduction(45000001) - C.earnedIncomeDeduction(45000000)) < 1);
  ok('earnedIncomeDeduction 상한 2천만원', C.earnedIncomeDeduction(1e12) === 20000000);
  ok('earnedIncomeDeduction Infinity → 상한', C.earnedIncomeDeduction(Infinity) === 20000000);

  ok('basicTax 0 → 0', C.basicTax(0) === 0);
  ok('basicTax 음수 → 0', C.basicTax(-500) === 0);
  const t14 = C.basicTax(14000000), t14p = C.basicTax(14000001);
  ok('basicTax 1,400만원 구간 경계 연속', Math.abs(t14 - 840000) < 1e-6 && Math.abs(t14p - t14) < 1);
  const t50 = C.basicTax(50000000), t50p = C.basicTax(50000001);
  ok('basicTax 5,000만원 구간 경계 연속', Math.abs(t50 - 6240000) < 1e-6 && Math.abs(t50p - t50) < 1);

  ok('wageTaxCredit 0 → 0', C.wageTaxCredit(0, 30000000) === 0);
  ok('wageTaxCredit 상한(3,300만 이하 74만)', C.wageTaxCredit(1e9, 30000000) === 740000);
  ok('wageTaxCredit 상한(1.2억 초과 20만)', C.wageTaxCredit(1e9, 200000000) === 200000);
  ok('wageTaxCredit 음수 세액 → 0', C.wageTaxCredit(-100, 30000000) === 0);
}

/* ---------- loan (대출) ---------- */
{
  const z = C.loan({ principal: 0, annualRate: 0, months: 0 });
  ok('loan 0원/0개월 → 1개월 0원', z.months === 1 && z.totalPayment === 0 && z.monthlyFirst === 0);
  finiteDeep('loan 0원', z);

  const neg = C.loan({ principal: -1000000, annualRate: -5, months: -12 });
  ok('loan 음수 → 0으로 보정', neg.principal === 0 && neg.months === 1 && neg.totalPayment === 0);
  finiteDeep('loan 음수', neg);

  const nan = C.loan({ principal: NaN, annualRate: NaN, months: NaN });
  ok('loan NaN → 0원 1개월', nan.principal === 0 && nan.months === 1 && nan.totalPayment === 0);

  const r0 = C.loan({ principal: 10000000, annualRate: 0, months: 12 });
  ok('loan 금리 0% → 총이자 0, 총납입=원금', r0.totalInterest === 0 && Math.abs(r0.totalPayment - 10000000) < 1e-6);
  ok('loan 금리 0% → 월납입 = 원금/개월', Math.abs(r0.monthlyFirst - 10000000 / 12) < 1e-6);

  const m1 = C.loan({ principal: 1000000, annualRate: 12, months: 1 });
  ok('loan 1개월 → 첫 달=마지막 달=원리금', Math.abs(m1.monthlyFirst - m1.monthlyLast) < 1e-6 && Math.abs(m1.totalInterest - 10000) < 1e-6);

  for (const type of ['equal', 'principal', 'bullet']) {
    const r = C.loan({ principal: 1200000, annualRate: 12, months: 3, type });
    ok(`loan ${type}: 총납입 = 원금 + 총이자`, Math.abs(r.totalPayment - (1200000 + r.totalInterest)) < 1e-6);
    ok(`loan ${type}: 스케줄 잔액 음수 없음`, r.schedule.every(s => s.balance >= 0));
    finiteDeep(`loan ${type} 3개월`, r);
  }

  const huge = C.loan({ principal: 1e15, annualRate: 20, months: 360 });
  finiteDeep('loan 원금 1,000조 360개월', huge);
  ok('loan 큰 원금 → 총납입 ≥ 원금', huge.totalPayment >= huge.principal);

  const long = C.loan({ principal: 10000000, annualRate: 4.5, months: 601 });
  ok('loan 601개월 → 50년(600개월) 상한, 스케줄 50년차까지', long.months === 600 && long.clamped === true && long.schedule.length === 50 && long.schedule[49].year === 50);

  const str = C.loan({ principal: '5,000,000', annualRate: '4.5', months: '24' });
  ok('loan 콤마 문자열 허용', str.principal === 5000000 && str.months === 24 && Number.isFinite(str.totalPayment));
}

/* ---------- severance / severanceTax (퇴직금) ---------- */
{
  const bad1 = C.severance({ start: '2026-02-30', end: '2026-12-21', monthlySalary: 3000000 });
  ok('severance 없는 날짜(2/30) → 무효', bad1.valid === false);
  const bad2 = C.severance({ start: '2026-12-21', end: '2026-01-01', monthlySalary: 3000000 });
  ok('severance 퇴사일<입사일 → 무효', bad2.valid === false);
  const bad3 = C.severance({ start: '2024-02-29', end: '2025-02-28', monthlySalary: 3000000 });
  ok('severance 윤년 2/29 입사 허용', bad3.valid === true);

  const d364 = C.severance({ start: '2025-12-23', end: '2026-12-21', monthlySalary: 3000000 });
  ok('severance 364일 → 1년 미만 지급 0', d364.days === 364 && d364.eligible === false && d364.pay === 0);
  const d365 = C.severance({ start: '2025-12-22', end: '2026-12-21', monthlySalary: 3000000 });
  ok('severance 365일 → 지급 대상', d365.days === 365 && d365.eligible === true && d365.pay > 0);
  finiteDeep('severance 365일', d365);

  const z = C.severance({ start: '2020-01-01', end: '2026-12-21', monthlySalary: 0 });
  ok('severance 월급 0원 → 지급 0, 세금 0', z.valid && z.pay === 0 && z.tax === 0 && z.net === 0);
  const n = C.severance({ start: '2020-01-01', end: '2026-12-21', monthlySalary: NaN, annualBonus: NaN });
  ok('severance 월급 NaN → 0원 처리', n.valid && n.pay === 0 && n.net === 0);
  const huge = C.severance({ start: '1990-01-01', end: '2026-12-21', monthlySalary: 1e10 });
  finiteDeep('severance 월급 100억', huge);
  ok('severance 세후 ≤ 세전', huge.net <= huge.pay && huge.net > 0);

  ok('severanceTax 0원 → 세금 0', C.severanceTax(0, 5).incomeTax === 0);
  ok('severanceTax 근속 0년 → 세금 0(NaN 금지)', C.severanceTax(10000000, 0).incomeTax === 0);
  finiteDeep('severanceTax 0년', C.severanceTax(10000000, 0));
  const st = C.severanceTax(100000000, 20);
  ok('severanceTax 환산급여공제 ≤ 환산급여', st.convertedDeduction <= st.converted + 1e-6 && st.base >= 0);
  finiteDeep('severanceTax 1억 20년', st);
  ok('severanceTax 큰 금액 유한', Number.isFinite(C.severanceTax(1e15, 40).incomeTax));
}

/* ---------- savings (예금·적금) ---------- */
{
  const z = C.savings({ amount: 0, months: 0, annualRate: 0 });
  ok('savings 0원/0개월 → 1개월 0원', z.months === 1 && z.maturity === 0 && z.effectiveYield === 0);
  finiteDeep('savings 0원', z);

  for (const product of ['deposit', 'installment']) {
    for (const compound of [false, true]) {
      const r = C.savings({ product, amount: 100000, months: 12, annualRate: 0, compound });
      ok(`savings ${product} ${compound ? '복리' : '단리'} 금리 0% → 이자 0`, r.interest === 0 && r.tax === 0 && r.maturity === r.principal);
    }
  }
  const inst = C.savings({ product: 'installment', amount: 500000, months: 24, annualRate: 3.5 });
  ok('savings 적금 원금 = 월납입 × 개월', inst.principal === 12000000);
  const nonTax = C.savings({ amount: 10000000, months: 12, annualRate: 3.5, taxable: false });
  ok('savings 비과세 → 세금 0', nonTax.tax === 0 && nonTax.maturity === nonTax.principal + nonTax.interest);
  finiteDeep('savings 큰 금액', C.savings({ amount: 1e15, months: 12, annualRate: 5, compound: true }));
  const nan = C.savings({ amount: NaN, months: NaN, annualRate: NaN });
  ok('savings NaN → 0원 처리', nan.maturity === 0);
  const neg = C.savings({ product: 'installment', amount: -100, months: -5, annualRate: -3 });
  ok('savings 음수 → 0원/1개월', neg.principal === 0 && neg.months === 1 && neg.maturity === 0);
}

/* ---------- hourly (시급·주휴수당) ---------- */
{
  const z = C.hourly({ wage: 0, weeklyHours: 0 });
  ok('hourly 0원/0시간 → 전부 0, 최저임금 경고 없음', z.monthlyPay === 0 && z.eligible === false && z.belowMinimum === false);
  const n = C.hourly({ wage: NaN, weeklyHours: NaN });
  ok('hourly NaN → 0 처리', n.monthlyPay === 0 && n.weeklyHours === 0);
  const m149 = C.hourly({ wage: 10320, weeklyHours: 14.9 });
  ok('hourly 14.9시간 → 주휴수당 없음', m149.eligible === false && m149.holidayHours === 0);
  const m15 = C.hourly({ wage: 10320, weeklyHours: 15 });
  ok('hourly 15시간 경계 → 주휴수당 3시간', m15.eligible === true && Math.abs(m15.holidayHours - 3) < 1e-9);
  const over = C.hourly({ wage: 10320, weeklyHours: 100 });
  ok('hourly 주 52시간 상한', over.weeklyHours === 52 && Math.abs(over.holidayHours - 8) < 1e-9);
  const neg = C.hourly({ wage: -10000, weeklyHours: -5 });
  ok('hourly 음수 → 0 처리', neg.wage === 0 && neg.weeklyHours === 0 && neg.monthlyPay === 0);
  ok('hourly 2026 최저임금(10,320) → 2027 최저임금 경고', C.hourly({ wage: 10320, weeklyHours: 40 }).belowMinimum === true);
  const full = C.hourly({ wage: 10700, weeklyHours: 40 });
  ok('hourly 주 40시간 → 월 209시간', full.monthlyHours === 209 && full.monthlyPay === 10700 * 209);
}

/* ---------- unemployment (실업급여) ---------- */
{
  const zero = C.unemployment({ monthlyWage: 0, dailyHours: 8, age: 30, insuredYears: 3 });
  ok('unemployment 월급 0원 → 평균임금 0(화면에서는 —)', zero.dailyAvg === 0 && zero.sixty === 0);
  finiteDeep('unemployment 0원', zero);
  const n = C.unemployment({ monthlyWage: NaN, dailyHours: NaN, age: NaN, insuredYears: NaN });
  ok('unemployment NaN → 기본값(8시간, 30세, 0년) 안전', n.hours === 8 && n.age === 30 && n.insuredYears === 0);
  const inf = C.unemployment({ monthlyWage: Infinity });
  ok('unemployment Infinity → 0원 처리', inf.monthlyWage === 0);

  ok('unemployment 상한 68,100원', C.unemployment({ monthlyWage: 1e12 }).dailyBenefit === 68100);
  ok('unemployment 하한 66,048원(8시간)', C.unemployment({ monthlyWage: 1000000 }).dailyBenefit === 66048);
  ok('unemployment 4시간 하한 33,024원', C.unemployment({ monthlyWage: 1000000, dailyHours: 4 }).floor === 33024);
  ok('unemployment 0시간 입력 → 기본 8시간으로 보정', C.unemployment({ monthlyWage: 1000000, dailyHours: 0 }).hours === 8);

  const b = (years, age) => C.unemployment({ monthlyWage: 3000000, age, insuredYears: years }).benefitDays;
  ok('unemployment 소정급여일수 1년 미만 120일', b(0.9, 30) === 120 && b(0.9, 55) === 120);
  ok('unemployment 1~3년 50세 경계', b(1, 49) === 150 && b(1, 50) === 180 && b(2.99, 50) === 180);
  ok('unemployment 3년 경계', b(3, 49) === 180 && b(3, 50) === 210);
  ok('unemployment 5년 경계', b(5, 49) === 210 && b(5, 50) === 240);
  ok('unemployment 10년 경계', b(10, 49) === 240 && b(10, 50) === 270);
}

/* ---------- rentConversion (전월세 전환) ---------- */
{
  const z = C.rentConversion({ deposit: 0, keepDeposit: 0, monthlyRent: 0, rate: 0 });
  ok('rentConversion 0/0 → 0, Infinity 없음', z.convertedMonthly === 0 && z.convertedDeposit === 0 && z.overCap === false);
  finiteDeep('rentConversion 0', z);

  const nan = C.rentConversion({ deposit: NaN, keepDeposit: NaN, monthlyRent: NaN, rate: NaN });
  ok('rentConversion NaN → 0 처리', nan.deposit === 0 && nan.rate === 0 && nan.convertedMonthly === 0);

  const neg = C.rentConversion({ deposit: -1e8, keepDeposit: -1, monthlyRent: -50, rate: -3 });
  ok('rentConversion 음수 → 0 처리', neg.deposit === 0 && neg.rate === 0 && neg.gap === 0);
  finiteDeep('rentConversion 음수', neg);

  const keepOver = C.rentConversion({ deposit: 1e8, keepDeposit: 2e8, monthlyRent: 0, rate: 5 });
  ok('rentConversion 남길 보증금>전세 → 차액 0', keepOver.gap === 0 && keepOver.convertedMonthly === 0);

  ok('rentConversion 법정 상한 5.25%', C.rentConversion({ deposit: 1e8, rate: 5.25 }).legalCap === 5.25
    && C.rentConversion({ deposit: 1e8, rate: 5.25 }).overCap === false
    && C.rentConversion({ deposit: 1e8, rate: 5.26 }).overCap === true);

  const rate0 = C.rentConversion({ deposit: 1e8, keepDeposit: 0, monthlyRent: 500000, rate: 0 });
  ok('rentConversion 전환율 0% → 월세→전세 Infinity 없음', rate0.convertedDeposit === 0);
  finiteDeep('rentConversion 전환율 0', rate0);
}

/* ---------- brokerage (중개보수) ---------- */
{
  const z = C.brokerage({ kind: 'sale', price: 0 });
  ok('brokerage 0원 → 수수료 0', z.fee === 0 && z.vat === 0 && z.total === 0);
  const nan = C.brokerage({ kind: 'lease', deposit: NaN, monthlyRent: NaN });
  ok('brokerage NaN → 0원 처리', nan.amount === 0 && nan.fee === 0);
  const neg = C.brokerage({ kind: 'sale', price: -5e8 });
  ok('brokerage 음수 → 0원 처리', neg.amount === 0 && neg.fee === 0);

  const e50 = C.brokerage({ kind: 'sale', price: 50000000 });
  const b50 = C.brokerage({ kind: 'sale', price: 49999999 });
  ok('brokerage 매매 5,000만원 경계: 이상 0.5%, 미만 0.6%(한도 25만)', e50.ratePct === 0.5 && b50.ratePct === 0.6 && b50.fee === 250000);
  const e200 = C.brokerage({ kind: 'sale', price: 200000000 });
  const b200 = C.brokerage({ kind: 'sale', price: 199999999 });
  ok('brokerage 매매 2억원 경계: 이상 0.4%', e200.ratePct === 0.4 && b200.ratePct === 0.5 && b200.fee === 800000);
  const e900 = C.brokerage({ kind: 'sale', price: 900000000 });
  ok('brokerage 매매 9억원 경계: 이상 0.5%', e900.ratePct === 0.5 && e900.fee === 4500000);
  const e12 = C.brokerage({ kind: 'sale', price: 1200000000 });
  ok('brokerage 매매 12억원 경계: 이상 0.6%', e12.ratePct === 0.6);
  const e15 = C.brokerage({ kind: 'sale', price: 1500000000 });
  ok('brokerage 매매 15억원 경계: 이상 0.7%', Math.abs(e15.ratePct - 0.7) < 1e-9 && C.format.percent(e15.ratePct, 2) === '0.7%');

  ok('brokerage 부가세 제외 옵션', C.brokerage({ kind: 'sale', price: 5e8, vat: false }).vat === 0);
  ok('brokerage 협의 요율 0 이하 → 상한요율 유지', C.brokerage({ kind: 'sale', price: 5e8, rateOverride: 0 }).ratePct === 0.4);
  ok('brokerage 큰 거래금액 유한', Number.isFinite(C.brokerage({ kind: 'sale', price: 1e15 }).fee));
}


/* ---------- unemployment (실업급여 · 8시간 미만 상한/하한) ---------- */
{
  /* 2026년 1월 1일 이후 이직자: 상한 68,100원(고정), 하한 최저임금 10,320원 × 시간 × 80% */
  const low = C.unemployment({ monthlyWage: 3000000, dailyHours: 8, age: 30, insuredYears: 3 });
  ok('unemployment 8시간 하한 66,048원', low.floor === 66048 && low.dailyBenefit === 66048 && low.basis === '하한액');
  ok('unemployment 8시간 상한 68,100원', low.cap === 68100);
  ok('unemployment 8시간 월 400만 → 상한액', C.unemployment({ monthlyWage: 4000000, dailyHours: 8 }).dailyBenefit === 68100);

  const h4floor = C.unemployment({ monthlyWage: 1200000, dailyHours: 4, age: 30, insuredYears: 1 });
  ok('unemployment 4시간 하한 33,024원(비례)', h4floor.floor === 33024 && h4floor.dailyBenefit === 33024);
  const h4cap = C.unemployment({ monthlyWage: 5000000, dailyHours: 4, age: 30, insuredYears: 1 });
  ok('unemployment 4시간 상한은 68,100원 고정(비례하지 않음)', h4cap.cap === 68100 && h4cap.dailyBenefit === 68100 && h4cap.basis === '상한액');
  ok('unemployment 4시간 60% > 상한이면 상한 68,100', h4cap.sixty > 68100);
  ok('unemployment 1시간 하한 8,256원', C.unemployment({ monthlyWage: 100000, dailyHours: 1 }).floor === 8256);
  ok('unemployment 6시간 하한 49,536원', C.unemployment({ monthlyWage: 100000, dailyHours: 6 }).floor === 49536);
  ok('unemployment 7시간 하한 57,792원', C.unemployment({ monthlyWage: 100000, dailyHours: 7 }).floor === 57792);
  ok('unemployment 7.5시간 → 올림 8시간(66,048원)', C.unemployment({ monthlyWage: 100000, dailyHours: 7.5 }).floor === 66048);
  ok('unemployment 9시간 → 8시간으로 상한(66,048원)', C.unemployment({ monthlyWage: 100000, dailyHours: 9 }).floor === 66048);
  ok('unemployment 소정근로시간 0 → 8시간으로 보정', C.unemployment({ monthlyWage: 3000000, dailyHours: 0 }).hours === 8);

  const nan = C.unemployment({ monthlyWage: NaN, dailyHours: NaN, age: NaN, insuredYears: NaN });
  ok('unemployment NaN → 0원·120일', nan.monthlyWage === 0 && nan.total === 0 && nan.benefitDays === 120);
  finiteDeep('unemployment NaN', nan);
  const neg = C.unemployment({ monthlyWage: -100, dailyHours: -4, age: -10, insuredYears: -3 });
  ok('unemployment 음수 → 유한값·음수 없음', neg.monthlyWage === 0 && neg.dailyBenefit >= 0 && neg.total >= 0);
  finiteDeep('unemployment 음수', neg);
  finiteDeep('unemployment 월 1조', C.unemployment({ monthlyWage: 1e12, dailyHours: 8, age: 55, insuredYears: 12 }));
}


/* ---------- giftTax (증여세 · 2026 상속세 및 증여세법) ---------- */
{
  const G = C.giftTax;
  /* 공제 한도: 부모→성인 자녀 5천만원 */
  const zero = G({ relation: 'ascendant', gift: 50000000 });
  ok('giftTax 부모→성인 자녀 5천만원 → 과세표준 0·세금 0', zero.taxable === 0 && zero.finalTax === 0 && zero.deduction === 50000000);
  const oneEok = G({ relation: 'ascendant', gift: 100000000 });
  ok('giftTax 부모→성인 자녀 1억: 과표 5천만·산출 500만·신고공제 3% → 485만',
    oneEok.taxable === 50000000 && oneEok.rate === 0.10 && oneEok.computed === 5000000 && oneEok.filingCredit === 150000 && oneEok.finalTax === 4850000);
  const minor = G({ relation: 'ascendant', minor: true, gift: 50000000 });
  ok('giftTax 부모→미성년 자녀: 공제 2천만·과표 3천만 → 291만', minor.deductionLimit === 20000000 && minor.taxable === 30000000 && minor.finalTax === 2910000);
  const minorZero = G({ relation: 'ascendant', minor: true, gift: 20000000 });
  ok('giftTax 미성년 2천만원까지 비과세', minorZero.taxable === 0 && minorZero.finalTax === 0);

  /* 관계별 공제 */
  ok('giftTax 배우자 6억원까지 비과세', G({ relation: 'spouse', gift: 600000000 }).finalTax === 0);
  ok('giftTax 배우자 7억원: 과표 1억 → 970만', G({ relation: 'spouse', gift: 700000000 }).finalTax === 9700000);
  ok('giftTax 직계비속 공제 5천만원', G({ relation: 'descendant', gift: 50000000 }).finalTax === 0 && G({ relation: 'descendant', gift: 100000000 }).finalTax === 4850000);
  ok('giftTax 기타친족 공제 1천만원', G({ relation: 'relative', gift: 10000000 }).finalTax === 0 && G({ relation: 'relative', gift: 100000000 }).finalTax === 8730000);
  ok('giftTax 그 외(공제 없음) 1억 → 과표 1억·10%·3% 공제 970만', G({ relation: 'other', gift: 100000000 }).finalTax === 9700000);

  /* 세율 구간 경계: 1억/5억/10억/30억 */
  ok('giftTax 과세표준 1억 경계 10%', G({ relation: 'other', gift: 100000000 }).finalTax === 9700000);
  const over1 = G({ relation: 'other', gift: 100000001 });
  ok('giftTax 과표 1억 초과 → 20% 구간·누진 1천만', over1.rate === 0.20 && Math.abs(over1.computed - 10000000.2) < 1e-6);
  const b5 = G({ relation: 'other', gift: 500000000 });
  ok('giftTax 과표 5억 → 20%−1천만 = 9천만', b5.rate === 0.20 && b5.computed === 90000000);
  const b10 = G({ relation: 'other', gift: 1000000000 });
  ok('giftTax 과표 10억 → 30%−6천만 = 2.4억', b10.rate === 0.30 && b10.computed === 240000000);
  const b30 = G({ relation: 'other', gift: 3000000000 });
  ok('giftTax 과표 30억 → 40%−1.6억 = 10.4억', b30.rate === 0.40 && b30.computed === 1040000000);
  const over30 = G({ relation: 'other', gift: 3000000001 });
  ok('giftTax 과표 30억 초과 → 50% 구간', over30.rate === 0.50 && Math.abs(over30.computed - 1040000000.5) < 1e-6);

  /* 10년 합산 */
  ok('giftTax 사전증여 1천만원 미만은 합산 안 함', G({ relation: 'ascendant', gift: 100000000, priorGift: 9000000 }).taxable === 50000000);
  const agg = G({ relation: 'ascendant', gift: 300000000, priorGift: 200000000 });
  ok('giftTax 사전증여 2억 합산: 과표 4.5억 → 7,760만',
    agg.giftBase === 500000000 && agg.taxable === 450000000 && agg.computed === 80000000 && agg.finalTax === 77600000);
  const used = G({ relation: 'ascendant', gift: 100000000, priorDeduction: 30000000 });
  ok('giftTax 이미 공제받은 3천만 차감 → 잔여 공제 2천만·과표 8천만 → 776만',
    used.deduction === 20000000 && used.taxable === 80000000 && used.finalTax === 7760000);
  ok('giftTax 공제 한도 초과 사용 시 잔여 공제 0', G({ relation: 'ascendant', gift: 100000000, priorDeduction: 90000000 }).deduction === 0);

  /* 혼인·출산 공제 1억 (직계존속 증여만, 증여재산공제와 별도) */
  const mar = G({ relation: 'ascendant', gift: 150000000, marriageGift: true });
  ok('giftTax 혼인 1.5억: 공제 5천만+1억 → 세금 0', mar.marriageDeduction === 100000000 && mar.taxable === 0 && mar.finalTax === 0);
  ok('giftTax 혼인 2억: 과표 5천만 → 485만', G({ relation: 'ascendant', gift: 200000000, marriageGift: true }).finalTax === 4850000);
  ok('giftTax 혼인 공제 일부 사용(6천만) → 잔여 4천만', G({ relation: 'ascendant', gift: 200000000, marriageGift: true, marriageUsed: 60000000 }).taxable === 110000000);
  ok('giftTax 직계존속 외 혼인 공제 불가', G({ relation: 'spouse', gift: 700000000, marriageGift: true }).marriageDeduction === 0);

  /* 세대생략 할증 (30% / 미성년·20억 초과 40%) */
  const skip = G({ relation: 'ascendant', gift: 300000000, skipGeneration: true });
  ok('giftTax 손자 3억: 산출 4천만 +30% = 5,200만 → 3% 공제 후 5,044만', skip.computed === 40000000 && skip.surcharge === 12000000 && skip.taxBeforeCredit === 52000000 && skip.finalTax === 50440000);
  const skipMinor = G({ relation: 'ascendant', minor: true, gift: 2500000000, skipGeneration: true });
  ok('giftTax 미성년 손자 25억 → 40% 할증', skipMinor.surchargeRate === 0.40);
  const skipMinorUnder = G({ relation: 'ascendant', minor: true, gift: 1500000000, skipGeneration: true });
  ok('giftTax 미성년 손자 15억 → 30% 할증', skipMinorUnder.surchargeRate === 0.30);
  ok('giftTax 부모 사망(대습) 시 할증 제외', G({ relation: 'ascendant', gift: 300000000, skipGeneration: true, parentDeceased: true }).surcharge === 0);
  ok('giftTax 세대생략 할증은 직계존속 증여에만 적용', G({ relation: 'descendant', gift: 300000000, skipGeneration: true }).surcharge === 0);

  /* 신고 여부 */
  ok('giftTax 기한 후 신고 → 3% 공제 없음', G({ relation: 'ascendant', gift: 100000000, filed: false }).finalTax === 5000000);
  /* 과세최저한 50만원 미만 */
  const tiny = G({ relation: 'ascendant', gift: 50400000 });
  ok('giftTax 과표 40만원 → 과세최저한으로 0원', tiny.taxable === 400000 && tiny.noTax === true && tiny.finalTax === 0);

  /* 방어 */
  const nan = G({ relation: 'unknown', gift: NaN, priorGift: NaN, priorDeduction: NaN, marriageUsed: NaN });
  ok('giftTax NaN → 0·유한값', nan.gift === 0 && nan.finalTax === 0);
  finiteDeep('giftTax NaN', nan);
  const neg = G({ relation: 'ascendant', gift: -100, priorGift: -50, priorDeduction: -10, marriageUsed: -5 });
  ok('giftTax 음수 → 0 처리', neg.gift === 0 && neg.deduction === 0 && neg.finalTax === 0);
  finiteDeep('giftTax 음수', neg);
  finiteDeep('giftTax 1조', G({ relation: 'other', gift: 1e12 }));
}

/* ---------- parseDay / format ---------- */
{
  ok('parseDay 형식 오류 → null', C.parseDay('2026-1-1') === null && C.parseDay('') === null && C.parseDay(null) === null);
  ok('parseDay 없는 날짜 → null', C.parseDay('2026-02-29') === null && C.parseDay('2026-13-01') === null && C.parseDay('2026-00-10') === null);
  ok('parseDay 윤년 2/29 → 유효', C.parseDay('2024-02-29') === Date.UTC(2024, 1, 29));

  ok('format.comma 0 → "0"', C.format.comma(0) === '0');
  ok('format.comma NaN → "0"', C.format.comma(NaN) === '0' && C.format.comma(Infinity) === '0');
  ok('format.comma 음수 구분', C.format.comma(-1234567) === '-1,234,567');
  ok('format.won 0 → "0원"', C.format.won(0) === '0원');
  ok('format.percent 0 → "0%"', C.format.percent(0) === '0%' && C.format.percent(Infinity) === '0%');
  ok('format.percent 소수점 정리', C.format.percent(5.25, 2) === '5.25%' && C.format.percent(10, 2) === '10%');
  ok('format.manwon 반올림', C.format.manwon(1234567) === '123만원');
  ok('format.manwon 100만원 미만은 소수 첫째 자리 유지', C.format.manwon(125000) === '12.5만원' && C.format.manwon(12500000) === '1,250만원');
}

console.log(`✓ 생활 계산기 경계값 테스트 ${pass}개 통과`);
