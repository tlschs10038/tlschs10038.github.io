/**
 * app.js — 연말정산 환급액 미리보기 화면 로직
 * core.js(ETaxCore)의 순수 계산 함수를 그대로 쓰고, 여기서는 입력·표시만 담당합니다.
 */
(function () {
  'use strict';

  var C = window.ETaxCore;
  if (!C) return;

  var $ = function (id) { return document.getElementById(id); };
  var fmt = function (n) { return Math.round(n).toLocaleString('ko-KR'); };
  var won = function (n) { return fmt(n) + '원'; };
  var man = function (n) { return (n / 10000).toLocaleString('ko-KR', { maximumFractionDigits: 1 }) + '만 원'; };
  var pct = function (r) { return (Math.round(r * 1000) / 10).toLocaleString('ko-KR') + '%'; };

  var DEFAULTS = {
    gross: '5,000',
    withheld: '',
    dependents: 1,
    children: 0,
    childrenCard: 0,
    credit: '1,500',
    debit: '300',
    market: '0',
    transit: '0',
    culture: '0',
    pension: '300',
    irp: '0',
    homeless: false,
    monthly: '0',
    months: '12',
    paid: '0'
  };

  var state = {
    dependents: DEFAULTS.dependents,
    children: DEFAULTS.children,
    childrenCard: DEFAULTS.childrenCard,
    homeless: DEFAULTS.homeless
  };
  var lastResult = null;
  var raf = 0;
  var firstRender = true;

  /* ---------- 입력 도우미 ---------- */
  function digits(el) {
    return (el.value || '').replace(/[^\d]/g, '');
  }

  function toWon(el, fallback) {
    var d = digits(el);
    if (d === '') return fallback || 0;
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
    var digitsBefore = raw.slice(0, caret).replace(/[^\d]/g, '').length;
    var d = raw.replace(/[^\d]/g, '').replace(/^0+(?=\d)/, '').slice(0, 9);
    var next = d === '' ? '' : Number(d).toLocaleString('ko-KR');
    el.value = next;
    if (hadMinus) warnNegative(next);
    if (document.activeElement === el) {
      var seen = 0;
      var pos = next.length;
      for (var i = 0; i < next.length; i++) {
        if (/\d/.test(next[i])) seen++;
        if (seen === digitsBefore) { pos = i + 1; break; }
      }
      try { el.setSelectionRange(pos, pos); } catch (e) { /* ignore */ }
    }
  }

  function readInput() {
    return {
      gross: toWon($('gross')),
      withheld: digits($('withheld')) === '' ? 0 : toWon($('withheld')),
      withheldMode: digits($('withheld')) === '' ? 'auto' : 'manual',
      dependents: state.dependents,
      children: state.children,
      childrenCard: state.childrenCard,
      credit: toWon($('credit')),
      debit: toWon($('debit')),
      market: toWon($('market')),
      transit: toWon($('transit')),
      culture: toWon($('culture')),
      pension: toWon($('pension')),
      irp: toWon($('irp')),
      homeless: state.homeless,
      monthly: toWon($('monthly')),
      months: Math.max(0, Math.min(12, Number(digits($('months')) || 0))),
      paid: toWon($('paid'))
    };
  }

  /* ---------- 연금·카드 시나리오 ---------- */
  function addPension(input, add) {
    var p = Number(input.pension) || 0;
    var i = Number(input.irp) || 0;
    var pBase = Math.min(p, C.PENSION.savingsCap);
    var pRoom = Math.max(0, C.PENSION.savingsCap - pBase);
    var addP = Math.min(add, pRoom);
    var base = pBase + Math.min(i, Math.max(0, C.PENSION.totalCap - pBase));
    var iRoom = Math.max(0, C.PENSION.totalCap - base);
    var addI = Math.min(add - addP, iRoom);
    return { pension: p + addP, irp: i + addI, added: Math.round(addP + addI) };
  }

  function moveToDebit(input, move) {
    var m = Math.max(0, Math.min(move, input.credit));
    return { credit: input.credit - m, debit: input.debit + m };
  }

  function maxCardMove(input, result) {
    var minUse = result.card.minUse;
    var head = Math.max(0, input.credit - minUse);
    var need = Math.max(0, result.card.baseLimit - result.card.amount);
    var maxByNeed = need / C.CARD.creditRate;
    return Math.floor(Math.min(head, maxByNeed) / 10000) * 10000;
  }

  function evaluateWith(input, patch) {
    var merged = {};
    for (var k in input) if (Object.prototype.hasOwnProperty.call(input, k)) merged[k] = input[k];
    for (var p in patch) if (Object.prototype.hasOwnProperty.call(patch, p)) merged[p] = patch[p];
    return C.evaluate(merged);
  }

  /* ---------- 화면 갱신 ---------- */
  function render() {
    lastResult = null;
    var input = readInput();
    var r = C.evaluate(input);
    lastResult = { input: input, result: r };

    /* 히어로 */
    var refund = r.refundTotal;
    var hero = $('hero');
    hero.classList.toggle('is-pay', refund < 0);
    hero.classList.toggle('is-zero', refund === 0);
    $('heroLabel').textContent = refund > 0 ? '예상 환급액' : refund < 0 ? '예상 추가 납부액' : '환급·추가 납부 없음';
    $('heroAmount').innerHTML = fmt(Math.abs(refund)) + '<span>원</span>';
    $('heroSub').textContent =
      '지방소득세 포함 · 결정세액 ' + won(r.determinedTax) + '';
    $('statDetermined').textContent = won(r.determinedTax);
    $('statWithheld').textContent = won(r.withheld);
    $('statRate').textContent = pct(r.effectiveRate);

    var note;
    if (r.withheldEstimated) {
      note = '기납부세액은 카드·연금·월세 공제 없이 원천징수된 것으로 보고 추정했습니다. 급여명세서의 소득세 합계를 넣으면 더 정확합니다.';
    } else {
      note = '입력한 기납부세액 ' + won(r.withheld) + ' 기준입니다. 지방소득세는 소득세의 10%로 계산했습니다.';
    }
    if (r.calculatedTax === 0) {
      note = '과세표준이 0원이라 낼 소득세가 없습니다. 이 경우 카드·연금 공제를 더 채워도 환급은 늘지 않습니다.';
    }
    $('heroNote').textContent = note;

    /* 브래킷 */
    $('bracketNote').textContent = r.gross > 0
      ? '과세표준 ' + man(r.taxBase) + ' · ' + pct(r.marginalRate) + ' 구간'
      : '';

    /* 카드 상태 */
    var cs = $('cardStatus');
    cs.classList.remove('is-warn');
    if (r.card.usage === 0) {
      cs.textContent = '카드 사용액을 넣으면 25% 문턱과 남은 한도를 계산합니다.';
    } else if (r.card.thresholdShort > 0) {
      cs.classList.add('is-warn');
      cs.textContent = '25% 문턱(총급여의 25% = ' + man(r.card.minUse) + ')까지 ' + won(r.card.thresholdShort) + ' 남았습니다. 지금은 소득공제 0원.';
    } else {
      cs.textContent = '문턱 넘음 · 소득공제 ' + won(r.card.amount) + ' · 기본 한도 ' + man(r.card.baseLimit) + ' 중 ' + man(r.card.baseAmount) + ' 사용';
    }
    if (input.culture > 0 && r.gross > C.CARD.cultureGrossCap) {
      cs.textContent += ' 문화체육 사용액은 총급여 7,000만 원을 넘어 신용카드 15%로 합쳐 계산했습니다.';
    }

    renderTable(r);
    renderPlan(input, r);
    renderDays();
    onScroll();
  }

  /* ---------- 계산 과정 표 ---------- */
  function row(label, note, value, cls, sign) {
    var tr = document.createElement('tr');
    if (cls) tr.className = cls;
    var th = document.createElement('th');
    th.innerHTML = label + (note ? '<span class="tnote">' + note + '</span>' : '');
    var td = document.createElement('td');
    if (value === null) {
      th.colSpan = 2;
      tr.appendChild(th);
      return tr;
    }
    if (sign === 'minus') {
      td.className = 'minus';
      td.textContent = '−' + fmt(Math.abs(value));
    } else if (sign === 'pos') {
      td.className = 'pos';
      td.textContent = '+' + fmt(Math.abs(value));
    } else if (sign === 'neg') {
      td.className = 'neg';
      td.textContent = '−' + fmt(Math.abs(value));
    } else {
      td.textContent = fmt(value);
    }
    tr.appendChild(th);
    tr.appendChild(td);
    return tr;
  }

  function renderTable(r) {
    var body = $('calcBody');
    var frag = document.createDocumentFragment();

    frag.appendChild(row('총급여', '비과세 제외', r.gross));
    frag.appendChild(row('근로소득공제', '총급여 구간별 자동 공제', r.earnedDeduction, '', 'minus'));
    frag.appendChild(row('근로소득금액', '', r.earnedIncome, 'total'));

    frag.appendChild(row('소득공제', '', null, 'sec'));

    frag.appendChild(row('인적공제', r.dependents + '명 × 150만 원', r.personal, '', 'minus'));
    frag.appendChild(row('국민연금', '근로자 부담 4.75%', r.social.pension, '', 'minus'));
    frag.appendChild(row('건강·장기요양·고용보험', '', r.social.health + r.social.ltc + r.social.employment, '', 'minus'));
    frag.appendChild(row('신용카드 등', '기본 한도 ' + man(r.card.baseLimit) + ' 중 ' + man(r.card.amount), r.card.amount, '', 'minus'));
    if (r.savings.amount > 0) {
      frag.appendChild(row('주택청약저축', '납입액의 40%', r.savings.amount, '', 'minus'));
    }
    frag.appendChild(row('소득공제 합계', '', r.incomeDeductions, 'total', 'minus'));

    frag.appendChild(row('과세표준', '근로소득금액 − 소득공제', r.taxBase, 'final'));

    frag.appendChild(row('세금', '', null, 'sec'));
    frag.appendChild(row('산출세액', '과세표준 × 세율 − 누진공제', r.calculatedTax));
    frag.appendChild(row('근로소득세액공제', '한도 ' + man(r.wageLimit), r.wageCredit, '', 'minus'));
    if (r.pensionCredit > 0) {
      frag.appendChild(row('연금계좌 세액공제', man(r.pensionBase) + ' × ' + pct(r.pensionRate), r.pensionCredit, '', 'minus'));
    }
    if (r.rent.amount > 0) {
      frag.appendChild(row('월세 세액공제', '월세 ' + man(r.rent.target) + ' × ' + pct(r.rent.rate), r.rent.amount, '', 'minus'));
    }
    if (r.childCredit > 0) {
      frag.appendChild(row('자녀세액공제', r.children + '명', r.childCredit, '', 'minus'));
    }
    if (r.standardCredit > 0) {
      frag.appendChild(row('표준세액공제', '특별세액공제를 받지 않을 때', r.standardCredit, '', 'minus'));
    }
    frag.appendChild(row('결정세액', '국세', r.determinedTax, 'total'));
    frag.appendChild(row('지방소득세', '결정세액의 10%', r.localDetermined, '', 'minus'));
    frag.appendChild(row('낼 세금 합계', '', r.determinedTax + r.localDetermined, 'final'));

    frag.appendChild(row('정산', '', null, 'sec'));
    frag.appendChild(row('기납부세액', r.withheldEstimated ? '자동 추정' : '입력값', r.withheld));
    var diff = r.refundTotal;
    frag.appendChild(
      row(
        diff > 0 ? '돌려받을 세금' : diff < 0 ? '더 낼 세금' : '정산 차액',
        '지방소득세 포함',
        diff,
        'final',
        diff > 0 ? 'pos' : diff < 0 ? 'neg' : ''
      )
    );

    body.textContent = '';
    body.appendChild(frag);
  }

  /* ---------- 12월 절세 시뮬레이션 ---------- */
  function renderPlan(input, r) {
    var pensionMax = Math.floor(r.pensionRoom / 10000) * 10000;
    var cardMax = maxCardMove(input, r);

    var pRange = $('pensionRange');
    var cRange = $('cardRange');
    pRange.max = String(Math.max(0, pensionMax / 10000));
    cRange.max = String(Math.max(0, cardMax / 10000));
    if (Number(pRange.value) > Number(pRange.max)) pRange.value = pRange.max;
    if (Number(cRange.value) > Number(cRange.max)) cRange.value = cRange.max;

    var combinedP = addPension(input, pensionMax);
    var moved = moveToDebit(input, cardMax);
    var best = C.evaluate(Object.assign({}, input, moved, { pension: combinedP.pension, irp: combinedP.irp }));
    var gain = best.refundTotal - r.refundTotal;

    var noLever = pensionMax === 0 && cardMax === 0;
    document.querySelector('.levers').hidden = noLever;
    document.querySelector('.plan-total').hidden = noLever;
    document.querySelector('.chart-fig').hidden = noLever;

    var lead = $('planLead');
    if (r.gross <= 0) {
      lead.innerHTML = '총급여를 입력하면 12월에 채울 금액과 늘어나는 환급을 계산합니다.';
    } else if (gain > 0) {
      if (combinedP.added > 0 && cardMax > 0) {
        lead.innerHTML = '연금저축·IRP에 <b>' + man(combinedP.added) + '</b>을 넣고, 신용카드 결제 <b>' + man(cardMax) + '</b>을 체크카드로 바꾸면 환급이 <b>+' + won(gain) + '</b> 늘어 <b>' + won(best.refundTotal) + '</b>이 됩니다.';
      } else if (combinedP.added > 0) {
        lead.innerHTML = '연금저축·IRP에 <b>' + man(combinedP.added) + '</b>을 더 넣으면 환급이 <b>+' + won(gain) + '</b> 늘어 <b>' + won(best.refundTotal) + '</b>이 됩니다.';
      } else {
        lead.innerHTML = '신용카드 결제 <b>' + man(cardMax) + '</b>을 체크카드로 바꾸면 환급이 <b>+' + won(gain) + '</b> 늘어 <b>' + won(best.refundTotal) + '</b>이 됩니다.';
      }
    } else if (r.calculatedTax === 0) {
      lead.innerHTML = '낼 소득세가 없어 추가 납입·전환으로 늘어나는 환급이 없습니다.';
    } else if (pensionMax === 0 && cardMax === 0) {
      lead.innerHTML = r.card.thresholdShort > 0
        ? '연금계좌 한도를 모두 채웠고, 카드 사용액이 25% 문턱에 못 미쳐 카드 소득공제는 0원입니다.'
        : '연금계좌 한도를 모두 채웠고, 카드 소득공제도 한도에 닿아 더 늘릴 여지가 없습니다.';
    } else {
      lead.innerHTML = '지금은 추가 납입·전환으로 늘어나는 환급이 없습니다. 카드 문턱을 이미 넘겼거나 공제 한도에 닿았기 때문입니다.';
    }

    if (firstRender) {
      $('pensionRange').value = $('pensionRange').max;
      $('cardRange').value = $('cardRange').max;
      firstRender = false;
    }
    updateLever(input, r, 'pension');
    updateLever(input, r, 'card');
    updateCombined(input, r);
    drawChart(input, r, pensionMax, cardMax);
    renderActions(input, r, pensionMax, cardMax);
  }

  function updateLever(input, r, kind) {
    if (kind === 'pension') {
      var val = Number($('pensionRange').value) * 10000;
      var p = addPension(input, val);
      var next = C.evaluate(Object.assign({}, input, { pension: p.pension, irp: p.irp }));
      var gain = next.refundTotal - r.refundTotal;
      $('pensionRangeOut').textContent = man(val) + (val === 0 ? '' : ' 추가');
      var el = $('pensionGain');
      el.textContent = '환급 ' + (gain > 0 ? '+' : '') + won(gain);
      el.classList.toggle('is-off', gain <= 0);
    } else {
      var v = Number($('cardRange').value) * 10000;
      var m = moveToDebit(input, v);
      var nx = C.evaluate(Object.assign({}, input, m));
      var g = nx.refundTotal - r.refundTotal;
      $('cardRangeOut').textContent = man(v) + (v === 0 ? '' : ' 전환');
      var e2 = $('cardGain');
      e2.textContent = '환급 ' + (g > 0 ? '+' : '') + won(g);
      e2.classList.toggle('is-off', g <= 0);
    }
  }

  function updateCombined(input, r) {
    var pv = Number($('pensionRange').value) * 10000;
    var cv = Number($('cardRange').value) * 10000;
    var p = addPension(input, pv);
    var m = moveToDebit(input, cv);
    var next = C.evaluate(Object.assign({}, input, m, { pension: p.pension, irp: p.irp }));
    var gain = next.refundTotal - r.refundTotal;
    $('planTotal').textContent = (gain > 0 ? '+' : '') + won(gain);
    $('planTotalSub').textContent = '예상 환급 ' + won(next.refundTotal);
  }

  /* ---------- 차트 ---------- */
  function drawChart(input, r, pensionMax, cardMax) {
    var svg = $('chart');
    var rectW = svg.getBoundingClientRect().width || 720;
    var W = Math.round(Math.max(320, Math.min(760, rectW)));
    var narrow = W < 520;
    var H = narrow ? 250 : 300;
    var L = narrow ? 46 : 64, R = 14, T = 34, B = narrow ? 26 : 34;
    var plotW = W - L - R;
    var plotH = H - T - B;

    var xMax = Math.max(pensionMax, cardMax, 1000000);
    var series = [];

    var pSteps = 8;
    var pPts = [];
    for (var i = 0; i <= pSteps; i++) {
      var amt = Math.round((pensionMax * i) / pSteps);
      var p = addPension(input, amt);
      var g = C.evaluate(Object.assign({}, input, { pension: p.pension, irp: p.irp })).refundTotal - r.refundTotal;
      pPts.push({ x: amt, y: Math.max(0, g) });
    }
    series.push({ name: '연금저축·IRP', color: '#3182f6', pts: pPts });

    var cPts = [];
    for (var j = 0; j <= pSteps; j++) {
      var mAmt = Math.round((cardMax * j) / pSteps);
      var mv = moveToDebit(input, mAmt);
      var gg = C.evaluate(Object.assign({}, input, mv)).refundTotal - r.refundTotal;
      cPts.push({ x: mAmt, y: Math.max(0, gg) });
    }
    series.push({ name: '체크카드 전환', color: '#0f8a5f', pts: cPts });

    var yMax = 0;
    series.forEach(function (s) { s.pts.forEach(function (p) { if (p.y > yMax) yMax = p.y; }); });
    if (yMax <= 0) yMax = 100000;
    var nice = Math.ceil(yMax / 200000) * 200000;

    var x = function (v) { return L + (v / xMax) * plotW; };
    var y = function (v) { return T + plotH - (v / nice) * plotH; };

    var out = [];
    out.push('<rect x="0" y="0" width="' + W + '" height="' + H + '" fill="none"/>');

    /* 가로 눈금 */
    for (var k = 0; k <= 4; k++) {
      var yy = T + (plotH * k) / 4;
      var val = (nice * (4 - k)) / 4;
      out.push('<line x1="' + L + '" y1="' + yy + '" x2="' + (W - R) + '" y2="' + yy + '" stroke="#eef0f3" stroke-width="1"/>');
      out.push('<text x="' + (L - 8) + '" y="' + (yy + 4) + '" text-anchor="end" font-size="11" fill="#8b95a1">' + labelWon(val) + '</text>');
    }

    /* x축 눈금 */
    [0, xMax / 2, xMax].forEach(function (v) {
      out.push('<text x="' + x(v) + '" y="' + (H - 10) + '" text-anchor="middle" font-size="11" fill="#8b95a1">' + Math.round(v / 10000) + '만</text>');
    });

    /* 범례 */
    out.push('<circle cx="' + L + '" cy="16" r="4" fill="#3182f6"/><text x="' + (L + 9) + '" y="20" font-size="11.5" fill="#4e5968">연금저축·IRP</text>');
    out.push('<circle cx="' + (L + 108) + '" cy="16" r="4" fill="#0f8a5f"/><text x="' + (L + 117) + '" y="20" font-size="11.5" fill="#4e5968">체크카드 전환</text>');

    series.forEach(function (s) {
      if (s.pts.length === 0) return;
      var d = s.pts.map(function (p, idx) { return (idx === 0 ? 'M' : 'L') + x(p.x).toFixed(1) + ' ' + y(p.y).toFixed(1); }).join(' ');
      out.push('<path d="' + d + '" fill="none" stroke="' + s.color + '" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>');
      var last = s.pts[s.pts.length - 1];
      if (last.y > 0) {
        out.push('<circle cx="' + x(last.x).toFixed(1) + '" cy="' + y(last.y).toFixed(1) + '" r="3.5" fill="' + s.color + '"/>');
        out.push('<text x="' + (x(last.x) - 4).toFixed(1) + '" y="' + (y(last.y) - 8).toFixed(1) + '" text-anchor="end" font-size="11" font-weight="700" fill="' + s.color + '">+' + labelWon(last.y) + '</text>');
      }
    });

    if (yMax === 100000 && series.every(function (s) { return s.pts.every(function (p) { return p.y === 0; }); })) {
      out.push('<text x="' + (L + plotW / 2) + '" y="' + (T + plotH / 2) + '" text-anchor="middle" font-size="12" fill="#8b95a1">늘어나는 환급이 0원입니다</text>');
    }

    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    svg.innerHTML = out.join('');
    svg.setAttribute('aria-label',
      '추가 금액에 따른 환급 증가 그래프. 연금저축 최대 ' + man(pensionMax) + ', 체크카드 전환 최대 ' + man(cardMax) + '.');
    $('chartCaption').textContent =
      '가로축은 12월에 더 채우는 금액, 세로축은 늘어나는 환급액입니다. 연금계좌는 원당 15%(총급여 5,500만 원 초과는 12%)가 세액공제되고, 카드 전환은 원당 15%가 소득공제로 바뀝니다.';
  }

  function labelWon(v) {
    if (v >= 10000000) return (v / 10000000).toFixed(1).replace('.0', '') + '천만';
    if (v >= 10000) return Math.round(v / 10000) + '만';
    return String(Math.round(v));
  }

  /* ---------- 할 일 목록 ---------- */
  function renderActions(input, r, pensionMax, cardMax) {
    var list = $('actions');
    if (r.gross <= 0) { list.textContent = ''; return; }
    var items = [];

    if (pensionMax > 0) {
      var p = addPension(input, pensionMax);
      var gain = C.evaluate(Object.assign({}, input, { pension: p.pension, irp: p.irp })).refundTotal - r.refundTotal;
      items.push({
        tone: gain > 0 ? 'gain' : 'info',
        badge: '연금',
        title: gain > 0 ? '연금저축·IRP ' + man(pensionMax) + ' 더 넣기' : '연금계좌 한도 ' + man(pensionMax) + ' 남음',
        desc: gain > 0
          ? '납입액의 ' + pct(r.pensionRate) + '(지방세 포함 ' + pct(r.pensionRate * 1.1) + ')가 세금에서 빠집니다. 12월 31일 납입분까지 인정.'
          : '낼 세금이 없거나 이미 세액공제 한도에 닿아 환급은 늘지 않습니다.',
        amount: gain
      });
    } else if (r.pensionBase > 0) {
      items.push({
        tone: 'info',
        badge: '완료',
        title: '연금계좌 한도를 모두 채웠습니다',
        desc: '연금저축 600만 + IRP 300만 원 한도. 한도는 내년에 새로 생깁니다.',
        amount: 0
      });
    }

    if (cardMax > 0) {
      var moved = moveToDebit(input, cardMax);
      var cg = C.evaluate(Object.assign({}, input, moved)).refundTotal - r.refundTotal;
      items.push({
        tone: cg > 0 ? 'gain' : 'info',
        badge: '카드',
        title: '신용카드 결제 ' + man(cardMax) + '을 체크카드로',
        desc: '이미 문턱을 넘긴 신용카드분을 30% 공제 결제로 옮깁니다. 새로 쓰는 돈이 아니라 바꾸는 결제만 계산했습니다.',
        amount: cg
      });
    } else if (r.card.thresholdShort > 0) {
      items.push({
        tone: 'warn',
        badge: '문턱',
        title: '카드 문턱까지 ' + won(r.card.thresholdShort),
        desc: '25%를 못 넘으면 카드 소득공제는 0원입니다. 문턱을 넘기 위해 일부러 쓰는 것은 권하지 않습니다.',
        amount: 0
      });
    } else if (r.card.amount >= r.card.baseLimit && r.card.baseLimit > 0) {
      items.push({
        tone: 'info',
        badge: '완료',
        title: '카드 소득공제 한도를 채웠습니다',
        desc: '기본 한도 ' + man(r.card.baseLimit) + '. 결제 수단을 바꿔도 공제는 늘지 않습니다.',
        amount: 0
      });
    }

    if (r.savings.eligible && r.savings.room > 0) {
      var paid = input.paid + r.savings.room;
      var sg = C.evaluate(Object.assign({}, input, { paid: paid })).refundTotal - r.refundTotal;
      items.push({
        tone: sg > 0 ? 'gain' : 'info',
        badge: '청약',
        title: '청약저축 ' + man(r.savings.room) + ' 더 넣기',
        desc: '납입액의 40% 소득공제(연 300만 원 한도). 무주택 확인서를 은행에 제출해야 반영됩니다.',
        amount: sg
      });
    }

    if (!r.rent.eligible) {
      if (!state.homeless && r.gross > 0) {
        items.push({
          tone: 'info',
          badge: '월세',
          title: '무주택 세대주만 월세 세액공제 대상',
          desc: '12월 31일 기준 무주택 세대주이고 계약서 주소와 주민등록 주소가 같아야 합니다.',
          amount: 0
        });
      } else if (r.gross > C.RENT.grossCap) {
        items.push({
          tone: 'warn',
          badge: '월세',
          title: '총급여 8,000만 원 초과로 월세 공제 대상 아님',
          desc: '총급여는 비과세를 뺀 금액입니다. 원천징수영수증으로 확인하세요.',
          amount: 0
        });
      }
    } else if (r.rent.overCap > 0) {
      items.push({
        tone: 'info',
        badge: '월세',
        title: '월세 ' + man(r.rent.overCap) + '은 공제 한도 초과',
        desc: '공제 대상 월세는 연 1,000만 원까지입니다.',
        amount: 0
      });
    }

    if (r.gross > 0 && r.gross <= 55000000 && r.gross > 52000000) {
      items.push({
        tone: 'warn',
        badge: '경계',
        title: '총급여 5,500만 원 경계에 있습니다',
        desc: '넘으면 연금계좌 공제율이 15%에서 12%, 월세 공제율이 17%에서 15%로 내려갑니다.',
        amount: 0
      });
    }

    items.sort(function (a, b) { return b.amount - a.amount; });

    list.textContent = '';
    items.slice(0, 4).forEach(function (it) {
      var li = document.createElement('li');
      if (it.tone !== 'gain') li.className = it.tone;
      var badge = document.createElement('span');
      badge.className = 'badge';
      badge.textContent = it.badge;
      var txt = document.createElement('span');
      txt.className = 'txt';
      var strong = document.createElement('strong');
      strong.textContent = it.title;
      var span = document.createElement('span');
      span.textContent = it.desc;
      txt.appendChild(strong);
      txt.appendChild(span);
      var amt = document.createElement('span');
      amt.className = 'amt';
      amt.textContent = it.amount > 0 ? '+' + won(it.amount) : '';
      li.appendChild(badge);
      li.appendChild(txt);
      if (it.amount > 0) li.appendChild(amt);
      list.appendChild(li);
    });
  }

  function renderDays() {
    var now = new Date();
    var end = new Date(now.getFullYear(), 11, 31, 23, 59, 59);
    var days = Math.ceil((end - now) / 86400000);
    var el = $('daysLeft');
    if (now.getFullYear() === C.YEAR && days >= 0) {
      el.textContent = '12월 31일까지 ' + days + '일';
    } else {
      el.textContent = '';
    }
  }

  /* ---------- 이벤트 ---------- */
  function schedule() {
    if (raf) return;
    raf = requestAnimationFrame(function () {
      raf = 0;
      render();
    });
  }

  function syncEmpty(el) {
    var box = el.closest('.fbox');
    if (box) box.classList.toggle('is-empty', el.value === '');
  }

  function bindMoney() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-money]'), function (el) {
      syncEmpty(el);
      el.addEventListener('input', function () { formatMoney(el); syncEmpty(el); schedule(); });
      el.addEventListener('blur', function () { syncEmpty(el); });
      el.addEventListener('focus', function () { el.select && el.select(); });
    });
    Array.prototype.forEach.call(document.querySelectorAll('#months'), function (el) {
      el.addEventListener('input', function () {
        var d = digits(el).replace(/^0+(?=\d)/, '').slice(0, 2);
        el.value = d;
        schedule();
      });
    });
  }

  function setStepper(name, value) {
    var min = 1, max = 10;
    if (name === 'children' || name === 'childrenCard') { min = 0; max = Math.min(5, state.dependents - 1); }
    state[name] = Math.max(min, Math.min(max, value));
    if (name === 'dependents') {
      ['children','childrenCard'].forEach(function (k) {
        if (state[k] > state.dependents - 1) { state[k] = Math.max(0, state.dependents - 1); $(k).textContent = state[k]; }
      });
    }
    if (name === 'childrenCard' && state.children > state.childrenCard) {
      state.children = state.childrenCard; $('children').textContent = state.children;
    }
    if (name === 'children' && state.children > state.childrenCard) {
      state.childrenCard = state.children; $('childrenCard').textContent = state.childrenCard;
    }
    $(name).textContent = state[name];
  }

  function bindSteppers() {
    Array.prototype.forEach.call(document.querySelectorAll('.step'), function (btn) {
      btn.addEventListener('click', function () {
        var name = btn.getAttribute('data-step');
        var dir = Number(btn.getAttribute('data-dir'));
        setStepper(name, state[name] + dir);
        schedule();
      });
    });
  }

  function bindSegment() {
    var seg = document.querySelector('[data-segment="homeless"]');
    if (!seg) return;
    Array.prototype.forEach.call(seg.querySelectorAll('button'), function (btn) {
      btn.addEventListener('click', function () {
        state.homeless = btn.getAttribute('data-val') === 'true';
        Array.prototype.forEach.call(seg.querySelectorAll('button'), function (b) {
          b.setAttribute('aria-pressed', String(b === btn));
        });
        schedule();
      });
    });
  }

  function bindRanges() {
    ['pensionRange', 'cardRange'].forEach(function (id) {
      $(id).addEventListener('input', function () {
        if (!lastResult) return;
        updateLever(lastResult.input, lastResult.result, id === 'pensionRange' ? 'pension' : 'card');
        updateCombined(lastResult.input, lastResult.result);
      });
    });
  }

  function reset() {
    $('gross').value = DEFAULTS.gross;
    $('withheld').value = DEFAULTS.withheld;
    syncEmpty($('withheld'));
    $('credit').value = DEFAULTS.credit;
    $('debit').value = DEFAULTS.debit;
    $('market').value = DEFAULTS.market;
    $('transit').value = DEFAULTS.transit;
    $('culture').value = DEFAULTS.culture;
    $('pension').value = DEFAULTS.pension;
    $('irp').value = DEFAULTS.irp;
    $('monthly').value = DEFAULTS.monthly;
    $('months').value = DEFAULTS.months;
    $('paid').value = DEFAULTS.paid;
    state.dependents = DEFAULTS.dependents;
    state.children = DEFAULTS.children;
    state.childrenCard = DEFAULTS.childrenCard;
    state.homeless = DEFAULTS.homeless;
    $('dependents').textContent = '1';
    $('children').textContent = '0';
    $('childrenCard').textContent = '0';
    var seg = document.querySelector('[data-segment="homeless"]');
    if (seg) {
      Array.prototype.forEach.call(seg.querySelectorAll('button'), function (b) {
        b.setAttribute('aria-pressed', String(b.getAttribute('data-val') === 'false'));
      });
    }
    firstRender = true;
    render();
  }

  function onScroll() {
    if (!lastResult) return;
    var hero = $('hero');
    var stuck = window.innerWidth <= 760 && hero.getBoundingClientRect().top <= 59;
    hero.classList.toggle('is-stuck', stuck);
  }
  window.addEventListener('scroll', onScroll, { passive: true });

  var resizeTimer = 0;
  window.addEventListener('resize', function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () { if (lastResult) render(); }, 180);
  });

  document.addEventListener('DOMContentLoaded', function () {
    bindMoney();
    bindSteppers();
    bindSegment();
    bindRanges();
    $('resetBtn').addEventListener('click', reset);
    var seg = document.querySelector('[data-segment="homeless"]');
    if (seg) {
      Array.prototype.forEach.call(seg.querySelectorAll('button'), function (b) {
        b.setAttribute('aria-pressed', String(b.getAttribute('data-val') === 'false'));
      });
    }
    render();
  });
})();
