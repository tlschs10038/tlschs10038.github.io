/**
 * core.js — 2026년 귀속 연말정산 간이 계산 (순수 함수).
 *
 * 기준 (2026년 귀속 = 2027년 1~2월 연말정산)
 *  - 소득세법 제47조 근로소득공제, 제55조 기본세율, 제59조 근로소득세액공제
 *  - 조세특례제한법 제126조의2 신용카드 등 소득공제 (2026년 사용분 한도)
 *  - 조세특례제한법 제95조의2 월세액 세액공제
 *  - 소득세법 제59조의3 연금계좌 세액공제
 *  - 조세특례제한법 제87조 제2항 주택청약종합저축 소득공제
 *  - 조세특례제한법 제92조 혼인 세액공제
 *
 * 금액 단위는 원. 서버·저장 없음.
 */

export const YEAR = 2026;

/* 기본세율 (소득세법 제55조) — 과세표준 상한, 세율, 누진공제 */
export const TAX_BRACKETS = [
  { upTo: 14_000_000, rate: 0.06, progressive: 0 },
  { upTo: 50_000_000, rate: 0.15, progressive: 1_260_000 },
  { upTo: 88_000_000, rate: 0.24, progressive: 5_760_000 },
  { upTo: 150_000_000, rate: 0.35, progressive: 15_440_000 },
  { upTo: 300_000_000, rate: 0.38, progressive: 19_940_000 },
  { upTo: 500_000_000, rate: 0.40, progressive: 25_940_000 },
  { upTo: 1_000_000_000, rate: 0.42, progressive: 35_940_000 },
  { upTo: Infinity, rate: 0.45, progressive: 65_940_000 },
];

/* 4대보험 근로자 부담률 (2026년 기준) */
export const SOCIAL_RATES = {
  pension: 0.0475, // 국민연금 (기준소득월액 상한 6,590,000원 × 12개월)
  pensionCap: 3_756_300,
  health: 0.03595, // 건강보험 7.19%의 근로자 절반
  ltcOfHealth: 0.1314, // 장기요양 = 건강보험료 × 13.14%
  employment: 0.009, // 고용보험 실업급여분
};

export const RENT = {
  grossCap: 80_000_000, // 총급여 8,000만 원 이하
  highRate: 0.17, // 총급여 5,500만 원 이하
  baseRate: 0.15,
  yearlyCap: 10_000_000, // 월세액 연 1,000만 원
  highThreshold: 55_000_000,
};

export const PENSION = {
  savingsCap: 6_000_000, // 연금저축 단독 600만 원
  totalCap: 9_000_000, // 연금저축 + IRP 900만 원
  highRate: 0.15, // 총급여 5,500만 원 이하
  baseRate: 0.12,
  highThreshold: 55_000_000,
};

export const SAVINGS = {
  grossCap: 70_000_000, // 주택청약종합저축: 총급여 7,000만 원 이하
  payCap: 3_000_000, // 납입액 연 300만 원
  rate: 0.4,
};

export const CARD = {
  threshold: 0.25, // 총급여의 25% 초과분부터
  creditRate: 0.15,
  debitRate: 0.3,
  marketRate: 0.4,
  transitRate: 0.4,
};

export const MARRIAGE_CREDIT = 500_000; // 혼인 세액공제 1회 50만 원 (2026.12.31. 이전 혼인신고)
export const LOCAL_TAX_RATE = 0.1;

const rateText = (r) => `${Math.round(r * 100)}%(지방소득세 포함 ${(r * 110).toFixed(1)}%)`;

const clampInt = (v, min, max) => {
  const n = Math.floor(Number(v) || 0);
  return Math.min(max, Math.max(min, n));
};

const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

/* ---------- 근로소득공제 ---------- */
export function earnedIncomeDeduction(gross) {
  const g = num(gross);
  let d;
  if (g <= 5_000_000) d = g * 0.7;
  else if (g <= 15_000_000) d = 3_500_000 + (g - 5_000_000) * 0.4;
  else if (g <= 45_000_000) d = 7_500_000 + (g - 15_000_000) * 0.15;
  else if (g <= 100_000_000) d = 12_000_000 + (g - 45_000_000) * 0.05;
  else d = 14_750_000 + (g - 100_000_000) * 0.02;
  return Math.floor(Math.min(d, 20_000_000, g));
}

/* ---------- 기본세율 ---------- */
export function bracketOf(taxBase) {
  const t = num(taxBase);
  return TAX_BRACKETS.find((b) => t <= b.upTo) || TAX_BRACKETS[TAX_BRACKETS.length - 1];
}

export function taxOn(taxBase) {
  const t = Math.max(0, num(taxBase));
  const b = bracketOf(t);
  return Math.max(0, Math.floor(t * b.rate - b.progressive));
}

export function marginalRate(taxBase) {
  return bracketOf(taxBase).rate;
}

/* ---------- 근로소득세액공제 ---------- */
export function wageCreditLimit(gross) {
  const g = num(gross);
  if (g <= 33_000_000) return 740_000;
  if (g <= 70_000_000) return Math.max(660_000, 740_000 - (g - 33_000_000) * 0.008);
  if (g <= 120_000_000) return Math.max(500_000, 660_000 - (g - 70_000_000) * 0.5);
  return Math.max(200_000, 500_000 - (g - 120_000_000) * 0.5);
}

export function wageTaxCredit(calculatedTax, gross) {
  const t = num(calculatedTax);
  const calc = t <= 1_300_000 ? t * 0.55 : 715_000 + (t - 1_300_000) * 0.3;
  return Math.floor(Math.min(calc, wageCreditLimit(gross)));
}

/* ---------- 4대보험료 (근로자 부담분, 추정) ---------- */
export function socialInsurance(gross) {
  const g = num(gross);
  const pension = Math.round(Math.min(g * SOCIAL_RATES.pension, SOCIAL_RATES.pensionCap));
  const health = Math.round(g * SOCIAL_RATES.health);
  const ltc = Math.round(health * SOCIAL_RATES.ltcOfHealth);
  const employment = Math.round(g * SOCIAL_RATES.employment);
  return { pension, health, ltc, employment, total: pension + health + ltc + employment };
}

/* ---------- 신용카드 등 소득공제 ---------- */
export function cardDeduction({ gross = 0, credit = 0, debit = 0, market = 0, transit = 0, children = 0 }) {
  const c = num(credit);
  const d = num(debit);
  const m = num(market);
  const t = num(transit);
  const usage = c + d + m + t;
  const minUse = Math.floor(num(gross) * CARD.threshold);

  const grossDeduction =
    c * CARD.creditRate + d * CARD.debitRate + m * CARD.marketRate + t * CARD.transitRate;

  // 최저사용금액은 신용카드 → 체크·현금 → 전통시장·대중교통 순으로 채운 것으로 본다.
  let filled;
  if (minUse <= c) filled = minUse * CARD.creditRate;
  else if (minUse <= c + d) filled = c * CARD.creditRate + (minUse - c) * CARD.debitRate;
  else if (minUse <= usage)
    filled = c * CARD.creditRate + d * CARD.debitRate + (minUse - c - d) * CARD.marketRate;
  else filled = grossDeduction;

  const raw = Math.max(0, grossDeduction - filled);

  const kids = clampInt(children, 0, 5);
  const baseLimit =
    num(gross) <= 70_000_000
      ? 3_000_000 + (kids >= 2 ? 1_000_000 : kids === 1 ? 500_000 : 0)
      : 2_500_000 + (kids >= 2 ? 500_000 : kids === 1 ? 250_000 : 0);
  const extraCap = num(gross) <= 70_000_000 ? 3_000_000 : 2_000_000;
  const extraPool = Math.min(m * CARD.marketRate + t * CARD.transitRate, extraCap);
  const over = Math.max(0, raw - baseLimit);
  const extra = over > 0 ? Math.min(over, extraPool) : 0;

  const baseAmount = Math.min(raw, baseLimit);
  return {
    usage,
    minUse,
    raw: Math.round(raw),
    baseLimit,
    baseAmount: Math.round(baseAmount),
    extraLimit: extraCap,
    extra: Math.round(extra),
    amount: Math.round(baseAmount + extra),
    remaining: Math.max(0, Math.round(baseLimit - baseAmount)), // 기본한도 여력
    thresholdShort: Math.max(0, minUse - usage), // 문턱까지 남은 사용액
  };
}

/* ---------- 연금계좌 세액공제 ---------- */
export function pensionCreditBase(pension, irp) {
  const p = Math.min(num(pension), PENSION.savingsCap);
  const i = Math.min(num(irp), Math.max(0, PENSION.totalCap - p));
  return { pension: p, irp: i, base: p + i, room: PENSION.totalCap - (p + i) };
}

export function pensionRate(gross) {
  return num(gross) <= PENSION.highThreshold ? PENSION.highRate : PENSION.baseRate;
}

/* ---------- 월세 세액공제 ---------- */
export function rentDeduction({ gross = 0, monthly = 0, months = 0, homeless = false }) {
  const yearly = Math.floor(num(monthly) * clampInt(months, 0, 12));
  const eligible = !!homeless && num(gross) <= RENT.grossCap;
  const rate = num(gross) <= RENT.highThreshold ? RENT.highRate : RENT.baseRate;
  const target = eligible ? Math.min(yearly, RENT.yearlyCap) : 0;
  return {
    yearly,
    eligible,
    rate,
    target,
    amount: Math.round(target * rate),
    overCap: eligible && yearly > RENT.yearlyCap ? yearly - RENT.yearlyCap : 0,
  };
}

/* ---------- 주택청약종합저축 소득공제 ---------- */
export function savingsDeduction({ gross = 0, paid = 0, homeless = false }) {
  const eligible = !!homeless && num(gross) <= SAVINGS.grossCap;
  const base = eligible ? Math.min(num(paid), SAVINGS.payCap) : 0;
  return {
    eligible,
    base,
    amount: Math.round(base * SAVINGS.rate),
    room: Math.max(0, SAVINGS.payCap - base),
  };
}

/* ---------- 한 번에 계산 ---------- */
export function simulate(input = {}) {
  const gross = Math.max(0, Math.round(num(input.gross)));
  const dependents = clampInt(input.dependents, 0, 10);
  const children = clampInt(input.children, 0, 5);

  const earnedDeduction = earnedIncomeDeduction(gross);
  const earnedIncome = Math.max(0, gross - earnedDeduction);

  const personal = (1 + dependents) * 1_500_000;
  const social = socialInsurance(gross);
  const card = cardDeduction({
    gross,
    credit: input.credit,
    debit: input.debit,
    market: input.market,
    transit: input.transit,
    children,
  });
  const savings = savingsDeduction({ gross, paid: input.savings, homeless: !!input.homeless });

  const incomeDeductions = personal + social.total + card.amount + savings.amount;
  const taxBase = Math.max(0, earnedIncome - incomeDeductions);

  const calculatedTax = taxOn(taxBase);
  const wageCredit = wageTaxCredit(calculatedTax, gross);

  const pensionBase = pensionCreditBase(input.pension, input.irp);
  const pRate = pensionRate(gross);
  const pensionCredit = Math.round(pensionBase.base * pRate);

  const rent = rentDeduction({
    gross,
    monthly: input.monthly,
    months: input.months,
    homeless: !!input.homeless,
  });

  const marriageCredit = input.married ? MARRIAGE_CREDIT : 0;

  const creditSum = wageCredit + pensionCredit + rent.amount + marriageCredit;
  const creditApplied = Math.min(creditSum, calculatedTax);
  const determinedTax = calculatedTax - creditApplied;

  return {
    gross,
    dependents,
    children,
    earnedDeduction,
    earnedIncome,
    personal,
    social,
    card,
    savings,

    incomeDeductions,
    taxBase,
    marginalRate: marginalRate(taxBase),
    calculatedTax,
    wageCredit,
    wageLimit: Math.floor(wageCreditLimit(gross)),
    pensionBase: pensionBase.base,
    pensionRoom: pensionBase.room,
    pensionRate: pRate,
    pensionCredit,
    rent,
    marriageCredit,
    creditSum,
    creditApplied,
    determinedTax,
    zeroTax: determinedTax === 0 && calculatedTax === 0,
  };
}

/* ---------- 기납부세액·환급액 ---------- */
export function evaluate(input = {}) {
  const sim = simulate(input);

  // 간편 추정: 회사가 특별공제 없이 원천징수했다고 보고 같은 기준으로 계산한다.
  const base = simulate({
    ...input,
    credit: 0,
    debit: 0,
    market: 0,
    transit: 0,
    savings: 0,
    pension: 0,
    irp: 0,
    married: false,
    monthly: 0,
    months: 0,
  });

  const manual = input.withholdMode === 'manual';
  const withheld = manual
    ? Math.max(0, Math.round(num(input.withheld)))
    : base.determinedTax;

  const taxDiff = withheld - sim.determinedTax; // 국세 차액 (양수 = 환급)
  const localTax = Math.round(taxDiff * LOCAL_TAX_RATE);

  return {
    ...sim,
    baseDeterminedTax: base.determinedTax,
    withholdMode: manual ? 'manual' : 'auto',
    withheld,
    withheldEstimated: !manual,
    taxDiff,
    localTax,
    refundTotal: taxDiff + localTax,
  };
}

/* ---------- 12월 막판 절세 액션 ---------- */
const fillPension = (pension, irp, add) => {
  const pNow = Math.min(num(pension), PENSION.savingsCap);
  const iNow = Math.min(num(irp), Math.max(0, PENSION.totalCap - pNow));
  let left = num(add);
  const pAdd = Math.min(left, PENSION.savingsCap - pNow);
  left -= pAdd;
  const iAdd = Math.min(left, PENSION.totalCap - (pNow + iNow) - pAdd);
  return {
    pension: num(pension) + pAdd,
    irp: num(irp) + Math.max(0, iAdd),
    added: pAdd + Math.max(0, iAdd),
  };
};

export function savingActions(input = {}, today = new Date()) {
  const now = evaluate(input);
  const actions = [];
  const diffOf = (patch) => evaluate({ ...input, ...patch }).refundTotal - now.refundTotal;

  /* 1. 연금저축·IRP 남은 한도 */
  const room = Math.max(0, PENSION.totalCap - now.pensionBase);
  if (room > 0) {
    const filled = fillPension(input.pension, input.irp, room);
    const gain = filled.added > 0 ? diffOf({ pension: filled.pension, irp: filled.irp }) : 0;
    const full = Math.round(filled.added * now.pensionRate * (1 + LOCAL_TAX_RATE));
    const capped = gain > 0 && gain < full - 1_000;
    actions.push({
      key: 'pension',
      tone: gain > 0 ? 'gain' : 'info',
      label: '연금저축·IRP',
      amount: gain,
      text:
        gain > 0
          ? `남은 한도 ${Math.round(room / 10_000).toLocaleString('ko-KR')}만 원을 12월 31일까지 넣으면 환급이 ${gain.toLocaleString('ko-KR')}원 늘어납니다.`
          : `한도 ${Math.round(room / 10_000).toLocaleString('ko-KR')}만 원이 남았지만, 낼 세금이 없어 환급으로 돌아오지는 않습니다.`,
      note: capped
        ? `${rateText(now.pensionRate)} 세액공제이지만, 세액공제는 그해 산출세액까지만 받을 수 있어 일부만 돌아옵니다.`
        : `${rateText(now.pensionRate)} 세액공제 · 연금저축 600만 + IRP 300만 원 한도`,
    });
  } else {
    actions.push({
      key: 'pension',
      tone: 'done',
      label: '연금저축·IRP',
      amount: 0,
      text: '올해 공제 한도(연금저축 600만 + IRP 300만 원)를 모두 채웠습니다. 더 넣어도 세액공제는 늘지 않습니다.',
      note: '한도는 해마다 새로 생깁니다. 내년 1월부터 다시 채울 수 있습니다.',
    });
  }

  /* 2. 신용카드 문턱·한도 */
  const card = now.card;
  if (card.usage === 0) {
    actions.push({
      key: 'card',
      tone: 'info',
      label: '신용카드 등',
      amount: 0,
      text: '카드 사용액을 넣으면 공제 대상 금액과 남은 한도를 계산해 드립니다.',
      note: `올해 문턱은 총급여의 25%인 ${card.minUse.toLocaleString('ko-KR')}원입니다.`,
    });
  } else if (card.thresholdShort > 0) {
    const near = card.thresholdShort <= 2_000_000;
    const gain = near ? diffOf({ debit: num(input.debit) + card.thresholdShort + 1_000_000 }) : 0;
    actions.push({
      key: 'card',
      tone: 'info',
      label: '신용카드 등',
      amount: gain,
      text: `아직 공제 문턱(총급여의 25%)까지 ${card.thresholdShort.toLocaleString('ko-KR')}원 모자랍니다. 지금은 카드 소득공제가 0원입니다.`,
      note:
        gain > 0
          ? `문턱을 넘기면 소득공제가 생겨 환급이 ${gain.toLocaleString('ko-KR')}원 늘어납니다. 다만 쓸 돈을 앞당기는 경우에만 이득입니다.`
          : '문턱을 넘기 위해 일부러 쓰는 것은 권하지 않습니다.',
    });
  } else if (card.remaining > 0) {
    const move = Math.min(1_000_000, card.remaining + 500_000);
    const gain = diffOf({
      credit: Math.max(0, num(input.credit) - move),
      debit: num(input.debit) + move,
    });
    actions.push({
      key: 'card',
      tone: gain > 0 ? 'gain' : 'done',
      label: '신용카드 등',
      amount: gain,
      text:
        gain > 0
          ? `남은 결제 ${Math.round(move / 10_000).toLocaleString('ko-KR')}만 원을 신용카드 대신 체크카드·현금영수증으로 하면 환급이 ${gain.toLocaleString('ko-KR')}원 늘어납니다.`
          : '카드 소득공제는 기본 한도에 닿았습니다. 결제 수단을 바꿔도 공제는 늘지 않습니다.',
      note: `기본 한도 ${(card.baseLimit / 10_000).toLocaleString('ko-KR')}만 원 중 ${((card.baseLimit - card.remaining) / 10_000).toLocaleString('ko-KR')}만 원 사용`,
    });
  } else {
    actions.push({
      key: 'card',
      tone: 'done',
      label: '신용카드 등',
      amount: 0,
      text: '카드 소득공제 기본 한도를 이미 채웠습니다. 남은 기간 결제 수단을 바꿔도 공제는 늘지 않습니다.',
      note: '전통시장·대중교통 사용분은 추가 한도가 따로 있습니다.',
    });
  }

  /* 3. 월세 */
  const rent = now.rent;
  if (!input.homeless) {
    actions.push({
      key: 'rent',
      tone: 'info',
      label: '월세 세액공제',
      amount: 0,
      text: '12월 31일 현재 무주택 세대주(일부 세대원)여야 월세 세액공제를 받을 수 있습니다.',
      note: '배우자나 같은 주소의 가족이 주택을 가지고 있으면 대상이 아닙니다.',
    });
  } else if (now.gross > RENT.grossCap) {
    actions.push({
      key: 'rent',
      tone: 'warn',
      label: '월세 세액공제',
      amount: 0,
      text: `총급여가 8,000만 원을 넘어 월세 세액공제 대상이 아닙니다(현재 ${now.gross.toLocaleString('ko-KR')}원).`,
      note: '총급여는 비과세 소득을 뺀 금액입니다. 원천징수영수증의 총급여로 확인하세요.',
    });
  } else if (rent.overCap > 0) {
    actions.push({
      key: 'rent',
      tone: 'info',
      label: '월세 세액공제',
      amount: 0,
      text: `올해 월세 ${rent.yearly.toLocaleString('ko-KR')}원 중 1,000만 원까지만 공제 대상입니다. 넘는 ${rent.overCap.toLocaleString('ko-KR')}원은 공제되지 않습니다.`,
      note: '한도는 공제액이 아니라 월세액 기준입니다.',
    });
  } else {
    actions.push({
      key: 'rent',
      tone: 'info',
      label: '월세 세액공제',
      amount: 0,
      text: `공제 대상 월세 ${rent.target.toLocaleString('ko-KR')}원으로 세액공제 ${rent.amount.toLocaleString('ko-KR')}원이 이미 반영돼 있습니다.`,
      note: `공제율 ${Math.round(rent.rate * 100)}% · 남은 12월 월세도 계좌이체로 내고 이체 내역을 남기세요.`,
    });
  }

  /* 4. 총급여 경계선 */
  if (now.gross > 0 && now.gross <= RENT.highThreshold && now.gross > RENT.highThreshold - 3_000_000) {
    const over = diffOf({ gross: RENT.highThreshold + 1_000_000 });
    actions.push({
      key: 'cliff55',
      tone: 'warn',
      label: '총급여 5,500만 원 경계',
      amount: over,
      text: `총급여가 5,500만 원을 넘으면 월세 공제율이 17%에서 15%로, 연금계좌 공제율이 15%에서 12%로 내려갑니다. 지금은 ${now.gross.toLocaleString('ko-KR')}원입니다.`,
      note: '연말 상여·인센티브로 총급여가 올라갈 수 있다면 미리 확인하세요.',
    });
  }
  if (now.gross > 0 && now.gross <= RENT.grossCap && now.gross > RENT.grossCap - 3_000_000) {
    actions.push({
      key: 'cliff80',
      tone: 'warn',
      label: '총급여 8,000만 원 경계',
      amount: 0,
      text: `총급여가 8,000만 원을 넘으면 월세 세액공제 대상에서 빠집니다. 지금은 ${now.gross.toLocaleString('ko-KR')}원입니다.`,
      note: '경계를 넘으면 월세 공제액 전액이 사라지므로 폭이 큽니다.',
    });
  }

  /* 5. 주택청약 */
  if (now.savings.eligible && now.savings.room > 0) {
    const gain = diffOf({ savings: num(input.savings) + now.savings.room });
    actions.push({
      key: 'savings',
      tone: gain > 0 ? 'gain' : 'info',
      label: '주택청약저축',
      amount: gain,
      text:
        gain > 0
          ? `청약저축에 ${Math.round(now.savings.room / 10_000).toLocaleString('ko-KR')}만 원을 더 넣으면 소득공제가 생겨 환급이 ${gain.toLocaleString('ko-KR')}원 늘어납니다.`
          : `청약저축 납입 여력이 ${Math.round(now.savings.room / 10_000).toLocaleString('ko-KR')}만 원 남았습니다.`,
      note: '연 300만 원까지 납입액의 40% 소득공제 · 총급여 7,000만 원 이하 무주택 세대주',
    });
  }

  /* 6. 혼인신고 */
  if (!input.married) {
    const gain = diffOf({ married: true });
    const end = new Date('2026-12-31T23:59:59+09:00');
    const days = Math.ceil((end - today) / 86_400_000);
    const left = days >= 0 && days <= 60 ? ` 12월 31일까지 ${days}일 남았습니다.` : '';
    if (days >= 0) {
      actions.push({
        key: 'marriage',
        tone: gain > 0 ? 'gain' : 'info',
        label: '혼인 세액공제',
        amount: gain,
        text:
        gain >= 549_000
          ? `올해 안에 혼인신고를 하면 50만 원(지방소득세 포함 55만 원)을 한 번만 공제받습니다.${left}`
          : `올해 안에 혼인신고를 하면 50만 원을 한 번만 공제받습니다. 다만 이미 산출세액 한도에 닿아 실제 환급 증가는 ${gain.toLocaleString('ko-KR')}원입니다.${left}`,
        note: '2026년 12월 31일 이전 혼인신고분 · 조세특례제한법 제92조',
      });
    }
  }

  return actions.sort((a, b) => b.amount - a.amount);
}

/* ---------- 화면 표시용 ---------- */
export function toWon(v) {
  const n = Math.round(Number(v) || 0);
  return n.toLocaleString('ko-KR') + '원';
}
