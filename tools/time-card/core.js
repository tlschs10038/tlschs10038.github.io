/* Time card — the arithmetic, with no DOM in it.
 *
 * Everything is counted in whole minutes and only divided into money at the
 * end, so a card never drifts by a hundredth of an hour on the way through.
 * Rounding, when it is switched on, is applied to the clock times themselves,
 * the way a payroll system rounds a punch, not to the finished total.
 */
(function (root) {
  'use strict';

  var DAY = 24 * 60;

  /* "9:05", "09:05", "0905" and a number of minutes are all accepted. */
  function toMinutes(value) {
    if (value === null || value === undefined || value === '') return null;
    if (typeof value === 'number') return isFinite(value) ? value : null;
    var s = String(value).trim();
    var m = /^(\d{1,2}):(\d{2})$/.exec(s);
    if (m) {
      var h = Number(m[1]);
      var mi = Number(m[2]);
      if (h > 24 || mi > 59) return null;
      if (h === 24 && mi !== 0) return null;
      return h * 60 + mi;
    }
    m = /^(\d{1,2})(\d{2})$/.exec(s);
    if (m) {
      var h2 = Number(m[1]);
      var mi2 = Number(m[2]);
      if (h2 > 24 || mi2 > 59) return null;
      return h2 * 60 + mi2;
    }
    return null;
  }

  function number(value) {
    if (typeof value === 'number') return value;
    var s = String(value === null || value === undefined ? '' : value).replace(/[^0-9.\-]/g, '');
    if (!s || s === '-' || s === '.') return NaN;
    var n = parseFloat(s);
    return isFinite(n) ? n : NaN;
  }

  /* Round to the nearest step, halves up, which is what a punch clock does. */
  function roundTo(minutes, step) {
    if (!step) return minutes;
    return Math.round(minutes / step) * step;
  }

  /* Net paid minutes for one shift. An end time at or before the start time is
     read as the following day, so 22:00–06:00 is an eight-hour night shift. */
  function shiftMinutes(shift, step) {
    var start = toMinutes(shift && shift.start);
    var end = toMinutes(shift && shift.end);
    if (start === null || end === null) {
      return { minutes: 0, valid: false, overnight: false };
    }
    var overnight = false;
    if (end === start) return { minutes: 0, valid: true, overnight: false };
    if (end < start) {
      end += DAY;
      overnight = true;
    }
    var from = roundTo(start, step);
    var to = roundTo(end, step);
    var brk = number(shift.breakMinutes);
    if (!isFinite(brk) || brk < 0) brk = 0;
    return { minutes: Math.max(0, to - from - brk), valid: true, overnight: overnight };
  }

  function dayMinutes(day, step) {
    var total = 0;
    var overnight = false;
    var shifts = (day && day.shifts) || [];
    for (var i = 0; i < shifts.length; i++) {
      var r = shiftMinutes(shifts[i], step);
      total += r.minutes;
      if (r.overnight) overnight = true;
    }
    return { minutes: total, overnight: overnight };
  }

  function blankDay(name) {
    return { name: name, date: '', minutes: 0, breakMinutes: 0, filled: 0, overnight: false, regularMinutes: 0, otMinutes: 0, doubleMinutes: 0 };
  }

  /* One week. Overtime is split day by day so the table can show where it came
     from: with a weekly threshold the hours are counted in the order worked, so
     Saturday is the overtime rather than an even slice of every day. */
  function computeWeek(days, options) {
    var step = options.rounding || 0;
    var out = [];
    var total = 0;

    (days || []).forEach(function (day) {
      var info = dayMinutes(day, step);
      var row = blankDay(day.name);
      row.date = day.date || '';
      row.overnight = info.overnight;
      row.filled = ((day && day.shifts) || []).filter(function (s) { return shiftMinutes(s, step).valid; }).length;
      ((day && day.shifts) || []).forEach(function (s) {
        var b = number(s.breakMinutes);
        if (isFinite(b) && b > 0) row.breakMinutes += b;
      });
      row.minutes = info.minutes;
      total += info.minutes;
      out.push(row);
    });

    var dailyThreshold = Math.max(0, options.dailyThreshold) * 60;
    var weeklyThreshold = Math.max(0, options.weeklyThreshold) * 60;
    var rule = options.otRule;
    /* A second, higher daily tier — California's double time after 12 hours.
       Zero means the tier is switched off, which is every rule but a daily one. */
    var doubleThreshold = Math.max(0, options.doubleThreshold || 0) * 60;
    if (doubleThreshold <= dailyThreshold) doubleThreshold = 0;

    if (rule === 'daily') {
      out.forEach(function (row) {
        var regular = Math.min(row.minutes, dailyThreshold);
        row.regularMinutes = regular;
        row.otMinutes = row.minutes - regular;
        if (doubleThreshold) {
          row.doubleMinutes = Math.max(0, row.minutes - doubleThreshold);
          row.otMinutes = row.minutes - regular - row.doubleMinutes;
        }
      });
    } else if (rule === 'both') {
      out.forEach(function (row) {
        var regular = Math.min(row.minutes, dailyThreshold);
        row.regularMinutes = regular;
        row.otMinutes = row.minutes - regular;
        if (doubleThreshold) {
          row.doubleMinutes = Math.max(0, row.minutes - doubleThreshold);
          row.otMinutes = row.minutes - regular - row.doubleMinutes;
        }
      });
      var running = 0;
      out.forEach(function (row) {
        var before = running;
        running += row.regularMinutes;
        var kept = Math.max(0, Math.min(row.regularMinutes, weeklyThreshold - before));
        row.otMinutes += row.regularMinutes - kept;
        row.regularMinutes = kept;
      });
    } else {
      var run = 0;
      out.forEach(function (row) {
        var before = run;
        run += row.minutes;
        var regular = Math.max(0, Math.min(row.minutes, weeklyThreshold - before));
        row.regularMinutes = regular;
        row.otMinutes = row.minutes - regular;
      });
    }

    var regular = 0;
    var overtime = 0;
    var doubleTime = 0;
    var breaks = 0;
    var worked = 0;
    out.forEach(function (row) {
      regular += row.regularMinutes;
      overtime += row.otMinutes;
      doubleTime += row.doubleMinutes;
      breaks += row.breakMinutes;
      if (row.minutes > 0) worked++;
    });

    return {
      days: out,
      minutes: total,
      regularMinutes: regular,
      otMinutes: overtime,
      doubleMinutes: doubleTime,
      breakMinutes: breaks,
      daysWorked: worked
    };
  }

  /* state.weeks is an array of weeks (one or two), each an array of seven days. */
  function compute(state) {
    var rate = number(state.rate);
    var rateValid = isFinite(rate) && rate > 0;
    var multiplier = number(state.overtimeMultiplier);
    if (!isFinite(multiplier) || multiplier <= 0) multiplier = 1.5;
    var doubleMultiplier = number(state.doubleMultiplier);
    if (!isFinite(doubleMultiplier) || doubleMultiplier <= 0) doubleMultiplier = 2;
    var doubleThreshold = number(state.doubleThreshold);
    if (!isFinite(doubleThreshold) || doubleThreshold < 0) doubleThreshold = 0;

    var dailyThreshold = number(state.dailyThreshold);
    if (!isFinite(dailyThreshold) || dailyThreshold < 0) dailyThreshold = 8;
    var weeklyThreshold = number(state.weeklyThreshold);
    if (!isFinite(weeklyThreshold) || weeklyThreshold < 0) weeklyThreshold = 40;

    var options = {
      rounding: number(state.rounding) || 0,
      otRule: state.otRule === 'daily' || state.otRule === 'both' ? state.otRule : 'weekly',
      dailyThreshold: dailyThreshold,
      weeklyThreshold: weeklyThreshold,
      doubleThreshold: doubleThreshold
    };

    var weeks = (state.weeks || []).map(function (days, index) {
      var week = computeWeek(days, options);
      week.index = index;
      return week;
    });

    var minutes = 0;
    var regularMinutes = 0;
    var otMinutes = 0;
    var doubleMinutes = 0;
    var breakMinutes = 0;
    var daysWorked = 0;
    weeks.forEach(function (week) {
      minutes += week.minutes;
      regularMinutes += week.regularMinutes;
      otMinutes += week.otMinutes;
      doubleMinutes += week.doubleMinutes;
      breakMinutes += week.breakMinutes;
      daysWorked += week.daysWorked;
    });

    var regularPay = rateValid ? (rate * regularMinutes) / 60 : NaN;
    var overtimePay = rateValid ? (rate * multiplier * otMinutes) / 60 : NaN;
    var doublePay = rateValid ? (rate * doubleMultiplier * doubleMinutes) / 60 : NaN;
    var gross = rateValid ? regularPay + overtimePay + doublePay : NaN;
    var straight = rateValid ? (rate * minutes) / 60 : NaN;

    return {
      weeks: weeks,
      minutes: minutes,
      regularMinutes: regularMinutes,
      otMinutes: otMinutes,
      doubleMinutes: doubleMinutes,
      breakMinutes: breakMinutes,
      daysWorked: daysWorked,
      rate: rate,
      rateValid: rateValid,
      multiplier: multiplier,
      doubleMultiplier: doubleMultiplier,
      rule: options.otRule,
      dailyThreshold: dailyThreshold,
      weeklyThreshold: weeklyThreshold,
      doubleThreshold: doubleThreshold,
      rounding: options.rounding,
      regularPay: regularPay,
      overtimePay: overtimePay,
      doublePay: doublePay,
      gross: gross,
      straight: straight,
      premium: rateValid ? gross - straight : NaN,
      averagePay: rateValid && minutes > 0 ? gross / (minutes / 60) : NaN
    };
  }

  /* 510 -> "8h 30m". The hours are not padded; the minutes are. */
  function hm(minutes) {
    var total = Math.max(0, Math.round(minutes || 0));
    var h = Math.floor(total / 60);
    var m = total % 60;
    if (h === 0) return m + 'm';
    return h + 'h ' + (m < 10 ? '0' + m : m) + 'm';
  }

  /* Minutes as decimal hours, two places: 45 -> "0.75". */
  function decimal(minutes) {
    return ((minutes || 0) / 60).toFixed(2);
  }

  root.TimeCardCore = {
    toMinutes: toMinutes,
    shiftMinutes: shiftMinutes,
    dayMinutes: dayMinutes,
    computeWeek: computeWeek,
    compute: compute,
    hm: hm,
    decimal: decimal,
    number: number
  };
})(typeof self !== 'undefined' ? self : this);
