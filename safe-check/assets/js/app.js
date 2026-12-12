/* safe-check — 화면 연결. 판독 로직은 core.js, 여기서는 읽고 그리기만 한다. */
import { analyzeMessage, assessAll } from './core.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

const SAMPLES = {
  prosecutor: '[검찰] 귀하의 명의 계좌가 범죄에 연루되어 수사 중입니다. 오늘까지 확인하지 않으면 체포됩니다. http://me2.do/abcd1234 에 접속해 앱을 설치한 뒤 안전계좌로 송금하세요. 담당 010-0000-0000',
  delivery: '[CJ대한통운] 고객님의 물품이 주소 불명으로 반송 예정입니다. 24시간 안에 배송지를 수정하지 않으면 폐기됩니다. https://bit.ly/3xYzAbc',
  funeral: '[부고] 김○○ 님 별세. 발인 12월 14일. 조의금은 아래 계좌로 보내 주세요. http://han.gl/abcde',
  family: '엄마 나야 폰 액정이 깨져서 이 번호로 카톡해줘. 급하게 상품권 결제할 게 있어. http://buly.kr/abcd',
  normal: '[카드] 12/12 14:20 스타벅스 6,500원 승인. 누적 320,000원. 문의 1588-0000'
};

/* 탭 ----------------------------------------------------------------------- */
const tabs = $$('[data-tab]');
const panels = { smishing: $('#panel-smishing'), health: $('#panel-health') };

function selectTab(name, updateHash = true) {
  if (!panels[name]) name = 'smishing';
  tabs.forEach((t) => t.setAttribute('aria-selected', String(t.dataset.tab === name)));
  Object.entries(panels).forEach(([key, panel]) => { panel.hidden = key !== name; });
  if (updateHash) {
    try { history.replaceState(null, '', `#${name}`); } catch (e) { /* ignore */ }
  }
}

tabs.forEach((t) => t.addEventListener('click', () => selectTab(t.dataset.tab)));
tabs.forEach((t, i) => t.addEventListener('keydown', (e) => {
  if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
  e.preventDefault();
  const next = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
  next.focus();
  selectTab(next.dataset.tab);
}));

/* 스미싱 ------------------------------------------------------------------- */
const msg = $('#msg');
const msgCount = $('#msg-count');
const smEmpty = $('#sm-empty');
const smResult = $('#sm-result');
const smScore = $('#sm-score');
const smGrade = $('#sm-grade');
const smBar = $('#sm-bar');
const smNote = $('#sm-note');
const smFlags = $('#sm-flags');
const smAdvice = $('#sm-advice');
const smLinks = $('#sm-links');
const smLinksWrap = $('#sm-links-wrap');
const smStats = $('#sm-stats');

const GRADE_CLASS = { danger: 'badge-danger', caution: 'badge-warn', low: 'badge-mid', safe: 'badge-ok' };
const NOTE = {
  danger: '여러 위험 신호가 겹쳤습니다. 링크를 누르지 말고 아래 순서대로 대응하세요.',
  caution: '위험 신호가 있습니다. 송금·앱 설치·개인정보 입력 전에 반드시 확인하세요.',
  low: '약한 신호가 있습니다. 링크와 발신자를 한 번 더 확인하세요.',
  safe: '알려진 사기 패턴이 걸리지 않았습니다. 다만 낯선 링크는 여전히 주의하세요.'
};

function renderSmishing() {
  const text = msg.value;
  msgCount.textContent = `${text.length.toLocaleString()}자`;
  const r = analyzeMessage(text);
  const show = !r.empty;
  smEmpty.hidden = show;
  smResult.hidden = !show;
  if (!show) {
    smStats.textContent = '';
    return;
  }
  smScore.textContent = String(r.score);
  smGrade.textContent = r.gradeLabel;
  smGrade.className = `badge ${GRADE_CLASS[r.grade]}`;
  smBar.style.width = `${r.score}%`;
  smBar.dataset.grade = r.grade;
  smNote.textContent = NOTE[r.grade];
  smStats.textContent = `${r.stats.flags}개 신호 · 링크 ${r.stats.links}개`;

  smFlags.innerHTML = r.flags.length
    ? r.flags.map((f) => `
      <li class="flag">
        <div class="flag-head"><b>${f.label}</b><span class="w">+${f.weight}</span></div>
        <p class="ev">${f.evidence.map((e) => `<code>${escapeHtml(e)}</code>`).join(' ')}</p>
        <p class="flag-advice">${f.advice}</p>
      </li>`).join('')
    : '<li class="flag none">걸린 신호가 없습니다.</li>';

  smAdvice.innerHTML = r.advice.map((a) => `<li>${a}</li>`).join('');

  smLinksWrap.hidden = r.links.length === 0;
  smLinks.innerHTML = r.links.map((l) => `
    <li><code>${escapeHtml(l.host || l.raw)}</code>${l.short ? '<span class="chip chip-warn">단축 주소</span>' : ''}<span class="raw">${escapeHtml(l.raw.slice(0, 70))}</span></li>`).join('');
}

function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

msg.addEventListener('input', renderSmishing);
$('#msg-clear').addEventListener('click', () => { msg.value = ''; renderSmishing(); msg.focus(); });

$$('[data-sample]').forEach((b) => b.addEventListener('click', () => {
  msg.value = SAMPLES[b.dataset.sample] || '';
  selectTab('smishing');
  renderSmishing();
  msg.focus();
}));

/* 건강 --------------------------------------------------------------------- */
const HP_FIELDS = ['glucose', 'totalChol', 'ldl', 'hdl', 'tg', 'ast', 'alt', 'ggt', 'hb', 'creatinine', 'egfr'];
const hpEmpty = $('#hp-empty');
const hpResult = $('#hp-result');
const hpSummary = $('#hp-summary');
const hpCounts = $('#hp-counts');
const hpItems = $('#hp-items');
const hpNote = $('#hp-egfr-note');

const STATUS_LABEL = { normal: '정상', border: '경계', caution: '주의' };

function renderHealth() {
  const values = { bpSys: $('#bpSys').value, bpDia: $('#bpDia').value };
  for (const id of HP_FIELDS) values[id] = $(`#${id}`).value;
  const age = $('#age').value;
  const sex = $('#sex').value;
  const r = assessAll(values, { age, sex });
  const show = r.items.length > 0;
  hpEmpty.hidden = show;
  hpResult.hidden = !show;
  if (!show) { hpSummary.textContent = ''; hpNote.hidden = true; return; }

  hpSummary.textContent = `정상 ${r.counts.normal || 0} · 경계 ${r.counts.border || 0} · 주의 ${r.counts.caution || 0}`;
  hpCounts.innerHTML = ['normal', 'border', 'caution'].map((k) => `
    <span class="count count-${k}"><b>${r.counts[k] || 0}</b>${STATUS_LABEL[k]}</span>`).join('');

  hpItems.innerHTML = r.items.map((it) => `
    <li class="hcard st-${it.status}">
      <div class="h-top">
        <b class="h-label">${it.label}</b>
        <span class="h-val">${it.value}<small>${it.unit}</small></span>
        <span class="chip chip-${it.status}">${STATUS_LABEL[it.status]}</span>
      </div>
      <p class="h-title">${it.title}</p>
      <p class="h-text">${it.text}</p>
      ${it.advice ? `<p class="h-advice">${it.advice}</p>` : ''}
    </li>`).join('');

  const computed = r.items.find((it) => it.id === 'egfr' && it.computed);
  if (computed) {
    hpNote.hidden = false;
    hpNote.textContent = `크레아티닌 ${values.creatinine} mg/dL, 나이 ${age}세, ${sex === 'female' ? '여성' : '남성'}으로 계산한 eGFR은 약 ${computed.value}입니다. 검사실에서 산출한 값과 다를 수 있습니다.`;
  } else {
    hpNote.hidden = true;
  }
}

$('#panel-health').addEventListener('input', renderHealth);
$('#sex').addEventListener('change', renderHealth);
$('#age').addEventListener('input', renderHealth);

$('#hp-clear').addEventListener('click', () => {
  ['bpSys', 'bpDia', 'age', ...HP_FIELDS].forEach((id) => { $(`#${id}`).value = ''; });
  renderHealth();
});

$('#hp-example').addEventListener('click', () => {
  const ex = { bpSys: 128, bpDia: 82, age: 29, glucose: 104, totalChol: 205, ldl: 135, hdl: 42, tg: 165, ast: 32, alt: 38, ggt: 55, hb: 14.2, creatinine: 1.0, egfr: '' };
  for (const [k, v] of Object.entries(ex)) { const el = $(`#${k}`); if (el) el.value = v; }
  renderHealth();
});

/* 테마 --------------------------------------------------------------------- */
(() => {
  const b = $('[data-theme-toggle]');
  if (!b) return;
  b.addEventListener('click', () => {
    const cur = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    const next = cur === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try { localStorage.setItem('calc.theme', next); } catch (e) { /* ignore */ }
    b.setAttribute('aria-label', next === 'dark' ? '라이트 모드로 보기' : '다크 모드로 보기');
  });
})();

/* 시작 --------------------------------------------------------------------- */
const hash = (location.hash || '').replace('#', '');
selectTab(hash === 'health' ? 'health' : 'smishing', false);
renderSmishing();
renderHealth();
