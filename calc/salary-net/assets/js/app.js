/**
 * app.js — 연봉 실수령액 계산기 화면 로직
 * 계산은 core.js(SalaryCore)의 순수 함수가 담당합니다.
 */
(function () {
  'use strict';

  var C = window.SalaryCore;
  if (!C) return;

  var $ = function (id) { return document.getElementById(id); };
  var fmt = function (n) { return Math.round(n).toLocaleString('ko-KR'); };
  var won = function (n) { return fmt(n) + '원'; };
  var man = function (n) { return (n / 10000).toLocaleString('ko-KR', { maximumFractionDigits: 0 }) + '만 원'; };
  var pct = function (r) { return (Math.round(r * 1000) / 10).toLocaleString('ko-KR') + '%'; };

  var DEFAULTS = {
    salary: '4,000',
    current: '4,000',
    offer: '5,000',
    dependents: 1,
    meal: true
  };

  var state = { mode: 'single', dependents: DEFAULTS.dependents, meal: DEFAULTS.meal };
  var raf = 0;

  /* ---------- 입력 ---------- */
  function digits(el) { return (el.value || '').replace(/[^\d]/g, ''); }

  function toWon(el) {
    var d = digits(el);
    if (d === '') return 0;
    return Math.min(Number(d) * 10000, 100000000000);
  }

  var negWarnEl = null;
  function warnNegative(cleaned) {
    if (!negWarnEl) {
      negWarnEl = document.createElement('p');
      negWarnEl.className = 'warn-box';
      negWarnEl.setAttribute('role', 'status');
      negWarnEl.style.cssText = 'margin:12px 0;padding:10px 12px;border:1px solid #c0392b;border-radius:8px;color:#c0392b;font-size:14px;line-height:1.5;';
      var anchor = document.querySelector('.result, [data-result], main');
      if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(negWarnEl, anchor);
      else document.body.appendChild(negWarnEl);
    }
    negWarnEl.textContent = '음수는 입력할 수 없어요. \'-\'를 빼고 양수 ' + (cleaned || '0') + '(으)로 계산했으니, 의도한 값이 맞는지 확인해 주세요.';
    negWarnEl.hidden = false;
  }
  function formatMoney(el) {
    var raw = el.value || '';
    var hadMinus = /[-\u2212]/.test(raw);
    var caret = el.selectionStart == null ? raw.length : el.selectionStart;
    var before = raw.slice(0, caret).replace(/[^\d]/g, '').length;
    var d = raw.replace(/[^\d]/g, '').replace(/^0+(?=\d)/, '').slice(0, 9);
    var next = d === '' ? '' : Number(d).toLocaleString('ko-KR');
    el.value = next;
    if (hadMinus) warnNegative(next);
    if (document.activeElement === el) {
      var seen = 0, pos = next.length;
      for (var i = 0; i < next.length; i++) {
        if (/\d/.test(next[i])) seen++;
        if (seen === before) { pos = i + 1; break; }
      }
      try { el.setSelectionRange(pos, pos); } catch (e) { /* ignore */ }
    }
  }

  function readInput() {
    return {
      salary: toWon($('salary')),
      current: toWon($('currentSalary')),
      offer: toWon($('offerSalary')),
      dependents: state.dependents,
      meal: state.meal
    };
  }

  /* ---------- 표시 도우미 ---------- */
  function row(label, note, value, cls, sign) {
    var tr = document.createElement('tr');
    if (cls) tr.className = cls;
    var th = document.createElement('th');
    th.innerHTML = label + (note ? '<span class="tnote">' + note + '</span>' : '');
    var td = document.createElement('td');
    if (value === null) { th.colSpan = 2; tr.appendChild(th); return tr; }
    if (sign === 'minus') { td.className = 'minus'; td.textContent = '−' + fmt(Math.abs(value)); }
    else { td.textContent = fmt(value); }
    tr.appendChild(th); tr.appendChild(td);
    return tr;
  }

  function signed(n) {
    if (n > 0) return '+' + fmt(n);
    if (n < 0) return '−' + fmt(Math.abs(n));
    return '0';
  }

  /* ---------- 렌더 ---------- */
  function render() {
    var input = readInput();
    var single = C.calc({ salary: input.salary, dependents: input.dependents, meal: input.meal });
    renderSingle(single);
    var cmp = C.compare(input.current, input.offer, { dependents: input.dependents, meal: input.meal });
    renderCompare(cmp);
  }

  function renderSingle(r) {
    $('netMonthly').innerHTML = fmt(r.netMonthly) + '<span>원</span>';
    $('netSub').textContent = '연 ' + won(r.netAnnual) + ' · 세전 월 ' + won(r.monthlyGross);
    $('statInsurance').textContent = won(r.insuranceTotal);
    $('statTax').textContent = won(r.taxTotal);
    $('statRate').textContent = pct(r.deductionRate);

    var note = '세전 연봉 ' + man(r.salary) + ' · 4대보험과 소득세를 뺀 금액입니다.';
    if (r.mealExempt > 0) {
      note += ' 식대 ' + won(r.mealExempt) + '을 비과세로 뺐습니다.';
    }
    $('heroNote').textContent = note;

    $('bracketNote').textContent = r.salary > 0
      ? '과세표준 ' + man(r.taxBase) + ' · ' + pct(r.marginalRate) + ' 구간'
      : '';

    /* 구성 막대 */
    var total = Math.max(1, r.monthlyGross);
    $('barNet').style.width = (r.netMonthly / total) * 100 + '%';
    $('barIns').style.width = (r.insuranceTotal / total) * 100 + '%';
    $('barTax').style.width = (r.taxTotal / total) * 100 + '%';
    $('legNet').textContent = won(r.netMonthly);
    $('legIns').textContent = won(r.insuranceTotal);
    $('legTax').textContent = won(r.taxTotal);
    $('paybar').setAttribute('aria-label',
      '세전 월급 ' + won(r.monthlyGross) + ' 중 실수령 ' + won(r.netMonthly) + ', 4대보험 ' + won(r.insuranceTotal) + ', 세금 ' + won(r.taxTotal));

    /* 표 */
    var body = $('salaryBody');
    var frag = document.createDocumentFragment();
    frag.appendChild(row('세전 월급', r.mealExempt > 0 ? '식대 ' + man(r.mealExempt) + ' 비과세 제외' : '연봉 ÷ 12', r.monthlyGross, 'total'));
    frag.appendChild(row('국민연금', '5.0% · 기준소득월액 상한 659만', r.pension, '', 'minus'));
    frag.appendChild(row('건강보험', '3.595% (총 7.19%의 절반)', r.health, '', 'minus'));
    frag.appendChild(row('장기요양보험', '건강보험료의 13.90%', r.ltc, '', 'minus'));
    frag.appendChild(row('고용보험', '실업급여 1.0% (총 2.0%)', r.employment, '', 'minus'));
    frag.appendChild(row('소득세', '간이세액 기준 추정', r.incomeTax, '', 'minus'));
    frag.appendChild(row('지방소득세', '소득세의 10%', r.localTax, '', 'minus'));
    frag.appendChild(row('공제 합계', '', r.monthlyDeduction, 'total', 'minus'));
    frag.appendChild(row('월 실수령액', '세전 월급 − 공제 합계', r.netMonthly, 'final'));

    body.textContent = '';
    body.appendChild(frag);

    $('annualNote').textContent =
      '연간 실수령 ' + won(r.netAnnual) + ' · 연간 공제 ' + won(r.monthlyDeduction * 12) +
      '. 계산은 2027년 요율 기준이며, 회사의 간이세액표 선택 비율에 따라 실제 원천징수와 1~3만 원 차이가 날 수 있습니다.';
  }

  function renderCompare(c) {
    var d = c.diff;
    var hero = $('heroCompare');
    hero.classList.toggle('is-up', d.netMonthly > 0);
    hero.classList.toggle('is-pay', d.netMonthly < 0);
    hero.classList.toggle('is-zero', d.netMonthly === 0);

    $('diffCap').textContent = d.netMonthly > 0 ? '월 실수령 차이' : d.netMonthly < 0 ? '월 실수령 감소' : '월 실수령 차이 없음';
    $('diffMonthly').innerHTML = fmt(Math.abs(d.netMonthly)) + '<span>원</span>';

    var share = d.takeHomeShare;
    $('diffSub').textContent =
      '연 ' + (d.netAnnual >= 0 ? '+' : '−') + won(Math.abs(d.netAnnual)) +
      (d.salary > 0 ? ' · 인상액의 ' + pct(Math.max(0, share)) : '');

    $('statNow').textContent = won(c.current.netMonthly);
    $('statOffer').textContent = won(c.offer.netMonthly);
    $('statBracket').textContent = pct(d.rateFrom) + ' → ' + pct(d.rateTo);

    $('diffNote').textContent =
      '4대보험 ' + (d.insurance >= 0 ? '+' : '−') + won(Math.abs(d.insurance)) +
      ' · 세금 ' + (d.tax >= 0 ? '+' : '−') + won(Math.abs(d.tax)) +
      (d.netMonthly >= 0 ? '이 늘어납니다.' : '이 줄어듭니다.');

    $('nowNet').textContent = won(c.current.netMonthly);
    $('offerNet').textContent = won(c.offer.netMonthly);
    $('nowSalary').textContent = '연봉 ' + man(c.current.salary);
    $('offerSalaryLabel').textContent = '연봉 ' + man(c.offer.salary);

    $('compareNote').textContent = '과세표준 ' + man(c.current.taxBase) + ' → ' + man(c.offer.taxBase);

    var body = $('compareBody');
    var frag = document.createDocumentFragment();
    var rows = [
      ['연봉', c.current.salary, c.offer.salary, d.salary, false],
      ['월 세전 급여', c.current.monthlyGross, c.offer.monthlyGross, d.monthlyGross, false],
      ['4대보험', c.current.insuranceTotal, c.offer.insuranceTotal, d.insurance, true],
      ['소득세·지방소득세', c.current.taxTotal, c.offer.taxTotal, d.tax, true],
      ['월 실수령액', c.current.netMonthly, c.offer.netMonthly, d.netMonthly, false]
    ];

    rows.forEach(function (r) {
      var tr = document.createElement('tr');
      if (r[0] === '월 실수령액') tr.className = 'total';
      var th = document.createElement('th');
      th.textContent = r[0];
      tr.appendChild(th);
      var td1 = document.createElement('td');
      td1.textContent = fmt(r[1]);
      var td2 = document.createElement('td');
      td2.textContent = fmt(r[2]);
      var td3 = document.createElement('td');
      td3.className = 'diff';
      td3.textContent = signed(r[3]);
      if (r[3] < 0) td3.style.color = 'var(--red)';
      tr.appendChild(td1); tr.appendChild(td2); tr.appendChild(td3);
      frag.appendChild(tr);
    });
    body.textContent = '';
    body.appendChild(frag);

    $('bracketFoot').textContent =
      '세율 구간은 과세표준 기준입니다. 구간이 올라가도 오른 연봉 전체에 높은 세율이 매겨지지는 않습니다. ' +
      '이 계산은 식대 ' + (state.meal ? '20만 원 비과세, ' : '미적용, ') + '부양가족 ' + state.dependents + '명 기준입니다.';
  }

  /* ---------- 모드 전환 ---------- */
  function setMode(mode) {
    state.mode = mode;
    var single = mode === 'single';
    $('tabSingle').setAttribute('aria-selected', String(single));
    $('tabCompare').setAttribute('aria-selected', String(!single));
    $('singleFields').hidden = !single;
    $('compareFields').hidden = single;
    $('heroSingle').hidden = !single;
    $('heroCompare').hidden = single;
    $('detailSingle').hidden = !single;
    $('detailCompare').hidden = single;
    render();
  }

  /* ---------- 이벤트 ---------- */
  function schedule() {
    if (raf) return;
    raf = requestAnimationFrame(function () { raf = 0; render(); });
  }

  function bind() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-money]'), function (el) {
      el.addEventListener('input', function () { formatMoney(el); schedule(); });
      el.addEventListener('focus', function () { el.select && el.select(); });
    });

    Array.prototype.forEach.call(document.querySelectorAll('.step'), function (btn) {
      btn.addEventListener('click', function () {
        var dir = Number(btn.getAttribute('data-dir'));
        state.dependents = Math.max(1, Math.min(10, state.dependents + dir));
        $('dependents').textContent = state.dependents;
        schedule();
      });
    });

    var seg = document.querySelector('[data-segment="meal"]');
    if (seg) {
      Array.prototype.forEach.call(seg.querySelectorAll('button'), function (b) {
        b.addEventListener('click', function () {
          state.meal = b.getAttribute('data-val') === 'true';
          Array.prototype.forEach.call(seg.querySelectorAll('button'), function (x) {
            x.setAttribute('aria-pressed', String(x === b));
          });
          schedule();
        });
      });
    }

    var tabs = Array.prototype.slice.call(document.querySelectorAll('.tabs [role="tab"]'));
    tabs.forEach(function (tab, idx) {
      tab.addEventListener('click', function () { setMode(tab.getAttribute('data-mode')); });
      tab.addEventListener('keydown', function (e) {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        e.preventDefault();
        var next = tabs[(idx + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
        next.focus();
        setMode(next.getAttribute('data-mode'));
      });
    });

    Array.prototype.forEach.call(document.querySelectorAll('#presets button'), function (b) {
      b.addEventListener('click', function () {
        $('salary').value = Number(b.getAttribute('data-preset')).toLocaleString('ko-KR');
        schedule();
      });
    });

    $('resetBtn').addEventListener('click', function () {
      $('salary').value = DEFAULTS.salary;
      $('currentSalary').value = DEFAULTS.current;
      $('offerSalary').value = DEFAULTS.offer;
      state.dependents = DEFAULTS.dependents;
      state.meal = DEFAULTS.meal;
      $('dependents').textContent = DEFAULTS.dependents;
      var seg = document.querySelector('[data-segment="meal"]');
      if (seg) {
        Array.prototype.forEach.call(seg.querySelectorAll('button'), function (x) {
          x.setAttribute('aria-pressed', String((x.getAttribute('data-val') === 'true') === DEFAULTS.meal));
        });
      }
      setMode('single');
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    bind();
    setMode('single');
  });
})();
