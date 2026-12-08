/* 작은 생태계 — 유리병 장면 (canvas)
 * 빛줄기·결로·날씨 입자·생물 애니메이션·분무·먹이·손전등을 그립니다.
 */
(function (root) {
  'use strict';
  var A = root.TCArt, D = root.TData;
  var TAU = Math.PI * 2;

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function inside(p, r) { return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h; }
  function dist(ax, ay, bx, by) { return Math.hypot(ax - bx, ay - by); }

  var SPEC = {};
  D.SPECIES.forEach(function (s) { SPEC[s.id] = s; });
  var ITEM = {};
  D.ITEMS.forEach(function (i) { ITEM[i.id] = i; });

  var canvas, ctx, hooks = {};
  var W = 0, H = 0, dpr = 1;
  var jar = null, inner = null;
  var bg = null, bgKey = '';
  var weather = 'sun', prevWeather = 'sun', weatherMix = 1;
  var hour = 12;
  var tool = 'pet';
  var build = false;
  var creatures = [], gifts = [], dews = [], ripples = [], floats = [], puffs = [], bubbles = [];
  var particles = { rain: [], snow: [], motes: [], fog: [], stars: [] };
  var pointer = { x: 0, y: 0, down: false, active: false, last: 0 };
  var beam = { on: false, x: 0, y: 0, holdT: 0, holdId: null };
  var hitSlots = [];
  var time = 0;
  var lastFrame = 0;
  var finger = { x: 0, y: 0 };
  var dewTimer = 2;

  /* 이동 상수 — 도달 판정(데드존)과 방향 전환 간격을 한 곳에서 관리합니다. */
  var ARRIVE = 0.012;        // 이만큼 가까우면 목표에 닿은 것으로 보고 멈춥니다
  var FOOD_TTL = (root.TEngine && root.TEngine.FOOD_LIFE) || 180000; // 먹이가 사라지는 시간
  var TURN_GAP = 0.24;       // 방향을 다시 뒤집기까지의 최소 간격(초)
  var GROUND_Y0 = 0.672;     // 지상 생물이 설 수 있는 흙 위 (앞쪽)
  var GROUND_Y1 = 0.760;
  var WATER_X0 = 0.688;      // 물속에서 헤엄칠 수 있는 범위
  var WATER_X1 = 0.905;
  var WATER_Y0 = 0.842;
  var WATER_Y1 = 0.902;

  function init(cv, h) {
    canvas = cv; ctx = cv.getContext('2d'); hooks = h || {};
    buildBaseFlora();
    resize();
    bind();
    if (!particles.rain.length) seedParticles();
    lastFrame = performance.now();
    requestAnimationFrame(loop);
  }

  function getState() { return hooks.getState ? hooks.getState() : null; }
  function weatherData() {
    return D.WEATHERS.filter(function (w) { return w.id === weather; })[0] || D.WEATHERS[0];
  }

  function resize() {
    var rect = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(1, rect.width); H = Math.max(1, rect.height);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    var wide = W >= 900;
    var jarW = Math.min(W * (wide ? 0.95 : 0.92), wide ? 1060 : 700);
    var jarH = H * (wide ? 0.9 : 0.92);
    var x = (W - jarW) / 2, y = (H - jarH) / 2;
    jar = { x: x, y: y, w: jarW, h: jarH, r: Math.min(26, jarW * 0.05), lidH: Math.max(10, jarH * 0.055) };
    var pad = Math.max(8, jarW * 0.022);
    inner = {
      x: jar.x + pad,
      y: jar.y + jar.lidH + pad * 0.6,
      w: jar.w - pad * 2,
      h: jar.h - jar.lidH - pad * 1.6
    };
    inner.ground = inner.y + inner.h * 0.675;
    inner.pond = { x: inner.x + inner.w * 0.80, y: inner.y + inner.h * 0.872, rx: inner.w * 0.145, ry: inner.h * 0.048 };
    bg = null; bgKey = '';
    seedParticles();
  }

  function px(nx, ny) { return { x: inner.x + inner.w * nx, y: inner.y + inner.h * ny }; }
  function unit() { return clamp(inner.w / 400, 0.85, 1.8); }
  function propScale() { return clamp(inner.w / 520, 0.62, 1.15); }

  function glassPath(c) {
    var pad = 0;
    c.beginPath();
    var x = jar.x + pad, y = jar.y + jar.lidH * 0.55, w = jar.w - pad * 2, h = jar.h - jar.lidH * 0.55 - pad;
    var rad = jar.r;
    c.moveTo(x + rad, y);
    c.lineTo(x + w - rad, y);
    c.quadraticCurveTo(x + w, y, x + w, y + rad);
    c.lineTo(x + w, y + h - rad);
    c.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    c.lineTo(x + rad, y + h);
    c.quadraticCurveTo(x, y + h, x, y + h - rad);
    c.lineTo(x, y + rad);
    c.quadraticCurveTo(x, y, x + rad, y);
    c.closePath();
  }

  /* ── 배경 캐시 ─────────────────────────────────────────── */
  function buildBackground() {
    bg = document.createElement('canvas');
    bg.width = Math.round(W * dpr); bg.height = Math.round(H * dpr);
    var c = bg.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);

    // ── 방 ──
    var room = A.lin(c, 0, 0, 0, H, [[0, '#33463a'], [0.42, '#2c3d32'], [0.7, '#22302a'], [1, '#161f1a']]);
    c.fillStyle = room; c.fillRect(0, 0, W, H);
    var win = A.rad(c, W * 0.14, H * 0.02, 20, W * 0.72, [[0, 'rgba(255,242,206,.30)'], [0.42, 'rgba(255,232,186,.10)'], [1, 'rgba(0,0,0,0)']]);
    c.fillStyle = win; c.fillRect(0, 0, W, H);
    // 벽 결
    c.strokeStyle = 'rgba(255,240,210,.03)'; c.lineWidth = 1;
    for (var wl = 0; wl < 8; wl++) { c.beginPath(); c.moveTo(0, H * wl / 8); c.lineTo(W, H * wl / 8 + 6); c.stroke(); }
    // 책상
    var deskY = jar.y + jar.h * 0.955;
    var desk = A.lin(c, 0, deskY, 0, H, [[0, '#5b4530'], [0.35, '#4a3726'], [1, '#241a12']]);
    c.fillStyle = desk; c.fillRect(0, deskY, W, H - deskY);
    c.strokeStyle = 'rgba(255,225,180,.08)'; c.lineWidth = 1;
    for (var i = 0; i < 3; i++) { c.beginPath(); c.moveTo(0, deskY + 10 + i * 13); c.lineTo(W, deskY + 8 + i * 13); c.stroke(); }
    // 병 그림자 + 바닥 반사
    c.fillStyle = 'rgba(0,0,0,.40)';
    A.ell(c, jar.x + jar.w / 2, jar.y + jar.h - 1, jar.w * 0.44, 13); c.fill();
    var refl = A.rad(c, jar.x + jar.w / 2, jar.y + jar.h + 6, 10, jar.w * 0.34, [[0, 'rgba(160,190,150,.12)'], [1, 'rgba(0,0,0,0)']]);
    c.fillStyle = refl; c.fillRect(jar.x, jar.y + jar.h - 4, jar.w, 60);

    // ── 유리 안쪽 ──
    c.save();
    glassPath(c); c.clip();
    var inside = A.lin(c, 0, jar.y, 0, jar.y + jar.h, [
      [0, 'rgba(210,232,200,.10)'], [0.3, 'rgba(158,192,150,.06)'],
      [0.62, 'rgba(100,136,96,.08)'], [0.85, 'rgba(60,86,58,.14)'], [1, 'rgba(30,46,32,.30)']]);
    c.fillStyle = inside; c.fillRect(jar.x, jar.y, jar.w, jar.h);
    // 창에서 든 빛 웅덩이
    var pool = A.rad(c, inner.x + inner.w * 0.34, inner.y + inner.h * 0.18, 10, inner.w * 0.55, [[0, 'rgba(255,248,220,.30)'], [0.55, 'rgba(255,240,200,.08)'], [1, 'rgba(255,240,200,0)']]);
    c.fillStyle = pool; c.fillRect(jar.x, jar.y, jar.w, jar.h);
    var sideShade = A.lin(c, inner.x + inner.w * 0.55, 0, inner.x + inner.w, 0, [[0, 'rgba(16,30,24,0)'], [1, 'rgba(16,30,24,.22)']]);
    c.fillStyle = sideShade; c.fillRect(jar.x, jar.y, jar.w, jar.h);
    var bottomShade = A.lin(c, 0, inner.y + inner.h * 0.55, 0, inner.y + inner.h, [[0, 'rgba(10,20,14,0)'], [1, 'rgba(10,20,14,.18)']]);
    c.fillStyle = bottomShade; c.fillRect(jar.x, jar.y, jar.w, jar.h);
    var sunPatch = A.rad(c, inner.x + inner.w * 0.72, inner.y + inner.h * 0.12, 10, inner.w * 0.5, [[0, 'rgba(255,226,170,.16)'], [1, 'rgba(255,226,170,0)']]);
    c.fillStyle = sunPatch; c.fillRect(jar.x, jar.y, jar.w, jar.h);

    // ── 일러스트 배경 (손그림 수채화 유리병 안) ──
    var bgm = A.image('assets/sprites/bg-jar-day.jpg');
    if (bgm) {
      var mood = bgMood();              // 0 = 한낮, 1 = 저녁·밤
      var k = Math.max(inner.w / bgm.width, inner.h / bgm.height);
      var dw = bgm.width * k, dh = bgm.height * k;
      var dx = inner.x + (inner.w - dw) / 2;
      // 그림의 흙 경계(0.78)를 병 안 흙 위(0.775)에 맞춥니다
      var dy = inner.y + inner.h * 0.775 - dh * 0.78;
      dy = Math.min(dy, inner.y + inner.h - dh + 2);
      dy = Math.max(dy, inner.y - 2);
      c.drawImage(bgm, dx, dy, dw, dh);
      var bgd = A.image('assets/sprites/bg-jar-dusk.jpg');
      if (bgd && mood > 0.01) {
        c.globalAlpha = Math.min(1, mood);
        c.drawImage(bgd, dx, dy, bgd.width * k, bgd.height * k);
        c.globalAlpha = 1;
      }
      // 그림 위에 깊이를 더하는 부드러운 음영
      var vg = A.rad(c, inner.x + inner.w * 0.42, inner.y + inner.h * 0.42, inner.w * 0.18, inner.w * 0.78,
        [[0, 'rgba(20,30,20,0)'], [0.62, 'rgba(16,26,18,0)'], [1, 'rgba(10,18,12,.26)']]);
      c.fillStyle = vg; c.fillRect(inner.x - 2, inner.y - 2, inner.w + 4, inner.h + 4);
      var topHaze = A.lin(c, 0, inner.y, 0, inner.y + inner.h * 0.3,
        [[0, 'rgba(228,240,214,.22)'], [1, 'rgba(228,240,214,0)']]);
      c.fillStyle = topHaze; c.fillRect(inner.x - 2, inner.y - 2, inner.w + 4, inner.h * 0.32);
    } else {
      // 그림이 아직 없을 때: 흙과 이끼만 최소한으로
      var soil0 = inner.ground;
      c.fillStyle = A.lin(c, 0, soil0, 0, inner.y + inner.h, [[0, '#6d5235'], [1, '#291e13']]);
      c.fillRect(inner.x, soil0, inner.w, inner.y + inner.h - soil0);
      c.fillStyle = A.lin(c, 0, inner.y + inner.h * 0.52, 0, soil0, [[0, '#6b934e'], [1, '#3c612e']]);
      c.fillRect(inner.x, inner.y + inner.h * 0.52, inner.w, soil0 - inner.h * 0.52);
    }
    c.restore();  // 유리 클립 해제

    // ── 유리 테두리 ──
    c.save();
    glassPath(c);
    c.strokeStyle = 'rgba(220,242,230,.42)'; c.lineWidth = 2.2; c.stroke();
    c.strokeStyle = 'rgba(250,255,248,.16)'; c.lineWidth = 7; c.stroke();
    c.restore();

    // ── 코르크 뚜껑 ──
    var lidX = jar.x + jar.w * 0.028, lidW = jar.w * 0.944;
    var lidY = jar.y - jar.lidH * 0.10, lidH = jar.lidH * 1.18;
    var lidR = Math.min(12, lidH * 0.42);
    var corkImg = A.image('assets/sprites/tex-cork.jpg');
    var corkPat = null;
    if (corkImg) {
      corkPat = c.createPattern(corkImg, 'repeat');
      if (corkPat && corkPat.setTransform && root.DOMMatrix) {
        var m = new DOMMatrix();
        m.a = 0.34; m.d = 0.34;
        try { corkPat.setTransform(m); } catch (e) {}
      }
    }
    c.save();
    A.rr(c, lidX, lidY, lidW, lidH, lidR);
    c.fillStyle = corkPat || '#a8814f';
    c.fill();
    // 위는 밝고 아래는 어두운 원기둥 그라데이션
    var lidShade = A.lin(c, 0, lidY, 0, lidY + lidH,
      [[0, 'rgba(255,236,200,.30)'], [0.28, 'rgba(255,236,200,.05)'], [0.62, 'rgba(46,28,10,.18)'], [1, 'rgba(30,18,6,.42)']]);
    c.fillStyle = lidShade; c.fill();
    c.strokeStyle = 'rgba(54,34,16,.55)'; c.lineWidth = 1.4;
    A.rr(c, lidX, lidY, lidW, lidH, lidR); c.stroke();
    // 뚜껑 테의 이음선
    c.strokeStyle = 'rgba(60,38,18,.22)'; c.lineWidth = 1;
    c.beginPath(); c.moveTo(lidX + 10, lidY + lidH * 0.30); c.lineTo(lidX + lidW - 10, lidY + lidH * 0.30); c.stroke();
    c.strokeStyle = 'rgba(255,240,210,.22)';
    c.beginPath(); c.moveTo(lidX + 10, lidY + lidH * 0.342); c.lineTo(lidX + lidW - 10, lidY + lidH * 0.342); c.stroke();
    // 윗면 하이라이트
    c.fillStyle = 'rgba(255,244,222,.30)';
    A.rr(c, lidX + 14, lidY + 2.5, lidW - 28, lidH * 0.2, lidH * 0.1); c.fill();
    c.restore();
    // 병 입구 그림자
    c.fillStyle = 'rgba(40,28,16,.22)';
    A.ell(c, jar.x + jar.w / 2, lidY + lidH + 1, jar.w * 0.45, 5); c.fill();
    // 유리 입구 테두리
    c.strokeStyle = 'rgba(230,248,238,.45)'; c.lineWidth = 1.6;
    c.beginPath(); c.ellipse(jar.x + jar.w / 2, lidY + lidH * 0.92, jar.w * 0.462, 6, 0, 0, Math.PI * 2); c.stroke();
        // 이름표
    c.strokeStyle = '#c9b98a'; c.lineWidth = 1.2;
    c.beginPath(); c.moveTo(jar.x + jar.w * 0.7, jar.y + jar.lidH * 0.9);
    c.quadraticCurveTo(jar.x + jar.w * 0.72, jar.y + jar.lidH + 16, jar.x + jar.w * 0.69, jar.y + jar.lidH + 30); c.stroke();
    c.fillStyle = '#f0e7d2';
    A.rr(c, jar.x + jar.w * 0.665, jar.y + jar.lidH + 28, 44, 22, 3); c.fill();
    c.strokeStyle = 'rgba(120,100,66,.55)'; c.lineWidth = 0.8; c.stroke();
    c.fillStyle = 'rgba(90,74,48,.9)'; c.font = '7px system-ui, sans-serif';
    c.fillText('작은 생태계', jar.x + jar.w * 0.669, jar.y + jar.lidH + 41);
  }

  /* 날씨·시간에 따라 저녁 그림을 얼만큼 섞을지 (0 = 한낮, 1 = 밤) */
  function bgMood() {
    if (weather === 'night') return 1;
    var ph = timePhase();
    var base = weather === 'rain' || weather === 'fog' ? 0.62 : (weather === 'snow' ? 0.42 : 0);
    if (ph === 'evening' || ph === 'night') base = Math.max(base, 0.9);
    else if (ph === 'sunset') base = Math.max(base, 0.55);
    else if (ph === 'dawn' || ph === 'morning') base = Math.max(base, 0.18);
    return base;
  }

  function ensureBG() {
    var moodQ = Math.round(bgMood() * 4) / 4;
    var ready = A.image('assets/sprites/bg-jar-day.jpg') ? 'i' : '-';
    var key = Math.round(W) + 'x' + Math.round(H) + ':' + (jar ? Math.round(jar.w) : 0) + ':' + moodQ + ':' + ready;
    if (!bg || bgKey !== key) { buildBackground(); bgKey = key; }
  }

  /* ── 기본 식물 ─────────────────────────────────────────── */
  var baseFlora = [];
  function buildBaseFlora() {
    var rng = mulberry32(20261208);
    baseFlora = [];
    for (var i = 0; i < 26; i++) {
      var kind = rng();
      baseFlora.push({
        x: 0.035 + rng() * 0.93,
        y: 0.635 + rng() * 0.13,
        s: 0.9 + rng() * 0.9,
        kind: kind < 0.4 ? 'grass' : (kind < 0.58 ? 'moss' : (kind < 0.73 ? 'clover' : (kind < 0.88 ? 'fern' : 'mushroom'))),
        phase: rng() * TAU,
        tint: rng()
      });
    }
    // 앞쪽 큰 풀
    baseFlora.push({ x: 0.075, y: 0.78, s: 1.35, kind: 'grass', phase: 1.2, tint: 0.6 });
    baseFlora.push({ x: 0.93, y: 0.79, s: 1.25, kind: 'grass', phase: 2.4, tint: 0.3 });
    [{ x: 0.245, y: 0.712, s: 2.1, p: 0.4 }, { x: 0.575, y: 0.722, s: 1.8, p: 1.8 }, { x: 0.79, y: 0.716, s: 1.6, p: 3.1 }, { x: 0.405, y: 0.726, s: 1.3, p: 2.2 }].forEach(function (m) {
      baseFlora.push({ x: m.x, y: m.y, s: m.s, kind: 'moss', phase: m.p, tint: 0.5 });
    });
    [{ x: 0.30, y: 0.70 }, { x: 0.66, y: 0.705 }, { x: 0.87, y: 0.715 }].forEach(function (fl, i) {
      baseFlora.push({ x: fl.x, y: fl.y, s: 0.7, kind: 'flower', phase: i * 1.4, tint: 0.5 });
    });
  }

  var FLORA_SPOTS = [
    { x: 0.13, y: 0.695 }, { x: 0.33, y: 0.715 }, { x: 0.55, y: 0.702 }, { x: 0.75, y: 0.722 },
    { x: 0.905, y: 0.685 }, { x: 0.225, y: 0.648 }, { x: 0.48, y: 0.656 }, { x: 0.655, y: 0.666 },
    { x: 0.86, y: 0.652 }, { x: 0.07, y: 0.665 }, { x: 0.40, y: 0.688 }, { x: 0.60, y: 0.695 }
  ];

  /* ── 입자 ─────────────────────────────────────────────── */
  function seedParticles() {
    var rng = mulberry32(7);
    particles.rain = [];
    particles.snow = [];
    particles.motes = [];
    particles.fog = [];
    particles.stars = [];
    var nr = W < 700 ? 64 : 104;
    for (var i = 0; i < nr; i++) particles.rain.push({ x: rng(), y: rng(), sp: 0.6 + rng() * 0.8, len: 6 + rng() * 10 });
    for (var j = 0; j < (W < 700 ? 34 : 52); j++) particles.snow.push({ x: rng(), y: rng(), sp: 0.12 + rng() * 0.3, r: 1 + rng() * 2.2, ph: rng() * TAU });
    for (var k = 0; k < 26; k++) particles.motes.push({ x: rng(), y: rng(), sp: 0.02 + rng() * 0.06, ph: rng() * TAU, r: 0.6 + rng() * 1.2 });
    for (var m = 0; m < 4; m++) particles.fog.push({ x: rng(), y: 0.2 + rng() * 0.6, r: 0.2 + rng() * 0.25, sp: 0.01 + rng() * 0.02, a: 0.05 + rng() * 0.06 });
    for (var n = 0; n < 18; n++) particles.stars.push({ x: rng(), y: rng() * 0.4, r: 0.4 + rng() * 1, ph: rng() * TAU });
  }

  /* ── 날씨/시간 ─────────────────────────────────────────── */
  function setWeather(w, animate) {
    if (w === weather) return;
    prevWeather = weather; weather = w; weatherMix = animate === false ? 1 : 0;
  }
  function setHour(h) { hour = h; }
  function setTool(t) { tool = t; if (t !== 'light') { beam.on = false; } }
  function buildMode(v) { build = !!v; }

  function timePhase() {
    var h = hour;
    if (h >= 5 && h < 7.5) return 'dawn';
    if (h >= 7.5 && h < 11) return 'morning';
    if (h >= 11 && h < 16) return 'noon';
    if (h >= 16 && h < 19) return 'sunset';
    if (h >= 19 && h < 22) return 'evening';
    return 'night';
  }
  function isNightLook() { return weather === 'night' || (weather === 'sun' && (timePhase() === 'night' || timePhase() === 'evening')); }
  function tintFor(w) {
    if (w === 'rain') return { c: 'rgba(56,88,108,1)', a: .27 };
    if (w === 'fog') return { c: 'rgba(198,208,198,1)', a: .16 };
    if (w === 'snow') return { c: 'rgba(200,220,240,1)', a: .13 };
    if (w === 'night') return { c: 'rgba(14,28,56,1)', a: .44 };
    var ph = timePhase();
    if (ph === 'dawn') return { c: 'rgba(255,178,148,1)', a: .13 };
    if (ph === 'morning') return { c: 'rgba(255,230,186,1)', a: .08 };
    if (ph === 'noon') return { c: 'rgba(255,246,216,1)', a: .04 };
    if (ph === 'sunset') return { c: 'rgba(255,158,88,1)', a: .15 };
    if (ph === 'evening') return { c: 'rgba(54,74,130,1)', a: .24 };
    return { c: 'rgba(14,28,56,1)', a: .40 };
  }

  /* ── 생물 ─────────────────────────────────────────────── */
  function addCreature(id, opts) {
    var sp = SPEC[id]; if (!sp) return null;
    var hidden = !!(opts && opts.hidden);
    var zone = sp.art.zone;
    var c = {
      id: 'c' + Math.random().toString(36).slice(2, 8),
      sp: sp, t: rand(0, 10), phase: rand(0, TAU),
      x: 0.5, y: 0.8, tx: 0.5, ty: 0.8, dir: 1,
      anim: zone === 'air' ? 'fly' : (zone === 'water' ? 'swim' : 'idle'),
      animT: rand(1, 3), hidden: hidden, reveal: hidden ? 0 : 1,
      alpha: hidden ? 0.14 : 1, life: rand(50, 82) * (opts && opts.stayLong ? 1.4 : 1),
      age: 0, nextBlink: rand(2, 6), blink: false, blinkT: 0,
      eatDrop: null, eatT: 0, affinity: (opts && opts.affinity) || 0,
      leaving: 0, heart: 0, startle: 0, pet: 0,
      dirHold: 0, eatSpot: null
    };
    if (zone === 'water') {
      c.x = 0.80 + rand(-0.09, 0.09);
      c.y = 0.878 + rand(-0.016, 0.016);
      c.tx = c.x; c.ty = c.y;
    } else if (zone === 'air') {
      c.x = rand(0.22, 0.78); c.y = rand(0.26, 0.5);
      c.tx = rand(0.2, 0.8); c.ty = rand(0.22, 0.55);
    } else if (zone === 'branch') {
      c.x = 0.705; c.y = 0.435;
      c.tx = c.x; c.ty = c.y;
    } else if (zone === 'wall') {
      c.x = rand(0.25, 0.75); c.y = rand(0.4, 0.62);
      c.tx = c.x; c.ty = c.y;
    } else {
      var tries = 0;
      do {
        c.x = rand(0.16, 0.84);
        tries++;
      } while (tries < 12 && creatures.some(function (o) {
        return o.sp.art.zone === zone && Math.abs(o.x - c.x) < 0.12;
      }));
      c.y = 0.685 + rand(0, 0.05);
      c.tx = c.x; c.ty = c.y;
    }
    creatures.push(c);
    var sp0 = px(c.x, c.y);
    for (var i = 0; i < 8; i++) sparks.push({ x: sp0.x + rand(-8, 8), y: sp0.y - rand(4, 24), vx: rand(-14, 14), vy: rand(-30, -8), life: rand(0.4, 0.9), age: 0, tint: '#fff6d8' });
    return c;
  }

  function removeCreature(idOrObj) {
    creatures = creatures.filter(function (c) { return c !== idOrObj && c.id !== idOrObj; });
  }

  function creatureAt(x, y) {
    var best = null, bd = 1e9;
    for (var i = 0; i < creatures.length; i++) {
      var c = creatures[i];
      if (c.hidden && c.reveal < 0.4) continue;
      var p = creaturePos(c);
      var r = 30 * unit() * (c.sp.art.s || 1);
      var d = dist(x, y, p.x, p.y - 12 * unit());
      if (d < r && d < bd) { bd = d; best = c; }
    }
    return best;
  }

  function creaturePos(c) {
    var ny = c.y;
    if (c.sp.art.zone === 'ground') ny = clamp(c.y, 0.665, 0.788);
    return { x: inner.x + inner.w * c.x, y: inner.y + inner.h * ny };
  }

  /* 걸음 속도 (초당 병 안 비율). 먹이에 다가갈 때와 그냥 거닐 때 함께 씁니다. */
  function moveSpeed(c) {
    var f = c.sp.art.form;
    if (f === 'snail') return 0.030;
    if (f === 'salamander') return 0.034;
    if (f === 'frog') return 0.115;
    if (c.sp.art.zone === 'water') return 0.095;
    return clamp(0.150 * (0.9 + (c.sp.art.s || 1) * 0.1), 0.11, 0.19);
  }

  /* 방향 전환에 최소 간격을 두어, 목표 근처에서 매 프레임 뒤집히지 않게 합니다. */
  function setDir(c, dx) {
    if (!dx || Math.abs(dx) < 0.002) return;
    var d = dx > 0 ? 1 : -1;
    if (c.dir === d) return;
    if (c.dirHold > 0) return;
    c.dir = d; c.dirHold = TURN_GAP;
  }

  /* 먹이에 다가가 설 자리 — 지상 생물은 흙 위, 수생 생물은 물속에서만 닿습니다. */
  function foodSpot(c, d) {
    if (!d) return null;
    var zone = c.sp.art.zone;
    if (zone === 'ground') {
      if (d.y < 0.60 || d.y > 0.965) return null;
      return { x: clamp(d.x, 0.10, 0.90), y: clamp(d.y, GROUND_Y0, GROUND_Y1) };
    }
    if (zone === 'water') {
      if (d.x < 0.62 || d.x > 0.97 || d.y < 0.78 || d.y > 0.965) return null;
      return { x: clamp(d.x, WATER_X0, WATER_X1), y: clamp(d.y, WATER_Y0, WATER_Y1) };
    }
    return null;
  }

  /* 좋아하는 먹이면 더 멀리서도 알아챕니다. */
  function noticeRadius(c, d) {
    var it = ITEM[d.item];
    var tags = (it && it.tags) || [];
    var likes = (c.sp.need.food || []).some(function (t) { return tags.indexOf(t) >= 0; });
    return (likes ? 300 : 170) * unit();
  }

  function dropAlive(d, drops) {
    if (!d || (d.bites || 0) <= 0) return false;
    if (d.at && Date.now() - d.at > FOOD_TTL) return false;
    for (var i = 0; i < drops.length; i++) {
      if (drops[i] === d || (drops[i] && drops[i].id === d.id)) return true;
    }
    return false;
  }

  function eatersOf(d, except) {
    var n = 0;
    for (var i = 0; i < creatures.length; i++) {
      var c = creatures[i];
      if (c === except) continue;
      if (c.eatDrop && (c.eatDrop === d || c.eatDrop.id === d.id)) n += 1;
    }
    return n;
  }

  function nearestFirefly(c) {
    var p = creaturePos(c), best = null, bd = 1e9;
    creatures.forEach(function (o) {
      if (o === c || o.sp.id.indexOf('firefly') < 0) return;
      var q = creaturePos(o);
      var d = dist(p.x, p.y, q.x, q.y);
      if (d < 220 * unit() && d < bd) { bd = d; best = q; }
    });
    return best;
  }

  /* ── 먹이/기념품/이슬 ─────────────────────────────────── */
  function feedAt(nx, ny, itemId) {
    var p = px(nx, ny);
    for (var i = 0; i < 10; i++) {
      puffs.push({ x: p.x, y: p.y, vx: rand(-20, 20), vy: rand(-40, -10), life: rand(0.4, 0.8), age: 0, r: rand(1, 2.4), tint: 'rgba(200,180,140,.8)' });
    }
    ripples.push({ x: p.x, y: p.y, age: 0, life: 0.7, max: 26, color: 'rgba(230,220,190,' });
  }

  function addGift(gift, nx, ny) {
    gifts.push({ gift: gift, x: clamp(nx, 0.08, 0.9), y: clamp(ny, 0.78, 0.9), age: 0, collected: false, t: rand(0, 4) });
    if (gifts.length > 5) gifts.shift();
  }

  function spawnDew() {
    if (dews.length >= 4) return;
    var x = rand(0.1, 0.9), y = rand(0.3, 0.7);
    // 유리 위 이슬
    dews.push({ x: x, y: y, r: rand(4, 7), age: 0, life: rand(22, 40), sway: rand(0, TAU) });
  }

  function showFloat(x, y, text, color) {
    floats.push({ x: x, y: y, text: text, age: 0, life: 1.4, color: color || '#f6efd8' });
  }

  function showHeart(nx, ny) {
    var p = px(nx, ny);
    for (var i = 0; i < 3; i++) sparks.push({ x: p.x + rand(-8, 8), y: p.y - 30, vx: rand(-10, 10), vy: rand(-50, -26), life: rand(0.8, 1.3), age: 0, tint: '#e5807f', heart: true });
  }

  var sparks = [];

  function sprayAt(nx, ny) {
    var p = px(nx, ny);
    for (var i = 0; i < 14; i++) {
      var a = rand(-Math.PI, 0);
      puffs.push({ x: p.x, y: p.y, vx: Math.cos(a) * rand(20, 80), vy: Math.sin(a) * rand(10, 50), life: rand(0.5, 1.1), age: 0, r: rand(1, 3), tint: 'rgba(210,235,240,.55)' });
    }
    ripples.push({ x: p.x, y: p.y, age: 0, life: 0.6, max: 34, color: 'rgba(220,240,245,' });
  }

  /* ── 입력 ─────────────────────────────────────────────── */
  function bind() {
    canvas.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId);
      var r = canvas.getBoundingClientRect();
      var x = e.clientX - r.left, y = e.clientY - r.top;
      pointer.down = true; pointer.x = x; pointer.y = y; pointer.active = true; pointer.last = performance.now();
      if (hooks.onGesture) hooks.onGesture();
      if (tool === 'light') { beam.on = true; beam.x = x; beam.y = y; return; }
      if (build) {
        for (var i = 0; i < hitSlots.length; i++) {
          if (dist(x, y, hitSlots[i].x, hitSlots[i].y) < hitSlots[i].r + 6) {
            if (hooks.onSlot) hooks.onSlot(hitSlots[i].id);
            return;
          }
        }
      }
      handleTap(x, y);
    }, { passive: false });

    canvas.addEventListener('pointermove', function (e) {
      var r = canvas.getBoundingClientRect();
      var x = e.clientX - r.left, y = e.clientY - r.top;
      pointer.x = x; pointer.y = y; pointer.active = true; pointer.last = performance.now();
      if (tool === 'light' && pointer.down) { beam.on = true; beam.x = x; beam.y = y; }
      if (tool === 'spray' && pointer.down) {
        var now = performance.now();
        if (!pointer.sprayT || now - pointer.sprayT > 140) {
          pointer.sprayT = now;
          var nx = clamp((x - inner.x) / inner.w, 0, 1), ny = clamp((y - inner.y) / inner.h, 0, 1);
          sprayAt(nx, ny);
          if (hooks.onSpray) hooks.onSpray(nx, ny);
        }
      }
    });

    window.addEventListener('pointerup', function () {
      pointer.down = false;
      beam.on = false;
      beam.holdT = 0; beam.holdId = null;
    });
    window.addEventListener('pointercancel', function () { pointer.down = false; beam.on = false; });
  }

  function handleTap(x, y) {
    if (!inside({ x: x, y: y }, { x: inner.x, y: inner.y, w: inner.w, h: inner.h })) return;
    var nx = clamp((x - inner.x) / inner.w, 0.03, 0.97);
    var ny = clamp((y - inner.y) / inner.h, 0.03, 0.97);
    // 기념품
    for (var g = 0; g < gifts.length; g++) {
      var gp = px(gifts[g].x, gifts[g].y);
      if (!gifts[g].collected && dist(x, y, gp.x, gp.y - 6) < 22) {
        if (hooks.onGift) hooks.onGift(gifts[g].gift, gp.x, gp.y);
        gifts[g].collected = true;
        sparks.push({ x: gp.x, y: gp.y, vx: 0, vy: -30, life: 1, age: 0, tint: '#fff8dc', big: true });
        return;
      }
    }
    // 이슬
    for (var d = 0; d < dews.length; d++) {
      var dp = px(dews[d].x, dews[d].y);
      if (dist(x, y, dp.x, dp.y) < dews[d].r + 14) {
        if (hooks.onDew) hooks.onDew(dp.x, dp.y, dews[d].r);
        sparks.push({ x: dp.x, y: dp.y, vx: 0, vy: -20, life: 0.6, age: 0, tint: '#cfeaf0', big: true });
        dews.splice(d, 1);
        return;
      }
    }
    if (tool === 'food') {
      if (hooks.onDrop) hooks.onDrop(nx, ny);
      return;
    }
    if (tool === 'spray') {
      sprayAt(nx, ny);
      if (hooks.onSpray) hooks.onSpray(nx, ny);
      return;
    }
    // 생물
    var c = creatureAt(x, y);
    if (c) {
      if (c.hidden) {
        c.reveal = 1; c.hidden = false; c.alpha = 1; c.startle = 1;
        if (hooks.onReveal) hooks.onReveal(c);
        if (hooks.onCreature) hooks.onCreature(c);
        return;
      }
      if (hooks.onCreature) hooks.onCreature(c);
      ripples.push({ x: x, y: y, age: 0, life: 0.6, max: 26, color: 'rgba(240,235,215,' });
      return;
    }
    // 빈 곳
    ripples.push({ x: x, y: y, age: 0, life: 0.9, max: 44, color: 'rgba(225,240,240,' });
    for (var s = 0; s < 5; s++) sparks.push({ x: x, y: y, vx: rand(-14, 14), vy: rand(-26, -6), life: rand(0.4, 0.8), age: 0, tint: '#e8f6f2' });
    if (hooks.onEmpty) hooks.onEmpty(nx, ny, x, y);
  }

  /* ── 업데이트 ─────────────────────────────────────────── */
  function update(dt) {
    time += dt;
    if (weatherMix < 1) weatherMix = Math.min(1, weatherMix + dt * 1.6);
    // 이슬 생성
    dewTimer -= dt;
    if (dewTimer <= 0) { dewTimer = rand(9, 18); spawnDew(); }

    var st = getState();
    var drops = (st && st.drops) || [];

    for (var i = creatures.length - 1; i >= 0; i--) {
      var c = creatures[i];
      c.age += dt;
      c.t += dt;
      if (c.heart > 0) c.heart -= dt;
      if (c.pet > 0) c.pet -= dt;
      if (c.startle > 0) c.startle -= dt;
      if (c.dirHold > 0) c.dirHold -= dt;
      if (c.blinkT > 0) { c.blinkT -= dt; if (c.blinkT <= 0) c.blink = false; }
      else { c.nextBlink -= dt; if (c.nextBlink <= 0) { c.blink = true; c.blinkT = 0.14; c.nextBlink = rand(2.6, 7); } }

      if (c.age > c.life && !c.leaving) c.leaving = 0.001;
      if (c.leaving) {
        c.leaving += dt;
        c.alpha = Math.max(0, 1 - c.leaving / 1.6);
        var lp = creaturePos(c);
        c.x += (c.dir > 0 ? 1 : -1) * dt * 0.05;
        if (c.leaving > 1.7) {
          creatures.splice(i, 1);
          if (hooks.onLeave) hooks.onLeave(c);
          continue;
        }
      }

      if (c.hidden) {
        // 손전등으로 찾기
        if (beam.on) {
          var cp0 = creaturePos(c);
          if (dist(beam.x, beam.y, cp0.x, cp0.y - 14 * unit()) < 80 * unit()) {
            if (beam.holdId === c.id) beam.holdT += dt; else { beam.holdId = c.id; beam.holdT = 0; }
            if (beam.holdT > 0.45) {
              c.hidden = false; c.reveal = 0; c.startle = 1;
              if (hooks.onReveal) hooks.onReveal(c);
            }
          }
        }
        continue;
      }
      if (c.reveal < 1) c.reveal = Math.min(1, c.reveal + dt * 2.4);
      c.alpha = c.leaving ? c.alpha : Math.max(c.hidden ? 0.14 : 0.2, c.reveal);

      // 먹이 찾기 — 발이 닿는 자리에 떨어진 먹이만 노립니다 (지상은 흙 위, 수생은 물속)
      if (c.eatDrop && !dropAlive(c.eatDrop, drops)) {
        c.eatDrop = null; c.eatSpot = null; c.eatT = 0;
        c.anim = 'idle'; c.animT = rand(0.7, 1.8); c.tx = c.x;
      }
      if (!c.eatDrop && (c.sp.art.zone === 'ground' || c.sp.art.zone === 'water')) {
        var cp0 = creaturePos(c);
        for (var d = 0; d < drops.length; d++) {
          var dr = drops[d];
          if (!dr || dr.bites <= 0) continue;
          if (dr.at && Date.now() - dr.at > FOOD_TTL) continue;
          if (eatersOf(dr, c) >= 2) continue;
          var spot = foodSpot(c, dr);
          if (!spot) continue;
          var fp = px(spot.x, spot.y);
          if (dist(cp0.x, cp0.y, fp.x, fp.y) > noticeRadius(c, dr)) continue;
          c.eatDrop = dr; c.eatSpot = spot; c.eatT = 0; c.anim = 'walk';
          if (Math.abs(spot.x - c.x) > 0.004) { c.dir = spot.x > c.x ? 1 : -1; c.dirHold = TURN_GAP; }
          break;
        }
      }
      if (c.eatDrop && !c.eatSpot) c.eatSpot = foodSpot(c, c.eatDrop);
      if (c.eatDrop && c.eatSpot) {
        var ex = c.eatSpot.x, ey = c.eatSpot.y;
        var ddx = ex - c.x, ddy = ey - c.y;
        var dd = Math.hypot(ddx, ddy);
        if (dd > ARRIVE) {
          // 부드럽게 다가가기: 멀면 빠르게, 가까울수록 느리게
          c.anim = 'walk';
          var spd = moveSpeed(c) * (dd < 0.05 ? 0.55 : 1);
          var step = Math.min(dd - ARRIVE * 0.55, spd * dt);
          if (step > 0) {
            c.x += (ddx / dd) * step;
            c.y += (ddy / dd) * step;
          }
          if (Math.abs(ddx) > 0.004) setDir(c, ddx);
        } else {
          // 도착: 그 자리에 멈춰 서서 먹습니다
          c.anim = 'eat';
          c.eatT += dt;
          if (c.eatT > 0.9) {
            c.eatT = 0;
            if (hooks.onBite) hooks.onBite(c.eatDrop.id, c);
          }
        }
        continue;
      }

      var zone = c.sp.art.zone;
      c.animT -= dt;
      if (c.animT <= 0) {
        c.animT = rand(1.6, 4.6);
        if (zone === 'air') {
          c.anim = Math.random() < 0.8 ? 'fly' : 'hover';
          c.tx = rand(0.2, 0.8); c.ty = rand(0.2, 0.55);
        } else if (zone === 'water') {
          c.anim = Math.random() < 0.75 ? 'swim' : 'hover';
          c.tx = c.x + rand(-0.12, 0.12); c.ty = c.y + rand(-0.03, 0.03);
        } else if (zone === 'branch' || zone === 'wall') {
          c.anim = Math.random() < 0.35 ? 'preen' : 'idle';
        } else {
          var r = Math.random();
          if (r < 0.3) c.anim = 'walk';
          else if (r < 0.42) c.anim = 'nap';
          else if (r < 0.5) c.anim = 'stretch';
          else c.anim = 'idle';
          if (c.anim === 'walk') c.tx = clamp(c.x + rand(-0.16, 0.16), 0.1, 0.9);
        }
      }

      if (c.anim === 'walk') {
        var tx = c.tx == null ? c.x : c.tx;
        var tdx = tx - c.x;
        if (Math.abs(tdx) > ARRIVE) {
          var sp2 = moveSpeed(c) * 0.62 * (Math.abs(tdx) < 0.05 ? 0.6 : 1);
          var st2 = Math.min(Math.abs(tdx) - ARRIVE * 0.55, sp2 * dt);
          if (st2 > 0) c.x += Math.sign(tdx) * st2;
          setDir(c, tdx);
        } else {
          c.x = tx; c.anim = 'idle';
        }
      } else if (c.anim === 'fly' || c.anim === 'swim') {
        var speed = c.anim === 'fly' ? 0.06 : 0.045;
        c.x += (c.tx - c.x) * Math.min(1, dt * speed * 2);
        c.y += (c.ty - c.y) * Math.min(1, dt * speed * 2);
        if (Math.abs(c.tx - c.x) > 0.02) setDir(c, c.tx - c.x);
        if (Math.abs(c.tx - c.x) < 0.006 && Math.abs(c.ty - c.y) < 0.006) { c.x = c.tx; c.y = c.ty; }
        if (Math.abs(c.tx - c.x) < 0.02 && Math.abs(c.ty - c.y) < 0.02 && Math.random() < 0.01) {
          c.tx = rand(0.2, 0.8); c.ty = zone === 'air' ? rand(0.2, 0.55) : c.y;
        }
        if (zone === 'air') c.y = clamp(c.y, 0.16, 0.6);
        if (zone === 'water') {
          c.y = clamp(c.y, 0.84, 0.905);
          c.x = clamp(c.x, 0.69, 0.91);
        }
      }

      // 먹이를 먹고 난 뒤에는 원래 걷던 자리로 천천히 돌아옵니다
      if (zone === 'ground' && Math.abs(c.y - clamp(c.y, 0.688, 0.735)) > 0.001) {
        c.y += (clamp(c.y, 0.688, 0.735) - c.y) * Math.min(1, dt * 1.6);
      }

      // 개체 간 간격 — 겹치면 살짝 비켜섭니다 (먹는 중인 개체는 건드리지 않음)
      for (var o = 0; o < creatures.length; o++) {
        var q = creatures[o];
        if (q === c || q.sp.art.zone !== zone || q.eatDrop) continue;
        var gap = 0.05;
        if (Math.abs(q.x - c.x) < gap && Math.abs(q.y - c.y) < gap * 0.7) {
          var away = c.x === q.x ? (c.id > q.id ? 1 : -1) : (c.x > q.x ? 1 : -1);
          c.x += away * dt * 0.008;
        }
      }
      c.x = clamp(c.x, 0.08, 0.93);
    }

    // 불가사리? no — 이슬 aging
    for (var dw = dews.length - 1; dw >= 0; dw--) {
      dews[dw].age += dt;
      if (dews[dw].age > dews[dw].life) dews.splice(dw, 1);
    }
    // 기념품 자동 수집 (45초)
    for (var gf = gifts.length - 1; gf >= 0; gf--) {
      gifts[gf].age += dt;
      if (!gifts[gf].collected && gifts[gf].age > 45) {
        if (hooks.onAutoGift) hooks.onAutoGift(gifts[gf].gift);
        gifts.splice(gf, 1);
      }
    }
    for (var rp = ripples.length - 1; rp >= 0; rp--) {
      ripples[rp].age += dt;
      if (ripples[rp].age > ripples[rp].life) ripples.splice(rp, 1);
    }
    for (var fl = floats.length - 1; fl >= 0; fl--) {
      floats[fl].age += dt;
      if (floats[fl].age > floats[fl].life) floats.splice(fl, 1);
    }
    for (var pf = puffs.length - 1; pf >= 0; pf--) {
      var p2 = puffs[pf];
      p2.age += dt; p2.x += p2.vx * dt; p2.y += p2.vy * dt; p2.vy += 40 * dt;
      if (p2.age > p2.life) puffs.splice(pf, 1);
    }
    for (var sk = sparks.length - 1; sk >= 0; sk--) {
      var s3 = sparks[sk];
      s3.age += dt; s3.x += s3.vx * dt; s3.y += s3.vy * dt; s3.vy += 26 * dt;
      if (s3.age > s3.life) sparks.splice(sk, 1);
    }
    // 물가 거품
    if (Math.random() < dt * 2.2 && hasWaterCreature()) {
      bubbles.push({ x: inner.pond.x + rand(-0.6, 0.6) * inner.pond.rx, y: inner.pond.y + rand(-0.3, 0.3) * inner.pond.ry, r: rand(1, 2.6), age: 0, life: rand(1, 2.2) });
    }
    for (var bb = bubbles.length - 1; bb >= 0; bb--) {
      bubbles[bb].age += dt; bubbles[bb].y -= dt * 8;
      if (bubbles[bb].age > bubbles[bb].life) bubbles.splice(bb, 1);
    }
    // 파티클
    particles.rain.forEach(function (p) { p.y += dt * p.sp * 0.9; if (p.y > 1) { p.y = -0.05; p.x = Math.random(); } });
    particles.snow.forEach(function (p) { p.y += dt * p.sp * 0.22; p.x += Math.sin(time * 0.6 + p.ph) * dt * 0.02; if (p.y > 1) { p.y = -0.05; p.x = Math.random(); } });
    particles.motes.forEach(function (p) { p.y -= dt * p.sp * 0.12; p.x += Math.sin(time * 0.3 + p.ph) * dt * 0.006; if (p.y < 0.05) p.y = 0.8; });
    particles.fog.forEach(function (p) { p.x += dt * p.sp; if (p.x > 1.3) p.x = -0.3; });

    // 손전등 reveal hold reset when no hidden under beam
    if (beam.on && beam.holdId) {
      var found = creatures.filter(function (c) { return c.id === beam.holdId && c.hidden; })[0];
      if (!found) { beam.holdT = 0; beam.holdId = null; }
    }
  }

  function hasWaterPond(st) {
    if (!st || !st.slots) return false;
    return st.slots.water === 'pond';
  }

  function hasWaterCreature() {
    return creatures.some(function (c) { return c.sp.art.zone === 'water'; });
  }

  /* ── 그리기 ───────────────────────────────────────────── */
  function draw(now) {
    ensureBG();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(bg, 0, 0, W, H);

    var st = getState();
    if (!st) return;

    ctx.save();
    glassPath(ctx); ctx.clip();

    // 물빛/시간 틴트 (병 안) — 날씨 전환은 크로스페이드
    var mixv = clamp(weatherMix, 0, 1);
    var curT = tintFor(weather), prevT = tintFor(prevWeather);
    if (mixv < 1) {
      ctx.globalAlpha = prevT.a * (1 - mixv);
      ctx.fillStyle = prevT.c; ctx.fillRect(jar.x, jar.y, jar.w, jar.h);
    }
    ctx.globalAlpha = curT.a * mixv;
    ctx.fillStyle = curT.c; ctx.fillRect(jar.x, jar.y, jar.w, jar.h);
    ctx.globalAlpha = 1;

    drawShafts(now);
    drawBackPlants();
    ctx.save(); drawBaseFlora(st); ctx.restore();
    ctx.save(); drawWater(st); ctx.restore();
    ctx.save(); drawFlora(st); ctx.restore();
    ctx.save(); drawProps(st); ctx.restore();
    ctx.save(); drawDrops(st); ctx.restore();
    ctx.save(); drawGifts(now); ctx.restore();
    ctx.save(); drawCreatures(st, now); ctx.restore();
    ctx.save(); drawParticles(st); ctx.restore();
    ctx.save(); drawBubbles(); ctx.restore();
    ctx.save(); drawSparks(now); ctx.restore();
    ctx.save(); drawFloats(); ctx.restore();
    ctx.save(); drawRipples(); ctx.restore();
    ctx.save(); drawDew(now); ctx.restore();
    ctx.save(); drawPuffs(); ctx.restore();
    ctx.restore();

    drawGlass(now, st);
    if (build) drawSlots();
    if (beam.on) drawBeam(now);
    drawWeatherEdge(now);
  }

  function drawShafts(now) {
    var ph = timePhase();
    var alpha = 0.075;
    var warm = '255,238,200';
    if (weather === 'night' || ph === 'night') { warm = '190,215,255'; alpha = 0.05; }
    else if (weather === 'rain' || weather === 'fog') alpha = 0.035;
    else if (ph === 'sunset') { warm = '255,190,130'; alpha = 0.10; }
    else if (ph === 'morning' || ph === 'dawn') { warm = '255,225,185'; alpha = 0.095; }
    var ang = ph === 'morning' || ph === 'dawn' ? -0.5 : (ph === 'sunset' ? 0.45 : -0.15);
    ctx.save();
    ctx.translate(inner.x + inner.w * 0.18, inner.y + inner.h * 0.02);
    ctx.rotate(ang);
    for (var i = 0; i < 3; i++) {
      var w = inner.w * (0.035 + i * 0.02);
      var x = i * inner.w * 0.11;
      var g = ctx.createLinearGradient(x, 0, x + w * 2, inner.h);
      g.addColorStop(0, 'rgba(' + warm + ',' + alpha + ')');
      g.addColorStop(0.6, 'rgba(' + warm + ',' + (alpha * 0.4) + ')');
      g.addColorStop(1, 'rgba(' + warm + ',0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(x, 0); ctx.lineTo(x + w, 0);
      ctx.lineTo(x + w + w * 1.6, inner.h * 1.1); ctx.lineTo(x + w * 1.2, inner.h * 1.1);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }

  function drawSapling(cx, baseY, h, phase, hue) {
    var sway = Math.sin(time * 0.7 + phase) * 0.018;
    ctx.save();
    ctx.translate(cx, baseY);
    ctx.rotate(sway);
    // 줄기
    ctx.strokeStyle = 'rgba(96,74,50,.9)'; ctx.lineWidth = Math.max(1.6, h * 0.018);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-h * 0.05, -h * 0.35, h * 0.04, -h * 0.65, h * 0.01, -h * 0.92);
    ctx.stroke();
    // 가지
    ctx.lineWidth = Math.max(1, h * 0.008);
    [[-0.02, -0.62, -0.24, -0.78], [0.02, -0.74, 0.20, -0.86], [-0.01, -0.82, -0.12, -0.95]].forEach(function (b) {
      ctx.beginPath();
      ctx.moveTo(h * b[0], h * b[1]);
      ctx.quadraticCurveTo(h * (b[0] + b[2]) / 2, h * (b[1] - 0.04), h * b[2], h * b[3]);
      ctx.stroke();
    });
    // 잎: 작은 잎을 여러 겹으로
    var rng = mulberry32(hue ? 41 : 17);
    var clusters = [[0.0, -1.0, 0.26], [-0.14, -0.9, 0.2], [0.15, -0.88, 0.2], [-0.24, -0.78, 0.16], [0.24, -0.79, 0.17], [0.02, -0.78, 0.18], [-0.08, -0.7, 0.13], [0.1, -0.68, 0.12]];
    clusters.forEach(function (cl, ci) {
      var cxp = h * cl[0], cyp = h * cl[1], cr = h * cl[2];
      ctx.fillStyle = 'rgba(34,58,30,.35)';
      A.ell(ctx, cxp + cr * 0.12, cyp + cr * 0.2, cr * 1.02, cr * 0.62, 0); ctx.fill();
      for (var i = 0; i < 9; i++) {
        var a = rng() * TAU;
        var d = Math.sqrt(rng()) * cr;
        var lx = cxp + Math.cos(a) * d;
        var ly = cyp + Math.sin(a) * d * 0.62;
        var lr = cr * (0.16 + rng() * 0.12);
        var g = ['#477631', '#578a43', '#3a6329', '#67994b'][(ci + i) % 4];
        ctx.fillStyle = g;
        A.ell(ctx, lx, ly, lr, lr * 0.62, a); ctx.fill();
      }
      ctx.fillStyle = 'rgba(176,206,132,.30)';
      A.ell(ctx, cxp - cr * 0.25, cyp - cr * 0.28, cr * 0.5, cr * 0.2, -0.2); ctx.fill();
      ctx.fillStyle = 'rgba(28,48,26,.18)';
      A.ell(ctx, cxp + cr * 0.05, cyp + cr * 0.34, cr * 0.8, cr * 0.18, 0); ctx.fill();
    });
    // 이끼
    ctx.fillStyle = 'rgba(88,116,66,.7)';
    A.ell(ctx, 0, 0, h * 0.1, h * 0.028); ctx.fill();
    ctx.restore();
  }

  function drawBigFern(cx, baseY, h, phase) {
    var sway = Math.sin(time * 1.05 + phase) * 0.03;
    ctx.save();
    ctx.translate(cx, baseY);
    ctx.rotate(sway);
    for (var i = 0; i < 7; i++) {
      var ang = -Math.PI / 2 + (i - 3) * 0.42;
      var len = h * (0.7 + ((i * 7) % 5) * 0.07);
      var tx = Math.cos(ang) * len * 0.75, ty = Math.sin(ang) * len;
      ctx.strokeStyle = 'rgba(58,92,48,.9)'; ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(tx * 0.4, ty * 0.65, tx, ty);
      ctx.stroke();
      for (var k = 1; k < 6; k++) {
        var t = k / 6, lx = tx * t, ly = ty * t;
        var r = h * 0.045 * (1 - t * 0.5);
        ctx.fillStyle = k % 2 ? 'rgba(86,124,68,.95)' : 'rgba(70,106,56,.95)';
        A.ell(ctx, lx - r * 0.8, ly, r, r * 0.42, -0.6); ctx.fill();
        A.ell(ctx, lx + r * 0.8, ly, r, r * 0.42, 0.6); ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawBackPlants() {
    var h = inner.h;
    // 일러스트 배경 위로 아주 옅은 빛 안개만 남깁니다
    ctx.save();
    var mist = A.lin(ctx, inner.x, inner.y + inner.h * 0.32, inner.x, inner.y + inner.h * 0.56,
      [[0, 'rgba(226,240,222,0)'], [0.45, 'rgba(226,240,222,.10)'], [1, 'rgba(226,240,222,0)']]);
    ctx.fillStyle = mist; ctx.fillRect(inner.x, inner.y + inner.h * 0.32, inner.w, inner.h * 0.24);
    ctx.restore();
  }


  function drawBaseFlora(st) {
    var swayBase = weather === 'fog' ? 0 : 0.02;
    var DECO = {
      grass: 'deco:gc-grass', clover: 'deco:gc-clover', fern: 'deco:gc-fern',
      flower: 'deco:gc-flower', mushroom: 'prop:mushrooms', moss: 'deco:gc-moss'
    };
    baseFlora.forEach(function (f) {
      var p = px(f.x, f.y);
      var s = f.s * propScale();
      var sway = Math.sin(time * 1.2 + f.phase) * 0.03 + swayBase;
      var key = DECO[f.kind] || 'deco:gc-moss';
      var it = A.sprites[key];
      if (!it || !A.spriteAlpha(key)) {
        ctx.save();
        ctx.fillStyle = 'rgba(40,58,34,.35)';
        A.ell(ctx, p.x, p.y + 1, 9 * s, 2.6 * s); ctx.fill();
        ctx.restore();
        return;
      }
      ctx.save();
      ctx.fillStyle = 'rgba(24,34,20,.16)';
      A.ell(ctx, p.x, p.y + 1, 9 * s, 2.4 * s); ctx.fill();
      ctx.translate(p.x, p.y);
      ctx.rotate(sway);
      ctx.scale(s, s);
      if (f.kind === 'grass') ctx.rotate((f.tint - 0.5) * 0.9);
      A.sprite(ctx, key, { h: it.dh * (f.kind === 'mushroom' ? 0.45 : 1) });
      ctx.restore();
    });
  }


  function drawFlora(st) {
    var slotsUsed = [];
    (st.flora || []).forEach(function (id, idx) {
      var sp = SPEC[id]; if (!sp) return;
      var spot = FLORA_SPOTS[idx % FLORA_SPOTS.length];
      var water = sp.art.form === 'waterplant';
      var p = px(water ? inner.pond.x / inner.w + (spot.x - 0.5) * 0.12 : spot.x, water ? inner.pond.y / inner.h - 0.01 : spot.y);
      var s = propScale() * (0.85 + (idx % 3) * 0.07);
      var shs = s * (sp.art.s || 1);
      var breeze = 0;
      // 나비 근처면 풀이 더 흔들린다
      creatures.forEach(function (c) {
        if (c.sp.art.form !== 'butterfly') return;
        var cp = creaturePos(c);
        if (dist(cp.x, cp.y, p.x, p.y) < 90 * unit()) breeze = 0.05;
      });
      if (sp.art.form === 'waterplant') {
        A.drawFlora(ctx, sp, { x: p.x, y: p.y, s: s, t: time, phase: idx, breeze: breeze });
        ctx.strokeStyle = 'rgba(200,230,235,.35)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.ellipse(p.x, p.y + 1, 14 * shs, 3 * shs, 0, 0, TAU); ctx.stroke();
      } else {
        A.shadow(ctx, p.x, p.y + 1, 10 * shs, 3 * shs, 0.18);
        A.drawFlora(ctx, sp, { x: p.x, y: p.y, s: s, t: time, phase: idx, breeze: breeze });
      }
    });
  }

  function drawWater(st) {
    var pond = null;
    D.SLOTS.forEach(function (s) { if (s.id === 'water' && st.slots[s.id] === 'pond') pond = true; });
    if (pond) {
      var P = inner.pond;
      var pk = A.sprites['prop:pond'];
      if (pk && A.spriteAlpha('prop:pond')) {
        // 일러스트 연못 위에 잔물결만
        ctx.save();
        ctx.translate(P.x, P.y);
        var hh = P.ry * 2.9;
        var ww = hh * pk.w / pk.h;
        A.sprite(ctx, 'prop:pond', { h: hh * 1.04 });
        ctx.restore();
        ctx.save();
        ctx.strokeStyle = 'rgba(240,252,250,.38)'; ctx.lineWidth = 0.9;
        for (var i2 = 0; i2 < 2; i2++) {
          var kk = (time * 0.25 + i2 * 0.5) % 1;
          A.ell(ctx, P.x + Math.sin(i2 * 3) * 4, P.y + 1, P.rx * (0.22 + kk * 0.62), P.ry * (0.2 + kk * 0.5)); ctx.stroke();
        }
        ctx.restore();
      } else {
        var g2 = A.rad(ctx, P.x, P.y, 2, P.rx, [[0, 'rgba(120,175,180,.85)'], [0.7, 'rgba(60,105,115,.9)'], [1, 'rgba(30,60,70,.95)']]);
        ctx.fillStyle = g2;
        A.ell(ctx, P.x, P.y, P.rx, P.ry); ctx.fill();
      }
    } else {
      // 기본 물그릇
      var dx = inner.x + inner.w * 0.862, dy = inner.y + inner.h * 0.872;
      var dk = A.sprites['deco:dish-stone'];
      if (dk && A.spriteAlpha('deco:dish-stone')) {
        var ds = propScale() * 2.6;
        A.shadow(ctx, dx, dy + 2, 11 * propScale(), 3.4 * propScale(), 0.22);
        ctx.save();
        ctx.translate(dx, dy);
        ctx.scale(ds, ds);
        A.sprite(ctx, 'deco:dish-stone', { h: dk.dh });
        ctx.restore();
        ctx.strokeStyle = 'rgba(220,245,245,.35)'; ctx.lineWidth = 0.8;
        var kp = (time * 0.3) % 1;
        A.ell(ctx, dx, dy - 2, 9 * propScale() * (0.3 + kp * 0.6), 2.4 * propScale() * (0.3 + kp * 0.5)); ctx.stroke();
      } else {
        A.drawDish(ctx, dx, dy, propScale() * 1.45, time);
      }
    }
  }

  function drawDrops(st) {
    var s = propScale();
    (st.drops || []).forEach(function (d) {
      if (d.bites <= 0) return;
      if (d.at && Date.now() - d.at > 180000) return;
      var p = px(d.x, d.y);
      var frac = Math.max(0.45, d.bites / 4);
      A.shadow(ctx, p.x, p.y + 1, 7 * s, 2.2 * s, 0.18);
      for (var i = 0; i < 3; i++) {
        var ang = i * 2.1 + d.x * 10;
        A.drawFood(ctx, d.item, p.x + Math.cos(ang) * 6 * s * frac, p.y - 1 + Math.sin(ang) * 2 * s, s * 1.1 * frac);
      }
      A.drawFood(ctx, d.item, p.x, p.y - 3 * s, s * 1.25 * frac);
    });
  }

  function drawGifts(now) {
    gifts.forEach(function (g) {
      if (g.collected) return;
      var p = px(g.x, g.y);
      var bob = Math.sin(now * 2 + g.t) * 1.4;
      A.shadow(ctx, p.x, p.y + 1, 6, 2, 0.16);
      A.drawSouvenir(ctx, g.gift, p.x, p.y - 4 + bob, unit(), now);
    });
  }

  function drawCreatures(st, now) {
    var list = creatures.slice().sort(function (a, b) {
      var pa = creaturePos(a), pb = creaturePos(b);
      return pa.y - pb.y;
    });
    list.forEach(function (c) {
      var p = creaturePos(c);
      var s = unit() * (c.sp.art.s || 1);
      var us = unit();
      var z = c.sp.art.zone;
      var anim = c.anim;
      if (c.startle > 0) anim = 'startle';
      if (anim === 'hover') anim = z === 'air' ? 'fly' : (z === 'water' ? 'swim' : 'idle');
      if (c.hidden) {
        // 숨은 생물: 희미한 실루엣 + 반짝이는 눈
        ctx.save();
        ctx.globalAlpha = 0.16;
        A.drawCreature(ctx, c.sp, { x: p.x, y: p.y, s: us, dir: c.dir, t: c.t, anim: 'idle', phase: c.phase, alpha: 1 });
        ctx.restore();
        ctx.fillStyle = 'rgba(240,235,190,' + (0.35 + Math.sin(now * 2.4 + c.phase) * 0.2) + ')';
        A.ell(ctx, p.x - 4 * unit(), p.y - 22 * unit(), 1.4, 1.4); ctx.fill();
        A.ell(ctx, p.x + 4 * unit(), p.y - 22 * unit(), 1.4, 1.4); ctx.fill();
        if (Math.sin(now * 0.8 + c.phase) > 0.6) {
          ctx.strokeStyle = 'rgba(220,235,200,.25)'; ctx.lineWidth = 1;
          for (var rr2 = 0; rr2 < 2; rr2++) {
            ctx.beginPath();
            ctx.arc(p.x + Math.sin(now + rr2) * 6, p.y - 8 * unit(), 8 + rr2 * 3, 0.2, 1.5);
            ctx.stroke();
          }
        }
        return;
      }
      // 부드러운 빛무리 (배경과 분리)
      if (z === 'ground' || z === 'branch') {
        A.glow(ctx, 'rgba(255,246,214,1)', p.x, p.y - 18 * s, 30 * s, 0.10 * c.alpha);
      }
      // 그림자
      if (z === 'ground' || z === 'branch') {
        var sway = z === 'ground' ? Math.sin(c.t * 2 + c.phase) * 1.2 : 0;
        A.shadow(ctx, p.x + sway, p.y + 1, 15 * s, 4.2 * s, c.alpha * 0.18);
      } else if (z === 'water') {
        ctx.strokeStyle = 'rgba(230,250,250,' + (0.25 * c.alpha) + ')'; ctx.lineWidth = 0.9;
        A.ell(ctx, p.x, p.y + 2, 16 * s + Math.sin(now * 2 + c.phase) * 2, 3 * s); ctx.stroke();
      }
      var gaze = { x: 0, y: 0 };
      var ff = nearestFirefly(c);
      if (ff) {
        gaze.x = clamp((ff.x - p.x) / (120 * unit()), -1, 1);
        gaze.y = clamp((ff.y - p.y) / (120 * unit()), -1, 1);
      } else if (pointer.active && performance.now() - pointer.last < 2600) {
        gaze.x = clamp((pointer.x - p.x) / (240 * unit()), -1, 1);
        gaze.y = clamp((pointer.y - p.y) / (240 * unit()), -1, 1);
      }
      var dir = c.dir;
      // 서 있거나 앉아 있을 때만 시선을 따라 고개를 돌립니다.
      // 걸을 때·먹을 때 방향을 바꾸면 몸이 앞뒤로 흔들려 보입니다.
      var settled = !c.eatDrop && !c.leaving && (anim === 'idle' || anim === 'preen' || anim === 'nap' || anim === 'stretch');
      if (settled && c.dirHold <= 0 && Math.abs(gaze.x) > 0.75) {
        var nd = gaze.x > 0 ? 1 : -1;
        if (nd !== c.dir) { c.dir = nd; c.dirHold = 0.95; dir = nd; }
      }
      // 수면 위 오리는 살짝 뜬다
      var bobY = 0;
      if (z === 'water' && c.sp.art.form === 'bird') bobY = Math.sin(c.t * 1.6 + c.phase) * 2;
      var jump = 0;
      if (anim === 'hop' || c.sp.art.form === 'frog' && anim === 'walk') jump = Math.abs(Math.sin(c.t * 5 + c.phase)) * 6 * s;
      if (c.startle > 0) jump = -6 * s * (c.startle);
      if (c.pet > 0) jump = -Math.abs(Math.sin(c.t * 9)) * 3 * s;
      A.drawCreature(ctx, c.sp, {
        x: p.x, y: p.y + bobY - jump, s: us, dir: dir, t: c.t, anim: anim,
        phase: c.phase, blink: c.blink, gaze: gaze, alpha: c.alpha
      });
      if (c.eatDrop) {
        var caf = Math.max(0.4, (c.eatDrop.bites || 1) / 4);
        A.drawFood(ctx, c.eatDrop.item, p.x + (dir > 0 ? 15 : -15) * s, p.y - 3 * s, s * 0.9 * (0.72 + 0.28 * caf));
      }
      // 감정 표현
      if (anim === 'nap') A.zzz(ctx, p.x + 12 * s, p.y - 32 * s, c.t, 'rgba(80,95,90,.6)');
      if (c.heart > 0) {
        A.heart(ctx, p.x + Math.sin(c.t * 3) * 4, p.y - 34 * s - (1 - c.heart) * 8, 0.55 * s + c.heart * 0.2, 'rgba(229,128,127,' + Math.min(1, c.heart * 2) + ')');
      }
      if (c.startle > 0) {
        ctx.fillStyle = 'rgba(240,226,160,' + c.startle + ')';
        ctx.font = 'bold ' + Math.round(12 * s) + 'px system-ui';
        ctx.fillText('!', p.x + 6 * s, p.y - 42 * s);
      }
    });
  }

  function drawParticles(st) {
    ctx.save();
    glassPath(ctx); ctx.clip();
    if (weather === 'rain') {
      // 굵고 옅은 빗줄기 + 가는 빗줄기 두 겹
      particles.rain.forEach(function (p, i) {
        var x = inner.x + p.x * inner.w, y = inner.y + p.y * inner.h;
        var wide = i % 3 === 0;
        ctx.strokeStyle = wide ? 'rgba(214,236,244,.26)' : 'rgba(206,230,240,.62)';
        ctx.lineWidth = wide ? 2.6 : 1.1;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 2.4, y + p.len * (wide ? 1.9 : 1.5)); ctx.stroke();
      });
      // 빗방울 튐
      for (var rr3 = 0; rr3 < 3; rr3++) {
        if (Math.random() < 0.55) {
          var sx = inner.x + Math.random() * inner.w;
          var sy = inner.y + inner.h * (0.62 + Math.random() * 0.16);
          ctx.strokeStyle = 'rgba(210,235,240,.45)'; ctx.lineWidth = 1;
          A.ell(ctx, sx, sy, 2 + Math.random() * 5, 1 + Math.random() * 1.6); ctx.stroke();
        }
      }
      // 물가 잔물결
      if (hasWaterPond(st)) {
        ctx.strokeStyle = 'rgba(225,245,250,.4)'; ctx.lineWidth = 0.9;
        for (var pw = 0; pw < 2; pw++) {
          var kk = (time * 0.5 + pw * 0.5) % 1;
          A.ell(ctx, inner.pond.x + (pw ? 8 : -6), inner.pond.y, inner.pond.rx * (0.2 + kk * 0.5), inner.pond.ry * (0.2 + kk * 0.5)); ctx.stroke();
        }
      }
    } else if (weather === 'snow') {
      ctx.fillStyle = 'rgba(245,250,255,.7)';
      particles.snow.forEach(function (p) {
        var x = inner.x + p.x * inner.w, y = inner.y + p.y * inner.h;
        A.ell(ctx, x, y, p.r, p.r); ctx.fill();
      });
    } else if (weather === 'fog') {
      particles.fog.forEach(function (p) {
        var x = inner.x + p.x * inner.w, y = inner.y + p.y * inner.h;
        var rr = p.r * inner.w;
        var g = A.rad(ctx, x, y, 0, rr, [[0, 'rgba(225,232,228,' + p.a + ')'], [1, 'rgba(225,232,228,0)']]);
        ctx.fillStyle = g;
        A.ell(ctx, x, y, rr, rr * 0.45); ctx.fill();
      });
    } else if (weather === 'night' || isNightLook()) {
      // 별빛/먼지
      ctx.fillStyle = 'rgba(220,235,255,.35)';
      particles.stars.forEach(function (p) {
        var x = inner.x + p.x * inner.w, y = inner.y + p.y * inner.h;
        ctx.globalAlpha = 0.2 + Math.sin(time + p.ph) * 0.15;
        A.ell(ctx, x, y, p.r * 0.7, p.r * 0.7); ctx.fill();
      });
      ctx.globalAlpha = 1;
    } else {
      // 햇살 속 꽃가루: 부드러운 빛망울 + 작은 알갱이
      particles.motes.forEach(function (p, i) {
        var drift = Math.sin(time * 0.5 + p.ph) * 8;
        var x = inner.x + p.x * inner.w + drift;
        var y = inner.y + p.y * inner.h;
        var a = 0.5 + Math.sin(time * 0.8 + p.ph) * 0.35;
        if (i % 3 === 0) {
          A.glow(ctx, 'rgba(255,244,206,1)', x, y, p.r * 9, 0.10 * a);
          ctx.fillStyle = 'rgba(255,248,214,.85)';
          ctx.globalAlpha = a;
          A.ell(ctx, x, y, p.r * 0.9, p.r * 0.9); ctx.fill();
        } else {
          ctx.fillStyle = 'rgba(255,242,198,.5)';
          ctx.globalAlpha = a * 0.8;
          A.ell(ctx, x, y, p.r * 0.85, p.r * 0.85); ctx.fill();
        }
      });
      ctx.globalAlpha = 1;
    }
    // 반딧불이 주변 빛은 생물 그리기에서
    ctx.restore();
  }

  function drawBubbles() {
    bubbles.forEach(function (b) {
      ctx.strokeStyle = 'rgba(225,245,250,' + (0.5 * (1 - b.age / b.life)) + ')';
      ctx.lineWidth = 0.8;
      A.ell(ctx, b.x, b.y, b.r, b.r); ctx.stroke();
    });
  }

  function drawSparks(now) {
    sparks.forEach(function (s) {
      var a = 1 - s.age / s.life;
      if (s.heart) {
        A.heart(ctx, s.x, s.y, 0.7, 'rgba(229,128,127,' + Math.max(0, a) + ')');
      } else {
        A.sparkle(ctx, s.x, s.y, s.big ? 5 : 2.4, s.tint, Math.max(0, a) * 0.9);
      }
    });
  }

  function drawRipples() {
    ripples.forEach(function (r) {
      var k = r.age / r.life;
      ctx.strokeStyle = r.color + (0.4 * (1 - k)) + ')';
      ctx.lineWidth = 1.2 * (1 - k) + 0.3;
      A.ell(ctx, r.x, r.y, r.max * k, r.max * k * 0.34); ctx.stroke();
    });
  }

  function drawFloats() {
    floats.forEach(function (f) {
      var k = f.age / f.life;
      ctx.save();
      ctx.globalAlpha = 1 - k;
      ctx.fillStyle = f.color;
      ctx.font = '600 13px "Noto Sans KR", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(f.text, f.x, f.y - 18 - k * 26);
      ctx.restore();
    });
  }

  function drawPuffs() {
    puffs.forEach(function (p) {
      ctx.globalAlpha = (1 - p.age / p.life) * 0.8;
      ctx.fillStyle = p.tint;
      A.ell(ctx, p.x, p.y, p.r, p.r); ctx.fill();
    });
    ctx.globalAlpha = 1;
  }

  function drawDew(now) {
    dews.forEach(function (d) {
      var p = px(d.x, d.y);
      var a = Math.min(1, d.age * 2) * Math.min(1, (d.life - d.age) / 3);
      ctx.save();
      ctx.globalAlpha = a;
      var r = d.r * (0.85 + Math.sin(now * 1.4 + d.sway) * 0.08);
      A.glow(ctx, 'rgba(220,245,250,1)', p.x, p.y, r * 2.6, 0.16);
      var g = A.rad(ctx, p.x - r * 0.3, p.y - r * 0.35, r * 0.1, r, [[0, 'rgba(255,255,255,.95)'], [0.5, 'rgba(210,240,245,.65)'], [1, 'rgba(140,190,200,.35)']]);
      ctx.fillStyle = g;
      A.ell(ctx, p.x, p.y, r, r * 1.06); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 0.6; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.9)';
      A.ell(ctx, p.x - r * 0.35, p.y - r * 0.4, r * 0.22, r * 0.16); ctx.fill();
      ctx.restore();
    });
  }

  function drawProps(st) {
    var s = propScale();
    var night = weather === 'night' || isNightLook();
    D.SLOTS.forEach(function (slot) {
      var id = st.slots[slot.id];
      if (!id) return;
      var p = px(slot.x, slot.y);
      if (id === 'pond') return; // 물은 drawWater에서
      A.shadow(ctx, p.x, p.y + 2, 20 * s, 4 * s, 0.22);
      A.drawProp(ctx, id, { x: p.x, y: p.y, s: s, t: time, night: night });
    });
  }

  /* 유리 반사/결로 */
  function drawGlass(now, st) {
    ctx.save();
    glassPath(ctx); ctx.clip();
    // 결로: 습도/비에 따라
    var humNow = (root.TEngine && root.TEngine.humidityNow) ? root.TEngine.humidityNow(st, Date.now()) : (st.humidity || 58);
    var hum = 0.35 + humNow / 220;
    if (weather === 'rain') hum += 0.18;
    hum = clamp(hum, 0.25, 0.9);
    var n = Math.round(26 * hum);
    var rng = mulberry32(99);
    ctx.fillStyle = 'rgba(220,240,240,.20)';
    for (var i = 0; i < n; i++) {
      var x = jar.x + rng() * jar.w;
      var y = jar.y + jar.lidH + rng() * (jar.h - jar.lidH);
      var r = 0.7 + rng() * 2.2;
      ctx.globalAlpha = 0.15 + rng() * 0.25;
      A.ell(ctx, x, y, r, r * 1.1); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // 흐르는 물방울
    if (weather === 'rain' || hum > 0.62) {
      for (var d = 0; d < 3; d++) {
        var k = (time * 0.02 + d * 0.33) % 1;
        var dx = jar.x + jar.w * (0.15 + d * 0.31) + Math.sin(time * 0.3 + d) * 8;
        var dy = jar.y + jar.lidH + k * (jar.h - jar.lidH) * 0.9;
        ctx.fillStyle = 'rgba(230,248,250,.28)';
        A.ell(ctx, dx, dy, 2.4, 3.4); ctx.fill();
        ctx.strokeStyle = 'rgba(230,248,250,.12)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(dx, dy - 6); ctx.lineTo(dx, dy - 18); ctx.stroke();
      }
    }
    // 반사광
    var g = ctx.createLinearGradient(jar.x, jar.y, jar.x + jar.w, jar.y + jar.h);
    g.addColorStop(0, 'rgba(255,255,255,.05)');
    g.addColorStop(0.35, 'rgba(255,255,255,.02)');
    g.addColorStop(0.75, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(jar.x, jar.y, jar.w, jar.h);
    ctx.strokeStyle = 'rgba(255,255,255,.05)'; ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(jar.x + jar.w * 0.09, jar.y + jar.h * 0.22);
    ctx.quadraticCurveTo(jar.x + jar.w * 0.12, jar.y + jar.h * 0.34, jar.x + jar.w * 0.085, jar.y + jar.h * 0.46);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(jar.x + jar.w * 0.93, jar.y + jar.h * 0.32);
    ctx.quadraticCurveTo(jar.x + jar.w * 0.955, jar.y + jar.h * 0.42, jar.x + jar.w * 0.925, jar.y + jar.h * 0.52);
    ctx.stroke();
    // 안쪽 그림자
    var vg = A.rad(ctx, jar.x + jar.w / 2, jar.y + jar.h * 0.55, jar.h * 0.26, jar.w * 0.78, [[0, 'rgba(0,0,0,0)'], [1, 'rgba(6,14,10,.30)']]);
    ctx.fillStyle = vg; ctx.fillRect(jar.x, jar.y, jar.w, jar.h);
    ctx.restore();
    // 테두리 하이라이트
    ctx.save();
    glassPath(ctx);
    ctx.strokeStyle = 'rgba(220,245,238,.28)'; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.restore();
    // 뚜껑 위 하이라이트 (이미지 캐시에 있음)
  }

  function drawWeatherEdge(now) {
    // 병 바깥 어둡게 (밤)
    if (weather === 'night' || (weather === 'sun' && isNightLook())) {
      ctx.save();
      ctx.fillStyle = 'rgba(4,8,18,.28)';
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
  }

  function drawSlots() {
    hitSlots = [];
    ctx.save();
    D.SLOTS.forEach(function (slot) {
      var p = px(slot.x, slot.y);
      var st = getState();
      var occupied = st && st.slots[slot.id];
      hitSlots.push({ id: slot.id, x: p.x, y: p.y - 12 * propScale(), r: 24 });
      ctx.strokeStyle = occupied ? 'rgba(220,235,200,.75)' : 'rgba(245,240,210,.9)';
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.4;
      A.ell(ctx, p.x, p.y - 10, 24, 12); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(20,30,22,.45)';
      A.ell(ctx, p.x, p.y - 10, 23, 11); ctx.fill();
      ctx.fillStyle = occupied ? 'rgba(230,240,210,.9)' : 'rgba(250,246,220,.95)';
      ctx.font = '600 ' + Math.round(12) + 'px "Noto Sans KR", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(occupied ? '✦' : '+', p.x, p.y - 6);
    });
    ctx.restore();
  }

  function drawBeam(now) {
    ctx.save();
    glassPath(ctx); ctx.clip();
    var R = 92 * unit();
    // 어둡게
    var dark = A.rad(ctx, beam.x, beam.y, R * 0.2, R * 2.6, [[0, 'rgba(0,0,0,0)'], [0.55, 'rgba(4,8,14,.22)'], [1, 'rgba(4,8,14,.52)']]);
    ctx.fillStyle = dark; ctx.fillRect(jar.x, jar.y, jar.w, jar.h);
    // 빛
    var g = A.rad(ctx, beam.x, beam.y, 1, R, [[0, 'rgba(255,244,205,.34)'], [0.5, 'rgba(255,238,190,.16)'], [1, 'rgba(255,238,190,0)']]);
    ctx.fillStyle = g; ctx.fillRect(jar.x, jar.y, jar.w, jar.h);
    ctx.strokeStyle = 'rgba(255,246,210,.35)'; ctx.lineWidth = 1.2;
    A.ell(ctx, beam.x, beam.y, R * 0.9, R * 0.9); ctx.stroke();
    ctx.restore();
  }

  /* ── 루프 ─────────────────────────────────────────────── */
  function loop(now) {
    var dt = Math.min(0.05, (now - lastFrame) / 1000 || 0.016);
    lastFrame = now;
    if (!document.hidden) {
      update(dt);
      draw(now / 1000);
    }
    requestAnimationFrame(loop);
  }

  function snapshot() {
    if (!jar) return null;
    return { canvas: canvas, x: jar.x, y: jar.y, w: jar.w, h: jar.h, dpr: dpr };
  }

  function poison(x, y) { /* reserved */ }

  root.TScene = {
    init: init, resize: resize, setWeather: setWeather, setHour: setHour,
    setTool: setTool, buildMode: buildMode, addCreature: addCreature, removeCreature: removeCreature,
    addGift: addGift, showFloat: showFloat, showHeart: showHeart, feedAt: feedAt,
    sprayAt: sprayAt, snapshot: snapshot, creatures: function () { return creatures; },
    timePhase: timePhase, isNightLook: isNightLook, isBuild: function () { return build; },
    debugWeather: function () { return { weather: weather, mix: weatherMix, rain: particles.rain.length, sample: particles.rain[0] }; },
    screenOf: function (c) {
      var p = creaturePos(c);
      return { x: p.x, y: p.y - 30 * unit() * (c.sp.art.s || 1) };
    },
    clear: function () { creatures = []; gifts = []; dews = []; }
  };
}(typeof self !== 'undefined' ? self : this));
