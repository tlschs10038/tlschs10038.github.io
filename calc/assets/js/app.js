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

  /* ---------- 결과 복사 · 입력 초기화 (모든 계산기 공통) ---------- */

  function writeClipboard(text, done, fail) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, fail);
      return;
    }
    fail();
  }

  function legacyCopy(text, done) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    ta.style.top = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); done(); } catch (e) { /* 복사 실패는 조용히 넘어간다 */ }
    document.body.removeChild(ta);
  }

  function resultSummary() {
    var lines = [];
    var h1 = qs('h1');
    lines.push(h1 ? h1.textContent.trim() : document.title.split('—')[0].trim());

    var label = qs('[data-out="mainLabel"]');
    var main = qs('[data-out="main"]');
    if (main) {
      var raw = (main.textContent || '').trim();
      var shown = raw === '—' ? raw : raw + '원';
      lines.push('- ' + (label ? label.textContent.trim() : '결과') + ': ' + shown);
    }

    qsa('.sub-values > div').forEach(function (box) {
      var k = qs('.eyebrow', box);
      var v = qs('.sub-value', box);
      if (k && v) lines.push('- ' + k.textContent.trim() + ': ' + v.textContent.trim());
    });

    var ledger = qs('.ledger');
    if (ledger) {
      qsa(':scope > div', ledger).forEach(function (row) {
        var dt = qs('dt', row);
        var dd = qs('dd', row);
        if (dt && dd && dd.textContent.trim() && dd.textContent.trim() !== '—') {
          lines.push('- ' + dt.textContent.trim() + ': ' + dd.textContent.trim());
        }
      });
    }

    lines.push('');
    lines.push('생활 계산기 tlschs10038 · ' + location.href.split('#')[0]);
    lines.push('2026년 요율 기준 참고용 추정치입니다.');
    return lines.join('\n');
  }

  function buildResultTools(form, run) {
    var box = qs('.result');
    if (!box) return;
    var head = qs('.result-head', box) || box;

    var tools = document.createElement('div');
    tools.className = 'result-tools';

    var share = document.createElement('button');
    share.type = 'button';
    share.className = 'mini-btn';
    share.textContent = '결과 공유';

    var copy = document.createElement('button');
    copy.type = 'button';
    copy.className = 'mini-btn';
    copy.textContent = '결과 복사';

    var reset = document.createElement('button');
    reset.type = 'button';
    reset.className = 'mini-btn';
    reset.textContent = '초기화';
    reset.setAttribute('aria-label', '입력한 값을 처음 예시 값으로 되돌리기');

    /* 처음 화면의 값을 기억해 두었다가 되돌린다 */
    var initial = [];
    Array.prototype.forEach.call(form.elements, function (el) {
      if (!el.name || el.type === 'button' || el.type === 'submit') return;
      if (el.type === 'radio' || el.type === 'checkbox') initial.push({ el: el, checked: el.checked });
      else initial.push({ el: el, value: el.value });
    });

    share.addEventListener('click', function () {
      var text = resultSummary();
      var done = function () {
        share.textContent = '공유했어요';
        share.classList.add('is-done');
        setTimeout(function () {
          share.textContent = '결과 공유';
          share.classList.remove('is-done');
        }, 1800);
      };
      if (navigator.share) {
        navigator.share({ title: document.title, text: text, url: location.href.split('#')[0] }).then(done, function (e) {
          if (!e || e.name !== 'AbortError') writeClipboard(text, done, function () { legacyCopy(text, done); });
        });
      } else {
        writeClipboard(text, done, function () { legacyCopy(text, done); });
      }
    });

    copy.addEventListener('click', function () {
      var text = resultSummary();
      var done = function () {
        copy.textContent = '복사했어요';
        copy.classList.add('is-done');
        setTimeout(function () {
          copy.textContent = '결과 복사';
          copy.classList.remove('is-done');
        }, 1800);
      };
      writeClipboard(text, done, function () { legacyCopy(text, done); });
    });

    reset.addEventListener('click', function () {
      initial.forEach(function (item) {
        if ('checked' in item) item.el.checked = item.checked;
        else item.el.value = item.value;
      });
      run();
      reset.textContent = '되돌렸어요';
      setTimeout(function () { reset.textContent = '초기화'; }, 1500);
    });

    tools.appendChild(share);
    tools.appendChild(copy);
    tools.appendChild(reset);
    head.appendChild(tools);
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
      setOut('pension', '−' + F.won(insured.pension));
      setOut('health', '−' + F.won(insured.health));
      setOut('ltc', '−' + F.won(insured.ltc));
      setOut('employment', '−' + F.won(insured.employment));
      setOut('incomeTax', '−' + F.won(r.tax.incomeMonthly));
      setOut('localTax', '−' + F.won(r.tax.localMonthly));
      setOut('insuranceTotal', '−' + F.won(insured.total));
      setOut('deductionTotal', '−' + F.won(r.totalDeduction));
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
      setOut('period', r.months + '개월 (' + (r.months / 12).toFixed(r.months % 12 === 0 ? 0 : 1) + '년)');
      setOut('rateShown', F.percent(rate, 2));

      var note = qs('[data-plan-note]');
      if (note) {
        if (type === 'equal') note.textContent = '매달 같은 ' + F.won(Math.round(r.monthlyFirst)) + '을 ' + r.months + '회 내는 방식입니다.';
        else if (type === 'principal') note.textContent = '매달 원금 ' + F.won(Math.round(principal / r.months)) + '에 남은 잔액의 이자를 더해 냅니다. 납입액이 매달 조금씩 줄어듭니다.';
        else note.textContent = '만기까지 매달 이자 ' + F.won(Math.round(r.monthlyFirst)) + '만 내고, 마지막 달에 원금과 그달 이자를 함께 냅니다. 이자 총액이 가장 큽니다.';
      }

      var body = qs('[data-schedule]');
      if (body) {
        body.innerHTML = r.schedule.map(function (row) {
          return '<tr><td>' + row.year + '년차</td><td>' + F.comma(row.principal / 10000) + '</td><td>' +
            F.comma(row.interest / 10000) + '</td><td>' + F.comma(row.balance / 10000) + '</td></tr>';
        }).join('');
      }
      warn(qs('[data-warn]'), r.clamped ? '기간은 최대 50년, 금리는 연 100%까지로 계산했습니다. 입력값을 확인해 주세요.' : '');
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
      setOut('severanceTax', '−' + F.won(r.tax));
      setOut('localTax', '−' + F.won(r.localTax));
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
      setOut('tax', '−' + F.won(r.tax));
      setOut('netInterest', F.won(r.netInterest));
      setOut('yield', F.percent(r.effectiveYield * 100, 2));
      setOut('principalLabel', product === 'installment' ? '납입 원금 합계' : '예치 원금');

      var note = qs('[data-plan-note]');
      if (note) {
        note.textContent = product === 'installment'
          ? '매달 ' + F.won(amount) + '씩 ' + r.months + '개월 납입하고, 이자는 ' + (compound ? '월복리' : '단리') + '로 계산했습니다.'
          : F.won(amount) + '을 ' + r.months + '개월 맡기고, 이자는 ' + (compound ? '월복리' : '단리') + '로 계산했습니다.';
      }
      warn(qs('[data-warn]'), r.clamped ? '기간은 최대 600개월(50년), 금리는 연 100%까지로 계산했습니다. 입력값을 확인해 주세요.' : '');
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
      if (r.clamped) messages.push('주 근로시간은 법정 상한인 52시간으로 계산했습니다. 입력값을 확인해 주세요.');
      if (!r.eligible) messages.push('주 소정근로시간이 15시간 미만이라 주휴수당이 없습니다.');
      if (r.belowMinimum) messages.push('2027년 최저임금 ' + F.won(r.minimumWage) + '보다 낮습니다. 근로계약서를 확인해 보세요.');
      warn(qs('[data-warn]'), messages.join(' '));
    },

    unemployment: function (form) {
      var r = C.unemployment({
        monthlyWage: manToWon(val(form, 'wage')),
        dailyHours: toNumber(val(form, 'hours')),
        age: toNumber(val(form, 'age')),
        insuredYears: toNumber(val(form, 'years')),
        leaveYear: toNumber(val(form, 'leaveYear'))
      });

      var hasWage = r.monthlyWage > 0;
      setOut('mainLabel', '1일 구직급여');
      setOut('main', hasWage ? F.comma(r.dailyBenefit) : '—');
      setOut('days', r.benefitDays + '일');
      setOut('total', hasWage ? F.won(r.total) : '—');
      setOut('dailyAvg', F.won(r.dailyAvg));
      setOut('sixty', F.won(r.sixty));
      setOut('floor', F.won(r.floor));
      setOut('cap', F.won(r.cap));
      setOut('basis', hasWage ? r.basis : '—');
      setOut('monthly30', hasWage ? F.won(r.monthly30) : '—');

      var messages = [];
      if (!r.monthlyWage) messages.push('퇴직 전 월평균 임금을 입력하세요.');
      if (r.hours < 8) messages.push('1일 소정근로시간이 8시간 미만이면 하한액은 그 비율만큼 낮아지지만, 상한액 ' + (r.leaveYear >= 2027 ? '약 70,568원(산식 계산값)' : '68,100원') + '은 그대로입니다.');
      if (r.leaveYear >= 2027) messages.push('2027년 이직자는 대통령령 제37052호(2026년 12월 31일 공포·2027년 1월 1일 시행)로 상한액이 하한액에 연동돼 약 70,568원(산식 계산값)입니다. 하한액 68,480원과 함께 적용했습니다.');
      warn(qs('[data-warn]'), messages.join(' '));
    },

    jeonse: function (form) {
      var r = C.rentConversion({
        deposit: manToWon(val(form, 'deposit')),
        keepDeposit: manToWon(val(form, 'keep')),
        monthlyRent: manToWon(val(form, 'rent')),
        rate: toNumber(val(form, 'rate'))
      });

      setOut('mainLabel', '전환 월세');
      setOut('main', F.comma(Math.round(r.convertedMonthly)));
      setOut('gap', F.won(r.gap));
      setOut('rateShown', F.percent(r.rate, 2));
      setOut('cap', F.percent(r.legalCap, 2));
      setOut('annual', F.won(r.annualInterest));
      setOut('yearlyRent', F.won(r.yearlyRent));
      setOut('deposit', r.monthlyRent > 0 && r.rate > 0 ? F.won(r.convertedDeposit) : '—');

      var messages = [];
      if (r.overCap) messages.push('전환율이 법정 상한 ' + F.percent(r.legalCap, 2) + '를 넘습니다. 계속 사는 계약이라면 초과분은 효력이 없을 수 있습니다.');
      if (r.keepDeposit > r.deposit) messages.push('남길 보증금이 전세보증금보다 큽니다. 금액을 확인하세요.');
      warn(qs('[data-warn]'), messages.join(' '));
    },

    brokerage: function (form) {
      var withVat = val(form, 'vat') !== 'no';
      var r = C.brokerage({
        kind: val(form, 'kind') || 'sale',
        price: manToWon(val(form, 'price')),
        deposit: manToWon(val(form, 'deposit')),
        monthlyRent: manToWon(val(form, 'rent')),
        rateOverride: toNumber(val(form, 'rate')),
        vat: withVat
      });

      setOut('mainLabel', withVat ? '중개보수 상한 (부가세 포함)' : '중개보수 상한');
      setOut('main', F.comma(withVat ? r.total : r.fee));
      setOut('rateShown', F.percent(r.ratePct, 2));
      setOut('amount', F.won(r.amount));
      setOut('tableRate', F.percent(r.tableRate, 2));
      setOut('limit', r.limit ? F.won(r.limit) : '없음');
      setOut('fee', F.won(r.fee));
      setOut('vat', F.won(r.vat));
      setOut('total', F.won(r.total));

      var messages = [];
      if (!r.amount) messages.push('거래금액을 입력하세요.');
      if (r.capped) messages.push('계산 금액이 한도액 ' + F.won(r.limit) + '을 넘어 한도액으로 맞췄습니다.');
      if (r.ratePct < r.tableRate) messages.push('상한요율 ' + F.percent(r.tableRate, 2) + '보다 낮은 ' + F.percent(r.ratePct, 2) + '로 계산했습니다.');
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

    /* 거래 종류에 따라 보여 줄 입력칸 바꾸기 (중개보수) */
    var kindSel = form.querySelector('[data-kind-select]');
    if (kindSel) {
      var syncKind = function () {
        qsa('[data-kind-field]', form).forEach(function (el) {
          el.hidden = el.getAttribute('data-kind-field') !== kindSel.value;
        });
      };
      kindSel.addEventListener('change', syncKind);
      syncKind();
    }

    /* 음수 경고는 calc의 자체 경고 뒤에 다시 붙여야 지워지지 않는다 (2026-12-23) */
    var negNote = '';
    var run = function () {
      try { calc(form); } catch (e) { /* 입력 도중에는 조용히 넘어간다 */ }
      if (negNote) {
        var wb = qs('[data-warn]', form) || warnBox;
        warn(wb, (wb && wb.textContent ? wb.textContent + ' ' : '') + negNote);
      }
    };

    /* Enter로 폼이 제출돼 입력이 날아가지 않게 막는다 (계산은 입력 즉시 반영) */
    form.addEventListener('submit', function (e) { e.preventDefault(); run(); });

    /* 빈 입력 안내 상자: 없는 페이지에는 결과 위에 만들어 둔다 */
    var warnBox = qs('[data-warn]', form);
    if (!warnBox) {
      warnBox = document.createElement('p');
      warnBox.className = 'warn-box';
      warnBox.setAttribute('data-warn', '');
      warnBox.setAttribute('role', 'status');
      warnBox.hidden = true;
      var resultBox = qs('.result', form);
      if (resultBox) form.insertBefore(warnBox, resultBox);
    } else if (!warnBox.getAttribute('role')) {
      warnBox.setAttribute('role', 'status');
    }

    /* 숫자 입력은 숫자와 소수점만 남긴다 */
    qsa('input[data-num]', form).forEach(function (input) {
      var decimal = input.getAttribute('data-num') === 'decimal';
      if (!input.getAttribute('placeholder')) input.setAttribute('placeholder', '숫자 입력');
      input.setAttribute('enterkeyhint', 'done');
      /* 예시 값을 바로 덮어쓸 수 있게 포커스 시 전체 선택 */
      input.addEventListener('focus', function () { input.select(); });
      input.addEventListener('input', function () {
        /* 음수 오해 방지: -5가 조용히 5로 계산되지 않게 명시 경고 */
        var hadMinus = /[-\u2212]/.test(input.value);
        var cleaned = input.value.replace(decimal ? /[^0-9.]/g : /[^0-9]/g, '');
        if (decimal) {
          var parts = cleaned.split('.');
          cleaned = parts.shift() + (parts.length ? '.' + parts.join('') : '');
        }
        if (cleaned !== input.value) input.value = cleaned;
        if (cleaned !== '') input.removeAttribute('aria-invalid');
        negNote = hadMinus ? '음수는 입력할 수 없어요. \'-\'를 빼고 양수 ' + (cleaned || '0') + '(으)로 계산했으니, 의도한 값이 맞는지 확인해 주세요.' : '';
        run();
      });
      input.addEventListener('blur', function () {
        run();
        if (input.value === '') {
          input.setAttribute('aria-invalid', 'true');
          warn(warnBox, '빈 칸은 0으로 계산했어요. 값을 입력하면 결과가 바로 바뀝니다.');
        } else {
          input.removeAttribute('aria-invalid');
        }
      });
    });

    form.addEventListener('input', run);
    form.addEventListener('change', run);
    run();

    /* ---------- 결과 복사 · 입력 초기화 ---------- */
    buildResultTools(form, run);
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
