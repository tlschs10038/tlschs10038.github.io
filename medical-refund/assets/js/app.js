/**
 * app.js — 병원비·실손 환급 계산 화면.
 */

import { calcRefund, coveredRate, HOSPITALS, PLANS, gen4Loading } from './core.js';

const form = document.getElementById('refund-form');
const won = (v) => (Math.round(v) || 0).toLocaleString('ko-KR') + '원';
const pct = (v) => (v * 100).toFixed(0) + '%';

const num = (v) => Math.max(0, Number(String(v).replace(/[^0-9]/g, '')) || 0);

function read() {
  const f = new FormData(form);
  return {
    hospital: f.get('hospital') || 'clinic',
    inpatient: f.get('visit') === 'inpatient',
    covered: num(f.get('covered')),
    uncovered: num(f.get('uncovered')),
    plan: Number(f.get('plan')) || 4,
  };
}

function render() {
  const input = read();
  const r = calcRefund(input);
  const plan = PLANS[input.plan];
  const box = document.getElementById('refund-result');

  box.querySelector('#final-self').textContent = won(r.finalSelf);
  box.querySelector('#refund-rate').textContent = r.payout > 0 ? `병원비의 ${pct(r.refundRate)} 환급` : '환급금 없음';
  box.querySelector('#plan-note').textContent = plan.note;

  const rows = [
    ['총 진료비', r.total, `${HOSPITALS[input.hospital].label} ${input.inpatient ? '입원' : '외래'}`],
    ['건강보험 급여 본인부담', r.coveredSelf, `급여 ${won(r.covered)} × ${pct(r.rate)}`],
    ['비급여 본인부담', r.uncovered, '건강보험 미적용 전액'],
    ['실손 환급 (급여)', r.payoutCovered, `공제 ${won(r.deductibleCovered)}`],
    ['실손 환급 (비급여)', r.payoutUncovered, `공제 ${won(r.deductibleUncovered)}`],
  ];

  const ledger = box.querySelector('.ledger');
  ledger.textContent = '';
  for (const [label, value, note] of rows) {
    const row = document.createElement('div');
    const dt = document.createElement('dt');
    dt.textContent = label;
    if (note) {
      const small = document.createElement('span');
      small.className = 'row-note';
      small.textContent = note;
      dt.append(small);
    }
    const dd = document.createElement('dd');
    dd.textContent = (label.startsWith('실손') ? '− ' : '') + won(value);
    if (label.startsWith('실손')) dd.className = 'is-minus';
    row.append(dt, dd);
    ledger.append(row);
  }
  const sum = document.createElement('div');
  sum.className = 'is-total';
  const sdt = document.createElement('dt');
  sdt.textContent = '실손 청구 후 최종 부담';
  const sdd = document.createElement('dd');
  sdd.textContent = won(r.finalSelf);
  sum.append(sdt, sdd);
  ledger.append(sum);

  const warn = box.querySelector('#refund-warn');
  if (r.payout <= 0) {
    warn.hidden = false;
    warn.textContent = '공제금액이 본인부담보다 커서 예상 환급금이 없습니다. 통원 공제(1만~3만 원)보다 진료비가 작은 경우입니다.';
  } else {
    warn.hidden = true;
  }

  const loading = box.querySelector('#loading');
  const g4 = gen4Loading(r.payoutUncovered);
  loading.textContent = '';
  if (input.plan === 4) {
    loading.append(document.createTextNode(`4세대 비급여 특약: 지난 1년 비급여 수령액 ${won(r.payoutUncovered)}이면 `));
    const b = document.createElement('b');
    b.textContent = g4.label;
    loading.append(b, document.createTextNode(' 구간입니다(연간 누적 기준, 중증질환 제외).'));
  } else if (input.plan === 5) {
    loading.textContent = '5세대는 비중증 비급여(도수치료·주사제 등)에 자기부담 50%·공제 5만 원이 적용되고, 이용량에 따라 보험료가 할인·할증됩니다.';
  } else {
    loading.textContent = '1~3세대는 비급여 이용량에 따른 보험료 할인·할증이 없습니다.';
  }

  document.body.dataset.payout = String(r.payout);
  document.body.dataset.self = String(r.finalSelf);
}

form.addEventListener('input', render);
form.addEventListener('change', render);
form.addEventListener('submit', (e) => e.preventDefault());
document.getElementById('reset-form')?.addEventListener('click', () => {
  form.reset();
  render();
});

/* 세대 선택 도우미: 가입연도 → 세대 */
const yearPick = document.getElementById('year-pick');
const planSelect = document.getElementById('plan');
if (yearPick && planSelect) {
  yearPick.addEventListener('change', () => {
    if (yearPick.value) {
      planSelect.value = yearPick.value;
      render();
    }
  });
}

render();
window.__refund = { read, render };
