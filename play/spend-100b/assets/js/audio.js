/* 효과음 — Web Audio 로 그때그때 합성합니다. 오디오 파일은 쓰지 않습니다. */

const KEY = 'spend100b.mute';

export class Sfx {
  constructor() {
    this.ctx = null;
    this.muted = readMute();
  }

  init() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }

  setMuted(v) {
    this.muted = !!v;
    try { localStorage.setItem(KEY, this.muted ? '1' : '0'); } catch (e) { /* 저장 불가 */ }
  }

  get now() { return this.ctx ? this.ctx.currentTime : 0; }

  tone({ freq = 440, to = null, dur = 0.12, type = 'sine', gain = 0.12, delay = 0, curve = 'exp' }) {
    const ctx = this.ctx;
    if (!ctx || this.muted) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
    if (curve === 'exp') g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    else g.gain.linearRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  noise({ dur = 0.16, gain = 0.06, delay = 0, hp = 1200, lp = 6000 }) {
    const ctx = this.ctx;
    if (!ctx || this.muted) return;
    const t0 = ctx.currentTime + delay;
    /* 같은 길이의 노이즈 버퍼는 재사용합니다 (영수증 인쇄음이 12번 연속 호출). */
    if (!this._noiseBufs) this._noiseBufs = new Map();
    let buf = this._noiseBufs.get(dur);
    if (!buf) {
      const n = Math.floor(ctx.sampleRate * dur);
      buf = ctx.createBuffer(1, n, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
      this._noiseBufs.set(dur, buf);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const hpf = ctx.createBiquadFilter();
    hpf.type = 'highpass'; hpf.frequency.value = hp;
    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass'; lpf.frequency.value = lp;
    const g = ctx.createGain();
    g.gain.value = gain;
    src.connect(hpf).connect(lpf).connect(g).connect(ctx.destination);
    src.start(t0);
  }

  /* 구매 — 금액이 클수록 낮고 묵직하게 */
  buy(amount = 1000) {
    const loud = Math.log10(Math.max(1000, amount)) - 3; // 0 ~ 7
    const base = 780 - loud * 62;
    this.tone({ freq: base, to: base * 1.5, dur: 0.07, type: 'triangle', gain: 0.11 });
    this.tone({ freq: base * 1.5, to: base * 1.5, dur: 0.09, type: 'sine', gain: 0.07, delay: 0.055 });
    if (amount >= 100000000) {
      this.tone({ freq: 90, to: 55, dur: 0.5, type: 'sine', gain: 0.16, delay: 0.02 });
      this.noise({ dur: 0.3, gain: 0.03, hp: 300, lp: 2200, delay: 0.03 });
      /* 큰 지출 — 짧은 팡파르 */
      [1046, 1318, 1568].forEach((f, i) => this.tone({ freq: f, dur: 0.2, type: 'triangle', gain: 0.05, delay: 0.12 + i * 0.07 }));
    }
  }

  poor() {
    this.tone({ freq: 150, to: 110, dur: 0.13, type: 'square', gain: 0.07 });
    this.tone({ freq: 120, to: 96, dur: 0.16, type: 'square', gain: 0.05, delay: 0.1 });
  }

  tap() {
    this.tone({ freq: 520, dur: 0.045, type: 'sine', gain: 0.05 });
  }

  /* 돌발 이벤트 — 좋은 소식은 올라가고, 나쁜 소식은 내려갑니다 */
  event(tone = 'good') {
    if (tone === 'good') {
      [523, 659, 784].forEach((f, i) => this.tone({ freq: f, dur: 0.16, type: 'sine', gain: 0.09, delay: i * 0.07 }));
    } else if (tone === 'hot') {
      [784, 988, 1175, 1568].forEach((f, i) => this.tone({ freq: f, dur: 0.09, type: 'triangle', gain: 0.07, delay: i * 0.045 }));
      this.noise({ dur: 0.12, gain: 0.03, hp: 3000, lp: 9000 });
    } else if (tone === 'warn') {
      [440, 392, 440, 392].forEach((f, i) => this.tone({ freq: f, dur: 0.14, type: 'sawtooth', gain: 0.05, delay: i * 0.13 }));
    } else {
      [392, 311, 233].forEach((f, i) => this.tone({ freq: f, dur: 0.2, type: 'triangle', gain: 0.08, delay: i * 0.1 }));
    }
  }

  /* 지출 마일스톤 — 단계가 높을수록 음이 더 높이, 더 길게 올라갑니다. */
  milestone(level = 1) {
    const base = 523 * Math.pow(1.059, Math.min(6, level));
    [1, 1.25, 1.5, 2].forEach((m, i) =>
      this.tone({ freq: base * m, dur: 0.22, type: 'triangle', gain: 0.09, delay: i * 0.08 }));
    this.noise({ dur: 0.18, gain: 0.025, hp: 3500, lp: 9500, delay: 0.05 });
  }

  /* 칭호 획득 — 짧은 종소리 두 음. */
  title() {
    this.tone({ freq: 1318, dur: 0.34, type: 'sine', gain: 0.09 });
    this.tone({ freq: 1760, dur: 0.42, type: 'sine', gain: 0.07, delay: 0.13 });
  }

  tick() {
    this.tone({ freq: 1180, dur: 0.03, type: 'square', gain: 0.035 });
  }

  /* 영수증이 출력되는 소리 */
  print() {
    for (let i = 0; i < 12; i++) {
      this.noise({ dur: 0.05, gain: 0.018, hp: 1800, lp: 7000, delay: i * 0.055 });
    }
  }

  fanfare(complete = true) {
    if (complete) {
      [523, 659, 784, 1046].forEach((f, i) => this.tone({ freq: f, dur: 0.26, type: 'triangle', gain: 0.1, delay: i * 0.11 }));
      this.tone({ freq: 1046, dur: 0.6, type: 'sine', gain: 0.07, delay: 0.5 });
    } else {
      [440, 370, 294].forEach((f, i) => this.tone({ freq: f, dur: 0.3, type: 'sine', gain: 0.1, delay: i * 0.16 }));
    }
  }
}

function readMute() {
  try { return localStorage.getItem(KEY) === '1'; } catch (e) { return false; }
}
