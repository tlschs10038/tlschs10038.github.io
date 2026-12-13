/* Time card — page behaviour: builds the card, keeps it in this browser,
   paints the summary, the day table and the CSV. All arithmetic lives in
   core.js. */
(function () {
  'use strict';

  var Core = window.TimeCardCore;
  var M = window.Money;
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  var KEY = 'tools.timecard.v1';
  var DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  var SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  /* ------------------------------------------------------------------ dates */

  function pad(n) { return n < 10 ? '0' + n : String(n); }

  function iso(date) {
    return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate());
  }

  function parseIso(value) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || '');
    if (!m) return null;
    var d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return isNaN(d.getTime()) ? null : d;
  }

  function mondayOf(date) {
    var d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    var back = (d.getDay() + 6) % 7;
    d.setDate(d.getDate() - back);
    return d;
  }

  function addDays(date, n) {
    var d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    d.setDate(d.getDate() + n);
    return d;
  }

  function dayLabel(date) {
    return date.getDate() + ' ' + MONTHS[date.getMonth()];
  }

  function rangeLabel(start, end) {
    if (start.getMonth() === end.getMonth()) {
      return start.getDate() + ' – ' + end.getDate() + ' ' + MONTHS[end.getMonth()] + ' ' + end.getFullYear();
    }
    return dayLabel(start) + ' – ' + dayLabel(end) + ' ' + end.getFullYear();
  }

  /* ------------------------------------------------------------------ state */

  function emptyShift() { return { start: '', end: '', breakMinutes: '' }; }

  function blankWeek() {
    return DAY_NAMES.map(function (name) {
      return { name: name, shifts: [emptyShift()] };
    });
  }

  /* A plain five-day week: 09:00 to 17:30 with half an hour off. */
  function plainWeek() {
    return DAY_NAMES.map(function (name, i) {
      var workday = i < 5;
      return {
        name: name,
        shifts: [{ start: workday ? '09:00' : '', end: workday ? '17:30' : '', breakMinutes: workday ? '30' : '' }]
      };
    });
  }

  /* A week that exercises the tool: a split shift on Thursday, a Saturday
     morning, and five hours of overtime. */
  function sampleWeek() {
    var rows = [
      ['08:00', '16:30', '30'],
      ['08:00', '16:30', '30'],
      ['08:00', '16:30', '30'],
      null,
      ['08:00', '16:30', '30'],
      ['09:00', '14:00', '30'],
      ['', '', '']
    ];
    return DAY_NAMES.map(function (name, i) {
      var row = rows[i];
      if (i === 3) {
        return {
          name: name,
          shifts: [
            { start: '07:00', end: '11:00', breakMinutes: '0' },
            { start: '12:00', end: '16:30', breakMinutes: '0' }
          ]
        };
      }
      return { name: name, shifts: [{ start: row[0], end: row[1], breakMinutes: row[2] }] };
    });
  }

  function shorterWeek() {
    return DAY_NAMES.map(function (name, i) {
      var workday = i < 4;
      return {
        name: name,
        shifts: [{ start: workday ? '08:00' : '', end: workday ? '16:30' : '', breakMinutes: workday ? '30' : '' }]
      };
    });
  }

  var state = {
    period: 'week',
    weekStart: iso(mondayOf(new Date())),
    rate: '18.50',
    currency: 'USD',
    otRule: 'weekly',
    dailyThreshold: '8',
    weeklyThreshold: '40',
    overtimeMultiplier: '1.5',
    rounding: '0',
    weeks: [plainWeek(), blankWeek()]
  };

  var dayEls = [];
  var toastTimer = null;
  var saveOk = true;

  /* ------------------------------------------------------------- storage */

  function serialize() {
    return {
      period: state.period,
      weekStart: state.weekStart,
      rate: state.rate,
      currency: state.currency,
      otRule: state.otRule,
      dailyThreshold: state.dailyThreshold,
      weeklyThreshold: state.weeklyThreshold,
      overtimeMultiplier: state.overtimeMultiplier,
      rounding: state.rounding,
      weeks: state.weeks.map(function (week) {
        return week.map(function (day) {
          return { shifts: day.shifts.map(function (s) {
            return { start: s.start || '', end: s.end || '', breakMinutes: s.breakMinutes || '' };
          }) };
        });
      })
    };
  }

  function save() {
    var note = $('#saveNote');
    try {
      localStorage.setItem(KEY, JSON.stringify(serialize()));
      if (note) note.textContent = 'Saved in this browser at ' + new Date().toTimeString().slice(0, 5) + '. Nothing is sent anywhere.';
    } catch (e) {
      saveOk = false;
      if (note) note.textContent = 'This browser will not let the page keep a copy, so the card lasts until you close the tab.';
    }
  }

  function restore() {
    var raw = null;
    try { raw = localStorage.getItem(KEY); } catch (e) { saveOk = false; return false; }
    if (!raw) return false;
    var data;
    try { data = JSON.parse(raw); } catch (e) { return false; }
    if (!data || !Array.isArray(data.weeks)) return false;

    ['period', 'weekStart', 'rate', 'currency', 'otRule', 'dailyThreshold', 'weeklyThreshold', 'overtimeMultiplier', 'rounding'].forEach(function (k) {
      if (typeof data[k] === 'string' && data[k] !== '') state[k] = data[k];
    });
    if (state.period !== 'biweek') state.period = 'week';
    if (['weekly', 'daily', 'both'].indexOf(state.otRule) === -1) state.otRule = 'weekly';
    ['0', '5', '6', '15'].indexOf(state.rounding) === -1 && (state.rounding = '0');

    var weeks = [];
    for (var w = 0; w < 2; w++) {
      var src = data.weeks[w];
      var week = blankWeek();
      if (Array.isArray(src)) {
        for (var d = 0; d < 7; d++) {
          var day = src[d];
          if (day && Array.isArray(day.shifts) && day.shifts.length) {
            week[d].shifts = day.shifts.slice(0, 4).map(function (s) {
              return {
                start: typeof s.start === 'string' ? s.start : '',
                end: typeof s.end === 'string' ? s.end : '',
                breakMinutes: typeof s.breakMinutes === 'string' ? s.breakMinutes : ''
              };
            });
            if (!week[d].shifts.length) week[d].shifts = [emptyShift()];
          }
        }
      }
      weeks.push(week);
    }
    state.weeks = weeks;
    return true;
  }

  /* --------------------------------------------------------------- pieces */

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function money(value, digits) {
    if (!isFinite(value)) return (M.SYMBOLS[state.currency] || '$') + '—';
    var d = typeof digits === 'number' ? digits : (state.currency === 'KRW' || state.currency === 'JPY' ? 0 : 2);
    return M.fmt(value, state.currency, d);
  }

  function set(selector, text) {
    var node = $(selector);
    if (node) node.textContent = text;
  }

  function toast(message) {
    var t = $('#toast');
    if (!t) return;
    t.textContent = message;
    t.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('is-on'); }, 2400);
  }

  /* ---------------------------------------------------------- entry card */

  function renderEntries() {
    var wrap = $('#weekWrap');
    if (!wrap) return;
    wrap.textContent = '';
    dayEls = [];

    var startDate = parseIso(state.weekStart);
    var weeks = state.period === 'biweek' ? 2 : 1;

    for (var w = 0; w < weeks; w++) {
      var block = el('section', 'tc-week');
      var head = el('div', 'tc-week-head');
      var name = el('span', 'tc-week-name', weeks === 2 ? 'Week ' + (w + 1) : 'This week');
      var range = el('span', 'tc-week-range', startDate ? rangeLabel(addDays(startDate, w * 7), addDays(startDate, w * 7 + 6)) : '');
      head.appendChild(name);
      head.appendChild(range);
      block.appendChild(head);
      dayEls[w] = [];

      for (var d = 0; d < 7; d++) {
        var day = state.weeks[w][d];
        var row = el('div', 'tc-day');
        var rowHead = el('div', 'tc-day-head');
        rowHead.appendChild(el('span', 'tc-day-name', SHORT[d] + (weeks === 2 ? '' : '')));
        var date = startDate ? addDays(startDate, w * 7 + d) : null;
        rowHead.appendChild(el('span', 'tc-day-date', date ? dayLabel(date) : ''));
        row.appendChild(rowHead);

        var hours = el('span', 'tc-day-hours');
        var hoursA = el('span', null, '0.00 h');
        var hoursSep = el('span', 'tc-sep', ' · ');
        var hoursB = el('span', null, '0h 00m');
        var otTag = el('span', 'tc-ot-tag', '');
        hours.appendChild(hoursA);
        hours.appendChild(hoursSep);
        hours.appendChild(hoursB);
        hours.appendChild(otTag);
        row.appendChild(hours);

        var shiftsWrap = el('div', 'tc-shifts');
        day.shifts.forEach(function (shift, index) {
          var line = el('div', 'tc-shift');

          var start = el('input', 'tc-time');
          start.type = 'time';
          start.step = '60';
          start.value = shift.start || '';
          start.setAttribute('aria-label', DAY_NAMES[d] + (day.shifts.length > 1 ? ' shift ' + (index + 1) : '') + ' start time');

          var dash = el('span', 'tc-dash', '–');

          var end = el('input', 'tc-time');
          end.type = 'time';
          end.step = '60';
          end.value = shift.end || '';
          end.setAttribute('aria-label', DAY_NAMES[d] + (day.shifts.length > 1 ? ' shift ' + (index + 1) : '') + ' end time');

          var brk = el('div', 'tc-break');
          var brkInput = el('input');
          brkInput.type = 'text';
          brkInput.inputMode = 'numeric';
          brkInput.autocomplete = 'off';
          brkInput.value = shift.breakMinutes === '' || shift.breakMinutes === undefined ? '' : String(shift.breakMinutes);
          brkInput.placeholder = '0';
          brkInput.setAttribute('aria-label', DAY_NAMES[d] + (day.shifts.length > 1 ? ' shift ' + (index + 1) : '') + ' unpaid break in minutes');
          brk.appendChild(brkInput);
          brk.appendChild(el('span', null, 'min'));

          start.addEventListener('input', function () { shift.start = start.value; changed(); });
          end.addEventListener('input', function () { shift.end = end.value; changed(); });
          brkInput.addEventListener('input', function () {
            shift.breakMinutes = brkInput.value.replace(/[^0-9]/g, '').slice(0, 3);
            if (brkInput.value !== shift.breakMinutes) brkInput.value = shift.breakMinutes;
            changed();
          });

          line.appendChild(start);
          line.appendChild(dash);
          line.appendChild(end);
          line.appendChild(brk);

          if (index > 0) {
            var remove = el('button', 'tc-x', '×');
            remove.type = 'button';
            remove.setAttribute('aria-label', 'Remove this shift from ' + DAY_NAMES[d]);
            remove.addEventListener('click', function () {
              day.shifts.splice(index, 1);
              renderEntries();
              changed();
            });
            line.appendChild(remove);
          }

          shiftsWrap.appendChild(line);
        });
        row.appendChild(shiftsWrap);

        if (day.shifts.length < 4) {
          var add = el('button', 'tc-add', '+ Split shift');
          add.type = 'button';
          add.setAttribute('aria-label', 'Add a second shift to ' + DAY_NAMES[d]);
          add.addEventListener('click', function () {
            day.shifts.push(emptyShift());
            renderEntries();
            changed();
          });
          var lastLine = shiftsWrap.lastElementChild;
          if (lastLine) lastLine.appendChild(add);
          else shiftsWrap.appendChild(add);
        }

        block.appendChild(row);
        dayEls[w][d] = { hours: hoursA, hm: hoursB, hoursBox: hours, ot: otTag };
      }

      wrap.appendChild(block);
    }
  }

  /* ------------------------------------------------------------- results */

  function ruleText(result) {
    var m = Number(state.overtimeMultiplier);
    if (!isFinite(m) || m <= 0) m = 1.5;
    if (result.rule === 'daily') {
      return 'Overtime after ' + trim(result.dailyThreshold) + ' h a day, at ' + trim(m) + '×';
    }
    if (result.rule === 'both') {
      return 'Overtime after ' + trim(result.dailyThreshold) + ' h a day or ' + trim(result.weeklyThreshold) + ' h a week, at ' + trim(m) + '×';
    }
    return 'Overtime after ' + trim(result.weeklyThreshold) + ' h a week, at ' + trim(m) + '×';
  }

  function trim(n) {
    var v = Math.round(n * 100) / 100;
    return String(v);
  }

  /* Only the weeks the period actually covers are counted; week 2 keeps its
     times in storage so switching back to a fortnight does not lose them. */
  function computeNow() {
    var input = {};
    Object.keys(state).forEach(function (key) { input[key] = state[key]; });
    input.weeks = state.weeks.slice(0, state.period === 'biweek' ? 2 : 1);
    return Core.compute(input);
  }

  function renderResults() {
    var result = computeNow();
    $$('[data-cur]').forEach(function (node) { node.textContent = M.SYMBOLS[state.currency] || '$'; });

    /* day totals on the card itself */
    result.weeks.forEach(function (week, w) {
      week.days.forEach(function (day, d) {
        var target = dayEls[w] && dayEls[w][d];
        if (!target) return;
        target.hours.textContent = Core.decimal(day.minutes) + ' h';
        target.hm.textContent = Core.hm(day.minutes);
        target.ot.textContent = day.otMinutes > 0 ? 'OT ' + Core.decimal(day.otMinutes) + ' h' : '';
        target.hoursBox.classList.toggle('has-ot', day.otMinutes > 0);
      });
    });

    /* summary */
    set('[data-out="gross"]', result.rateValid ? money(result.gross) : '—');
    set('#summaryReal', Core.hm(result.minutes) + ' worked' +
      (result.otMinutes > 0 ? ' · ' + Core.hm(result.otMinutes) + ' of it overtime' : ' · no overtime'));
    set('[data-out="totalHours"]', Core.hm(result.minutes));
    set('[data-out="regularHours"]', Core.hm(result.regularMinutes));
    set('[data-out="otHours"]', Core.hm(result.otMinutes));
    set('[data-out="breakHours"]', Core.hm(result.breakMinutes));
    set('#summaryNote', result.minutes === 0
      ? 'Enter the times you started and stopped, or press “Sample week” to see a filled card.'
      : ruleText(result) + '. ' + (result.rateValid
        ? Core.decimal(result.minutes) + ' h at ' + money(result.rate, 2) + ' an hour comes to ' + money(result.gross) + ' before tax.'
        : 'Add an hourly rate to turn these hours into pay.'));

    /* pay breakdown */
    set('[data-out="regularPay"]', result.rateValid ? money(result.regularPay) : '—');
    set('#regularBasis', Core.hm(result.regularMinutes) + ' × ' + money(result.rate, 2));
    set('[data-out="overtimePay"]', result.rateValid ? money(result.overtimePay) : '—');
    set('#overtimeBasis', result.otMinutes > 0
      ? Core.hm(result.otMinutes) + ' × ' + money(result.rate * result.multiplier, 2)
      : 'No hours above the threshold');
    set('[data-out="grossTotal"]', result.rateValid ? money(result.gross) : '—');
    set('[data-out="straight"]', result.rateValid ? money(result.straight) : '—');
    set('[data-out="premium"]', result.rateValid ? money(result.premium) : '—');
    set('[data-out="averagePay"]', result.rateValid && result.minutes > 0 ? money(result.averagePay, 2) : '—');

    /* day table */
    var body = $('#dayBody');
    if (body) {
      body.textContent = '';
      result.weeks.forEach(function (week, w) {
        if (result.weeks.length > 1) {
          var group = el('tr', 'tc-group');
          var cell = el('td');
          cell.colSpan = 7;
          var startDate = parseIso(state.weekStart);
          cell.textContent = 'Week ' + (w + 1) + (startDate ? ' · ' + rangeLabel(addDays(startDate, w * 7), addDays(startDate, w * 7 + 6)) : '');
          group.appendChild(cell);
          body.appendChild(group);
        }
        week.days.forEach(function (day, d) {
          var tr = el('tr');
          if (day.minutes === 0) tr.className = 'is-empty';

          var dateCell = el('td', 'name');
          var startDate = parseIso(state.weekStart);
          var date = startDate ? addDays(startDate, w * 7 + d) : null;
          dateCell.textContent = SHORT[d] + (date ? ' ' + date.getDate() : '');
          dateCell.setAttribute('data-label', 'Day');
          tr.appendChild(dateCell);

          var source = state.weeks[w] && state.weeks[w][d];
          var span = (source ? source.shifts : []).filter(function (s) { return s.start && s.end; })
            .map(function (s) { return s.start + '–' + s.end; }).join(', ');
          var times = el('td', null, span || '—');
          times.setAttribute('data-label', 'Times');
          tr.appendChild(times);

          var brk = el('td', 'num', day.breakMinutes ? day.breakMinutes + ' min' : '—');
          brk.setAttribute('data-label', 'Break');
          tr.appendChild(brk);

          var hrs = el('td', 'num');
          hrs.textContent = Core.decimal(day.minutes);
          var small = el('small', null, Core.hm(day.minutes));
          hrs.appendChild(small);
          hrs.setAttribute('data-label', 'Hours');
          tr.appendChild(hrs);

          var regular = el('td', 'num', Core.decimal(day.regularMinutes));
          regular.setAttribute('data-label', 'Regular');
          tr.appendChild(regular);

          var ot = el('td', 'num', Core.decimal(day.otMinutes));
          if (day.otMinutes > 0) ot.className = 'num tc-ot';
          ot.setAttribute('data-label', 'Overtime');
          tr.appendChild(ot);

          var pay = el('td', 'num', result.rateValid
            ? money((day.regularMinutes * result.rate + day.otMinutes * result.rate * result.multiplier) / 60)
            : '—');
          pay.setAttribute('data-label', 'Pay');
          tr.appendChild(pay);

          body.appendChild(tr);
        });
      });

      var foot = $('#dayFoot');
      if (foot) {
        foot.textContent = '';
        var totalRow = el('tr', 'tc-total');
        var lead = el('td', 'name', result.weeks.length > 1 ? 'Two weeks' : 'Week');
        lead.setAttribute('data-label', 'Total');
        totalRow.appendChild(lead);
        var t2 = el('td', null, result.daysWorked + (result.daysWorked === 1 ? ' day' : ' days'));
        t2.setAttribute('data-label', 'Shifted');
        totalRow.appendChild(t2);
        var t3 = el('td', 'num', result.breakMinutes ? result.breakMinutes + ' min' : '—');
        t3.setAttribute('data-label', 'Break');
        totalRow.appendChild(t3);
        var t4 = el('td', 'num', Core.decimal(result.minutes));
        t4.appendChild(el('small', null, Core.hm(result.minutes)));
        t4.setAttribute('data-label', 'Hours');
        totalRow.appendChild(t4);
        var t5 = el('td', 'num', Core.decimal(result.regularMinutes));
        t5.setAttribute('data-label', 'Regular');
        totalRow.appendChild(t5);
        var t6 = el('td', 'num', Core.decimal(result.otMinutes));
        t6.setAttribute('data-label', 'Overtime');
        totalRow.appendChild(t6);
        var t7 = el('td', 'num', result.rateValid ? money(result.gross) : '—');
        t7.setAttribute('data-label', 'Gross pay');
        totalRow.appendChild(t7);
        foot.appendChild(totalRow);
      }
    }

    renderBars(result);

    /* a card with no rate still counts hours, and says so once */
    var warn = $('#rateWarn');
    if (warn) warn.hidden = result.rateValid || result.minutes === 0;

    set('#liveResult', result.minutes === 0
      ? 'No hours entered yet.'
      : Core.hm(result.minutes) + ' total, ' + Core.hm(result.otMinutes) + ' overtime, ' +
        (result.rateValid ? 'gross pay ' + money(result.gross) + '.' : 'and no hourly rate yet.'));

    updateRuleFields();
  }

  function renderBars(result) {
    var chart = $('#bars');
    if (!chart) return;
    chart.textContent = '';
    var days = [];
    result.weeks.forEach(function (week) { days = days.concat(week.days); });
    var threshold = result.rule === 'daily' ? result.dailyThreshold * 60 : 0;
    var max = Math.max(1, threshold);
    days.forEach(function (d) { max = Math.max(max, d.minutes); });
    var hasOvertime = days.some(function (d) { return d.otMinutes > 0; });

    days.forEach(function (day, i) {
      var col = el('div', 'tc-bar-col');
      var track = el('div', 'tc-bar-track');
      var bar = el('div', 'tc-bar');
      bar.style.height = (day.minutes / max) * 100 + '%';
      var ot = el('span', 'tc-bar-ot');
      ot.style.height = (day.otMinutes / Math.max(1, day.minutes)) * 100 + '%';
      var reg = el('span', 'tc-bar-reg');
      reg.style.height = (day.regularMinutes / Math.max(1, day.minutes)) * 100 + '%';
      bar.appendChild(ot);
      bar.appendChild(reg);
      track.appendChild(bar);
      col.appendChild(track);
      var label = el('span', 'tc-bar-label');
      label.appendChild(el('span', null, SHORT[i % 7]));
      label.appendChild(el('span', 'tc-bar-num', day.minutes > 0 ? (day.minutes / 60).toFixed(1) : '0'));
      col.appendChild(label);
      chart.appendChild(col);
    });

    if (threshold > 0 && threshold < max) {
      var line = el('div', 'tc-bar-line');
      line.style.bottom = (threshold / max) * 100 + '%';
      chart.appendChild(line);
    }

    var legend = $('#barLegend');
    if (legend) {
      legend.textContent = hasOvertime
        ? (result.rule === 'daily' ? 'Regular hours in light green, overtime beyond ' + trim(result.dailyThreshold) + ' h a day in dark.'
          : 'Regular hours in light green, overtime in dark.')
        : 'Hours worked each day.';
    }
  }

  function updateRuleFields() {
    var daily = $('#dailyThreshold');
    var weekly = $('#weeklyThreshold');
    if (!daily || !weekly) return;
    daily.disabled = state.otRule === 'weekly';
    weekly.disabled = state.otRule === 'daily';
  }

  /* --------------------------------------------------------------- output */

  function rowsForExport() {
    var result = computeNow();
    var startDate = parseIso(state.weekStart);
    var rows = [];
    result.weeks.forEach(function (week, w) {
      week.days.forEach(function (day, d) {
        var date = startDate ? addDays(startDate, w * 7 + d) : null;
        var source = state.weeks[w][d];
        var span = source.shifts.filter(function (s) { return s.start && s.end; })
          .map(function (s) {
            return s.start + '-' + s.end + (Number(s.breakMinutes) > 0 ? ' (' + s.breakMinutes + 'm break)' : '');
          }).join(' / ');
        rows.push([
          date ? iso(date) : '',
          DAY_NAMES[d],
          span,
          String(day.breakMinutes || 0),
          Core.decimal(day.minutes),
          Core.hm(day.minutes),
          Core.decimal(day.regularMinutes),
          Core.decimal(day.otMinutes),
          result.rateValid ? ((day.regularMinutes * result.rate + day.otMinutes * result.rate * result.multiplier) / 60).toFixed(2) : ''
        ]);
      });
    });
    rows.push([
      '', '', '', '',
      Core.decimal(result.minutes),
      Core.hm(result.minutes),
      Core.decimal(result.regularMinutes),
      Core.decimal(result.otMinutes),
      result.rateValid ? result.gross.toFixed(2) : ''
    ]);
    return { rows: rows, result: result, startDate: startDate };
  }

  function csvCell(value) {
    var s = String(value === undefined || value === null ? '' : value);
    if (/[",\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function buildCsv() {
    var pack = rowsForExport();
    var result = pack.result;
    var lines = [];
    lines.push(['Time card', pack.startDate ? rangeLabel(pack.startDate, addDays(pack.startDate, result.weeks.length * 7 - 1)) : ''].map(csvCell).join(','));
    lines.push(['Pay period', result.weeks.length > 1 ? 'Two weeks' : 'One week'].map(csvCell).join(','));
    lines.push(['Hourly rate', result.rateValid ? result.rate.toFixed(2) : '', state.currency].map(csvCell).join(','));
    lines.push(['Overtime rule', ruleText(result)].map(csvCell).join(','));
    lines.push(['Rounding', state.rounding === '0' ? 'Exact times' : 'Nearest ' + state.rounding + ' minutes'].map(csvCell).join(','));
    lines.push('');
    lines.push(['Date', 'Day', 'Times', 'Unpaid break (min)', 'Hours (decimal)', 'Hours (h:m)', 'Regular', 'Overtime', 'Pay'].map(csvCell).join(','));
    pack.rows.forEach(function (row) { lines.push(row.map(csvCell).join(',')); });
    lines.push('');
    lines.push(['Total gross pay', result.rateValid ? result.gross.toFixed(2) : '', state.currency].map(csvCell).join(','));
    lines.push('Figures are for reference only. Check them against your employer\'s pay rules and local labour law.');
    return lines.join('\r\n');
  }

  function copyText(text, done) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { window.prompt('Copy this', text); });
    } else {
      var area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.left = '-9999px';
      document.body.appendChild(area);
      area.select();
      try { document.execCommand('copy'); done(); } catch (e) { window.prompt('Copy this', text); }
      document.body.removeChild(area);
    }
  }

  /* ---------------------------------------------------------------- wiring */

  function changed() {
    save();
    renderResults();
  }

  var form = $('#tcForm');
  if (form) {
    form.addEventListener('submit', function (e) { e.preventDefault(); });
  }

  $$('[data-period]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var next = btn.getAttribute('data-period');
      $$('[data-period]').forEach(function (b) {
        var on = b === btn;
        b.classList.toggle('is-on', on);
        b.setAttribute('aria-pressed', String(on));
      });
      var wasWeek = state.period === 'week';
      state.period = next;
      if (next === 'biweek' && wasWeek) {
        var blank = state.weeks[1].every(function (day) {
          return day.shifts.every(function (s) { return !s.start && !s.end; });
        });
        if (blank) {
          state.weeks[1] = state.weeks[0].map(function (day) {
            return { name: day.name, shifts: day.shifts.map(function (s) {
              return { start: s.start, end: s.end, breakMinutes: s.breakMinutes };
            }) };
          });
          toast('Week 2 starts as a copy of week 1 — change what differs.');
        }
      }
      renderEntries();
      changed();
    });
  });

  ['weekStart', 'rate', 'currency', 'otRule', 'dailyThreshold', 'weeklyThreshold', 'rounding'].forEach(function (key) {
    var node = document.getElementById(key);
    if (!node) return;
    node.addEventListener('input', function () {
      state[key] = node.value;
      if (key === 'weekStart') renderEntries();
      changed();
    });
    node.addEventListener('change', function () {
      state[key] = node.value;
      if (key === 'weekStart') renderEntries();
      changed();
    });
  });

  (function multiplier() {
    var input = $('#overtimeMultiplier');
    if (!input) return;
    input.addEventListener('input', function () {
      state.overtimeMultiplier = input.value;
      $$('[data-mult]').forEach(function (b) {
        b.setAttribute('aria-pressed', String(Number(b.getAttribute('data-mult')) === Number(input.value)));
      });
      changed();
    });
    $$('[data-mult]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.overtimeMultiplier = btn.getAttribute('data-mult');
        input.value = state.overtimeMultiplier;
        $$('[data-mult]').forEach(function (b) {
          b.setAttribute('aria-pressed', String(b === btn));
        });
        changed();
      });
    });
  })();

  var clearBtn = $('#clearBtn');
  if (clearBtn) {
    clearBtn.addEventListener('click', function () {
      state.weeks = [blankWeek(), blankWeek()];
      renderEntries();
      changed();
      toast('Times cleared. Rate and overtime rules are kept.');
    });
  }

  var sampleBtn = $('#sampleBtn');
  if (sampleBtn) {
    sampleBtn.addEventListener('click', function () {
      state.weeks[0] = sampleWeek();
      if (state.period === 'biweek') state.weeks[1] = shorterWeek();
      renderEntries();
      changed();
      toast('Sample week loaded: 45 hours, five of them overtime.');
    });
  }

  var copyBtn = $('#copyBtn');
  if (copyBtn) {
    copyBtn.addEventListener('click', function () {
      copyText(buildCsv().replace(/\r\n/g, '\n'), function () {
        toast('Summary copied. Paste it into an email or a spreadsheet.');
      });
    });
  }

  var csvBtn = $('#csvBtn');
  if (csvBtn) {
    csvBtn.addEventListener('click', function () {
      var blob = new Blob(['\ufeff' + buildCsv()], { type: 'text/csv;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var link = document.createElement('a');
      link.href = url;
      link.download = 'time-card-' + (state.weekStart || 'week') + '.csv';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      toast('CSV downloaded.');
    });
  }

  var printBtn = $('#printBtn');
  if (printBtn) {
    printBtn.addEventListener('click', function () { window.print(); });
  }

  /* ------------------------------------------------------------------ boot */

  restore();

  var startInput = $('#weekStart');
  if (startInput) startInput.value = state.weekStart;
  ['rate', 'currency', 'otRule', 'dailyThreshold', 'weeklyThreshold', 'rounding', 'overtimeMultiplier'].forEach(function (key) {
    var node = document.getElementById(key);
    if (node) node.value = state[key];
  });
  $$('[data-period]').forEach(function (b) {
    var on = b.getAttribute('data-period') === state.period;
    b.classList.toggle('is-on', on);
    b.setAttribute('aria-pressed', String(on));
  });
  $$('[data-mult]').forEach(function (b) {
    b.setAttribute('aria-pressed', String(Number(b.getAttribute('data-mult')) === Number(state.overtimeMultiplier)));
  });
  $$('[data-year]').forEach(function (node) { node.textContent = new Date().getFullYear(); });

  renderEntries();
  renderResults();
  if (!saveOk) save();
})();
