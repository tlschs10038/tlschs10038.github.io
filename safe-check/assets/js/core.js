/* ==========================================================================
   safe-check — 스미싱 문자 위험도 + 건강검진 수치 판독
   순수 함수. 입력은 브라우저 밖으로 나가지 않는다.
   ========================================================================== */

/* ---------------------------------------------------------------- 스미싱 --- */

const SHORTENERS = [
  'me2.do', 'bit.ly', 'buly.kr', 'han.gl', 'url.kr', 'vo.la', 't.ly', 'goo.gl',
  'is.gd', 'cutt.ly', 'tinyurl.com', 's.id', 'lnk.to', 'dvddu.com', 'abit.ly',
  'rebrand.ly', 'shorturl.at', 'ow.ly', 'buff.ly', 'urlz.kr', 'kko.kr'
];

const SUSPICIOUS_TLDS = ['xyz', 'top', 'cc', 'tk', 'biz', 'click', 'shop', 'site', 'link', 'live', 'online', 'store'];

const INSTITUTIONS = [
  '검찰', '경찰', '국세청', '금융감독원', '금감원', '건강보험공단', '국민건강보험',
  '법원', '우체국', '관세청', '행정안전부', '고용노동부', '소방서', '경찰청',
  '은행', '카드사', '저축은행', '캠핑장', '숙박업소'
];

const INSTITUTION_CONTEXT = [
  '사건', '수사', '조사', '체납', '압류', '미납', '범죄', '신고', '통지',
  '명의', '위반', '과태료', '지급정지', '소환', '출석', '벌금', '예약'
];

const rule = (id, weight, label, patterns, advice, test) => ({ id, weight, label, patterns, advice, test });
export const SMISHING_RULES = [
  rule('remote', 35, '원격제어 앱 설치 유도', [
    /팀\s*뷰어/gi, /teamviewer/gi, /애니\s*데스크/gi, /anydesk/gi, /원격\s*(?:제어|지원|접속)/gi,
    /화면\s*공유/gi, /퀵\s*서포트/gi, /quicksupport/gi, /스마트폰\s*연결/gi
  ], '원격제어 앱을 설치했다면 즉시 삭제하고, 은행 앱 비밀번호를 바꾼 뒤 금융감독원(1332)에 지급정지를 요청하세요.'),
  rule('apk', 30, '앱 파일(APK) 설치 유도', [
    /\.apk\b/gi, /apk\s*(?:파일|설치|다운)/gi, /출처를\s*알\s*수\s*없는\s*앱/gi,
    /앱을?\s*설치(?:하|해|한)/gi, /어플\s*설치/gi, /응용\s*프로그램\s*설치/gi, /설치\s*후\s*실행/gi
  ], '문자로 받은 링크에서 앱을 설치하지 마세요. 정부·금융기관은 문자 링크로 앱 설치를 요구하지 않습니다.'),
  rule('credentials', 28, '개인정보·인증번호 요구', [
    /주민(?:등록)?\s*번호/gi, /신분증/gi, /카드\s*번호/gi, /cvc/gi, /비밀번호/gi,
    /인증\s*번호/gi, /otp/gi, /보안\s*카드/gi, /공인\s*인증서/gi, /6\s*자리/gi, /계좌\s*비밀번호/gi
  ], '인증번호·주민등록번호·카드번호는 어떤 기관도 문자로 요구하지 않습니다. 이미 알려줬다면 카드사와 금융감독원(1332)에 즉시 알리세요.'),
  rule('impersonation', 25, '기관 사칭', [], '기관은 문자 링크로 송금이나 앱 설치를 요구하지 않습니다. 기관 대표번호로 직접 전화해 확인하세요.', (src) => {
    const inst = INSTITUTIONS.filter((name) => src.includes(name));
    if (!inst.length) return [];
    const ctx = INSTITUTION_CONTEXT.filter((word) => src.includes(word));
    if (!ctx.length) return [];
    return [`${inst.slice(0, 2).join(', ')} + ${ctx.slice(0, 3).join(', ')}`];
  }),
  rule('shortener', 25, '단축 주소', SHORTENERS.map((host) => new RegExp(host.replace(/\./g, '\\.'), 'gi')),
    '단축 주소는 실제 목적지를 숨깁니다. 링크를 누르지 말고 공식 앱이나 홈페이지에서 직접 확인하세요.'),
  rule('money', 20, '송금·이체 요구', [
    /계좌\s*(?:이체|입금)/gi, /송금/gi, /안전\s*계좌/gi, /보증금/gi, /상환금/gi,
    /계좌로\s*(?:보내|입금|송금|이체)/gi,
    /입금\s*(?:요청|바랍니다|해\s*주)/gi, /이체\s*(?:요청|바랍니다|해\s*주)/gi, /납부\s*(?:바랍니다|해\s*주)/gi
  ], '송금·이체 요청은 받은 번호로 되돌려 전화해 사실인지 확인하세요. 확인 전에는 절대 보내지 마세요.'),
  rule('suspiciousHost', 20, '수상한 주소', [
    new RegExp(`\\.(?:${SUSPICIOUS_TLDS.join('|')})\\b`, 'gi'), /xn--/gi
  ], '주소 끝부분이 낯설면 기관 공식 도메인과 비교하세요. 비슷하게 생긴 철자 바꾸기 주소가 많습니다.'),
  rule('ipHost', 20, 'IP 주소로 된 링크', [/https?:\/\/\d{1,3}(?:\.\d{1,3}){3}/gi],
    'IP 주소를 그대로 쓴 링크는 정상 기관 사이트가 아닐 가능성이 높습니다.'),
  rule('funeral', 18, '부고·청첩장 사칭', [
    /부고/gi, /별세/gi, /청첩장/gi, /모바일\s*청첩장/gi, /축의금/gi, /조의금/gi, /발인/gi, /장례/gi
  ], '아는 사람 이름이 보여도 링크는 누르지 말고, 평소 쓰던 번호로 직접 전화해 확인하세요.'),
  rule('urgency', 15, '긴급·협박 표현', [
    /긴급/gi, /즉시/gi, /오늘까지/gi, /24\s*시간/gi, /최종\s*통지/gi, /소송/gi, /체포/gi,
    /구속/gi, /계정\s*정지/gi, /이용\s*정지/gi, /서비스\s*종료/gi, /강제\s*집행/gi, /벌금/gi, /과태료/gi
  ], '시간을 재촉하는 문구는 판단을 흐리게 만드는 장치입니다. 진짜 급한 일이면 전화로 확인할 수 있습니다.'),
  rule('subsidy', 15, '지원금·환급금 미끼', [
    /지원금/gi, /환급금/gi, /환급/gi, /보조금/gi, /재난\s*지원금/gi, /청년\s*수당/gi, /지원\s*대상/gi, /선착순/gi
  ], '지원금 안내는 정부24·복지로 같은 공식 사이트에서 직접 조회하세요. 문자 링크로 신청받지 않습니다.'),
  rule('loan', 15, '대출 스팸', [
    /무직자/gi, /신용\s*불량/gi, /당일\s*대출/gi, /선\s*입금/gi, /저금리/gi, /대환\s*대출/gi, /소액\s*대출/gi
  ], '대출 빙자 사기는 선입금을 요구합니다. 정식 금융회사는 대출 전에 돈을 받지 않습니다.'),
  rule('sender', 12, '의심 발신번호', [/(?:^|\D)070(?:\D|$)/g, /(?:^|\D)050\d(?:\D|$)/g, /\+\d{1,3}[\s-]?\d{2,4}/g],
    '070·050·국제번호는 발신자를 숨기기 쉽습니다. 저장되지 않은 번호의 링크는 더 의심하세요.'),
  rule('delivery', 12, '택배 사칭', [
    /택배/gi, /운송장/gi, /배송/gi, /반송/gi, /주소\s*불명/gi, /수취인/gi, /집하/gi, /물품\s*보관/gi, /도착/gi
  ], '택배 안내는 운송장 번호로 택배사 공식 앱에서 확인하세요. 주소 수정 링크는 특히 조심하세요.'),
  rule('prize', 10, '당첨·경품 미끼', [
    /당첨/gi, /축하\s*드립니다/gi, /경품/gi, /상품권/gi, /기프티콘/gi, /이벤트\s*당첨/gi
  ], '당첨 알림에는 개인정보나 배송비를 요구하지 않습니다. 요구하면 사기입니다.'),
  rule('anyUrl', 8, '링크 포함', [/https?:\/\/[^\s<>"']+/gi],
    '문자에 링크가 있으면 주소를 직접 확인하기 전에는 누르지 마세요.')
];

const GRADE_INFO = {
  danger: { label: '매우 위험', short: 'danger' },
  caution: { label: '주의', short: 'caution' },
  low: { label: '낮음', short: 'low' },
  safe: { label: '특이 신호 없음', short: 'safe' }
};

function compact(str) {
  return String(str || '').replace(/\s+/g, ' ').trim();
}

export function analyzeMessage(text) {
  const src = String(text ?? '');
  const flags = [];
  let score = 0;

  for (const r of SMISHING_RULES) {
    const evidence = [];
    if (typeof r.test === 'function') {
      for (const e of r.test(src) || []) {
        const item = compact(e);
        if (item) evidence.push(item);
      }
    }
    for (const pattern of r.patterns || []) {
      pattern.lastIndex = 0;
      const matches = src.match(pattern);
      if (matches) {
        for (const m of matches) {
          const e = compact(m);
          if (e && !evidence.some((x) => x.toLowerCase() === e.toLowerCase())) evidence.push(e);
        }
      }
    }
    if (evidence.length) {
      score += r.weight;
      flags.push({ id: r.id, label: r.label, weight: r.weight, evidence: evidence.slice(0, 4), advice: r.advice });
    }
  }

  score = Math.min(100, score);
  let grade = 'safe';
  if (score >= 70) grade = 'danger';
  else if (score >= 40) grade = 'caution';
  else if (score >= 15) grade = 'low';

  const advice = [];
  const has = (id) => flags.some((f) => f.id === id);

  if (has('remote') || has('apk')) {
    advice.push('이미 앱을 설치했다면 지금 삭제하고, 휴대폰을 재부팅한 뒤 금융감독원 1332에 지급정지를 요청하세요.');
  }
  if (has('credentials')) {
    advice.push('인증번호를 알려줬다면 해당 금융사와 카드사에 즉시 연락해 거래를 정지하세요.');
  }
  if (has('money')) {
    advice.push('송금한 뒤라면 112 또는 금융감독원 1332에 신고하고, 은행에 지급정지를 요청하세요.');
  }
  if (has('impersonation') || has('subsidy')) {
    advice.push('기관 대표번호(국세청 126, 경찰 112, 금감원 1332, 건강보험공단 1577-1000)로 직접 전화해 확인하세요.');
  }
  if (has('shortener') || has('suspiciousHost') || has('ipHost')) {
    advice.push('링크는 열지 말고, 필요하면 공식 앱이나 주소를 직접 입력해 들어가세요.');
  }
  if (has('funeral')) {
    advice.push('지인 이름이 보여도 평소 번호로 직접 전화해 확인하세요. 그 사이 계좌가 바뀌었다는 문자는 대표적인 사기 수법입니다.');
  }
  if (!advice.length) {
    advice.push('낯선 링크나 송금 요청이 없다면 위험 신호는 크지 않습니다. 그래도 출처가 불분명하면 공식 앱에서 직접 확인하세요.');
  }
  advice.push('의심되면 문자를 지우지 말고 캡처해 두고, 한국인터넷진흥원 118 또는 경찰 112에 신고하세요.');

  const links = [];
  const linkRe = /https?:\/\/[^\s<>"')]+/gi;
  let m;
  while ((m = linkRe.exec(src)) !== null) {
    try {
      const u = new URL(m[0]);
      links.push({ raw: m[0], host: u.hostname, short: SHORTENERS.includes(u.hostname.replace(/^www\./, '')) });
    } catch (e) {
      links.push({ raw: m[0], host: '', short: false });
    }
  }

  return {
    empty: !src.trim(),
    score,
    grade,
    gradeLabel: GRADE_INFO[grade].label,
    flags,
    advice,
    links,
    stats: { characters: src.length, flags: flags.length, links: links.length }
  };
}

/* -------------------------------------------------------------- 건강검진 --- */

export const SEX_LABEL = { male: '남성', female: '여성' };

const OUT = (status, title, text, advice) => ({ status, title, text, advice });

function band(value, lowNormal, highNormal, highBorder, opts = {}) {
  if (value < lowNormal) return OUT('caution', opts.lowTitle || '낮음', opts.lowText || '', opts.lowAdvice || '');
  if (value < highNormal) return OUT('normal', '정상 범위', opts.normalText || '', opts.normalAdvice || '');
  if (highBorder != null && value < highBorder) return OUT('border', '경계 범위', opts.borderText || '', opts.borderAdvice || '');
  return OUT('caution', opts.highTitle || '높음', opts.highText || '', opts.highAdvice || '');
}

export function assessBP(sys, dia) {
  if (!sys && !dia) return null;
  const s = Number(sys) || 0;
  const d = Number(dia) || 0;
  if (s >= 180 || d >= 110) {
    return OUT('caution', '고혈압 위험 범위', '수축기 180 이상 또는 이완기 110 이상은 즉시 진료가 필요한 수준입니다.', '가까운 응급실이나 의료기관에서 바로 진료를 받으세요.');
  }
  if (s >= 140 || d >= 90) {
    return OUT('caution', '고혈압 범위', '수축기 140 이상 또는 이완기 90 이상은 고혈압으로 봅니다.', '가정에서 다시 재어 보고, 반복되면 의료기관에서 진료를 받으세요.');
  }
  if (s >= 120 || d >= 80) {
    return OUT('border', '주의혈압', '정상보다 조금 높습니다. 생활습관을 점검할 시기입니다.', '짠 음식과 음주를 줄이고, 주 3회 이상 유산소 운동을 해 보세요.');
  }
  if (s && d) return OUT('normal', '정상 범위', '수축기 120 미만, 이완기 80 미만입니다.', '현재 습관을 유지하세요.');
  return null;
}

export function assessGlucose(v) {
  if (!v) return null;
  if (v < 70) return OUT('caution', '낮음', '공복혈당 70 미만은 저혈당 범위입니다.', '어지럽거나 식은땀이 나면 당분을 섭취하고, 반복되면 진료를 받으세요.');
  if (v < 100) return OUT('normal', '정상 범위', '공복혈당 100 미만입니다.', '현재 식습관을 유지하세요.');
  if (v < 126) return OUT('border', '공복혈당장애', '100~125는 당뇨 전 단계로 봅니다.', '정제 탄수화물과 당류를 줄이고, 6개월~1년 안에 재검사하세요.');
  return OUT('caution', '당뇨병 범위', '공복혈당 126 이상은 당뇨병 진단 기준에 해당합니다.', '의료기관에서 당화혈색소 검사와 진료를 받으세요.');
}

export function assessTotalChol(v) {
  if (!v) return null;
  if (v < 200) return OUT('normal', '정상 범위', '총콜레스테롤 200 미만입니다.', '현재 식습관을 유지하세요.');
  if (v < 240) return OUT('border', '경계 범위', '200~239는 경계 수준입니다.', '포화지방을 줄이고 3~6개월 뒤 다시 확인하세요.');
  return OUT('caution', '높음', '총콜레스테롤 240 이상입니다.', 'LDL과 중성지방을 함께 보고, 의료기관에서 상담하세요.');
}

export function assessLdl(v) {
  if (!v) return null;
  if (v < 130) return OUT('normal', '정상 범위', 'LDL 130 미만입니다.', '심혈관질환이 있다면 목표는 더 낮습니다(70~100 미만).');
  if (v < 160) return OUT('border', '경계 범위', 'LDL 130~159입니다.', '식습관을 조정하고 3~6개월 뒤 재검사하세요.');
  return OUT('caution', '높음', 'LDL 160 이상입니다.', '심혈관질환 위험을 함께 평가해야 하므로 진료를 권합니다.');
}

export function assessHdl(v, sex = 'male') {
  if (!v) return null;
  const low = sex === 'female' ? 50 : 40;
  if (v < low) return OUT('caution', '낮음', `HDL이 ${low} 미만입니다. HDL은 높을수록 좋습니다.`, '유산소 운동과 금연이 HDL을 올리는 데 도움이 됩니다.');
  if (v < 60) return OUT('normal', '정상 범위', 'HDL 40~59(여성 50~59)는 정상 범위입니다.', '운동 습관을 유지하세요.');
  return OUT('normal', '좋음', 'HDL 60 이상은 심혈관에 유리한 수준입니다.', '현재 습관을 유지하세요.');
}

export function assessTriglyceride(v) {
  if (!v) return null;
  if (v < 150) return OUT('normal', '정상 범위', '중성지방 150 미만입니다.', '현재 식습관을 유지하세요.');
  if (v < 200) return OUT('border', '경계 범위', '중성지방 150~199입니다.', '술과 당류, 정제 탄수화물을 줄이세요.');
  return OUT('caution', '높음', '중성지방 200 이상입니다.', '음주와 고탄수화물 식사를 줄이고 진료를 받아 보세요.');
}

export function assessAst(v) {
  if (!v) return null;
  if (v <= 40) return OUT('normal', '정상 범위', 'AST 40 이하입니다.', '검사실 기준에 따라 상한이 다를 수 있습니다.');
  if (v < 80) return OUT('border', '경계 범위', 'AST가 정상 상한의 2배 미만입니다.', '음주·약물·운동 영향일 수 있어 4~8주 뒤 재검사하세요.');
  return OUT('caution', '높음', 'AST가 정상 상한의 2배 이상입니다.', '간염·지방간 등을 확인해야 하므로 진료를 받으세요.');
}

export function assessAlt(v) {
  if (!v) return null;
  if (v <= 35) return OUT('normal', '정상 범위', 'ALT 35 이하입니다.', '검사실 기준에 따라 상한이 다를 수 있습니다.');
  if (v < 80) return OUT('border', '경계 범위', 'ALT가 정상 상한의 2배 미만입니다.', '음주를 줄이고 4~8주 뒤 재검사하세요.');
  return OUT('caution', '높음', 'ALT가 정상 상한의 2배 이상입니다.', '간 기능 검사와 진료를 받으세요.');
}

export function assessGgt(v, sex = 'male') {
  if (!v) return null;
  const normal = sex === 'female' ? 35 : 63;
  if (v <= normal) return OUT('normal', '정상 범위', `γ-GTP ${normal} 이하입니다.`, '음주량을 유지하거나 줄이세요.');
  if (v <= normal * 2) return OUT('border', '경계 범위', '정상 상한의 2배 이내입니다.', '음주·약물 복용을 점검하고 재검사하세요.');
  return OUT('caution', '높음', '정상 상한의 2배를 넘습니다.', '음주가 원인인 경우가 많습니다. 진료와 금주를 권합니다.');
}

export function assessHemoglobin(v, sex = 'male') {
  if (!v) return null;
  if (sex === 'female') {
    if (v < 11) return OUT('caution', '낮음 (빈혈 의심)', '혈색소 11 미만입니다.', '빈혈 원인을 찾아야 합니다. 진료를 받으세요.');
    if (v < 12) return OUT('border', '경계', '혈색소 11~11.9입니다.', '식습관을 점검하고 재검사하세요.');
    if (v <= 15.5) return OUT('normal', '정상 범위', '여성 정상 범위(12~15.5)입니다.', '현재 상태를 유지하세요.');
    return OUT('caution', '높음', '혈색소 15.5 초과입니다.', '탈수나 다른 원인이 있을 수 있어 확인이 필요합니다.');
  }
  if (v < 12) return OUT('caution', '낮음 (빈혈 의심)', '혈색소 12 미만입니다.', '빈혈 원인을 찾아야 합니다. 진료를 받으세요.');
  if (v < 13) return OUT('border', '경계', '혈색소 12~12.9입니다.', '식습관을 점검하고 재검사하세요.');
  if (v <= 16.5) return OUT('normal', '정상 범위', '남성 정상 범위(13~16.5)입니다.', '현재 상태를 유지하세요.');
  return OUT('caution', '높음', '혈색소 16.5 초과입니다.', '탈수나 흡연 영향일 수 있어 확인이 필요합니다.');
}

export function assessCreatinine(v, sex = 'male') {
  if (!v) return null;
  const low = sex === 'female' ? 0.6 : 0.7;
  const high = sex === 'female' ? 1.2 : 1.4;
  if (v < low) return OUT('border', '낮음', '근육량이 적으면 낮게 나올 수 있습니다.', '다른 수치와 함께 판단하세요.');
  if (v <= high) return OUT('normal', '정상 범위', `정상 범위(${low}~${high})입니다.`, '현재 상태를 유지하세요.');
  if (v <= high + 0.2) return OUT('border', '경계', '정상 상한을 조금 넘습니다.', '수분 섭취와 근육량, 약물을 확인하고 재검사하세요.');
  return OUT('caution', '높음', '정상 상한을 크게 넘습니다.', '신장 기능을 확인해야 하므로 진료를 받으세요.');
}

export function ckdEpi(creatinine, age, sex = 'male') {
  const scr = Number(creatinine);
  const yrs = Number(age);
  if (!scr || !yrs) return null;
  const k = sex === 'female' ? 0.7 : 0.9;
  const a = sex === 'female' ? -0.241 : -0.302;
  const ratio = scr / k;
  const value = 142
    * Math.pow(Math.min(ratio, 1), a)
    * Math.pow(Math.max(ratio, 1), -1.2)
    * Math.pow(0.9938, yrs)
    * (sex === 'female' ? 1.012 : 1);
  return Math.round(value);
}

export function assessEgfr(v) {
  if (!v) return null;
  if (v >= 90) return OUT('normal', '정상 범위', 'eGFR 90 이상입니다.', '신장 기능이 정상 범위로 추정됩니다.');
  if (v >= 60) return OUT('border', '경도 감소', 'eGFR 60~89는 경도 감소로 표시됩니다.', '나이에 따라 흔하며, 단백뇨가 있으면 진료가 필요합니다.');
  if (v >= 45) return OUT('caution', '중등도 감소', 'eGFR 45~59입니다.', '신장내과 진료와 정기 검사를 권합니다.');
  if (v >= 30) return OUT('caution', '중등도~심한 감소', 'eGFR 30~44입니다.', '신장내과 진료가 필요합니다.');
  return OUT('caution', '심한 감소', 'eGFR 30 미만입니다.', '즉시 신장내과 진료를 받으세요.');
}

/* 화면에서 쓰는 지표 정의 -------------------------------------------------- */
export const METRIC_DEFS = [
  { id: 'bp', label: '혈압', unit: 'mmHg', kind: 'bp', hint: '수축기 / 이완기', placeholder: ['120', '80'] },
  { id: 'glucose', label: '공복혈당', unit: 'mg/dL', placeholder: '95' },
  { id: 'totalChol', label: '총콜레스테롤', unit: 'mg/dL', placeholder: '190' },
  { id: 'ldl', label: 'LDL 콜레스테롤', unit: 'mg/dL', placeholder: '110' },
  { id: 'hdl', label: 'HDL 콜레스테롤', unit: 'mg/dL', placeholder: '55' },
  { id: 'tg', label: '중성지방', unit: 'mg/dL', placeholder: '120' },
  { id: 'ast', label: 'AST', unit: 'IU/L', placeholder: '25' },
  { id: 'alt', label: 'ALT', unit: 'IU/L', placeholder: '25' },
  { id: 'ggt', label: 'γ-GTP', unit: 'IU/L', placeholder: '35' },
  { id: 'hb', label: '혈색소', unit: 'g/dL', placeholder: '14.5' },
  { id: 'creatinine', label: '크레아티닌', unit: 'mg/dL', placeholder: '1.0' },
  { id: 'egfr', label: 'eGFR', unit: 'mL/min/1.73㎡', placeholder: '자동 계산' }
];

export function assessAll(values = {}, ctx = {}) {
  const sex = ctx.sex === 'female' ? 'female' : 'male';
  const items = [];

  const put = (id, label, value, unit, result) => {
    if (result && value !== '' && value != null && Number(value) >= 0) {
      items.push({ id, label, value: Number(value), unit, ...result });
    }
  };

  const sys = values.bpSys;
  const dia = values.bpDia;
  const bp = assessBP(sys, dia);
  if (bp) items.push({ id: 'bp', label: '혈압', value: `${sys || '?'} / ${dia || '?'}`, unit: 'mmHg', ...bp });

  put('glucose', '공복혈당', values.glucose, 'mg/dL', assessGlucose(Number(values.glucose)));
  put('totalChol', '총콜레스테롤', values.totalChol, 'mg/dL', assessTotalChol(Number(values.totalChol)));
  put('ldl', 'LDL 콜레스테롤', values.ldl, 'mg/dL', assessLdl(Number(values.ldl)));
  put('hdl', 'HDL 콜레스테롤', values.hdl, 'mg/dL', assessHdl(Number(values.hdl), sex));
  put('tg', '중성지방', values.tg, 'mg/dL', assessTriglyceride(Number(values.tg)));
  put('ast', 'AST', values.ast, 'IU/L', assessAst(Number(values.ast)));
  put('alt', 'ALT', values.alt, 'IU/L', assessAlt(Number(values.alt)));
  put('ggt', 'γ-GTP', values.ggt, 'IU/L', assessGgt(Number(values.ggt), sex));
  put('hb', '혈색소', values.hb, 'g/dL', assessHemoglobin(Number(values.hb), sex));
  put('creatinine', '크레아티닌', values.creatinine, 'mg/dL', assessCreatinine(Number(values.creatinine), sex));

  let egfr = Number(values.egfr) || null;
  let egfrComputed = false;
  if (!egfr && values.creatinine && ctx.age) {
    egfr = ckdEpi(values.creatinine, ctx.age, sex);
    egfrComputed = true;
  }
  if (egfr) items.push({ id: 'egfr', label: 'eGFR', value: egfr, unit: 'mL/min/1.73㎡', computed: egfrComputed, ...assessEgfr(egfr) });

  const counts = { normal: 0, border: 0, caution: 0 };
  for (const it of items) counts[it.status] = (counts[it.status] || 0) + 1;

  return { items, counts, sex, total: items.length };
}
