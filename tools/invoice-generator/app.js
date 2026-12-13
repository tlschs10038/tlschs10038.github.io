/* Invoice generator — the form, the live preview and the PDF.
 *
 * The arithmetic lives in core.js. This file keeps one state object, paints
 * it three ways (summary strip, A4 preview, PDF), and stores the draft in
 * this browser. Nothing is uploaded; pdf-lib draws the file in the tab.
 */
(function () {
  'use strict';

  var C = window.InvoiceCore;
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  var KEY = 'tools.invoice.v1';
  var MAX_ITEMS = 60;
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  /* ------------------------------------------------------------------ state */

  function pad(n) { return n < 10 ? '0' + n : String(n); }

  function iso(date) {
    return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate());
  }

  function todayISO() { return iso(new Date()); }

  function addDays(isoDate, days) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate || '');
    if (!m) return '';
    var d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    d.setDate(d.getDate() + days);
    return iso(d);
  }

  function formatDate(value) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || '');
    if (!m) return '';
    return Number(m[3]) + ' ' + MONTHS[Number(m[2]) - 1] + ' ' + m[1];
  }

  function blankSender() {
    return { name: '', company: '', email: '', phone: '', address: '', taxId: '' };
  }

  function blankClient() {
    return { name: '', company: '', email: '', address: '' };
  }

  function defaultState() {
    var today = todayISO();
    return {
      currency: 'USD',
      number: 'INV-' + today.slice(0, 4) + '-001',
      issueDate: today,
      dueDate: addDays(today, 14),
      sender: blankSender(),
      client: blankClient(),
      items: [{ description: '', qty: '1', price: '' }],
      discountType: 'percent',
      discountValue: '0',
      taxRate: '0',
      taxLabel: 'Tax',
      notes: '',
      payment: ''
    };
  }

  function sampleState(base) {
    var s = merge(defaultState(), base || {});
    s.sender = {
      name: 'Rowan Blake',
      company: 'Blake Studio',
      email: 'hello@blakestudio.co',
      phone: '+1 415 555 0134',
      address: '1120 Fell Street, Apt 4\nSan Francisco, CA 94117\nUnited States',
      taxId: 'GB 123 4567 89'
    };
    s.client = {
      name: 'Dana Whitfield',
      company: 'Harbor & Pine Co.',
      email: 'accounts@harborpine.example',
      address: '88 Market Street, Floor 6\nPortland, OR 97205\nUnited States'
    };
    s.items = [
      { description: 'Brand identity \u2014 logo, type and colour system', qty: '1', price: '2400' },
      { description: 'Landing page design, five sections', qty: '1', price: '1800' },
      { description: 'Design revisions, round 2', qty: '6', price: '95' },
      { description: 'Stock photography licence', qty: '3', price: '45' }
    ];
    s.discountType = 'percent';
    s.discountValue = '10';
    s.taxRate = '0';
    s.taxLabel = 'Tax';
    s.notes = 'Thanks \u2014 the round 2 revisions are included in line 3. Final files are in the shared folder.';
    s.payment = 'Bank transfer to Blake Studio\nIBAN GB00 XXXX 0000 0000 00\nPlease quote the invoice number.';
    return s;
  }

  function merge(base, saved) {
    var out = base;
    if (!saved || typeof saved !== 'object') return out;
    ['currency', 'number', 'issueDate', 'dueDate', 'discountType', 'discountValue', 'taxRate', 'taxLabel', 'notes', 'payment'].forEach(function (k) {
      if (typeof saved[k] === 'string') out[k] = saved[k];
    });
    if (saved.sender && typeof saved.sender === 'object') {
      Object.keys(out.sender).forEach(function (k) {
        if (typeof saved.sender[k] === 'string') out.sender[k] = saved.sender[k];
      });
    }
    if (saved.client && typeof saved.client === 'object') {
      Object.keys(out.client).forEach(function (k) {
        if (typeof saved.client[k] === 'string') out.client[k] = saved.client[k];
      });
    }
    if (Array.isArray(saved.items) && saved.items.length) {
      out.items = saved.items.slice(0, MAX_ITEMS).map(function (item) {
        return {
          description: String((item && item.description) || ''),
          qty: String((item && item.qty) || ''),
          price: String((item && item.price) || '')
        };
      });
    }
    return out;
  }

  var state = defaultState();
  var storageOk = true;

  function load() {
    var raw = null;
    try {
      raw = localStorage.getItem(KEY);
    } catch (e) {
      storageOk = false;
      return false;
    }
    if (!raw) return false;
    try {
      state = merge(defaultState(), JSON.parse(raw));
      return true;
    } catch (e) {
      return false;   /* a damaged draft is ignored, not fatal */
    }
  }

  var saveTimer = null;
  function save() {
    var note = $('#saveNote');
    if (!storageOk) {
      if (note) note.textContent = 'This browser is not saving drafts (private window or storage blocked). The invoice will be lost when you close the tab.';
      return;
    }
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
      if (note) note.textContent = 'Saved in this browser \u00b7 ' + new Date().toTimeString().slice(0, 5);
    } catch (e) {
      storageOk = false;
      if (note) note.textContent = 'This browser is not saving drafts (private window or storage blocked). The invoice will be lost when you close the tab.';
    }
  }

  function saveSoon() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(save, 350);
  }

  function toggle(sel, on) {
    var el = $(sel);
    if (!el) return;
    if (on) el.removeAttribute('hidden');
    else el.setAttribute('hidden', '');
  }

  function setText(el, value, placeholder) {
    if (!el) return;
    if (value) {
      el.textContent = value;
      el.classList.remove('p-ph');
    } else {
      el.textContent = placeholder || '';
      el.classList.toggle('p-ph', !!placeholder);
    }
  }

  function money(value) { return C.money(value, state.currency); }

  function qtyText(qty) {
    if (!isFinite(qty)) return '0';
    var digits = Math.abs(qty - Math.round(qty)) < 0.0000001 ? 0 : 2;
    return C.group(qty, digits);
  }

  function percentText(rate) {
    var n = C.num(rate);
    return (Math.abs(n - Math.round(n)) < 0.0000001 ? String(Math.round(n)) : C.group(n, 2)) + '%';
  }

  /* ------------------------------------------------------------------ items */

  var itemInputs = [];

  function renderItems() {
    var host = $('#itemRows');
    if (!host) return;
    host.textContent = '';
    itemInputs = [];
    state.items.forEach(function (item, i) {
      var row = document.createElement('div');
      row.className = 'inv-item';
      row.setAttribute('data-index', String(i));

      var fields = [
        ['description', 'cell-desc', 'text', 'What did you do?', false],
        ['qty', 'cell-qty', 'decimal', 'Qty', true],
        ['price', 'cell-price', 'decimal', 'Unit price', true]
      ];
      fields.forEach(function (f) {
        var cell = document.createElement('div');
        cell.className = f[1];
        cell.setAttribute('data-label', { description: 'Description', qty: 'Qty', price: 'Unit price' }[f[0]]);
        var input = document.createElement('input');
        input.className = 'inv-in' + (f[4] ? ' num' : '');
        input.type = 'text';
        input.setAttribute('data-field', f[0]);
        input.setAttribute('inputmode', f[2]);
        input.setAttribute('autocomplete', 'off');
        input.setAttribute('spellcheck', 'false');
        input.setAttribute('aria-label', { description: 'Description', qty: 'Quantity', price: 'Unit price' }[f[0]] + ' for line ' + (i + 1));
        input.placeholder = f[3];
        input.value = item[f[0]] === undefined ? '' : item[f[0]];
        cell.appendChild(input);
        row.appendChild(cell);
        itemInputs.push(input);
      });

      var amount = document.createElement('div');
      amount.className = 'inv-amt';
      amount.setAttribute('data-amount', String(i));
      amount.textContent = money(C.round(Math.max(0, C.num(item.qty)) * Math.max(0, C.num(item.price)), C.decimals(state.currency)));
      row.appendChild(amount);

      var remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'inv-x';
      remove.setAttribute('data-remove', String(i));
      remove.setAttribute('aria-label', 'Remove line ' + (i + 1));
      remove.innerHTML = '&times;';
      remove.disabled = state.items.length <= 1;
      row.appendChild(remove);

      host.appendChild(row);
    });
    paintAmounts();
  }

  function paintAmounts() {
    var d = C.decimals(state.currency);
    state.items.forEach(function (item, i) {
      var node = $('[data-amount="' + i + '"]');
      if (!node) return;
      var amount = C.round(Math.max(0, C.num(item.qty)) * Math.max(0, C.num(item.price)), d);
      node.textContent = money(amount);
      var row = node.parentNode;
      if (row) row.classList.toggle('is-empty', !String(item.description || '').trim() && !C.num(item.price));
    });
  }

  function addItem(focusField) {
    if (state.items.length >= MAX_ITEMS) {
      toast('That is as many lines as the form takes (60).');
      return;
    }
    state.items.push({ description: '', qty: '1', price: '' });
    renderItems();
    paint();
    saveSoon();
    var last = itemInputs[itemInputs.length - 3];
    if (last) {
      var target = focusField ? itemInputs[itemInputs.length - 3 + focusField] : last;
      if (target) target.focus();
    }
  }

  function removeItem(index) {
    if (state.items.length <= 1) return;
    state.items.splice(index, 1);
    renderItems();
    paint();
    saveSoon();
  }

  /* ------------------------------------------------------------------ paint */

  function senderMeta(s) {
    var out = [];
    if (s.email.trim()) out.push(s.email.trim());
    if (s.phone.trim()) out.push(s.phone.trim());
    if (s.taxId.trim()) out.push('Tax / VAT: ' + s.taxId.trim());
    return out.join('\n');
  }

  function clientMeta(client) {
    return client.email.trim() ? client.email.trim() : '';
  }

  function paint() {
    var t = C.totals(state);
    var code = state.currency;

    /* ---- summary strip ---- */
    setText($('#sumCurrency'), code);
    setText($('[data-out="subtotal"]'), money(t.subtotal));
    setText($('[data-out="total"]'), money(t.total));
    setText($('[data-out="totalBar"]'), money(t.total));
    setText($('[data-out="tax"]'), money(t.taxValue));
    setText($('[data-out="discount"]'), '\u2212' + money(t.discountValue));

    var hasDiscount = t.discountValue > 0;
    toggle('#sumDiscountRow', hasDiscount);
    var dlabel = state.discountType === 'amount'
      ? 'Discount'
      : 'Discount (' + percentText(state.discountValue) + ')';
    setText($('#sumDiscountLabel'), dlabel);

    var taxLabel = (state.taxLabel || 'Tax').trim() || 'Tax';
    setText($('#sumTaxLabel'), taxLabel + ' (' + percentText(state.taxRate) + ')');

    var curName = C.currency(code).name;
    var parts = ['Amounts are written in ' + code + ' (' + curName + ').'];
    if (t.taxRate > 0) {
      parts.push(taxLabel + ' at ' + percentText(t.taxRate) + ' is ' + money(t.taxValue) + '.');
    } else {
      parts.push('No tax is added until you enter a rate.');
    }
    if (t.discountCapped) parts.push('The discount was capped at the subtotal.');
    setText($('#sumNote'), parts.join(' '));

    /* ---- paper ---- */
    setText($('#pSenderName'), state.sender.name.trim(), 'Your name');
    var co = state.sender.company.trim();
    var coEl = $('#pSenderCo');
    if (coEl) { coEl.hidden = !co; coEl.textContent = co; }
    setText($('#pSenderLines'), state.sender.address.trim());
    setText($('#pSenderMeta'), senderMeta(state.sender));
    setText($('#pNumber'), state.number.trim(), 'INV-' + todayISO().slice(0, 4) + '-001');
    setText($('#pIssue'), formatDate(state.issueDate) || '\u2014');
    setText($('#pDue'), formatDate(state.dueDate) || '\u2014');

    setText($('#pClientName'), state.client.name.trim(), 'Your client');
    var cc = state.client.company.trim();
    var ccEl = $('#pClientCo');
    if (ccEl) { ccEl.hidden = !cc; ccEl.textContent = cc; }
    setText($('#pClientLines'), state.client.address.trim());
    setText($('#pClientMeta'), clientMeta(state.client));

    var body = $('#pItems');
    if (body) {
      body.textContent = '';
      var rows = t.rows.filter(function (row) {
        return String(row.description || '').trim() || row.price > 0;
      });
      if (!rows.length) {
        var empty = document.createElement('tr');
        empty.className = 'p-empty';
        empty.innerHTML = '<td colspan="4">Your first line of work goes here.</td>';
        body.appendChild(empty);
      } else {
        rows.forEach(function (row) {
          var tr = document.createElement('tr');
          var desc = document.createElement('td');
          desc.className = 'p-desc';
          desc.textContent = row.description.trim() || 'Item';
          var meta = document.createElement('span');
          meta.className = 'p-line-meta';
          meta.textContent = qtyText(row.qty) + ' \u00d7 ' + money(row.price);
          desc.appendChild(meta);
          tr.appendChild(desc);
          var qty = document.createElement('td');
          qty.className = 'num';
          qty.textContent = qtyText(row.qty);
          tr.appendChild(qty);
          var price = document.createElement('td');
          price.className = 'num';
          price.textContent = money(row.price);
          tr.appendChild(price);
          var amount = document.createElement('td');
          amount.className = 'num';
          amount.textContent = money(row.amount);
          tr.appendChild(amount);
          body.appendChild(tr);
        });
      }
    }

    setText($('#pSubtotal'), money(t.subtotal));
    toggle('#pDiscountRow', hasDiscount);
    setText($('#pDiscountLabel'), dlabel);
    setText($('#pDiscount'), '\u2212' + money(t.discountValue));
    setText($('#pTaxLabel2'), taxLabel + ' (' + percentText(state.taxRate) + ')');
    setText($('#pTax'), money(t.taxValue));
    setText($('#pTotal'), money(t.total));
    setText($('#pCur'), 'All amounts in ' + code);
    setText($('#pFootNumber'), state.number.trim(), 'INV-' + todayISO().slice(0, 4) + '-001');

    var notes = state.notes.trim();
    toggle('#pNotesLabel', !!notes);
    toggle('#pNotes', !!notes);
    setText($('#pNotes'), notes);
    var pay = state.payment.trim();
    toggle('#pPayLabel', !!pay);
    toggle('#pPay', !!pay);
    setText($('#pPay'), pay);

    /* the Latin-only warning belongs next to the download button, not in a
       modal after the fact */
    if (!building) {
      var status = $('#pdfStatus');
      if (status) {
        if (C.needsLatinOnly(state)) {
          status.textContent = 'Some characters (Korean, Chinese, Japanese, Cyrillic…) cannot be drawn with the PDF font and will appear as “?”. Use Print → Save as PDF to keep them.';
          status.classList.add('is-warn');
        } else if (status.classList.contains('is-warn')) {
          status.textContent = '';
          status.classList.remove('is-warn');
        }
      }
    }
  }

  /* ------------------------------------------------------------------ PDF */

  var building = false;

  function pdfText(v) { return C.pdfText(v); }

  function wrapText(text, font, size, maxWidth) {
    var out = [];
    String(text).split(/\r?\n/).forEach(function (paragraph) {
      var clean = paragraph.replace(/\s+/g, ' ').trim();
      if (!clean) { out.push(''); return; }
      var words = clean.split(' ');
      var line = '';
      words.forEach(function (word) {
        var test = line ? line + ' ' + word : word;
        if (font.widthOfTextAtSize(test, size) <= maxWidth) { line = test; return; }
        if (line) out.push(line);
        while (font.widthOfTextAtSize(word, size) > maxWidth && word.length > 1) {
          var cut = word.length;
          while (cut > 1 && font.widthOfTextAtSize(word.slice(0, cut), size) > maxWidth) cut--;
          out.push(word.slice(0, cut));
          word = word.slice(cut);
        }
        line = word;
      });
      if (line) out.push(line);
    });
    return out;
  }

  function pdfColor(hex) {
    var h = hex.replace('#', '');
    return window.PDFLib.rgb(
      parseInt(h.slice(0, 2), 16) / 255,
      parseInt(h.slice(2, 4), 16) / 255,
      parseInt(h.slice(4, 6), 16) / 255
    );
  }

  var PW = 595.28, PH = 841.89, M = 48, RIGHT = 595.28 - 48;

  async function buildPdfBytes(source) {
    var PL = window.PDFLib;
    if (!PL || !PL.PDFDocument) throw new Error('The PDF library did not load. Check your connection and reload the page.');

    var t = C.totals(source);
    var code = source.currency;
    var taxLabel = (source.taxLabel || 'Tax').trim() || 'Tax';

    var INK = pdfColor('#141815');
    var INK2 = pdfColor('#3e453f');
    var MUTED = pdfColor('#6b726b');
    var LINE = pdfColor('#dcd8cd');
    var BAND = pdfColor('#f4f2ec');
    var ACCENT = pdfColor('#0b6b53');
    var WHITE = pdfColor('#ffffff');

    var doc = await PL.PDFDocument.create();
    var font = await doc.embedFont(PL.StandardFonts.Helvetica);
    var bold = await doc.embedFont(PL.StandardFonts.HelveticaBold);

    doc.setTitle(pdfText((source.number || 'Invoice') + ((source.sender.company || source.sender.name) ? ' \u2014 ' + (source.sender.company || source.sender.name) : '')));
    doc.setAuthor(pdfText(source.sender.company || source.sender.name || ''));
    doc.setSubject(pdfText('Invoice ' + (source.number || '')));
    doc.setCreator('Invoice generator (tlschs10038.github.io/tools/invoice-generator/)');
    doc.setProducer('pdf-lib');

    var pages = [];

    function drawTopBar(page) {
      page.drawRectangle({ x: 0, y: PH - 4, width: PW, height: 4, color: ACCENT });
    }

    function footer() {
      var total = pages.length;
      pages.forEach(function (page, i) {
        page.drawLine({ start: { x: M, y: 46 }, end: { x: RIGHT, y: 46 }, thickness: 0.6, color: LINE });
        page.drawText(pdfText(source.number || 'Invoice'), { x: M, y: 34, size: 7.5, font: font, color: MUTED });
        var label = 'Page ' + (i + 1) + ' of ' + total;
        page.drawText(label, { x: RIGHT - font.widthOfTextAtSize(label, 7.5), y: 34, size: 7.5, font: font, color: MUTED });
      });
    }

    /* ---------------- page 1 header ---------------- */

    var page = doc.addPage([PW, PH]);
    pages.push(page);
    drawTopBar(page);

    var y = PH - 54;
    var leftWidth = 300;

    var senderName = pdfText(source.sender.name || source.sender.company || 'Your business');
    page.drawText(senderName, { x: M, y: y, size: 16, font: bold, color: INK });
    y -= 17;

    if (source.sender.company && source.sender.name) {
      page.drawText(pdfText(source.sender.company), { x: M, y: y, size: 10.5, font: font, color: INK2 });
      y -= 13;
    }

    function drawBlock(text, size, color, lineHeight, width) {
      var lines = wrapText(pdfText(text), font, size, width);
      lines.forEach(function (line) {
        if (!line) { y -= lineHeight * 0.6; return; }
        page.drawText(line, { x: M, y: y, size: size, font: font, color: color });
        y -= lineHeight;
      });
    }

    if (source.sender.address.trim()) {
      y -= 2;
      drawBlock(source.sender.address, 8.8, INK2, 11.5, leftWidth);
    }
    var metaLines = [];
    if (source.sender.email.trim()) metaLines.push(source.sender.email.trim());
    if (source.sender.phone.trim()) metaLines.push(source.sender.phone.trim());
    if (source.sender.taxId.trim()) metaLines.push('Tax / VAT: ' + source.sender.taxId.trim());
    if (metaLines.length) {
      y -= 2;
      drawBlock(metaLines.join('\n'), 8.8, MUTED, 11.5, leftWidth);
    }

    var leftBottom = y;

    /* right side: INVOICE, number, dates */
    var ry = PH - 54;
    var title = 'INVOICE';
    page.drawText(title, { x: RIGHT - bold.widthOfTextAtSize(title, 21), y: ry - 6, size: 21, font: bold, color: INK });
    ry -= 26;
    var num = pdfText(source.number || '');
    if (num) {
      page.drawText(num, { x: RIGHT - font.widthOfTextAtSize(num, 9.5), y: ry, size: 9.5, font: font, color: INK2 });
    }
    ry -= 18;

    function metaRow(label, value) {
      var v = pdfText(value);
      page.drawText(v, { x: RIGHT - font.widthOfTextAtSize(v, 8.8), y: ry, size: 8.8, font: font, color: INK2 });
      page.drawText(label, { x: RIGHT - 150, y: ry, size: 8.8, font: font, color: MUTED });
      ry -= 12.5;
    }
    metaRow('Issued', formatDate(source.issueDate) || '\u2014');
    metaRow('Due', formatDate(source.dueDate) || '\u2014');

    var rightBottom = ry;
    var ruleY = Math.min(leftBottom, rightBottom) - 14;
    page.drawLine({ start: { x: M, y: ruleY }, end: { x: RIGHT, y: ruleY }, thickness: 1, color: INK });

    /* ---------------- bill to ---------------- */

    var by = ruleY - 22;
    page.drawText('BILL TO', { x: M, y: by, size: 7.2, font: bold, color: MUTED });
    by -= 14;
    var clientName = pdfText(source.client.name || source.client.company || 'Client');
    page.drawText(clientName, { x: M, y: by, size: 10.5, font: bold, color: INK });
    by -= 13;
    if (source.client.company && source.client.name) {
      page.drawText(pdfText(source.client.company), { x: M, y: by, size: 9.2, font: font, color: INK2 });
      by -= 12;
    }
    var billWidth = 320;
    if (source.client.address.trim()) {
      wrapText(pdfText(source.client.address), font, 8.8, billWidth).forEach(function (line) {
        if (!line) { by -= 4; return; }
        page.drawText(line, { x: M, y: by, size: 8.8, font: font, color: INK2 });
        by -= 11.2;
      });
    }
    if (source.client.email.trim()) {
      page.drawText(pdfText(source.client.email.trim()), { x: M, y: by, size: 8.8, font: font, color: MUTED });
      by -= 11.2;
    }

    /* ---------------- items ---------------- */

    var COL_QTY = 392;
    var COL_UNIT = 470;
    var COL_AMT = RIGHT;
    var DESC_W = COL_QTY - M - 22;

    function itemsHeader(page, top) {
      page.drawRectangle({ x: M, y: top - 18, width: RIGHT - M, height: 18, color: BAND });
      var base = top - 12.6;
      page.drawText('DESCRIPTION', { x: M + 4, y: base, size: 7, font: bold, color: MUTED });
      function right(label, x) {
        page.drawText(label, { x: x - bold.widthOfTextAtSize(label, 7), y: base, size: 7, font: bold, color: MUTED });
      }
      right('QTY', COL_QTY);
      right('UNIT PRICE', COL_UNIT);
      right('AMOUNT', COL_AMT);
      return top - 18;
    }

    function continuationPage() {
      var p = doc.addPage([PW, PH]);
      pages.push(p);
      drawTopBar(p);
      p.drawText('INVOICE', { x: M, y: PH - 46, size: 8, font: bold, color: MUTED });
      var n = pdfText(source.number || '');
      if (n) p.drawText(n, { x: M + 52, y: PH - 46, size: 8, font: font, color: MUTED });
      var cont = 'continued';
      p.drawText(cont, { x: RIGHT - font.widthOfTextAtSize(cont, 8), y: PH - 46, size: 8, font: font, color: MUTED });
      p.drawLine({ start: { x: M, y: PH - 56 }, end: { x: RIGHT, y: PH - 56 }, thickness: 0.6, color: LINE });
      return p;
    }

    var FOOT = 66;          /* nothing is drawn below this on a page */

    /* How much room the closing block (totals beside the notes) needs, so the
       last line of work never leaves its totals on the next page alone. */
    var notes = source.notes.trim();
    var pay = source.payment.trim();
    var notesWidth = 268;
    var notesLines = [];
    if (notes) {
      notesLines.push({ label: 'NOTES' });
      wrapText(pdfText(notes), font, 8.8, notesWidth).forEach(function (l) { notesLines.push({ text: l }); });
    }
    if (pay) {
      notesLines.push({ label: 'HOW TO PAY', gap: notes ? 8 : 0 });
      wrapText(pdfText(pay), font, 8.8, notesWidth).forEach(function (l) { notesLines.push({ text: l }); });
    }
    var notesHeight = 0;
    notesLines.forEach(function (l) { notesHeight += l.label ? 14 : (l.text ? 11.4 : 4); });
    var totalsHeight = 34 + (t.discountValue > 0 ? 14 : 0) + 30;
    var totalsReserve = Math.max(96, Math.max(totalsHeight, notesHeight) + 26);

    y = by - 20;
    y = itemsHeader(page, y);

    var rows = t.rows;

    rows.forEach(function (row, index) {
      var descLines = wrapText(pdfText(row.description.trim() || 'Item'), font, 9.2, DESC_W);
      if (!descLines.length) descLines = ['Item'];
      var rowH = Math.max(21, descLines.length * 11.6 + 8);
      var isLast = index === rows.length - 1;

      if (y - rowH < FOOT + (isLast ? totalsReserve : 0)) {
        page = continuationPage();
        y = itemsHeader(page, PH - 76);
      }

      var ty = y - 13.4;
      descLines.forEach(function (line) {
        page.drawText(line, { x: M + 4, y: ty, size: 9.2, font: font, color: INK });
        ty -= 11.6;
      });

      function cell(text, x, size) {
        var w = font.widthOfTextAtSize(text, size || 9);
        page.drawText(text, { x: x - w, y: y - 13.4, size: size || 9, font: font, color: INK2 });
      }
      cell(qtyText(row.qty), COL_QTY);
      cell(C.money(row.price, code, true), COL_UNIT);
      cell(C.money(row.amount, code, true), COL_AMT);

      y -= rowH;
      page.drawLine({ start: { x: M, y: y }, end: { x: RIGHT, y: y }, thickness: 0.5, color: LINE });
    });

    /* ---------------- totals ---------------- */

    var totalsTop = y - 26;
    var tx = RIGHT;
    var labelX = RIGHT - 210;
    var ty2 = totalsTop;

    function totalRow(label, value, opts) {
      var o = opts || {};
      var size = o.size || 9.2;
      var f = o.bold ? bold : font;
      var color = o.color || INK2;
      page.drawText(pdfText(label), { x: labelX, y: ty2 - size, size: size, font: f, color: color });
      page.drawText(value, { x: tx - f.widthOfTextAtSize(value, size), y: ty2 - size, size: size, font: f, color: o.valueColor || color });
      ty2 -= o.line || 14;
    }

    if (t.discountValue > 0) {
      totalRow('Subtotal', C.money(t.subtotal, code, true));
      var dLabel = source.discountType === 'amount' ? 'Discount' : 'Discount (' + percentText(source.discountValue) + ')';
      totalRow(dLabel, pdfText('\u2212' + C.money(t.discountValue, code, true)), { color: INK2 });
    } else {
      totalRow('Subtotal', C.money(t.subtotal, code, true));
    }
    var rateRow = taxLabel + ' (' + percentText(source.taxRate) + ')';
    totalRow(rateRow, C.money(t.taxValue, code, true));

    ty2 -= 3;
    page.drawLine({ start: { x: labelX, y: ty2 }, end: { x: RIGHT, y: ty2 }, thickness: 1, color: INK });
    ty2 -= 5;
    totalRow('Total due', C.money(t.total, code, true), { bold: true, size: 12, color: INK, valueColor: INK, line: 16 });
    var curLabel = 'All amounts in ' + code;
    page.drawText(curLabel, { x: RIGHT - font.widthOfTextAtSize(curLabel, 7.4), y: ty2 - 8, size: 7.4, font: font, color: MUTED });
    ty2 -= 20;

    /* ---------------- notes ---------------- */

    if (notesLines.length) {
      var ny = totalsTop;
      notesLines.forEach(function (line) {
        if (line.gap) ny -= line.gap;
        if (line.label) {
          page.drawText(line.label, { x: M, y: ny - 8, size: 7.2, font: bold, color: MUTED });
          ny -= 14;
          return;
        }
        if (line.text) {
          if (ny - 10 < FOOT) {
            page = continuationPage();
            ny = PH - 86;
          }
          page.drawText(line.text, { x: M, y: ny - 8.4, size: 8.8, font: font, color: INK2 });
          ny -= 11.4;
        } else {
          ny -= 4;
        }
      });
    }

    footer();

    var bytes = await doc.save();
    return { bytes: bytes, pages: pages.length, totals: t };
  }

  function pdfFileName() {
    var base = String(state.number || '').trim() || 'invoice';
    return base.replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') + '.pdf';
  }

  function download(bytes) {
    var blob = new Blob([bytes], { type: 'application/pdf' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = pdfFileName();
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
  }

  async function makePdf() {
    if (building) return;
    building = true;
    var status = $('#pdfStatus');
    var buttons = [$('#downloadBtn'), $('#downloadBtnBar')];
    buttons.forEach(function (b) { if (b) { b.classList.add('is-busy'); b.disabled = true; } });
    if (status) {
      status.classList.remove('is-warn');
      status.textContent = 'Drawing the PDF in this browser\u2026';
    }
    try {
      var result = await buildPdfBytes(state);
      download(result.bytes);
      if (status) {
        if (C.needsLatinOnly(state)) {
          status.textContent = 'PDF downloaded — ' + result.pages + (result.pages === 1 ? ' page' : ' pages') + ' at A4. Some characters outside the Latin alphabet are shown as “?”; Print → Save as PDF keeps them.';
          status.classList.add('is-warn');
        } else {
          status.textContent = 'PDF downloaded — ' + result.pages + (result.pages === 1 ? ' page' : ' pages') + ' at A4, drawn here and never uploaded.';
        }
      }
      toast('Invoice PDF downloaded.');
    } catch (err) {
      if (status) {
        status.textContent = 'The PDF could not be built: ' + (err && err.message ? err.message : 'unknown error') + '. Reload the page and try again.';
        status.classList.add('is-warn');
      }
    } finally {
      building = false;
      buttons.forEach(function (b) { if (b) { b.classList.remove('is-busy'); b.disabled = false; } });
    }
  }

  /* ------------------------------------------------------------------ form binding */

  var FIELDS = {
    invNumber: 'number',
    currency: 'currency',
    issueDate: 'issueDate',
    dueDate: 'dueDate',
    senderName: 'sender.name',
    senderCompany: 'sender.company',
    senderEmail: 'sender.email',
    senderPhone: 'sender.phone',
    senderAddress: 'sender.address',
    senderTaxId: 'sender.taxId',
    clientName: 'client.name',
    clientCompany: 'client.company',
    clientEmail: 'client.email',
    clientAddress: 'client.address',
    discountValue: 'discountValue',
    taxRate: 'taxRate',
    taxLabel: 'taxLabel',
    notes: 'notes',
    payment: 'payment'
  };

  function getPath(path) {
    var parts = path.split('.');
    var node = state;
    for (var i = 0; i < parts.length - 1; i++) node = node[parts[i]];
    return { obj: node, key: parts[parts.length - 1] };
  }

  function readForm() {
    Object.keys(FIELDS).forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      var ref = getPath(FIELDS[id]);
      ref.obj[ref.key] = el.value;
    });
  }

  function fillForm() {
    Object.keys(FIELDS).forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      var ref = getPath(FIELDS[id]);
      el.value = ref.obj[ref.key] === undefined ? '' : ref.obj[ref.key];
    });
    $$('#discountType .seg-btn').forEach(function (btn) {
      var on = btn.getAttribute('data-discount') === state.discountType;
      btn.classList.toggle('is-on', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    var suffix = $('#discountSuffix');
    if (suffix) suffix.textContent = state.discountType === 'amount' ? C.currency(state.currency).symbol.trim() || '$' : '%';
  }

  function update() {
    readForm();
    paintAmounts();
    paint();
    saveSoon();
  }

  var toastTimer = null;
  function toast(message) {
    var el = $('#toast');
    if (!el) return;
    el.textContent = message;
    el.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('is-on'); }, 2600);
  }

  /* ------------------------------------------------------------------ actions */

  function startOver() {
    var previous = state.number;
    var next = nextNumber(previous);
    var today = todayISO();
    state = {
      currency: state.currency,
      number: next,
      issueDate: today,
      dueDate: addDays(today, 14),
      sender: state.sender,
      client: blankClient(),
      items: [{ description: '', qty: '1', price: '' }],
      discountType: 'percent',
      discountValue: '0',
      taxRate: '0',
      taxLabel: state.taxLabel || 'Tax',
      notes: '',
      payment: ''
    };
    fillForm();
    renderItems();
    paint();
    save();
    toast('New invoice ' + next + '. Your details were kept.');
  }

  function nextNumber(previous) {
    var m = /^(.*?)(\d+)$/.exec(String(previous || ''));
    if (!m) return 'INV-' + todayISO().slice(0, 4) + '-001';
    var n = String(Number(m[2]) + 1);
    while (n.length < m[2].length) n = '0' + n;
    return m[1] + n;
  }

  function forgetSender() {
    state.sender = blankSender();
    fillForm();
    paint();
    save();
    toast('Your business details were removed from this browser.');
    var el = $('#senderName');
    if (el) el.focus();
  }

  function loadSample() {
    state = sampleState(state);
    fillForm();
    renderItems();
    paint();
    save();
    toast('Sample invoice loaded: four lines, a 10% discount, 0% tax.');
  }

  /* ------------------------------------------------------------------ events */

  function bind() {
    var form = $('#invoiceForm');
    form.addEventListener('input', function (event) {
      var el = event.target;
      if (!el || !el.id) return;
      if (FIELDS[el.id] || el.id === 'dueDate') update();
    });
    form.addEventListener('change', function (event) {
      var el = event.target;
      if (el && el.id === 'currency') {
        update();
        paintAmounts();
        fillForm();
      }
    });

    $('#itemRows').addEventListener('input', function (event) {
      var input = event.target.closest('[data-field]');
      if (!input) return;
      var row = input.closest('.inv-item');
      var index = Number(row.getAttribute('data-index'));
      var field = input.getAttribute('data-field');
      if (!state.items[index]) return;
      state.items[index][field] = input.value;
      paintAmounts();
      paint();
      saveSoon();
    });

    $('#itemRows').addEventListener('click', function (event) {
      var btn = event.target.closest('[data-remove]');
      if (!btn) return;
      removeItem(Number(btn.getAttribute('data-remove')));
    });

    $('#itemRows').addEventListener('keydown', function (event) {
      if (event.key !== 'Enter') return;
      var input = event.target.closest('[data-field]');
      if (!input) return;
      event.preventDefault();
      var row = input.closest('.inv-item');
      var index = Number(row.getAttribute('data-index'));
      var fieldIndex = { description: 0, qty: 1, price: 2 }[input.getAttribute('data-field')];
      if (index === state.items.length - 1) {
        addItem(fieldIndex);
      } else {
        var next = $('.inv-item[data-index="' + (index + 1) + '"] [data-field="' + input.getAttribute('data-field') + '"]');
        if (next) { next.focus(); next.select && next.select(); }
      }
    });

    $('#addItemBtn').addEventListener('click', function () { addItem(0); });
    $('#sampleBtn').addEventListener('click', loadSample);
    $('#clearBtn').addEventListener('click', startOver);
    $('#forgetSenderBtn').addEventListener('click', forgetSender);
    $('#discountType').addEventListener('click', function (event) {
      var btn = event.target.closest('[data-discount]');
      if (!btn) return;
      state.discountType = btn.getAttribute('data-discount');
      $$('#discountType .seg-btn').forEach(function (b) {
        var on = b === btn;
        b.classList.toggle('is-on', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      fillForm();
      paint();
      saveSoon();
    });

    $('#downloadBtn').addEventListener('click', makePdf);
    $('#downloadBtnBar').addEventListener('click', makePdf);
    $('#printBtn').addEventListener('click', function () { window.print(); });

    var issue = $('#issueDate');
    var due = $('#dueDate');
    var lastIssue = issue ? issue.value : '';
    if (issue && due) {
      issue.addEventListener('change', function () {
        /* move the due date only while it still sits 14 days after the old
           issue date — a date the user chose is left alone */
        if (!due.value || due.value === addDays(lastIssue, 14)) {
          due.value = addDays(issue.value, 14);
        }
        lastIssue = issue.value;
        update();
      });
    }

    window.addEventListener('beforeunload', function () { if (storageOk) save(); });
  }

  /* ------------------------------------------------------------------ boot */

  var restored = load();
  if (!restored) state = defaultState();
  bind();
  fillForm();
  renderItems();
  paint();

  if (restored) {
    var note = $('#saveNote');
    if (note) note.textContent = 'Draft restored from this browser.';
  }
})();
