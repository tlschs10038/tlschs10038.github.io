/* Play Premium layer — self-contained, no external assets, no tracking.
   Records live only in this browser under the "pp:" namespace. */
(function () {
  'use strict';
  var reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  function lsGet(k, d) { try { var v = localStorage.getItem('pp:' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem('pp:' + k, JSON.stringify(v)); } catch (e) {} }
  function vibrate(p) { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) {} }

  /* --- WebAudio synth (off by default; created only after user toggles on) --- */
  var actx = null, soundOn = lsGet('sound', false) === true;
  function tone(freq, t0, dur, type, gain) {
    if (!actx) return;
    var o = actx.createOscillator(), g = actx.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(gain || 0.08, actx.currentTime + t0);
    g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + t0 + dur);
    o.connect(g); g.connect(actx.destination);
    o.start(actx.currentTime + t0); o.stop(actx.currentTime + t0 + dur + 0.02);
  }
  function ensureAudio() {
    if (!soundOn) return false;
    try {
      if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === 'suspended') actx.resume();
      return true;
    } catch (e) { return false; }
  }
  function click() { if (ensureAudio()) tone(660, 0, 0.07, 'triangle', 0.05); }
  function success() { if (ensureAudio()) { tone(523, 0, 0.14); tone(659, 0.1, 0.14); tone(784, 0.2, 0.22); } }
  function fail() { if (ensureAudio()) tone(196, 0, 0.2, 'sawtooth', 0.04); }

  /* --- Toast --- */
  var toastEl = null, toastTimer = 0;
  function toast(msg, ms) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.className = 'pp-toast'; toastEl.setAttribute('role', 'status');
      document.body.appendChild(toastEl);
    }
    toastEl.innerHTML = '';
    var span = document.createElement('span'); span.textContent = msg; toastEl.appendChild(span);
    var close = document.createElement('button'); close.type = 'button'; close.textContent = '닫기';
    close.onclick = function () { toastEl.classList.remove('show'); };
    toastEl.appendChild(close);
    requestAnimationFrame(function () { toastEl.classList.add('show'); });
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, ms || 5200);
  }

  /* --- Confetti (light, canvas, skipped when reduced-motion) --- */
  function celebrate() {
    success(); vibrate([30, 40, 30]);
    if (reduced) return;
    var c = document.createElement('canvas'); c.className = 'pp-confetti';
    c.width = innerWidth; c.height = innerHeight; document.body.appendChild(c);
    var x = c.getContext('2d'), colors = ['#b33a2b', '#191813', '#c9a227', '#2e6f4e', '#fbf9f4'], ps = [];
    for (var i = 0; i < 90; i++) ps.push({
      x: Math.random() * c.width, y: -20 - Math.random() * c.height * 0.3,
      w: 5 + Math.random() * 6, h: 8 + Math.random() * 8,
      vy: 2 + Math.random() * 3, vx: -1.2 + Math.random() * 2.4,
      r: Math.random() * Math.PI, vr: -0.1 + Math.random() * 0.2,
      col: colors[i % colors.length]
    });
    var t0 = performance.now();
    (function frame(t) {
      x.clearRect(0, 0, c.width, c.height);
      ps.forEach(function (p) {
        p.y += p.vy; p.x += p.vx; p.r += p.vr;
        x.save(); x.translate(p.x, p.y); x.rotate(p.r); x.fillStyle = p.col;
        x.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); x.restore();
      });
      if (t - t0 < 2200) requestAnimationFrame(frame); else c.remove();
    })(t0);
  }

  /* --- Share / copy helper --- */
  function share(text) {
    var url = location.href;
    if (navigator.share) { navigator.share({ title: document.title, text: text, url: url }).catch(function () {}); return; }
    var payload = text + '\n' + url;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(payload).then(function () { toast('결과를 복사했어요. 붙여넣어 공유하세요.'); },
        function () { prompt('복사하세요', payload); });
    } else prompt('복사하세요', payload);
  }

  /* --- Best records: mode 'max' (default) or 'min'. Returns {best, isNew} --- */
  function recordBest(gameId, value, mode) {
    if (typeof value !== 'number' || !isFinite(value)) return null;
    var key = 'best:' + gameId, cur = lsGet(key, null), isNew = false;
    if (cur === null || (mode === 'min' ? value < cur : value > cur)) { cur = value; isNew = true; lsSet(key, cur); }
    return { best: cur, isNew: isNew };
  }
  function getBest(gameId) { return lsGet('best:' + gameId, null); }

  /* --- Toolbar: sound / fullscreen / share (+ pause where safe) --- */
  function init(opts) {
    opts = opts || {};
    if (document.querySelector('.pp-bar')) return;
    var bar = document.createElement('div'); bar.className = 'pp-bar';
    bar.setAttribute('aria-label', '게임 보조 도구');
    function mkBtn(label, title, fn) {
      var b = document.createElement('button'); b.type = 'button';
      b.textContent = label; b.title = title; b.setAttribute('aria-label', title);
      b.onclick = function () { fn(b); }; bar.appendChild(b); return b;
    }
    var snd = mkBtn(soundOn ? '소리 켬' : '소리 끔', '효과음 켜기/끄기 (기본 꺼짐)', function (b) {
      soundOn = !soundOn; lsSet('sound', soundOn);
      b.textContent = soundOn ? '소리 켬' : '소리 끔';
      b.setAttribute('aria-pressed', String(soundOn));
      if (soundOn) { ensureAudio(); success(); toast('효과음을 켰어요. 이 브라우저에만 기억합니다.'); }
      else toast('효과음을 껐어요.');
    });
    snd.setAttribute('aria-pressed', String(soundOn));
    if (document.documentElement.requestFullscreen) {
      mkBtn('전체화면', '전체화면 전환', function () {
        if (document.fullscreenElement) document.exitFullscreen().catch(function () {});
        else document.documentElement.requestFullscreen().catch(function () { toast('이 브라우저에서는 전체화면을 열 수 없어요.'); });
      });
    }
    if (opts.pause) {
      var ov = document.createElement('div'); ov.className = 'pp-pause';
      ov.innerHTML = '<div class="box"><h2>잠시 멈춤</h2><p>쉬었다가 이어서 하세요.</p></div>';
      var resume = document.createElement('button'); resume.type = 'button'; resume.textContent = '계속하기';
      resume.onclick = function () { ov.classList.remove('show'); };
      ov.querySelector('.box').appendChild(resume);
      document.body.appendChild(ov);
      mkBtn('일시정지', '화면을 가리고 잠시 멈추기', function () { ov.classList.add('show'); resume.focus(); });
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') ov.classList.remove('show');
      });
    }
    mkBtn('공유', '이 게임 링크 공유/복사', function () {
      share(opts.shareText || (document.title + ' — 브라우저에서 바로 플레이'));
    });
    document.body.appendChild(bar);

    /* gentle click feedback on game buttons when sound is on */
    document.addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('button') && !bar.contains(e.target)) { click(); vibrate(8); }
    }, true);

    /* first-visit onboarding toast, once per game */
    if (opts.gameId && opts.tip && !lsGet('seen:' + opts.gameId, false)) {
      lsSet('seen:' + opts.gameId, true);
      setTimeout(function () { toast(opts.tip, 7000); }, 600);
    }
  }

  function chip(html) {
    var el = document.createElement('div'); el.className = 'pp-chip';
    el.innerHTML = html; document.body.appendChild(el); return el;
  }

  window.PlayPremium = {
    init: init, toast: toast, celebrate: celebrate, share: share, chip: chip,
    recordBest: recordBest, getBest: getBest, success: success, fail: fail,
    lsGet: lsGet, lsSet: lsSet, reducedMotion: reduced
  };
})();
