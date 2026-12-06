/**
 * core.test.js — 생활 계산기 계산 로직 단위 테스트.
 *   node tests/core.test.js
 * 외부 패키지 없이 assert 만 쓴다.
 */
const assert = require('node:assert');
const C = require('../assets/js/core.js');

let pass = 0;
const eq = (name, actual, expected, tol = 0.5) => {
  const ok = Math.abs(actual - expected) <= tol;
  if (!ok) console.error(`✗ ${name} — ${actual} (기대 ${expected})`);
  else pass++;
  assert.ok(ok, name);
};

/* ---------- 실업급여 (2026년 기준) ---------- */
{
  const r = C.unemployment({ monthlyWage: 3000000, dailyHours: 8, age: 30, insuredYears: 3 });
  eq('실업급여 1일 평균임금', r.dailyAvg, 97826, 1);
  eq('실업급여 하한액', r.floor, 66048);
  eq('실업급여 상한액', r.cap, 68100);
  eq('실업급여 3백만원 → 하한액 적용', r.dailyBenefit, 66048);
  assert.equal(r.basis, '하한액');
  assert.equal(r.benefitDays, 180);
  eq('실업급여 총액', r.total, 66048 * 180, 1);

  const high = C.unemployment({ monthlyWage: 4000000, dailyHours: 8, age: 30, insuredYears: 3 });
  eq('실업급여 4백만원 → 상한액', high.dailyBenefit, 68100);
  assert.equal(high.basis, '상한액');

  const mid = C.unemployment({ monthlyWage: 3450000, dailyHours: 8, age: 30, insuredYears: 3 });
  eq('실업급여 60% 구간', mid.dailyBenefit, 67500, 1);
  assert.equal(mid.basis, '평균임금의 60%');

  const senior = C.unemployment({ monthlyWage: 3000000, dailyHours: 8, age: 55, insuredYears: 12 });
  assert.equal(senior.benefitDays, 270);
  const junior = C.unemployment({ monthlyWage: 3000000, dailyHours: 8, age: 25, insuredYears: 0.5 });
  assert.equal(junior.benefitDays, 120);
  const part = C.unemployment({ monthlyWage: 1200000, dailyHours: 4, age: 30, insuredYears: 1 });
  eq('단시간 하한액(4시간)', part.floor, 33024);
  eq('단시간 실업급여', part.dailyBenefit, 33024);
}

/* ---------- 전월세 전환 ---------- */
{
  const r = C.rentConversion({ deposit: 300000000, keepDeposit: 50000000, monthlyRent: 0, rate: 5.25 });
  eq('전세 3억 - 보증금 5천 → 월세', r.convertedMonthly, 1093750, 1);
  eq('법정 상한(기준금리 3.25 + 2)', r.legalCap, 5.25, 0.001);
  assert.equal(r.overCap, false);

  const back = C.rentConversion({ deposit: 0, keepDeposit: 50000000, monthlyRent: 1093750, rate: 5.25 });
  eq('월세 → 전세 복원', back.convertedDeposit, 300000000, 1);

  const over = C.rentConversion({ deposit: 100000000, keepDeposit: 0, monthlyRent: 0, rate: 7 });
  assert.equal(over.overCap, true);
}

/* ---------- 중개보수 ---------- */
{
  const s1 = C.brokerage({ kind: 'sale', price: 500000000 });
  eq('매매 5억 × 0.4%', s1.fee, 2000000);
  assert.equal(s1.ratePct, 0.4);

  const s2 = C.brokerage({ kind: 'sale', price: 30000000 });
  eq('매매 3천 × 0.6%', s2.fee, 180000);

  const s3 = C.brokerage({ kind: 'sale', price: 1200000000 });
  eq('매매 12억 × 0.6%', s3.fee, 7200000);

  const j1 = C.brokerage({ kind: 'lease', deposit: 300000000 });
  eq('전세 3억 × 0.3%', j1.fee, 900000);

  const w1 = C.brokerage({ kind: 'lease', deposit: 10000000, monthlyRent: 500000 });
  eq('월세 1천/50만 환산', w1.amount, 60000000);
  eq('월세 중개보수', w1.fee, 240000);

  const w2 = C.brokerage({ kind: 'lease', deposit: 5000000, monthlyRent: 300000 });
  eq('소액 월세 ×70 재계산', w2.amount, 26000000);
  eq('소액 월세 중개보수', w2.fee, 130000);

  const vat = C.brokerage({ kind: 'sale', price: 500000000, vat: true });
  eq('부가세 10%', vat.vat, 200000);
  eq('부가세 포함 총액', vat.total, 2200000);

  const nego = C.brokerage({ kind: 'sale', price: 500000000, rateOverride: 0.3 });
  eq('협의 요율 0.3%', nego.fee, 1500000);
  const noCap = C.brokerage({ kind: 'sale', price: 500000000, rateOverride: 0.9 });
  assert.equal(noCap.ratePct, 0.4, '상한요율을 넘는 협의 요율은 잘린다');
}

console.log(`✓ 생활 계산기 단위 테스트 ${pass}개 통과`);
