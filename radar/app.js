/* 연구·개발 레이더 — app.js
   목록은 index.html에 정적으로 들어 있고(스크립트 없이도 읽힘), 이 파일은
   마감 계산·정렬·검색·북마크·캘린더 내보내기만 더합니다. */
(function () {
  'use strict';

  var DAY = 86400000;
  var BM_KEY = 'radar.bm.v1';

  var feed = document.getElementById('feed');
  var rows = Array.prototype.slice.call(document.querySelectorAll('.row'));
  var q = document.getElementById('q');
  var sortSel = document.getElementById('sort');
  var chips = Array.prototype.slice.call(document.querySelectorAll('.chip[data-cat]'));
  var onlyBmBtn = document.getElementById('onlyBm');
  var exportBtn = document.getElementById('exportIcs');
  var result = document.getElementById('result');
  var empty = document.getElementById('empty');

  var state = { cat: 'all', q: '', sort: 'deadline', onlyBm: false };
  var bookmarks = loadBookmarks();

  function loadBookmarks() {
    try {
      var raw = localStorage.getItem(BM_KEY);
      var arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr.filter(function (x) { return typeof x === 'string'; }) : [];
    } catch (e) {
      return [];
    }
  }

  function saveBookmarks() {
    try { localStorage.setItem(BM_KEY, JSON.stringify(bookmarks)); } catch (e) {}
  }

  function parseDay(s) {
    if (!s) return null;
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (!m) return null;
    return Date.UTC(+m[1], +m[2] - 1, +m[3]);
  }

  function dayDiff(s) {
    var d = parseDay(s);
    if (d === null) return null;
    var n = new Date();
    var base = Date.UTC(n.getFullYear(), n.getMonth(), n.getDate());
    return Math.round((d - base) / DAY);
  }

  function ddayText(deadline) {
    var d = dayDiff(deadline);
    if (d === null) return null;
    if (d > 0) return 'D-' + d;
    if (d === 0) return 'D-DAY';
    return '마감';
  }

  function paintDday() {
    rows.forEach(function (row) {
      var dl = row.getAttribute('data-deadline');
      var el = row.querySelector('.dday');
      if (!el) return;
      if (!dl) return;
      var d = dayDiff(dl);
      el.textContent = ddayText(dl);
      el.classList.toggle('is-soon', d !== null && d >= 0 && d <= 7);
      el.classList.toggle('is-done', d !== null && d < 0);
    });

    Array.prototype.forEach.call(document.querySelectorAll('.soon-item'), function (li) {
      var dl = li.getAttribute('data-deadline');
      var when = li.querySelector('.soon-when');
      if (!dl || !when) return;
      when.textContent = shortDate(dl) + ' · ' + ddayText(dl);
    });

    // 통계: 이번 달 마감
    var n = new Date();
    var monthEnd = Date.UTC(n.getFullYear(), n.getMonth() + 1, 1) - DAY;
    var thisMonth = rows.filter(function (row) {
      var dl = row.getAttribute('data-deadline');
      if (!dl) return false;
      var d = parseDay(dl);
      return d !== null && d >= Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()) && d <= monthEnd;
    }).length;
    var stat = document.querySelector('[data-count-week]');
    if (stat) stat.textContent = String(thisMonth);
  }

  function shortDate(s) {
    var m = /^\d{4}-(\d{2})-(\d{2})$/.exec(s || '');
    return m ? m[1] + '.' + m[2] : '';
  }

  function sortValue(row, mode) {
    var dl = row.getAttribute('data-deadline');
    var date = row.getAttribute('data-date') || '';
    var status = row.getAttribute('data-status') || '';
    if (mode === 'recent') {
      // 소식(공고·릴리스) 먼저, 상시 크레딧은 뒤에
      var recentRank = status === 'rolling' ? 1 : 0;
      return [recentRank, -Date.parse(date + 'T00:00:00Z') || 0];
    }
    if (mode === 'name') {
      var t = row.querySelector('.row-title');
      return [(t ? t.textContent : '').trim(), 0];
    }
    // deadline: 실제 마감 → 상시 → 릴리스
    var rank = dl ? 0 : (status === 'rolling' ? 1 : 2);
    var key = dl || (rank === 1 ? '9999-12-30' : '9999-12-31');
    return [key, rank];
  }

  function compare(a, b, mode) {
    if (mode === 'name') {
      return String(a).localeCompare(String(b), 'ko');
    }
    if (a[0] < b[0]) return -1;
    if (a[0] > b[0]) return 1;
    if (a[1] !== b[1]) return a[1] - b[1];
    return 0;
  }

  function apply() {
    var query = state.q.trim().toLowerCase();

    rows.forEach(function (row) {
      var cat = row.getAttribute('data-cat');
      var text = row.textContent.toLowerCase();
      var okCat = state.cat === 'all' || cat === state.cat;
      var okQ = !query || text.indexOf(query) !== -1;
      var okBm = !state.onlyBm || bookmarks.indexOf(row.getAttribute('data-id')) !== -1;
      row.hidden = !(okCat && okQ && okBm);
      row.classList.toggle('is-hidden', !(okCat && okQ && okBm));
    });

    var visible = rows.filter(function (r) { return !r.hidden; });

    var order = visible.slice().sort(function (a, b) {
      return compare(sortValue(a, state.sort), sortValue(b, state.sort), state.sort);
    });
    var hiddenRows = rows.filter(function (r) { return r.hidden; });
    // 보이는 항목만 정렬해 다시 붙이고, 숨긴 항목은 뒤에 둔다
    var frag = document.createDocumentFragment();
    order.forEach(function (r) { frag.appendChild(r); });
    hiddenRows.forEach(function (r) { frag.appendChild(r); });
    feed.appendChild(frag);

    var n = visible.length;
    var total = rows.length;
    if (result) {
      result.textContent = n === total ? total + '건' : n + '건 표시 / 전체 ' + total + '건';
    }
    if (empty) empty.hidden = n !== 0;
  }

  function paintBookmarks() {
    rows.forEach(function (row) {
      var id = row.getAttribute('data-id');
      var btn = row.querySelector('.js-bm');
      if (!btn) return;
      var on = bookmarks.indexOf(id) !== -1;
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      btn.textContent = on ? '저장됨' : '북마크';
    });
  }

  /* ---------- 캘린더 ---------- */

  function icsEscape(s) {
    return String(s || '')
      .replace(/\\/g, '\\\\')
      .replace(/;/g, '\\;')
      .replace(/,/g, '\\,')
      .replace(/\r?\n/g, '\\n');
  }

  function icsStamp(dateStr) {
    return dateStr.replace(/-/g, '');
  }

  function icsFiles(items) {
    var now = new Date();
    var pad = function (n) { return (n < 10 ? '0' : '') + n; };
    var stamp = '' + now.getUTCFullYear() + pad(now.getUTCMonth() + 1) + pad(now.getUTCDate()) +
      'T' + pad(now.getUTCHours()) + pad(now.getUTCMinutes()) + pad(now.getUTCSeconds()) + 'Z';

    var lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//research-dev-radar//KO',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH'
    ];

    items.forEach(function (it) {
      var start = parseDay(it.deadline);
      var end = new Date(start + DAY);
      lines.push(
        'BEGIN:VEVENT',
        'UID:' + icsEscape(it.id) + '@tlschs10038.github.io',
        'DTSTAMP:' + stamp,
        'DTSTART;VALUE=DATE:' + icsStamp(it.deadline),
        'DTEND;VALUE=DATE:' + icsStamp(new Date(end).toISOString().slice(0, 10)),
        'SUMMARY:' + icsEscape(it.title + ' 마감'),
        'DESCRIPTION:' + icsEscape((it.summary || '') + '\n원문: ' + it.url + '\n확인: ' + it.verified_at),
        'URL:' + it.url,
        'TRANSP:TRANSPARENT',
        'END:VEVENT'
      );
    });

    lines.push('END:VCALENDAR');
    return lines.join('\r\n') + '\r\n';
  }

  function rowToItem(row) {
    return {
      id: row.getAttribute('data-id'),
      title: (row.querySelector('.row-title') || {}).textContent || '',
      summary: (row.querySelector('.row-summary') || {}).textContent || '',
      deadline: row.getAttribute('data-deadline'),
      verified_at: row.getAttribute('data-verified') || '',
      url: ((row.querySelector('.row-title a') || {}).href) || ''
    };
  }

  function download(text, name) {
    var blob = new Blob([text], { type: 'text/calendar;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      URL.revokeObjectURL(a.href);
      a.remove();
    }, 1000);
  }

  function exportVisible() {
    var items = rows
      .filter(function (r) { return !r.hidden && r.getAttribute('data-deadline'); })
      .map(rowToItem);
    if (!items.length) {
      flash(exportBtn, '내보낼 마감이 없습니다');
      return;
    }
    var now = new Date();
    download(icsFiles(items), 'radar-' + now.getFullYear() + String(now.getMonth() + 1).padStart(2, '0') + now.getDate() + '.ics');
    flash(exportBtn, items.length + '건 내보냄');
  }

  function flash(btn, msg) {
    if (!btn) return;
    var old = btn.getAttribute('data-label') || btn.textContent;
    btn.setAttribute('data-label', old);
    btn.textContent = msg;
    setTimeout(function () { btn.textContent = old; }, 2200);
  }

  /* ---------- 연결 ---------- */

  rows.forEach(function (row) {
    var bm = row.querySelector('.js-bm');
    var ics = row.querySelector('.js-ics');
    var title = (row.querySelector('.row-title') || {}).textContent || '';

    if (bm) {
      bm.setAttribute('aria-label', '북마크: ' + title.trim());
      bm.addEventListener('click', function () {
        var id = row.getAttribute('data-id');
        var i = bookmarks.indexOf(id);
        if (i === -1) bookmarks.push(id); else bookmarks.splice(i, 1);
        saveBookmarks();
        paintBookmarks();
        if (state.onlyBm) apply();
      });
    }

    if (ics) {
      ics.setAttribute('aria-label', '캘린더 파일로 내려받기: ' + title.trim());
      ics.addEventListener('click', function () {
        var item = rowToItem(row);
        if (!item.deadline) return;
        download(icsFiles([item]), 'radar-' + item.id + '.ics');
      });
    }
  });

  q.addEventListener('input', function () {
    state.q = q.value;
    apply();
  });

  sortSel.addEventListener('change', function () {
    state.sort = sortSel.value;
    apply();
  });

  chips.forEach(function (chip) {
    chip.addEventListener('click', function () {
      state.cat = chip.getAttribute('data-cat');
      chips.forEach(function (c) {
        var on = c === chip;
        c.classList.toggle('is-on', on);
        c.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      apply();
    });
  });

  onlyBmBtn.addEventListener('click', function () {
    state.onlyBm = !state.onlyBm;
    onlyBmBtn.classList.toggle('is-on', state.onlyBm);
    onlyBmBtn.setAttribute('aria-pressed', state.onlyBm ? 'true' : 'false');
    apply();
  });

  exportBtn.addEventListener('click', exportVisible);

  paintDday();
  paintBookmarks();
  apply();
})();
