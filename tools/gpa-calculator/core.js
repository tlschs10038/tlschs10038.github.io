/* GPA arithmetic — the one place the numbers are decided.
 *
 * Used by the main calculator (app.js) and by every long-tail page
 * (../assets/calc/gpa-longtail.js). No DOM, no network, no storage here.
 *
 * Three things this file insists on:
 *   1. A grade is worth the points the chosen table says, not a guess.
 *      Five tables are published ones: the common 4.0/4.3/4.5 high-school
 *      tables and two universities' own (UT Austin, Arizona State).
 *   2. A GPA is credit-weighted: quality points ÷ credits attempted, never
 *      the mean of a list of grade points.
 *   3. A cumulative GPA is not the average of two GPAs. It is total points
 *      over total credits, which is why the prior-GPA fields ask for credits.
 */
(function (root) {
  'use strict';

  /* ------------------------------------------------------------- tables */

  var ORDER = ['A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'C-', 'D+', 'D', 'D-', 'F'];

  var TABLES = {
    /* The ordinary US four-point table. A+ is kept at 4.00, which is what
       most districts and most colleges do: an A+ is an A. */
    '4.0': { 'A+': 4.00, 'A': 4.00, 'A-': 3.70, 'B+': 3.30, 'B': 3.00, 'B-': 2.70, 'C+': 2.30, 'C': 2.00, 'C-': 1.70, 'D+': 1.30, 'D': 1.00, 'D-': 0.70, 'F': 0.00 },
    /* Schools that let an A+ sit above the four-point top. */
    '4.3': { 'A+': 4.30, 'A': 4.00, 'A-': 3.70, 'B+': 3.30, 'B': 3.00, 'B-': 2.70, 'C+': 2.30, 'C': 2.00, 'C-': 1.70, 'D+': 1.30, 'D': 1.00, 'D-': 0.70, 'F': 0.00 },
    '4.5': { 'A+': 4.50, 'A': 4.00, 'A-': 3.70, 'B+': 3.30, 'B': 3.00, 'B-': 2.70, 'C+': 2.30, 'C': 2.00, 'C-': 1.70, 'D+': 1.30, 'D': 1.00, 'D-': 0.70, 'F': 0.00 },
    /* UT Austin, catalog.utexas.edu — plus/minus since fall 2009, no A+. */
    'ut': { 'A': 4.00, 'A-': 3.67, 'B+': 3.33, 'B': 3.00, 'B-': 2.67, 'C+': 2.33, 'C': 2.00, 'C-': 1.67, 'D+': 1.33, 'D': 1.00, 'D-': 0.67, 'F': 0.00 },
    /* Arizona State, registrar.asu.edu — A+ is 4.33, but the cumulative GPA
       is capped at 4.00. ASU has no C-, D+, or D-, and calls a failure E. */
    'asu': { 'A+': 4.33, 'A': 4.00, 'A-': 3.67, 'B+': 3.33, 'B': 3.00, 'B-': 2.67, 'C+': 2.33, 'C': 2.00, 'D': 1.00, 'E': 0.00 }
  };

  var SCALES = {
    '4.0': {
      id: '4.0', label: '4.0 scale', top: 4.00, cap: null, fails: ['F'], order: ORDER,
      note: 'A = 4.00 and A+ = 4.00. The table most US high schools and colleges print.'
    },
    '4.3': {
      id: '4.3', label: '4.3 scale', top: 4.30, cap: null, fails: ['F'], order: ORDER,
      note: 'A+ = 4.30, so a perfect record reads 4.30 rather than 4.00.'
    },
    '4.5': {
      id: '4.5', label: '4.5 scale', top: 4.50, cap: null, fails: ['F'], order: ORDER,
      note: 'A+ = 4.50. Used by some high schools (White Plains, NY, for one); it is a local choice, not a national convention.'
    },
    'ut': {
      id: 'ut', label: 'UT Austin', top: 4.00, cap: null, fails: ['F'], order: ORDER.filter(function (g) { return g !== 'A+'; }),
      note: 'UT Austin: no A+, and the minus grades sit at .67/.33 steps (A- = 3.67, B+ = 3.33).'
    },
    'asu': {
      id: 'asu', label: 'Arizona State', top: 4.33, cap: 4.00, fails: ['E'], order: ['A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'D', 'E'],
      note: 'Arizona State: A+ = 4.33, but the cumulative GPA is capped at 4.00. No C-, D+ or D-; a failure is E.'
    }
  };

  /* What an advanced course adds per credit, in the usual US arrangement:
     half a point for honors, a full point for AP, IB and dual enrolment. */
  var LEVELS = [
    { id: 'regular', label: 'Regular', short: 'Regular', bonus: 0 },
    { id: 'honors', label: 'Honors', short: 'Honors +0.5', bonus: 0.5 },
    { id: 'ap', label: 'AP', short: 'AP +1', bonus: 1 },
    { id: 'ib', label: 'IB', short: 'IB +1', bonus: 1 },
    { id: 'de', label: 'Dual enrolment', short: 'Dual +1', bonus: 1 },
    { id: 'college', label: 'College course', short: 'College +1', bonus: 1 }
  ];

  function levelById(id) {
    for (var i = 0; i < LEVELS.length; i++) if (LEVELS[i].id === id) return LEVELS[i];
    return LEVELS[0];
  }

  function scaleById(id) {
    return SCALES[id] || SCALES['4.0'];
  }

  function gradeList(id) {
    return scaleById(id).order.slice();
  }

  function basePoints(id, grade) {
    var table = TABLES[scaleById(id).id];
    if (!grade || !Object.prototype.hasOwnProperty.call(table, grade)) return null;
    return table[grade];
  }

  /* ------------------------------------------------------------- numbers */

  function num(value) {
    if (value === null || value === undefined) return NaN;
    var text = String(value).trim().replace(/,/g, '').replace(/[^0-9.\-]/g, '');
    if (text === '' || text === '-' || text === '.') return NaN;
    var n = Number(text);
    return isFinite(n) ? n : NaN;
  }

  function clamp(value, low, high) {
    return Math.min(high, Math.max(low, value));
  }

  function round(value, digits) {
    var f = Math.pow(10, digits === undefined ? 2 : digits);
    return Math.round((value + Number.EPSILON) * f) / f;
  }

  function fmt(value, digits) {
    var d = digits === undefined ? 2 : digits;
    if (value === null || value === undefined || !isFinite(value)) return '—';
    return value.toFixed(d);
  }

  /* Credits are usually whole or half, so 3.00 should read 3. */
  function trimNumber(value) {
    if (!isFinite(value)) return '—';
    var r = round(value, 2);
    return String(r);
  }

  /* -------------------------------------------------------------- courses */

  /* One course row, resolved against a scale. `counted` is false when the row
     has no grade yet or carries no credit: it stays on screen and out of the
     arithmetic, which is what a real schedule does with an in-progress class. */
  function resolve(row, scaleId, weighted) {
    var credits = num(row && row.credits);
    var grade = (row && row.grade) || '';
    var base = basePoints(scaleId, grade);
    var counted = base !== null && isFinite(credits) && credits > 0;
    var level = levelById(row && row.level);
    var bonus = 0;
    if (counted && weighted && base > 0) bonus = level.bonus;
    var points = counted ? base + bonus : null;
    return {
      name: (row && row.name) || '',
      credits: isFinite(credits) ? credits : NaN,
      grade: grade,
      level: level.id,
      levelLabel: level.label,
      base: base,
      bonus: bonus,
      points: points,
      quality: counted ? points * credits : 0,
      counted: counted
    };
  }

  function total(rows) {
    var credits = 0;
    var points = 0;
    rows.forEach(function (r) {
      if (r.counted) {
        credits += r.credits;
        points += r.quality;
      }
    });
    var raw = credits > 0 ? points / credits : null;
    return { credits: credits, points: points, raw: raw, gpa: raw };
  }

  function capped(avg, scaleId, kind) {
    var scale = scaleById(scaleId);
    if (avg === null) return null;
    if (!scale.cap) return avg;
    /* ASU caps the cumulative GPA. A single term is reported as computed. */
    if (kind !== 'cumulative') return avg;
    return Math.min(avg, scale.cap);
  }

  /* ---------------------------------------------------------------- GPA */

  function compute(input) {
    var opts = input || {};
    var scaleId = scaleById(opts.scale).id;
    var weighted = !!opts.weighted;
    var courses = (opts.courses || []).map(function (row) {
      return resolve(row, scaleId, weighted);
    });

    var term = total(courses);
    var unweightedRows = (opts.courses || []).map(function (row) {
      return resolve(row, scaleId, false);
    });
    var weightedRows = (opts.courses || []).map(function (row) {
      return resolve(row, scaleId, true);
    });
    var plain = total(unweightedRows);
    var boosted = total(weightedRows);
    var graded = courses.filter(function (r) { return r.counted; }).length;

    var priorGpa = num(opts.priorGpa);
    var priorCredits = num(opts.priorCredits);
    var hasPrior = isFinite(priorGpa) && isFinite(priorCredits) && priorCredits > 0 && priorGpa >= 0;
    var cumulative = null;
    if (hasPrior) {
      var credits = priorCredits + term.credits;
      var points = priorGpa * priorCredits + term.points;
      var raw = credits > 0 ? points / credits : null;
      cumulative = {
        credits: credits,
        points: points,
        raw: raw,
        gpa: capped(raw, scaleId, 'cumulative'),
        priorCredits: priorCredits,
        priorGpa: priorGpa
      };
    }

    return {
      scale: scaleId,
      weighted: weighted,
      rows: courses,
      credits: term.credits,
      points: term.points,
      gpaRaw: term.raw,
      gpa: capped(term.raw, scaleId, 'term'),
      graded: graded,
      courses: courses.length,
      unweighted: { credits: plain.credits, points: plain.points, gpa: plain.raw },
      weightedTotal: { credits: boosted.credits, points: boosted.points, gpa: boosted.raw },
      cumulative: cumulative,
      hasPrior: hasPrior
    };
  }

  /* --------------------------------------------------- what the next term needs
   *
   * The record so far (heldCredits, heldPoints) plus the next term has to reach
   * the goal:  need = (goal × (held + next) − heldPoints) ÷ next.
   * The highest reachable figure is the same expression with a perfect term,
   * which is how a page can say an aim has become arithmetically impossible
   * instead of quietly printing a number above the scale.
   */
  function target(input) {
    var opts = input || {};
    var scale = scaleById(opts.scale);
    var weighted = !!opts.weighted;
    var next = num(opts.nextCredits);
    var goal = num(opts.goal);
    var heldCredits = num(opts.heldCredits);
    var heldPoints = num(opts.heldPoints);

    if (!isFinite(goal) || goal < 0) return { valid: false, reason: 'Enter a target GPA.' };
    if (!isFinite(next) || next <= 0) return { valid: false, reason: 'Enter the credits the next term will carry.' };

    var haveCredits = isFinite(heldCredits) && heldCredits > 0 ? heldCredits : 0;
    var havePoints = haveCredits > 0 && isFinite(heldPoints) ? heldPoints : 0;
    var haveGpa = haveCredits > 0 ? havePoints / haveCredits : 0;

    var need = (goal * (haveCredits + next) - havePoints) / next;
    var top = scale.cap || scale.top;
    if (weighted) top += Math.max.apply(null, LEVELS.map(function (l) { return l.bonus; }));
    var best = (havePoints + top * next) / (haveCredits + next);
    var ceiling = scale.cap || scale.top;

    return {
      valid: true,
      need: need,
      best: best,
      top: top,
      ceiling: ceiling,
      possible: need <= top + 1e-9,
      alreadyThere: need <= 0,
      goal: goal,
      nextCredits: next,
      heldCredits: haveCredits,
      heldPoints: havePoints,
      heldGpa: haveGpa
    };
  }

  /* ------------------------------------------------------------- exporting */

  root.GPACore = {
    SCALES: SCALES,
    LEVELS: LEVELS,
    TABLES: TABLES,
    scaleById: scaleById,
    levelById: levelById,
    gradeList: gradeList,
    basePoints: basePoints,
    resolve: resolve,
    compute: compute,
    target: target,
    num: num,
    round: round,
    clamp: clamp,
    fmt: fmt,
    trimNumber: trimNumber
  };
})(typeof window !== 'undefined' ? window : this);
