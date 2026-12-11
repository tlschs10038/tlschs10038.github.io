/* 작은 생태계 — 브라우저에서 합성하는 환경음과 효과음 */
(function (root) {
  'use strict';
  var ctx = null, master = null, ambient = null, muted = false;
  var engineOsc = null, engineGain = null, engineFilt = null;
  var weather = 'sun';
  var started = false;
  var timers = [];
  var noiseBuf = null;

  try { muted = localStorage.getItem('terrarium.muted') === '1'; } catch (e) {}

  function ac() {
    if (muted) return null;
    if (!ctx) {
      var AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.6;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  function noise() {
    if (noiseBuf) return noiseBuf;
    var c = ac(); if (!c) return null;
    var len = Math.floor(c.sampleRate * 2);
    var buf = c.createBuffer(1, len, c.sampleRate);
    var d = buf.getChannelData(0);
    var last = 0;
    for (var i = 0; i < len; i++) {
      var white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      d[i] = last * 3.2;
    }
    noiseBuf = buf;
    return buf;
  }

  function tone(o) {
    var c = ac(); if (!c) return;
    var t0 = c.currentTime + (o.delay || 0);
    var osc = c.createOscillator();
    var g = c.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.freq, t0);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t0 + (o.dur || 0.2));
    var peak = o.gain == null ? 0.08 : o.gain;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + (o.dur || 0.2));
    osc.connect(g); g.connect(master);
    osc.start(t0); osc.stop(t0 + (o.dur || 0.2) + 0.03);
  }

  function stopAmbient() {
    timers.forEach(function (t) { clearTimeout(t); });
    timers = [];
    if (ambient) {
      try { ambient.gain.linearRampToValueAtTime(0.0001, ctx.currentTime + 0.6); } catch (e) {}
      var old = ambient;
      setTimeout(function () { try { old.disconnect(); } catch (e) {} }, 800);
      ambient = null;
    }
  }

  function startAmbient() {
    var c = ac(); if (!c) return;
    stopAmbient();
    var n = noise(); if (!n) return;
    var src = c.createBufferSource();
    src.buffer = n; src.loop = true;
    var filt = c.createBiquadFilter();
    var gain = c.createGain();
    var base = 0.02;
    if (weather === 'rain') { filt.type = 'bandpass'; filt.frequency.value = 1100; filt.Q.value = 0.6; base = 0.075; }
    else if (weather === 'fog' || weather === 'snow') { filt.type = 'lowpass'; filt.frequency.value = 420; base = 0.035; }
    else if (weather === 'night') { filt.type = 'lowpass'; filt.frequency.value = 600; base = 0.018; }
    else { filt.type = 'lowpass'; filt.frequency.value = 900; base = 0.016; }
    src.connect(filt); filt.connect(gain); gain.connect(master);
    gain.gain.value = base;
    src.start();
    ambient = gain;

    scheduleWeather();
  }

  function scheduleWeather() {
    var c = ac(); if (!c) return;
    // 물방울
    var drop = function () {
      tone({ freq: 900 + Math.random() * 300, to: 280, dur: 0.16, gain: 0.018, type: 'sine' });
      timers.push(setTimeout(drop, 5200 + Math.random() * 7000));
    };
    timers.push(setTimeout(drop, 2200 + Math.random() * 3000));
    // 풀벌레/새
    if (weather === 'night') {
      var cricket = function () {
        for (var i = 0; i < 3; i++) {
          tone({ freq: 4100 + Math.random() * 300, dur: 0.035, gain: 0.012, delay: i * 0.06, type: 'triangle' });
        }
        tone({ freq: 2400, dur: 0.05, gain: 0.008, delay: 0.26, type: 'sine' });
        timers.push(setTimeout(cricket, 1100 + Math.random() * 1900));
      };
      timers.push(setTimeout(cricket, 800));
      var owl = function () {
        tone({ freq: 420, to: 360, dur: 0.5, gain: 0.02, type: 'sine' });
        tone({ freq: 380, to: 330, dur: 0.45, gain: 0.016, delay: 0.7, type: 'sine' });
        timers.push(setTimeout(owl, 14000 + Math.random() * 20000));
      };
      timers.push(setTimeout(owl, 9000));
    } else if (weather === 'sun' || weather === 'snow') {
      var bird = function () {
        var f = 2600 + Math.random() * 900;
        tone({ freq: f, to: f + 500, dur: 0.07, gain: 0.009, type: 'sine' });
        tone({ freq: f + 300, to: f + 700, dur: 0.06, gain: 0.007, delay: 0.12, type: 'sine' });
        timers.push(setTimeout(bird, 5000 + Math.random() * 9000));
      };
      timers.push(setTimeout(bird, 3500));
    } else if (weather === 'rain') {
      // 가끔 물방울이 더 크게
      var plip = function () {
        tone({ freq: 1400, to: 400, dur: 0.1, gain: 0.02, type: 'sine' });
        timers.push(setTimeout(plip, 1800 + Math.random() * 2600));
      };
      timers.push(setTimeout(plip, 1200));
    }
  }

  var api = {
    isMuted: function () { return muted; },
    setMuted: function (v) {
      muted = !!v;
      try { localStorage.setItem('terrarium.muted', muted ? '1' : '0'); } catch (e) {}
      if (muted) stopAmbient();
      else if (started) startAmbient();
    },
    start: function (w) {
      if (w) weather = w;
      if (started) return;
      if (!ac()) return;
      started = true;
      startAmbient();
    },
    setWeather: function (w) {
      weather = w;
      if (started && !muted) startAmbient();
    },
    chime: function () {
      tone({ freq: 784, dur: 0.5, gain: 0.05, type: 'sine' });
      tone({ freq: 1046, dur: 0.55, gain: 0.04, type: 'sine', delay: 0.09 });
      tone({ freq: 1318, dur: 0.5, gain: 0.025, type: 'sine', delay: 0.18 });
    },
    softChime: function () {
      tone({ freq: 880, dur: 0.28, gain: 0.03, type: 'sine' });
      tone({ freq: 1174, dur: 0.3, gain: 0.02, type: 'sine', delay: 0.08 });
    },
    blip: function () {
      tone({ freq: 620 + Math.random() * 80, to: 880, dur: 0.09, gain: 0.035, type: 'triangle' });
    },
    drop: function () {
      tone({ freq: 1200, to: 520, dur: 0.12, gain: 0.03, type: 'sine' });
    },
    spray: function () {
      var c = ac(); if (!c) return;
      var n = noise(); if (!n) return;
      var src = c.createBufferSource(); src.buffer = n;
      var f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 2400;
      var g = c.createGain();
      var t0 = c.currentTime;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.05, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.28);
      src.connect(f); f.connect(g); g.connect(master);
      src.start(t0); src.stop(t0 + 0.3);
    },
    buy: function () {
      tone({ freq: 300, to: 220, dur: 0.12, gain: 0.04, type: 'triangle' });
      tone({ freq: 600, dur: 0.08, gain: 0.02, delay: 0.06, type: 'sine' });
    },
    weather: function () {
      tone({ freq: 500, to: 900, dur: 0.35, gain: 0.025, type: 'sine' });
      tone({ freq: 250, to: 180, dur: 0.4, gain: 0.02, type: 'sine' });
    },
    gift: function () {
      tone({ freq: 988, dur: 0.16, gain: 0.035, type: 'sine' });
      tone({ freq: 1318, dur: 0.3, gain: 0.03, type: 'sine', delay: 0.1 });
    },
    level: function () {
      [523, 659, 784, 1046].forEach(function (f, i) {
        tone({ freq: f, dur: 0.45, gain: 0.035, delay: i * 0.11, type: 'sine' });
      });
    },
    heart: function () {
      tone({ freq: 700, to: 900, dur: 0.12, gain: 0.02, type: 'sine' });
    },
    /* ── ASMR · 행동 소리 ── */
    crunch: function () {
      var c = ac(); if (!c) return;
      var n = noise(); if (!n) return;
      for (var i = 0; i < 3; i++) {
        var src = c.createBufferSource(); src.buffer = n;
        var f = c.createBiquadFilter(); f.type = 'bandpass';
        f.frequency.value = 1900 + i * 700; f.Q.value = 1.6;
        var g = c.createGain();
        var t0 = c.currentTime + i * 0.07;
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(0.02 - i * 0.004, t0 + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.09);
        src.connect(f); f.connect(g); g.connect(master);
        src.start(t0); src.stop(t0 + 0.1);
      }
    },
    snore: function () {
      tone({ freq: 150, to: 120, dur: 1.1, gain: 0.016, type: 'sine' });
      tone({ freq: 138, to: 108, dur: 0.9, gain: 0.011, type: 'sine', delay: 1.3 });
    },
    splash: function () {
      var c = ac(); if (!c) return;
      var n = noise(); if (!n) return;
      var src = c.createBufferSource(); src.buffer = n;
      var f = c.createBiquadFilter(); f.type = 'bandpass';
      f.frequency.setValueAtTime(900, c.currentTime);
      f.frequency.exponentialRampToValueAtTime(2600, c.currentTime + 0.18);
      f.Q.value = 0.9;
      var g = c.createGain();
      var t0 = c.currentTime;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.022, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.26);
      src.connect(f); f.connect(g); g.connect(master);
      src.start(t0); src.stop(t0 + 0.3);
    },
    drip: function () {
      tone({ freq: 1500 + Math.random() * 500, to: 420, dur: 0.12, gain: 0.014, type: 'sine' });
    },
    wing: function () {
      tone({ freq: 320, to: 520, dur: 0.12, gain: 0.012, type: 'triangle' });
      tone({ freq: 420, to: 640, dur: 0.1, gain: 0.009, type: 'triangle', delay: 0.13 });
    },
    /* ── 탐사정 엔진 ───────────────────────────────────
     * 프로펠러·프로펠러 물살·드릴의 낮은 웅웅거림. 켜져 있는 동안만
     * 소리를 내고, 속도에 따라 음높이가 올라갑니다. */
    engine: function (on, form, speed) {
      var c = ac(); if (!c) return;
      if (!on) {
        if (engineGain) {
          try { engineGain.gain.linearRampToValueAtTime(0.0001, c.currentTime + 0.35); } catch (e) {}
          var eg = engineGain, eo = engineOsc, ef = engineFilt;
          engineGain = engineOsc = engineFilt = null;
          setTimeout(function () {
            try { eo.stop(); } catch (e) {}
            try { eg.disconnect(); ef.disconnect(); } catch (e) {}
          }, 600);
        }
        return;
      }
      if (!engineOsc) {
        engineOsc = c.createOscillator();
        engineOsc.type = 'sawtooth';
        engineOsc.frequency.value = form === 'drill' ? 54 : form === 'sub' ? 68 : 92;
        engineFilt = c.createBiquadFilter();
        engineFilt.type = 'lowpass';
        engineFilt.frequency.value = 340;
        engineFilt.Q.value = 3.2;
        engineGain = c.createGain();
        engineGain.gain.value = 0.0001;
        engineOsc.connect(engineFilt); engineFilt.connect(engineGain); engineGain.connect(master);
        engineOsc.start();
        engineGain.gain.exponentialRampToValueAtTime(form === 'drill' ? 0.055 : 0.032, c.currentTime + 0.5);
      }
      var base = form === 'drill' ? 50 : form === 'sub' ? 64 : 88;
      var sp2 = Math.min(1, (speed || 0) / 3.2);
      try {
        engineOsc.frequency.setTargetAtTime(base + sp2 * 42, c.currentTime, 0.12);
        engineFilt.frequency.setTargetAtTime(320 + sp2 * 620, c.currentTime, 0.12);
      } catch (e) {}
    },
    /* 삽으로 흙을 파는 소리 — 사각한 흙 부스러기 */
    dig: function () {
      var c = ac(); if (!c) return;
      var n = noise(); if (!n) return;
      for (var i = 0; i < 3; i++) {
        var src = c.createBufferSource(); src.buffer = n;
        var f = c.createBiquadFilter(); f.type = 'lowpass';
        f.frequency.value = 520 + i * 260; f.Q.value = 0.9;
        var g = c.createGain();
        var t0 = c.currentTime + i * 0.045;
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(0.05 - i * 0.012, t0 + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.11);
        src.connect(f); f.connect(g); g.connect(master);
        src.start(t0); src.stop(t0 + 0.13);
      }
      tone({ freq: 120, to: 70, dur: 0.14, gain: 0.03, type: 'triangle' });
    },
    /* 물을 붓는 소리 — 찰랑 + 물방울 */
    pour: function () {
      var c = ac(); if (!c) return;
      var n = noise(); if (!n) return;
      var src = c.createBufferSource(); src.buffer = n;
      var f = c.createBiquadFilter(); f.type = 'bandpass';
      f.frequency.setValueAtTime(900, c.currentTime);
      f.frequency.exponentialRampToValueAtTime(1900, c.currentTime + 0.3);
      f.Q.value = 1.2;
      var g = c.createGain();
      var t0 = c.currentTime;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.032, t0 + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.42);
      src.connect(f); f.connect(g); g.connect(master);
      src.start(t0); src.stop(t0 + 0.45);
      for (var i = 0; i < 3; i++) {
        tone({ freq: 1100 + Math.random() * 500, to: 380, dur: 0.1, gain: 0.012, delay: 0.08 + i * 0.09, type: 'sine' });
      }
    },
    shutter: function () {
      tone({ freq: 1800, to: 900, dur: 0.05, gain: 0.02, type: 'square' });
      tone({ freq: 1200, to: 700, dur: 0.05, gain: 0.014, delay: 0.06, type: 'square' });
    },
    shock: function () {
      tone({ freq: 300, to: 140, dur: 0.2, gain: 0.03, type: 'triangle' });
    }
  };

  root.TERR_AUDIO = api;
}(typeof self !== 'undefined' ? self : this));
