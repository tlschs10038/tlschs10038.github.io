/**
 * core.js — 전세·월세 안전진단 계산 (순수 함수).
 * 2026년 12월 기준 HUG 전세보증금반환보증 요건, 공인중개사법 상한요율,
 * 주택임대차보호법 시행령 최우선변제 기준을 씁니다.
 */

export const MAN = 10000;

/** 전세가율: 보증금 ÷ 매매가(시세) */
export function jeonseRatio(deposit, price) {
  if (!price) return 0;
  return deposit / price;
}

/** 총부담률: (선순위 근저당 + 보증금) ÷ 매매가 */
export function burdenRatio(deposit, senior, price) {
  if (!price) return 0;
  return (deposit + senior) / price;
}

/**
 * HUG 전세보증금반환보증 숫자 요건.
 * - 보증금 한도: 수도권 7억, 그 외 5억
 * - (보증금 + 선순위) ≤ 주택가격 × 90%
 * - 선순위 ≤ 주택가격 × 60%
 * - 비아파트는 주택가격을 공시가격 × 140%로 보므로, 공시가격 기준 126%가 사실상 상한
 */
export function hugCheck({ deposit, senior = 0, price, publicPrice = 0, kind = 'apartment', capital = true }) {
  const basis = kind === 'non-apartment' && publicPrice > 0 ? publicPrice * 1.4 : price;
  const depositCap = capital ? 700000000 : 500000000;
  const limit = Math.max(0, basis * 0.9 - senior);
  const reasons = [];

  if (!basis) {
    return { ok: false, basis: 0, limit: 0, depositCap, reasons: ['매매가나 공시가격을 입력해야 계산할 수 있습니다.'] };
  }
  if (deposit > depositCap) {
    reasons.push(`보증금이 ${capital ? '수도권 7억' : '수도권 외 5억'} 원 한도를 넘습니다.`);
  }
  if (deposit + senior > basis * 0.9) {
    reasons.push(`보증금과 선순위 채권의 합이 주택가격의 90%를 넘습니다(상한 ${Math.round(basis * 0.9).toLocaleString('ko-KR')}원).`);
  }
  if (senior > basis * 0.6) {
    reasons.push('선순위 채권이 주택가격의 60%를 넘습니다.');
  }
  if (publicPrice > 0 && deposit + senior > publicPrice * 1.26) {
    reasons.push(`공시가격의 126%(${Math.round(publicPrice * 1.26).toLocaleString('ko-KR')}원)를 넘어 보증보험 가입이 어렵습니다.`);
  }
  return { ok: reasons.length === 0, basis, limit, depositCap, reasons };
}

/** 신호등: red | amber | green */
export function safetyLevel({ deposit, senior = 0, price, hug }) {
  const jr = jeonseRatio(deposit, price);
  const br = burdenRatio(deposit, senior, price);
  if (!price) return { level: 'none', jr, br, label: '입력 대기' };
  if (!hug.ok || jr > 0.9) return { level: 'red', jr, br, label: '위험' };
  if (jr >= 0.8 || br >= 0.85 || (senior > 0 && senior / price > 0.4)) {
    return { level: 'amber', jr, br, label: '주의' };
  }
  return { level: 'green', jr, br, label: '양호' };
}

/** 임대차 중개보수 상한 (공인중개사법 시행규칙 별표 1) */
export function brokerage(deposit, monthly = 0) {
  let deal = deposit + monthly * 100;
  if (deal < 50000000) deal = deposit + monthly * 70;
  let rate;
  let cap = Infinity;
  if (deal < 50000000) { rate = 0.005; cap = 200000; }
  else if (deal < 100000000) { rate = 0.004; cap = 300000; }
  else if (deal < 600000000) { rate = 0.003; }
  else if (deal < 1200000000) { rate = 0.004; }
  else if (deal < 1500000000) { rate = 0.005; }
  else { rate = 0.006; }
  const raw = deal * rate;
  const fee = Math.min(raw, cap);
  return { deal, rate, raw, fee, capApplied: raw > cap };
}

/** 소액임차인 최우선변제 (2026.7.1 시행 주택임대차보호법 시행령) */
export const PRIORITY = {
  seoul: { limit: 165000000, amount: 55000000, label: '서울' },
  metro: { limit: 145000000, amount: 48000000, label: '과밀억제권역·세종·용인·화성·김포' },
  city: { limit: 85000000, amount: 28000000, label: '광역시·안산·광주·파주·이천·평택' },
  etc: { limit: 75000000, amount: 25000000, label: '그 밖의 지역' },
};

export function priorityRepayment(region, deposit, houseValue) {
  const p = PRIORITY[region] || PRIORITY.etc;
  if (!deposit) return { ...p, eligible: false, payout: 0 };
  const eligible = deposit <= p.limit;
  const half = houseValue ? houseValue / 2 : Infinity;
  const payout = eligible ? Math.min(p.amount, deposit, half) : 0;
  return { ...p, eligible, payout };
}

/** HUG 보증료 대략치: 보증금 × 연요율 × 기간(년) */
export function guaranteeFee(deposit, ratePerYear = 0.002, years = 2) {
  return Math.round(deposit * ratePerYear * years);
}

/** 이사 총비용 */
export function moveCost({ deposit = 0, monthly = 0, region = 'seoul', moving = 800000, cleaning = 150000, admin = 100000, insurance = true, ratePerYear = 0.002 }) {
  const fee = brokerage(deposit, monthly).fee;
  const guarantee = insurance ? guaranteeFee(deposit, ratePerYear, 2) : 0;
  const upfront = fee + guarantee + moving + cleaning + admin;
  return { brokerage: fee, guarantee, moving, cleaning, admin, upfront, total: upfront + deposit, monthly };
}
