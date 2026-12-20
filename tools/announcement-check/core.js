// 공고문 붙여넣기 진단 — 핵심 로직 (브라우저/Node 공용, 네트워크 사용 없음)
// 입력 텍스트는 호출한 쪽(브라우저) 밖으로 나가지 않는다. 추출은 규칙 기반 휴리스틱이다.

const DOC_KEYWORDS = [
  '주민등록등본', '가족관계증명서', '재학증명서', '졸업증명서', '성적증명서',
  '소득금액증명', '소득증빙', '통장사본', '신분증 사본', '신분증',
  '사업자등록증', '건강보험 자격득실', '자격득실확인서', '신청서',
  '개인정보 수집·이용 동의서', '개인정보 동의서', '포트폴리오', '이력서',
  '자기소개서', '추천서', '임대차계약서', '등기부등본', '재직증명서',
  '경력증명서', '수료증', '자격증 사본', '작품 파일', '제안서', '계획서',
];

const ELIGIBILITY_PATTERNS = [
  [/만\s*\d{1,2}\s*세\s*(?:이상|이하|미만|초과)?(?:\s*~\s*만?\s*\d{1,2}\s*세)?/g, '연령'],
  [/중위소득\s*\d{1,3}\s*%\s*(?:이하|미만)?/g, '소득 기준'],
  [/(?:대학원생|대학생|청년|소상공인|중소기업|무주택자?|세대주|구직자|재직자|프리랜서|자영업자|신혼부부|다자녀|한부모|장애인|국가유공자)/g, '대상'],
  [/(?:거주자|거주하는|주민등록상|주소지)/g, '거주 요건'],
  [/(?:재학 중|휴학생|졸업 예정|졸업 후\s*\d+\s*년 이내)/g, '학적 요건'],
  [/(?:사업자등록|사업 개시|창업\s*\d+\s*년 이내|예비창업자)/g, '사업 요건'],
];

const DEADLINE_WORDS = ['마감', '까지', '접수', '신청 기간', '신청기간', '제출', '종료', '모집 기간', '모집기간', '응모 기간'];
const NEGATIVE_WORDS = ['발표', '심사', '시상', '개최', '시작', '오리엔테이션', '설명회', '면접', '교육'];

function pad(n) { return String(n).padStart(2, '0'); }
export function isoDate(y, m, d) { return `${y}-${pad(m)}-${pad(d)}`; }

function validDate(y, m, d) {
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

// 날짜 후보 수집: 전체 날짜 / 연도 없는 날짜 / 범위 끝의 축약 날짜
export function findDates(text, refDate) {
  const ref = refDate ? new Date(refDate + 'T00:00:00Z') : new Date();
  const refY = ref.getUTCFullYear();
  const found = []; // {y,m,d,time,index,raw,rangeEnd}
  const push = (y, m, d, index, raw, rangeEnd) => {
    if (!validDate(y, m, d)) return;
    // 뒤따르는 시각 (24:00, 18시, 오후 6시 등)
    const tail = text.slice(index + raw.length, index + raw.length + 14);
    let time = null;
    let tm = tail.match(/^\s*(?:\([^)]{1,3}\))?\s*(\d{1,2}):(\d{2})/);
    if (tm) time = `${pad(Math.min(+tm[1], 23))}:${tm[2]}`;
    else {
      tm = tail.match(/^\s*(?:\([^)]{1,3}\))?\s*(오전|오후)?\s*(\d{1,2})\s*시/);
      if (tm) {
        let h = +tm[2];
        if (tm[1] === '오후' && h < 12) h += 12;
        if (tm[1] === '오전' && h === 12) h = 0;
        time = `${pad(Math.min(h, 23))}:00`;
      }
    }
    // "2026.12.22 ~ 2026.12.26"처럼 범위 끝이 전체 날짜인 경우도 범위 끝으로 본다
    const before = text.slice(Math.max(0, index - 4), index);
    found.push({ y, m, d, time, index, raw, rangeEnd: !!rangeEnd || /[~∼]\s*$/.test(before), iso: isoDate(y, m, d) });
  };

  let m;
  // 1) YYYY년 M월 D일 / YYYY.MM.DD / YYYY-MM-DD / YYYY/MM/DD
  const full = /(\d{4})\s*(?:년|[.\-/])\s*(\d{1,2})\s*(?:월|[.\-/])\s*(\d{1,2})\s*일?/g;
  const fullSpans = [];
  while ((m = full.exec(text))) {
    push(+m[1], +m[2], +m[3], m.index, m[0]);
    fullSpans.push([m.index, m.index + m[0].length, +m[1], +m[2]]);
  }
  const inFull = (i) => fullSpans.some(([a, b]) => i >= a && i < b);

  // 2) 범위 끝 축약: ~12.29 / ~29일 / ~12월 29일 (앞 날짜의 연·월 상속)
  const rangeEnd = /[~∼\-–—]\s*(?:(\d{1,2})\s*(?:월|[.\/])\s*)?(\d{1,2})\s*일?(?![\d%])/g;
  while ((m = rangeEnd.exec(text))) {
    if (inFull(m.index)) continue;
    // 가장 가까운 앞 전체 날짜에서 연도(와 필요시 월) 상속
    const prev = [...fullSpans].reverse().find(([, b]) => b <= m.index + 2);
    if (!prev) continue;
    const month = m[1] ? +m[1] : prev[3];
    let year = prev[2];
    if (month < prev[3]) year += 1; // 12월~1월 연도 넘김
    push(year, month, +m[2], m.index, m[0], true);
  }

  // 3) 연도 없는 M월 D일 (전체 날짜·범위 끝과 겹치지 않는 것만)
  const noYear = /(\d{1,2})\s*월\s*(\d{1,2})\s*일/g;
  while ((m = noYear.exec(text))) {
    if (inFull(m.index)) continue;
    if (found.some((f) => Math.abs(f.index - m.index) < 4)) continue;
    let y = refY;
    // 이미 한참 지난 날짜면 내년으로 추정 (마감 공고는 미래 날짜가 일반적)
    const cand = Date.UTC(y, +m[1] - 1, +m[2]);
    if (cand < ref.getTime() - 60 * 86400000) y += 1;
    push(y, +m[1], +m[2], m.index, m[0]);
  }
  return found.sort((a, b) => a.index - b.index);
}

function contextScore(text, cand, refDate) {
  const before = text.slice(Math.max(0, cand.index - 40), cand.index);
  // 날짜 뒤 문맥은 같은 문장까지만 (다음 문장의 '심사·발표'가 마감일을 깎지 않게)
  const after = text.slice(cand.index + cand.raw.length, cand.index + cand.raw.length + 25).split(/[.\n]/)[0];
  let score = 0;
  for (const w of DEADLINE_WORDS) if (before.includes(w) || after.includes(w)) score += 3;
  for (const w of NEGATIVE_WORDS) if (before.includes(w) || after.includes(w)) score -= 4;
  if (cand.rangeEnd) score += 5; // 접수기간 A~B의 B가 마감
  if (cand.time) score += 1;
  const ref = refDate ? Date.parse(refDate + 'T00:00:00Z') : Date.now();
  const t = Date.parse(cand.iso + 'T00:00:00Z');
  if (t >= ref) score += 2; else score -= 6; // 지난 날짜는 마감일 가능성 낮음
  return score;
}

export function pickDeadline(text, refDate) {
  const dates = findDates(text, refDate);
  if (!dates.length) return { deadline: null, dates };
  const scored = dates.map((d) => ({ ...d, score: contextScore(text, d, refDate) }));
  scored.sort((a, b) => b.score - a.score || a.index - b.index);
  return { deadline: scored[0].score > -2 ? scored[0] : null, dates: scored };
}

export function findAmounts(text) {
  const out = [];
  const re = /(\d[\d,]*)\s*(억\s*원|억|만\s*원|만원|천\s*원|천원|원)/g;
  let m;
  while ((m = re.exec(text))) {
    const n = parseInt(m[1].replace(/,/g, ''), 10);
    const unit = m[2].replace(/\s/g, '');
    const mult = unit.startsWith('억') ? 100000000 : unit.startsWith('만') ? 10000 : unit.startsWith('천') ? 1000 : 1;
    const value = n * mult;
    if (value < 1000) continue; // 수수료·소액 노이즈 제외
    const seg = text.slice(Math.max(0, m.index - 16), m.index + m[0].length + 8);
    const label = /총상금|상금/.test(seg) ? '상금' : /지원금|지원/.test(seg) ? '지원금' : /최대/.test(seg) ? '최대 금액' : /월/.test(seg.slice(-24)) ? '월 금액' : '금액';
    out.push({ value, raw: m[0].trim(), label });
  }
  const seen = new Map();
  for (const a of out) if (!seen.has(a.value)) seen.set(a.value, a);
  return [...seen.values()].sort((a, b) => b.value - a.value).slice(0, 6);
}

export function findDocs(text) {
  return DOC_KEYWORDS.filter((k) => text.includes(k))
    .filter((k, i, arr) => !arr.some((o) => o !== k && o.includes(k) && text.includes(o)));
}

export function findEligibility(text) {
  const out = [];
  for (const [re, label] of ELIGIBILITY_PATTERNS) {
    re.lastIndex = 0;
    let m;
    const hits = new Set();
    while ((m = re.exec(text)) && hits.size < 4) hits.add(m[0].trim());
    for (const h of hits) out.push({ label, text: h });
  }
  return out.slice(0, 10);
}

export function dday(iso, refDate) {
  const ref = refDate ? Date.parse(refDate + 'T00:00:00Z') : (() => {
    const now = new Date();
    return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  })();
  return Math.round((Date.parse(iso + 'T00:00:00Z') - ref) / 86400000);
}

export function analyze(text, refDate) {
  const clean = String(text || '').slice(0, 30000);
  const { deadline, dates } = pickDeadline(clean, refDate);
  const amounts = findAmounts(clean);
  const docs = findDocs(clean);
  const eligibility = findEligibility(clean);
  const warnings = [];
  if (!deadline) warnings.push('마감일로 보이는 날짜를 찾지 못했습니다. 공고 원문에서 접수·신청 기간을 직접 확인하세요.');
  if (deadline && dday(deadline.iso, refDate) < 0) warnings.push('추출된 마감일이 이미 지났습니다. 연도가 생략된 공고라면 원문의 연도를 확인하세요.');
  if (dates.length > 1) warnings.push(`날짜가 ${dates.length}개 발견됐습니다. 발표·심사 날짜와 마감일을 혼동하지 않도록 원문과 대조하세요.`);
  return {
    deadline: deadline ? { iso: deadline.iso, time: deadline.time, dday: dday(deadline.iso, refDate), raw: deadline.raw.trim() } : null,
    allDates: dates.map((d) => ({ iso: d.iso, time: d.time, raw: d.raw.trim() })),
    amounts, docs, eligibility, warnings,
    charCount: clean.length,
  };
}

function icsEscape(s) {
  return String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
}

export function makeIcs(result, title, backlink) {
  if (!result.deadline) return null;
  const { iso, time } = result.deadline;
  const [y, mo, d] = iso.split('-');
  const [hh, mm] = (time || '23:59').split(':');
  const stamp = `${y}${mo}${d}T${hh}${mm}00`;
  let hash = 0;
  const seed = iso + title;
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//life-tools//announcement-check//KO',
    'BEGIN:VEVENT',
    `UID:announcement-${hash.toString(16)}@tlschs10038.github.io`,
    `DTSTAMP:${stamp}`,
    `DTSTART:${stamp}`,
    `SUMMARY:${icsEscape('[마감] ' + (title || '공고 마감'))}`,
    `DESCRIPTION:${icsEscape('공고문 붙여넣기 진단으로 만든 마감 알림입니다. 최종 일정은 공고 원문에서 확인하세요.' + (backlink ? '\n다시 확인: ' + backlink : ''))}`,
    'BEGIN:VALARM', 'TRIGGER:-P1D', 'ACTION:DISPLAY', 'DESCRIPTION:내일 마감입니다', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR',
  ];
  return lines.join('\r\n');
}

export function makeSummary(result, title) {
  const lines = [`[${title || '공고 진단'}]`];
  if (result.deadline) {
    const dd = result.deadline.dday;
    lines.push(`마감: ${result.deadline.iso}${result.deadline.time ? ' ' + result.deadline.time : ''} (${dd === 0 ? '오늘' : dd > 0 ? 'D-' + dd : 'D+' + -dd})`);
  }
  if (result.amounts.length) lines.push('금액: ' + result.amounts.map((a) => `${a.label} ${a.value.toLocaleString('ko-KR')}원`).join(', '));
  if (result.eligibility.length) lines.push('자격 신호: ' + result.eligibility.map((e) => e.text).join(', '));
  if (result.docs.length) lines.push('준비 서류: ' + result.docs.join(', '));
  lines.push('※ 자동 추출 결과입니다. 최종 확인은 공고 원문에서 하세요.');
  return lines.join('\n');
}
