/* ---------- 결과 요약 복사 ----------
   히어로 카드에 보이는 숫자를 그대로 문장으로 만들어 클립보드에 넣는다.
   서버로 보내는 값은 없다. */
(function () {
  'use strict';
  var foot = document.querySelector('.form-foot');
  var reset = document.getElementById('resetBtn');
  if (!foot || !reset) return;

  function activeHero() {
    var all = Array.prototype.slice.call(document.querySelectorAll('section.hero'));
    for (var i = 0; i < all.length; i++) if (!all[i].hidden) return all[i];
    return null;
  }

  function summary() {
    var hero = activeHero();
    if (!hero) return '';
    var h1 = document.querySelector('h1');
    var lines = [h1 ? h1.textContent.trim() : document.title];
    var cap = hero.querySelector('.hero-cap');
    var amt = hero.querySelector('.hero-amt');
    if (cap && amt) lines.push('- ' + cap.textContent.trim() + ': ' + amt.textContent.replace(/\s+/g, '').trim());
    var sub = hero.querySelector('.hero-sub');
    if (sub && sub.textContent.trim()) lines.push('  ' + sub.textContent.trim());
    Array.prototype.forEach.call(hero.querySelectorAll('.hero-stats > div'), function (row) {
      var dt = row.querySelector('dt');
      var dd = row.querySelector('dd');
      if (dt && dd && dd.textContent.trim()) lines.push('- ' + dt.textContent.trim() + ': ' + dd.textContent.trim());
    });
    var note = hero.querySelector('.hero-note');
    if (note && note.textContent.trim()) lines.push('- ' + note.textContent.trim());
    lines.push('');
    lines.push('tlschs10038 · ' + location.href.split('#')[0]);
    lines.push('2026년 기준 참고용 추정치입니다.');
    return lines.join('\n');
  }

  function copy(text, done, fail) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, fail);
      return;
    }
    fail();
  }

  function legacy(text, done) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); done(); } catch (e) { /* 무시 */ }
    document.body.removeChild(ta);
  }

  var shareBtn = document.createElement('button');
  shareBtn.type = 'button';
  shareBtn.className = 'btn-reset';
  shareBtn.textContent = '결과 공유';
  shareBtn.addEventListener('click', function () {
    var text = summary();
    if (!text) return;
    var done = function () {
      shareBtn.textContent = '공유했어요';
      setTimeout(function () { shareBtn.textContent = '결과 공유'; }, 1800);
    };
    if (navigator.share) {
      navigator.share({ title: document.title, text: text, url: location.href.split('#')[0] }).then(done, function (e) {
        if (!e || e.name !== 'AbortError') copy(text, done, function () { legacy(text, done); });
      });
    } else {
      copy(text, done, function () { legacy(text, done); });
    }
  });

  var btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'btn-reset';
  btn.textContent = '결과 복사';
  btn.addEventListener('click', function () {
    var text = summary();
    if (!text) return;
    var done = function () {
      btn.textContent = '복사했어요';
      setTimeout(function () { btn.textContent = '결과 복사'; }, 1800);
    };
    copy(text, done, function () { legacy(text, done); });
  });

  var group = document.createElement('div');
  group.className = 'foot-btns';
  reset.parentNode.insertBefore(group, reset);
  group.appendChild(shareBtn);
  group.appendChild(btn);
  group.appendChild(reset);
})();
