/* Invoice generator — the arithmetic and the text rules.
 *
 * Nothing in here touches the document; the page (app.js) and the PDF
 * renderer both read the same totals, so the preview, the summary and the
 * downloaded file can never disagree. Pure functions, no storage, no network.
 */
(function (root) {
  'use strict';

  /* ------------------------------------------------------------------ currencies */

  /* Symbol, English name and the number of decimals the currency is written in.
     The symbol is also used in the PDF, so every one of them has to exist in
     the standard font's character set (WinAnsi): $, €, £ and ¥ do. KRW's ₩ does
     not, so it is written as the code "KRW " there. */
  var CURRENCIES = [
    { code: 'USD', symbol: '$', name: 'US dollar', decimals: 2 },
    { code: 'EUR', symbol: '\u20AC', name: 'Euro', decimals: 2 },
    { code: 'GBP', symbol: '\u00A3', name: 'British pound', decimals: 2 },
    { code: 'CAD', symbol: 'C$', name: 'Canadian dollar', decimals: 2 },
    { code: 'AUD', symbol: 'A$', name: 'Australian dollar', decimals: 2 },
    { code: 'NZD', symbol: 'NZ$', name: 'New Zealand dollar', decimals: 2 },
    { code: 'CHF', symbol: 'CHF ', name: 'Swiss franc', decimals: 2 },
    { code: 'JPY', symbol: '\u00A5', name: 'Japanese yen', decimals: 0 },
    { code: 'KRW', symbol: '\u20A9', name: 'Korean won', decimals: 0 },
    { code: 'SGD', symbol: 'S$', name: 'Singapore dollar', decimals: 2 }
  ];

  function currency(code) {
    for (var i = 0; i < CURRENCIES.length; i++) {
      if (CURRENCIES[i].code === code) return CURRENCIES[i];
    }
    return CURRENCIES[0];
  }

  function decimals(code) { return currency(code).decimals; }

  /* The symbol, except where the standard PDF font cannot draw it. */
  function pdfSymbol(code) {
    return code === 'KRW' ? 'KRW ' : currency(code).symbol;
  }

  /* ------------------------------------------------------------------ numbers */

  function num(value) {
    if (typeof value === 'number') return isFinite(value) ? value : 0;
    var s = String(value === undefined || value === null ? '' : value)
      .replace(/[^0-9.,\-]/g, '');
    if (!s) return 0;
    /* "1,234.50" and "1.234,50" both mean one thousand two hundred and
       thirty-four and a half; the last separator wins if both appear. */
    var lastComma = s.lastIndexOf(',');
    var lastDot = s.lastIndexOf('.');
    if (lastComma > -1 && lastDot > -1) {
      if (lastComma > lastDot) s = s.replace(/\./g, '').replace(',', '.');
      else s = s.replace(/,/g, '');
    } else if (lastComma > -1) {
      /* every comma followed by exactly three digits is a thousands mark:
         "1,234,567" is a million, "12,5" is twelve and a half. */
      if (/^\d{1,3}(,\d{3})+$/.test(s)) s = s.replace(/,/g, '');
      else s = s.replace(',', '.');
    }
    var n = parseFloat(s);
    return isFinite(n) ? n : 0;
  }

  function round(value, digits) {
    var d = typeof digits === 'number' ? digits : 2;
    var f = Math.pow(10, d);
    var n = value < 0 ? -Math.abs(value) : Math.abs(value);
    var r = Math.round((n + Number.EPSILON) * f) / f;
    return value < 0 ? -r : r;
  }

  /* 1234567.5 → "1,234,567.50" (or "1,234,568" for a 0-decimal currency). */
  function group(value, digits) {
    var d = typeof digits === 'number' ? digits : 2;
    var n = isFinite(value) ? value : 0;
    var fixed = Math.abs(round(n, d)).toFixed(d);
    var parts = fixed.split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (n < 0 ? '-' : '') + parts.join('.');
  }

  /* "$1,234.50"; the PDF gets the same figure with pdfSymbol(). */
  function money(value, code, usePdfSymbol) {
    if (!isFinite(value)) return '\u2014';
    var sym = usePdfSymbol ? pdfSymbol(code) : currency(code).symbol;
    var neg = value < 0;
    return (neg ? '-' : '') + sym + group(Math.abs(value), decimals(code));
  }

  /* ------------------------------------------------------------------ text */

  /* Characters the standard PDF font cannot draw, mapped to a plain
     alternative where one reads better than "?". Typographic marks the font
     does have — curly quotes, en and em dashes, bullets, ellipses — are left
     alone. Anything left outside Latin-1 / WinAnsi (Korean, Chinese,
     Cyrillic, emoji) becomes "?" and the page warns about it before the file
     is downloaded. */
  var TYPOGRAPHY = {
    '\u2212': '-', '\u2010': '-', '\u2011': '-',
    '\u00A0': ' ', '\u202F': ' ', '\u2009': ' ',
    '\u200B': '', '\u200C': '', '\u200D': '', '\uFEFF': '',
    '\u20A9': 'KRW ', '\u20BD': 'RUB ', '\u20B9': 'INR ', '\u20BA': 'TL ',
    '\u2192': '->', '\u2264': '<=', '\u2265': '>='
  };

  var WINANSI_EXTRA = '\u20AC\u201A\u0192\u201E\u2026\u2020\u2021\u02C6\u2030\u0160\u2039\u0152\u017D\u2018\u2019\u201C\u201D\u2022\u2013\u2014\u02DC\u2122\u0161\u203A\u0153\u017E\u0178';

  function pdfText(value) {
    var s = String(value === undefined || value === null ? '' : value);
    var out = '';
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i);
      var code = s.charCodeAt(i);
      if (TYPOGRAPHY[ch] !== undefined) { out += TYPOGRAPHY[ch]; continue; }
      if (code === 10 || code === 13) { out += '\n'; continue; }
      if (code === 9) { out += ' '; continue; }
      if (code < 32) continue;
      if (code <= 0xFF) { out += ch; continue; }
      if (WINANSI_EXTRA.indexOf(ch) !== -1) { out += ch; continue; }
      /* a surrogate pair counts as one unprintable character, not two */
      if (code >= 0xD800 && code <= 0xDBFF && i + 1 < s.length) i++;
      out += '?';
    }
    return out;
  }

  /* True when the PDF will not be able to show the text as typed. */
  function needsLatinOnly(state) {
    var parts = collectText(state);
    for (var i = 0; i < parts.length; i++) {
      var s = String(parts[i] || '');
      for (var j = 0; j < s.length; j++) {
        var ch = s.charAt(j);
        var code = s.charCodeAt(j);
        if (code === 10 || code === 13) continue;
        if (TYPOGRAPHY[ch] !== undefined) continue;
        if (code <= 0xFF) continue;
        if (WINANSI_EXTRA.indexOf(ch) !== -1) continue;
        return true;
      }
    }
    return false;
  }

  function collectText(state) {
    if (!state) return [];
    var s = state.sender || {};
    var c = state.client || {};
    var list = [s.name, s.company, s.email, s.phone, s.address, s.taxId,
      c.name, c.company, c.email, c.address,
      state.number, state.notes, state.payment, state.taxLabel, state.discountLabel];
    (state.items || []).forEach(function (item) { list.push(item.description); });
    return list;
  }

  /* ------------------------------------------------------------------ totals */

  function cleanItems(items) {
    var list = Array.isArray(items) ? items : [];
    if (!list.length) return [{ description: '', qty: '1', price: '' }];
    return list.slice(0, 100);
  }

  function totals(state) {
    var code = (state && state.currency) || 'USD';
    var d = decimals(code);
    var rows = cleanItems(state && state.items).map(function (item) {
      var qty = Math.max(0, num(item.qty));
      var price = Math.max(0, num(item.price));
      return {
        description: String(item.description || ''),
        qty: qty,
        price: price,
        amount: round(qty * price, d)
      };
    });

    var sum = 0;
    rows.forEach(function (row) { sum += row.amount; });
    var subtotal = round(sum, d);

    var discount = (state && state.discount) || state || {};
    var discountType = discount.type !== undefined ? discount.type : (state && state.discountType);
    var discountInput = discount.value !== undefined ? discount.value : (state && state.discountValue);
    var rawDiscount = discountType === 'amount'
      ? Math.max(0, num(discountInput))
      : round(subtotal * Math.max(0, num(discountInput)) / 100, d);
    var discountValue = Math.min(rawDiscount, subtotal);
    var taxable = round(subtotal - discountValue, d);

    var taxRate = Math.max(0, Math.min(100, num(state && state.taxRate)));
    var taxValue = round(taxable * taxRate / 100, d);
    var total = round(taxable + taxValue, d);

    return {
      currency: code,
      decimals: d,
      rows: rows,
      count: rows.length,
      subtotal: subtotal,
      discountValue: discountValue,
      discountCapped: rawDiscount > subtotal + 0.0000001,
      taxable: taxable,
      taxRate: taxRate,
      taxValue: taxValue,
      total: total
    };
  }

  root.InvoiceCore = {
    CURRENCIES: CURRENCIES,
    currency: currency,
    decimals: decimals,
    pdfSymbol: pdfSymbol,
    num: num,
    round: round,
    group: group,
    money: money,
    pdfText: pdfText,
    needsLatinOnly: needsLatinOnly,
    totals: totals,
    cleanItems: cleanItems
  };
})(typeof self !== 'undefined' ? self : this);
