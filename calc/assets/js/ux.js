/* ux.js — 사용자 관점 불편 수정 (2026-12-20)
   1 모바일 메뉴 2 고정 결과바 3 탭 입력 유지 4 금액 쉼표
   5 빈값 안내 6 기준연도 7 표 접기 + Enter 새로고침 방지, 포커스 전체선택, 맨위로 */
(function () {
  'use strict';
  if (window.__uxLoaded) return; window.__uxLoaded = true;
  var st=document.createElement('style');st.textContent='html{touch-action:manipulation}\n.nav-toggle{display:none}\n.year-chip{display:inline-block;margin:.35rem 0 .6rem;padding:.18rem .6rem;border:1px solid var(--line,#ccc);border-radius:999px;font-size:.82rem;opacity:.85}\n.empty-hint{display:block;margin-top:.3rem;font-size:.85rem;color:#b45309}\n.empty-hint[hidden],.range-hint[hidden],.unit-hint[hidden]{display:none!important}\ninput[aria-invalid="true"]{outline:2px solid #f59e0b;outline-offset:1px}\n.table-fold{margin:1rem 0}\n.table-fold summary{cursor:pointer;padding:.6rem .2rem;font-weight:600;min-height:44px}\n.table-fold table{display:block;overflow-x:auto;-webkit-overflow-scrolling:touch}\n.result-bar{position:fixed;left:0;right:0;bottom:0;z-index:60;padding:.9rem 1rem calc(.9rem + env(safe-area-inset-bottom));font-size:1.05rem;font-weight:700;text-align:center;background:#111827;color:#fff;border:0;box-shadow:0 -2px 12px rgba(0,0,0,.25)}\n.to-top{position:fixed;right:1rem;bottom:calc(4.5rem + env(safe-area-inset-bottom));z-index:59;padding:.6rem .9rem;border-radius:999px;border:1px solid var(--line,#ccc);background:var(--paper,#fff);color:var(--ink,#111);min-height:44px}\n@media (max-width:719px){/*to-top-mobile-fix*/.to-top{bottom:calc(8.5rem + env(safe-area-inset-bottom));right:.75rem}\n  .nav-toggle{display:inline-flex;align-items:center;min-height:44px;padding:.5rem .9rem;margin:.4rem 0;border:1px solid var(--line,#ccc);border-radius:.6rem;background:transparent;font:inherit}\n  .site-nav.nav-collapsible{display:none;flex-direction:column;align-items:stretch}\n  .site-nav.nav-collapsible.nav-open{display:flex}\n  .site-nav.nav-collapsible a{padding:.8rem .4rem;min-height:44px;border-top:1px solid var(--line,#eee)}\n  body{padding-bottom:4.2rem}\n}\n@media (min-width:720px){.result-bar{display:none!important}}\n@media print{.result-bar,.to-top,.nav-toggle{display:none!important}.table-fold{ } }';document.head.appendChild(st);
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  /* 1. 모바일 메뉴: 링크 많은 내비를 햄버거로 접기 */
  $$('.site-nav').forEach(function (nav) {
    if (nav.querySelectorAll('a').length < 6) return;
    var btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'nav-toggle';
    btn.setAttribute('aria-expanded', 'false');
    if (!nav.id) nav.id = 'site-nav-' + Math.random().toString(36).slice(2, 8);
    btn.setAttribute('aria-controls', nav.id);
    btn.setAttribute('aria-label', '계산기 메뉴 열기');
    btn.textContent = '☰ 메뉴';
    nav.parentNode.insertBefore(btn, nav);
    nav.classList.add('nav-collapsible');
    btn.addEventListener('click', function () {
      var open = nav.classList.toggle('nav-open');
      btn.setAttribute('aria-expanded', String(open));
      btn.textContent = open ? '✕ 닫기' : '☰ 메뉴';
      btn.setAttribute('aria-label', open ? '계산기 메뉴 닫기' : '계산기 메뉴 열기');
    });
    btn.addEventListener('keydown', function (e) { if (e.key === 'Escape' && nav.classList.contains('nav-open')) { btn.click(); btn.focus(); } });
  });

  /* 6. 기준연도 칩 */
  var h1 = $('h1');
  if (h1 && $('form') && !$('.year-chip')) {
    var meta = ($('.meta-line') || {}).textContent || '';
    var lede = ($('.lede') || {}).textContent || '';
    var m = (meta + ' ' + lede).match(/(202[5-9])년[^.]{0,12}(기준|요율|적용)/);
    var chip = document.createElement('span');
    chip.className = 'year-chip';
    if (m) {
      chip.textContent = m[1] + '년 기준 · 참고용 계산';
      h1.parentNode.insertBefore(chip, h1.nextSibling);
    }
  }

  /* 4. 금액 쉼표 + 5. 빈값 안내 + 포커스 전체선택 */
  function isMoney(input) {
    if (input.type !== 'text' || input.getAttribute('inputmode') !== 'numeric') return false;
    var field = input.closest('.field') || input.parentNode;
    var unit = field && field.querySelector('.unit');
    var u = unit ? unit.textContent.trim() : '';
    if (/[%세년개월명회일시간]/.test(u)) return false;
    if (/year|age|rate|count|month|day|hour|percent/i.test(input.id || '')) return false;
    return true;
  }
  function fmt(v) {
    var parts = v.replace(/[^0-9.]/g, '').split('.');
    var int = (parts[0] || '').replace(/^0+(?=\d)/, '');
    if (!int && parts.length < 2) return '';
    int = int.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return parts.length > 1 ? int + '.' + parts.slice(1).join('') : int;
  }
  $$('input').forEach(function (input) {
    if (input.type === 'text' && input.getAttribute('inputmode') === 'numeric' && !input.placeholder) {
      input.placeholder = '숫자 입력';
    }
    if (isMoney(input)) {
      if (input.value) input.value = fmt(input.value);
      input.addEventListener('input', function () {
        var pos = input.selectionStart, before = input.value;
        /* '-'가 들어오면 먼저 페이지 자체의 음수 경고가 처리하게 넘긴다 (2026-12-23) */
        if (/[-\u2212]/.test(before)) return;
        var digitsBefore = before.slice(0, pos).replace(/[^0-9]/g, '').length;
        input.value = fmt(before);
        var i = 0, seen = 0;
        while (i < input.value.length && seen < digitsBefore) { if (/[0-9]/.test(input.value[i])) seen++; i++; }
        try { input.setSelectionRange(i, i); } catch (e) {}
      });
    }
    if (input.type === 'text' && input.getAttribute('inputmode') === 'numeric') {
      var field = input.closest('.field');
      if (field && !field.querySelector('.empty-hint')) {
        var hint = document.createElement('span');
        hint.className = 'empty-hint'; hint.hidden = true;
        hint.textContent = '값을 입력하면 바로 계산됩니다';
        field.appendChild(hint);
        var check = function () {
          var empty = input.value.trim() === '';
          hint.hidden = !empty;
          input.setAttribute('aria-invalid', empty ? 'true' : 'false');
        };
        input.addEventListener('input', check);
        input.addEventListener('blur', check);
      }
      input.addEventListener('focus', function () { setTimeout(function () { try { input.select(); } catch (e) {} }, 0); });
    }
  });

  /* 3. 탭/모드 전환 시 입력 유지 (페이지 메모리만 사용, 저장·전송 없음) */
  function snapEls() {
    return $$('input, select, textarea').filter(function (el) {
      return (el.id || el.name) && ['radio','checkbox','hidden','password','file','submit','button'].indexOf(el.type) < 0;
    });
  }
  function snapshot() {
    var data = {};
    snapEls().forEach(function (el) { data[el.id || ('name:' + el.name)] = el.value; });
    return data;
  }
  function restore(data) {
    if (!data) return;
    snapEls().forEach(function (el) {
      var k = el.id || ('name:' + el.name);
      if (data[k] !== undefined && el.value !== data[k]) {
        el.value = isMoney(el) ? fmt(data[k]) : data[k];
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }
    });
  }
  $$('[role="tab"], .mode-toggle button, .simple-sub-toggle button, [data-tab], .tab-btn').forEach(function (b) {
    b.addEventListener('click', function () {
      var data = snapshot();
      setTimeout(function () { restore(data); }, 0);
      setTimeout(function () { restore(data); }, 60);
    }, true);
  });

  /* Enter 새로고침 방지 */
  $$('form').forEach(function (f) {
    f.addEventListener('submit', function (e) { e.preventDefault(); });
  });

  /* 7. 긴 표 접기 */
  $$('table').forEach(function (t) {
    var rows = t.querySelectorAll('tr').length;
    if (rows <= 7 || t.closest('details')) return;
    var d = document.createElement('details');
    d.className = 'table-fold';
    var s = document.createElement('summary');
    s.textContent = '표 보기 (' + rows + '행)';
    t.parentNode.insertBefore(d, t);
    d.appendChild(s); d.appendChild(t);
    if (window.matchMedia('(min-width: 720px)').matches) d.open = true;
  });

  /* 2. 고정 결과바 (모바일, 결과가 화면 밖일 때) */
  var results = $$('.result-main .result-value, .result .result-value, .result-main strong');
  if (results.length) {
    var bar = document.createElement('button');
    bar.type = 'button'; bar.className = 'result-bar'; bar.hidden = true;
    document.body.appendChild(bar);
    var pick = function () {
      for (var i = 0; i < results.length; i++) {
        var r = results[i], box = r.closest('.result, .result-main') || r;
        if (box.offsetParent !== null && !box.hidden) return r;
      }
      return results[0];
    };
    var sync = function () {
      var r = pick(), box = r.closest('.result, .result-main');
      var lab = box && box.querySelector('.result-label');
      var next = ((lab && lab.textContent.trim()) || '결과') + '  ' + r.textContent.trim() + '  ↑ 결과 보기';
      if (bar.textContent !== next) bar.textContent = next;
    };
    sync();
    new MutationObserver(function (muts) {
      var relevant = muts.some(function (m) { return m.target !== bar && !bar.contains(m.target); });
      if (relevant) sync();
    }).observe(document.body, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'class', 'style'] });
    var visible = {};
    var io = new IntersectionObserver(function (ens) {
      ens.forEach(function (en) { visible[results.indexOf(en.target)] = en.isIntersecting; });
      bar.hidden = results.some(function (r, i) { return visible[i] && (r.closest('.result, .result-main') || r).offsetParent !== null; });
    });
    results.forEach(function (r) { io.observe(r); });
    bar.addEventListener('click', function () {
      var r = pick();
      r.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
    });
  }

  /* 맨 위로 */
  var top = document.createElement('button');
  top.type = 'button'; top.className = 'to-top'; top.textContent = '↑ 맨 위로'; top.hidden = window.scrollY < 800;
  document.body.appendChild(top);
  window.addEventListener('scroll', function () { top.hidden = window.scrollY < 800; }, { passive: true });
  top.addEventListener('click', function () { window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); });
})();
/* 금액 단위 환산 힌트 (2026-12-21 loop2)
   만원 단위 입력 60000이 6억원인지 눈으로 바로 확인하게 한다.
   0 개수 실수(6000 vs 60000) 방지용. 값을 저장·전송하지 않는다. */
(function () {
  'use strict';
  var st = document.createElement('style');
  st.textContent = '.unit-hint{display:block;margin-top:.25rem;font-size:.85rem;font-weight:600;color:var(--accent,#2563eb)}';
  document.head.appendChild(st);

  function commas(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  // 원 금액 -> "5억 2,500만원" / "5,000만원" (만원 미만은 버림 표기 없이 원 단위)
  function fmtWon(won) {
    if (won < 10000) return commas(won) + '원';
    var man = Math.floor(won / 10000), rest = won % 10000;
    var eok = Math.floor(man / 10000), manRest = man % 10000;
    var s = '';
    if (eok) s += commas(eok) + '억';
    if (manRest) s += (s ? ' ' : '') + commas(manRest) + '만원';
    else if (eok) s += '원';
    if (rest) s += ' ' + commas(rest) + '원';
    return s;
  }

  var refreshers = [];
  Array.prototype.forEach.call(document.querySelectorAll('input[inputmode="numeric"]'), function (input, idx) {
    var field = input.closest('.field') || input.closest('label') || input.parentNode;
    if (!field) return;
    var unitEl = field.querySelector('.unit');
    var unit = unitEl ? unitEl.textContent.trim() : '';
    if (unit !== '만원' && unit !== '원') return;
    if (field.querySelector('.unit-hint')) return;
    var hint = document.createElement('span');
    hint.className = 'unit-hint';
    hint.hidden = true;
    hint.id = 'unit-hint-' + (input.id || idx);
    var fbox = input.closest('.fbox');
    if (fbox && fbox.parentNode === field) field.insertBefore(hint, fbox.nextSibling);
    else field.appendChild(hint);
    var desc = input.getAttribute('aria-describedby');
    input.setAttribute('aria-describedby', desc ? desc + ' ' + hint.id : hint.id);

    function refresh() {
      var raw = input.value.replace(/[^0-9.]/g, '');
      var v = parseFloat(raw);
      if (!raw || isNaN(v) || v <= 0) { hint.hidden = true; hint.textContent = ''; return; }
      var won = unit === '만원' ? Math.round(v * 10000) : Math.round(v);
      // 만원 입력은 억 단위부터만 보여준다 (5,000만원 -> "= 5,000만원"은 중복)
      if (unit === '만원' && won < 100000000) { hint.hidden = true; hint.textContent = ''; return; }
      if (unit === '원' && won < 10000) { hint.hidden = true; hint.textContent = ''; return; }
      hint.textContent = '= ' + fmtWon(won);
      hint.hidden = false;
    }
    input.addEventListener('input', refresh);
    input.addEventListener('change', refresh);
    refreshers.push(refresh);
    refresh();
  });
  // 초기화·탭 전환 버튼이 값을 바꿔도 힌트가 따라가게
  document.addEventListener('click', function () {
    setTimeout(function () { refreshers.forEach(function (r) { r(); }); }, 0);
  });
})();

/* 인쇄·PDF 저장 (2026-12-21 루프): 결과 옆 버튼 + 접힌 표·FAQ를 인쇄 때만 펼침.
   입력값은 저장·전송하지 않는다. 광고 영역은 건드리지 않는다. */
(function () {
  'use strict';
  if (!document.querySelector('.result, section.hero')) return;
  var st = document.createElement('style');
  st.textContent = '@media print{.result-tools,.foot-btns,.tabs,.top,.site-header,.site-footer,.site-foot,.hubbar,.result-bar,.to-top,.nav-toggle{display:none!important}body{background:#fff}}';
  document.head.appendChild(st);
  var btn = document.createElement('button');
  btn.type = 'button';
  btn.textContent = '인쇄·PDF 저장';
  btn.setAttribute('aria-label', '계산 결과를 인쇄하거나 PDF로 저장하기');
  btn.addEventListener('click', function () { window.print(); });
  var tools = document.querySelector('.result-tools');
  var footBtns = document.querySelector('.foot-btns');
  if (tools) { btn.className = 'mini-btn'; tools.appendChild(btn); }
  else if (footBtns) { btn.className = 'btn-reset'; footBtns.appendChild(btn); }
  else {
    var head = document.querySelector('.result-head');
    if (!head) return;
    btn.className = 'mini-btn'; head.appendChild(btn);
  }
  var opened = [];
  window.addEventListener('beforeprint', function () {
    opened = [];
    Array.prototype.forEach.call(document.querySelectorAll('details:not([open])'), function (d) {
      d.open = true; opened.push(d);
    });
  });
  window.addEventListener('afterprint', function () {
    opened.forEach(function (d) { d.open = false; });
    opened = [];
  });
})();

/* 입력 범위 검증 + 인라인 오류 (2026-12-23 퀄리티30 #3)
   단위·라벨로 상한을 추정해 명백히 벗어난 값만 경고한다. 계산을 막지 않고,
   값을 저장·전송하지 않는다. */
(function () {
  'use strict';
  var st = document.createElement('style');
  st.textContent = '.range-hint{display:block;margin-top:.3rem;font-size:.85rem;font-weight:600;color:#b91c1c}';
  document.head.appendChild(st);
  function limitFor(input) {
    var field = input.closest('.field') || input.parentNode;
    var unit = field && field.querySelector('.unit') ? field.querySelector('.unit').textContent.trim() : '';
    var label = field ? field.textContent : '';
    if (unit === '%' || /비율|공제율|금리|요율/.test(label)) return [100, '100%를 넘는 값입니다. 비율을 다시 확인하세요.'];
    if (unit === '년' || /연도|등록 연도/.test(label)) return [2100, '연도가 범위를 벗어났습니다. 네 자리 연도로 넣으세요.'];
    if (/나이|연령/.test(label)) return [120, '나이가 범위를 벗어났습니다. 만 나이로 넣으세요.'];
    if (unit === '개월') return [600, '개월 수가 너무 큽니다. 연 단위를 개월로 바꿔 넣었는지 확인하세요.'];
    if (unit === 'cc') return [10000, '배기량이 너무 큽니다. 자동차등록증의 cc 숫자를 확인하세요.'];
    if (unit === '만원') return [1000000, '만원 단위입니다. 원 단위 금액을 그대로 넣지 않았는지 확인하세요.'];
    if (unit === '원') return [100000000000, '금액이 너무 큽니다. 0 개수를 확인하세요.'];
    return null;
  }
  Array.prototype.forEach.call(document.querySelectorAll('input[inputmode="numeric"]'), function (input) {
    var lim = limitFor(input);
    if (!lim) return;
    var field = input.closest('.field') || input.parentNode;
    if (!field || field.querySelector('.range-hint')) return;
    var hint = document.createElement('span');
    hint.className = 'range-hint'; hint.hidden = true;
    hint.setAttribute('role', 'alert');
    field.appendChild(hint);
    function check() {
      var v = parseFloat(String(input.value).replace(/[^0-9.]/g, ''));
      var bad = !isNaN(v) && v > lim[0];
      hint.hidden = !bad;
      hint.textContent = bad ? lim[1] : '';
      if (bad) input.setAttribute('aria-invalid', 'true');
      else if (input.value.trim() !== '') input.removeAttribute('aria-invalid');
    }
    input.addEventListener('input', check);
    input.addEventListener('blur', check);
    check();
  });
})();

/* 결과 복사 공통 폴백 (2026-12-23 퀄리티30 #4)
   페이지 자체 복사 버튼(result-tools/app.js/result-copy)이 없을 때만 붙인다. */
(function () {
  'use strict';
  setTimeout(function () {
    var box = document.querySelector('.result, section.hero');
    if (!box) return;
    var hasCopy = Array.prototype.some.call(document.querySelectorAll('button'), function (b) {
      return /복사/.test(b.textContent);
    });
    if (hasCopy) return;
    var btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'mini-btn'; btn.textContent = '결과 복사';
    btn.addEventListener('click', function () {
      var h1 = document.querySelector('h1');
      var text = (h1 ? h1.textContent.trim() + '\n' : '') +
        box.textContent.replace(/\s+/g, ' ').trim() + '\n' +
        location.href.split('#')[0] + '\n참고용 추정치입니다. 실제 신고·납부 전 공식 안내를 확인하세요.';
      function done() { btn.textContent = '복사했어요'; setTimeout(function () { btn.textContent = '결과 복사'; }, 1800); }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, done);
      } else {
        var ta = document.createElement('textarea');
        ta.value = text; ta.style.position = 'fixed'; ta.style.left = '-9999px';
        document.body.appendChild(ta); ta.select();
        try { document.execCommand('copy'); } catch (e) {}
        document.body.removeChild(ta); done();
      }
    });
    var head = box.querySelector('.result-head') || box;
    head.appendChild(btn);
  }, 300);
})();
