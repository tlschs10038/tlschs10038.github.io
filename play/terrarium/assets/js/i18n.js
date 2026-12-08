/* 작은 생태계 — 언어 사전 도우미
 * 새 언어: assets/i18n/{code}.js 를 같은 키 구조로 추가하고 SUPPORTED에 넣으면 됩니다.
 */
(function (root) {
  'use strict';
  var SUPPORTED = ['ko', 'en'];
  var FALLBACK = 'ko';
  var KEY = 'terrarium.lang';
  var lang = 'ko';

  function stored() {
    try { return localStorage.getItem(KEY); } catch (e) { return null; }
  }
  function detect() {
    var s = stored();
    if (s && SUPPORTED.indexOf(s) >= 0) return s;
    var nav = (navigator.language || 'ko').toLowerCase();
    if (nav.indexOf('ko') === 0) return 'ko';
    return 'en';
  }
  function dict() {
    var all = root.TERR_I18N || {};
    return all[lang] || all[FALLBACK] || {};
  }
  function get(path) {
    var parts = path.split('.');
    var cur = dict();
    for (var i = 0; i < parts.length; i++) {
      if (!cur || typeof cur !== 'object') return undefined;
      cur = cur[parts[i]];
    }
    return cur;
  }
  function fmt(str, vars) {
    if (typeof str !== 'string') return str;
    return str.replace(/\{(\w+)\}/g, function (m, k) {
      return vars && vars[k] != null ? String(vars[k]) : m;
    });
  }
  function t(path, vars) {
    var v = get(path);
    if (v == null) {
      var all = root.TERR_I18N || {};
      var fb = all[FALLBACK] || {};
      var parts = path.split('.'), cur = fb;
      for (var i = 0; i < parts.length; i++) { if (!cur) break; cur = cur[parts[i]]; }
      v = cur;
    }
    if (typeof v === 'string') return fmt(v, vars);
    return v == null ? path : v;
  }
  function sp(id) {
    var s = get('species.' + id);
    return s || (root.TERR_I18N[FALLBACK].species || {})[id] || { name: id, hint: '', note: '', say: [] };
  }
  function item(id) {
    return get('items.' + id) || { name: id, blurb: '' };
  }
  function souvenir(id) {
    return get('souvenirs.' + id) || { name: id, desc: '' };
  }
  function weatherLabel(id) { return t('weather.' + id + '.name'); }
  function gradeLabel(id) { return t('grade.' + id); }
  function foodTag(id) { return t('foodTag.' + id); }
  function propTag(id) { return t('propTag.' + id); }

  function apply(node) {
    node = node || document;
    var list = node.querySelectorAll('[data-i18n]');
    for (var i = 0; i < list.length; i++) {
      var el = list[i];
      var key = el.getAttribute('data-i18n');
      var val = t(key);
      if (typeof val === 'string') el.textContent = val;
    }
    var ph = node.querySelectorAll('[data-i18n-ph]');
    for (var j = 0; j < ph.length; j++) {
      ph[j].setAttribute('placeholder', t(ph[j].getAttribute('data-i18n-ph')));
    }
    var ti = node.querySelectorAll('[data-i18n-title]');
    for (var k = 0; k < ti.length; k++) {
      ti[k].setAttribute('title', t(ti[k].getAttribute('data-i18n-title')));
    }
    var al = node.querySelectorAll('[data-i18n-aria]');
    for (var m = 0; m < al.length; m++) {
      al[m].setAttribute('aria-label', t(al[m].getAttribute('data-i18n-aria')));
    }
    document.documentElement.lang = lang;
  }

  function setLang(next) {
    if (SUPPORTED.indexOf(next) < 0 || next === lang) return lang;
    lang = next;
    try { localStorage.setItem(KEY, lang); } catch (e) {}
    if (root.TERR_AUDIO && root.TERR_AUDIO.onLang) root.TERR_AUDIO.onLang(lang);
    document.dispatchEvent(new CustomEvent('terrarium:lang', { detail: { lang: lang } }));
    return lang;
  }
  function init() { lang = detect(); return lang; }
  function date(ts) {
    try {
      return new Intl.DateTimeFormat(lang === 'ko' ? 'ko-KR' : 'en-GB', { month: 'long', day: 'numeric' }).format(new Date(ts));
    } catch (e) { return new Date(ts).toDateString(); }
  }
  function dateTime(ts) {
    try {
      return new Intl.DateTimeFormat(lang === 'ko' ? 'ko-KR' : 'en-GB', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(ts));
    } catch (e) { return new Date(ts).toLocaleString(); }
  }
  function clock(ts) {
    try {
      return new Intl.DateTimeFormat(lang === 'ko' ? 'ko-KR' : 'en-GB', { hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(ts));
    } catch (e) {
      var d = new Date(ts);
      return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    }
  }
  function listJoin(arr) {
    return arr.join(lang === 'ko' ? ' · ' : ' · ');
  }

  root.TI18N = {
    SUPPORTED: SUPPORTED, KEY: KEY,
    init: init, setLang: setLang, lang: function () { return lang; },
    t: t, fmt: fmt, sp: sp, item: item, souvenir: souvenir,
    weather: weatherLabel, grade: gradeLabel, foodTag: foodTag, propTag: propTag,
    apply: apply, date: date, dateTime: dateTime, clock: clock, listJoin: listJoin,
    dict: dict
  };
}(typeof self !== 'undefined' ? self : this));
