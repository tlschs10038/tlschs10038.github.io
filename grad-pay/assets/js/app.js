/* grad-pay — 화면 연결. 계산은 core.js, 여기서는 읽고 그리기만 한다. */
import { calculate, PROCESS } from './core.js';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const won = (v) => `${Math.round(v || 0).toLocaleString('ko-KR')}원`;
const wonShort = (v) => {
  const n = Math.round(v || 0);
  if (Math.abs(n) >= 100000000) return `${(n / 100000000).toFixed(n % 100000000 === 0 ? 0 : 2)}억 원`;
  return `${Math.round(n / 10000).toLocaleString('ko-KR')}만 원`;
};

const form = $('#pay-form');
const els = {
  unitHint: $('#unit-hint'),
  unit: $('[name="unitPay"]'),
  rate: $('[name="rate"]'),
  rateOut: $('#rate-out'),
  mainPay: $('#main-pay'),
  processNote: $('#process-note'),
  employmentWrap: $('#employment-wrap'),
  employment: $('[name="employment"]'),
  bk21: $('[name="bk21"]'),
  bk21Hint: $('#bk21-hint'),
  ta: $('[name="ta"]'),
  taType: $('[name="taType"]'),
  project: $('[name="project"]'),
  projectType: $('[name="projectType"]'),
  dependents: $('[name="dependents"]'),
  household: $('[name="household"]'),
  assets: $('[name="assetsUnder"]'),
  netMonth: $('#net-month'),
  netYear: $('#net-year'),
  insuranceRows: $('#insurance-rows'),
  ledger: $('#ledger'),
  rowsList: $('#rows-list'),
  refundLabel: $('#refund-label'),
  refundAmount: $('#refund-amount'),
  refundNote: $('#refund-note'),
  annualTable: $('#annual-table'),
  eitcBadge: $('#eitc-badge'),
  eitcAmount: $('#eitc-amount'),
  eitcChecks: $('#eitc-checks'),
  eitcNote: $('#eitc-note'),
  filingNote: $('#filing-note'),
  compareBody: $('#compare-body'),
  warn: $('#calc-warn'),
  msNet: $('#ms-net'),
  msSettle: $('#ms-settle')
};

const parseMoney = (v) => Number(String(v ?? '').replace(/[^\d]/g, '')) || 0;
const formatMoney = (n) => (n ? Number(n).toLocaleString('ko-KR') : '');

/* 숫자 입력은 편집할 때는 숫자만, 포커스가 빠지면 천 단위 쉼표를 붙인다 */
$$('[data-money]').forEach((el) => {
  el.addEventListener('focus', () => el.select());
  el.addEventListener('blur', () => {
    el.value = formatMoney(parseMoney(el.value));
    update();
  });
});

const lastSuggested = { value: PROCESS.master.suggest };

function readForm() {
  const fd = new FormData(form);
  return {
    process: fd.get('process') || 'master',
    unitPay: fd.get('unitPay'),
    rate: fd.get('rate'),
    mainType: fd.get('mainType') || 'other',
    employment: fd.get('employment') === 'on',
    extras: {
      bk21: fd.get('bk21'),
      ta: fd.get('ta'),
      taType: fd.get('taType') || 'other',
      project: fd.get('project'),
      projectType: fd.get('projectType') || 'other'
    },
    dependents: fd.get('dependents'),
    household: fd.get('household') || 'single',
    assetsUnder: fd.get('assetsUnder') === 'on'
  };
}

function syncProcessMeta() {
  const key = new FormData(form).get('process') || 'master';
  const proc = PROCESS[key] || PROCESS.master;
  els.unitHint.textContent = `${proc.name} 참고 범위 ${wonShort(proc.refMin)}~${wonShort(proc.refMax)} (대학·과제별 차이 큼)`;
  els.processNote.textContent = proc.basis;
  if (proc.bk21 > 0) {
    els.bk21Hint.textContent = `BK21 FOUR 참여 시 월 ${Math.round(proc.bk21 / 10000)}만 원 안팎(비과세). 미참여면 0.`;
  } else {
    els.bk21Hint.textContent = '박사후연구원은 BK21 연구장학금 대상이 아닙니다.';
  }
}

function syncTypeVisibility() {
  const mainType = new FormData(form).get('mainType') || 'other';
  els.employmentWrap.hidden = mainType !== 'work';
  if (mainType !== 'work') els.employment.checked = false;
}

function syncRate() {
  els.rateOut.textContent = `${els.rate.value}%`;
}

function bank(ok) {
  return ok ? '<span class="tick ok" aria-hidden="true">✓</span>' : '<span class="tick no" aria-hidden="true">·</span>';
}

function render(result) {
  const { monthly, annual, insurance, eitc, filing } = result;

  els.netMonth.textContent = won(monthly.net);
  els.netYear.textContent = `연 ${won(annual.net)} · 세전 ${won(monthly.gross)}`;
  els.msNet.textContent = won(monthly.net);
  els.msSettle.textContent = annual.settlement < -10 ? `+${won(annual.refund)}` : annual.settlement > 10 ? `-${won(annual.extraDue)}` : '0원';
  els.msSettle.className = annual.settlement < -10 ? 'is-refund' : annual.settlement > 10 ? 'is-due' : '';

  els.insuranceRows.innerHTML = insurance.total > 0
    ? [
      ['국민연금 (4.75%)', insurance.pension],
      ['건강보험 (3.595%)', insurance.health],
      ['장기요양 (0.4724%)', insurance.ltc],
      ['고용보험 (0.9%)', insurance.employment]
    ].map(([k, v]) => `<div class="kv"><dt>${k}</dt><dd>${won(v)}</dd></div>`).join('')
    : '<p class="mini-note">근로소득이 없으면 4대보험이 붙지 않습니다. 기타소득은 8.8% 원천징수로 끝납니다.</p>';

  els.ledger.innerHTML = [
    ['월 세전 합계', monthly.gross, ''],
    ...(result.exempt > 0 ? [['그중 비과세 장학금', result.exempt, 'muted']] : []),
    ['4대보험 (근로자 부담)', -insurance.total, insurance.total ? '' : 'muted'],
    ['원천징수 소득세', -monthly.tax, monthly.tax ? '' : 'muted'],
    ['월 실수령액', monthly.net, 'strong']
  ].map(([k, v, cls]) => `<div class="kv ${cls}"><dt>${k}</dt><dd>${v === 0 ? '0원' : v > 0 ? won(v) : `-${won(-v)}`}</dd></div>`).join('');

  els.rowsList.innerHTML = result.rows.map((r) => `
    <li class="income-row">
      <div class="ir-main"><b>${r.label}</b><span class="ir-note">${r.note}</span></div>
      <span class="chip chip-${r.type}">${r.type === 'work' ? '근로' : r.type === 'exempt' ? '비과세' : '기타'}</span>
      <strong class="ir-amt">${won(r.amount)}</strong>
    </li>`).join('');

  const settle = annual.settlement;
  const isRefund = settle < -10;
  const isDue = settle > 10;
  els.refundLabel.textContent = isRefund ? '5월 종합소득세 환급 예상' : isDue ? '5월 추가 납부 예상' : '5월 정산 예상';
  els.refundAmount.textContent = isRefund ? `+${won(annual.refund)}` : isDue ? `-${won(annual.extraDue)}` : '0원';
  els.refundAmount.className = `settle-amount ${isRefund ? 'is-refund' : isDue ? 'is-due' : ''}`;
  els.refundNote.textContent = isRefund
    ? '원천징수된 세금이 실제 세액보다 많아 돌려받는 경우입니다.'
    : isDue
      ? '기타소득 원천징수(8.8%)가 누진세율보다 낮아 5월에 더 내는 경우입니다.'
      : '원천징수와 실제 세액이 비슷합니다.';

  els.annualTable.innerHTML = `
    <div class="kv"><dt>연간 세전 소득</dt><dd>${won(annual.gross)}</dd></div>
    <div class="kv"><dt>근로소득공제</dt><dd>-${won(annual.combined.workDeduction)}</dd></div>
    <div class="kv"><dt>기타소득금액 (필요경비 60%)</dt><dd>${won(annual.combined.otherIncomeAnnual)}</dd></div>
    <div class="kv"><dt>기본공제 (본인+${Math.max(0, Math.round(Number(els.dependents.value) || 0))}명)</dt><dd>-${won(annual.combined.deductions.basic)}</dd></div>
    <div class="kv"><dt>연금·건강보험료 공제</dt><dd>-${won(annual.combined.deductions.pension + annual.combined.deductions.health)}</dd></div>
    <div class="kv"><dt>과세표준</dt><dd>${won(annual.combined.taxBase)}</dd></div>
    <div class="kv"><dt>산출세액 (${Math.round(annual.combined.marginalRate * 100)}% 구간)</dt><dd>${won(annual.combined.calculatedTax)}</dd></div>
    <div class="kv"><dt>세액공제 (근로+표준)</dt><dd>-${won(annual.combined.workTaxCredit + annual.combined.standardTaxCredit)}</dd></div>
    <div class="kv"><dt>결정세액 + 지방소득세</dt><dd>${won(annual.combined.totalTax)}</dd></div>
    <div class="kv"><dt>이미 원천징수된 세금</dt><dd>${won(annual.withheld)}</dd></div>`;

  const badgeClass = eitc.eligible ? (eitc.estimate > 0 ? 'ok' : 'mid') : 'no';
  els.eitcBadge.className = `badge badge-${badgeClass}`;
  els.eitcBadge.textContent = eitc.eligible ? (eitc.estimate > 0 ? '받을 가능성 높음' : '요건은 맞지만 지급액 없음') : '요건 미충족';
  els.eitcAmount.textContent = eitc.eligible && eitc.estimate > 0 ? `약 ${wonShort(eitc.estimate)}` : '—';
  els.eitcChecks.innerHTML = eitc.checks.map((c) => `
    <li class="${c.ok ? 'ok' : 'no'}">${bank(c.ok)}<div><b>${c.label}</b><span>${c.detail}</span></div></li>`).join('');
  els.eitcNote.textContent = `${eitc.household} · 총소득 ${won(eitc.totalIncome)} · 최대 ${wonShort(eitc.maxAmount)} 기준(추정)`;

  els.filingNote.textContent = filing.note;

  els.compareBody.innerHTML = result.compare.map((c) => {
    const pct = c.gross > 0 ? (c.deductions / c.gross) * 100 : 0;
    const width = Math.min(100, pct * 10);
    return `
    <tr>
      <th scope="row">${c.label}</th>
      <td class="bar-cell">
        <span class="bar ${pct === 0 ? 'bar-zero' : ''}" style="width:${width}%"></span>
        <span class="bar-note">${pct === 0 ? '공제·세금 없음' : `세전의 ${pct.toFixed(1)}% · ${won(c.deductions)}`}</span>
      </td>
      <td class="num">${won(c.net)}</td>
    </tr>`;
  }).join('');

  els.mainPay.textContent = won(result.mainPay);
  els.warn.hidden = result.gross > 0;
}

function update() {
  syncProcessMeta();
  syncTypeVisibility();
  syncRate();
  const input = readForm();
  const result = calculate(input);
  render(result);
}

/* 과정을 바꾸면 아직 손대지 않은 단가만 참고값으로 바꾼다 */
form.addEventListener('change', (e) => {
  if (e.target.name === 'process') {
    const proc = PROCESS[e.target.value] || PROCESS.master;
    const cur = parseMoney(els.unit.value);
    if (cur === lastSuggested.value) {
      els.unit.value = formatMoney(proc.suggest);
      lastSuggested.value = proc.suggest;
    }
    if (parseMoney(els.bk21.value) === 0) {
      /* 장학금은 사용자가 직접 켜야 한다. 자동으로 넣지 않는다. */
    }
  }
  if (e.target.name === 'mainType') syncTypeVisibility();
  update();
});

form.addEventListener('input', update);

$('#reset-form').addEventListener('click', () => {
  form.reset();
  els.unit.value = formatMoney(PROCESS.master.suggest);
  lastSuggested.value = PROCESS.master.suggest;
  els.rate.value = 100;
  update();
});

/* 소득 유형 비교표의 기준 금액을 주 과제 금액과 맞춘다 */
update();

/* 테마 토글 */
(() => {
  const b = $('[data-theme-toggle]');
  if (!b) return;
  b.addEventListener('click', () => {
    const cur = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    const next = cur === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try { localStorage.setItem('calc.theme', next); } catch (err) { /* 저장 실패는 무시 */ }
    b.setAttribute('aria-label', next === 'dark' ? '라이트 모드로 보기' : '다크 모드로 보기');
  });
})();

/* 인쇄용 */
$('#print-btn')?.addEventListener('click', () => window.print());
