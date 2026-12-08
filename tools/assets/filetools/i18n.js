/* filetools — language switch and text binding.
   One dictionary per page; the choice is kept in localStorage and can be
   forced with ?lang=ko or ?lang=en. */
(function () {
  'use strict';

  var KEY = 'filetools.lang';
  var listeners = [];
  var dict = {};
  var lang = 'ko';

  function normalize(value) {
    return value === 'ko' || value === 'en' ? value : null;
  }

  function detect() {
    var q = null;
    try { q = normalize(new URLSearchParams(location.search).get('lang')); } catch (e) {}
    if (q) return q;
    try {
      var saved = normalize(localStorage.getItem(KEY));
      if (saved) return saved;
    } catch (e) {}
    var nav = (navigator.language || navigator.userLanguage || '').toLowerCase();
    return nav.indexOf('ko') === 0 ? 'ko' : 'en';
  }

  function lookup(key) {
    var parts = key.split('.');
    var node = dict[lang];
    for (var i = 0; i < parts.length && node; i++) node = node[parts[i]];
    if (node === undefined || node === null) {
      node = dict.ko;
      for (var j = 0; j < parts.length && node; j++) node = node[parts[j]];
    }
    return typeof node === 'string' ? node : key;
  }

  function interpolate(text, vars) {
    if (!vars) return text;
    return text.replace(/\{(\w+)\}/g, function (m, name) {
      return vars[name] === undefined ? m : String(vars[name]);
    });
  }

  function apply() {
    document.documentElement.lang = lang;
    var meta = (dict[lang] && dict[lang].meta) || {};
    if (meta.title) document.title = meta.title;
    var desc = document.querySelector('meta[name="description"]');
    if (desc && meta.description) desc.setAttribute('content', meta.description);

    var nodes = document.querySelectorAll('[data-i18n]');
    for (var i = 0; i < nodes.length; i++) {
      nodes[i].textContent = lookup(nodes[i].getAttribute('data-i18n'));
    }
    var ph = document.querySelectorAll('[data-i18n-placeholder]');
    for (var p = 0; p < ph.length; p++) {
      ph[p].setAttribute('placeholder', lookup(ph[p].getAttribute('data-i18n-placeholder')));
    }
    var al = document.querySelectorAll('[data-i18n-aria]');
    for (var a = 0; a < al.length; a++) {
      al[a].setAttribute('aria-label', lookup(al[a].getAttribute('data-i18n-aria')));
    }
    var ti = document.querySelectorAll('[data-i18n-title]');
    for (var t = 0; t < ti.length; t++) {
      ti[t].setAttribute('title', lookup(ti[t].getAttribute('data-i18n-title')));
    }
    var buttons = document.querySelectorAll('[data-set-lang]');
    for (var b = 0; b < buttons.length; b++) {
      buttons[b].setAttribute('aria-pressed', buttons[b].getAttribute('data-set-lang') === lang ? 'true' : 'false');
    }
    var langRoot = document.querySelector('[data-lang-root]');
    if (langRoot) langRoot.setAttribute('data-lang', lang);
  }

  function setLang(next, opts) {
    next = normalize(next);
    if (!next || next === lang) return;
    lang = next;
    try { localStorage.setItem(KEY, lang); } catch (e) {}
    apply();
    for (var i = 0; i < listeners.length; i++) listeners[i](lang, opts || {});
  }

  window.I18n = {
    init: function (dictionary) {
      dict = dictionary;
      lang = detect();
      apply();
      var buttons = document.querySelectorAll('[data-set-lang]');
      for (var i = 0; i < buttons.length; i++) {
        buttons[i].addEventListener('click', function () {
          setLang(this.getAttribute('data-set-lang'), { fromUser: true });
        });
      }
      return lang;
    },
    set: setLang,
    get lang() { return lang; },
    onChange: function (fn) { listeners.push(fn); },
    t: function (key, vars) { return interpolate(lookup(key), vars); },
    label: function (key) { return lookup(key); }
  };
})();
