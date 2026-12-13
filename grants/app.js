/* Indie Perks Radar — app.js
   The cards are already in index.html; this only adds filtering, sorting,
   saving and the calendar export. If it fails to load, the list still reads. */
(function () {
  'use strict';

  var DAY = 86400000;
  var SAVE_KEY = 'perks.saved.v1';
  var hasStorage = true;

  var grid = document.getElementById('list');
  if (!grid) return;

  var cards = Array.prototype.slice.call(grid.querySelectorAll('.card'));
  var q = document.getElementById('q');
  var sortSel = document.getElementById('sort');
  var catChips = Array.prototype.slice.call(document.querySelectorAll('.chip[data-cat]'));
  var onlyFreeBtn = document.getElementById('onlyFree');
  var onlySavedBtn = document.getElementById('onlySaved');
  var savedChip = document.querySelector('[data-n="saved"]');
  var result = document.getElementById('result');
  var empty = document.getElementById('empty');
  var exportBtn = document.getElementById('exportIcs');
  var sponsorOpen = document.getElementById('sponsorOpen');
  var sponsorModal = document.getElementById('sponsorModal');

  var state = { cat: 'all', q: '', sort: 'closing', onlyFree: false, onlySaved: false };
  var saved = loadSaved();

  function loadSaved() {
    try {
      var raw = window.localStorage.getItem(SAVE_KEY);
      var list = raw ? JSON.parse(raw) : [];
      return Array.isArray(list) ? list.filter(function (id) { return typeof id === 'string'; }) : [];
    } catch (e) {
      hasStorage = false;
      return [];
    }
  }

  function persistSaved() {
    if (!hasStorage) return;
    try { window.localStorage.setItem(SAVE_KEY, JSON.stringify(saved)); } catch (e) { hasStorage = false; }
  }

  function today() {
    var n = new Date();
    return Date.UTC(n.getFullYear(), n.getMonth(), n.getDate());
  }

  function parseDay(value) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || '');
    return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : null;
  }

  function daysLeft(value) {
    var d = parseDay(value);
    if (d === null) return null;
    return Math.round((d - today()) / DAY);
  }

  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function labelFor(value) {
    var d = daysLeft(value);
    if (d === null) return null;
    if (d === 0) return 'D-DAY';
    if (d < 0) return 'Closed';
    return 'D-' + d;
  }

  function paintDeadlines() {
    cards.forEach(function (card) {
      var el = card.querySelector('.deadline[data-deadline]');
      if (!el) return;
      var day = parseDay(el.getAttribute('data-deadline'));
      var d = daysLeft(el.getAttribute('data-deadline'));
      if (!day || d === null) return;
      var text = MONTHS[new Date(day).getUTCMonth()] + ' ' + new Date(day).getUTCDate() + ', ' +
        new Date(day).getUTCFullYear();
      el.textContent = labelFor(el.getAttribute('data-deadline')) + ' · ' + text;
      el.classList.toggle('is-soon', d >= 0 && d <= 14);
      el.classList.toggle('is-today', d === 0);
      el.classList.toggle('is-closed', d < 0);
    });

    Array.prototype.forEach.call(document.querySelectorAll('.soon-when[data-deadline]'), function (el) {
      var d = daysLeft(el.getAttribute('data-deadline'));
      var b = el.querySelector('b');
      if (!b || d === null) return;
      b.textContent = labelFor(el.getAttribute('data-deadline'));
      el.classList.toggle('is-soon', d >= 0 && d <= 14);
      el.classList.toggle('is-today', d === 0);
    });
  }

  function textOf(card) {
    return card.textContent.toLowerCase();
  }

  function sortKey(card, mode) {
    if (mode === 'value') {
      return [-(parseFloat(card.getAttribute('data-value')) || 0), 0];
    }
    if (mode === 'az') {
      var title = card.querySelector('.card-title');
      return [0, title ? title.textContent.trim().toLowerCase() : ''];
    }
    var deadline = card.getAttribute('data-deadline');
    var d = daysLeft(deadline);
    if (d === null) return [1, 0];
    return [0, d];
  }

  function compare(a, b, mode) {
    if (mode === 'az') {
      var ta = (a.querySelector('.card-title') || {}).textContent || '';
      var tb = (b.querySelector('.card-title') || {}).textContent || '';
      return ta.trim().toLowerCase().localeCompare(tb.trim().toLowerCase());
    }
    var ka = sortKey(a, mode);
    var kb = sortKey(b, mode);
    if (ka[0] !== kb[0]) return ka[0] - kb[0];
    if (mode === 'closing' && ka[1] !== kb[1]) return ka[1] - kb[1];
    if (mode === 'value') {
      var da = daysLeft(a.getAttribute('data-deadline'));
      var db = daysLeft(b.getAttribute('data-deadline'));
      if (da !== null && db !== null && da !== db) return da - db;
    }
    var va = parseFloat(a.getAttribute('data-value')) || 0;
    var vb = parseFloat(b.getAttribute('data-value')) || 0;
    return vb - va;
  }

  function apply() {
    var needle = state.q.trim().toLowerCase();
    var visible = 0;

    cards.forEach(function (card) {
      var okCat = state.cat === 'all' || card.getAttribute('data-cat') === state.cat;
      var okText = !needle || textOf(card).indexOf(needle) !== -1;
      var okFree = !state.onlyFree || card.getAttribute('data-cost') === 'free';
      var okSaved = !state.onlySaved || saved.indexOf(card.getAttribute('data-id')) !== -1;
      var show = okCat && okText && okFree && okSaved;
      card.hidden = !show;
      if (show) visible += 1;
    });

    var shown = cards.filter(function (card) { return !card.hidden; });
    var hidden = cards.filter(function (card) { return card.hidden; });
    var fragment = document.createDocumentFragment();
    shown.slice().sort(function (a, b) { return compare(a, b, state.sort); })
      .forEach(function (card) { fragment.appendChild(card); });
    hidden.forEach(function (card) { fragment.appendChild(card); });
    grid.appendChild(fragment);

    if (result) {
      if (visible === cards.length) {
        result.textContent = cards.length + ' offers';
      } else {
        result.textContent = visible + ' shown · ' + cards.length + ' total';
      }
    }
    if (empty) empty.hidden = visible !== 0;

    if ('history' in window && window.history.replaceState) {
      var params = new URLSearchParams(window.location.search);
      if (state.cat === 'all') params.delete('cat'); else params.set('cat', state.cat);
      if (state.q.trim()) params.set('q', state.q.trim()); else params.delete('q');
      var next = window.location.pathname + (params.toString() ? '?' + params.toString() : '') + window.location.hash;
      try { window.history.replaceState(null, '', next); } catch (e) { /* file:// */ }
    }
  }

  function paintSaved() {
    cards.forEach(function (card) {
      var button = card.querySelector('.js-save');
      if (!button) return;
      var on = saved.indexOf(card.getAttribute('data-id')) !== -1;
      button.setAttribute('aria-pressed', on ? 'true' : 'false');
      button.textContent = on ? 'Saved' : 'Save';
    });
    if (savedChip) savedChip.textContent = String(saved.filter(function (id) {
      return cards.some(function (c) { return c.getAttribute('data-id') === id; });
    }).length);
  }

  function flash(button, message) {
    if (!button) return;
    var original = button.getAttribute('data-label') || button.textContent;
    button.setAttribute('data-label', original);
    button.textContent = message;
    window.setTimeout(function () { button.textContent = original; }, 2200);
  }

  /* ---------- calendar ---------- */

  function icsEscape(value) {
    return String(value || '')
      .replace(/\\/g, '\\\\')
      .replace(/;/g, '\\;')
      .replace(/,/g, '\\,')
      .replace(/\r?\n/g, '\\n');
  }

  function icsFor(items) {
    var now = new Date();
    var pad = function (n) { return (n < 10 ? '0' : '') + n; };
    var stamp = now.getUTCFullYear() + pad(now.getUTCMonth() + 1) + pad(now.getUTCDate()) + 'T' +
      pad(now.getUTCHours()) + pad(now.getUTCMinutes()) + pad(now.getUTCSeconds()) + 'Z';
    var lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//indie-perks-radar//EN', 'CALSCALE:GREGORIAN'];
    items.forEach(function (item) {
      var start = parseDay(item.deadline);
      if (start === null) return;
      var end = start + DAY;
      var endIso = new Date(end).toISOString().slice(0, 10).replace(/-/g, '');
      lines.push('BEGIN:VEVENT');
      lines.push('UID:' + icsEscape(item.id) + '@tlschs10038.github.io');
      lines.push('DTSTAMP:' + stamp);
      lines.push('DTSTART;VALUE=DATE:' + item.deadline.replace(/-/g, ''));
      lines.push('DTEND;VALUE=DATE:' + endIso);
      lines.push('SUMMARY:' + icsEscape(item.title + ' — deadline'));
      lines.push('DESCRIPTION:' + icsEscape((item.amount || '') + '\nTerms: ' + item.url));
      lines.push('URL:' + item.url);
      lines.push('TRANSP:TRANSPARENT');
      lines.push('END:VEVENT');
    });
    lines.push('END:VCALENDAR');
    return lines.join('\r\n') + '\r\n';
  }

  function download(text, name) {
    var blob = new Blob([text], { type: 'text/calendar;charset=utf-8' });
    var link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = name;
    document.body.appendChild(link);
    link.click();
    window.setTimeout(function () {
      URL.revokeObjectURL(link.href);
      link.remove();
    }, 1000);
  }

  function exportVisible() {
    var items = cards.filter(function (card) {
      return !card.hidden && card.getAttribute('data-deadline');
    }).map(function (card) {
      var link = card.querySelector('.card-title a');
      var amountEl = card.querySelector('.value-text');
      return {
        id: card.getAttribute('data-id'),
        title: card.querySelector('.card-title') ? card.querySelector('.card-title').textContent : '',
        deadline: card.getAttribute('data-deadline'),
        amount: amountEl ? amountEl.textContent : '',
        url: link ? link.href : ''
      };
    });
    if (!items.length) {
      flash(exportBtn, 'No dated offers in this view');
      return;
    }
    var d = new Date();
    download(icsFor(items), 'perks-' + d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') +
      String(d.getDate()).padStart(2, '0') + '.ics');
    flash(exportBtn, items.length + ' deadline' + (items.length === 1 ? '' : 's') + ' exported');
  }

  /* ---------- wiring ---------- */

  cards.forEach(function (card) {
    var save = card.querySelector('.js-save');
    if (!save) return;
    save.addEventListener('click', function () {
      var id = card.getAttribute('data-id');
      var index = saved.indexOf(id);
      if (index === -1) saved.push(id); else saved.splice(index, 1);
      persistSaved();
      paintSaved();
      if (state.onlySaved) apply();
    });
  });

  if (q) {
    q.addEventListener('input', function () {
      state.q = q.value;
      apply();
    });
  }

  if (sortSel) {
    sortSel.addEventListener('change', function () {
      state.sort = sortSel.value;
      apply();
    });
  }

  catChips.forEach(function (chip) {
    chip.addEventListener('click', function () {
      state.cat = chip.getAttribute('data-cat');
      catChips.forEach(function (other) {
        var on = other === chip;
        other.classList.toggle('is-on', on);
        other.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      apply();
    });
  });

  function toggle(button, key) {
    if (!button) return;
    button.addEventListener('click', function () {
      state[key] = !state[key];
      button.classList.toggle('is-on', state[key]);
      button.setAttribute('aria-pressed', state[key] ? 'true' : 'false');
      apply();
    });
  }

  toggle(onlyFreeBtn, 'onlyFree');
  toggle(onlySavedBtn, 'onlySaved');

  if (exportBtn) exportBtn.addEventListener('click', exportVisible);

  if (sponsorOpen && sponsorModal && typeof sponsorModal.showModal === 'function') {
    sponsorOpen.addEventListener('click', function () { sponsorModal.showModal(); });
    sponsorModal.addEventListener('click', function (event) {
      if (event.target === sponsorModal) sponsorModal.close();
    });
  } else if (sponsorOpen) {
    sponsorOpen.addEventListener('click', function () {
      window.location.href = 'mailto:tlschs10038@gmail.com?subject=Sponsorship%20enquiry';
    });
  }

  // Restore a shared view: /grants/?cat=grants&q=student
  try {
    var params = new URLSearchParams(window.location.search);
    var cat = params.get('cat');
    if (cat) {
      var match = catChips.filter(function (chip) { return chip.getAttribute('data-cat') === cat; })[0];
      if (match) match.click();
    }
    var term = params.get('q');
    if (term && q) {
      q.value = term;
      state.q = term;
    }
  } catch (e) { /* no URLSearchParams */ }

  paintDeadlines();
  paintSaved();
  apply();
})();
