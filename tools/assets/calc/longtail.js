/* Long-tail pages — one small script for every state and occupation page.
 *
 * The arithmetic is not here: a time-card page calls TimeCardCore (../core.js)
 * and a rate page calls FreelanceCore (../core.js), the same engines the main
 * calculators use. This file reads the preset from window.LONGTAIL, builds the
 * few fields the page needs, and paints the result. Nothing is stored and
 * nothing is requested.
 */
(function () {
  'use strict';

  var CFG = window.LONGTAIL || {};
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  var M = window.Money;

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function set(sel, text) {
    var node = document.querySelector(sel);
    if (node) node.textContent = text;
  }

  function money(value, digits) {
    var d = typeof digits === 'number' ? digits : 2;
    if (!isFinite(value)) return '$—';
    return M.fmt(value, CFG.currency || 'USD', d);
  }

  function trim(n) {
    return String(Math.round(n * 100) / 100);
  }

  /* ------------------------------------------------------------------ card */

  var DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  var SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  function copyDays(list) {
    return (list || []).slice(0, 7).map(function (row) {
      return { start: row[0] || '', end: row[1] || '', breakMinutes: row[2] === undefined ? '' : String(row[2]) };
    });
  }

  function initCard() {
    var Core = window.TimeCardCore;
    var wrap = $('#ltDays');
    if (!Core || !wrap) return;

    var preset = copyDays(CFG.days);
    while (preset.length < 7) preset.push({ start: '', end: '', breakMinutes: '' });
    var days = copyDays(CFG.days);
    while (days.length < 7) days.push({ start: '', end: '', breakMinutes: '' });

    var rateInput = $('#ltRate');
    if (rateInput && CFG.rate) rateInput.value = CFG.rate;

    var rowEls = [];

    function ruleOptions() {
      var r = CFG.rule || {};
      return {
        rounding: 0,
        otRule: r.otRule || 'weekly',
        dailyThreshold: r.dailyThreshold === undefined ? 8 : r.dailyThreshold,
        weeklyThreshold: r.weeklyThreshold === undefined ? 40 : r.weeklyThreshold,
        doubleThreshold: r.doubleThreshold || 0
      };
    }

    function computeNow() {
      var r = CFG.rule || {};
      return Core.compute({
        rate: rateInput ? rateInput.value : CFG.rate,
        currency: CFG.currency || 'USD',
        otRule: r.otRule || 'weekly',
        dailyThreshold: r.dailyThreshold === undefined ? 8 : r.dailyThreshold,
        weeklyThreshold: r.weeklyThreshold === undefined ? 40 : r.weeklyThreshold,
        overtimeMultiplier: r.overtimeMultiplier === undefined ? 1.5 : r.overtimeMultiplier,
        doubleThreshold: r.doubleThreshold || 0,
        doubleMultiplier: r.doubleMultiplier || 2,
        rounding: 0,
        weeks: [days.map(function (day, i) {
          return { name: DAY_NAMES[i], shifts: [{ start: day.start, end: day.end, breakMinutes: day.breakMinutes }] };
        })]
      });
    }

    function ruleText(result) {
      var m = result.multiplier;
      if (result.rule === 'daily') {
        return 'Overtime after ' + trim(result.dailyThreshold) + ' h a day at ' + trim(m) + '×';
      }
      if (result.rule === 'both') {
        var text = 'Overtime after ' + trim(result.dailyThreshold) + ' h a day or ' + trim(result.weeklyThreshold) + ' h a week, at ' + trim(m) + '×';
        if (result.doubleThreshold) text += ', and ' + trim(result.doubleMultiplier) + '× after ' + trim(result.doubleThreshold) + ' h in a day';
        return text;
      }
      return 'Overtime after ' + trim(result.weeklyThreshold) + ' h a week at ' + trim(m) + '×';
    }

    function buildRows() {
      wrap.textContent = '';
      rowEls = [];
      days.forEach(function (day, i) {
        var row = el('div', 'lt-row lt-day');
        row.appendChild(el('span', 'lt-day-name', SHORT[i]));

        var inCell = el('div', 'lt-cell-in');
        var start = el('input', 'lt-input lt-time');
        start.type = 'time';
        start.step = '60';
        start.value = day.start || '';
        start.setAttribute('aria-label', DAY_NAMES[i] + ' clock-in time');
        inCell.appendChild(start);
        row.appendChild(inCell);

        var outCell = el('div', 'lt-cell-out');
        var end = el('input', 'lt-input lt-time');
        end.type = 'time';
        end.step = '60';
        end.value = day.end || '';
        end.setAttribute('aria-label', DAY_NAMES[i] + ' clock-out time');
        outCell.appendChild(end);
        row.appendChild(outCell);

        var brkCell = el('div', 'lt-cell-break');
        var brkInput = el('input', 'lt-input lt-break');
        brkInput.type = 'text';
        brkInput.inputMode = 'numeric';
        brkInput.autocomplete = 'off';
        brkInput.value = day.breakMinutes === '' ? '' : String(day.breakMinutes);
        brkInput.placeholder = '0';
        brkInput.setAttribute('aria-label', DAY_NAMES[i] + ' unpaid break in minutes');
        brkCell.appendChild(brkInput);
        brkCell.appendChild(el('span', 'lt-unit', 'min'));
        row.appendChild(brkCell);

        var hours = el('div', 'lt-hours');
        var hoursMain = el('b', null, '0.00 h');
        var tag = el('span', 'lt-ot', '');
        hours.appendChild(hoursMain);
        hours.appendChild(tag);
        row.appendChild(hours);

        start.addEventListener('input', function () { day.start = start.value; changed(); });
        end.addEventListener('input', function () { day.end = end.value; changed(); });
        brkInput.addEventListener('input', function () {
          day.breakMinutes = brkInput.value.replace(/[^0-9]/g, '').slice(0, 3);
          if (brkInput.value !== day.breakMinutes) brkInput.value = day.breakMinutes;
          changed();
        });

        wrap.appendChild(row);
        rowEls[i] = { row: row, hours: hoursMain, tag: tag };
      });
    }

    function paintDayCells(result) {
      result.weeks[0].days.forEach(function (day, i) {
        var target = rowEls[i];
        if (!target) return;
        target.hours.textContent = Core.decimal(day.minutes) + ' h';
        target.tag.textContent = '';
        if (day.otMinutes > 0) target.tag.appendChild(el('span', null, 'OT ' + Core.hm(day.otMinutes)));
        if (day.doubleMinutes > 0) target.tag.appendChild(el('span', null, trim(result.doubleMultiplier) + '× ' + Core.hm(day.doubleMinutes)));
        target.row.classList.toggle('is-empty', day.minutes === 0);
        target.row.classList.toggle('has-ot', day.otMinutes > 0 || day.doubleMinutes > 0);
      });
    }

    function render() {
      var result = computeNow();
      $$('[data-cur]').forEach(function (node) { node.textContent = M.SYMBOLS[CFG.currency || 'USD'] || '$'; });
      paintDayCells(result);

      set('[data-out="gross"]', result.rateValid ? money(result.gross) : '—');
      set('#ltReal', result.minutes === 0
        ? 'No hours on the card yet.'
        : Core.hm(result.minutes) + ' worked' +
          (result.otMinutes > 0 ? ' · ' + Core.hm(result.otMinutes) + ' overtime' : ' · no overtime') +
          (result.doubleMinutes > 0 ? ' · ' + Core.hm(result.doubleMinutes) + ' at double time' : ''));
      set('[data-out="totalHours"]', Core.hm(result.minutes));
      set('[data-out="regularHours"]', Core.hm(result.regularMinutes));
      set('[data-out="otHours"]', Core.hm(result.otMinutes));
      set('[data-out="doubleHours"]', Core.hm(result.doubleMinutes));
      set('#ltBreak', Core.hm(result.breakMinutes));
      set('#ltNote', result.minutes === 0
        ? 'Put in the times, or press “Load the example” to bring back the week this page came with.'
        : ruleText(result) + '. ' + (result.rateValid
          ? Core.decimal(result.minutes) + ' h at ' + money(result.rate) + ' an hour comes to ' + money(result.gross) + ' before tax, of which ' + money(result.premium) + ' is the overtime premium.'
          : 'Add an hourly rate to turn these hours into pay.'));
      set('#ltLive', result.minutes === 0
        ? 'No hours entered.'
        : Core.hm(result.minutes) + ' total, ' + Core.hm(result.otMinutes) + ' overtime, ' +
          (result.rateValid ? 'gross pay ' + money(result.gross) + '.' : 'no hourly rate yet.'));

      var warn = $('#ltWarn');
      if (warn) warn.hidden = result.rateValid || result.minutes === 0;
    }

    function changed() { render(); }

    if (rateInput) {
      rateInput.addEventListener('input', render);
      rateInput.addEventListener('change', render);
    }

    $$('#ltReset, .lt-reset').forEach(function (resetBtn) {
      resetBtn.addEventListener('click', function () {
        days = copyDays(CFG.days);
        while (days.length < 7) days.push({ start: '', end: '', breakMinutes: '' });
        if (rateInput) rateInput.value = CFG.rate || '';
        buildRows();
        render();
      });
    });

    $$('#ltClear').forEach(function (clearBtn) {
      clearBtn.addEventListener('click', function () {
        days = days.map(function () { return { start: '', end: '', breakMinutes: '' }; });
        buildRows();
        render();
      });
    });

    buildRows();
    render();
  }

  /* ------------------------------------------------------------------ rate */

  function initRate() {
    var Core = window.FreelanceCore;
    if (!Core) return;

    var fields = ['target', 'taxPct', 'nonBillPct', 'fixedMonthly', 'hoursPerDay'];
    (CFG.inputs || []).forEach(function (input) {
      var node = document.getElementById(input.key);
      if (node) node.value = input.value;
    });
    fields.forEach(function (key) {
      if (CFG[key] === undefined) return;
      var node = document.getElementById(key);
      if (node) node.value = CFG[key];
    });

    function read() {
      var out = {
        mode: 'net',
        vacationDays: CFG.vacationDays === undefined ? 15 : CFG.vacationDays,
        holidayDays: CFG.holidayDays === undefined ? 10 : CFG.holidayDays,
        sickDays: CFG.sickDays === undefined ? 5 : CFG.sickDays,
        variablePct: CFG.variablePct === undefined ? 3 : CFG.variablePct
      };
      fields.forEach(function (key) {
        var node = document.getElementById(key);
        out[key] = node ? node.value : CFG[key];
      });
      return out;
    }

    function render() {
      var r = Core.computeRate(read());
      if (!r.valid) {
        set('[data-out="hourly"]', '$—');
        set('#ltNote', r.reason || 'Check the figures.');
        return;
      }
      set('[data-out="hourly"]', money(r.hourly, 0));
      set('[data-out="daily"]', money(r.daily, 0));
      set('[data-out="weekly"]', money(r.weekly, 0));
      set('[data-out="monthly"]', money(r.monthly, 0));
      set('[data-out="revenue"]', money(r.revenue, 0));
      set('[data-out="takeHome"]', money(r.takeHome, 0));
      set('[data-out="netHour"]', money(r.netPerHour, 0));
      set('[data-out="billableHours"]', M.group(Math.round(r.billableHours), 0));
      set('[data-out="billableWeek"]', M.group(r.billableHoursPerWeek, 1));
      set('#ltNote', 'To keep ' + money(r.target, 0) + ' after tax and ' + money(r.fixedMonthly, 0) +
        ' a month in costs, you need to invoice about ' + money(r.revenue, 0) +
        ' a year: ' + M.group(Math.round(r.billableHours), 0) + ' billable hours at ' +
        money(r.hourly, 0) + ' an hour.');
      set('#ltLive', 'Your rate: ' + money(r.hourly, 0) + ' an hour, ' + money(r.daily, 0) + ' a day.');
    }

    $$('#ltForm input').forEach(function (node) {
      node.addEventListener('input', render);
      node.addEventListener('change', render);
    });

    $$('#ltReset, .lt-reset').forEach(function (resetBtn) {
      resetBtn.addEventListener('click', function () {
        fields.forEach(function (key) {
          var node = document.getElementById(key);
          if (node && CFG[key] !== undefined) node.value = CFG[key];
        });
        render();
      });
    });

    render();
  }

  if (CFG.mode === 'rate') initRate();
  else initCard();
})();
