/* geo-check — 화면 연결 + 영문/한국어 전환. 분석은 core.js. */
import { generateLlms, buildJsonLd, analyzeRobots, scoreLlms, SAMPLES } from './core.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

/* ---------------------------------------------------------------- i18n --- */
const KO = {
  'nav.gen': '생성기',
  'nav.check': '진단기',
  'nav.how': '작동 방식',
  'nav.faq': 'FAQ',
  'hero.eyebrow': 'AI 검색 대비 점검 · 브라우저 밖으로 나가지 않습니다',
  'hero.h1': 'AI 검색이 읽을 수 있는 사이트로.',
  'hero.lede': '표준 <code>llms.txt</code>와 JSON-LD를 1분 만에 만들고, ChatGPT·Claude·Perplexity·Gemini 뒤에 있는 크롤러가 내 <code>robots.txt</code>와 <code>llms.txt</code>를 어떻게 읽는지 확인합니다. 분석과 생성은 모두 브라우저 안에서 돌아가고 어디로도 전송하지 않습니다.',
  'hero.meta1': '가입 없음',
  'hero.meta2': '업로드 없음',
  'hero.meta3': '무료',
  'gen.title': 'llms.txt 생성기',
  'gen.aside': '입력하는 대로 작성',
  'f.name': '사이트 이름',
  'f.url': '사이트 주소',
  'f.summary': '한 줄 요약',
  'f.summaryHint': '제목 아래 인용문이 됩니다. 160자 안쪽으로 짧게 쓰세요.',
  'f.details': '사이트 소개 (선택)',
  'f.pages': '핵심 페이지',
  'f.addPage': '페이지 추가',
  'f.contact': '연락처 줄 (선택)',
  'f.notes': '참고 사항 (선택)',
  'f.caveat': 'llms.txt는 아직 제안 단계입니다. 크롤러가 반드시 읽어야 하는 표준이 아니며, AI 답변에 포함된다는 보장도 없습니다. 읽어 주는 에이전트에게 길잡이가 되는 파일입니다.',
  'f.pageTitle': '페이지 이름',
  'f.pageUrl': '주소',
  'f.pageNote': '설명 (선택)',
  'f.remove': '이 페이지 빼기',
  'out.copy': '복사',
  'out.download': '내려받기',
  'out.note': '도메인 루트에 두면 됩니다: <code>/llms.txt</code>.',
  'out.copied': '복사됨',
  'check.title': '크롤러 · llms.txt 진단기',
  'check.aside': '로컬 규칙 · 요청 없음',
  'check.sub': '지금 쓰는 파일을 붙여넣으세요. 붙여넣은 글자만 읽고 사이트에 요청을 보내지 않습니다. 한 칸을 비워 두면 다른 파일만 따로 점수화합니다.',
  'check.robotsLabel': '내 robots.txt',
  'check.llmsLabel': '내 llms.txt',
  'check.sampleSelective': '예시: 선택 차단',
  'check.sampleAll': '예시: 전면 차단',
  'check.sampleGood': '예시: 잘 갖춘 파일',
  'check.sampleThin': '예시: 빈약한 파일',
  'check.clear': '지우기',
  'check.score': 'llms.txt 구조',
  'check.noLlms': 'llms.txt를 붙여넣으면 점수가 나옵니다.',
  'check.bots': 'AI 크롤러 접근',
  'check.noRobots': 'robots.txt가 비어 있습니다. 크롤러는 모두 허용으로 처리됩니다.',
  't.crawler': '크롤러',
  't.access': '접근',
  't.rule': '적용된 규칙',
  'grade.excellent': '훌륭함',
  'grade.good': '양호',
  'grade.weak': '보완 필요',
  'grade.missing': '없음',
  'status.allowed': '허용',
  'status.blocked': '차단',
  'status.partial': '일부 차단',
  'status.none': '규칙 없음',
  'src.specific': '전용 그룹',
  'src.wildcard': '* 그룹',
  'src.none': 'robots.txt 없음',
  'stat.lines': '줄',
  'stat.chars': '자',
  'bots.summary': '차단 {b} · 일부 {p} · 허용 {a}',
  'score.stats': '구역 {s} · 링크 {l} · {c}자',
  'score.hint.excellent': 'AI 에이전트가 바로 읽을 수 있는 구조입니다.',
  'score.hint.good': '기본은 갖췄습니다. 설명이 없는 링크와 연락처를 채우면 100점에 가깝습니다.',
  'score.hint.weak': '제목·요약·링크 설명이 빠져 있습니다. 아래 항목부터 고치세요.',
  'score.hint.missing': '제목과 요약부터 시작하세요. 10분이면 됩니다.',
  'how.title': 'AI 노출을 실제로 가르는 것',
  'how.c1k': '접근',
  'how.c1h': 'robots.txt가 수집을 결정합니다',
  'how.c1p': '차단된 크롤러에게는 좋은 마크업도 소용없습니다. 해당 크롤러 그룹을 먼저 보고, 없으면 <code>*</code> 그룹을 봅니다. <code>Disallow: /</code> 한 줄이면 사이트 전체가 닫힙니다.',
  'how.c2k': '구조',
  'how.c2h': '정돈된 Markdown이 추출을 돕습니다',
  'how.c2p': '에이전트는 제목·목록·링크를 읽습니다. 제목, 한 줄 요약, 페이지별 짧은 설명이면 10분 투자로 인용 정확도가 크게 달라집니다.',
  'how.c3k': '의미',
  'how.c3h': 'JSON-LD는 개체를 이름 붙입니다',
  'how.c3p': 'Organization·WebSite·ItemList는 이 도메인이 흩어진 문서 더미가 아니라 하나의 조직과 그 페이지 묶음임을 파서에게 알려 줍니다.',
  'how.h1': 'llms.txt는 robots.txt를 대신하지 않습니다',
  'how.p1': 'robots.txt는 수십 년간 쓰인 수집 접근 규약입니다. llms.txt는 비교적 최근 제안으로, <code>/llms.txt</code>에 두는 Markdown 파일을 모델이나 에이전트가 읽어 사이트를 빠르게 이해하도록 돕습니다. 크롤러가 반드시 읽어야 하는 것도 아니고, 기존 검색 순위에 영향을 주지도 않습니다. 스위치가 아니라 잘 정리된 안내판으로 보세요.',
  'how.p2': 'GPTBot·ClaudeBot·Google-Extended·Applebot-Extended·CCBot은 모델 학습이나 데이터셋에 쓰입니다. OAI-SearchBot·PerplexityBot은 실시간 질의에 답하기 위한 색인을 만들며 방문자를 보낼 수 있습니다. ChatGPT-User·Claude-User는 사람이 물어볼 때만 그 페이지를 가져옵니다. 학습은 막고 인용은 허용하려면 앞 그룹을 차단하고 뒤 그룹을 허용하세요. 진단기의 ‘선택 차단’ 예시가 그 형태입니다.',
  'how.p3': '이 도구는 사이트에 요청을 보내지 않고, 어디에 제출하지도 않으며, AI가 내 사이트를 언급할지 예측하지도 않습니다. 붙여넣은 글자에 공개된 규칙을 적용해 크롤러가 내릴 결론을 보여 줄 뿐입니다. 나머지는 콘텐츠의 몫입니다.',
  'faq.title': '자주 묻는 질문',
  'faq.q1': 'llms.txt가 무엇인가요?',
  'faq.a1': 'llms.txt는 사이트 루트에 두는 Markdown 파일 제안입니다. 제목, 한 줄 요약, 중요한 페이지 링크로 사이트 지도를 만들어 대형 언어모델에 건넵니다. 검색 순위 요소가 아니고 크롤러가 읽어야 할 의무도 없습니다. 사이트를 필요할 때 가져가는 AI 도구를 위한 편의 파일입니다.',
  'faq.q2': 'llms.txt가 robots.txt를 대체하나요?',
  'faq.a2': '아니요. robots.txt는 크롤러가 어떤 경로를 가져갈 수 있는지 정하는 접근 규약이고, llms.txt는 사이트가 무엇이고 좋은 페이지가 어디인지 알려 주는 내용 안내입니다. robots.txt에서 GPTBot을 막으면 llms.txt에서 초대해도 가져가지 않습니다.',
  'faq.q3': '어떤 AI 크롤러를 허용해야 하나요?',
  'faq.a3': '목적에 따라 다릅니다. GPTBot·ClaudeBot·Google-Extended·Applebot-Extended·CCBot은 모델 학습에 쓰입니다. OAI-SearchBot·PerplexityBot은 질의 응답용 색인을 만들고 방문자를 보낼 수 있습니다. ChatGPT-User·Claude-User는 사람이 물을 때만 페이지를 가져옵니다. 학습은 막고 검색은 허용하는 출판사가 많습니다.',
  'faq.q4': '붙여넣은 robots.txt가 어디로 전송되나요?',
  'faq.a4': '아니요. 파싱·점수·생성 모두 브라우저의 JavaScript에서 실행됩니다. 페이지가 외부 요청을 만들지 않으므로 붙여넣은 글자는 기기를 떠나지 않습니다. 브라우저의 네트워크 패널에서 직접 확인할 수 있습니다.',
  'faq.q5': 'llms.txt 점수가 낮은 이유는 무엇인가요?',
  'faq.a5': '흔한 원인은 ‘>’ 요약 누락, 링크 3개 미만, 상대 경로 링크, 설명이 없는 링크, 연락처 구역 누락입니다. 각 항목에 배점이 표시되니 큰 구멍부터 채우세요.',
  'faq.warn': '<strong>참고용입니다.</strong> 검색 엔진과 AI 제공자는 예고 없이 크롤러 정책을 바꿉니다. 의존하기 전에 각 제공자의 문서에서 현재 규칙을 확인하세요.',
  'legal.h': '면책 및 이용 안내',
  'legal.p1': '이 사이트는 독립적으로 만든 무료 도구입니다. OpenAI·Anthropic·Google·Apple·Perplexity·Common Crawl 및 어떤 검색 엔진과도 제휴 관계가 없고, 그들을 대신해 말하지 않습니다. llms.txt는 아직 자리 잡는 중인 제안이라 지원이 바뀌거나 끝내 오지 않을 수 있습니다.',
  'legal.p2': '생성된 파일과 진단 결과는 <strong>참고 자료</strong>이며 법률·SEO·보안 자문이 아닙니다. 공개 전에 파일을 직접 검토하고, 크롤러 동작은 제공자의 문서로 확인하세요.',
  'legal.p3': '본 서비스는 어떤 보증도 없이 <strong>‘있는 그대로(as is)’</strong> 제공됩니다. 관련 법령이 허용하는 최대 범위에서 운영자는 이용이나 결과물로 생기는 직·간접 손해에 대해 책임을 지지 않습니다. 입력한 글자는 브라우저 안에서만 처리되고 전송·저장되지 않습니다.',
  'legal.privacy': '개인정보처리방침',
  'legal.contact': '문의',
  'foot.tag': 'llms.txt, JSON-LD, AI 크롤러 점검을 한 페이지에서. 서버 없이 돌아갑니다.',
  'foot.tools': '도구',
  'foot.more': '다른 웹 도구',
  'foot.about': '안내',
  'foot.updated': '기준일 2026-12-12'
};

const META = {
  title: {
    en: 'llms.txt Generator & AI Crawler Checker (GEO) — free, local',
    ko: 'llms.txt 생성기 · AI 크롤러 진단기 (GEO) — 무료, 브라우저에서'
  },
  desc: {
    en: 'Generate a standard llms.txt and JSON-LD for your site, then audit robots.txt and llms.txt for GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot and Google-Extended. Runs entirely in your browser.',
    ko: '표준 llms.txt와 JSON-LD를 만들고 GPTBot·OAI-SearchBot·ClaudeBot·PerplexityBot·Google-Extended의 접근 여부와 llms.txt 구조를 진단합니다. 모든 처리는 브라우저 안에서.'
  }
};

const originals = new Map();
let lang = 'en';

const L = {
  pageTitle: () => (lang === 'ko' ? '페이지 이름' : 'Page title'),
  pageUrl: () => (lang === 'ko' ? '주소' : 'URL'),
  pageNote: () => (lang === 'ko' ? '설명 (선택)' : 'Note (optional)'),
  remove: () => (lang === 'ko' ? '이 페이지 빼기' : 'Remove page'),
  allowed: () => (lang === 'ko' ? '허용' : 'Allowed'),
  blocked: () => (lang === 'ko' ? '차단' : 'Blocked'),
  partial: () => (lang === 'ko' ? '일부 차단' : 'Partly open'),
  none: () => (lang === 'ko' ? '규칙 없음' : 'No rule'),
  src: (s) => (lang === 'ko' ? { specific: '전용 그룹', wildcard: '* 그룹', none: 'robots.txt 없음' }[s] : { specific: 'own group', wildcard: '* group', none: 'no robots.txt' }[s]),
  lines: (n) => (lang === 'ko' ? `${n}줄` : `${n} line${n === 1 ? '' : 's'}`),
  chars: (n) => (lang === 'ko' ? `${n.toLocaleString()}자` : `${n.toLocaleString()} chars`),
  bytes: (n) => (lang === 'ko' ? `${n.toLocaleString()}바이트` : `${n.toLocaleString()} B`),
  bots: (b, p, a) => (lang === 'ko' ? `차단 ${b} · 일부 ${p} · 허용 ${a}` : `blocked ${b} · partly ${p} · allowed ${a}`),
  scoreStats: (s, l, c) => (lang === 'ko' ? `구역 ${s} · 링크 ${l} · ${c.toLocaleString()}자` : `${s} sections · ${l} links · ${c.toLocaleString()} chars`),
  outMeta: (lines, chars) => (lang === 'ko' ? `${lines}줄 · ${chars.toLocaleString()}자` : `${lines} lines · ${chars.toLocaleString()} chars`),
  copied: () => (lang === 'ko' ? '복사됨' : 'Copied'),
  copyFailed: () => (lang === 'ko' ? '복사 실패 — 직접 선택해 복사하세요' : 'Copy failed — select the text manually'),
  placeholderRobots: () => (lang === 'ko' ? 'User-agent: *\nDisallow: /admin' : 'User-agent: *\nDisallow: /admin'),
  placeholderLlms: () => (lang === 'ko' ? '# 사이트 이름\n\n> 한 줄 요약.\n\n## Pages\n- [홈](https://example.com/): 사이트 소개' : '# Site name\n\n> One-line summary.\n\n## Pages\n- [Home](https://example.com/): What the site does.')
};

const CHECK_LABEL = {
  h1: ['Title line', '제목 줄'],
  summary: ['Summary blockquote', '요약 인용문'],
  sections: ['Sections', '구역'],
  links: ['Links', '링크'],
  absolute: ['Absolute URLs', '절대 URL'],
  descriptions: ['Link descriptions', '링크 설명'],
  nohtml: ['Plain Markdown', 'Markdown만'],
  length: ['Length', '길이'],
  duplicates: ['No duplicate links', '중복 링크 없음'],
  contact: ['Contact section', '연락처 구역']
};

const CHECK_DETAIL = {
  h1: ['Add a single H1 title: "# Site name".', '‘# 사이트 이름’ 형식의 제목을 하나 넣으세요.'],
  summary: ['Add a one-line summary as "> ...".', '‘> ...’ 한 줄 요약을 넣으세요.'],
  sections: ['Add at least one "## Section".', '‘## 구역’을 하나 이상 넣으세요.'],
  links: ['Three or more linked pages is the usual minimum.', '링크는 3개 이상을 권장합니다.'],
  absolute: ['Use absolute https URLs for every link.', '모든 링크를 https 절대 주소로 바꾸세요.'],
  descriptions: ['Put a short note after each link: ": what it is".', '링크 뒤에 ‘: 설명’을 붙이세요.'],
  nohtml: ['Remove HTML tags; llms.txt is Markdown.', 'HTML 태그를 빼세요. llms.txt는 Markdown입니다.'],
  length: ['Keep it between 120 and 50,000 characters.', '120~50,000자 사이로 유지하세요.'],
  duplicates: ['Remove duplicate links.', '같은 링크가 반복되지 않게 하세요.'],
  contact: ['Add a "## Contact" section with an email or page.', '‘## Contact’ 구역에 이메일이나 연락 페이지를 넣으세요.']
};

const GRADE_TEXT = {
  excellent: ['Excellent', '훌륭함'],
  good: ['Good', '양호'],
  weak: ['Needs work', '보완 필요'],
  missing: ['Missing', '없음']
};

function t(key) {
  if (lang === 'ko' && KO[key]) return KO[key];
  const el = originals.get(key);
  return el ? el.html : '';
}

function applyLang(next) {
  lang = next === 'ko' ? 'ko' : 'en';
  document.documentElement.lang = lang;
  document.title = META.title[lang];
  const meta = document.querySelector('meta[name="description"]');
  if (meta) meta.setAttribute('content', META.desc[lang]);
  $$('[data-i18n]').forEach((el) => {
    const key = el.dataset.i18n;
    const stored = originals.get(key);
    if (!stored) return;
    const value = lang === 'ko' && KO[key] ? KO[key] : stored.html;
    if (value !== el.innerHTML) el.innerHTML = value;
  });
  $$('[data-lang]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === lang)));
  $$('#robots-input, #llms-input').forEach((el) => {
    el.placeholder = el.id === 'robots-input' ? L.placeholderRobots() : L.placeholderLlms();
  });
  $$('.page-row').forEach((row) => {
    const t = $('.pr-title', row);
    const u = $('.pr-url', row);
    const n = $('.pr-note', row);
    const r = $('.pr-remove', row);
    if (t) { t.placeholder = L.pageTitle(); t.setAttribute('aria-label', L.pageTitle()); }
    if (u) { u.placeholder = L.pageUrl(); u.setAttribute('aria-label', L.pageUrl()); }
    if (n) { n.placeholder = L.pageNote(); n.setAttribute('aria-label', L.pageNote()); }
    if (r) { r.setAttribute('aria-label', L.remove()); r.title = L.remove(); }
  });
  try { localStorage.setItem('geo.lang', lang); } catch (e) { /* ignore */ }
  refresh();
}

/* ------------------------------------------------------------- 요소 캐시 --- */
const form = $('#gen-form');
const outText = $('#out-text');
const outBadge = $('#out-badge');
const outMeta = $('#out-meta');
const pageRows = $('#page-rows');
const copyBtn = $('#copy-btn');
const downloadBtn = $('#download-btn');
const robotsInput = $('#robots-input');
const llmsInput = $('#llms-input');
const robotsCount = $('#robots-count');
const llmsCount = $('#llms-count');
const botsBody = $('#bots-body');
const botsSummary = $('#bots-summary');
const robotsNote = $('#robots-note');
const scoreValue = $('#score-value');
const scoreGrade = $('#score-grade');
const scoreHint = $('#score-hint');
const scoreChecks = $('#score-checks');
const scoreStats = $('#score-stats');
const ring = $('#ring-fg');

let mode = 'llms';

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/* ------------------------------------------------------------ 페이지 줄 --- */
function addPageRow(data = {}) {
  const row = document.createElement('div');
  row.className = 'page-row';
  row.innerHTML = `
    <input type="text" class="pr-title" value="${esc(data.title || '')}" placeholder="${esc(L.pageTitle())}" aria-label="${esc(L.pageTitle())}" autocomplete="off">
    <input type="url" class="pr-url" value="${esc(data.url || '')}" placeholder="${esc(L.pageUrl())}" aria-label="${esc(L.pageUrl())}" autocomplete="off" spellcheck="false">
    <input type="text" class="pr-note" value="${esc(data.description || '')}" placeholder="${esc(L.pageNote())}" aria-label="${esc(L.pageNote())}" autocomplete="off">
    <button type="button" class="icon-btn pr-remove" aria-label="${esc(L.remove())}" title="${esc(L.remove())}">×</button>`;
  pageRows.append(row);
  row.querySelector('.pr-remove').addEventListener('click', () => {
    row.remove();
    refresh();
  });
  row.querySelectorAll('input').forEach((i) => i.addEventListener('input', refresh));
  return row;
}

function currentInput() {
  const fd = new FormData(form);
  const pages = $$('.page-row', pageRows).map((row) => ({
    title: $('.pr-title', row).value,
    url: $('.pr-url', row).value,
    description: $('.pr-note', row).value
  }));
  return {
    name: fd.get('name') || '',
    url: fd.get('url') || '',
    summary: fd.get('summary') || '',
    details: fd.get('details') || '',
    pages,
    contact: fd.get('contact') || '',
    notes: fd.get('notes') || ''
  };
}

let lastOutput = '';
function refresh() {
  const input = currentInput();
  const text = mode === 'llms' ? generateLlms(input) : buildJsonLd(input);
  lastOutput = text;
  const prevScroll = outText.parentElement.scrollTop;
  outText.textContent = text;
  outText.parentElement.scrollTop = prevScroll;
  const bytes = new TextEncoder().encode(text).length;
  outBadge.textContent = L.bytes(bytes);
  outMeta.textContent = L.outMeta(text.split('\n').length, text.length);
  poll();
}

/* ------------------------------------------------------------- 진단 렌더 --- */
const BOT_ROLE_KO = {
  'Model training crawler': '모델 학습 크롤러',
  'Search index crawler': '검색 색인 크롤러',
  'Fetches a page when a user asks': '사용자 요청 시 페이지를 가져옴',
  'Fetches a page on user request': '사용자 요청 시 페이지를 가져옴',
  'Gemini training and grounding': 'Gemini 학습·그라운딩',
  'Apple Intelligence training': 'Apple Intelligence 학습',
  'Open dataset crawler': '공개 데이터셋 크롤러',
  'Training crawler': '학습 크롤러'
};

function renderBots(result) {
  const empty = result.empty;
  robotsNote.hidden = !empty;
  robotsNote.textContent = lang === 'ko'
    ? 'robots.txt가 비어 있습니다. 크롤러는 모두 허용으로 처리됩니다.'
    : 'No robots.txt pasted. Crawlers are treated as allowed.';
  const s = result.summary;
  botsSummary.textContent = L.bots(s.blocked, s.partial, s.allowed);

  botsBody.innerHTML = result.bots.map((b) => {
    const label = b.source === 'none' ? L.none() : b.state === 'blocked' ? L.blocked() : b.state === 'partial' ? L.partial() : L.allowed();
    const cls = b.source === 'none' ? 'none' : b.state;
    const role = lang === 'ko' ? (BOT_ROLE_KO[b.role] || b.role) : b.role;
    return `<tr>
      <th scope="row"><b>${esc(b.id)}</b><span class="vendor">${esc(b.vendor)} · ${esc(role)}</span></th>
      <td><span class="chip chip-${cls}">${esc(label)}</span><span class="src">${esc(L.src(b.source))}</span></td>
      <td class="rule-cell">${b.rule ? `<code>${esc(b.rule)}</code>` : '<span class="muted">—</span>'}</td>
    </tr>`;
  }).join('');
}

function renderScore(score, empty) {
  ring.style.strokeDashoffset = String(314.16 * (1 - score.score / 100));
  ring.dataset.grade = score.grade;
  scoreValue.textContent = String(score.score);
  scoreGrade.textContent = GRADE_TEXT[score.grade][lang === 'ko' ? 1 : 0];
  scoreGrade.className = `badge badge-${score.grade}`;
  if (empty) {
    scoreHint.textContent = lang === 'ko' ? 'llms.txt를 붙여넣으면 점수가 나옵니다.' : 'Paste an llms.txt to score it.';
  } else {
    const hint = {
      excellent: lang === 'ko' ? 'AI 에이전트가 바로 읽을 수 있는 구조입니다.' : 'An AI agent can read this directly.',
      good: lang === 'ko' ? '기본은 갖췄습니다. 설명이 없는 링크와 연락처를 채우면 100점에 가깝습니다.' : 'The basics are there. Fill in link notes and a contact section to approach 100.',
      weak: lang === 'ko' ? '제목·요약·링크 설명이 빠져 있습니다. 아래 항목부터 고치세요.' : 'The title, summary or link notes are missing. Start with the items below.',
      missing: lang === 'ko' ? '제목과 요약부터 시작하세요. 10분이면 됩니다.' : 'Start with a title and a summary. It takes ten minutes.'
    }[score.grade];
    scoreHint.textContent = hint;
  }
  scoreStats.textContent = L.scoreStats(score.stats.sections, score.stats.links, score.stats.characters);

  scoreChecks.innerHTML = score.checks.map((c) => {
    const label = CHECK_LABEL[c.key][lang === 'ko' ? 1 : 0];
    let detail = CHECK_DETAIL[c.key][lang === 'ko' ? 1 : 0];
    if (c.key === 'sections' && c.ok) detail = lang === 'ko' ? `구역 ${score.stats.sections}개` : `${score.stats.sections} section(s)`;
    if (c.key === 'links') detail = lang === 'ko' ? `링크 ${score.stats.links}개` : `${score.stats.links} link(s)`;
    if (c.key === 'length') detail = lang === 'ko' ? `${score.stats.characters.toLocaleString()}자` : `${score.stats.characters.toLocaleString()} characters`;
    return `<li class="${c.ok ? 'ok' : 'no'}">
      <span class="tick ${c.ok ? 'ok' : 'no'}" aria-hidden="true">${c.ok ? '✓' : '·'}</span>
      <div><b>${esc(label)}</b><span>${esc(detail)}</span></div>
      <span class="pts">${c.points}/${c.max}</span>
    </li>`;
  }).join('');
}

let pollTimer = null;
function poll() {
  clearTimeout(pollTimer);
  pollTimer = setTimeout(() => {
    const robotsText = robotsInput.value;
    const llmsText = llmsInput.value;
    robotsCount.textContent = L.lines(robotsText ? robotsText.trim().split(/\r?\n/).length : 0);
    llmsCount.textContent = L.chars(llmsText.length);
    renderBots(analyzeRobots(robotsText));
    renderScore(scoreLlms(llmsText), !llmsText.trim());
  }, 90);
}

/* ----------------------------------------------------------------- 이벤트 --- */
form.addEventListener('input', refresh);
form.addEventListener('change', refresh);
form.addEventListener('submit', (e) => e.preventDefault());

$$('[data-out]').forEach((btn) => {
  btn.addEventListener('click', () => {
    mode = btn.dataset.out;
    $$('[data-out]').forEach((b) => b.setAttribute('aria-selected', String(b === btn)));
    outText.parentElement.setAttribute('aria-labelledby', btn.id);
    refresh();
  });
});

copyBtn.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(lastOutput);
    copyBtn.textContent = L.copied();
  } catch (e) {
    copyBtn.textContent = L.copyFailed();
    const range = document.createRange();
    range.selectNodeContents(outText);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
  }
  setTimeout(() => { copyBtn.textContent = t('out.copy') || 'Copy'; }, 1600);
});

downloadBtn.addEventListener('click', () => {
  const isJson = mode === 'json';
  const blob = new Blob([lastOutput], { type: isJson ? 'application/ld+json' : 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = isJson ? 'structured-data.json' : 'llms.txt';
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

$('#add-page').addEventListener('click', () => {
  const row = addPageRow({ title: '', url: '', description: '' });
  row.querySelector('.pr-title').focus();
  refresh();
});

[robotsInput, llmsInput].forEach((el) => el.addEventListener('input', poll));

$$('[data-sample]').forEach((b) => b.addEventListener('click', () => {
  const key = b.dataset.sample;
  if (SAMPLES[key]) {
    robotsInput.value = key === 'robotsSelective' || key === 'robotsBlockingAll' ? SAMPLES[key] : robotsInput.value;
    llmsInput.value = key === 'llmsGood' || key === 'llmsThin' ? SAMPLES[key] : llmsInput.value;
  }
  poll();
}));

$$('[data-clear]').forEach((b) => b.addEventListener('click', () => {
  if (b.dataset.clear === 'robots') robotsInput.value = '';
  else llmsInput.value = '';
  poll();
}));

$$('[data-lang]').forEach((b) => b.addEventListener('click', () => applyLang(b.dataset.lang)));

(() => {
  const b = $('[data-theme-toggle]');
  if (!b) return;
  b.addEventListener('click', () => {
    const cur = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    const next = cur === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try { localStorage.setItem('calc.theme', next); } catch (e) { /* ignore */ }
    b.setAttribute('aria-label', next === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
  });
})();

/* 시작 --------------------------------------------------------------------- */
$$('[data-i18n]').forEach((el) => {
  const key = el.dataset.i18n;
  if (!originals.has(key)) originals.set(key, { html: el.innerHTML });
});

addPageRow({ title: 'Home', url: 'https://analytics.example.com/', description: 'What the product does, in one paragraph.' });
addPageRow({ title: 'Getting started', url: 'https://analytics.example.com/docs/start', description: 'Install the script in five minutes.' });
addPageRow({ title: 'Docs', url: 'https://analytics.example.com/docs/', description: 'Metrics, API and self-hosting.' });

let startLang = 'en';
try { startLang = localStorage.getItem('geo.lang') === 'ko' ? 'ko' : 'en'; } catch (e) { /* ignore */ }
applyLang(startLang);
refresh();
poll();
