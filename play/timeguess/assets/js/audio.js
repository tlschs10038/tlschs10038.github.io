/* 아주 작은 합성 효과음 — 오디오 파일 없이 Web Audio로 만듭니다. */
(function (root) {
  'use strict';

  var ctx = null;
  var muted = false;
  try { muted = localStorage.getItem('timeguess.muted') === '1'; } catch (e) {}

  function ac() {
    if (muted) return null;
    if (!ctx) {
      var AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return null;
      try { ctx = new AC(); } catch (e) { return null; }
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function tone(c, opts) {
    var t0 = c.currentTime + (opts.delay || 0);
    var osc = c.createOscillator();
    var gain = c.createGain();
    osc.type = opts.type || 'sine';
    osc.frequency.setValueAtTime(opts.freq, t0);
    if (opts.to) osc.frequency.exponentialRampToValueAtTime(opts.to, t0 + (opts.dur || .2));
    var peak = opts.gain == null ? .12 : opts.gain;
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(peak, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + (opts.dur || .2));
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(t0);
    osc.stop(t0 + (opts.dur || .2) + .02);
  }

  var api = {
    isMuted: function () { return muted; },
    setMuted: function (v) {
      muted = !!v;
      try { localStorage.setItem('timeguess.muted', muted ? '1' : '0'); } catch (e) {}
    },
    // 라운드 시작
    start: function () {
      var c = ac(); if (!c) return;
      tone(c, { freq: 392, to: 523, dur: .18, gain: .07, type: 'triangle' });
    },
    // 슬라이더 / 버튼
    tick: function () {
      var c = ac(); if (!c) return;
      tone(c, { freq: 880, dur: .045, gain: .035, type: 'square' });
    },
    // 단서 확대
    hint: function () {
      var c = ac(); if (!c) return;
      tone(c, { freq: 660, to: 990, dur: .22, gain: .06, type: 'sine' });
      tone(c, { freq: 1320, dur: .12, gain: .03, delay: .08 });
    },
    // 정답 공개 — 점수 비율에 따라 화음이 달라집니다.
    reveal: function (ratio) {
      var c = ac(); if (!c) return;
      var base = ratio >= 0.8 ? 523.25 : ratio >= 0.55 ? 466.16 : ratio >= 0.3 ? 392 : 311.13;
      tone(c, { freq: base, dur: .32, gain: .07, type: 'triangle' });
      tone(c, { freq: base * 1.25, dur: .3, gain: .05, delay: .07 });
      if (ratio >= 0.8) tone(c, { freq: base * 1.5, dur: .34, gain: .05, delay: .14 });
      if (ratio < 0.3) tone(c, { freq: base * 0.75, dur: .4, gain: .045, delay: .05, type: 'sine' });
    },
    // 연속 고득점 콤보 — 연속 횟수만큼 음이 올라갑니다. (표시용 연출, 점수 무관)
    combo: function (n) {
      var c = ac(); if (!c) return;
      var steps = Math.min(Math.max(n || 2, 2), 5);
      for (var i = 0; i < steps; i++) {
        tone(c, { freq: 659.25 * Math.pow(1.122, i), dur: .22, gain: .05, delay: .28 + i * .09, type: 'triangle' });
      }
    },
    // 마지막 결과
    finish: function (ratio) {
      var c = ac(); if (!c) return;
      var notes = ratio >= 0.75 ? [523.25, 659.25, 783.99, 1046.5] : [392, 466.16, 523.25];
      notes.forEach(function (f, i) {
        tone(c, { freq: f, dur: .5, gain: .055, delay: i * .12, type: 'triangle' });
      });
    }
  };

  root.TGAudio = api;
})(typeof self !== 'undefined' ? self : this);
