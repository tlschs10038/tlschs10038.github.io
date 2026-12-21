/* 날짜 계산기 — 화면 연결 (만 나이 · D-day · 영업일)
   값은 어디에도 저장·전송하지 않는다. 모든 계산은 core.js(DateCalcCore)가 한다. */
(function () {
  'use strict';
  var D = window.DateCalcCore;
  if (!D) return;

  var form = document.getElementById('dateForm');
  if (!form) return;

  var modeBtns = Array.prototype.slice.call(form.querySelectorAll('[data-mode]'));
  var groups = Array.prototype.slice.call(form.querySelectorAll('[data-group]'));
  var dirBtns = Array.prototype.slice.call(form.querySelectorAll('[data-dir]'));

  var sumLabel = document.getElementById('sumLabel');
  var sumBig = document.getElementById('sumBig');
  var sumReal = document.getElementById('sumReal');
  var sumGrid = document.getElementById('sumGrid');
  var sumNote = document.getElementById('sumNote');

  var state = { mode: 'age', dir: 'after' };

  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function todayISO() {
    var n = new Date();
    return n.getFullYear() + '-' + pad2(n.getMonth() + 1) + '-' + pad2(n.getDate());
  }
  function $(id) { return document.getElementById(id); }
  function val(id) { var el = $(id); return el ? el.value : ''; }
  function pretty(iso) {
    var d = D.parseISO(iso);
    if (!d) return iso || '—';
    return d.getUTCFullYear() + '년 ' + (d.getUTCMonth() + 1) + '월 ' + d.getUTCDate() + '일 (' + D.weekdayShort(d) + ')';
  }
  function num(n) { return Math.round(n).toLocaleString('ko-KR'); }

  function clearGrid() { while (sumGrid.firstChild) sumGrid.removeChild(sumGrid.firstChild); }
  function addCell(k, v) {
    var cell = document.createElement('div');
    var kk = document.createElement('span'); kk.className = 'k'; kk.textContent = k;
    var vv = document.createElement('span'); vv.className = 'v'; vv.textContent = v;
    cell.appendChild(kk); cell.appendChild(vv); sumGrid.appendChild(cell);
  }
  function setSummary(label, big, real, note) {
    sumLabel.textContent = label;
    sumBig.textContent = big;
    sumReal.textContent = real || '';
    sumNote.textContent = note || '';
  }

  function setDates() {
    var t = todayISO();
    if ($('refAge') && !$('refAge').value) $('refAge').value = t;
    if ($('base') && !$('base').value) $('base').value = t;
    if ($('target') && !$('target').value) {
      var d = D.addDays(D.parseISO(t), 30);
      $('target').value = D.iso(d);
    }
    if ($('bizDate') && !$('bizDate').value) $('bizDate').value = t;
  }

  function syncMode() {
    modeBtns.forEach(function (b) {
      var on = b.getAttribute('data-mode') === state.mode;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', String(on));
    });
    groups.forEach(function (g) {
      g.hidden = g.getAttribute('data-group') !== state.mode;
    });
    dirBtns.forEach(function (b) {
      var on = b.getAttribute('data-dir') === state.dir;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', String(on));
    });
    render();
  }

  function renderAge() {
    var birth = val('birth'), ref = val('refAge');
    var r = D.manAge(birth, ref);
    clearGrid();
    if (!r.valid) {
      if (r.reason === 'birth_after_ref') setSummary('만 나이', '—', '생년월일이 기준일보다 늦습니다. 날짜를 확인해 주세요.', '');
      else setSummary('만 나이', '—', '생년월일과 기준일을 모두 입력하세요.', '');
      return;
    }
    setSummary('만 나이', r.years + '세',
      r.birthISO.replace(/-/g, '.') + '생 · ' + r.refISO + ' 기준' +
      (r.isBirthdayToday ? ' · 오늘이 생일입니다' : (r.hadBirthday ? ' · 올해 생일이 지났습니다' : ' · 아직 올해 생일 전입니다')),
      '행정기본법 제7조의2(2023. 6. 28. 시행): 출생일부터 1년마다 한 살씩 더합니다.');
    addCell('연 나이', r.yearAge + '세');
    addCell('띠', r.zodiac + '띠');
    addCell('태어난 요일', r.weekday);
    addCell('다음 생일', r.nextBirthday + ' (' + D.weekdayShort(D.parseISO(r.nextBirthday)) + ')');
    addCell('생일까지', r.daysToNextBirthday === 0 ? '오늘 (D-DAY)' : 'D-' + r.daysToNextBirthday);
    addCell('태어난 지', num(r.daysLived) + '일');
  }

  function renderDiff() {
    var base = val('base'), target = val('target');
    var r = D.ddayInfo(base, target);
    clearGrid();
    if (!r.valid) {
      setSummary('D-day', '—', '기준일과 대상일을 모두 입력하세요.', '');
      return;
    }
    var real = '기준일 ' + r.baseISO + ' → 대상일 ' + r.targetISO + ' (' + r.targetWeekday + ')';
    if (r.diffDays === 0) real = r.targetISO + ' (' + r.targetWeekday + ') · 오늘이 바로 그 날입니다.';
    else if (r.diffDays < 0) real = '대상일 ' + r.targetISO + '보다 ' + (-r.diffDays) + '일 지났습니다.';
    setSummary('D-day', r.label, real,
      r.covered ? '' : '2026~2027년 밖의 공휴일은 아직 반영하지 않아 주말만 제외해 셌습니다.');
    addCell('날짜 차이', (r.diffDays >= 0 ? '' : '−') + Math.abs(r.diffDays) + '일');
    addCell('양끝 포함', r.inclusiveDays + '일');
    addCell('영업일', r.businessDays + '일');
    addCell('주말', r.weekendDays + '일');
    addCell('공휴일', r.holidayDays + '일 (평일 ' + r.weekdayHolidays + '일)');
    addCell('100일째', r.day100);
    addCell('1000일째', r.day1000);
    addCell('1주년', r.firstAnniversary);
  }

  function renderBiz() {
    var start = val('bizDate');
    var nRaw = val('bizN');
    var n = Math.round(Number(nRaw));
    clearGrid();
    if (!D.parseISO(start) || nRaw === '' || !isFinite(n) || n < 0) {
      setSummary('영업일', '—', '기준일과 영업일 수(0~1000)를 입력하세요.', '');
      return;
    }
    var signed = state.dir === 'before' ? -n : n;
    var r = D.addBusinessDays(start, signed);
    if (!r.valid) {
      setSummary('영업일', '—', r.reason === 'too_many' ? '영업일은 한 번에 1,000일까지만 계산합니다.' : '날짜를 확인해 주세요.', '');
      return;
    }
    var rd = D.parseISO(r.resultISO);
    setSummary('영업일', r.resultISO + ' (' + D.weekdayShort(rd) + ')',
      r.startISO + '에서 영업일 ' + n + '일 ' + (state.dir === 'before' ? '전' : '후') +
      (n === 0 ? ' (같은 날)' : ''),
      r.covered
        ? '주말(토·일)과 2026~2027년 관공서 공휴일을 뺐습니다.'
        : '2026~2027년 밖의 기간은 공휴일을 아직 반영하지 않아 주말만 뺐습니다.');
    addCell('결과 요일', r.weekday);
    addCell('달력일 차이', r.calendarDays + '일');
    addCell('건너뛴 주말', r.weekendsSkipped + '일');
    addCell('건너뛴 공휴일', r.holidaysSkipped + '일');
    addCell('시작일', r.startISO + ' (' + D.weekdayShort(D.parseISO(r.startISO)) + ')');
  }

  function render() {
    if (state.mode === 'age') renderAge();
    else if (state.mode === 'diff') renderDiff();
    else renderBiz();
  }

  modeBtns.forEach(function (b) {
    b.addEventListener('click', function () {
      state.mode = b.getAttribute('data-mode');
      syncMode();
    });
  });
  dirBtns.forEach(function (b) {
    b.addEventListener('click', function () {
      state.dir = b.getAttribute('data-dir');
      syncMode();
    });
  });
  form.addEventListener('input', render);
  form.addEventListener('change', render);
  form.addEventListener('submit', function (e) { e.preventDefault(); render(); });

  var resetBtn = document.getElementById('resetBtn');
  if (resetBtn) {
    resetBtn.addEventListener('click', function () {
      var t = todayISO();
      $('birth').value = '2000-10-11';
      $('refAge').value = t;
      $('base').value = t;
      $('target').value = D.iso(D.addDays(D.parseISO(t), 30));
      $('bizDate').value = t;
      $('bizN').value = '3';
      state.dir = 'after';
      syncMode();
    });
  }

  setDates();
  syncMode();
})();
