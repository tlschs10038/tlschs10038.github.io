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
    '보험료': ['4대보험료'], '연금': ['4대보험료'], '적금': ['예금'],
    '이자': ['대출', '예금'],
    '세후월급': ['실수령'], '건강보험료': ['건강보험', '4대보험료'],
    '고용보험료': ['고용보험', '4대보험료'], '최저시급': ['최저임금', '시급'],
    '알바월급': ['시급', '주휴'], '13월의월급': ['연말정산'],
    '혼인공제': ['혼인세액공제'], '결혼세액공제': ['혼인세액공제'],
    '양도세': ['양도소득세'], '자동차세연납': ['자동차세', '연납'],
    '연납할인': ['연납'], '전세보증금': ['전월세', '보증금'],
    '부동산복비': ['복비', '중개보수']
  };
  /* '퇴직금계산'처럼 뒤에 붙는 말은 떼고 다시 찾는다 */
  var SUFFIX = ['계산기', '계산', '신고', '납부', '이자', '율', '금'];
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

  var hay = cards.map(function (card) {
    return norm(card.textContent + ' ' + (card.getAttribute('data-kw') || ''));
  });
  var hayCho = cards.map(function (card) {
    return choseong(card.textContent + ' ' + (card.getAttribute('data-kw') || ''));
  });
  var state = { q: '', cat: 'all' };

  function tokenMatches(i, token) {
    var t = norm(token);
    if (!t) return true;
    if (isChoseong(t)) return hayCho[i].indexOf(t) !== -1;
    var alts = [t].concat((SYN[token] || SYN[t] || []).map(norm));
    SUFFIX.forEach(function (suf) {
      if (t.length > suf.length + 1 && t.slice(-suf.length) === suf) {
        var base = t.slice(0, -suf.length);
        alts.push(base);
        alts = alts.concat((SYN[base] || []).map(norm));
      }
    });
    return alts.some(function (alt) { return alt && hay[i].indexOf(alt) !== -1; });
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
    var visible = 0;
    cards.forEach(function (card, i) {
      var okCat = state.cat === 'all' || card.getAttribute('data-cat') === state.cat;
      var okQ = tokens.every(function (token) { return tokenMatches(i, token); });
      card.hidden = !(okCat && okQ);
      if (!card.hidden) visible++;
    });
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
