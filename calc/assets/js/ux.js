/* ux.js — 사용자 관점 불편 수정 (2026-12-20)
   1 모바일 메뉴 2 고정 결과바 3 탭 입력 유지 4 금액 쉼표
   5 빈값 안내 6 기준연도 7 표 접기 + Enter 새로고침 방지, 포커스 전체선택, 맨위로 */
(function () {
  'use strict';
  if (window.__uxLoaded) return; window.__uxLoaded = true;
  var st=document.createElement('style');st.textContent='html{touch-action:manipulation}\n.nav-toggle{display:none}\n.year-chip{display:inline-block;margin:.35rem 0 .6rem;padding:.18rem .6rem;border:1px solid var(--line,#ccc);border-radius:999px;font-size:.82rem;opacity:.85}\n.empty-hint{display:block;margin-top:.3rem;font-size:.85rem;color:#b45309}\ninput[aria-invalid="true"]{outline:2px solid #f59e0b;outline-offset:1px}\n.table-fold{margin:1rem 0}\n.table-fold summary{cursor:pointer;padding:.6rem .2rem;font-weight:600;min-height:44px}\n.table-fold table{display:block;overflow-x:auto;-webkit-overflow-scrolling:touch}\n.result-bar{position:fixed;left:0;right:0;bottom:0;z-index:60;padding:.9rem 1rem calc(.9rem + env(safe-area-inset-bottom));font-size:1.05rem;font-weight:700;text-align:center;background:#111827;color:#fff;border:0;box-shadow:0 -2px 12px rgba(0,0,0,.25)}\n.to-top{position:fixed;right:1rem;bottom:calc(4.5rem + env(safe-area-inset-bottom));z-index:59;padding:.6rem .9rem;border-radius:999px;border:1px solid var(--line,#ccc);background:var(--paper,#fff);color:var(--ink,#111);min-height:44px}\n@media (max-width:719px){\n  .nav-toggle{display:inline-flex;align-items:center;min-height:44px;padding:.5rem .9rem;margin:.4rem 0;border:1px solid var(--line,#ccc);border-radius:.6rem;background:transparent;font:inherit}\n  .site-nav.nav-collapsible{display:none;flex-direction:column;align-items:stretch}\n  .site-nav.nav-collapsible.nav-open{display:flex}\n  .site-nav.nav-collapsible a{padding:.8rem .4rem;min-height:44px;border-top:1px solid var(--line,#eee)}\n  body{padding-bottom:4.2rem}\n}\n@media (min-width:720px){.result-bar{display:none!important}}\n@media print{.result-bar,.to-top,.nav-toggle{display:none!important}.table-fold{ } }';document.head.appendChild(st);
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
      bar.textContent = ((lab && lab.textContent.trim()) || '결과') + '  ' + r.textContent.trim() + '  ↑ 결과 보기';
    };
    sync();
    new MutationObserver(sync).observe(document.body, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'class', 'style'] });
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
