/**
 * app.js — 연말정산 미리보기 화면.
 * 모든 계산은 core.js의 순수 함수에서 한다. 서버 전송 없음.
 */

import { evaluate, savingActions, toWon } from './core.js';

const form = document.getElementById('tax-form');
const ledgerBody = document.getElementById('ledger-body');
const checklist = document.getElementById('checklist');

const el = (id) => document.getElementById(id);
let autoWithheld = 0;
let manualTouched = false;
const digits = (v) => Number(String(v == null ? '' : v).replace(/[^0-9]/g, '')) || 0;
const man = (v) => digits(v) * 10_000;
const signed = (v) => (v < 0 ? '− ' : '') + toWon(Math.abs(v));

function readForm() {
  const f = new FormData(form);
  const mode = f.get('withhold-mode') === 'manual' ? 'manual' : 'auto';
  return {
    gross: man(f.get('gross')),
    dependents: digits(f.get('dependents')),
    children: digits(f.get('children')),
    credit: man(f.get('credit')),
    debit: man(f.get('debit')),
    transit: man(f.get('transit')),
    market: man(f.get('market')),
    monthly: man(f.get('monthly')),
    months: digits(f.get('months')),
    savings: man(f.get('savings')),
    pension: man(f.get('pension')),
    irp: man(f.get('irp')),
    homeless: f.get('homeless') === 'on',
    married: f.get('married') === 'on',
    withholdMode: mode,
    withheld: mode === 'manual' ? digits(f.get('withheld')) : 0,
  };
}

function row(label, note, value, opts = {}) {
  const tr = document.createElement('tr');
  if (opts.key) tr.className = 'is-key';
  const th = document.createElement('th');
  th.scope = 'row';
  th.textContent = label;
  const tdNote = document.createElement('td');
  tdNote.textContent = note || '';
  const tdVal = document.createElement('td');
  tdVal.textContent = opts.raw ? String(value) : signed(value);
  tr.append(th, tdNote, tdVal);
  ledgerBody.append(tr);
}

function renderLedger(inp, r) {
  ledgerBody.textContent = '';
  const cardNote =
    r.card.minUse > 0
      ? `사용 ${toWon(r.card.usage)} − 문턱 ${toWon(r.card.minUse)}`
      : `사용 ${toWon(r.card.usage)}`;

  row('총급여', '비과세 소득 제외', r.gross);
  row('근로소득공제', '소득세법 §47 구간별 공제', -r.earnedDeduction);
  row('근로소득금액', '총급여 − 근로소득공제', r.earnedIncome, { key: true });
  row(
    '인적공제',
    `본인 1 + 부양가족 ${r.dependents}명 × 150만 원`,
    -(1 + r.dependents) * 1_500_000,
  );
  row('4대보험료', '국민연금·건강·장기요양·고용 근로자 부담(추정)', -r.social.total);
  row('신용카드 등 소득공제', cardNote, -r.card.amount);
  if (r.savings.amount > 0) {
    row('주택청약 소득공제', `납입 ${toWon(r.savings.base)} × 40%`, -r.savings.amount);
  }
  row('과세표준', '근로소득금액 − 소득공제 합계', r.taxBase, { key: true });
  row('산출세액', `과세표준 × ${r.marginalRate * 100}% − 누진공제`, r.calculatedTax);
  row('근로소득세액공제', `산출세액의 55%·30%, 한도 ${toWon(r.wageLimit)}`, -r.wageCredit);
  if (r.pensionCredit > 0) {
    row('연금계좌 세액공제', `${toWon(r.pensionBase)} × ${r.pensionRate * 100}%`, -r.pensionCredit);
  }
  if (r.rent.amount > 0) {
    row('월세 세액공제', `${toWon(r.rent.target)} × ${Math.round(r.rent.rate * 100)}%`, -r.rent.amount);
  }
  if (r.marriageCredit > 0) {
    row('혼인 세액공제', '2026년 혼인신고 1회', -r.marriageCredit);
  }
  row('결정세액', '산출세액 − 세액공제', r.determinedTax, { key: true });
  row(
    r.withheldEstimated ? '기납부세액 (추정)' : '기납부세액 (입력)',
    r.withheldEstimated ? '특별공제 없이 원천징수했다고 보고 계산' : '원천징수영수증의 소득세',
    r.withheld,
  );
  row('차액', '기납부 − 결정세액', r.taxDiff);
  row('지방소득세', '차액의 10%', r.localTax);
  row('최종 환급액', '차액 + 지방소득세', r.refundTotal, { key: true });
}

function renderChecklist(inp) {
  const actions = savingActions(inp, new Date());
  checklist.textContent = '';
  for (const a of actions) {
    const li = document.createElement('li');
    li.className = `check-item is-${a.tone}`;
    const label = document.createElement('span');
    label.className = 'check-label';
    label.textContent = a.label;
    const text = document.createElement('span');
    text.className = 'check-text';
    text.textContent = a.text;
    const amount = document.createElement('span');
    amount.className = 'check-amount';
    amount.textContent =
      a.amount > 0 ? `+${toWon(a.amount)}` : a.amount < 0 ? `−${toWon(-a.amount)}` : '—';
    const note = document.createElement('span');
    note.className = 'check-note';
    note.textContent = a.note;
    li.append(label, text, amount, note);
    checklist.append(li);
  }
}

function render() {
  const inp = readForm();
  const r = evaluate(inp);

  el('refund-total').textContent = signed(r.refundTotal);
  el('refund-total').classList.toggle('is-minus', r.refundTotal < 0);
  el('refund-label').textContent =
    r.refundTotal < 0 ? '예상 추가납부액 (지방소득세 포함)' : '예상 환급액 (지방소득세 포함)';

  const badge = el('refund-badge');
  badge.classList.remove('is-warn', 'is-plain');
  if (r.refundTotal > 0) {
    badge.textContent = r.withheldEstimated ? '지방소득세 포함 · 기납부 자동 추정' : '지방소득세 포함';
  } else if (r.refundTotal < 0) {
    badge.textContent = '지방소득세 포함 · 추가 납부 예상';
    badge.classList.add('is-warn');
  } else {
    badge.textContent = '환급·추가납부 없음';
    badge.classList.add('is-plain');
  }

  if (r.withheldEstimated) autoWithheld = r.withheld;
  el('sub-determined').textContent = toWon(r.determinedTax);
  el('sub-withheld').textContent = toWon(r.withheld) + (r.withheldEstimated ? ' (추정)' : '');
  el('sub-base').textContent = toWon(r.taxBase);

  const capWarn = el('cap-warn');
  const over = r.creditSum - r.calculatedTax;
  if (r.calculatedTax > 0 && over > 0) {
    capWarn.hidden = false;
    capWarn.textContent = `세액공제 합계 ${toWon(r.creditSum)}이 산출세액 ${toWon(r.calculatedTax)}을 넘습니다. 넘는 ${toWon(over)}은 공제되지 않았습니다(이월 없음).`;
  } else {
    capWarn.hidden = true;
  }

  const zeroWarn = el('zero-warn');
  if (r.calculatedTax === 0 && r.gross > 0) {
    zeroWarn.hidden = false;
    zeroWarn.textContent =
      '산출세액이 0원입니다. 소득공제·세액공제를 더 받아도 돌려받을 세금이 없습니다. 총급여와 부양가족 수를 확인해 보세요.';
  } else {
    zeroWarn.hidden = true;
  }

  renderLedger(inp, r);
  renderChecklist(inp);

  document.body.dataset.refund = String(r.refundTotal);
  document.body.dataset.determined = String(r.determinedTax);
  document.body.dataset.withheld = String(r.withheld);
  document.body.dataset.taxbase = String(r.taxBase);
}

/* 기납부세액 입력 방식 전환 */
function syncWithholdMode() {
  const manual = form.querySelector('input[name="withhold-mode"]:checked').value === 'manual';
  el('withheld-field').hidden = !manual;
  el('auto-note').hidden = manual;
}
form.querySelectorAll('input[name="withhold-mode"]').forEach((r) =>
  r.addEventListener('change', () => {
    const manual = form.querySelector('input[name="withhold-mode"]:checked').value === 'manual';
    const field = form.querySelector('input[name="withheld"]');
    if (manual && !manualTouched && (digits(field.value) === 0 || field.value === '')) {
      field.value = String(autoWithheld); // 자동 추정값에서 시작해 고치기 쉽게
      manualTouched = true;
    }
    syncWithholdMode();
    render();
  }),
);

form.addEventListener('input', render);
form.addEventListener('change', render);
form.addEventListener('submit', (e) => e.preventDefault());

el('reset-form').addEventListener('click', () => {
  form.reset();
  manualTouched = false;
  syncWithholdMode();
  render();
});

/* 만 원 단위로 넣지 않은 값 알림 */
const grossField = form.querySelector('input[name="gross"]');
grossField.addEventListener('blur', () => {
  const v = digits(grossField.value);
  if (v > 100_000) {
    grossField.setAttribute('aria-invalid', 'true');
    grossField.setCustomValidity('만 원 단위로 입력하세요. 4,500만 원은 4500입니다.');
  } else {
    grossField.removeAttribute('aria-invalid');
    grossField.setCustomValidity('');
  }
});

syncWithholdMode();
render();
window.__tax = { readForm, render };
