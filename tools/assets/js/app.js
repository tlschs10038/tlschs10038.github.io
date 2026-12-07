/* ==========================================================================
   tlschs10038 tools — page behaviour
   Theme, the three tools, feedback buttons. Calculation lives in core.js.
   ========================================================================== */
(function () {
  'use strict';

  var T = window.ToolsCore;
  var root = document.documentElement;

  function qs(sel, scope) { return (scope || document).querySelector(sel); }
  function qsa(sel, scope) { return Array.prototype.slice.call((scope || document).querySelectorAll(sel)); }

  function setOut(name, text) {
    qsa('[data-out="' + name + '"]').forEach(function (el) { el.textContent = text; });
  }

  function on(el, type, fn) {
    if (el) el.addEventListener(type, fn);
  }

  /* ---------- theme ---------- */

  function themeMeta() {
    var meta = qs('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', root.getAttribute('data-theme') === 'dark' ? '#151512' : '#fbf9f4');
  }

  function applyTheme(theme) {
    root.setAttribute('data-theme', theme);
    var btn = qs('[data-theme-toggle]');
    if (btn) {
      var label = theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme';
      btn.setAttribute('aria-label', label);
      btn.setAttribute('title', label);
    }
    themeMeta();
  }

  applyTheme(root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light');

  on(qs('[data-theme-toggle]'), 'click', function () {
    var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem('tools.theme', next); } catch (e) { /* ignore */ }
    applyTheme(next);
  });

  /* ---------- copy to clipboard ---------- */

  function copyText(text, btn) {
    var done = function () {
      if (!btn) return;
      var old = btn.getAttribute('data-label') || btn.textContent;
      btn.setAttribute('data-label', old);
      btn.textContent = 'Copied';
      setTimeout(function () { btn.textContent = btn.getAttribute('data-label'); }, 1400);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text, done); });
    } else {
      fallbackCopy(text, done);
    }
  }

  function fallbackCopy(text, done) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); done(); } catch (e) { /* ignore */ }
    document.body.removeChild(ta);
  }

  /* ---------- money ---------- */

  function won(n) {
    return '₩' + T.format.comma(Math.round(n));
  }

  /* ======================================================================
     1. Korea tax refund
     ====================================================================== */

  var rateInputs = {};
  function currentRates() {
    var rates = {};
    Object.keys(T.FX.krwPer).forEach(function (code) {
      var input = rateInputs[code];
      var v = input ? T.format.num(input.value) : T.FX.krwPer[code];
      rates[code] = v > 0 ? v : T.FX.krwPer[code];
    });
    return rates;
  }

  function initTaxRefund() {
    var form = qs('[data-calc="refund"]');
    if (!form) return;

    var amountEl = form.elements.amount;
    var unitEl = form.elements.unit;
    var alreadyEl = form.elements.already;

    qsa('[data-rate]').forEach(function (input) {
      rateInputs[input.getAttribute('data-rate')] = input;
      on(input, 'input', render);
    });

    on(qs('[data-rate-reset]'), 'click', function () {
      Object.keys(rateInputs).forEach(function (code) {
        rateInputs[code].value = String(T.FX.krwPer[code]);
      });
      render();
    });

    function render() {
      var rates = currentRates();
      var unit = unitEl ? unitEl.value : 'KRW';
      var entered = T.format.num(amountEl.value);
      var priceKrw = unit === 'KRW' ? entered : T.toKrw(entered, unit, rates);
      var r = T.taxRefund({ price: priceKrw, refundedSoFar: alreadyEl ? T.format.num(alreadyEl.value) : 0 });

      setOut('refund', T.format.comma(r.refund));
      setOut('refundRow', won(r.refund));
      setOut('price', won(r.price) + (unit !== 'KRW' && entered > 0
        ? ' (' + T.FX.list.filter(function (c) { return c.code === unit; }).map(function (c) {
          return c.symbol + T.money(entered, unit);
        })[0] + ' at your rate)'
        : ''));
      setOut('vatIn', won(r.vat));
      setOut('fee', r.refund ? '−' + won(r.fee) : '—');
      setOut('share', r.price > 0 ? (r.refundShareOfPrice * 100).toFixed(2) + '%' : '—');
      setOut('vatShare', r.vat > 0 ? Math.round(r.refundShareOfVat * 100) + '%' : '—');

      /* converted amounts */
      T.FX.list.forEach(function (c) {
        setOut('fx' + c.code, c.symbol + T.money(T.toCurrency(r.refund, c.code, rates), c.code));
      });

      /* route */
      var routeText = {
        instant: 'In-store refund (즉시환급) is available at the till: one transaction under ₩1,000,000 and under ₩5,000,000 for the trip.',
        downtown: 'Over the in-store limit. Claim it at a downtown refund counter (up to ₩6,000,000 per transaction) or at the airport.',
        airport: 'Claim this one at the airport or port refund counter when you leave. There is no upper limit there.'
      }[r.route] || '';
      setOut('route', r.eligible ? routeText : 'No refund on this receipt: the minimum is ₩15,000 in one transaction.');

      /* warnings */
      var warn = qs('#rf-warn');
      if (warn) {
        var msg = '';
        if (r.price > 0 && !r.eligible) {
          msg = 'A single receipt under ₩15,000 does not qualify. Buying the items together at one till often clears the minimum.';
        } else if (r.eligible && !r.tripOk) {
          msg = 'With ' + won(r.tripTotal) + ' on this trip including this purchase, the in-store route passes the ₩5,000,000 cap. Use a downtown counter or the airport.';
        } else if (r.eligible && !r.instantOk && r.price > T.REFUND.downtownMax) {
          msg = 'A receipt over ₩6,000,000 goes through the airport or port counter only.';
        }
        warn.textContent = msg;
        warn.hidden = !msg;
      }

      /* next bracket */
      var tip = qs('#rf-tip');
      if (tip) {
        var show = r.eligible && r.next && r.next.gain > 0;
        if (show) {
          tip.innerHTML = 'Add <strong>' + won(r.next.at - r.price) + '</strong> to this receipt to reach the ' +
            won(r.next.at) + ' bracket. The refund rises to ' + won(r.next.refund) +
            ' — ' + won(r.next.gain) + ' more for the same purchase, if you were going to buy something else at the same shop anyway.';
        }
        tip.hidden = !show;
      }
    }

    [amountEl, unitEl, alreadyEl].forEach(function (el) { on(el, 'input', render); on(el, 'change', render); });
    render();
  }

  /* ======================================================================
     2. Korean size converter
     ====================================================================== */

  function initSizes() {
    var form = qs('[data-calc="sizes"]');
    if (!form) return;

    /* shoe select options come from the same table the calculation uses */
    var mmSelect = form.elements.shoeMm;

    function buildShoeOptions(gender) {
      if (!mmSelect) return;
      var rows = T.SHOES[gender];
      var shown = Array.prototype.map.call(mmSelect.options, function (o) { return o.value; });
      var wanted = rows.map(function (r) { return String(r.mm); });
      if (shown.join() === wanted.join()) return;
      var keep = mmSelect.value;
      mmSelect.innerHTML = '';
      rows.forEach(function (r) {
        var o = document.createElement('option');
        o.value = String(r.mm);
        o.textContent = r.mm + ' mm';
        mmSelect.appendChild(o);
      });
      mmSelect.value = wanted.indexOf(keep) >= 0 ? keep : (wanted.indexOf('260') >= 0 ? '260' : wanted[0]);
    }

    var krSelect = form.elements.clothesKr;

    function fillClothesOptions(gender) {
      if (!krSelect) return;
      var keep = krSelect.value;
      krSelect.innerHTML = '';
      T.CLOTHES[gender].forEach(function (row) {
        var o = document.createElement('option');
        o.value = row.kr;
        o.textContent = row.kr + ' (' + row.letter + ')';
        krSelect.appendChild(o);
      });
      if (keep) {
        var has = T.CLOTHES[gender].some(function (r) { return r.kr === keep; });
        if (has) krSelect.value = keep;
      }
    }

    function genders() {
      return {
        shoe: (form.elements.shoeGender && form.elements.shoeGender.value) || 'men',
        clothes: (form.elements.clothesGender && form.elements.clothesGender.value) || 'women'
      };
    }

    function shoeMode() {
      return (form.elements.shoeMode && form.elements.shoeMode.value) || 'kr';
    }

    function renderShoe() {
      var gender = genders().shoe;
      var mode = shoeMode();
      var usField = form.elements.shoeUs;
      var mmWrap = qs('[data-shoe-mm]');
      var usWrap = qs('[data-shoe-us]');
      if (mmWrap) mmWrap.hidden = mode !== 'kr';
      if (usWrap) usWrap.hidden = mode !== 'us';

      var row;
      if (mode === 'kr') {
        buildShoeOptions(gender);
        row = T.shoeByMm(mmSelect.value, gender);
      } else {
        row = T.shoeByUs(usField ? usField.value : '9', gender);
      }

      setOut('shoeUs', row.us);
      setOut('shoeUk', row.uk);
      setOut('shoeEu', row.eu);
      setOut('shoeMmOut', row.mm + ' mm');
      setOut('shoeGenderNote', gender === 'men' ? "men's chart" : "women's chart");

      var note = qs('#shoe-note');
      if (note) {
        var extra = '';
        if (gender === 'men' && row.mm <= 240) extra = ' Below 240 mm, the men\'s chart runs out — try the women\'s chart or a kids\' size.';
        if (mode === 'us' && usField) {
          var typed = T.format.num(usField.value);
          if (Math.abs(typed - T.format.num(row.us)) > 0.24) {
            extra += ' ' + typed + ' sits between steps; this is the nearest label.';
          }
        }
        note.textContent = 'Nike Korea’s published chart: 250 mm is US 7 for men and US 8 for women. Brands sit up to a full size either side, so check the listing.' + extra;
      }

      /* highlight the matching row in the chart */
      qsa('[data-shoe-row]').forEach(function (tr) {
        tr.classList.toggle('is-now', tr.getAttribute('data-shoe-row') === gender + ':' + row.mm);
      });
    }

    function renderClothes() {
      var gender = genders().clothes;
      fillClothesOptions(gender);
      var cmEl = form.elements.bustCm;
      var cm = cmEl ? T.format.num(cmEl.value) : 0;
      var byMeasure = cm > 0 ? T.clothesByMeasure(cm, gender) : null;
      var row = byMeasure ? byMeasure.row : T.clothesByKr(krSelect.value, gender);
      if (!row) return;

      if (byMeasure && krSelect) krSelect.value = row.kr;

      setOut('clLetter', row.letter);
      setOut('clKr', row.kr);
      setOut('clKr2', row.kr);
      setOut('clUs', row.us);
      setOut('clUk', row.uk);
      setOut('clEu', row.eu);
      setOut('clKr', row.kr);
      if (gender === 'men') {
        setOut('clM1Label', 'Chest');
        setOut('clM1', row.chest + ' cm');
        setOut('clM2Label', 'Waist');
        setOut('clM2', row.waist + ' cm');
      } else {
        setOut('clM1Label', 'Bust');
        setOut('clM1', row.bust + ' cm');
        setOut('clM2Label', 'Waist');
        setOut('clM2', row.waist + ' cm');
      }

      var note = qs('#clothes-note');
      if (note) {
        var text = 'Labels are a shop convention, not a measurement. ' + (gender === 'men'
          ? 'Menswear numbers are the chest in cm, and a 100 is a US 40.'
          : 'A 55 is roughly a US 4 to 6.') + ' Compare the bust or chest figure with the listing.';
        if (byMeasure) {
          var mid = gender === 'men' ? row.chestMid : row.bustMid;
          var diff = Math.round((cm - mid) * 10) / 10;
          text = 'At ' + cm + ' cm you are nearest the Korean ' + row.kr + ' (' + row.letter + '), ' +
            (diff === 0 ? 'right on its centre' : (diff > 0 ? diff + ' cm above' : Math.abs(diff) + ' cm below') + ' its centre') + '. ' + text;
        }
        note.textContent = text;
      }

      qsa('[data-clothes-row]').forEach(function (tr) {
        tr.classList.toggle('is-now', tr.getAttribute('data-clothes-row') === gender + ':' + row.kr);
      });
    }

    qsa('input, select', form).forEach(function (el) {
      on(el, 'input', function () { renderShoe(); renderClothes(); });
      on(el, 'change', function () { renderShoe(); renderClothes(); });
    });

    /* A bust in cm means something different from a chest in cm: clear the
       measurement when the clothing chart is switched, rather than quietly
       re-reading an 88 bust as a chest. */
    qsa('input[name="clothesGender"]', form).forEach(function (el) {
      on(el, 'change', function () {
        var cmEl = form.elements.bustCm;
        if (cmEl) cmEl.value = '';
        renderClothes();
      });
    });

    fillClothesOptions(genders().clothes);
    buildShoeOptions(genders().shoe);
    renderShoe();
    renderClothes();
  }

  /* ======================================================================
     3. Word counter and case converter
     ====================================================================== */

  function duration(minutes) {
    if (!minutes) return '0 sec';
    if (minutes < 1) return Math.round(minutes * 60) + ' sec';
    var m = Math.floor(minutes);
    var s = Math.round((minutes - m) * 60);
    if (s === 60) { m += 1; s = 0; }
    return m + ' min' + (s ? ' ' + s + ' sec' : '');
  }

  function initWordCounter() {
    var form = qs('[data-calc="word"]');
    if (!form) return;
    var input = form.elements.text;
    var output = qs('[data-case-output]');
    var currentCase = '';

    function render() {
      var s = T.wordStats(input.value);
      setOut('words', T.format.comma(s.words));
      setOut('chars', T.format.comma(s.characters));
      setOut('charsNoSpaces', T.format.comma(s.charactersNoSpaces));
      setOut('sentences', T.format.comma(s.sentences));
      setOut('paragraphs', T.format.comma(s.paragraphs));
      setOut('reading', duration(s.readingMinutes));
      setOut('speaking', duration(s.speakingMinutes));
      setOut('avgWord', s.words ? (s.charactersNoSpaces / s.words).toFixed(1) : '0');
      applyCase();
    }

    function applyCase() {
      if (!output) return;
      output.value = currentCase ? T.caseConvert[currentCase](input.value) : '';
    }

    function setPressed() {
      qsa('[data-case]').forEach(function (b) {
        b.setAttribute('aria-pressed', b.getAttribute('data-case') === currentCase ? 'true' : 'false');
      });
    }

    qsa('[data-case]').forEach(function (btn) {
      on(btn, 'click', function () {
        var c = btn.getAttribute('data-case');
        currentCase = currentCase === c ? '' : c;
        setPressed();
        applyCase();
      });
    });

    on(form.elements.clear, 'click', function () {
      input.value = '';
      currentCase = '';
      setPressed();
      render();
      input.focus();
    });

    on(qs('[data-copy]'), 'click', function () {
      var btn = qs('[data-copy]');
      var text = output && output.value ? output.value : input.value;
      copyText(text, btn);
    });

    on(input, 'input', render);
    setPressed();
    render();
  }

  /* ======================================================================
     feedback form copy
     ====================================================================== */

  qsa('[data-copy-feedback]').forEach(function (btn) {
    on(btn, 'click', function () {
      var page = location.pathname;
      copyText('Page: ' + location.origin + page + '\n\nWhat I tried:\n\nWhat I expected:\n', btn);
    });
  });

  /* ---------- boot ---------- */

  if (T) {
    initTaxRefund();
    initSizes();
    initWordCounter();
  }
})();
