/* ==========================================================================
   grad-pay — 계산 로직 (순수 함수, DOM·네트워크 없음)
   브라우저와 Node 테스트에서 같은 파일을 쓴다.

   기준: 2026년 귀속 소득세법·4대보험료율을 바탕으로 한 보수적 추정.
   실제 금액은 소속 대학 산학협력단·급여 담당자, 국세청 홈택스로 확인해야 한다.
   ========================================================================== */

export const YEAR = 2026;

/* 2026년 근로자 부담 요율(추정) -------------------------------------------- */
export const RATES = {
  pension: 0.0475,     // 국민연금 9.5% 중 근로자 4.75% (2026년)
  health: 0.03595,     // 건강보험 7.19% 중 근로자 3.595% (2026년)
  ltc: 0.004724,       // 장기요양 0.9448% 중 근로자 0.4724% (2026년, 건강보험료의 13.14%)
  employment: 0.009,   // 고용보험 1.8% 중 근로자 0.9%
  otherWithholding: 0.088, // 기타소득 8.8% (소득세 8% + 지방소득세 0.8%)
  localRate: 0.1
};

/* 과정별 참고 단가 ---------------------------------------------------------
   대학·사업단·과제마다 크게 다르다. 계산을 시작할 때 쓰는 참고값일 뿐이며
   기준 단가가 아니다. BK21 FOUR 연구장학금은 비과세 장학금으로 따로 지급된다. */
export const PROCESS = {
  master: {
    key: 'master',
    name: '석사과정',
    refMin: 1200000,
    refMax: 2000000,
    suggest: 1600000,
    bk21: 800000,
    basis: '국가R&D 과제 학생인건비(참여율 반영) 기준으로 흔한 범위. BK21 FOUR 참여 시 연구장학금 월 80만 원 안팎이 별도로 나온다.'
  },
  phd: {
    key: 'phd',
    name: '박사과정',
    refMin: 1800000,
    refMax: 2600000,
    suggest: 2200000,
    bk21: 1100000,
    basis: '박사과정 학생인건비는 과제 규모에 따라 편차가 크다. BK21 FOUR 참여 시 연구장학금 월 110만 원 안팎이 별도로 나온다.'
  },
  postdoc: {
    key: 'postdoc',
    name: '박사후연구원',
    refMin: 2800000,
    refMax: 4000000,
    suggest: 3300000,
    bk21: 0,
    basis: '박사후연구원은 장학금이 아니라 근로계약·연구원 인건비로 지급되는 경우가 대부분이라 4대보험이 붙는다.'
  }
};

export const INCOME_TYPES = {
  work: { key: 'work', name: '근로소득', short: '근로' },
  other: { key: 'other', name: '기타소득', short: '기타' },
  exempt: { key: 'exempt', name: '비과세 장학금', short: '장학' }
};

const num = (v) => {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(/[^\d.-]/g, ''));
  return Number.isFinite(n) && n > 0 ? n : 0;
};

export const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

/* 4대보험 ------------------------------------------------------------------ */
export function fourInsurance(monthlyWage, { employment = false } = {}) {
  const base = num(monthlyWage);
  const pension = base * RATES.pension;
  const health = base * RATES.health;
  const ltc = base * RATES.ltc;
  const employmentFee = employment ? base * RATES.employment : 0;
  return {
    base,
    pension,
    health,
    ltc,
    employment: employmentFee,
    total: pension + health + ltc + employmentFee
  };
}

/* 근로소득공제 (2026년, 한도 없음) ---------------------------------------- */
export function workIncomeDeduction(totalWage) {
  const w = num(totalWage);
  if (w <= 0) return 0;
  if (w <= 5000000) return w * 0.7;
  if (w <= 15000000) return 3500000 + (w - 5000000) * 0.4;
  if (w <= 45000000) return 7500000 + (w - 15000000) * 0.15;
  if (w <= 100000000) return 12000000 + (w - 45000000) * 0.05;
  return 14750000 + (w - 100000000) * 0.02;
}

/* 종합소득세 기본세율 (2023년 개정 이후 구간) ------------------------------ */
export const TAX_BRACKETS = [
  { upTo: 14000000, rate: 0.06, cut: 0 },
  { upTo: 50000000, rate: 0.15, cut: 1260000 },
  { upTo: 88000000, rate: 0.24, cut: 5760000 },
  { upTo: 150000000, rate: 0.35, cut: 15440000 },
  { upTo: 300000000, rate: 0.38, cut: 19940000 },
  { upTo: 500000000, rate: 0.4, cut: 25940000 },
  { upTo: 1000000000, rate: 0.42, cut: 35940000 },
  { upTo: Infinity, rate: 0.45, cut: 65940000 }
];

export function progressiveTax(base) {
  const b = Math.max(0, num(base));
  const row = TAX_BRACKETS.find((r) => b <= r.upTo);
  const tax = Math.max(0, b * row.rate - row.cut);
  return { tax, rate: row.rate, cut: row.cut };
}

/* 근로소득세액공제 (2026년 추정) ------------------------------------------ */
export function workTaxCredit(grossWage, calculatedTax) {
  const gross = num(grossWage);
  const calc = num(calculatedTax);
  if (gross <= 0 || calc <= 0) return 0;
  let rate;
  let limit;
  if (gross <= 33000000) {
    rate = 0.55;
    limit = 740000;
  } else if (gross <= 70000000) {
    rate = Math.max(0, 0.55 - ((gross - 33000000) / 1000000) * 0.008);
    limit = 660000;
  } else {
    rate = Math.max(0, 0.55 - 0.296 - ((gross - 70000000) / 1000000) * 0.008);
    limit = gross <= 120000000 ? 500000 : 200000;
  }
  return Math.min(limit, calc * rate);
}

export const BASIC_DEDUCTION = 1500000; // 기본공제 1인당 150만 원
export const STANDARD_TAX_CREDIT = 70000; // 표준세액공제

function round10(v) {
  return Math.round((v || 0) / 10) * 10;
}

/* 한 해 세금 계산 ---------------------------------------------------------
   workAnnual: 근로소득 총급여(연)
   otherIncomeAnnual: 기타소득금액(연, 필요경비 차감 후)
   dependents: 본인 외 부양가족 수
   반환값은 소득세·지방소득세를 포함한 결정세액. */
export function annualTax({ workAnnual = 0, otherIncomeAnnual = 0, dependents = 0, employment = false } = {}) {
  const work = num(workAnnual);
  const other = num(otherIncomeAnnual);
  const dep = clamp(Math.round(num(dependents)), 0, 10);
  const wDed = workIncomeDeduction(work);
  const pensionDed = work * RATES.pension;
  const healthDed = work * (RATES.health + RATES.ltc);
  /* 고용보험료 본인부담분도 건강·장기요양과 함께 특별소득공제(보험료) 전액 공제 대상이다. */
  const employmentDed = employment ? work * RATES.employment : 0;
  const basic = BASIC_DEDUCTION * (1 + dep);

  const aggregateIncome = Math.max(0, work - wDed) + other;
  const deductions = {
    work: wDed,
    pension: pensionDed,
    health: healthDed,
    employment: employmentDed,
    basic
  };
  const totalDeduction = wDed + pensionDed + healthDed + employmentDed + basic;
  const taxBase = Math.max(0, Math.floor((aggregateIncome - (pensionDed + healthDed + employmentDed + basic)) / 1000) * 1000);
  const { tax: calculated, rate } = progressiveTax(taxBase);
  const creditWork = workTaxCredit(work, calculated);
  const creditStandard = calculated > 0 ? Math.min(STANDARD_TAX_CREDIT, calculated) : 0;
  const credits = creditWork + creditStandard;
  const determined = Math.max(0, calculated - credits);
  const local = determined * RATES.localRate;
  return {
    workAnnual: work,
    otherIncomeAnnual: other,
    workDeduction: wDed,
    aggregateIncome,
    deductions,
    totalDeduction,
    taxBase,
    marginalRate: rate,
    calculatedTax: calculated,
    workTaxCredit: creditWork,
    standardTaxCredit: creditStandard,
    determinedTax: determined,
    localTax: local,
    totalTax: determined + local
  };
}

/* 근로장려금 (대략적 판정) -------------------------------------------------
   2026년 귀속 기준은 국세청 확정 공고로 확인해야 한다. 여기서는 2025년까지
   공개된 요건·최대지급액을 바탕으로 '될 가능성'과 추정 구간만 보여준다. */
export const EITC = {
  single: { name: '단독가구', limit: 22000000, max: 1650000, phases: [4000000, 9000000, 20000000, 22000000] },
  singleEarner: { name: '홑벌이 가구', limit: 32000000, max: 2850000, phases: [7000000, 14000000, 28000000, 32000000] },
  dual: { name: '맞벌이 가구', limit: 44000000, max: 3300000, phases: [8000000, 17000000, 39000000, 44000000] }
};

export function eitcEstimate({ workAnnual = 0, otherGrossAnnual = 0, household = 'single', assetsUnder = true } = {}) {
  const work = num(workAnnual);
  const totalIncome = work + num(otherGrossAnnual);
  const cfg = EITC[household] || EITC.single;
  const checks = [];

  checks.push({
    key: 'work',
    ok: work > 0,
    label: '근로소득이 있는가',
    detail: work > 0
      ? `연 근로소득 ${Math.round(work).toLocaleString('ko-KR')}원`
      : '기타소득만 있어서 근로장려금 대상이 아닙니다. 근로장려금은 근로소득(또는 사업소득)이 있어야 합니다.'
  });

  checks.push({
    key: 'income',
    ok: totalIncome > 0 && totalIncome < cfg.limit,
    label: `총소득 ${Math.round(cfg.limit / 10000)}만 원 미만인가`,
    detail: totalIncome > 0
      ? `${cfg.name} 기준 총소득 ${Math.round(totalIncome).toLocaleString('ko-KR')}원`
      : '소득이 확인되지 않습니다.'
  });

  const assetsOk = assetsUnder !== false;
  checks.push({
    key: 'assets',
    ok: assetsOk,
    label: '재산 2억 4천만 원 미만인가',
    detail: assetsOk ? '재산 요건을 충족한다고 입력했습니다.' : '재산이 2억 4천만 원 이상이면 근로장려금 대상이 아닙니다.'
  });

  const eligible = checks.every((c) => c.ok);

  let amount = 0;
  let band = '해당 없음';
  if (eligible) {
    const [p1, p2, p3, p4] = cfg.phases;
    if (totalIncome < p1) {
      amount = 0;
      band = '소득이 너무 적어 지급액이 없습니다';
    } else if (totalIncome < p2) {
      amount = cfg.max * ((totalIncome - p1) / (p2 - p1));
      band = '점증 구간';
    } else if (totalIncome <= p3) {
      amount = cfg.max;
      band = '평탄 구간';
    } else if (totalIncome < p4) {
      amount = cfg.max * ((p4 - totalIncome) / (p4 - p3));
      band = '감소 구간';
    }
  }

  return {
    eligible,
    household: cfg.name,
    totalIncome,
    limit: cfg.limit,
    maxAmount: cfg.max,
    estimate: round10(amount),
    band,
    checks
  };
}

/* 전체 계산 ---------------------------------------------------------------- */
export function calculate(input = {}) {
  const proc = PROCESS[input.process] || PROCESS.master;
  const unitPay = num(input.unitPay);
  const rate = clamp(num(input.rate) || 0, 0, 100);
  const mainType = INCOME_TYPES[input.mainType] ? input.mainType : 'other';
  const employment = input.employment === true;
  const dependents = clamp(Math.round(num(input.dependents)), 0, 10);

  const mainPay = unitPay * (rate / 100);

  const extras = input.extras || {};
  const rows = [
    { key: 'main', label: `주 과제 인건비 (${proc.name})`, amount: mainPay, type: mainType, note: `단가 ${Math.round(unitPay).toLocaleString('ko-KR')}원 × 참여율 ${rate}%` }
  ];
  if (num(extras.bk21) > 0) {
    rows.push({ key: 'bk21', label: 'BK21 연구장학금', amount: num(extras.bk21), type: 'exempt', note: '비과세 장학금' });
  }
  if (num(extras.ta) > 0) {
    rows.push({ key: 'ta', label: '조교·튜터 수당', amount: num(extras.ta), type: INCOME_TYPES[extras.taType] ? extras.taType : 'other', note: '지급 형태는 대학마다 다릅니다' });
  }
  if (num(extras.project) > 0) {
    rows.push({ key: 'project', label: '다른 과제 인건비', amount: num(extras.project), type: INCOME_TYPES[extras.projectType] ? extras.projectType : mainType, note: '과제별로 따로 지급' });
  }

  let gross = 0;
  let taxableWork = 0;
  let taxableOther = 0;
  let exempt = 0;
  for (const r of rows) {
    gross += r.amount;
    if (r.type === 'work') taxableWork += r.amount;
    else if (r.type === 'other') taxableOther += r.amount;
    else exempt += r.amount;
  }

  const insurance = fourInsurance(taxableWork, { employment });

  /* 월 원천징수: 근로분은 연간 결정세액을 12로 나눈 값, 잡소득분은 8.8% */
  const workAnnual = taxableWork * 12;
  const otherGrossAnnual = taxableOther * 12;
  const otherIncomeAnnual = otherGrossAnnual * 0.4; // 기타소득 필요경비 60% 가정
  const workOnly = annualTax({ workAnnual, otherIncomeAnnual: 0, dependents, employment });
  const monthlyWorkTax = workOnly.totalTax / 12;
  const monthlyOtherTax = taxableOther * RATES.otherWithholding;

  const withholdingMonthly = monthlyWorkTax + monthlyOtherTax;
  const netMonthly = gross - insurance.total - withholdingMonthly;
  const netAnnual = netMonthly * 12;

  const combined = annualTax({ workAnnual, otherIncomeAnnual, dependents, employment });
  const withheldAnnual = workOnly.totalTax + otherGrossAnnual * RATES.otherWithholding;
  /* settlement = 결정세액 − 원천징수. +면 5월에 더 내고, -면 돌려받는다. */
  const settlement = combined.totalTax - withheldAnnual;

  const aggregateRequired = otherIncomeAnnual > 3000000;
  const hasOther = taxableOther > 0;
  const hasWork = taxableWork > 0;

  const eitc = eitcEstimate({
    workAnnual,
    otherGrossAnnual,
    household: EITC[input.household] ? input.household : 'single',
    assetsUnder: input.assetsUnder !== false
  });

  /* 같은 금액을 근로/기타/장학으로 받을 때 비교 */
  const compareBase = mainPay;
  const compare = ['work', 'other', 'exempt'].map((type) => {
    if (type === 'work') {
      const ins = fourInsurance(compareBase, { employment });
      const annualWork = compareBase * 12;
      const tax = annualTax({ workAnnual: annualWork, otherIncomeAnnual: 0, dependents, employment });
      const monthlyTax = tax.totalTax / 12;
      return { type, label: '근로소득', gross: compareBase, net: compareBase - ins.total - monthlyTax, deductions: ins.total + monthlyTax };
    }
    if (type === 'other') {
      const tax = compareBase * RATES.otherWithholding;
      return { type, label: '기타소득', gross: compareBase, net: compareBase - tax, deductions: tax };
    }
    return { type, label: '비과세 장학금', gross: compareBase, net: compareBase, deductions: 0 };
  });

  return {
    process: proc,
    unitPay,
    rate,
    mainPay,
    rows,
    gross,
    taxableWork,
    taxableOther,
    exempt,
    insurance,
    monthly: {
      gross,
      insurance: insurance.total,
      tax: withholdingMonthly,
      workTax: monthlyWorkTax,
      otherTax: monthlyOtherTax,
      net: netMonthly
    },
    annual: {
      net: netAnnual,
      gross: gross * 12,
      combined,
      workOnly,
      withheld: withheldAnnual,
      settlement,
      refund: Math.max(0, -settlement),
      extraDue: Math.max(0, settlement)
    },
    filing: {
      hasWork,
      hasOther,
      otherIncomeAnnual,
      aggregateRequired,
      note: buildFilingNote({ hasWork, hasOther, aggregateRequired, otherIncomeAnnual })
    },
    eitc,
    compare
  };
}

function buildFilingNote({ hasWork, hasOther, aggregateRequired, otherIncomeAnnual }) {
  const man = Math.round(otherIncomeAnnual / 10000);
  if (!hasOther && hasWork) {
    return '근로소득만 있으면 회사(대학)의 연말정산으로 끝나고 5월에 따로 신고하지 않습니다. 다만 부양가족·의료비·월세 같은 공제를 빠뜨렸다면 경정청구로 돌려받을 수 있습니다.';
  }
  if (hasOther && !hasWork) {
    return aggregateRequired
      ? `기타소득금액이 약 ${man}만 원으로 300만 원을 넘어 5월 종합소득세 신고 대상입니다. 원천징수된 8.8%와 실제 세액의 차이를 정산합니다.`
      : `기타소득금액이 약 ${man}만 원으로 300만 원 이하입니다. 분리과세로 종결하면 5월 신고 의무가 없고, 종합과세를 선택하면 아래처럼 환급될 수 있습니다.`;
  }
  if (hasOther && hasWork) {
    return aggregateRequired
      ? `근로소득에 기타소득이 더해져 기타소득금액이 약 ${man}만 원입니다. 300만 원을 넘어 5월에 근로소득과 합산 신고해야 합니다.`
      : `근로소득은 연말정산으로 끝나고, 기타소득금액 약 ${man}만 원은 300만 원 이하라 분리과세로 종결할 수 있습니다. 합산 신고를 선택하면 아래 추정치가 적용됩니다.`;
  }
  return '소득을 입력하면 5월 신고 안내가 표시됩니다.';
}

/* 표시용 포맷 -------------------------------------------------------------- */
export function manwon(v) {
  const n = Math.round((v || 0) / 10000);
  return `${n.toLocaleString('ko-KR')}만`;
}

export function wonText(v) {
  return `${Math.round(v || 0).toLocaleString('ko-KR')}원`;
}
