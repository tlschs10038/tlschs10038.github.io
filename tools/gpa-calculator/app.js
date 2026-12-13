/* GPA calculator — the page around GPACore.
 *
 * State lives in one object and is written to localStorage on every change.
 * Rows are rebuilt only when their shape changes (a course added or removed,
 * or the grade list replaced by another scale); typing only repaints the
 * numbers, so the caret never jumps.
 */
(function () {
  'use strict';

  var Core = window.GPACore;
  if (!Core) return;

  var KEY = 'tools.gpa.v1';
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  var SAMPLE = {
    scale: '4.0',
    weighted: false,
    courses: [
      { name: 'Organic Chemistry I', credits: '4', grade: 'B+', level: 'regular' },
      { name: 'Calculus II', credits: '4', grade: 'A-', level: 'regular' },
      { name: 'Technical Writing', credits: '3', grade: 'A', level: 'regular' },
      { name: 'Physics lab', credits: '1', grade: 'A', level: 'regular' },
      { name: 'Spanish Conversation', credits: '3', grade: 'B', level: 'regular' }
    ],
    prior: { gpa: '3.42', credits: '48' },
    goal: { gpa: '3.50', credits: '15' }
  };

  var state = null;
  var rows = [];          /* { root, name, credits, grade, level, points, quality } */
  var list = $('#courseList');

  /* ------------------------------------------------------------- storage */

  function clone(value) { return JSON.parse(JSON.stringify(value)); }

  function blankCourse() {
    return { name: '', credits: '3', grade: '', level: 'regular' };
  }

  function load() {
    var saved = null;
    try {
      saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    } catch (e) { saved = null; }
    if (!saved || !Array.isArray(saved.courses)) return clone(SAMPLE);
    return {
      scale: Core.SCALES[saved.scale] ? saved.scale : '4.0',
      weighted: !!saved.weighted,
      courses: saved.courses.map(function (c) {
        return {
          name: String(c.name || ''),
          credits: c.credits === undefined || c.credits === null ? '' : String(c.credits),
          grade: String(c.grade || ''),
          level: Core.levelById(c.level).id
        };
      }),
      prior: { gpa: String((saved.prior && saved.prior.gpa) || ''), credits: String((saved.prior && saved.prior.credits) || '') },
      goal: { gpa: String((saved.goal && saved.goal.gpa) || ''), credits: String((saved.goal && saved.goal.credits) || '') }
    };
  }

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {}
  }

  /* --------------------------------------------------------------- helpers */

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function setText(sel, text) {
    var node = $(sel);
    if (node) node.textContent = text;
  }

  function signed(value, digits) {
    var d = digits === undefined ? 2 : digits;
    if (!isFinite(value)) return '—';
    var text = Math.abs(value).toFixed(d);
    if (Number(text) === 0) return '±0.00';
    return (value > 0 ? '+' : '−') + text;
  }

  var toastTimer = null;
  function toast(message) {
    var node = $('#toast');
    if (!node) return;
    node.textContent = message;
    node.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { node.classList.remove('is-on'); }, 2200);
  }

  /* ------------------------------------------------------------ grade table */

  function paintGradeTable() {
    var host = $('#gradeTable');
    if (!host) return;
    host.textContent = '';
    var scaleId = state.scale;
    var list = Core.gradeList(scaleId);
    list.forEach(function (grade) {
      var base = Core.basePoints(scaleId, grade);
      var cell = el('div');
      cell.appendChild(el('b', null, grade));
      cell.appendChild(el('span', null, base.toFixed(2)));
      host.appendChild(cell);
    });
  }

  function paintHints() {
    var scale = Core.SCALES[state.scale];
    setText('#scaleHint', scale.note);
    setText('#modeHint', state.weighted
      ? 'Honors +0.50 a credit, AP, IB and dual enrolment +1.00. The unweighted figure is shown too.'
      : 'Every course counts the same, whatever its level.');
    var modeNote = $('#modeLabel');
    if (modeNote) modeNote.textContent = 'Weighting';
    $$('[data-mode]').forEach(function (btn) {
      var on = btn.getAttribute('data-mode') === (state.weighted ? 'weighted' : 'unweighted');
      btn.classList.toggle('is-on', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      btn.disabled = !!(state.scale === 'ut' || state.scale === 'asu');
    });
  }

  /* ------------------------------------------------------------- the rows */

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

  function courseRow(course, index) {
    var root = el('div', 'gpa-row');

    var nameWrap = el('div', 'gpa-name');
    nameWrap.appendChild(el('span', 'gpa-k', 'Course'));
    var name = el('input');
    name.type = 'text';
    name.value = course.name;
    name.placeholder = 'Course name';
    name.setAttribute('aria-label', 'Course ' + (index + 1) + ' name');
    name.autocomplete = 'off';
    nameWrap.appendChild(name);

    var levelWrap = el('div', 'gpa-level');
    levelWrap.appendChild(el('span', 'gpa-k', 'Level'));
    var level = levelSelect(course.level);
    levelWrap.appendChild(level);

    var creditWrap = el('div', 'gpa-credits');
    creditWrap.appendChild(el('span', 'gpa-k', 'Credits'));
    var credits = el('input');
    credits.type = 'text';
    credits.inputMode = 'decimal';
    credits.value = course.credits;
    credits.placeholder = '0';
    credits.autocomplete = 'off';
    credits.setAttribute('aria-label', 'Course ' + (index + 1) + ' credits');
    creditWrap.appendChild(credits);

    var gradeWrap = el('div', 'gpa-grade');
    gradeWrap.appendChild(el('span', 'gpa-k', 'Grade'));
    var grade = gradeSelect(course.grade);
    gradeWrap.appendChild(grade);

    var points = el('div', 'gpa-points');
    var pointsMain = el('b', null, '—');
    var pointsSub = el('span', null, '');
    points.appendChild(pointsMain);
    points.appendChild(pointsSub);

    var actions = el('div', 'gpa-actions');
    var dup = el('button', 'icon-btn', '⧉');
    dup.type = 'button';
    dup.title = 'Duplicate this course';
    dup.setAttribute('aria-label', 'Duplicate course ' + (index + 1));
    var del = el('button', 'icon-btn', '✕');
    del.type = 'button';
    del.title = 'Remove this course';
    del.setAttribute('aria-label', 'Remove course ' + (index + 1));
    actions.appendChild(dup);
    actions.appendChild(del);

    root.appendChild(nameWrap);
    root.appendChild(levelWrap);
    root.appendChild(creditWrap);
    root.appendChild(gradeWrap);
    root.appendChild(points);
    root.appendChild(actions);

    name.addEventListener('input', function () { course.name = name.value; save(); });
    credits.addEventListener('input', function () {
      var clean = credits.value.replace(/[^0-9.]/g, '');
      var parts = clean.split('.');
      if (parts.length > 2) clean = parts[0] + '.' + parts.slice(1).join('');
      if (clean !== credits.value) credits.value = clean;
      course.credits = clean;
      save();
      render();
    });
    grade.addEventListener('change', function () { course.grade = grade.value; save(); render(); });
    level.addEventListener('change', function () { course.level = level.value; save(); render(); });

    dup.addEventListener('click', function () {
      state.courses.splice(index + 1, 0, {
        name: course.name, credits: course.credits, grade: course.grade, level: course.level
      });
      save();
      buildRows();
      render();
      toast('Course duplicated');
    });
    del.addEventListener('click', function () {
      if (state.courses.length <= 1) {
        state.courses[0] = blankCourse();
      } else {
        state.courses.splice(index, 1);
      }
      save();
      buildRows();
      render();
    });

    return {
      root: root,
      points: pointsMain,
      quality: pointsSub,
      course: course
    };
  }

  function buildRows() {
    if (!list) return;
    list.textContent = '';
    rows = [];
    if (!state.courses.length) state.courses.push(blankCourse());
    state.courses.forEach(function (course, index) {
      var row = courseRow(course, index);
      rows.push(row);
      list.appendChild(row.root);
    });
  }

  /* -------------------------------------------------------------- painting */

  function paintRows(result) {
    result.rows.forEach(function (row, index) {
      var target = rows[index];
      if (!target) return;
      if (row.counted) {
        target.points.textContent = row.points.toFixed(2);
        target.quality.textContent = row.quality.toFixed(2) + ' pts';
        target.root.classList.remove('is-off');
      } else {
        target.points.textContent = '—';
        target.quality.textContent = row.grade ? 'no credit' : 'no grade';
        target.root.classList.add('is-off');
      }
    });
  }

  function paintSummary(result) {
    var scale = Core.SCALES[result.scale];
    var label = 'This term · ' + (result.weighted ? 'weighted' : 'unweighted') + ' · ' + scale.label;
    setText('#summaryLabel', label);

    if (!result.credits) {
      setText('[data-out="gpa"]', '—');
      setText('#summaryReal', 'No graded credits yet');
      setText('[data-out="points"]', '0.00');
      setText('[data-out="credits"]', '0');
      setText('[data-out="unweighted"]', '—');
      setText('[data-out="weighted"]', '—');
      setText('#summaryNote', 'Add a grade and a credit value to a course, and the average appears here.');
      return;
    }

    setText('[data-out="gpa"]', result.gpa.toFixed(2));
    setText('#summaryReal', result.graded + ' of ' + result.courses + ' courses graded · ' + Core.trimNumber(result.credits) + ' credits');
    setText('[data-out="points"]', result.points.toFixed(2));
    setText('[data-out="credits"]', Core.trimNumber(result.credits));
    setText('[data-out="unweighted"]', result.unweighted.gpa === null ? '—' : result.unweighted.gpa.toFixed(2));
    setText('[data-out="weighted"]', result.weightedTotal.gpa === null ? '—' : result.weightedTotal.gpa.toFixed(2));

    var bonus = result.weightedTotal.points - result.unweighted.points;
    var note = result.points.toFixed(2) + ' grade points over ' + Core.trimNumber(result.credits) + ' credits';
    if (result.weighted && bonus > 0.004) {
      note += '. Weighting added ' + bonus.toFixed(2) + ' points, which is ' + (bonus / result.credits).toFixed(2) + ' on the average.';
    } else if (!result.weighted && Math.abs(result.weightedTotal.gpa - result.unweighted.gpa) > 0.004) {
      note += '. With the usual honors and AP bonuses this record would read ' + result.weightedTotal.gpa.toFixed(2) + '.';
    } else {
      note += '. No course here carries a weighting bonus.';
    }
    setText('#summaryNote', note);
  }

  function paintCumulative(result) {
    var cum = result.cumulative;
    var card = $('#cumulativeCard');
    if (!card) return;

    if (!cum) {
      setText('[data-out="priorPoints"]', '—');
      setText('[data-out="termPoints"]', result.points.toFixed(2));
      setText('[data-out="cumGpa"]', '—');
      setText('[data-out="cumDelta"]', '—');
      setText('#priorBasis', 'add a GPA so far');
      setText('#termBasis', Core.trimNumber(result.credits) + ' credits this term');
      setText('#cumBasis', 'nothing to carry it onto');
      setText('#cumNote', 'Enter the GPA you hold and the credits behind it on the left, and this card carries the record forward.');
      var capNote = $('#capNote');
      if (capNote) capNote.hidden = true;
      return;
    }

    var priorPoints = cum.priorGpa * cum.priorCredits;
    setText('[data-out="priorPoints"]', priorPoints.toFixed(2));
    setText('[data-out="termPoints"]', result.points.toFixed(2));
    setText('[data-out="cumGpa"]', cum.gpa === null ? '—' : cum.gpa.toFixed(2));
    setText('[data-out="cumDelta"]', signed((cum.gpa === null ? 0 : cum.gpa) - cum.priorGpa));
    setText('#priorBasis', cum.priorGpa.toFixed(2) + ' × ' + Core.trimNumber(cum.priorCredits) + ' credits');
    setText('#termBasis', result.points.toFixed(2) + ' over ' + Core.trimNumber(result.credits) + ' credits');
    setText('#cumBasis', cum.points.toFixed(2) + ' ÷ ' + Core.trimNumber(cum.credits) + ' credits');

    var share = cum.credits > 0 ? result.credits / cum.credits : 0;
    setText('#cumNote', 'A record is grade points over credits, so this term carries ' +
      Math.round(share * 100) + '% of the new total. The same term against a longer record would move it less.');

    var capNote = $('#capNote');
    if (capNote) {
      var capped = cum.raw !== null && cum.gpa !== null && cum.raw - cum.gpa > 0.0005;
      capNote.hidden = !capped;
      if (capped) {
        capNote.textContent = 'Arizona State caps the cumulative GPA at 4.00. The raw average is ' +
          cum.raw.toFixed(2) + ', recorded as ' + cum.gpa.toFixed(2) + '.';
      }
    }
  }

  function paintGoal(result) {
    var text = $('#goalText');
    var formula = $('#goalFormula');
    if (!text) return;

    var goal = Core.target({
      scale: result.scale,
      weighted: result.weighted,
      heldCredits: (result.cumulative ? result.cumulative.credits : result.credits),
      heldPoints: (result.cumulative ? result.cumulative.points : result.points),
      nextCredits: state.goal.credits,
      goal: state.goal.gpa
    });

    if (!goal.valid) {
      text.textContent = goal.reason || 'Enter a target and next term\'s credits.';
      formula.textContent = '';
      return;
    }

    var scale = Core.SCALES[result.scale];
    var topLabel = (scale.cap || scale.top).toFixed(2);
    var totalCredits = Core.trimNumber(goal.heldCredits + goal.nextCredits);
    var html;

    if (goal.alreadyThere) {
      var floor = goal.heldCredits > 0 ? goal.heldPoints / (goal.heldCredits + goal.nextCredits) : 0;
      html = 'Already secured. The ' + goal.goal.toFixed(2) + ' goal survives even a term at 0.00, which would leave ' +
        floor.toFixed(2) + '. Everything above that only adds margin.';
      formula.textContent = '( ' + goal.goal.toFixed(2) + ' × ' + totalCredits + ' − ' + goal.heldPoints.toFixed(2) +
        ' ) ÷ ' + Core.trimNumber(goal.nextCredits) + ' = ' + goal.need.toFixed(2) + ', below zero';
    } else if (!goal.possible) {
      var gap = goal.goal - goal.best;
      var extra = '';
      if (goal.top > goal.goal && goal.heldCredits) {
        var creditsNeeded = (goal.goal * goal.heldCredits - goal.heldPoints) / (goal.top - goal.goal);
        if (isFinite(creditsNeeded) && creditsNeeded > goal.nextCredits) {
          extra = ' At a perfect ' + topLabel + ' every term, about ' + Math.ceil(creditsNeeded) +
            ' credits from now would be needed, not ' + Core.trimNumber(goal.nextCredits) + '.';
        }
      }
      html = '<span class="is-bad">Out of reach in one term.</span> Even a ' + topLabel + ' term would leave ' +
        goal.best.toFixed(2) + ', ' + gap.toFixed(2) + ' short of ' + goal.goal.toFixed(2) + '.' + extra +
        ' More terms, a lower target, or your school\'s repeat and forgiveness rules are the ways left.';
      formula.textContent = 'best possible = ( ' + goal.heldPoints.toFixed(2) + ' + ' +
        topLabel + ' × ' + Core.trimNumber(goal.nextCredits) + ' ) ÷ ' + totalCredits + ' = ' + goal.best.toFixed(2);
    } else {
      html = 'To reach <b>' + goal.goal.toFixed(2) + '</b> after the next ' + Core.trimNumber(goal.nextCredits) +
        ' credits, that term has to average <b>' + goal.need.toFixed(2) + '</b>. A perfect ' + topLabel +
        ' term would leave you at ' + goal.best.toFixed(2) + '.';
      formula.textContent = '( ' + goal.goal.toFixed(2) + ' × ' + totalCredits + ' − ' +
        goal.heldPoints.toFixed(2) + ' ) ÷ ' + Core.trimNumber(goal.nextCredits) +
        ' = ' + goal.need.toFixed(2);
    }

    text.innerHTML = html;
  }

  function paintLevels(result) {
    var host = $('#levelList');
    if (!host) return;
    host.textContent = '';
    var byLevel = {};
    result.rows.forEach(function (row) {
      if (!row.counted) return;
      var key = row.level;
      if (!byLevel[key]) byLevel[key] = { label: row.levelLabel, credits: 0, bonus: 0, points: 0 };
      byLevel[key].credits += row.credits;
      byLevel[key].bonus += row.bonus * row.credits;
      byLevel[key].points += row.quality;
    });

    var keys = Object.keys(byLevel);
    if (!keys.length) {
      var li = el('li');
      li.appendChild(el('span', 'k', 'Nothing counted yet'));
      li.appendChild(el('span', 'v', '—'));
      host.appendChild(li);
      setText('#levelBasisHint', 'Courses without a grade or credit are left out, so this list can stay empty.');
      return;
    }

    var order = Core.LEVELS.map(function (l) { return l.id; });
    keys.sort(function (a, b) { return order.indexOf(a) - order.indexOf(b); });
    keys.forEach(function (key) {
      var bucket = byLevel[key];
      var li = el('li');
      var k = el('span', 'k', bucket.label + ' credit' + (bucket.credits === 1 ? '' : 's'));
      var small = el('small', null, bucket.bonus > 0
        ? 'includes ' + bucket.bonus.toFixed(2) + ' bonus points'
        : 'no bonus');
      k.appendChild(small);
      li.appendChild(k);
      li.appendChild(el('span', 'v', Core.trimNumber(bucket.credits) + ' cr · ' + bucket.points.toFixed(2) + ' pts'));
      host.appendChild(li);
    });

    var total = el('li');
    total.className = 'is-total';
    total.appendChild(el('span', 'k', 'Graded credits'));
    total.appendChild(el('span', 'v', Core.trimNumber(result.credits) + ' · ' + result.points.toFixed(2) + ' pts'));
    host.appendChild(total);

    setText('#levelBasisHint', result.weighted
      ? 'The bonus is added per credit, so a 4-credit AP course gains twice what a 2-credit AP course does.'
      : 'Switch to weighted to see the bonus each level is adding.');
  }

  function paintLive(result) {
    var node = $('#liveResult');
    if (!node) return;
    if (!result.credits) { node.textContent = 'No graded credits yet.'; return; }
    node.textContent = 'Term GPA ' + result.gpa.toFixed(2) + ' over ' + Core.trimNumber(result.credits) +
      ' credits' + (result.cumulative ? ', cumulative ' + result.cumulative.gpa.toFixed(2) : '') + '.';
  }

  function render() {
    var result = Core.compute({
      scale: state.scale,
      weighted: state.weighted,
      courses: state.courses,
      priorGpa: state.prior.gpa,
      priorCredits: state.prior.credits
    });
    paintRows(result);
    paintSummary(result);
    paintCumulative(result);
    paintGoal(result);
    paintLevels(result);
    paintLive(result);
  }

  /* ------------------------------------------------------------- controls */

  function buildState() {
    /* Called after a structural change: repaint everything that depends on
       the scale, then the result. */
    paintHints();
    paintGradeTable();
    buildRows();
    render();
  }

  var scaleSelect = $('#scale');
  if (scaleSelect) {
    scaleSelect.addEventListener('change', function () {
      state.scale = scaleSelect.value;
      if (state.scale === 'ut' || state.scale === 'asu') state.weighted = false;
      save();
      buildState();
    });
  }

  $$('[data-mode]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var mode = btn.getAttribute('data-mode');
      if (mode === 'weighted' && (state.scale === 'ut' || state.scale === 'asu')) {
        toast('This school\'s table does not weight advanced courses');
        return;
      }
      state.weighted = mode === 'weighted';
      save();
      buildState();
    });
  });

  ['priorGpa', 'priorCredits', 'goalGpa', 'goalCredits'].forEach(function (id) {
    var node = document.getElementById(id);
    if (!node) return;
    node.addEventListener('input', function () {
      var clean = node.value.replace(/[^0-9.]/g, '');
      var parts = clean.split('.');
      if (parts.length > 2) clean = parts[0] + '.' + parts.slice(1).join('');
      if (clean !== node.value) node.value = clean;
      if (id === 'priorGpa') state.prior.gpa = clean;
      if (id === 'priorCredits') state.prior.credits = clean;
      if (id === 'goalGpa') state.goal.gpa = clean;
      if (id === 'goalCredits') state.goal.credits = clean;
      save();
      render();
    });
  });

  var addBtn = $('#addBtn');
  if (addBtn) {
    addBtn.addEventListener('click', function () {
      state.courses.push(blankCourse());
      save();
      buildRows();
      render();
      var lastInput = list.querySelector('.gpa-row:last-child .gpa-name input');
      if (lastInput) lastInput.focus();
    });
  }

  var addHonorsBtn = $('#addHonorsBtn');
  if (addHonorsBtn) {
    addHonorsBtn.addEventListener('click', function () {
      /* An AP course only makes sense against a weighting bonus, so this button
         switches the table to 4.0 and the mode to weighted if it has to. */
      if (state.scale === 'ut' || state.scale === 'asu') {
        state.scale = '4.0';
        if (scaleSelect) scaleSelect.value = '4.0';
      }
      state.weighted = true;
      state.courses.push({ name: 'AP ', credits: '1', grade: '', level: 'ap' });
      save();
      buildState();
      var lastInput = list.querySelector('.gpa-row:last-child .gpa-name input');
      if (lastInput) {
        lastInput.focus();
        lastInput.setSelectionRange(lastInput.value.length, lastInput.value.length);
      }
    });
  }

  var sampleBtn = $('#sampleBtn');
  if (sampleBtn) {
    sampleBtn.addEventListener('click', function () {
      state = clone(SAMPLE);
      syncInputs();
      buildState();
      toast('Sample term loaded');
    });
  }

  var clearBtn = $('#clearBtn');
  if (clearBtn) {
    clearBtn.addEventListener('click', function () {
      state.courses = [blankCourse(), blankCourse(), blankCourse()];
      save();
      buildRows();
      render();
      toast('Courses cleared');
    });
  }

  var resetBtn = $('#resetBtn');
  if (resetBtn) {
    resetBtn.addEventListener('click', function () {
      state = {
        scale: '4.0', weighted: false,
        courses: [blankCourse(), blankCourse(), blankCourse()],
        prior: { gpa: '', credits: '' },
        goal: { gpa: '', credits: '' }
      };
      try { localStorage.removeItem(KEY); } catch (e) {}
      syncInputs();
      buildState();
      toast('Reset');
    });
  }

  var copyBtn = $('#copyBtn');
  if (copyBtn) {
    copyBtn.addEventListener('click', function () {
      var result = Core.compute({
        scale: state.scale, weighted: state.weighted, courses: state.courses,
        priorGpa: state.prior.gpa, priorCredits: state.prior.credits
      });
      var scale = Core.SCALES[result.scale];
      var lines = [];
      lines.push('GPA — ' + (result.weighted ? 'weighted' : 'unweighted') + ', ' + scale.label);
      if (!result.credits) {
        lines.push('No graded credits yet.');
      } else {
        lines.push('Term GPA: ' + result.gpa.toFixed(2) + '  (' + result.points.toFixed(2) + ' grade points / ' + Core.trimNumber(result.credits) + ' credits)');
        lines.push('Unweighted: ' + result.unweighted.gpa.toFixed(2) + '   Weighted: ' + result.weightedTotal.gpa.toFixed(2));
        lines.push('');
        result.rows.forEach(function (row) {
          if (!row.counted) {
            lines.push('- ' + (row.name || 'Untitled') + ': not counted');
            return;
          }
          lines.push('- ' + (row.name || 'Untitled') + ' | ' + row.levelLabel + ' | ' + Core.trimNumber(row.credits) +
            ' cr | ' + row.grade + ' | ' + row.points.toFixed(2) + ' pts = ' + row.quality.toFixed(2));
        });
        if (result.cumulative) {
          lines.push('');
          lines.push('Cumulative: ' + result.cumulative.gpa.toFixed(2) + ' over ' + Core.trimNumber(result.cumulative.credits) +
            ' credits (was ' + result.cumulative.priorGpa.toFixed(2) + ' over ' + Core.trimNumber(result.cumulative.priorCredits) + ')');
        }
      }
      lines.push('');
      lines.push('Calculated at https://tlschs10038.github.io/tools/gpa-calculator/');

      var text = lines.join('\n');
      function done() {
        copyBtn.classList.add('done');
        copyBtn.textContent = 'Copied';
        toast('Summary copied');
        setTimeout(function () {
          copyBtn.classList.remove('done');
          copyBtn.textContent = 'Copy summary';
        }, 1800);
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, fallback);
      } else {
        fallback();
      }
      function fallback() {
        var area = document.createElement('textarea');
        area.value = text;
        area.setAttribute('readonly', '');
        area.style.position = 'fixed';
        area.style.opacity = '0';
        document.body.appendChild(area);
        area.select();
        try { document.execCommand('copy'); done(); } catch (e) { toast('Copy failed — select the text instead'); }
        document.body.removeChild(area);
      }
    });
  }

  function syncInputs() {
    if (scaleSelect) scaleSelect.value = state.scale;
    var priorGpa = $('#priorGpa');
    var priorCredits = $('#priorCredits');
    var goalGpa = $('#goalGpa');
    var goalCredits = $('#goalCredits');
    if (priorGpa) priorGpa.value = state.prior.gpa;
    if (priorCredits) priorCredits.value = state.prior.credits;
    if (goalGpa) goalGpa.value = state.goal.gpa;
    if (goalCredits) goalCredits.value = state.goal.credits;
  }

  /* ------------------------------------------------------------------ boot */

  state = load();
  if (state.scale === 'ut' || state.scale === 'asu') state.weighted = false;
  syncInputs();
  buildState();

  $$('[data-year]').forEach(function (node) { node.textContent = new Date().getFullYear(); });
})();
