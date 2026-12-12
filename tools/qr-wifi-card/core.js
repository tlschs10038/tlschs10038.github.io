/* ==========================================================================
   QR card — payload builders (text, Wi-Fi, vCard)
   No dependencies. Browser: window.QrCore. Node: require().
   ========================================================================== */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.QrCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* Characters that carry meaning inside a WIFI: payload are backslash-escaped,
     per the format Android and iOS both read. */
  function wifiEscape(s) {
    return String(s == null ? '' : s).replace(/([\\;,:"])/g, '\\$1');
  }

  /* WIFI:T:WPA;S:<ssid>;P:<password>;H:true;; */
  function wifiPayload(o) {
    var opt = o || {};
    var ssid = String(opt.ssid == null ? '' : opt.ssid);
    var security = opt.security || 'WPA';
    var hidden = !!opt.hidden;
    if (!ssid.trim()) return { ok: false, text: '', error: 'Enter the network name (SSID) first.' };

    var parts = [];
    parts.push('T:' + security);
    parts.push('S:' + wifiEscape(ssid));
    if (security !== 'nopass') parts.push('P:' + wifiEscape(opt.password));
    if (hidden) parts.push('H:true');
    return { ok: true, text: 'WIFI:' + parts.join(';') + ';;' };
  }

  /* vCard 3.0: the version every scanner and phone OS reads. */
  function vcardEscape(s) {
    return String(s == null ? '' : s)
      .replace(/\\/g, '\\\\')
      .replace(/\n/g, '\\n')
      .replace(/;/g, '\\;')
      .replace(/,/g, '\\,');
  }

  function vcardPayload(o) {
    var f = o || {};
    var first = String(f.firstName || '').trim();
    var last = String(f.lastName || '').trim();
    var full = [first, last].filter(Boolean).join(' ').trim();
    var org = String(f.org || '').trim();
    if (!full && !org) return { ok: false, text: '', error: 'Enter at least a name or a company.' };

    var lines = ['BEGIN:VCARD', 'VERSION:3.0'];
    lines.push('N:' + vcardEscape(last) + ';' + vcardEscape(first) + ';;;');
    lines.push('FN:' + vcardEscape(full || org));
    if (org) lines.push('ORG:' + vcardEscape(org));
    if (String(f.title || '').trim()) lines.push('TITLE:' + vcardEscape(String(f.title).trim()));
    if (String(f.phone || '').trim()) lines.push('TEL;TYPE=CELL:' + vcardEscape(String(f.phone).trim()));
    if (String(f.email || '').trim()) lines.push('EMAIL;TYPE=INTERNET:' + vcardEscape(String(f.email).trim()));
    if (String(f.url || '').trim()) lines.push('URL:' + vcardEscape(String(f.url).trim()));

    var street = String(f.street || '').trim();
    var city = String(f.city || '').trim();
    var region = String(f.region || '').trim();
    var zip = String(f.zip || '').trim();
    var country = String(f.country || '').trim();
    if (street || city || region || zip || country) {
      lines.push('ADR;TYPE=WORK:;;' + [street, city, region, zip, country].map(vcardEscape).join(';'));
    }
    if (String(f.note || '').trim()) lines.push('NOTE:' + vcardEscape(String(f.note).trim()));
    lines.push('END:VCARD');
    return { ok: true, text: lines.join('\n') };
  }

  function textPayload(s) {
    var text = String(s == null ? '' : s);
    if (!text.trim()) return { ok: false, text: '', error: 'Type something to encode.' };
    return { ok: true, text: text };
  }

  /* Byte capacity per version at each error-correction level is fixed by the
     spec (ISO/IEC 18004). Version 40 at level L holds 2,953 bytes in byte
     mode; a UTF-8 character can take two to four of those bytes. */
  var MAX_BYTES = { L: 2953, M: 2331, Q: 1663, H: 1273 };

  function utf8Bytes(s) {
    if (typeof TextEncoder !== 'undefined') {
      var enc = new TextEncoder().encode(String(s));
      return enc.length;
    }
    return unescape(encodeURIComponent(String(s))).length;
  }

  /* WCAG relative luminance, used to warn about a code nobody can scan. */
  function luminance(hex) {
    var h = String(hex || '').replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    if (!/^[0-9a-fA-F]{6}$/.test(h)) return 0;
    var rgb = [0, 2, 4].map(function (i) {
      var c = parseInt(h.substr(i, 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
  }

  function contrast(a, b) {
    var la = luminance(a), lb = luminance(b);
    var hi = Math.max(la, lb), lo = Math.min(la, lb);
    return (hi + 0.05) / (lo + 0.05);
  }

  return {
    wifiEscape: wifiEscape,
    wifiPayload: wifiPayload,
    vcardEscape: vcardEscape,
    vcardPayload: vcardPayload,
    textPayload: textPayload,
    utf8Bytes: utf8Bytes,
    contrast: contrast,
    luminance: luminance,
    MAX_BYTES: MAX_BYTES
  };
});
