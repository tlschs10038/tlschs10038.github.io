/* Shared money formatting for the calculator pages. */
(function (root) {
  'use strict';
  var SYMBOLS = { USD: '$', EUR: '\u20ac', GBP: '\u00a3', CAD: 'C$', AUD: 'A$', NZD: 'NZ$', KRW: '\u20a9', JPY: '\u00a5' };
  var LIST = [
    { code: 'USD', label: 'USD $' },
    { code: 'EUR', label: 'EUR \u20ac' },
    { code: 'GBP', label: 'GBP \u00a3' },
    { code: 'CAD', label: 'CAD C$' },
    { code: 'AUD', label: 'AUD A$' },
    { code: 'NZD', label: 'NZD NZ$' }
  ];

  function group(n, digits) {
    var d = typeof digits === 'number' ? digits : 0;
    var neg = n < 0;
    var fixed = Math.abs(n).toFixed(d);
    var parts = fixed.split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (neg ? '-' : '') + parts.join('.');
  }

  function fmt(n, code, digits) {
    var d = typeof digits === 'number' ? digits : 0;
    var sym = SYMBOLS[code] || '$';
    if (!isFinite(n)) return sym + '\u2014';
    var neg = n < 0;
    return (neg ? '-' : '') + sym + group(Math.abs(n), d);
  }

  function pct(n, digits) {
    var d = typeof digits === 'number' ? digits : 1;
    if (!isFinite(n)) return '\u2014';
    return group(n, d) + '%';
  }

  root.Money = { SYMBOLS: SYMBOLS, LIST: LIST, fmt: fmt, group: group, pct: pct };
})(typeof self !== 'undefined' ? self : this);
