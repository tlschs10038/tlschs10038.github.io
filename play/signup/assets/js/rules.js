/* rules.js — 규칙 풀. 12단계 기본 코스 + 변형/하드코어용 확장 풀. */
window.G1 = window.G1 || {};
(function (G1) {
  'use strict';

  /* ── 작은 도구들 ───────────────────────────── */
  function chars(s) { return Array.from(String(s || '')); }
  function len(s) { return chars(s).length; }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function countOf(s, ch) {
    var n = 0;
    chars(s).forEach(function (c) { if (c === ch) n++; });
    return n;
  }
  function findPalindrome(s) {
    var a = chars(s), n = a.length;
    for (var c = 0; c < n; c++) {
      /* 홀수 길이 */
      var l = c, r = c;
      while (l >= 0 && r < n && a[l] === a[r]) {
        if (r - l + 1 >= 3) return a.slice(l, r + 1).join('');
        l--; r++;
      }
      /* 짝수 길이 */
      l = c; r = c + 1;
      while (l >= 0 && r < n && a[l] === a[r]) {
        if (r - l + 1 >= 3) return a.slice(l, r + 1).join('');
        l--; r++;
      }
    }
    return null;
  }
  function isPrime(n) {
    if (!(n > 1)) return false;
    if (n % 2 === 0) return n === 2;
    for (var i = 3; i * i <= n; i += 2) if (n % i === 0) return false;
    return true;
  }

  /* 인증번호는 0을 쓰지 않고, 같은 숫자가 붙지 않도록 만듭니다.
     ('0 금지'나 '같은 글자 두 번 금지' 규칙과 부딪히지 않게) */
  function newOtp() {
    var d = '123456789', out = '';
    while (out.length < 4) {
      var c = d.charAt(Math.floor(Math.random() * d.length));
      if (out && out.charAt(out.length - 1) === c) continue;
      out += c;
    }
    return out;
  }

  /* ── 한국 시간 ─────────────────────────────── */
  var DOW = ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'];
  function kst() {
    var s = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit'
    }).format(new Date());
    var p = s.split('-');
    var y = +p[0], m = +p[1], d = +p[2];
    var dow = DOW[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
    return {
      y: y, m: m, d: d,
      mm: String(m).padStart(2, '0'),
      dd: String(d).padStart(2, '0'),
      mmdd: String(m).padStart(2, '0') + String(d).padStart(2, '0'),
      dow: dow,
      key: s
    };
  }

  /* 고정일 공휴일만 씁니다. 화면에는 항상 날짜를 같이 보여 주므로
     음력 공휴일이 목록에 없어도 문장은 사실과 어긋나지 않습니다. */
  var FIXED = [
    { m: 1, d: 1, name: '신정', alt: ['신정', '새해', '새해 첫날'], hint: '해가 바뀌는 첫날입니다.' },
    { m: 3, d: 1, name: '삼일절', alt: ['삼일절', '3.1절', '3·1절'], hint: '1919년 만세운동이 일어난 날입니다.' },
    { m: 5, d: 5, name: '어린이날', alt: ['어린이날'], hint: '아이가 하루 주인공이 되는 날입니다.' },
    { m: 6, d: 6, name: '현충일', alt: ['현충일'], hint: '국가를 위해 희생한 분들을 기억하는 날입니다.' },
    { m: 8, d: 15, name: '광복절', alt: ['광복절'], hint: '1945년, 나라를 되찾은 날입니다.' },
    { m: 10, d: 3, name: '개천절', alt: ['개천절'], hint: '단군이 나라를 세운 날이라고 전해집니다.' },
    { m: 10, d: 9, name: '한글날', alt: ['한글날'], hint: '훈민정음이 세상에 나온 날입니다.' },
    { m: 12, d: 25, name: '크리스마스', alt: ['크리스마스', '성탄절', '기독탄신일'], hint: '산타할아버지가 선물을 들고 옵니다.' }
  ];
  function nextHoliday(t) {
    var best = null, bestDays = 9999;
    FIXED.forEach(function (h) {
      for (var y = t.y; y <= t.y + 1; y++) {
        var day = Date.UTC(y, h.m - 1, h.d);
        var today = Date.UTC(t.y, t.m - 1, t.d);
        var diff = Math.round((day - today) / 86400000);
        if (diff >= 0 && diff < bestDays) { bestDays = diff; best = { m: h.m, d: h.d, name: h.name, alt: h.alt, hint: h.hint, days: diff }; }
      }
    });
    return best;
  }

  var T = kst();
  var HOL = nextHoliday(T);

  /* ── 규칙 정의 ─────────────────────────────── */
  /* kind: text | widget | display
     live(ctx) → 오른쪽 작은 계기판 문구
     check(ctx) → 통과 여부 */

  var R = {};

  R.len8 = {
    title: '8자 이상',
    body: function () { return '비밀번호는 8자 이상이어야 합니다. 요즘 기준으로는 짧지만, 저희는 관대한 편입니다.'; },
    hint: function () { return '여덟 글자만 채우면 됩니다. 한 글자씩 세어 보세요.'; },
    live: function (c) { return len(c.pw) + ' / 8자'; },
    check: function (c) { return len(c.pw) >= 8; }
  };

  R.digit1 = {
    title: '숫자를 하나',
    body: function () { return '비밀번호에 숫자를 최소 한 개 넣어 주세요. 0부터 9까지, 아무거나 괜찮습니다.'; },
    hint: function () { return '1을 하나 넣으면 끝입니다.'; },
    live: function (c) { return /[0-9]/.test(c.pw) ? '숫자 있음' : '숫자 없음'; },
    check: function (c) { return /[0-9]/.test(c.pw); }
  };

  R.join_word = {
    title: "'가입'을 넣어 주세요",
    body: function () { return '가입을 위해 비밀번호에 <b>가입</b>이라는 글자를 넣어 주세요. 진짜입니다.'; },
    hint: function () { return '가입. 두 글자 그대로 넣으면 됩니다.'; },
    live: function (c) { return c.pw.indexOf('가입') >= 0 ? '가입 있음' : '가입 없음'; },
    check: function (c) { return c.pw.indexOf('가입') >= 0; }
  };

  R.palindrome = {
    title: '거꾸로 읽어도 같은 단어',
    body: function () { return '비밀번호 안에 거꾸로 읽어도 같은 단어를 하나 넣어 주세요. 세 글자면 충분합니다.'; },
    hint: function () { return '토마토, 기러기, 오디오. 뒤집어도 글자가 그대로인 단어입니다.'; },
    live: function (c) {
      var p = findPalindrome(c.pw);
      return p ? "'" + p + "' 발견" : '아직 없음';
    },
    check: function (c) { return !!findPalindrome(c.pw); }
  };

  R.date_today = {
    title: '오늘 날짜',
    body: function () {
      return '비밀번호에 오늘 날짜를 넣어 주세요. 월과 일을 두 자리씩 이어 붙이면 됩니다.';
    },
    hint: function () {
      var t = kst();
      return '오늘은 ' + t.m + '월 ' + t.d + '일입니다. ' + t.mmdd + '를 넣어 보세요.';
    },
    live: function (c) {
      var t = kst();
      return c.pw.indexOf(t.mmdd) >= 0 ? '오늘 날짜 있음' : '4자리 필요';
    },
    conflicts: ['no_zero', 'norepeat'],
    check: function (c) { return c.pw.indexOf(kst().mmdd) >= 0; }
  };

  R.today_weekday = {
    title: '오늘 요일',
    body: function () {
      var t = kst();
      return '비밀번호에 오늘 요일을 넣어 주세요. <span class="ex">' + t.dow + '</span> 처럼 세 글자로 넣으면 됩니다.';
    },
    hint: function () { return '오늘은 ' + kst().dow + '입니다.'; },
    check: function (c) { return c.pw.indexOf(kst().dow) >= 0; }
  };

  R.holiday = {
    title: '곧 오는 공휴일',
    body: function () {
      if (!HOL) return '곧 오는 공휴일 이름을 비밀번호에 넣어 주세요.';
      return '비밀번호에 <b>' + HOL.m + '월 ' + HOL.d + '일</b>의 이름을 넣어 주세요. 곧 오는 공휴일입니다.';
    },
    hint: function () { return HOL ? (HOL.hint + " '" + HOL.name + "'를 넣어 보세요.") : '달력을 보세요.'; },
    live: function (c) {
      if (!HOL) return null;
      var ok = HOL.alt.some(function (a) { return c.pw.indexOf(a) >= 0; });
      return ok ? '공휴일 있음' : null;
    },
    check: function (c) {
      if (!HOL) return true;
      return HOL.alt.some(function (a) { return c.pw.indexOf(a) >= 0; });
    }
  };

  R.kkk_exact3 = {
    title: '웃음 인증',
    body: function () { return "비밀번호에 <b>ㅋ</b>을 정확히 세 번 넣어 주세요. 'ㅎㅎ'는 정중한 웃음이라 인정하지 않습니다."; },
    hint: function () { return 'ㅋ 세 번. 네 번은 과장입니다.'; },
    live: function (c) { return 'ㅋ ' + countOf(c.pw, 'ㅋ') + '개'; },
    check: function (c) { return countOf(c.pw, 'ㅋ') === 3; }
  };

  R.join_remove = {
    title: "'가입'은 이제 빼 주세요",
    body: function () { return '가입 절차가 끝났으니 비밀번호에서 <b>가입</b>을 지워 주세요. 남겨 두면 나중에 문제가 됩니다.'; },
    hint: function () { return '아까 그 두 글자입니다. 가입, 지우면 됩니다.'; },
    retires: ['join_word'],
    live: function (c) { return c.pw.indexOf('가입') >= 0 ? '아직 남아 있음' : '지웠습니다'; },
    check: function (c) { return c.pw.indexOf('가입') < 0; }
  };

  R.final_file = {
    title: '이름을 마무리해 주세요',
    body: function () { return '비밀번호 맨 끝에 <b>진짜최종</b>을 붙여 주세요. 최종은 원래 여러 번 옵니다.'; },
    hint: function () { return '맨 끝에 네 글자. 진짜최종.'; },
    conflicts: ['nim', 'first_last_same', 'prime_len'],
    live: function (c) {
      return /진짜최종$/.test(c.pw) ? '마무리됨' : '끝이 아직';
    },
    check: function (c) { return /진짜최종$/.test(c.pw); }
  };

  R.no_zero = {
    title: "'0'은 쓰지 마세요",
    body: function () { return '비밀번호에 숫자 0을 쓰지 마세요. 0은 너무 흔합니다. 다른 숫자로 바꿔 주세요.'; },
    hint: function () { return '0104, 1004 같은 숫자 대신 1이나 2로 바꾸면 됩니다.'; },
    live: function (c) { return c.pw.indexOf('0') >= 0 ? '0 있음' : '0 없음'; },
    conflicts: ['date_today', 'otp_read'],
    check: function (c) { return c.pw.indexOf('0') < 0; }
  };

  R.no_space = {
    title: '띄어쓰기는 사치입니다',
    body: function () { return '비밀번호에 띄어쓰기를 넣지 마세요. 비밀번호에 공백은 필요 없습니다.'; },
    hint: function () { return '스페이스 바를 한 번 눌렀는지 확인해 보세요. 보이지 않습니다.'; },
    check: function (c) { return !/\s/.test(c.pw); }
  };

  R.no_admin = {
    title: '혹시 admin은 아니시죠',
    body: function () { return "비밀번호에 'admin'을 넣을 수 없습니다. 관리자는 따로 있습니다."; },
    hint: function () { return 'admin, 다섯 글자만 빼면 됩니다.'; },
    check: function (c) { return c.pw.toLowerCase().indexOf('admin') < 0; }
  };

  R.symbol1 = {
    title: '특수문자를 하나',
    body: function () { return '특수문자를 한 개 이상 넣어 주세요. 느낌표 하나면 충분합니다.'; },
    hint: function () { return '! 하나면 통과입니다.'; },
    live: function (c) { return /[^\p{L}\p{N}\s]/u.test(c.pw) ? '특수문자 있음' : '아직 없음'; },
    check: function (c) { return /[^\p{L}\p{N}\s]/u.test(c.pw); }
  };

  R.norepeat = {
    title: '같은 글자를 두 번',
    body: function () { return "같은 글자를 두 번 연속 쓸 수 없습니다. 'ㅋㅋㅋ' 같은 것도 안 됩니다."; },
    hint: function () { return '이웃한 두 글자가 같은 곳을 찾아 한 글자만 바꾸세요.'; },
    conflicts: ['kkk_exact3', 'tilde'],
    check: function (c) {
      var a = chars(c.pw);
      for (var i = 1; i < a.length; i++) if (a[i] === a[i - 1]) return false;
      return true;
    }
  };

  R.even_len = {
    title: '글자 수는 짝수',
    body: function () { return '비밀번호 글자 수가 짝수여야 합니다. 홀수면 한 글자만 더하거나 빼면 됩니다.'; },
    hint: function () { return '계기판의 글자 수를 보세요. 홀수면 한 글자만 더하거나 빼면 됩니다.'; },
    live: function (c) { return len(c.pw) + '자 · ' + (len(c.pw) % 2 === 0 ? '짝수' : '홀수'); },
    conflicts: ['prime_len'],
    check: function (c) { return len(c.pw) % 2 === 0; }
  };

  R.prime_len = {
    title: '글자 수는 소수',
    body: function () { return '글자 수가 소수(2, 3, 5, 7, 11, 13 …)여야 합니다. 계산기는 필요 없습니다. 세어 보면 됩니다.'; },
    hint: function () { return '계기판의 글자 수에서 가장 가까운 소수로 맞추면 됩니다. 23, 29, 31이 무난합니다.'; },
    live: function (c) {
      var n = len(c.pw);
      return n + '자 · ' + (isPrime(n) ? '소수' : '소수 아님');
    },
    conflicts: ['even_len', 'final_file'],
    check: function (c) { return isPrime(len(c.pw)); }
  };

  R.first_last_same = {
    title: '첫 글자와 끝 글자',
    body: function () { return '비밀번호의 첫 글자와 마지막 글자가 같아야 합니다. 하나만 바꾸면 됩니다.'; },
    hint: function () { return '맨 끝 글자를 맨 앞에 한 번 더 써 보세요.'; },
    live: function (c) {
      var a = chars(c.pw);
      if (!a.length) return null;
      return a[0] === a[a.length - 1] ? '같습니다' : '다릅니다';
    },
    conflicts: ['final_file', 'nim'],
    check: function (c) {
      var a = chars(c.pw);
      return a.length > 1 && a[0] === a[a.length - 1];
    }
  };

  R.tilde = {
    title: '우는 소리도 인증입니다',
    body: function () { return "비밀번호에 <b>ㅠㅠ</b>를 넣어 주세요. 요즘은 우는 사람이 유리합니다."; },
    hint: function () { return 'ㅠ를 두 번. 눈물 두 방울입니다.'; },
    conflicts: ['norepeat'],
    live: function (c) { return c.pw.indexOf('ㅠㅠ') >= 0 ? '있습니다' : '아직'; },
    check: function (c) { return c.pw.indexOf('ㅠㅠ') >= 0; }
  };

  R.keyboard_row = {
    title: '자판을 두드린 흔적',
    body: function () { return "비밀번호에 <b>ㅁㄴㅇㄹ</b>을 넣어 주세요. 한글 자판 왼쪽 위부터 차례로 누른 것입니다."; },
    hint: function () { return 'ㅁ, ㄴ, ㅇ, ㄹ. 네 글자입니다.'; },
    check: function (c) { return c.pw.indexOf('ㅁㄴㅇㄹ') >= 0; }
  };

  R.doedeot = {
    title: '맞춤법 검사',
    body: function () { return "비밀번호에 <b>됐</b>을 넣어 주세요. '됬'은 틀린 말입니다. 저희는 놓치지 않습니다."; },
    hint: function () { return '됐. 한 글자입니다. 됬이 아닙니다.'; },
    live: function (c) {
      if (c.pw.indexOf('됬') >= 0) return "'됬'은 안 됩니다";
      return c.pw.indexOf('됐') >= 0 ? '통과' : '아직';
    },
    check: function (c) { return c.pw.indexOf('됐') >= 0 && c.pw.indexOf('됬') < 0; }
  };

  R.no_pw_word = {
    title: "'비밀번호'는 금지",
    body: function () { return "비밀번호에 <b>비밀번호</b>라는 말을 넣지 마세요. 비밀번호에 비밀번호라니, 너무 뻔합니다."; },
    hint: function () { return "'비밀번호' 네 글자가 들어 있는지 찾아보세요."; },
    live: function (c) { return c.pw.indexOf('비밀번호') >= 0 ? "'비밀번호' 있음" : '금지어 없음'; },
    check: function (c) { return c.pw.indexOf('비밀번호') < 0; }
  };

  R.vowel1 = {
    title: '모음을 하나',
    body: function () { return '비밀번호에 한글 모음을 하나 이상 넣어 주세요. ㅏ, ㅗ, ㅜ 아무거나 괜찮습니다.'; },
    hint: function () { return 'ㅏ 한 글자면 충분합니다.'; },
    live: function (c) { return /[ㅏ-ㅣ]/.test(c.pw) ? '모음 있음' : '모음 없음'; },
    check: function (c) { return /[ㅏ-ㅣ]/.test(c.pw); }
  };

  R.nim = {
    title: '존댓말로 마무리',
    body: function () { return "비밀번호가 <b>님</b>으로 끝나야 합니다. 존댓말이 기본입니다."; },
    hint: function () { return '맨 끝에 님 한 글자.'; },
    conflicts: ['final_file'],
    check: function (c) { return /님$/.test(c.pw); }
  };

  R.leave_word = {
    title: '탈퇴도 준비하세요',
    body: function () { return "비밀번호에 <b>탈퇴</b>를 넣어 주세요. 가입과 탈퇴는 한 끗 차이입니다."; },
    hint: function () { return '탈퇴, 두 글자입니다. 아직 이르지만 규칙은 규칙입니다.'; },
    check: function (c) { return c.pw.indexOf('탈퇴') >= 0; }
  };

  R.emoji1 = {
    title: '이모지를 하나',
    body: function () { return '비밀번호에 이모지를 한 개 넣어 주세요. 요즘은 다들 넣습니다.'; },
    hint: function () { return '이모지 키보드에서 아무거나 하나. 🙄 정도면 충분합니다.'; },
    live: function (c) { return /\p{Extended_Pictographic}/u.test(c.pw) ? '이모지 있음' : '아직'; },
    check: function (c) { return /\p{Extended_Pictographic}/u.test(c.pw); }
  };

  R.love = {
    title: '보안 질문',
    body: function () { return "보안 질문: 첫사랑의 이름은? — 답을 비밀번호에 <b>사랑</b>으로 넣어 주세요. 이름은 저희도 모릅니다."; },
    hint: function () { return '사랑, 두 글자면 됩니다.'; },
    check: function (c) { return c.pw.indexOf('사랑') >= 0; }
  };

  R.otp_read = {
    title: '문자 인증',
    kind: 'display',
    body: function () { return '인증번호를 문자로 보냈습니다. 아래 번호를 그대로 비밀번호에 넣어 주세요.'; },
    hint: function () { return '문자에 적힌 네 자리를 그대로 옮겨 적으면 됩니다.'; },
    live: function (c) {
      if (!c.w.otp) return null;
      return c.pw.indexOf(c.w.otp) >= 0 ? '인증됨' : '번호 필요';
    },
    sms: true,
    check: function (c) {
      if (!c.w.otp) c.w.otp = newOtp();
      return c.pw.indexOf(c.w.otp) >= 0;
    }
  };

  /* ── 위젯 규칙 ─────────────────────────────── */
  R.agree_chase = {
    title: '약관에 동의해 주세요',
    kind: 'widget',
    body: function () { return "아래 <b>전체 동의</b>에 체크해 주세요. <i>(선택)</i>이라고 적혀 있지만 선택이 아닙니다."; },
    hint: function () { return '체크박스가 도망갑니다. 세 번쯤 쫓으면 지칩니다.'; },
    live: function (c) { return c.w.agree ? '동의함' : '아직'; },
    check: function (c) { return c.w.agree === true; }
  };

  R.rps = {
    title: '로봇이 아닙니다',
    kind: 'widget',
    body: function () { return '아래 로봇과 가위바위보를 해서 이기면 통과입니다. 비기면 다시 하면 됩니다.'; },
    hint: function () { return '운입니다. 이길 때까지 누르세요. 로봇은 지치지 않지만, 언젠가 당신이 이깁니다.'; },
    live: function (c) { return c.w.rps === 'win' ? '이겼습니다' : null; },
    check: function (c) { return c.w.rps === 'win'; }
  };

  R.temp_fix = {
    title: '실내 온도 22도',
    kind: 'widget',
    body: function () { return '관리실 에어컨이 22도여야 가입이 됩니다. 슬라이더를 22도에 맞추고 <b>고정</b>을 누르세요. 손을 떼면 잠시 뒤부터 1도씩 내려갑니다.'; },
    hint: function () { return '22에서 고정을 누르면 됩니다. 망설이면 21도가 됩니다.'; },
    live: function (c) { return c.w.temp === true ? '22도 고정' : (c.w.tempVal != null ? c.w.tempVal + '도' : '21도'); },
    check: function (c) { return c.w.temp === true; }
  };

  R.robot_check = {
    title: '솔직하게 말해 주세요',
    kind: 'widget',
    body: function () { return "'로봇이 아닙니다'에 체크하는 시대는 끝났습니다. 이제 로봇이면 로봇이라고 적어 주세요."; },
    hint: function () { return '아래 칸에 체크하면 됩니다. 로봇이 아니어도 됩니다.'; },
    live: function (c) { return c.w.robot ? '로봇입니다' : '아직'; },
    check: function (c) { return c.w.robot === true; }
  };

  R.traffic_light = {
    title: '초록불에만',
    kind: 'widget',
    body: function () { return '신호등이 <b>초록</b>일 때만 버튼을 누르세요. 빨강에 누르면 처음부터 다시 합니다.'; },
    hint: function () { return '초록불을 기다렸다가 누르세요. 초록은 잠깐만 켜집니다.'; },
    live: function (c) { return c.w.traffic ? '통과' : null; },
    check: function (c) { return c.w.traffic === true; }
  };

  R.tap_order = {
    title: '순서대로 눌러 주세요',
    kind: 'widget',
    body: function () { return '숫자를 작은 것부터 순서대로 누르세요. 틀리면 처음부터입니다.'; },
    hint: function () { return '1, 2, 3 … 크기 순서입니다.'; },
    live: function (c) { return c.w.tap ? '통과' : null; },
    check: function (c) { return c.w.tap === true; }
  };

  R.run_button = {
    title: '가입하기를 눌러 주세요',
    kind: 'widget',
    body: function () { return '이제 버튼만 누르면 됩니다. 버튼이 도망가면 다시 누르세요. 네 번쯤이면 지칩니다.'; },
    hint: function () { return '버튼을 계속 누르세요. 도망갈 곳이 없어지면 잡힙니다.'; },
    live: function (c) { return c.w.run ? '잡았습니다' : '도망가는 중'; },
    check: function (c) { return c.w.run === true; }
  };

  /* ── 기본 코스 (12단계) ─────────────────────── */
  var CORE = [
    'join_word', 'len8', 'agree_chase', 'palindrome',
    'date_today', 'rps', 'holiday', 'temp_fix',
    'join_remove', 'kkk_exact3', 'final_file', 'run_button'
  ];

  /* ── 모드 ──────────────────────────────────── */
  var MODES = {
    normal: {
      id: 'normal', name: '기본', count: 12, hints: 0, timeLimit: 0,
      desc: '손으로 고른 12단계. 처음이라면 이 코스로.'
    },
    variants: {
      id: 'variants', name: '변형', count: 12, hints: 0, timeLimit: 0,
      desc: '매판 규칙이 바뀌는 12단계. 같은 판이 두 번 나오지 않습니다.'
    },
    hardcore: {
      id: 'hardcore', name: '하드코어', count: 16, hints: 2, timeLimit: 480,
      desc: '16단계, 힌트 2회, 제한 시간 8분.'
    }
  };

  function shuffle(a) {
    var r = a.slice();
    for (var i = r.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = r[i]; r[i] = r[j]; r[j] = t;
    }
    return r;
  }
  function conflict(a, b) {
    var A = R[a], B = R[b];
    return (A.conflicts && A.conflicts.indexOf(b) >= 0) || (B.conflicts && B.conflicts.indexOf(a) >= 0);
  }

  var RESERVED = ['len8', 'digit1', 'join_word', 'run_button'];

  function buildSequence(mode) {
    if (mode !== 'variants' && mode !== 'hardcore') return CORE.slice();

    var cfg = MODES[mode];
    var total = cfg.count;
    var opener = shuffle(['len8', 'date_today', 'digit1'])[0];
    var seq = [opener];

    var pool = shuffle(Object.keys(R).filter(function (id) {
      return RESERVED.indexOf(id) < 0 && R[id].kind !== 'excluded';
    }));

    var need = total - 1; // 마지막 run_button 자리 제외
    var guard = 0;
    while (seq.length < need && guard++ < 400) {
      var added = false;
      for (var i = 0; i < pool.length && seq.length < need; i++) {
        var id = pool[i];
        if (seq.indexOf(id) >= 0) continue;
        if (seq.some(function (s) { return conflict(s, id); })) continue;
        /* join_remove는 join_word가 앞에 있어야 의미가 있습니다 */
        if (R[id].retires && R[id].retires.length) {
          var dep = R[id].retires[0];
          if (seq.indexOf(dep) < 0) {
            if (seq.length + 2 > need) continue;
            seq.push(dep);
          }
        }
        seq.push(id);
        added = true;
        pool.splice(i, 1);
        break;
      }
      if (!added) break;
    }

    /* 위젯이 너무 적으면 바꿔 넣습니다 */
    var wantWidgets = mode === 'hardcore' ? 4 : 3;
    var widgetIds = Object.keys(R).filter(function (id) {
      return R[id].kind === 'widget' && id !== 'run_button';
    });
    var haveWidgets = seq.filter(function (id) { return R[id].kind === 'widget'; }).length;
    var tries = 0;
    while (haveWidgets < wantWidgets && tries++ < 60) {
      var cand = shuffle(widgetIds).filter(function (w) {
        return seq.indexOf(w) < 0 && !seq.some(function (s) { return conflict(s, w); });
      })[0];
      if (!cand) break;
      /* 뒤쪽의 텍스트 규칙 하나를 밀어냅니다 */
      var victim = -1;
      for (var k = seq.length - 1; k >= 1; k--) {
        if (R[seq[k]].kind !== 'widget' && !seq[k].match(/join_word/)) { victim = k; break; }
      }
      if (victim < 0) break;
      seq.splice(victim, 1, cand);
      haveWidgets++;
    }

    seq.push('run_button');

    /* 가운데 순서 섞기 (의존 관계는 유지) */
    var head = seq[0], tail = seq[seq.length - 1];
    var mid = shuffle(seq.slice(1, -1));
    var jw = mid.indexOf('join_word'), jr = mid.indexOf('join_remove');
    if (jw >= 0 && jr >= 0 && jr < jw) { mid[jr] = 'join_word'; mid[jw] = 'join_remove'; }

    return [head].concat(mid, [tail]);
  }

  G1.RULES = R;
  G1.CORE_SEQ = CORE;
  G1.MODES = MODES;
  G1.buildSequence = buildSequence;
  G1.newOtp = newOtp;
  G1.helpers = {
    len: len, chars: chars, esc: esc, countOf: countOf,
    findPalindrome: findPalindrome, isPrime: isPrime, kst: kst, holiday: HOL
  };
})(window.G1);
