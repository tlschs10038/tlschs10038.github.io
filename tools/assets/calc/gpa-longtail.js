/* Long-tail GPA pages — one small script for every school and job page.
 *
 * The arithmetic is not here: it lives in ../../gpa-calculator/core.js, the
 * same engine the main calculator uses. This file reads the preset from
 * window.GPA_LT, builds the few fields the page needs, and paints the result.
 * Nothing is stored and nothing is requested.
 */
(function () {
  'use strict';

  var CFG = window.GPA_LT || {};
  var Core = window.GPACore;
  if (!Core) return;

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function set(sel, text) {
    var node = $(sel);
    if (node) node.textContent = text;
  }

  function course(o) {
    return {
      name: o.name || '',
      credits: o.credits === undefined ? '' : String(o.credits),
      grade: o.grade || '',
      level: Core.levelById(o.level).id
    };
  }

  function presetList() {
    return (CFG.courses || []).map(course);
  }

  var state = {
    scale: CFG.scale || '4.0',
    weighted: !!CFG.weighted,
    courses: presetList(),
    prior: CFG.prior ? { gpa: String(CFG.prior.gpa || ''), credits: String(CFG.prior.credits || '') } : null
  };

  var host = $('#ltCourses');
  var rows = [];

  /* ------------------------------------------------------------------ rows */

  function gradeSelect(value) {
    var select = el('select');
    select.setAttribute('aria-label', 'Grade');
    var empty = el('option', null, '—');
    empty.value = '';
    select.appendChild(empty);
    Core.gradeList(state.scale).forEach(function (grade) {
      var option = el('option', null, grade);
      option.value = grade;
      if (grade === value) option.selected = true;
      select.appendChild(option);
    });
    return select;
  }

  function levelSelect(value) {
    var select = el('select');
    select.setAttribute('aria-label', 'Course level');
    Core.LEVELS.forEach(function (level) {
      var option = el('option', null, level.short || level.label);
      option.value = level.id;
      if (level.id === value) option.selected = true;
      select.appendChild(option);
    });
    return select;
  }

  function buildRows() {
    if (!host) return;
    host.textContent = '';
    rows = [];
    state.courses.forEach(function (item, index) {
      var row = el('div', 'gpa-row gpa-row--lt');
      if (CFG.levels) row.classList.add('has-level');

      var nameWrap = el('div', 'gpa-name');
      nameWrap.appendChild(el('span', 'gpa-k', 'Course'));
      var name = el('input');
      name.type = 'text';
      name.value = item.name;
      name.placeholder = 'Course name';
      name.autocomplete = 'off';
      name.setAttribute('aria-label', 'Course ' + (index + 1));
      nameWrap.appendChild(name);
      row.appendChild(nameWrap);

      if (CFG.levels) {
        var levelWrap = el('div', 'gpa-level');
        levelWrap.appendChild(el('span', 'gpa-k', 'Level'));
        var level = levelSelect(item.level);
        levelWrap.appendChild(level);
        row.appendChild(levelWrap);
        level.addEventListener('change', function () { item.level = level.value; render(); });
      }

      var creditWrap = el('div', 'gpa-credits');
      creditWrap.appendChild(el('span', 'gpa-k', 'Credits'));
      var credits = el('input');
      credits.type = 'text';
      credits.inputMode = 'decimal';
      credits.value = item.credits;
      credits.autocomplete = 'off';
      credits.setAttribute('aria-label', 'Course ' + (index + 1) + ' credits');
      creditWrap.appendChild(credits);
      row.appendChild(creditWrap);

      var gradeWrap = el('div', 'gpa-grade');
      gradeWrap.appendChild(el('span', 'gpa-k', 'Grade'));
      var grade = gradeSelect(item.grade);
      gradeWrap.appendChild(grade);
      row.appendChild(gradeWrap);

      var points = el('div', 'gpa-points');
      var main = el('b', null, '—');
      var sub = el('span', null, '');
      points.appendChild(main);
      points.appendChild(sub);
      row.appendChild(points);

      name.addEventListener('input', function () { item.name = name.value; render(); });
      credits.addEventListener('input', function () {
        var clean = credits.value.replace(/[^0-9.]/g, '');
        var parts = clean.split('.');
        if (parts.length > 2) clean = parts[0] + '.' + parts.slice(1).join('');
        if (clean !== credits.value) credits.value = clean;
        item.credits = clean;
        render();
      });
      grade.addEventListener('change', function () { item.grade = grade.value; render(); });

      host.appendChild(row);
      rows.push({ points: main, sub: sub, row: row });
    });
  }

  /* ---------------------------------------------------------------- render */

  function compute() {
    return Core.compute({
      scale: state.scale,
      weighted: state.weighted,
      courses: state.courses,
      priorGpa: state.prior ? state.prior.gpa : '',
      priorCredits: state.prior ? state.prior.credits : ''
    });
  }

  function paintBreakdown(result) {
    var list = $('#ltBreakdown');
    if (!list) return;
    list.textContent = '';
    result.rows.forEach(function (row) {
      var li = el('li');
      var k = el('span', 'k', row.name || 'Untitled course');
      k.appendChild(el('small', null, row.counted
        ? Core.trimNumber(row.credits) + ' cr × ' + row.points.toFixed(2) + ' a credit' +
          (row.bonus > 0 ? ' (includes +' + row.bonus.toFixed(2) + ' weighting)' : '')
        : (row.grade ? 'no credit value, not counted' : 'no grade yet, not counted')));
      li.appendChild(k);
      li.appendChild(el('span', 'v', row.counted ? row.quality.toFixed(2) : '—'));
      if (!row.counted) li.classList.add('is-muted');
      list.appendChild(li);
    });
    var total = el('li');
    total.className = 'is-total';
    total.appendChild(el('span', 'k', 'Grade points ÷ credits'));
    total.appendChild(el('span', 'v', result.credits
      ? result.points.toFixed(2) + ' ÷ ' + Core.trimNumber(result.credits)
      : '—'));
    list.appendChild(total);
  }

  function paintCumulative(result) {
    var card = $('#ltCumCard');
    if (!card) return;
    var cum = result.cumulative;
    if (!cum) {
      card.hidden = true;
      return;
    }
    card.hidden = false;
    set('#ltCum', cum.gpa.toFixed(2));
    set('#ltCumNote', 'Carried forward from ' + cum.priorGpa.toFixed(2) + ' over ' +
      Core.trimNumber(cum.priorCredits) + ' credits: ' + cum.points.toFixed(2) + ' grade points over ' +
      Core.trimNumber(cum.credits) + ' credits. One term moves a record like this by ' +
      (cum.gpa - cum.priorGpa >= 0 ? '+' : '−') + Math.abs(cum.gpa - cum.priorGpa).toFixed(2) + '.');
    var cap = $('#ltCumCap');
    if (cap) {
      var capped = cum.raw !== null && cum.gpa !== null && cum.raw - cum.gpa > 0.0005;
      cap.hidden = !capped;
      if (capped) {
        cap.textContent = 'Arizona State caps the cumulative GPA at 4.00: the raw average is ' +
          cum.raw.toFixed(2) + ', recorded as ' + cum.gpa.toFixed(2) + '.';
      }
    }
  }

  function paintModes(result) {
    $$('[data-mode]').forEach(function (btn) {
      var on = btn.getAttribute('data-mode') === (state.weighted ? 'weighted' : 'unweighted');
      btn.classList.add('seg-btn');
      btn.classList.toggle('is-on', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    set('#ltModeNote', result.weighted
      ? 'Weighted: honors +0.50 a credit, AP, IB and dual enrolment +1.00.'
      : 'Unweighted: every course counts the same, whatever its level.');
  }

  function render() {
    var result = compute();
    var scale = Core.SCALES[result.scale];

    result.rows.forEach(function (row, index) {
      var target = rows[index];
      if (!target) return;
      target.points.textContent = row.counted ? row.points.toFixed(2) : '—';
      target.sub.textContent = row.counted ? row.quality.toFixed(2) + ' pts' : '';
      target.row.classList.toggle('is-off', !row.counted);
    });

    var label = CFG.plain
      ? ((CFG.label || 'Term') + ' · ' + scale.label)
      : ((CFG.label ? CFG.label + ' · ' : '') + (result.weighted ? 'weighted' : 'unweighted') + ' · ' + scale.label);
    set('#ltSummaryLabel', label);

    set('[data-out="gpa"]', result.credits ? result.gpa.toFixed(2) : '—');
    set('[data-out="points"]', result.points.toFixed(2));
    set('[data-out="credits"]', Core.trimNumber(result.credits));
    set('[data-out="unweighted"]', result.unweighted.gpa === null ? '—' : result.unweighted.gpa.toFixed(2));
    set('[data-out="weighted"]', result.weightedTotal.gpa === null ? '—' : result.weightedTotal.gpa.toFixed(2));

    set('#ltReal', result.credits
      ? result.graded + ' of ' + result.courses + ' courses counted · ' + Core.trimNumber(result.credits) + ' credits'
      : 'No graded credits yet');

    var bonus = result.weightedTotal.points - result.unweighted.points;
    var note;
    if (!result.credits) {
      note = 'Put in a grade and a credit value, or press “Load the example” to bring back the schedule this page came with.';
    } else if (CFG.plain) {
      note = result.points.toFixed(2) + ' grade points over ' + Core.trimNumber(result.credits) + ' credits.' +
        (CFG.noteTail ? ' ' + CFG.noteTail : '');
    } else if (result.weighted && bonus > 0.004) {
      note = result.points.toFixed(2) + ' grade points over ' + Core.trimNumber(result.credits) + ' credits, ' +
        bonus.toFixed(2) + ' of them from weighting. Unweighted, the same grades read ' + result.unweighted.gpa.toFixed(2) + '.';
    } else {
      note = result.points.toFixed(2) + ' grade points over ' + Core.trimNumber(result.credits) + ' credits. ' +
        (Math.abs((result.weightedTotal.gpa || 0) - (result.unweighted.gpa || 0)) > 0.004
          ? 'With the usual honors and AP bonuses this schedule would read ' + result.weightedTotal.gpa.toFixed(2) + '.'
          : 'No course in this schedule carries a weighting bonus.');
    }
    set('#ltNote', note);

    set('#ltLive', result.credits
      ? 'GPA ' + result.gpa.toFixed(2) + ' over ' + Core.trimNumber(result.credits) + ' credits.'
      : 'No graded credits.');

    paintBreakdown(result);
    paintCumulative(result);
    paintModes(result);
  }

  /* --------------------------------------------------------------- controls */

  /* On the cumulative page the record being carried forward is editable, so it
     is read from two fields instead of from the preset. */
  var priorGpaInput = $('#ltPriorGpa');
  var priorCreditsInput = $('#ltPriorCredits');
  if (state.prior && priorGpaInput && priorCreditsInput) {
    priorGpaInput.value = state.prior.gpa;
    priorCreditsInput.value = state.prior.credits;
    function readPrior() {
      state.prior = { gpa: priorGpaInput.value, credits: priorCreditsInput.value };
      render();
    }
    priorGpaInput.addEventListener('input', readPrior);
    priorCreditsInput.addEventListener('input', readPrior);
  }

  var resetBtn = $('#ltReset');
  if (resetBtn) {
    resetBtn.addEventListener('click', function () {
      state.courses = presetList();
      state.weighted = !!CFG.weighted;
      if (state.prior && priorGpaInput && priorCreditsInput) {
        state.prior = { gpa: String(CFG.prior.gpa || ''), credits: String(CFG.prior.credits || '') };
        priorGpaInput.value = state.prior.gpa;
        priorCreditsInput.value = state.prior.credits;
      }
      buildRows();
      render();
    });
  }

  var clearBtn = $('#ltClear');
  if (clearBtn) {
    clearBtn.addEventListener('click', function () {
      state.courses = state.courses.map(function (item) {
        return { name: item.name, credits: item.credits, grade: '', level: item.level };
      });
      buildRows();
      render();
    });
  }

  $$('[data-mode]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      state.weighted = btn.getAttribute('data-mode') === 'weighted';
      render();
    });
  });

  var addBtn = $('#ltAdd');
  if (addBtn) {
    addBtn.addEventListener('click', function () {
      state.courses.push({ name: '', credits: '3', grade: '', level: 'regular' });
      buildRows();
      render();
      var last = host.querySelector('.gpa-row:last-child .gpa-name input');
      if (last) last.focus();
    });
  }

  buildRows();
  render();
})();
