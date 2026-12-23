/* 생활 계산기 허브 찾기: 이름·상황어·초성 검색과 카테고리 필터.
   입력값과 검색어는 서버로 보내지 않는다. 주소의 q/cat만 새로고침 때 다시 읽는다. */
(function () {
  'use strict';

  var input = document.getElementById('calc-q');
  var clearBtn = document.getElementById('calc-q-clear');
  var status = document.getElementById('calc-find-status');
  var noResult = document.getElementById('calc-no-result');
  var chipWrap = document.getElementById('calc-chips');
  var cards = Array.prototype.slice.call(document.querySelectorAll('.cards .card[data-cat]'));
  if (!input || !chipWrap || !cards.length) return;

  var LABEL = { all: '전체', work: '급여·노동', tax: '세금·신고', home: '집·자동차', finance: '대출·저축' };
  var SYN = {
    '월급': ['실수령', '연봉'], '급여': ['실수령', '연봉'], '이직': ['실수령', '퇴직금'],
    '퇴사': ['퇴직금', '실업급여'], '실직': ['실업급여'], '알바': ['시급', '주휴'],
    '아르바이트': ['시급', '주휴'], '환급': ['연말정산', '혼인세액공제'],
    '13월': ['연말정산'], '종소세': ['종합소득세'], '사업자': ['부가가치세', '종합소득세'],
    '프리랜서': ['종합소득세', '부가가치세'], '복비': ['중개보수'],
    '집': ['전월세', '취득세', '양도소득세'], '이사': ['전월세', '중개보수'],
    '매매': ['취득세', '양도소득세', '중개보수'], '차': ['자동차세'],
    '결혼': ['혼인세액공제'], '신혼': ['혼인세액공제', '전월세'],
    '증여': ['증여세'], '상속': ['상속세'], '손자': ['증여세'], '결혼자금': ['증여세'], '증여공제': ['증여세', '증여'],
    '보험료': ['4대보험료'], '연금': ['4대보험료'], '적금': ['예금'],
    '이자': ['대출', '예금'],
    '세후월급': ['실수령'], '건강보험료': ['건강보험', '4대보험료'],
    '고용보험료': ['고용보험', '4대보험료'], '최저시급': ['최저임금', '시급'],
    '알바월급': ['시급', '주휴'], '13월의월급': ['연말정산'],
    '혼인공제': ['혼인세액공제'], '결혼세액공제': ['혼인세액공제'],
    '양도세': ['양도소득세'], '자동차세연납': ['자동차세', '연납'],
    '세대생략': ['증여세', '할증'], '직계존속': ['증여세'], '가업승계': ['증여세'], '증여세율': ['증여세'],
    '연납할인': ['연납'], '전세보증금': ['전월세', '보증금'],
    '부동산복비': ['복비', '중개보수'],
    /* 일상어·구어 (2026-12-21 확장: "세후 월급", "집 살 때 세금" 같은 말) */
    '세후': ['실수령'], '세액공제': ['공제'], '할인': ['연납'],
    '세금': ['세'], '살': ['취득'], '사면': ['취득'], '팔': ['양도'], '팔면': ['양도'],
    '월급날': ['월급'], '한달': ['월급'], '월급여': ['월급'],
    /* 2026-12-22 루프: 검색 배터리 17/35 미스 18건 보강 */
    '상속세': ['상속세', '상속공제'], '상속공제': ['상속세'], '유산': ['상속세'], '자녀증여': ['증여세'], '배우자증여': ['증여세'],
    '혼인자금': ['증여세'], '출산자금': ['증여세'], '취득세감면': ['취득세'],
    '주택청약': ['청약'], '전세대출': ['대출'], '주택담보대출': ['대출'], '신용대출': ['대출'],
    '실업급여조건': ['실업급여'], '신혼부부': ['혼인세액공제'], '알바비': ['시급'],
    '연봉협상': ['실수령'], '중도퇴사': ['연말정산'], '카드공제': ['연말정산'],
    '의료비': ['연말정산'], '기부금': ['연말정산'],
    /* 2026-12-22 루프2: 영어·일상어 질의 배터리 미스 보강 (전용 계산기 있는 말만) */
    'salary': ['실수령', '연봉'], 'pay': ['실수령'], 'tax': ['세', '소득세', '연말정산'],
    'loan': ['대출'], 'vat': ['부가가치세'], 'severance': ['퇴직금'],
    'pension': ['국민연금', '4대보험'], 'rent': ['전월세'], 'gift': ['증여세'],
    'car': ['자동차세'], 'gifttax': ['증여세'], 'cartax': ['자동차세'], 'insurance': ['4대보험'],
    '상여금': ['실수령', '연봉'], '보너스': ['실수령', '연봉'], '인센티브': ['실수령', '연봉'],
    '원천징수': ['실수령', '소득세'], '퇴직연금': ['퇴직금'], '산재보험': ['4대보험'],
    '금리': ['대출', '예금'], '지방세': ['재산세', '자동차세'],
    /* 2026-12-22 루프3: 질의 배터리 9/38 미스 중 전용 계산기 있는 말만 보강 */
    '성과급': ['실수령'], '명절상여': ['실수령'],
    '월세공제': ['연말정산'], '월세세액공제': ['연말정산'],
    '연금저축공제': ['연말정산'], 'irp': ['연말정산'],
    '청약공제': ['연말정산'], '주택청약공제': ['연말정산'],
    '3.3%': ['종합소득세'], '삼쩜삼': ['종합소득세'],
    '원천세': ['실수령', '종합소득세'], '사업소득': ['종합소득세'], '기타소득': ['종합소득세'],
    '장기요양보험료': ['4대보험', '장기요양'], '주휴수당조건': ['주휴'],
    /* 2026-12-22 루프10-3: 상황어·영어 구 배터리 81건 미스 보강 (전용 계산기 있는 말만) */
    '월급명세서': ['실수령'], '급여명세서': ['실수령'], '세전연봉': ['실수령', '연봉'],
    '실업수당': ['실업급여'], '구직수당': ['실업급여'],
    '권고사직': ['실업급여', '퇴직금'], '명예퇴직': ['퇴직금', '실업급여'],
    '중간정산': ['퇴직금'], '직장가입자': ['4대보험'], '지역가입자': ['4대보험'],
    '주휴일': ['주휴'], '반전세': ['전월세'], '임대차': ['전월세', '중개보수'],
    '복덕방': ['중개보수'], '취등록세': ['취득세'], '등록세': ['취득세'],
    '공시지가': ['공시가격', '재산세'], '다주택자': ['양도소득세'],
    '매입세액': ['부가가치세'], '매출세액': ['부가가치세'], '세금계산서': ['부가가치세'],
    '필요경비': ['종합소득세'], '경비처리': ['종합소득세'],
    '경차': ['자동차세'], '차령경감': ['자동차세', '차령'],
    '정기예금': ['예금'], '정기적금': ['적금', '예금'],
    '거치기간': ['대출'], '중도상환수수료': ['대출'], '전세자금대출': ['대출'],
    'income': ['종합소득세'], 'property': ['재산세'], 'acquisition': ['취득세'],
    'capital': ['양도소득세'], 'gains': ['양도소득세'],
    'unemployment': ['실업급여'], 'benefit': ['실업급여'],
    'minimum': ['최저임금'], 'wage': ['시급', '월급'], 'hourly': ['시급'],
    'brokerage': ['중개보수'], 'fee': ['중개보수'], 'jeonse': ['전월세'],
    'marriage': ['혼인세액공제'], 'credit': ['혼인세액공제']
  };
  /* '퇴직금계산'처럼 뒤에 붙는 말은 떼고 다시 찾는다 */
  var SUFFIX = ['계산기', '계산', '신고', '납부', '이자', '율', '금'];
  /* 어느 카드에나 나오는 말이라 조건에서 뺀다 (예: "월급 얼마 남나"의 "얼마") */
  var STOP = ['얼마', '얼마나', '때', '돈', '계산기', '계산', '신고', '납부', '조회', '보기'];
  /* 조사·어미를 떼고 다시 찾는다 ("전세에서" → "전세", "퇴사하면" → "퇴사") */
  var JOSA = ['에서는', '에서도', '에서', '으로는', '으로', '로는', '로', '를', '을', '은', '는', '이', '가',
    '에', '의', '도', '만', '와', '과', '하면', '라면', '이면', '면', '부터', '까지', '보다', '처럼', '하고', '한테', '에게'];
  var CHO = ['ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];

  function norm(s) {
    return String(s || '').toLowerCase().replace(/[\s,._·/()\-]+/g, '');
  }
  function choseong(s) {
    return String(s || '').split('').map(function (ch) {
      var code = ch.charCodeAt(0) - 0xac00;
      return code >= 0 && code <= 11171 ? CHO[Math.floor(code / 588)] : ch.toLowerCase();
    }).join('').replace(/[\s,._·/()\-]+/g, '');
  }
  function isChoseong(s) {
    return /^[ㄱ-ㅎ]+$/.test(norm(s));
  }
  /* 같은 길이에서 한 글자 오타(치환) 허용: "연말정싼" ↔ "연말정산", "토직금" ↔ "퇴직금"
     글자가 하나 더 붙거나 빠진 경우는 "자동차세"와 "자동차"처럼 다른 말을 잡을 수 있어 넣지 않는다. */
  function near1(a, b) {
    if (a === b) return true;
    if (a.length !== b.length || a.length < 3) return false;
    var diff = 0;
    for (var i = 0; i < a.length; i++) {
      if (a.charAt(i) !== b.charAt(i)) diff++;
      if (diff > 1) return false;
    }
    return diff === 1;
  }

  var hay = cards.map(function (card) {
    return norm(card.textContent + ' ' + (card.getAttribute('data-kw') || ''));
  });
  var hayCho = cards.map(function (card) {
    return choseong(card.textContent + ' ' + (card.getAttribute('data-kw') || ''));
  });
  /* 제목·키워드만 맞춘 카드를 설명만 맞춘 카드보다 앞에 둘 때 쓴다 */
  var hayTop = cards.map(function (card) {
    var titleEl = card.querySelector ? card.querySelector('.card-title') : null;
    return norm((titleEl ? titleEl.textContent : '') + ' ' + (card.getAttribute('data-kw') || ''));
  });
  /* 오타 비교용 낱말 목록 (제목·설명·키워드를 낱말 단위로)
     "4대보험과"처럼 조사가 붙은 설명 속 낱말은 조사를 뗀 형태로만 넣어, "4대보험료" 오타가 "4대보험과"에 걸리지 않게 한다. */
  var words = cards.map(function (card) {
    var titleEl = card.querySelector ? card.querySelector('.card-title') : null;
    var descEl = card.querySelector ? card.querySelector('.card-desc') : null;
    var raw = (titleEl ? titleEl.textContent + ' ' : '') + (descEl ? descEl.textContent + ' ' : '') + (card.getAttribute('data-kw') || '');
    var out = {};
    raw.split(/[^가-힣a-zA-Z0-9]+/).forEach(function (w) {
      w = w.toLowerCase();
      if (w.length < 3) return;
      for (var j = 0; j < JOSA.length; j++) {
        var jo = JOSA[j];
        if (w.length > jo.length + 1 && w.slice(-jo.length) === jo) {
          w = w.slice(0, -jo.length);
          break;
        }
      }
      if (w.length >= 3) out[w] = 1;
    });
    return Object.keys(out);
  });
  var state = { q: '', cat: 'all' };

  function altMatch(i, list) {
    return list.some(function (alt) { return alt && hay[i].indexOf(alt) !== -1; });
  }

  /* 한 토큰이 찾아볼 말들: 원말 + 상황어 사전 + 붙은 꼬리(계산기 등)ㆍ조사 뗀 말 */
  function altsFor(token) {
    var t = norm(token);
    var alts = [t].concat((SYN[token] || SYN[t] || []).map(norm));
    SUFFIX.forEach(function (suf) {
      if (t.length > suf.length + 1 && t.slice(-suf.length) === suf) {
        var base = t.slice(0, -suf.length);
        alts.push(base);
        alts = alts.concat((SYN[base] || []).map(norm));
      }
    });
    for (var j = 0; j < JOSA.length; j++) {
      var jo = JOSA[j];
      if (t.length > jo.length + 1 && t.slice(-jo.length) === jo) {
        var stem = t.slice(0, -jo.length);
        alts.push(stem);
        alts = alts.concat((SYN[stem] || []).map(norm));
      }
    }
    return alts;
  }

  function tokenMatches(i, token, fuzzy) {
    var t = norm(token);
    if (!t) return true;
    if (STOP.indexOf(t) !== -1) return true;
    if (isChoseong(t)) return hayCho[i].indexOf(t) !== -1;
    if (altMatch(i, altsFor(token))) return true;
    if (fuzzy && t.length >= 3) {
      var ws = words[i];
      for (var w = 0; w < ws.length; w++) {
        if (near1(t, ws[w])) return true;
      }
    }
    return false;
  }

  function syncUrl() {
    try {
      var url = new URL(location.href);
      if (state.q.trim()) url.searchParams.set('q', state.q.trim());
      else url.searchParams.delete('q');
      if (state.cat !== 'all') url.searchParams.set('cat', state.cat);
      else url.searchParams.delete('cat');
      history.replaceState(null, '', url);
    } catch (e) { /* 주소 갱신 실패는 검색 동작과 무관하다 */ }
  }

  function apply() {
    var raw = state.q.trim();
    var tokens = raw.split(/\s+/).filter(Boolean);
    var active = tokens.filter(function (t) { return STOP.indexOf(norm(t)) === -1; });
    /* 띄어 쓴 상황어 묶음도 사전으로 본다 ("13월의 월급" → "13월의월급" → 연말정산) */
    var joined = norm(raw);
    var phraseAlts = [];
    Object.keys(SYN).forEach(function (k) {
      if (k.length >= 3 && joined.indexOf(k) !== -1) phraseAlts = phraseAlts.concat(SYN[k]);
    });
    phraseAlts = phraseAlts.map(norm).filter(Boolean);

    function catOk(i) { return state.cat === 'all' || cards[i].getAttribute('data-cat') === state.cat; }
    function strictMatch(i, fuzzy) { return active.every(function (t) { return tokenMatches(i, t, fuzzy); }); }

    var show = [];
    if (!active.length) {
      cards.forEach(function (card, i) { if (catOk(i)) show[i] = true; });
    } else {
      /* ① 정확 일치(동의어·조사·접미사 포함) */
      cards.forEach(function (card, i) { if (catOk(i) && strictMatch(i, false)) show[i] = true; });
      /* ② 붙여 쓴 상황어 사전 ("13월의 월급" → "13월의월급" → 연말정산) */
      if (!show.some(Boolean) && phraseAlts.length) {
        cards.forEach(function (card, i) { if (catOk(i) && altMatch(i, phraseAlts)) show[i] = true; });
      }
      /* ③ 한 글자 오타 허용 */
      if (!show.some(Boolean)) {
        cards.forEach(function (card, i) { if (catOk(i) && strictMatch(i, true)) show[i] = true; });
      }
      /* ④ 그래도 없으면 토큰을 하나라도 맞춘 카드 ("월급 얼마 남나" → 월급 카드) */
      if (!show.some(Boolean)) {
        cards.forEach(function (card, i) {
          if (!catOk(i)) return;
          if (active.some(function (t) { return tokenMatches(i, t, true); })) show[i] = true;
        });
      }
    }

    var visible = 0;
    var shown = [];
    cards.forEach(function (card, i) {
      card.hidden = !show[i];
      if (!card.hidden) { visible++; shown.push(i); }
    });
    /* 제목·키워드에 걸린 카드를 먼저 보여 준다 (그리드 order). 검색어가 없으면 원래 순서. */
    if (active.length && shown.length > 1) {
      var score = cards.map(function (card, i) {
        if (!show[i]) return 0;
        var n = 0;
        active.forEach(function (t) {
          var tt = norm(t);
          if (isChoseong(tt)) { if (choseong(hayTop[i]).indexOf(tt) !== -1) n += 2; return; }
          var alts = altsFor(t);
          for (var k = 0; k < alts.length; k++) { if (alts[k] && hayTop[i].indexOf(alts[k]) !== -1) { n += 2; break; } }
        });
        return n;
      });
      shown.sort(function (a, b) { return score[b] - score[a] || a - b; });
      shown.forEach(function (i, pos) { cards[i].style.order = String(pos); });
    } else {
      cards.forEach(function (card) { if (card.style) card.style.order = ''; });
    }
    if (clearBtn) clearBtn.hidden = !raw;
    if (noResult) noResult.hidden = visible !== 0;
    if (status) {
      status.textContent = (!raw && state.cat === 'all')
        ? '계산기 ' + cards.length + '종 · 이름, 상황, 초성으로 찾아보세요.'
        : (raw ? '“' + raw + '” ' : LABEL[state.cat] + ' ') + '검색 결과 ' + visible + '종';
    }
    syncUrl();
  }

  input.addEventListener('input', function () {
    state.q = input.value;
    apply();
  });
  input.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      input.value = '';
      state.q = '';
      apply();
      input.blur();
    }
  });
  if (clearBtn) {
    clearBtn.addEventListener('click', function () {
      input.value = '';
      state.q = '';
      input.focus();
      apply();
    });
  }
  chipWrap.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-filter]');
    if (!btn) return;
    state.cat = btn.getAttribute('data-filter');
    Array.prototype.forEach.call(chipWrap.querySelectorAll('[data-filter]'), function (b) {
      b.setAttribute('aria-pressed', String(b === btn));
    });
    apply();
  });
  if (noResult) {
    noResult.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-reset-find]');
      if (!btn) return;
      input.value = '';
      state.q = '';
      state.cat = 'all';
      Array.prototype.forEach.call(chipWrap.querySelectorAll('[data-filter]'), function (b) {
        b.setAttribute('aria-pressed', String(b.getAttribute('data-filter') === 'all'));
      });
      apply();
      input.focus();
    });
  }

  var counts = { all: cards.length, work: 0, tax: 0, home: 0, finance: 0 };
  cards.forEach(function (card) { counts[card.getAttribute('data-cat')]++; });
  Object.keys(counts).forEach(function (key) {
    var el = document.querySelector('[data-calc-count="' + key + '"]');
    if (el) el.textContent = counts[key];
  });

  var params = new URLSearchParams(location.search);
  var presetQ = params.get('q');
  var presetCat = params.get('cat');
  if (presetQ) { input.value = presetQ; state.q = presetQ; }
  if (presetCat && LABEL[presetCat]) {
    state.cat = presetCat;
    Array.prototype.forEach.call(chipWrap.querySelectorAll('[data-filter]'), function (b) {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-filter') === presetCat));
    });
  }
  apply();
})();
