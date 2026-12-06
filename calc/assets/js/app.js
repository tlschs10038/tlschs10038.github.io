/* ==========================================================================
   생활 계산기 — 화면 동작
   테마, 숫자 입력 정리, 계산기별 계산 연결, 의견 보내기
   계산 자체는 core.js(CalcCore)가 담당한다.
   ========================================================================== */
(function () {
  'use strict';

  var C = window.CalcCore;
  if (!C) return;
  var F = C.format;
  var root = document.documentElement;

  /* ---------- 테마 ---------- */

  function themeMeta() {
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', root.getAttribute('data-theme') === 'dark' ? '#151512' : '#fbf9f4');
  }

  function applyTheme(theme) {
    root.setAttribute('data-theme', theme);
    var btn = document.querySelector('[data-theme-toggle]');
    if (btn) {
      var label = theme === 'dark' ? '라이트 모드로 보기' : '다크 모드로 보기';
      btn.setAttribute('aria-label', label);
      btn.setAttribute('title', label);
    }
    themeMeta();
  }

  applyTheme(root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light');

  var toggle = document.querySelector('[data-theme-toggle]');
  if (toggle) {
    toggle.addEventListener('click', function () {
      var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      try { localStorage.setItem('calc.theme', next); } catch (e) { /* 저장 실패 무시 */ }
      applyTheme(next);
    });
  }

  /* ---------- 공통 도우미 ---------- */

  function qs(sel, scope) { return (scope || document).querySelector(sel); }
  function qsa(sel, scope) { return Array.prototype.slice.call((scope || document).querySelectorAll(sel)); }

  function setOut(name, text) {
    qsa('[data-out="' + name + '"]').forEach(function (el) { el.textContent = text; });
  }

  function val(form, name) {
    var el = form.elements[name];
    if (!el) return '';
    if (el.length && !el.tagName) { /* RadioNodeList */ return el.value; }
    return el.value;
  }

  function toNumber(s) {
    var n = Number(String(s).replace(/[^0-9.]/g, ''));
    return isFinite(n) ? n : 0;
  }

  function manToWon(s) { return toNumber(s) * 10000; }

  function warn(box, message) {
    if (!box) return;
    if (message) {
      box.textContent = message;
      box.hidden = false;
    } else {
      box.hidden = true;
      box.textContent = '';
    }
  }

  function todayUTC() {
    var d = new Date();
    return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  }
  function isoDate(d) {
    return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + String(d.getUTCDate()).padStart(2, '0');
  }

  /* ---------- 계산기별 ---------- */

  var calculators = {
    salary: function (form) {
      var mode = val(form, 'mode') || 'annual';
      var amount = manToWon(val(form, 'amount'));
      var dependents = Math.max(1, toNumber(val(form, 'dependents')));
      var meal = manToWon(val(form, 'meal'));
      var gross = mode === 'annual' ? amount / 12 : amount;

      var r = C.salary({ gross: gross, dependents: dependents, meal: meal });
      var insured = r.insurance;

      setOut('amountLabel', mode === 'annual' ? '세전 연봉' : '세전 월급');
      setOut('mainLabel', '월 실수령액');
      setOut('main', F.comma(r.net));
      setOut('gross', F.won(r.gross));
      setOut('pension', '- ' + F.won(insured.pension));
      setOut('health', '- ' + F.won(insured.health));
      setOut('ltc', '- ' + F.won(insured.ltc));
      setOut('employment', '- ' + F.won(insured.employment));
      setOut('incomeTax', '- ' + F.won(r.tax.incomeMonthly));
      setOut('localTax', '- ' + F.won(r.tax.localMonthly));
      setOut('insuranceTotal', '- ' + F.won(insured.total));
      setOut('deductionTotal', '- ' + F.won(r.totalDeduction));
      setOut('netAnnual', F.won(r.netAnnual));
      setOut('annualGross', F.won(r.grossAnnual));
      setOut('annualTax', F.won(r.tax.determined + r.tax.localAnnual));
      setOut('taxBase', F.won(r.tax.base));
      setOut('deductionRate', F.percent(r.gross > 0 ? r.totalDeduction / r.gross * 100 : 0, 1));

      var inputNote = qs('[data-salary-note]');
      if (inputNote) {
        inputNote.textContent = mode === 'annual'
          ? '연봉 ' + F.won(amount) + '을 12개월로 나눈 월급여 기준입니다.'
          : '월급여 ' + F.won(amount) + ' 기준입니다.';
      }
      warn(qs('[data-warn]'), '');
    },

    loan: function (form) {
      var principal = manToWon(val(form, 'principal'));
      var rate = toNumber(val(form, 'rate'));
      var years = toNumber(val(form, 'years'));
      var type = val(form, 'type') || 'equal';
      var months = Math.max(1, Math.round(years * 12));

      var r = C.loan({ principal: principal, annualRate: rate, months: months, type: type });
      var label = type === 'principal' ? '월 납입액 (첫 달)' : (type === 'bullet' ? '월 이자' : '월 납입액');

      setOut('mainLabel', label);
      setOut('main', F.comma(r.monthlyFirst));
      setOut('monthlyFirst', F.won(r.monthlyFirst));
      setOut('monthlyLast', F.won(r.monthlyLast));
      setOut('monthlyAverage', F.won(r.monthlyAverage));
      setOut('totalInterest', F.won(r.totalInterest));
      setOut('totalPayment', F.won(r.totalPayment));
      setOut('period', months + '개월 (' + (months / 12).toFixed(months % 12 === 0 ? 0 : 1) + '년)');
      setOut('rateShown', F.percent(rate, 2));

      var note = qs('[data-plan-note]');
      if (note) {
        if (type === 'equal') note.textContent = '매달 같은 ' + F.won(Math.round(r.monthlyFirst)) + '을 ' + months + '회 내는 방식입니다.';
        else if (type === 'principal') note.textContent = '매달 원금 ' + F.won(Math.round(principal / months)) + '에 남은 잔액의 이자를 더해 냅니다. 납입액이 매달 조금씩 줄어듭니다.';
        else note.textContent = '만기까지 매달 이자 ' + F.won(Math.round(r.monthlyFirst)) + '만 내고, 마지막 달에 원금과 그달 이자를 함께 냅니다. 이자 총액이 가장 큽니다.';
      }

      var body = qs('[data-schedule]');
      if (body) {
        body.innerHTML = r.schedule.map(function (row) {
          return '<tr><td>' + row.year + '년차</td><td>' + F.comma(row.principal / 10000) + '</td><td>' +
            F.comma(row.interest / 10000) + '</td><td>' + F.comma(row.balance / 10000) + '</td></tr>';
        }).join('');
      }
      warn(qs('[data-warn]'), principal > 0 && rate > 0 ? '' : '');
    },

    severance: function (form) {
      var start = val(form, 'start');
      var end = val(form, 'end');
      var r = C.severance({
        start: start,
        end: end,
        monthlySalary: manToWon(val(form, 'salary')),
        annualBonus: manToWon(val(form, 'bonus'))
      });

      if (!r.valid) {
        setOut('main', '—');
        setOut('days', '—');
        setOut('years', '—');
        setOut('avgDaily', '—');
        setOut('appliedDaily', '—');
        setOut('severanceTax', '—');
        setOut('localTax', '—');
        setOut('taxTotal', '—');
        setOut('net', '—');
        warn(qs('[data-warn]'), '퇴사일이 입사일보다 빠릅니다. 날짜를 확인해 주세요.');
        return;
      }

      setOut('main', F.comma(r.pay));
      setOut('days', r.days.toLocaleString('ko-KR') + '일');
      setOut('years', r.years.toFixed(2) + '년');
      setOut('periodDays', r.periodDays + '일');
      setOut('avgDaily', F.won(r.avgDaily));
      setOut('appliedDaily', (r.appliedIsOrdinary ? '통상임금 ' : '평균임금 ') + F.won(r.appliedDaily));
      setOut('severanceTax', '- ' + F.won(r.tax));
      setOut('localTax', '- ' + F.won(r.localTax));
      setOut('taxTotal', F.won(r.tax + r.localTax));
      setOut('net', F.won(r.net));

      if (!r.eligible) {
        warn(qs('[data-warn]'), '근속기간이 1년(365일)에 못 미쳐 법정 퇴직금은 0원입니다. 수습기간 등 실제 근로기간은 계약 내용에 따라 달라질 수 있습니다.');
      } else if (r.appliedIsOrdinary) {
        warn(qs('[data-warn]'), '단순 계산한 평균임금이 통상임금보다 낮아, 법에서 정한 대로 통상임금으로 계산했습니다.');
      } else {
        warn(qs('[data-warn]'), '');
      }

      var taxNote = qs('[data-tax-note]');
      if (taxNote) {
        taxNote.textContent = r.eligible
          ? '근속연수공제 ' + F.won(r.taxDetail.deduction) + ', 환산급여 ' + F.won(r.taxDetail.converted) + ' 기준으로 계산했습니다.'
          : '근속 1년 미만이라 퇴직소득세도 없습니다.';
      }
    },

    savings: function (form) {
      var product = val(form, 'product') || 'deposit';
      var amount = manToWon(val(form, 'amount'));
      var months = Math.max(1, Math.round(toNumber(val(form, 'months'))));
      var rate = toNumber(val(form, 'rate'));
      var compound = val(form, 'compound') === 'compound';
      var taxable = val(form, 'tax') !== 'none';

      var r = C.savings({
        product: product, amount: amount, months: months,
        annualRate: rate, compound: compound, taxable: taxable
      });

      setOut('amountLabel', product === 'installment' ? '월 납입액' : '예치 금액');
      setOut('mainLabel', '만기 수령액 (세후)');
      setOut('main', F.comma(r.maturity));
      setOut('principal', F.won(r.principal));
      setOut('interest', F.won(r.interest));
      setOut('tax', '- ' + F.won(r.tax));
      setOut('netInterest', F.won(r.netInterest));
      setOut('yield', F.percent(r.effectiveYield * 100, 2));
      setOut('principalLabel', product === 'installment' ? '납입 원금 합계' : '예치 원금');

      var note = qs('[data-plan-note]');
      if (note) {
        note.textContent = product === 'installment'
          ? '매달 ' + F.won(amount) + '씩 ' + months + '개월 납입하고, 이자는 ' + (compound ? '월복리' : '단리') + '로 계산했습니다.'
          : F.won(amount) + '을 ' + months + '개월 맡기고, 이자는 ' + (compound ? '월복리' : '단리') + '로 계산했습니다.';
      }
      warn(qs('[data-warn]'), '');
    },

    hourly: function (form) {
      var r = C.hourly({
        wage: toNumber(val(form, 'wage')),
        weeklyHours: toNumber(val(form, 'hours'))
      });

      setOut('mainLabel', '월급 (주휴수당 포함)');
      setOut('main', F.comma(r.monthlyPay));
      setOut('weeklyHours', r.weeklyHours + '시간');
      setOut('holidayHours', (Math.round(r.holidayHours * 100) / 100) + '시간');
      setOut('holidayPay', F.won(r.weeklyHolidayPay));
      setOut('weeklyPay', F.won(r.weeklyPay));
      setOut('weeklyTotal', F.won(r.weeklyTotal));
      setOut('monthlyHours', Math.round(r.monthlyHours) + '시간');
      setOut('monthlyPay', F.won(r.monthlyPay));
      setOut('annualPay', F.won(r.annualPay));

      var messages = [];
      if (!r.eligible) messages.push('주 소정근로시간이 15시간 미만이라 주휴수당이 없습니다.');
      if (r.belowMinimum) messages.push('2026년 최저임금 ' + F.won(r.minimumWage) + '보다 낮습니다. 근로계약서를 확인해 보세요.');
      warn(qs('[data-warn]'), messages.join(' '));
    }
  };

  /* ---------- 폼 연결 ---------- */

  var form = qs('[data-calc]');
  if (form) {
    var kind = form.getAttribute('data-calc');
    var calc = calculators[kind];

    /* 날짜 기본값: 오늘 / 5년 전 */
    if (kind === 'severance') {
      var endEl = form.elements.end;
      var startEl = form.elements.start;
      var today = todayUTC();
      if (endEl && !endEl.value) endEl.value = isoDate(today);
      if (startEl && !startEl.value) {
        var s = new Date(today);
        s.setUTCFullYear(s.getUTCFullYear() - 5);
        startEl.value = isoDate(s);
      }
    }

    var run = function () {
      try { calc(form); } catch (e) { /* 입력 도중에는 조용히 넘어간다 */ }
    };

    /* 숫자 입력은 숫자와 소수점만 남긴다 */
    qsa('input[data-num]', form).forEach(function (input) {
      var decimal = input.getAttribute('data-num') === 'decimal';
      input.addEventListener('input', function () {
        var cleaned = input.value.replace(decimal ? /[^0-9.]/g : /[^0-9]/g, '');
        if (decimal) {
          var parts = cleaned.split('.');
          cleaned = parts.shift() + (parts.length ? '.' + parts.join('') : '');
        }
        if (cleaned !== input.value) input.value = cleaned;
        run();
      });
      input.addEventListener('blur', function () {
        if (input.value === '') input.value = input.getAttribute('data-default') || '0';
        run();
      });
    });

    form.addEventListener('input', run);
    form.addEventListener('change', run);
    run();
  }

  /* ---------- 의견 보내기 ---------- */

  var copyBtn = qs('[data-copy-feedback]');
  if (copyBtn) {
    var pageTitle = document.title.split('—')[0].trim();
    var template = '[생활 계산기 문의]\n' +
      '- 페이지: ' + pageTitle + ' (' + location.href.split('#')[0] + ')\n' +
      '- 입력한 값: \n' +
      '- 계산 결과: \n' +
      '- 기대한 결과: \n' +
      '- 브라우저·기기: \n\n' +
      '위 내용을 적어 보내 주시면 확인 후 계산 로직을 고치겠습니다.';

    copyBtn.addEventListener('click', function () {
      var done = function () {
        var old = copyBtn.textContent;
        copyBtn.textContent = '복사했습니다';
        setTimeout(function () { copyBtn.textContent = old; }, 1800);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(template).then(done, fallback);
      } else {
        fallback();
      }
      function fallback() {
        var ta = document.createElement('textarea');
        ta.value = template;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); done(); } catch (e) { /* 복사 실패 시 메일 링크 사용 */ }
        document.body.removeChild(ta);
      }
    });
  }

  /* ---------- 푸터 연도 ---------- */

  qsa('[data-year]').forEach(function (el) { el.textContent = String(new Date().getFullYear()); });
})();
