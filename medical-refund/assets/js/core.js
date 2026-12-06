/**
 * core.js — 병원비 본인부담과 실손 예상 환급금 (순수 함수).
 *
 * 기준
 *  - 건강보험 외래 본인부담률: 의원 30%, 병원 40%, 종합병원 50%, 상급종합 60%
 *  - 입원 본인부담률: 20%
 *  - 실손 1~5세대 자기부담률·통원 공제 (금융위·금감원 자료, 2026년 5월 5세대 출시)
 */

export const HOSPITALS = {
  clinic: { label: '의원', rate: 0.3 },
  hospital: { label: '병원', rate: 0.4 },
  general: { label: '종합병원', rate: 0.5 },
  tertiary: { label: '상급종합병원', rate: 0.6 },
};

/**
 * gen: 1~5
 * coveredCopay: 급여 자기부담률
 * uncoveredCopay: 비급여 자기부담률
 * coveredFixed: 외래 급여 최소 공제 (병원 등급별)
 * uncoveredFixed: 외래 비급여 최소 공제
 */
export const PLANS = {
  1: {
    label: '1세대',
    period: '2009년 9월 이전 가입',
    coveredCopay: 0,
    uncoveredCopay: 0,
    fixed: { clinic: 0, hospital: 0, general: 0, tertiary: 0 },
    uncoveredFixed: 0,
    note: '손해보험사 기준 자기부담 0%. 생명보험사 1세대는 20%입니다.',
  },
  2: {
    label: '2세대',
    period: '2009년 10월 ~ 2017년 3월 가입',
    coveredCopay: 0.1,
    uncoveredCopay: 0.2,
    fixed: { clinic: 10000, hospital: 15000, general: 15000, tertiary: 20000 },
    uncoveredFixed: 10000,
    note: '선택형Ⅱ(급여 10%·비급여 20%) 기준. 표준형·선택형Ⅰ은 20% 또는 정액 공제로 계산이 다릅니다.',
  },
  3: {
    label: '3세대',
    period: '2017년 4월 ~ 2021년 6월 가입',
    coveredCopay: 0.2,
    uncoveredCopay: 0.3,
    fixed: { clinic: 10000, hospital: 15000, general: 15000, tertiary: 20000 },
    uncoveredFixed: 20000,
    note: '표준형(급여 20%) 기준. 선택형은 급여 10%이고, 도수치료 등 3대 비급여는 별도 특약입니다.',
  },
  4: {
    label: '4세대',
    period: '2021년 7월 ~ 2026년 5월 가입',
    coveredCopay: 0.2,
    uncoveredCopay: 0.3,
    fixed: { clinic: 10000, hospital: 10000, general: 20000, tertiary: 20000 },
    uncoveredFixed: 30000,
    note: '급여 20%, 비급여 30%. 통원은 20%와 1만·2만 원 중 큰 금액, 비급여는 30%와 3만 원 중 큰 금액을 뺍니다.',
  },
  5: {
    label: '5세대',
    period: '2026년 5월 이후 가입',
    coveredCopay: 0.2,
    uncoveredCopay: 0.3,
    fixed: { clinic: 10000, hospital: 10000, general: 20000, tertiary: 20000 },
    uncoveredFixed: 30000,
    note: '급여 20%에 건강보험 본인부담률까지 비교해 큰 금액을 뺍니다. 비중증 비급여는 50%·5만 원 기준이라 이 계산(중증 30%)보다 환급이 적을 수 있습니다.',
  },
};

export function coveredRate(hospital, inpatient) {
  if (inpatient) return 0.2;
  return HOSPITALS[hospital]?.rate ?? 0.3;
}

/** 급여 진료비(요양급여비용 총액) 중 환자가 내는 금액. 100원 미만은 버림. */
export function coveredSelfPay(covered, hospital, inpatient) {
  const rate = coveredRate(hospital, inpatient);
  return Math.floor((covered * rate) / 100) * 100;
}

function deductible(amount, plan, hospital, inpatient, kind, rate) {
  if (amount <= 0) return 0;
  const p = PLANS[plan];
  const copay = kind === 'covered' ? p.coveredCopay : p.uncoveredCopay;
  const base = amount * copay;
  if (inpatient) return base;
  const fixed = kind === 'covered' ? p.fixed[hospital] || 0 : p.uncoveredFixed;
  let d = Math.max(fixed, base);
  if (plan === 5 && kind === 'covered') d = Math.max(d, amount * rate);
  return d;
}

/**
 * @param {object} input
 *  hospital: clinic|hospital|general|tertiary
 *  inpatient: boolean
 *  covered: 급여 진료비(요양급여비용 총액)
 *  uncovered: 비급여 진료비
 *  plan: 1~5
 */
export function calcRefund({ hospital = 'clinic', inpatient = false, covered = 0, uncovered = 0, plan = 4 }) {
  const rate = coveredRate(hospital, inpatient);
  const cSelf = coveredSelfPay(covered, hospital, inpatient);
  const uSelf = Math.max(0, Math.round(uncovered));
  const total = Math.round(covered) + uSelf;

  const dC = deductible(cSelf, plan, hospital, inpatient, 'covered', rate);
  const dU = deductible(uSelf, plan, hospital, inpatient, 'uncovered', rate);
  const payC = Math.max(0, cSelf - dC);
  const payU = Math.max(0, uSelf - dU);
  const payout = Math.round(payC + payU);
  const finalSelf = cSelf + uSelf - payout;

  return {
    rate,
    covered: Math.round(covered),
    coveredSelf: cSelf,
    uncovered: uSelf,
    total,
    deductibleCovered: Math.round(dC),
    deductibleUncovered: Math.round(dU),
    payoutCovered: Math.round(payC),
    payoutUncovered: Math.round(payU),
    payout,
    finalSelf,
    refundRate: cSelf + uSelf > 0 ? payout / (cSelf + uSelf) : 0,
  };
}

/** 4세대 비급여 보험료 할인·할증 (직전 1년 비급여 수령액 기준) */
export function gen4Loading(paidUncovered) {
  if (paidUncovered <= 0) return { label: '할인', rate: -0.5 };
  if (paidUncovered < 1000000) return { label: '유지', rate: 0 };
  if (paidUncovered < 1500000) return { label: '100% 할증', rate: 1 };
  if (paidUncovered < 3000000) return { label: '200% 할증', rate: 2 };
  return { label: '300% 할증', rate: 3 };
}
