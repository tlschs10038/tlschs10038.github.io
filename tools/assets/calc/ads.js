/**
 * ads.js — AdSense loader with hidden-slot protection.
 *
 * The pages ship with placeholder ad units (data-ad-slot="0000000000").
 * Nothing is requested for a placeholder, so a preview never shows an empty
 * box and production never throws the "no slot size" TagError.
 *
 * With a real ad unit ID: the container is laid out (label hidden), the unit
 * is pushed, and it only stays on the page once AdSense reports it as filled.
 * If the script is blocked or the unit stays unfilled, the container collapses
 * back to nothing after a few seconds.
 */
(function () {
  var host = location.hostname;
  var isLocal = !host || host === 'localhost' || host === '127.0.0.1' ||
    /\.local$/.test(host) || location.protocol === 'file:';
  if (isLocal) return;

  var units = Array.prototype.slice.call(document.querySelectorAll('ins.adsbygoogle'));
  var pushable = units.filter(function (ins) {
    var slot = ins.getAttribute('data-ad-slot');
    return slot && slot !== '0000000000';
  });
  if (!pushable.length) return;

  function boxOf(ins) { return ins.closest('.ad'); }

  function settle(ins) {
    var box = boxOf(ins);
    if (!box) return;
    box.classList.remove('is-loading');
    if (ins.getAttribute('data-ad-status') === 'filled') box.classList.add('is-filled');
  }

  function collapseAll() {
    pushable.forEach(function (ins) {
      var box = boxOf(ins);
      if (box && !box.classList.contains('is-filled')) box.classList.remove('is-loading');
    });
  }

  var s = document.createElement('script');
  s.async = true;
  s.crossOrigin = 'anonymous';
  s.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-3579535751257390';
  s.addEventListener('error', collapseAll);
  s.addEventListener('load', function () {
    pushable.forEach(function (ins) {
      var box = boxOf(ins);
      if (box) box.classList.add('is-loading');
      try {
        (window.adsbygoogle = window.adsbygoogle || []).push({});
      } catch (e) {
        if (box) box.classList.remove('is-loading');
        return;
      }
      var mo = new MutationObserver(function () {
        if (!ins.getAttribute('data-ad-status')) return;
        settle(ins);
        if (ins.getAttribute('data-ad-status') === 'filled') mo.disconnect();
      });
      mo.observe(ins, { attributes: true, attributeFilter: ['data-ad-status'] });
      setTimeout(function () { if (ins.getAttribute('data-ad-status') !== 'filled') settle(ins); }, 5000);
    });
  });
  document.head.appendChild(s);
})();
