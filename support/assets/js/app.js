/**
 * app.js — 조건 선택 → 즉시 필터링.
 * 서버·저장 없이 브라우저에서만 계산합니다.
 */

import { PROGRAMS, UPDATED, CATEGORIES } from './data.js';
import {
  filterPrograms,
  summarize,
  formatWon,
  formatDate,
  daysLeft,
  STATUS_LABEL,
  REGION_LABEL,
  HOUSING_LABEL,
  windowState,
} from './logic.js';

const form = document.getElementById('filter');
const openList = document.getElementById('open-list');
const waitList = document.getElementById('wait-list');
const openSection = document.getElementById('open-section');
const waitSection = document.getElementById('wait-section');
const summaryBox = document.getElementById('summary');
const emptyBox = document.getElementById('empty');

const TODAY = new Date();
const TODAY_ISO = new Date(TODAY.getTime() - TODAY.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

const el = (tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
};

function readAnswers() {
  const data = new FormData(form);
  return {
    birthYear: data.get('birthYear') || '',
    status: data.get('status') || 'all',
    region: data.get('region') || 'all',
    housing: data.get('housing') || 'all',
    income: data.get('income') || 'any',
  };
}

function ageText(program) {
  const [min, max] = program.ages;
  if (min == null && max == null) return '연령 제한 없음';
  if (min != null && max != null && min === max) return `만 ${min}세`;
  if (max == null) return `만 ${min}세 이상`;
  return `만 ${min}~${max}세`;
}

function regionText(program) {
  if (program.region === 'all') return '전국';
  return program.region.map((r) => REGION_LABEL[r] || r).join('·');
}

function badge(program) {
  const state = windowState(program, TODAY);
  if (state === 'open') {
    const left = daysLeft(program, TODAY);
    if (program.rolling) return el('span', 'badge badge-open', '상시 접수');
    if (left != null && left >= 0 && left <= 31) return el('span', 'badge badge-open', `${formatDate(program.to)} 마감 · D-${left}`);
    return el('span', 'badge badge-open', '접수 중');
  }
  return el('span', 'badge badge-wait', '다음 모집');
}

function card(program) {
  const article = el('article', 'policy');
  article.dataset.id = program.id;

  const top = el('div', 'policy-top');
  const h3 = el('h3', 'policy-name', program.name);
  top.append(h3, badge(program));
  article.append(top);

  article.append(el('p', 'policy-amount', program.amount));

  const meta = el('p', 'policy-meta');
  meta.textContent = `${ageText(program)} · ${regionText(program)} · ${program.incomeText}`;
  article.append(meta);

  const ul = el('ul', 'policy-conds');
  for (const c of program.cond) ul.append(el('li', null, c));
  article.append(ul);

  const docs = el('p', 'policy-docs');
  docs.append(el('strong', null, '준비 서류 '), document.createTextNode(program.docs.join(' · ')));
  article.append(docs);

  const when = el('p', 'policy-when');
  when.append(el('strong', null, '신청 '), document.createTextNode(program.timing));
  if (program.next) when.append(document.createTextNode(` → ${program.next}`));
  article.append(when);

  const actions = el('div', 'policy-actions');
  const a = el('a', 'policy-link', '공식 누리집에서 확인');
  a.href = program.url;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  a.append(document.createTextNode(' ↗'));
  actions.append(a);
  article.append(actions);

  const detail = el('details', 'policy-note');
  detail.append(el('summary', null, '신청 전에 알아둘 점'));
  detail.append(el('p', null, program.note));
  article.append(detail);

  return article;
}

function renderSummary(list, openCount) {
  const s = summarize(list);
  summaryBox.textContent = '';
  summaryBox.hidden = list.length === 0;

  const head = el('div', 'summary-head');
  head.append(el('p', 'eyebrow', '내 조건 결과'));
  head.append(el('p', 'summary-count', `${s.count}개 제도`));
  summaryBox.append(head);

  const stats = el('div', 'summary-stats');
  const stat = (label, value, note) => {
    const box = el('div', 'stat');
    box.append(el('span', 'stat-label', label));
    box.append(el('strong', 'stat-value', value));
    if (note) box.append(el('span', 'stat-note', note));
    return box;
  };
  stats.append(stat('지금 신청 가능', `${openCount}개`, '접수 중이거나 상시 제도'));
  stats.append(
    stat(
      '예상 연간 혜택(최대)',
      s.max > 0 ? `${formatWon(s.min)} ~ ${formatWon(s.max)}` : '현금 지원 없음',
      s.cashCount > 0 ? `현금·바우처·감면 ${s.cashCount}개 단순 합산` : '아래 제도는 이용·대출형'
    )
  );
  stats.append(stat('대출·이용형', `${s.otherCount}개`, '한도·조건이 따로 있는 제도'));
  summaryBox.append(stats);

  const note = el('p', 'summary-note');
  note.textContent =
    '합계는 제도별 최대 지원액을 겹치지 않게 단순 합산한 참고치입니다. 실제 수령액은 소득·재산·가구원 수·중복 수혜 여부에 따라 달라지고, 대출 한도와 훈련비·청약통장은 합계에서 뺐습니다.';
  summaryBox.append(note);
}

function renderList(container, list, kind) {
  container.textContent = '';
  for (const p of list) container.append(card(p));
  const counter = document.getElementById(kind === 'open' ? 'open-count' : 'wait-count');
  if (counter) counter.textContent = `${list.length}개`;
}

function render() {
  const answers = readAnswers();
  const { matched, open, wait } = filterPrograms(answers, TODAY);

  renderSummary(matched, open.length);
  renderList(openList, open, 'open');
  renderList(waitList, wait, 'wait');

  openSection.hidden = open.length === 0;
  waitSection.hidden = wait.length === 0;

  const empty = matched.length === 0;
  emptyBox.hidden = !empty;
  if (empty) {
    emptyBox.textContent = '';
    emptyBox.append(el('strong', null, '조건에 맞는 제도가 없습니다.'));
    emptyBox.append(
      el('p', null, '소득·주거 조건을 한 단계 넓히거나 “무관·잘 모름”으로 바꾸면 결과가 나옵니다. 조건을 넓혀도 신청 자격이 생기는 것은 아니니, 각 제도 공식 누리집에서 최종 확인하세요.')
    );
  }

  document.body.dataset.matched = String(matched.length);
}

form.addEventListener('change', render);
form.addEventListener('submit', (e) => e.preventDefault());

const reset = document.getElementById('reset-conditions');
if (reset) {
  reset.addEventListener('click', () => {
    form.reset();
    render();
  });
}

const stamp = document.getElementById('updated-stamp');
if (stamp) stamp.textContent = `${formatDate(UPDATED)} 기준`;

const totalStamp = document.getElementById('total-count');
if (totalStamp) totalStamp.textContent = String(PROGRAMS.length);

/* 아카이브: 데이터와 화면이 어긋나지 않도록 목록만 채웁니다. 본문은 정적 HTML. */
const archiveCount = document.getElementById('archive-count');
if (archiveCount) archiveCount.textContent = String(PROGRAMS.length);
const cats = document.getElementById('archive-cats');
if (cats) {
  for (const c of CATEGORIES) {
    const n = PROGRAMS.filter((p) => p.category === c.id).length;
    const a = el('a', 'chip', `${c.label} ${n}`);
    a.href = `#cat-${c.id}`;
    cats.append(a);
  }
}

render();

window.__support = { PROGRAMS, filterPrograms, summarize, TODAY_ISO };
