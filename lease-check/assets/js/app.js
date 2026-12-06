/**
 * app.js — 입력 즉시 안전진단·이사 비용 계산.
 */

import {
  hugCheck,
  safetyLevel,
  jeonseRatio,
  burdenRatio,
  brokerage,
  priorityRepayment,
  moveCost,
  MAN,
} from './core.js';

const form = document.getElementById('lease-form');
const num = (v) => Math.max(0, Number(String(v).replace(/[^0-9]/g, '')) || 0);
const won = (v) => (Math.round(v) || 0).toLocaleString('ko-KR') + '원';
const pct = (v) => (v * 100).toFixed(1) + '%';

function read() {
  const f = new FormData(form);
  const get = (k) => num(f.get(k));
  return {
    deposit: get('deposit') * MAN,
    monthly: get('monthly') * MAN,
    price: get('price') * MAN,
    publicPrice: get('publicPrice') * MAN,
    senior: get('senior') * MAN,
    kind: f.get('kind') || 'apartment',
    capital: f.get('capital') === 'yes',
    region: f.get('region') || 'seoul',
    moving: get('moving') * MAN,
    cleaning: get('cleaning') * MAN,
    admin: get('admin') * MAN,
    insurance: f.get('insurance') === 'yes',
  };
}

const levelText = {
  green: '지금 조건이면 보증보험과 경매 상황 모두에서 상대적으로 안전한 편입니다.',
  amber: '가입은 가능하지만 여유가 크지 않습니다. 계약 전에 근저당 말소와 시세를 한 번 더 확인하세요.',
  red: '보증보험 가입이 어렵거나 전세가율이 위험한 수준입니다. 계약을 다시 검토하는 편이 좋습니다.',
  none: '값을 입력하면 바로 진단합니다.',
};

function renderSafety() {
  const d = read();
  const hug = hugCheck(d);
  const level = safetyLevel({ ...d, hug });
  const box = document.getElementById('safety-result');

  const signal = box.querySelector('.signal');
  signal.className = `signal signal-${level.level}`;
  box.querySelector('#signal-label').textContent = level.label;
  box.querySelector('#signal-text').textContent = levelText[level.level];

  box.querySelector('#jr').textContent = d.price ? pct(jeonseRatio(d.deposit, d.price)) : '—';
  box.querySelector('#br').textContent = d.price ? pct(burdenRatio(d.deposit, d.senior, d.price)) : '—';
  box.querySelector('#jr-bar').style.width = `${Math.min(100, jeonseRatio(d.deposit, d.price) * 100)}%`;
  box.querySelector('#br-bar').style.width = `${Math.min(100, burdenRatio(d.deposit, d.senior, d.price) * 100)}%`;

  const hugBox = box.querySelector('#hug');
  hugBox.textContent = '';
  const hugTitle = document.createElement('p');
  hugTitle.className = 'check-title';
  hugTitle.textContent = hug.ok ? 'HUG 전세보증금반환보증 · 가입 가능성 있음' : 'HUG 전세보증금반환보증 · 가입 어려움';
  hugBox.append(hugTitle);

  const hugList = document.createElement('ul');
  hugList.className = 'check-list';
  if (d.price || d.publicPrice) {
    const basisLabel = d.kind === 'non-apartment' && d.publicPrice ? '공시가격 × 140%' : '입력한 매매가';
    hugList.append(li(`보증 한도 ${won(hug.limit)} (${basisLabel} 기준)`));
    hugList.append(li(`보증금 한도 ${hug.depositCap === 700000000 ? '수도권 7억 원' : '수도권 외 5억 원'}`));
    for (const r of hug.reasons) hugList.append(li(r, 'is-bad'));
    if (hug.ok) {
      hugList.append(li('세 가지 숫자 요건을 모두 충족합니다. 실제 가입은 HUG 심사로 확정됩니다.'));
    }
  } else {
    hugList.append(li('매매가(또는 KB시세)를 입력하면 보증 한도를 계산합니다.'));
  }
  hugBox.append(hugList);

  const pr = priorityRepayment(d.region, d.deposit, d.price);
  const prBox = box.querySelector('#priority');
  prBox.textContent = '';
  const prTitle = document.createElement('p');
  prTitle.className = 'check-title';
  prTitle.textContent = '소액임차인 최우선변제';
  prBox.append(prTitle);
  const prList = document.createElement('ul');
  prList.className = 'check-list';
  prList.append(li(`${pr.label} 기준: 보증금 ${won(pr.limit)} 이하`));
  if (!d.deposit) {
    prList.append(li('보증금을 입력하면 대상 여부를 계산합니다.'));
  } else if (pr.eligible) {
    prList.append(li(`대상입니다. 경매 시 최대 ${won(pr.payout)}을 근저당권자보다 먼저 배당받을 수 있습니다.`));
  } else {
    prList.append(li('보증금이 기준을 넘어 소액임차인 최우선변제 대상이 아닙니다.', 'is-bad'));
  }
  prBox.append(prList);

  document.body.dataset.level = level.level;
  document.body.dataset.hug = hug.ok ? 'ok' : 'no';
}

function li(text, cls) {
  const el = document.createElement('li');
  if (cls) el.className = cls;
  el.textContent = text;
  return el;
}

function renderCost() {
  const d = read();
  const c = moveCost(d);
  const b = brokerage(d.deposit, d.monthly);
  const box = document.getElementById('cost-result');

  const rows = [
    ['중개보수 (법정 상한)', c.brokerage, `거래금액 ${won(b.deal)} × ${(b.rate * 100).toFixed(1)}%${b.capApplied ? ' (한도 적용)' : ''}`],
    ['전세보증금반환보증료 (2년 추정)', c.guarantee, d.insurance ? '보증금 × 연 0.2% × 2년 가정' : '가입하지 않음'],
    ['이사비', c.moving, '용달·포장이사 견적에 맞게 수정'],
    ['청소비', c.cleaning, '입주 청소 기준'],
    ['첫 달 관리비·공과금', c.admin, '예상치'],
  ];

  const ledger = box.querySelector('.ledger');
  ledger.textContent = '';
  for (const [label, value, note] of rows) {
    const row = document.createElement('div');
    const dt = document.createElement('dt');
    dt.textContent = label;
    const dd = document.createElement('dd');
    dd.textContent = won(value);
    row.append(dt, dd);
    if (note) {
      const small = document.createElement('span');
      small.className = 'row-note';
      small.textContent = note;
      dt.append(small);
    }
    ledger.append(row);
  }
  const sum = document.createElement('div');
  sum.className = 'is-total';
  const sdt = document.createElement('dt');
  sdt.textContent = '보증금을 뺀 초기 필요 현금';
  const sdd = document.createElement('dd');
  sdd.textContent = won(c.upfront);
  sum.append(sdt, sdd);
  ledger.append(sum);

  box.querySelector('#cost-deposit').textContent = won(d.deposit);
  box.querySelector('#cost-total').textContent = won(c.total);
  box.querySelector('#cost-monthly').textContent = d.monthly ? won(d.monthly) + ' / 월' : '월세 없음';

  const warn = box.querySelector('#cost-warn');
  warn.hidden = c.upfront < 300000;
  if (c.upfront < 300000) {
    warn.textContent = '중개보수·보증료·이사비를 넣으면 초기 현금이 30만 원을 넘습니다. 예상보다 지출이 커질 수 있으니 견적을 미리 받아 두세요.';
  }
}

function render() {
  renderSafety();
  renderCost();
}

/* 특약 복사 */
const TERMS = [
  '임대인은 잔금 지급일까지 이 주택에 설정된 근저당권·가압류 등 선순위 담보권을 모두 말소한다.',
  '건축물대장상 위반건축물이 아님이 확인되며, 위반건축물로 확인될 경우 임차인은 계약을 해제할 수 있고 임대인은 계약금 전액을 반환한다.',
  '임대인은 임대차 기간 중 보증금을 담보로 한 추가 근저당 설정이나 보증금 증액을 요구하지 않는다.',
  '전세보증금반환보증 가입이 거절될 경우 임차인은 계약을 해제할 수 있으며, 임대인은 계약금과 중개보수를 반환한다.',
  '임대차 종료 시 임대인은 보증금을 임차인의 전출·전입 신고 협조와 동시에 반환하고, 임차인은 열쇠·시설물을 원상 복구해 인도한다.',
];

const copyBtn = document.getElementById('copy-terms');
const copyMsg = document.getElementById('copy-msg');
if (copyBtn) {
  copyBtn.addEventListener('click', async () => {
    const text = TERMS.map((t, i) => `${i + 1}. ${t}`).join('\n');
    let ok = false;
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.append(ta);
      ta.select();
      try { ok = document.execCommand('copy'); } catch { ok = false; }
      ta.remove();
    }
    copyMsg.textContent = ok ? '특약 5개를 복사했습니다. 계약서에 붙여 넣고 임대인과 협의하세요.' : '복사가 막혀 있습니다. 아래 특약을 직접 선택해 복사해 주세요.';
    copyMsg.hidden = false;
  });
}

form.addEventListener('input', render);
form.addEventListener('change', render);
form.addEventListener('submit', (e) => e.preventDefault());
document.getElementById('reset-form')?.addEventListener('click', () => {
  form.reset();
  render();
});

render();
window.__lease = { read, render };
