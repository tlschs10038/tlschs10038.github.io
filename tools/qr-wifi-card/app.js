/* QR card — page behaviour. Encodes and draws locally; no network. */
(function () {
  'use strict';

  var Q = window.QrCore;
  var qrlib = window.qrcode;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var canvas = $('#qrCanvas');
  var meta = $('#qrMeta');
  var note = $('#qrNote');
  var payload = $('#payloadText');
  var type = 'text';
  var current = null;           /* { qr, count, px, text, ecl, margin } */
  var toastTimer = null;

  /* the library defaults to Latin-1; encode as UTF-8 so non-Latin text works */
  if (qrlib && qrlib.stringToBytesFuncs) {
    qrlib.stringToBytes = function (s) {
      if (typeof TextEncoder !== 'undefined') return Array.prototype.slice.call(new TextEncoder().encode(s));
      return s.split('').map(function (c) { return c.charCodeAt(0) & 0xff; });
    };
  }

  function toast(msg) {
    var t = $('#toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('is-on'); }, 2400);
  }

  function val(id) { var el = document.getElementById(id); return el ? el.value : ''; }
  function checked(id) { var el = document.getElementById(id); return !!(el && el.checked); }

  function buildPayload() {
    if (type === 'wifi') {
      return Q.wifiPayload({
        ssid: val('ssid'),
        password: val('wifiPassword'),
        security: val('wifiSecurity'),
        hidden: checked('wifiHidden')
      });
    }
    if (type === 'card') {
      return Q.vcardPayload({
        firstName: val('firstName'), lastName: val('lastName'), org: val('org'), title: val('title'),
        phone: val('phone'), email: val('email'), url: val('website'),
        street: val('street'), city: val('city'), region: val('region'), zip: val('postcode'),
        country: val('country'), note: val('note')
      });
    }
    return Q.textPayload(val('textValue'));
  }

  /* smallest version that fits the bytes at this level */
  function encode(text, ecl) {
    for (var v = 1; v <= 40; v++) {
      try {
        var qr = qrlib(v, ecl);
        qr.addData(text);
        qr.make();
        return qr;
      } catch (e) {
        if (typeof e === 'string' && e.indexOf('overflow') >= 0) continue;
        if (e instanceof Error) continue;
        return null;
      }
    }
    return null;
  }

  function draw(qr, sizePx, margin, fg, bg) {
    var count = qr.getModuleCount();
    var total = count + margin * 2;
    var scale = Math.max(1, Math.round(sizePx / total));
    var px = total * scale;
    var ctx = canvas.getContext('2d');
    canvas.width = px;
    canvas.height = px;
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, px, px);
    ctx.fillStyle = fg;
    for (var r = 0; r < count; r++) {
      for (var c = 0; c < count; c++) {
        if (qr.isDark(r, c)) ctx.fillRect((c + margin) * scale, (r + margin) * scale, scale, scale);
      }
    }
    return { count: count, total: total, px: px, scale: scale };
  }

  function svgText(qr, margin, fg, bg, px) {
    var count = qr.getModuleCount();
    var total = count + margin * 2;
    var d = '';
    for (var r = 0; r < count; r++) {
      var c = 0;
      while (c < count) {
        if (!qr.isDark(r, c)) { c++; continue; }
        var start = c;
        while (c < count && qr.isDark(r, c)) c++;
        var w = c - start;
        d += 'M' + (start + margin) + ' ' + (r + margin) + 'h' + w + 'v1h-' + w + 'z';
      }
    }
    return '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<svg xmlns="http://www.w3.org/2000/svg" width="' + px + '" height="' + px + '" ' +
      'viewBox="0 0 ' + total + ' ' + total + '" shape-rendering="crispEdges">\n' +
      '<title>QR code</title>\n' +
      '<rect width="' + total + '" height="' + total + '" fill="' + bg + '"/>\n' +
      '<path fill="' + fg + '" d="' + d + '"/>\n' +
      '</svg>\n';
  }

  function setNote(text, kind) {
    note.textContent = text;
    note.className = 'figure-basis' + (kind === 'warn' ? ' warn' : '');
    note.style.textAlign = 'center';
  }

  function render() {
    var built = buildPayload();
    var sizePx = Math.max(96, Math.min(2048, Number(val('size')) || 512));
    var margin = Math.max(0, Math.min(10, Number(val('margin')) || 0));
    var fg = val('fgColor');
    var bg = val('bgColor');
    var ecl = val('ecc') || 'M';

    payload.textContent = built.ok ? built.text : '—';

    if (!built.ok) {
      var ctx = canvas.getContext('2d');
      canvas.width = 300; canvas.height = 300;
      ctx.clearRect(0, 0, 300, 300);
      meta.textContent = 'Nothing to encode yet';
      setNote(built.error || 'Add something first.');
      current = null;
      setDisabled(true);
      return;
    }

    var bytes = Q.utf8Bytes(built.text);
    var qr = encode(built.text, ecl);
    if (!qr) {
      var c2 = canvas.getContext('2d');
      canvas.width = 300; canvas.height = 300;
      c2.clearRect(0, 0, 300, 300);
      meta.textContent = bytes + ' bytes';
      setNote('That is ' + bytes + ' bytes, more than a QR code can hold at level ' + ecl +
        '. Shorten the text, or pick a lower error-correction level.', 'warn');
      current = null;
      setDisabled(true);
      return;
    }

    var dims = draw(qr, sizePx, margin, fg, bg);
    current = { qr: qr, text: built.text, ecl: ecl, margin: margin, fg: fg, bg: bg, px: dims.px, count: dims.count };

    meta.textContent = dims.px + ' × ' + dims.px + ' px · ' + dims.count + ' × ' + dims.count + ' modules · ' +
      'level ' + ecl + ' · ' + bytes + (bytes === 1 ? ' byte' : ' bytes');

    /* warnings worth showing before someone prints 200 of these */
    var ratio = Q.contrast(fg, bg);
    var fgLum = Q.luminance(fg);
    var bgLum = Q.luminance(bg);
    var notes = [];
    if (fgLum > bgLum) notes.push('This is light on dark. Many scanners will not read an inverted code.');
    if (ratio < 3) notes.push('The contrast is only ' + ratio.toFixed(1) + ':1. Below about 3:1, cameras start to fail.');
    if (margin < 4) notes.push('The quiet zone is ' + margin + ' modules; the standard asks for 4.');
    if (dims.px < 200) notes.push('At ' + dims.px + ' px this is small for print. Try 400 px or more.');

    if (type === 'wifi' && val('wifiSecurity') !== 'nopass' && !val('wifiPassword').trim()) {
      notes.unshift('This network has no password yet, so a phone will fail to join it. Type the password above.');
    }
    if (notes.length) setNote(notes[0] + (notes.length > 1 ? ' ' + notes[1] : ''), 'warn');
    else setNote('Scan it with a phone camera to check before you print.');

    setDisabled(false);
    canvas.setAttribute('aria-label', 'QR code with ' + dims.count + ' modules, ' + dims.px + ' pixels square');
  }

  function setDisabled(state) {
    $('#btnPng').disabled = state;
    $('#btnSvg').disabled = state;
    $('#btnPng').style.opacity = state ? '.5' : '';
    $('#btnSvg').style.opacity = state ? '.5' : '';
  }

  function filename(ext) {
    var base = type === 'wifi' ? 'qr-wifi' : type === 'card' ? 'qr-contact' : 'qr-link';
    return base + '.' + ext;
  }

  $('#btnPng').addEventListener('click', function () {
    if (!current) { toast('Nothing to download yet.'); return; }
    canvas.toBlob(function (blob) {
      if (!blob) { toast('The image could not be made. Try a smaller size.'); return; }
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = filename('png');
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
      toast('Saved ' + filename('png') + '.');
    }, 'image/png');
  });

  $('#btnSvg').addEventListener('click', function () {
    if (!current) { toast('Nothing to download yet.'); return; }
    var svg = svgText(current.qr, current.margin, current.fg, current.bg, current.px);
    var blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename('svg');
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
    toast('Saved ' + filename('svg') + '.');
  });

  /* type tabs */
  $$('[data-type]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      type = btn.getAttribute('data-type');
      $$('[data-type]').forEach(function (b) {
        b.setAttribute('aria-pressed', String(b === btn));
      });
      $$('[data-panel]').forEach(function (panel) {
        panel.hidden = panel.getAttribute('data-panel') !== type;
      });
      render();
    });
  });

  /* passwords on open networks */
  $('#wifiSecurity').addEventListener('change', function () {
    $('#passwordField').hidden = val('wifiSecurity') === 'nopass';
    render();
  });

  /* colour inputs and their swatches */
  function wireColor(inputId, hexId, presetWrap) {
    var input = document.getElementById(inputId);
    var hex = document.getElementById(hexId);
    function sync() {
      hex.textContent = input.value;
      var swatches = $$('.chip-sq', presetWrap);
      swatches.forEach(function (b) {
        b.setAttribute('aria-pressed', String(b.getAttribute('data-color').toLowerCase() === input.value.toLowerCase()));
      });
      render();
    }
    input.addEventListener('input', sync);
    $$('.chip-sq', presetWrap).forEach(function (b) {
      b.addEventListener('click', function () {
        input.value = b.getAttribute('data-color');
        sync();
      });
    });
  }
  wireColor('fgColor', 'fgHex', $('#fgPresets'));
  wireColor('bgColor', 'bgHex', $('#bgPresets'));

  /* size and margin sliders */
  function link(numberId, rangeId) {
    var num = document.getElementById(numberId);
    var range = document.getElementById(rangeId);
    range.addEventListener('input', function () { num.value = range.value; render(); });
    num.addEventListener('input', function () {
      var v = Math.max(Number(range.min), Math.min(Number(range.max), Number(num.value) || 0));
      range.value = String(v);
      render();
    });
  }
  link('size', 'sizeRange');
  link('margin', 'marginRange');

  $('#qrForm').addEventListener('input', render);
  $('#qrForm').addEventListener('change', render);

  $('#resetBtn').addEventListener('click', function () {
    var defaults = {
      textValue: 'https://example.com/menu',
      ssid: 'Cafe Guest', wifiPassword: '', wifiSecurity: 'WPA',
      firstName: 'Mira', lastName: 'Halvorsen', org: 'Northwind Studio', title: 'Designer',
      phone: '+47 900 00 000', email: 'mira@example.com', website: '',
      street: '', city: '', region: '', postcode: '', country: '', note: '',
      size: '512', sizeRange: '512', margin: '4', marginRange: '4', ecc: 'M',
      fgColor: '#101614', bgColor: '#ffffff'
    };
    Object.keys(defaults).forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.value = defaults[id];
    });
    $('#wifiHidden').checked = false;
    $('#passwordField').hidden = false;
    $('#fgHex').textContent = defaults.fgColor;
    $('#bgHex').textContent = defaults.bgColor;
    render();
    toast('Back to the defaults.');
  });

  $$('[data-year]').forEach(function (el) { el.textContent = new Date().getFullYear(); });
  render();
})();
