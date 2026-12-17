/* audio.js — Web Audio 자체 합성 효과음. 외부 파일 없음. */
window.G1 = window.G1 || {};
(function (G1) {
  'use strict';

  var ctx = null, master = null;
  var muted = false;
  try { muted = localStorage.getItem('g1.muted') === '1'; } catch (e) {}

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return ctx;
    }
    var C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    try { ctx = new C(); } catch (e) { return null; }
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
    return ctx;
  }

  function tone(opt) {
    var c = ensure();
    if (!c || muted) return;
    var freq = opt.f || 440, dur = opt.t || 0.09, type = opt.type || 'sine';
    var gain = opt.g == null ? 0.12 : opt.g;
    var delay = opt.delay || 0;
    var slide = opt.slide || 0;
    var t0 = c.currentTime + delay;
    var o = c.createOscillator();
    var g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(master);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }

  function noise(opt) {
    var c = ensure();
    if (!c || muted) return;
    var dur = opt.t || 0.06, gain = opt.g == null ? 0.05 : opt.g;
    var n = Math.floor(c.sampleRate * dur);
    var buf = c.createBuffer(1, n, c.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2.2);
    var src = c.createBufferSource();
    src.buffer = buf;
    var f = c.createBiquadFilter();
    f.type = 'bandpass'; f.frequency.value = opt.f || 1800; f.Q.value = 0.9;
    var g = c.createGain(); g.gain.value = gain;
    src.connect(f); f.connect(g); g.connect(master);
    src.start(c.currentTime + (opt.delay || 0));
  }

  var A = {
    /* 타자 (IME 조합 등 연속 입력 시 40ms 스로틀) */
    key: function (i) {
      var now = Date.now();
      if (now - (A._keyAt || 0) < 40) return;
      A._keyAt = now;
      tone({ f: 1180 + ((i || 0) % 5) * 46, t: 0.035, type: 'square', g: 0.028, slide: -220 });
      noise({ t: 0.02, g: 0.022, f: 2400 });
    },
    /* 새 규칙 등장 */
    reveal: function () {
      tone({ f: 620, t: 0.07, type: 'triangle', g: 0.09 });
      tone({ f: 930, t: 0.1, type: 'triangle', g: 0.07, delay: 0.075 });
    },
    /* 규칙 통과 */
    ding: function () {
      tone({ f: 880, t: 0.1, type: 'sine', g: 0.13 });
      tone({ f: 1318.5, t: 0.16, type: 'sine', g: 0.1, delay: 0.085 });
    },
    /* 연속 통과 콤보 — 스트릭이 길수록 음이 올라갑니다 */
    combo: function (n) {
      var base = 659.25 * Math.pow(2, Math.min(Math.max(n - 3, 0), 8) / 12);
      [1, 1.25, 1.5].forEach(function (r, i) {
        tone({ f: base * r, t: 0.11, type: 'triangle', g: 0.1, delay: i * 0.06 });
      });
    },
    /* 틀림 */
    buzz: function () {
      tone({ f: 172, t: 0.16, type: 'sawtooth', g: 0.07, slide: -60 });
      noise({ t: 0.07, g: 0.02, f: 700 });
    },
    /* 체크 */
    pop: function (on) {
      tone({ f: on ? 760 : 420, t: 0.055, type: 'sine', g: 0.08, slide: on ? 180 : -120 });
    },
    /* 클릭감 */
    tick: function () {
      noise({ t: 0.03, g: 0.03, f: 1500 });
    },
    /* 도장 찍는 소리 */
    stamp: function () {
      tone({ f: 168, t: 0.13, type: 'sine', g: 0.17, slide: -74 });
      noise({ t: 0.1, g: 0.085, f: 520 });
      noise({ t: 0.05, g: 0.03, f: 2400, delay: 0.02 });
    },
    /* 클리어 팡파레 */
    fanfare: function () {
      var notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach(function (f, i) {
        tone({ f: f, t: 0.16, type: 'triangle', g: 0.11, delay: i * 0.12 });
      });
      tone({ f: 1046.5, t: 0.5, type: 'sine', g: 0.1, delay: 0.5 });
      tone({ f: 1318.5, t: 0.5, type: 'sine', g: 0.06, delay: 0.5 });
      tone({ f: 1567.98, t: 0.6, type: 'sine', g: 0.05, delay: 0.5 });
      noise({ t: 0.35, g: 0.035, f: 3200, delay: 0.48 });
    },
    /* 실패(포기·시간초과) */
    down: function () {
      [392, 330, 262].forEach(function (f, i) {
        tone({ f: f, t: 0.22, type: 'triangle', g: 0.09, delay: i * 0.16 });
      });
    },
    isMuted: function () { return muted; },
    setMuted: function (m) {
      muted = !!m;
      try { localStorage.setItem('g1.muted', muted ? '1' : '0'); } catch (e) {}
      if (muted && ctx) { /* 조용히 */ }
    },
    toggle: function () { A.setMuted(!muted); return muted; },
    /* 진동 */
    hv: function (pattern) {
      try {
        if (!muted && navigator.vibrate) navigator.vibrate(pattern);
      } catch (e) {}
    }
  };

  G1.Audio = A;
})(window.G1);
