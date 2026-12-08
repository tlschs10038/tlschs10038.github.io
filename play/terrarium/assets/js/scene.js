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
  /* 세계 좌표 — 1 = 한 층의 크기. 가로 2.32, 세로 3.24 (하늘·지상·땅속) */
  var WORLD = { x0: -0.66, x1: 1.66, y0: -1.12, y1: 2.12 };
  var LAYER_Y = { sky: -0.5, ground: 0.5, under: 1.5 };
  var cam = { cx: 0.5, cy: 0.5, z: 1 };
  var camGoal = { cx: 0.5, cy: 0.5, z: 1 };
  var layerNow = 'ground';
  var wp = null;                 // 세계 병의 화면 픽셀 사각형
  var biome = (root.TData && root.TData.BIOMES && root.TData.BIOMES[0]) || null;
  var drag = null;              // 소품 드래그 상태
  var ev = {                       // 돌발 자연 이벤트
    rainbow: 0, rainbowMax: 1, aurora: 0, auroraMax: 1,
    swarm: 0, swarmMax: 1, next: 26, swarmDots: []
  };
  var lastRainAt = -999;            // 마지막으로 비가 그친 시각 (무지개 판정)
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

  /* 병마다 생물이 딛는 땅·물 범위가 다릅니다 */
  function floorOf() {
    var f = biome && biome.floor;
    return {
      gy0: f ? f.gy[0] : GROUND_Y0, gy1: f ? f.gy[1] : GROUND_Y1,
      wx0: f ? f.wx[0] : WATER_X0, wx1: f ? f.wx[1] : WATER_X1,
      wy0: f ? f.wy[0] : WATER_Y0, wy1: f ? f.wy[1] : WATER_Y1
    };
  }
  function jarStyle() { return (biome && biome.jar) || 'jar'; }

  /* 층마다 생물이 돌아다니는 범위 (세계 좌표) */
  function zoneRect(zone) {
    if (zone === 'under') return { x0: WORLD.x0 + 0.12, x1: WORLD.x1 - 0.12, y0: 1.06, y1: 1.94 };
    if (zone === 'deepwater') return { x0: WORLD.x0 + 0.3, x1: WORLD.x1 - 0.3, y0: 1.3, y1: 1.9 };
    if (zone === 'canopy') return { x0: WORLD.x0 + 0.16, x1: WORLD.x1 - 0.16, y0: -0.78, y1: -0.3 };
    if (zone === 'sky') return { x0: WORLD.x0 + 0.14, x1: WORLD.x1 - 0.14, y0: -0.95, y1: 0.42 };
    if (zone === 'air') return { x0: WORLD.x0 + 0.16, x1: WORLD.x1 - 0.16, y0: 0.16, y1: 0.6 };
    return { x0: WORLD.x0 + 0.1, x1: WORLD.x1 - 0.1, y0: 0, y1: 1 };
  }
  /* 수관(하늘 층)에 매달린 가지 — 앉을 자리 (새 가지 줄기 위) */
  function canopyPerch() {
    var spots = [[-0.32, -0.6], [0.04, -0.63], [0.34, -0.55], [0.56, -0.46],
                 [0.86, -0.73], [1.14, -0.76], [1.42, -0.8]];
    var p = spots[Math.floor(Math.random() * spots.length)];
    return { x: p[0] + rand(-0.02, 0.02), y: p[1] + rand(-0.02, 0.02), kind: 'canopy' };
  }

  /* 소품 자리 — 손으로 옮긴 자리가 있으면 그 자리 */
  function slotPos(slotId) {
    var st = getState();
    if (st && root.TEngine && root.TEngine.propPos) {
      try { return root.TEngine.propPos(st, slotId); } catch (e) {}
    }
    var s = D.SLOTS.filter(function (x) { return x.id === slotId; })[0];
    return s ? { x: s.x, y: s.y } : { x: 0.5, y: 0.78 };
  }

  function init(cv, h) {
    canvas = cv; ctx = cv.getContext('2d'); hooks = h || {};
    var st0 = getState();
    if (st0 && st0.biome) setBiome(st0.biome, true);
    buildBaseFlora();
    resize();
    // 그림이 늦게 도착하면 배경을 다시 그립니다 (도착 전에 그린 배경이 남지 않도록)
    if (A.onReady) A.onReady(function () { worldCv = null; worldKey = ''; roomCv = null; roomKey = ''; });
    bind();
    if (!particles.rain.length) seedParticles();
    lastFrame = performance.now();
    requestAnimationFrame(loop);
  }

  /* 병을 바꾸면 배경·바닥·식생이 함께 바뀝니다 */
  function setBiome(id, silent) {
    var b = (D.BIOMES || []).filter(function (x) { return x.id === id; })[0];
    if (!b) return false;
    var same = biome && biome.id === b.id;
    biome = b;
    if (same) return true;
    buildBaseFlora();
    if (canvas) resize();
    worldCv = null; worldKey = '';
    ev.next = Math.min(ev.next, 14);
    if (!silent && hooks.onBiome) hooks.onBiome(b);
    return true;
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
    /* inner = 1배율에서 화면에 보이는 한 층 (세계 좌표의 단위 자) */
    inner = { x: 0, y: 0, w: W, h: H };
    inner.ground = inner.h * 0.675;
    inner.pond = { x: inner.w * 0.86, y: inner.h * 0.872, rx: inner.w * 0.145, ry: inner.h * 0.048 };
    var style = jarStyle();
    var pad = Math.min(W, H) * 0.008;
    wp = {
      x: inner.w * WORLD.x0 - pad, y: inner.h * WORLD.y0 - pad,
      w: inner.w * (WORLD.x1 - WORLD.x0) + pad * 2,
      h: inner.h * (WORLD.y1 - WORLD.y0) + pad * 2
    };
    var rad = style === 'hex' ? Math.min(40, W * 0.04) : style === 'case' ? Math.min(12, W * 0.012)
      : style === 'bowl' ? W * 0.16 : Math.min(30, W * 0.03);
    var lidK = style === 'hex' ? 0.014 : style === 'case' ? 0.012 : style === 'bowl' ? 0.008 : 0.02;
    jar = { x: wp.x, y: wp.y, w: wp.w, h: wp.h, r: rad, style: style, lidH: Math.max(16, wp.w * lidK * 0.85) };
    clampGoal();
    cam.cx = camGoal.cx; cam.cy = camGoal.cy; cam.z = camGoal.z;
    roomCv = null; roomKey = ''; worldCv = null; worldKey = '';
    seedParticles();
  }

  /* ── 카메라 ─────────────────────────────────────────────── */
  function clampGoal() {
    var hw = 0.5 / camGoal.z, hh = 0.5 / camGoal.z;
    var wW = WORLD.x1 - WORLD.x0, wH = WORLD.y1 - WORLD.y0;
    camGoal.z = clamp(camGoal.z, 0.14, 2.4);
    hw = 0.5 / camGoal.z; hh = 0.5 / camGoal.z;
    camGoal.cx = (hw * 2 >= wW) ? (WORLD.x0 + WORLD.x1) / 2 : clamp(camGoal.cx, WORLD.x0 + hw, WORLD.x1 - hw);
    camGoal.cy = (hh * 2 >= wH) ? (WORLD.y0 + WORLD.y1) / 2 : clamp(camGoal.cy, WORLD.y0 + hh, WORLD.y1 - hh);
  }
  function stepCamera() {
    clampGoal();
    var k = 0.2;
    cam.cx += (camGoal.cx - cam.cx) * k;
    cam.cy += (camGoal.cy - cam.cy) * k;
    cam.z += (camGoal.z - cam.z) * k;
    if (Math.abs(camGoal.cx - cam.cx) < 0.0008) cam.cx = camGoal.cx;
    if (Math.abs(camGoal.cy - cam.cy) < 0.0008) cam.cy = camGoal.cy;
    if (Math.abs(camGoal.z - cam.z) < 0.0015) cam.z = camGoal.z;
  }
  function setLayer(name, instant) {
    var y = LAYER_Y[name];
    if (y == null) return false;
    layerNow = name;
    camGoal.cx = 0.5; camGoal.cy = y; camGoal.z = 1;
    if (instant) { cam.cx = 0.5; cam.cy = y; cam.z = 1; }
    if (hooks.onLayer) hooks.onLayer(name);
    return true;
  }
  function fitAll(instant) {
    var z = Math.min(1 / (WORLD.x1 - WORLD.x0), 1 / (WORLD.y1 - WORLD.y0)) * 0.97;
    layerNow = 'all';
    camGoal.cx = 0.5; camGoal.cy = 0.5; camGoal.z = z;
    if (instant) { cam.cx = 0.5; cam.cy = 0.5; cam.z = z; }
    if (hooks.onLayer) hooks.onLayer('all');
    return camGoal.z;
  }
  function resetZoom(instant) {
    camGoal.z = 1;
    if (layerNow === 'all' || layerNow === 'sky' || layerNow === 'under') camGoal.cy = 0.5;
    if (instant) { cam.z = camGoal.z; cam.cy = camGoal.cy; }
    return camGoal.z;
  }
  function panByPx(dx, dy) {
    camGoal.cx -= dx / (inner.w * camGoal.z);
    camGoal.cy -= dy / (inner.h * camGoal.z);
    clampGoal();
  }
  function zoomBy(f) {
    camGoal.z = clamp(camGoal.z * f, 0.14, 2.4);
    clampGoal();
    return camGoal.z;
  }
  function camera() { return { cx: cam.cx, cy: cam.cy, z: cam.z, layer: layerNow, goal: camGoal }; }

  function px(nx, ny) { return { x: inner.x + inner.w * nx, y: inner.y + inner.h * ny }; }
  function wxr(t) { return WORLD.x0 + t * (WORLD.x1 - WORLD.x0); }
  function wyr(t) { return WORLD.y0 + t * (WORLD.y1 - WORLD.y0); }
  function unit() { return clamp(inner.w / 400, 0.85, 1.8); }
  function propScale() { return clamp(inner.w / 520, 0.62, 1.15); }

  function glassPath(c) {
    var x = jar.x, y = jar.y + jar.lidH * 0.55, w = jar.w, h = jar.h - jar.lidH * 0.55;
    var rad = jar.r;
    c.beginPath();
    if (jar.style === 'bowl') {
      // 둥근 어항: 위는 완만하고 바닥이 둥글게 좁아집니다
      var rr2 = Math.min(w * 0.26, h * 0.4);
      c.moveTo(x + w * 0.06, y);
      c.lineTo(x + w * 0.94, y);
      c.bezierCurveTo(x + w * 1.02, y + h * 0.30, x + w * 0.94, y + h - rr2 * 0.62, x + w / 2, y + h);
      c.bezierCurveTo(x + w * 0.06, y + h - rr2 * 0.62, x - w * 0.02, y + h * 0.30, x + w * 0.06, y);
      c.closePath();
      return;
    }
    if (jar.style === 'hex') {
      // 육각 유리: 위아래를 자른 육각형
      var cx2 = w * 0.12;
      c.moveTo(x + cx2, y);
      c.lineTo(x + w - cx2, y);
      c.lineTo(x + w, y + h * 0.22);
      c.lineTo(x + w, y + h - h * 0.16);
      c.lineTo(x + w - cx2, y + h);
      c.lineTo(x + cx2, y + h);
      c.lineTo(x, y + h - h * 0.16);
      c.lineTo(x, y + h * 0.22);
      c.closePath();
      return;
    }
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

  /* ── 배경: 방(화면에 고정) + 세계(카메라를 따라 움직임) ──────
   * 세계는 가로로 두 배 넘게 넓은 파노라마이고, 위에서 아래로 세 층입니다.
   *   y -1.12 ~ 0     : 하늘·구름·수관(나뭇가지·둥지) 층
   *   y  0    ~ 1     : 지상·이끼·수면 층
   *   y  1    ~ 2.12  : 땅속 굴·나무뿌리·물속 심층
   * 1배율에서 화면에 보이는 영역이 정확히 한 층입니다.
   */
  var roomCv = null, roomKey = '', worldCv = null, worldKey = '';

  var SKY_COL = {
    forest: { top: '#a9c4b6', bottom: '#eff2df' },
    pond: { top: '#9fbdc9', bottom: '#e7f0e9' },
    desert: { top: '#e6c391', bottom: '#f8eccf' },
    snow: { top: '#adc0d4', bottom: '#f0f5f9' }
  };
  var SOIL_COL = {
    forest: { a: '#9a7a52', b: '#6b5133', c: '#43301f', pebble: '#b8a37c', glow: '176,206,132', seam: '58,43,24' },
    pond: { a: '#847c64', b: '#5b5848', c: '#3a3d31', pebble: '#a8b096', glow: '150,206,196', seam: '100,97,70' },
    desert: { a: '#d8ae7c', b: '#a87a4f', c: '#7a5330', pebble: '#e8cda4', glow: '236,196,120', seam: '224,178,110' },
    snow: { a: '#b2bec6', b: '#8299a6', c: '#5d737f', pebble: '#e0eaf0', glow: '186,224,240', seam: '172,186,206' }
  };

  function biomeId() { return (biome && biome.id) || 'forest'; }

  /* 흙 질감 — 네 장을 거울처럼 이어 붙여 이음매 없는 타일을 만듭니다 */
  function mirrorPattern(img, size) {
    var t = document.createElement('canvas');
    t.width = size; t.height = size;
    var c = t.getContext('2d');
    var h = size / 2;
    c.drawImage(img, 0, 0, h, h);
    c.save(); c.translate(size, 0); c.scale(-1, 1); c.drawImage(img, 0, 0, h, h); c.restore();
    c.save(); c.translate(0, size); c.scale(1, -1); c.drawImage(img, 0, 0, h, h); c.restore();
    c.save(); c.translate(size, size); c.scale(-1, -1); c.drawImage(img, 0, 0, h, h); c.restore();
    return t;
  }

  /* 방 — 화면에 고정된 바깥 배경 */
  function buildRoom() {
    roomCv = document.createElement('canvas');
    roomCv.width = Math.round(W * dpr); roomCv.height = Math.round(H * dpr);
    var c = roomCv.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    var room = A.lin(c, 0, 0, 0, H, [[0, '#33463a'], [0.42, '#2c3d32'], [0.7, '#22302a'], [1, '#161f1a']]);
    c.fillStyle = room; c.fillRect(0, 0, W, H);
    var win = A.rad(c, W * 0.14, H * 0.02, 20, W * 0.72, [[0, 'rgba(255,242,206,.30)'], [0.42, 'rgba(255,232,186,.10)'], [1, 'rgba(0,0,0,0)']]);
    c.fillStyle = win; c.fillRect(0, 0, W, H);
    c.strokeStyle = 'rgba(255,240,210,.03)'; c.lineWidth = 1;
    for (var wl = 0; wl < 8; wl++) { c.beginPath(); c.moveTo(0, H * wl / 8); c.lineTo(W, H * wl / 8 + 6); c.stroke(); }
    roomKey = Math.round(W) + 'x' + Math.round(H);
  }

  /* 세계 — 병 속 파노라마 */
  function buildWorld() {
    var bs = Math.min(1, Math.sqrt(4200000 / Math.max(1, wp.w * wp.h)));
    worldCv = document.createElement('canvas');
    worldCv.width = Math.max(2, Math.round(wp.w * bs));
    worldCv.height = Math.max(2, Math.round(wp.h * bs));
    var c = worldCv.getContext('2d');
    c.setTransform(bs, 0, 0, bs, -wp.x * bs, -wp.y * bs);
    paintJarScene(c);
    worldKey = Math.round(W) + 'x' + Math.round(H) + ':' + biomeId() + ':' + Math.round(bgMood() * 4)
      + ':' + (A.image(((biome && biome.bg && biome.bg.day) || 'assets/sprites/bg-jar-day.jpg')) ? 'i' : '-');
  }

  function paintJarScene(c) {
    var yTop = inner.h * WORLD.y0, yGround0 = 0, yGround1 = inner.h, yBot = inner.h * WORLD.y1;
    var xL = inner.w * WORLD.x0, xR = inner.w * WORLD.x1;

    // ── 책상 (병이 놓인 자리) ──
    var deskY = jar.y + jar.h * 0.985;
    var desk = A.lin(c, 0, deskY, 0, deskY + inner.h * 0.16, [[0, '#5b4530'], [0.35, '#4a3726'], [1, '#241a12']]);
    c.fillStyle = desk; c.fillRect(xL - inner.w * 0.3, deskY, (xR - xL) + inner.w * 0.6, inner.h * 0.2);
    c.strokeStyle = 'rgba(255,225,180,.08)'; c.lineWidth = 1;
    for (var i = 0; i < 3; i++) { c.beginPath(); c.moveTo(xL - inner.w * 0.3, deskY + 8 + i * 11); c.lineTo(xR + inner.w * 0.3, deskY + 6 + i * 11); c.stroke(); }
    // 병 그림자
    c.fillStyle = 'rgba(0,0,0,.42)';
    A.ell(c, (xL + xR) / 2, jar.y + jar.h - 1, (xR - xL) * 0.42, inner.h * 0.016); c.fill();

    c.save();
    glassPath(c); c.clip();

    // ── 공통 바탕 (빈 곳이 남지 않도록 먼저 깔아 둡니다) ──
    var base = A.lin(c, 0, yTop, 0, yBot, [[0, '#e9f0df'], [0.36, '#eef2e0'], [0.63, '#6a5136'], [0.72, '#3b2b1b'], [1, '#241a11']]);
    c.fillStyle = base; c.fillRect(xL, yTop, xR - xL, yBot - yTop);

    paintSky(c, xL, xR, yTop, yGround0);
    // 땅속을 먼저 그리고, 그 위로 지상 그림의 아래쪽(흐려지는 가장자리)이 겹치게 합니다
    paintUnder(c, xL, xR, yGround1, yBot);
    paintGround(c, xL, xR, yGround0, yGround1);

    // 층과 층 사이를 부드럽게 잇는 안개 (이음매를 지웁니다)
    var hz1 = A.lin(c, 0, yGround0 - inner.h * 0.2, 0, yGround0 + inner.h * 0.13,
      [[0, 'rgba(238,243,226,0)'], [0.3, 'rgba(240,245,228,.18)'],
       [0.54, 'rgba(244,248,232,.40)'], [0.76, 'rgba(240,244,226,.15)'], [1, 'rgba(238,243,226,0)']]);
    c.fillStyle = hz1; c.fillRect(xL, yGround0 - inner.h * 0.2, xR - xL, inner.h * 0.33);
    // 하늘과 지상 사이 — 이끼·풀잎 솜털을 걸쳐 경계를 지웁니다
    var rngE = mulberry32(4711);
    for (var e2 = 0; e2 < 60; e2++) {
      var ex2 = xL + (xR - xL) * rngE();
      var ew = inner.w * (0.007 + rngE() * 0.02);
      var ey2 = yGround0 + inner.h * (0.002 + rngE() * 0.016);
      c.fillStyle = ['rgba(122,150,96,.14)', 'rgba(96,126,76,.12)', 'rgba(146,170,112,.11)'][e2 % 3];
      A.ell(c, ex2, ey2, ew, inner.h * (0.005 + rngE() * 0.009)); c.fill();
    }
    var hz2 = A.lin(c, 0, yGround1 - inner.h * 0.12, 0, yGround1 + inner.h * 0.2,
      [[0, 'rgba(52,38,24,0)'], [0.36, 'rgba(50,36,22,.18)'],
       [0.52, 'rgba(46,32,20,.22)'], [1, 'rgba(40,28,18,0)']]);
    c.fillStyle = hz2; c.fillRect(xL, yGround1 - inner.h * 0.12, xR - xL, inner.h * 0.32);

    // 흙 경계 — 물결치는 흙 이빨과 자갈·뿌리가 지상과 땅속을 겹쳐 줍니다
    var rngS2 = mulberry32(913);
    var steps = 48;
    c.save();
    c.beginPath();
    c.moveTo(xL, yGround1 + inner.h * 0.1);
    for (var si = 0; si <= steps; si++) {
      var sx2 = xL + (xR - xL) * si / steps;
      var sy2 = yGround1 + inner.h * (0.012 + Math.sin(si * 1.7) * 0.007
        + Math.sin(si * 0.41 + 2) * 0.011 + (rngS2() - 0.5) * 0.014);
      c.lineTo(sx2, sy2);
    }
    c.lineTo(xR, yGround1 + inner.h * 0.1);
    c.closePath();
    c.fillStyle = A.lin(c, 0, yGround1 - inner.h * 0.005, 0, yGround1 + inner.h * 0.1,
      [[0, 'rgba(44,31,19,.58)'], [0.4, 'rgba(50,35,21,.34)'], [1, 'rgba(46,32,20,0)']]);
    c.fill();
    c.restore();
    // 뿌리 끝이 흙 경계를 넘어 땅속으로 내려갑니다
    for (var rt = 0; rt < 11; rt++) {
      var rtx = xL + (xR - xL) * rngS2();
      var rl = inner.h * (0.018 + rngS2() * 0.05);
      c.strokeStyle = 'rgba(62,44,27,' + (0.24 + rngS2() * 0.3) + ')';
      c.lineWidth = Math.max(1, inner.w * (0.0012 + rngS2() * 0.002));
      c.lineCap = 'round';
      c.beginPath(); c.moveTo(rtx, yGround1 - inner.h * 0.022);
      c.quadraticCurveTo(rtx + inner.w * (rngS2() - 0.5) * 0.022, yGround1 + rl * 0.55,
        rtx + inner.w * (rngS2() - 0.5) * 0.035, yGround1 + rl);
      c.stroke();
    }
    // 자갈이 경계를 걸쳐 있습니다
    for (var pb = 0; pb < 18; pb++) {
      var pbx = xL + (xR - xL) * rngS2();
      var pby = yGround1 + inner.h * ((rngS2() - 0.45) * 0.026);
      var pr = inner.w * (0.0018 + rngS2() * 0.004);
      c.fillStyle = 'rgba(' + (138 + Math.round(rngS2() * 30)) + ',' + (114 + Math.round(rngS2() * 24)) + ',84,' + (0.22 + rngS2() * 0.3) + ')';
      A.ell(c, pbx, pby, pr, pr * 0.72, (rngS2() - 0.5) * 0.6); c.fill();
    }

    // ── 빛·깊이 ──
    var pool = A.rad(c, xL + (xR - xL) * 0.32, yTop + (yGround1 - yTop) * 0.2, 10, (xR - xL) * 0.3,
      [[0, 'rgba(255,248,220,.14)'], [0.55, 'rgba(255,240,200,.04)'], [1, 'rgba(255,240,200,0)']]);
    c.fillStyle = pool; c.fillRect(xL, yTop, xR - xL, yBot - yTop);
    var vgTop = A.lin(c, 0, yTop, 0, yTop + inner.h * 0.42,
      [[0, 'rgba(10,18,14,.24)'], [1, 'rgba(10,18,14,0)']]);
    c.fillStyle = vgTop; c.fillRect(xL, yTop, xR - xL, inner.h * 0.42);
    var vgBot = A.lin(c, 0, yBot - inner.h * 0.5, 0, yBot,
      [[0, 'rgba(6,10,8,0)'], [1, 'rgba(6,10,8,.34)']]);
    c.fillStyle = vgBot; c.fillRect(xL, yBot - inner.h * 0.5, xR - xL, inner.h * 0.5);
    var sideShade = A.lin(c, xL, 0, xL + (xR - xL) * 0.12, 0, [[0, 'rgba(12,22,16,.34)'], [1, 'rgba(12,22,16,0)']]);
    c.fillStyle = sideShade; c.fillRect(xL, yTop, (xR - xL) * 0.12, yBot - yTop);
    var sideShade2 = A.lin(c, xR, 0, xR - (xR - xL) * 0.12, 0, [[0, 'rgba(12,22,16,.34)'], [1, 'rgba(12,22,16,0)']]);
    c.fillStyle = sideShade2; c.fillRect(xR - (xR - xL) * 0.12, yTop, (xR - xL) * 0.12, yBot - yTop);
    c.restore();  // 유리 클립

    // ── 유리 테두리 ──
    c.save();
    glassPath(c);
    c.strokeStyle = 'rgba(220,242,230,.42)'; c.lineWidth = Math.max(2, W * 0.0026); c.stroke();
    c.strokeStyle = 'rgba(250,255,248,.16)'; c.lineWidth = Math.max(6, W * 0.008); c.stroke();
    c.restore();
    drawJarTop(c);
  }

  /* 가장자리를 부드럽게 지운 배경 그림 — 층과 층 사이에 선이 남지 않습니다 */
  var FADE = {};
  function fadedBg(img) {
    if (!img) return null;
    var k = (img.src || 'img') + ':' + img.width + 'x' + img.height;
    if (FADE[k]) return FADE[k];
    var cv = document.createElement('canvas');
    cv.width = img.width; cv.height = img.height;
    var cc = cv.getContext('2d');
    cc.drawImage(img, 0, 0);
    cc.globalCompositeOperation = 'destination-in';
    var g = cc.createLinearGradient(0, 0, 0, img.height);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.10, 'rgba(0,0,0,1)');
    g.addColorStop(0.9, 'rgba(0,0,0,1)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    cc.fillStyle = g; cc.fillRect(0, 0, img.width, img.height);
    FADE[k] = cv;
    return cv;
  }

  /* ── 하늘 가지 ─────────────────────────────────────────────
   * 가지는 병의 좌·우 벽 바깥에서 시작해 안쪽으로 뻗어 들어옵니다.
   * 끝은 뾰족하게 가늘어지고, 잎은 줄기에 붙어 있어 허공에 뜬 막대가 없습니다.
   */
  function boughPoints(o) {
    var N = 30, pts = [];
    for (var i = 0; i <= N; i++) {
      var t = i / N;
      var x = o.x0 + (o.x1 - o.x0) * t;
      var y = o.y0 + (o.y1 - o.y0) * Math.pow(t, 0.94)
        + o.sag * Math.sin(Math.PI * t)
        + o.wob * Math.sin(t * 5.2 + o.seed) * Math.sin(Math.PI * t);
      pts.push([x, y]);
    }
    return pts;
  }

  function boughW(t, w0) {
    return Math.max(w0 * 0.2, w0 * Math.pow(1 - t, 0.55) * (1 + 0.5 * Math.exp(-t * 9)));
  }

  function paintBough(c, pts, w0, color) {
    var L = [], R = [], i, n = pts.length;
    for (i = 0; i < n; i++) {
      var p = pts[i], q = pts[Math.min(n - 1, i + 1)], r = pts[Math.max(0, i - 1)];
      var dx = q[0] - r[0], dy = q[1] - r[1], len = Math.max(0.0001, Math.sqrt(dx * dx + dy * dy));
      var w = boughW(i / (n - 1), w0) * 0.5;
      L.push([p[0] - dy / len * w, p[1] + dx / len * w]);
      R.push([p[0] + dy / len * w, p[1] - dx / len * w]);
    }
    c.beginPath(); c.moveTo(L[0][0], L[0][1]);
    for (i = 1; i < n; i++) c.lineTo(L[i][0], L[i][1]);
    for (i = n - 1; i >= 0; i--) c.lineTo(R[i][0], R[i][1]);
    c.closePath();
    c.fillStyle = color || 'rgba(72,52,36,.9)';
    c.fill();
    // 줄기 위쪽으로 스미는 옅은 빛
    c.beginPath();
    for (i = 0; i < n; i++) {
      var hx = pts[i][0] * 0.55 + L[i][0] * 0.45, hy = pts[i][1] * 0.55 + L[i][1] * 0.45;
      if (i === 0) c.moveTo(hx, hy); else c.lineTo(hx, hy);
    }
    c.strokeStyle = 'rgba(168,140,100,.18)';
    c.lineWidth = Math.max(0.8, w0 * 0.13);
    c.lineCap = 'round';
    c.stroke();
    return pts;
  }

  function boughLeaf(c, x, y, ang, len, col) {
    c.save(); c.translate(x, y); c.rotate(ang);
    c.fillStyle = col;
    A.ell(c, len * 0.48, 0, len * 0.5, len * 0.23); c.fill();
    c.strokeStyle = 'rgba(66,88,46,.28)'; c.lineWidth = Math.max(0.5, len * 0.03);
    c.beginPath(); c.moveTo(0, 0); c.lineTo(len * 0.88, 0); c.stroke();
    c.restore();
  }

  function boughBlossom(c, x, y, r, rng) {
    for (var k = 0; k < 5; k++) {
      var a = k / 5 * Math.PI * 2 + rng() * 0.4;
      c.fillStyle = 'rgba(247,226,228,.9)';
      A.ell(c, x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, r * 0.55, r * 0.44, a); c.fill();
    }
    c.fillStyle = 'rgba(232,190,116,.9)';
    A.ell(c, x, y, r * 0.26, r * 0.26); c.fill();
  }

  /* 곁가지 — 줄기에서 뻗어 나가 끝에 잎(또는 꽃)이 달립니다 */
  function boughTwig(c, x, y, ang, len, col, rng, kind, unit) {
    var x1 = x + Math.cos(ang) * len, y1 = y + Math.sin(ang) * len;
    var mx = x + Math.cos(ang) * len * 0.55 + (rng() - 0.5) * len * 0.24;
    var my = y + Math.sin(ang) * len * 0.55 + (rng() - 0.5) * len * 0.24;
    c.strokeStyle = 'rgba(80,58,38,.82)';
    c.lineWidth = Math.max(0.7, len * 0.026);
    c.lineCap = 'round';
    c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(mx, my, x1, y1); c.stroke();
    if (kind === 'blossom') {
      boughBlossom(c, x1, y1, unit * 0.016, rng);
      boughBlossom(c, x + (x1 - x) * 0.55 + (rng() - 0.5) * len * 0.2,
        y + (y1 - y) * 0.55 + (rng() - 0.5) * len * 0.2, unit * 0.012, rng);
      c.fillStyle = 'rgba(226,150,158,.7)';
      A.ell(c, x1 + Math.cos(ang + 1.2) * len * 0.14, y1 + Math.sin(ang + 1.2) * len * 0.14,
        unit * 0.005, unit * 0.004, ang); c.fill();
      return;
    }
    for (var i = 0; i < 5; i++) {
      var t = 0.32 + 0.68 * (i / 4);
      var bx = x + (x1 - x) * t, by = y + (y1 - y) * t;
      var side = (i % 2 ? 1 : -1);
      boughLeaf(c, bx, by, ang + side * (0.66 + rng() * 0.5),
        unit * (0.017 + rng() * 0.008), col[i % col.length]);
    }
    boughLeaf(c, x1, y1, ang + (rng() - 0.5) * 0.45, unit * 0.02, col[0]);
  }

  /* 하늘 가지 하나 — side:'l'|'r' 벽 바깥에서 안쪽 (x1,y1)까지 */
  function skyBough(c, side, o) {
    var wallX = side === 'l' ? WORLD.x0 : WORLD.x1;
    var inward = side === 'l' ? 1 : -1;
    var pts = boughPoints({
      x0: inner.w * (wallX - inward * 0.085), y0: inner.h * o.y0,
      x1: inner.w * o.x1, y1: inner.h * o.y1,
      sag: inner.h * (o.sag || 0.02), wob: inner.h * (o.wob == null ? 0.012 : o.wob), seed: o.seed || 1
    });
    paintBough(c, pts, inner.w * o.w0, o.color);
    var rng = mulberry32((o.seed || 1) * 71 + 13);
    var col = o.leaf || ['rgba(104,146,80,.78)', 'rgba(84,124,64,.72)', 'rgba(126,166,92,.6)'];
    var unit = inner.w;
    // 줄기에 바로 달린 잎 — 가운데에서 끝으로 갈수록 촘촘히
    for (var i = 3; i < pts.length - 1; i++) {
      var t2 = i / (pts.length - 1);
      if (t2 < 0.26) continue;
      var pa = pts[i], pb = pts[Math.min(pts.length - 1, i + 2)];
      var dirA = Math.atan2(pb[1] - pa[1], pb[0] - pa[0]);
      var sd = (i % 2 ? 1 : -1);
      if (o.kind !== 'blossom' && rng() < (t2 > 0.6 ? 0.58 : 0.3)) {
        boughLeaf(c, pa[0] + (rng() - 0.5) * unit * 0.006, pa[1] + (rng() - 0.5) * unit * 0.004,
          dirA + sd * (0.6 + rng() * 1.15),
          unit * (0.011 + rng() * 0.012) * (1 - t2 * 0.3), col[Math.floor(rng() * 3)]);
      }
    }
    (o.twigs || []).forEach(function (tw) {
      var idx = Math.max(1, Math.min(pts.length - 2, Math.round(tw[0] * (pts.length - 1))));
      var p = pts[idx];
      var ang = inward === 1 ? tw[1] : Math.PI - tw[1];
      boughTwig(c, p[0], p[1], ang, inner.w * tw[2], col, rng, o.kind, inner.w);
    });
    // 가지 끝 — 두 갈래로 갈라지며 잎이 모입니다
    var e0 = pts[pts.length - 3], e1 = pts[pts.length - 1];
    var endA = Math.atan2(e1[1] - e0[1], e1[0] - e0[0]);
    boughTwig(c, e1[0], e1[1], endA - 0.55, unit * 0.075, col, rng, o.kind, unit);
    boughTwig(c, e1[0], e1[1], endA + 0.5, unit * 0.065, col, rng, o.kind, unit);
    if (o.kind !== 'blossom') {
      // 잎 덩이 — 멀리서도 수관이 잎으로 보이도록 가지 끝에 모읍니다
      for (var f = 0; f < 14; f++) {
        var fp = pts[pts.length - 1 - Math.floor(rng() * 9)];
        c.fillStyle = ['rgba(96,136,76,.22)', 'rgba(74,112,62,.2)', 'rgba(118,156,88,.17)'][f % 3];
        A.ell(c, fp[0] + (rng() - 0.5) * unit * 0.08, fp[1] + (rng() - 0.5) * unit * 0.055,
          unit * (0.014 + rng() * 0.02), unit * (0.007 + rng() * 0.011), rng() * 2); c.fill();
      }
      // 가지를 따라 내려오는 잎 그늘 — 멀리서 보면 수관의 부피가 됩니다
      [0.42, 0.6, 0.76, 0.9].forEach(function (ft) {
        var fpi = Math.round(ft * (pts.length - 1));
        for (var g = 0; g < 9; g++) {
          c.fillStyle = ['rgba(92,132,72,.16)', 'rgba(70,106,58,.15)', 'rgba(114,150,84,.13)'][g % 3];
          A.ell(c, pts[fpi][0] + (rng() - 0.5) * unit * 0.12,
            pts[fpi][1] + (rng() - 0.32) * unit * 0.09,
            unit * (0.02 + rng() * 0.03), unit * (0.011 + rng() * 0.016), rng() * 2); c.fill();
        }
      });
    }
    return pts;
  }

  /* 병 벽에 잘린 그림 가지 — 자른 단면이 유리 밖에 있어 벽에서 자라난 것처럼 보입니다 */
  function wallSprite(c, key, side, y, size, alpha, rootEdge) {
    var a = A.spriteAlpha(key);
    if (!a) return;
    var it = A.sprites[key];
    var h = inner.h * size;
    var wall = (side === 'l' ? WORLD.x0 : WORLD.x1) * inner.w;
    var inward = side === 'l' ? 1 : -1;
    var eps = inner.w * 0.012;
    c.save();
    c.globalAlpha = (alpha == null ? 0.9 : alpha) * a;
    var rot = inward * Math.PI / 2;
    if (rootEdge === 'top') {
      // 자른 줄기가 그림의 윗변 — 줄기 끝이 벽에 닿고 꽃은 안쪽으로
      c.translate(wall + inward * (h - eps), inner.h * y);
      c.rotate(-rot);
    } else {
      // 자른 줄기가 그림의 아랫변
      c.translate(wall - inward * eps, inner.h * y);
      c.rotate(rot);
    }
    var sc = h / it.dh;
    c.scale(sc, sc);
    A.sprite(c, key, { h: it.dh });
    c.restore();
  }

  /* ── 하늘 층 ───────────────────────────────────────────── */
  function paintSky(c, xL, xR, yTop, yGround) {
    var id = biomeId();
    var PAL = {
      forest: { top: '#6f9a90', mid: '#b3cebb', horizon: '#eef2da', hill: '126,160,118', hill2: '98,132,94' },
      pond: { top: '#6f9aaa', mid: '#b6d2d2', horizon: '#ebf2e4', hill: '120,160,160', hill2: '92,130,134' },
      desert: { top: '#d8b077', mid: '#eed3a5', horizon: '#f8eccc', hill: '212,168,114', hill2: '184,138,88' },
      snow: { top: '#93aec6', mid: '#cfdfe8', horizon: '#f2f7fb', hill: '174,198,216', hill2: '142,168,190' }
    }[id] || { top: '#7fa79b', mid: '#bdd4c2', horizon: '#eef2da', hill: '132,164,124', hill2: '104,138,100' };
    var wS = xR - xL;

    var g = A.lin(c, 0, yTop, 0, yGround + inner.h * 0.03,
      [[0, PAL.top], [0.62, PAL.mid], [0.93, PAL.horizon], [1, PAL.horizon]]);
    c.fillStyle = g; c.fillRect(xL, yTop, wS, yGround - yTop + inner.h * 0.03);

    // ── 먼 능선 ──
    var rng = mulberry32(912 + id.length * 7);
    for (var band = 0; band < 2; band++) {
      var baseY = yGround + inner.h * (band === 0 ? 0.015 : -0.055);
      var amp = inner.h * (band === 0 ? 0.055 : 0.032);
      c.beginPath();
      c.moveTo(xL, baseY + inner.h * 0.2);
      for (var xx = 0; xx <= 1.001; xx += 0.02) {
        var yy = baseY - Math.abs(Math.sin(xx * (3.2 + band) * Math.PI + band * 1.7)) * amp
          - Math.sin(xx * 11 + band) * amp * 0.22;
        c.lineTo(xL + wS * xx, yy);
      }
      c.lineTo(xR, baseY + inner.h * 0.2); c.closePath();
      c.fillStyle = 'rgba(' + (band === 0 ? PAL.hill : PAL.hill2) + ',' + (band === 0 ? 0.36 : 0.22) + ')';
      c.fill();
    }

    // ── 구름 ──
    function cloud(cx, cy, cw, ch, a) {
      c.save();
      var sg = A.rad(c, cx, cy + ch * 0.5, ch * 0.1, cw,
        [[0, 'rgba(122,146,152,' + (a * 0.42) + ')'], [1, 'rgba(122,146,152,0)']]);
      c.fillStyle = sg;
      A.ell(c, cx, cy + ch * 0.35, cw, ch * 0.85); c.fill();
      for (var i = 0; i < 9; i++) {
        var t = (i - 4) / 4;
        var px2 = cx + t * cw * 0.74;
        var py2 = cy - Math.cos(t * 1.45) * ch * 0.42 - rng() * ch * 0.3;
        var rr = cw * (0.14 + Math.abs(1 - Math.abs(t)) * 0.12) * (0.8 + rng() * 0.5);
        c.fillStyle = 'rgba(255,255,253,' + (a * (0.30 + rng() * 0.22)) + ')';
        A.ell(c, px2, py2, rr, rr * (0.62 + rng() * 0.3)); c.fill();
      }
      c.fillStyle = 'rgba(255,255,250,' + (a * 0.5) + ')';
      A.ell(c, cx - cw * 0.12, cy - ch * 0.52, cw * 0.42, ch * 0.3); c.fill();
      c.restore();
    }
    if (A.spriteAlpha('deco:cloudbank') > 0) {
      // 손그림 구름 — 수채화 소품을 크기·농도를 달리해 걸어 둡니다
      var cb = A.sprites['deco:cloudbank'];
      [[-0.34, -0.5, 0.42, 0.5], [0.06, -0.24, 0.52, 0.82], [0.3, -0.66, 0.34, 0.62],
       [0.72, -0.34, 0.6, 0.9], [1.06, -0.72, 0.3, 0.55], [1.44, -0.26, 0.46, 0.78],
       [0.86, -0.86, 0.24, 0.42]].forEach(function (sp) {
        var cwpx = inner.w * sp[2];
        var chpx = cwpx * cb.h / cb.w;
        c.save();
        c.globalAlpha = sp[3];
        c.translate(inner.w * sp[0], inner.h * sp[1]);
        // 구름 아래 그늘 — 흰 구름이 하늘과 구분되도록
        c.fillStyle = 'rgba(120,144,152,.16)';
        A.ell(c, 0, chpx * 0.02, cwpx * 0.42, chpx * 0.1); c.fill();
        A.sprite(c, 'deco:cloudbank', { h: chpx });
        c.restore();
      });
    } else {
      for (var i = 0; i < 11; i++) {
        var cx2 = xL + wS * rng();
        var cy2 = yTop + (yGround - yTop) * (0.08 + rng() * 0.72);
        var cw2 = inner.w * (0.08 + rng() * 0.15);
        var near = 1 - (cy2 - yTop) / (yGround - yTop);
        cloud(cx2, cy2, cw2 * (1 + near * 0.5), cw2 * (0.18 + rng() * 0.12), 0.5 + rng() * 0.35);
      }
    }

    // ── 숲 · 연못: 수관(나뭇가지) ──
    if (id === 'forest' || id === 'pond') {
      var canopyShade = A.lin(c, 0, yTop, 0, yTop + inner.h * 0.5,
        [[0, 'rgba(40,68,46,.24)'], [0.55, 'rgba(52,84,54,.08)'], [1, 'rgba(52,84,54,0)']]);
      c.fillStyle = canopyShade; c.fillRect(xL, yTop, wS, inner.h * 0.5);

      // 큰 가지 — 좌우 벽 바깥에서 안쪽으로 뻗어 들어옵니다
      var boughA = skyBough(c, 'l', {
        y0: -1.0, x1: 0.7, y1: -0.4, sag: 0.04, wob: 0.016, seed: 3, w0: 0.019,
        twigs: [[0.12, -2.38, 0.17, 4], [0.26, -1.92, 0.21, 4], [0.44, 0.52, 0.24, 4],
                [0.6, -1.45, 0.2, 3], [0.78, 0.36, 0.16, 3], [0.9, -0.66, 0.12, 2]]
      });
      var boughB = skyBough(c, 'r', {
        y0: -0.92, x1: 0.28, y1: -0.74, sag: 0.03, wob: 0.014, seed: 8, w0: 0.016,
        twigs: [[0.16, -2.2, 0.18, 4], [0.34, -1.62, 0.2, 4], [0.54, 0.64, 0.21, 4],
                [0.72, -1.18, 0.17, 3], [0.88, 0.52, 0.12, 3]]
      });
      // 오른쪽 아래에서 가운데로 내려오는 가지 — 수관에 깊이를 더합니다
      skyBough(c, 'r', {
        y0: -0.38, x1: 0.52, y1: -0.58, sag: 0.022, wob: 0.012, seed: 14, w0: 0.009,
        twigs: [[0.24, -2.05, 0.16, 4], [0.5, -1.55, 0.17, 3], [0.72, 0.7, 0.15, 3], [0.9, -1.1, 0.1, 3]]
      });
      // 가운데 위쪽으로 뻗는 꽃가지 — 왼쪽 벽에서 들어옵니다
      skyBough(c, 'l', {
        y0: -0.56, x1: 0.2, y1: -0.86, sag: -0.022, wob: 0.012, seed: 21, w0: 0.0055,
        kind: 'blossom',
        twigs: [[0.24, -2.1, 0.1], [0.44, -1.75, 0.085], [0.58, -2.25, 0.09],
                [0.74, -1.55, 0.075], [0.86, -2.0, 0.065], [0.95, -1.4, 0.055]]
      });

      // 둥지 — 왼쪽 큰 가지가 갈라지는 자리에 얹습니다
      if (A.spriteAlpha('prop:nest')) {
        var nIdx = Math.round(boughA.length * 0.42);
        var np = boughA[nIdx];
        var nit = A.sprites['prop:nest'];
        var nsc = (inner.h * 0.075) / nit.dh;
        c.save();
        c.globalAlpha = 0.95 * A.spriteAlpha('prop:nest');
        c.translate(np[0], np[1] - inner.h * 0.004);
        c.rotate(-0.14);
        c.scale(nsc, nsc);
        A.sprite(c, 'prop:nest', { h: nit.dh });
        c.restore();
      }

      // 벽에서 들어오는 꽃가지 그림 — 자른 단면은 유리 밖에 가려집니다
      wallSprite(c, 'prop:cherry', 'r', -0.4, 0.34, 0.78, 'top');
      wallSprite(c, 'prop:cherry', 'l', -0.16, 0.24, 0.55, 'top');
      if (id !== 'pond') wallSprite(c, 'prop:camellia-branch', 'l', -0.34, 0.3, 0.8, 'bottom');

      if (id === 'pond') {
        // 연못 위로 번지는 물빛과 갈대 그림자
        var sheen = A.lin(c, 0, yGround - inner.h * 0.3, 0, yGround,
          [[0, 'rgba(150,196,200,0)'], [1, 'rgba(170,210,208,.28)']]);
        c.fillStyle = sheen; c.fillRect(xL, yGround - inner.h * 0.3, wS, inner.h * 0.3);
        var rr4 = mulberry32(77);
        for (var rdx = 0; rdx < 26; rdx++) {
          var sx4 = xL + wS * rr4();
          var sh4 = inner.h * (0.05 + rr4() * 0.1);
          c.strokeStyle = 'rgba(96,120,86,' + (0.12 + rr4() * 0.16) + ')';
          c.lineWidth = Math.max(1, inner.w * 0.0018);
          c.beginPath(); c.moveTo(sx4, yGround);
          c.quadraticCurveTo(sx4 + inner.w * 0.008, yGround - sh4 * 0.6, sx4 + inner.w * (rr4() - 0.5) * 0.02, yGround - sh4);
          c.stroke();
        }
      }
    } else if (id === 'snow') {
      // 먼 설산 — 두 겹의 능선
      [[0.9, 'rgba(196,214,228,.42)'], [0.62, 'rgba(172,196,214,.34)']].forEach(function (band, bi2) {
        var by2 = yGround + inner.h * (bi2 === 0 ? 0.0 : -0.06);
        c.beginPath();
        c.moveTo(xL, by2);
        for (var xx4 = 0; xx4 <= 1.001; xx4 += 0.025) {
          var peak = Math.abs(Math.sin(xx4 * (5 + bi2 * 2) * Math.PI + bi2)) * inner.h * (0.1 + bi2 * 0.03);
          c.lineTo(xL + wS * xx4, by2 - peak * band[0]);
        }
        c.lineTo(xR, by2 + inner.h * 0.2); c.lineTo(xL, by2 + inner.h * 0.2); c.closePath();
        c.fillStyle = band[1]; c.fill();
      });
      // 눈 덮인 전나무 — 뒤쪽은 흐리게, 앞쪽은 또렷하게
      if (A.spriteAlpha('prop:snow-pine')) {
        // 능선(지평선)에 뿌리를 내린 전나무 — 허공에 떠 있지 않게 바닥을 지면에 맞춥니다
        [[0.12, -0.02, 0.34, 0.5], [1.38, -0.03, 0.3, 0.55], [0.72, -0.01, 0.2, 0.32],
         [-0.36, -0.02, 0.25, 0.42], [1.0, -0.01, 0.17, 0.3]].forEach(function (sp) {
          c.save(); c.globalAlpha = sp[3];
          c.translate(inner.w * sp[0], inner.h * sp[1]);
          var itp = A.sprites['prop:snow-pine'];
          var scp = (inner.h * sp[2]) / itp.dh;
          c.scale(scp, scp); A.sprite(c, 'prop:snow-pine', { h: itp.dh }); c.restore();
        });
      }
      // 눈보라 결
      var rngS = mulberry32(4412);
      for (var sn = 0; sn < 70; sn++) {
        var nx3 = xL + wS * rngS();
        var ny3 = yTop + (yGround - yTop) * rngS();
        c.fillStyle = 'rgba(255,255,255,' + (0.16 + rngS() * 0.4) + ')';
        A.ell(c, nx3, ny3, 1 + rngS() * 2, 1 + rngS() * 2); c.fill();
      }
    } else if (id === 'desert') {
      // 층층 메사 — 멀수록 흐리게
      [[0.55, 'rgba(214,172,120,.34)', 0.1], [0.4, 'rgba(196,148,96,.3)', 0.07], [0.26, 'rgba(176,124,74,.26)', 0.05]]
        .forEach(function (mz, mi) {
          var my = yGround + inner.h * (0.01 + mi * 0.004);
          c.beginPath();
          c.moveTo(xL, my);
          var stepW = wS / 7;
          for (var mx = 0; mx < 7; mx++) {
            var mx0 = xL + mx * stepW;
            var hgt = inner.h * mz[2] * (0.6 + ((mx * 37 + mi * 11) % 10) / 10);
            c.lineTo(mx0 + stepW * 0.18, my - hgt);
            c.lineTo(mx0 + stepW * 0.52, my - hgt * 0.92);
            c.lineTo(mx0 + stepW * 0.58, my);
          }
          c.lineTo(xR, my); c.lineTo(xR, my + inner.h * 0.2); c.lineTo(xL, my + inner.h * 0.2); c.closePath();
          c.fillStyle = mz[1]; c.fill();
        });
      // 마른 가지 — 병 벽 바깥에서 안쪽으로 길게 뻗어 듭니다
      wallSprite(c, 'prop:dry-branch', 'l', -0.62, 0.52, 0.62, 'bottom');
      wallSprite(c, 'prop:dry-branch', 'r', -0.34, 0.34, 0.44, 'bottom');
      // 아지랑이와 먼지 기둥
      var hz = A.lin(c, 0, yGround - inner.h * 0.26, 0, yGround,
        [[0, 'rgba(255,238,200,0)'], [1, 'rgba(255,238,200,.46)']]);
      c.fillStyle = hz; c.fillRect(xL, yGround - inner.h * 0.26, wS, inner.h * 0.26);
      var rngD = mulberry32(199);
      for (var dz = 0; dz < 3; dz++) {
        var dx3 = xL + wS * (0.18 + dz * 0.31 + rngD() * 0.1);
        var dh3 = inner.h * (0.1 + rngD() * 0.14);
        var dg = c.createLinearGradient(dx3, yGround - dh3, dx3, yGround);
        dg.addColorStop(0, 'rgba(226,196,150,0)');
        dg.addColorStop(1, 'rgba(226,196,150,.22)');
        c.fillStyle = dg;
        c.beginPath();
        c.moveTo(dx3 - inner.w * 0.006, yGround);
        c.quadraticCurveTo(dx3 - inner.w * 0.012, yGround - dh3 * 0.6, dx3 + inner.w * 0.008, yGround - dh3);
        c.quadraticCurveTo(dx3 + inner.w * 0.02, yGround - dh3 * 0.5, dx3 + inner.w * 0.008, yGround);
        c.closePath(); c.fill();
      }
    }

    // 해가 드는 자리 — 옅은 빛무리
    var warm = A.rad(c, xL + wS * 0.62, inner.h * -0.62, 10, wS * 0.2,
      [[0, 'rgba(255,250,224,.20)'], [0.4, 'rgba(255,246,208,.08)'], [1, 'rgba(255,246,208,0)']]);
    c.fillStyle = warm; c.fillRect(xL, yTop, wS, (yGround - yTop) * 0.95);
  }

  /* ── 땅속 · 물속 심층 층 ───────────────────────────────── */
  function paintUnder(c, xL, xR, y0, y1) {
    var id = biomeId();
    var COL = SOIL_COL[id] || SOIL_COL.forest;
    var wU = xR - xL, H2 = y1 - y0;
    var rng = mulberry32(3301 + id.length * 11);

    var g = A.lin(c, 0, y0, 0, y1, [[0, COL.a], [0.34, COL.b], [1, COL.c]]);
    c.fillStyle = g; c.fillRect(xL, y0, wU, H2);

    // 흙 표면 — 지상 그림의 아래쪽이 흐려지며 얹히는 자리를 같은 색으로 받쳐 이어 줍니다
    var rngT = mulberry32(5501 + id.length * 13);
    var seamC = COL.seam || '58,43,24';
    var nS = 46;
    c.beginPath();
    c.moveTo(xL, y0 - H2 * 0.014);
    c.lineTo(xR, y0 - H2 * 0.014);
    for (var iS = nS; iS >= 0; iS--) {
      var xxS = xL + wU * iS / nS;
      var yyS = y0 + H2 * (0.055 + Math.sin(iS * 0.83 + 1.3) * 0.016
        + Math.sin(iS * 0.29 + 4) * 0.018 + rngT() * 0.016);
      c.lineTo(xxS, yyS);
    }
    c.closePath();
    c.fillStyle = A.lin(c, 0, y0 - H2 * 0.014, 0, y0 + H2 * 0.18,
      [[0, 'rgba(' + seamC + ',1)'], [0.2, 'rgba(' + seamC + ',.92)'],
       [0.52, 'rgba(' + seamC + ',.46)'], [1, 'rgba(' + seamC + ',0)']]);
    c.fill();
    // 표면에서 스미는 이끼 기운
    for (var mS = 0; mS < 22; mS++) {
      c.fillStyle = 'rgba(126,166,96,' + (0.05 + rngT() * 0.08) + ')';
      A.ell(c, xL + wU * rngT(), y0 + H2 * (0.005 + rngT() * 0.03),
        inner.w * (0.004 + rngT() * 0.01), inner.h * (0.002 + rngT() * 0.004)); c.fill();
    }

    // 지층 — 물결치는 띠
    for (var st = 0; st < 4; st++) {
      var sy = y0 + H2 * (0.16 + st * 0.2);
      var th = H2 * (0.05 + rng() * 0.05);
      c.beginPath();
      c.moveTo(xL, sy);
      for (var xx = 0; xx <= 1.001; xx += 0.05) {
        c.lineTo(xL + wU * xx, sy + Math.sin(xx * (4 + st) * Math.PI + st) * H2 * 0.018);
      }
      for (var xx2 = 1.001; xx2 >= 0; xx2 -= 0.05) {
        c.lineTo(xL + wU * xx2, sy + th + Math.sin(xx2 * (4 + st) * Math.PI + st) * H2 * 0.018);
      }
      c.closePath();
      c.fillStyle = st % 2 ? 'rgba(255,232,190,.05)' : 'rgba(0,0,0,.09)';
      c.fill();
    }

    // 흙 알갱이 — 이음매 없는 질감
    var tex = A.image('assets/sprites/tex-soil.jpg');
    if (tex) {
      var pat = c.createPattern(mirrorPattern(tex, 256), 'repeat');
      if (pat && pat.setTransform && root.DOMMatrix) {
        var m = new DOMMatrix();
        m.a = 1.9; m.d = 1.9;
        try { pat.setTransform(m); } catch (e) {}
      }
      c.save();
      c.globalAlpha = id === 'desert' ? 0.42 : 0.56;
      c.globalCompositeOperation = 'overlay';
      c.fillStyle = pat; c.fillRect(xL, y0, wU, H2);
      c.globalAlpha = id === 'desert' ? 0.14 : 0.2;
      c.globalCompositeOperation = 'soft-light';
      c.fillRect(xL, y0, wU, H2);
      c.restore();
      // 흙 표면에서 스며드는 빛
      var topLight = A.lin(c, 0, y0, 0, y0 + H2 * 0.5,
        [[0, 'rgba(255,232,186,.22)'], [0.45, 'rgba(255,226,176,.07)'], [1, 'rgba(255,226,176,0)']]);
      c.fillStyle = topLight; c.fillRect(xL, y0, wU, H2 * 0.5);
    }

    // 크고 작은 돌
    for (var pb = 0; pb < 120; pb++) {
      var px2 = xL + wU * rng();
      var py2 = y0 + H2 * (0.03 + rng() * 0.94);
      var pr = inner.h * (0.0018 + rng() * 0.0055);
      c.fillStyle = 'rgba(' + COL.pebble + ',' + (0.12 + rng() * 0.3) + ')';
      A.ell(c, px2, py2, pr * (1 + rng()), pr, rng() * 2); c.fill();
    }
    for (var rk = 0; rk < 5; rk++) {
      var rx = xL + wU * (0.06 + rng() * 0.9);
      var ry = y0 + H2 * (0.42 + rng() * 0.5);
      var rr = inner.h * (0.018 + rng() * 0.026);
      c.save();
      c.fillStyle = 'rgba(' + COL.pebble + ',.30)';
      A.ell(c, rx, ry, rr * 1.4, rr); c.fill();
      c.fillStyle = 'rgba(255,246,226,.10)';
      A.ell(c, rx - rr * 0.3, ry - rr * 0.3, rr * 0.8, rr * 0.42); c.fill();
      c.fillStyle = 'rgba(0,0,0,.18)';
      A.ell(c, rx + rr * 0.2, ry + rr * 0.5, rr * 1.1, rr * 0.3); c.fill();
      c.restore();
    }

    // ── 나무뿌리 — 지상에서 내려와 갈라집니다 ──
    if (id !== 'desert') {
      var roots = [
        [-0.5, 0.6, 0.72], [-0.2, 1.24, 0.5], [0.06, 0.72, 0.62], [0.26, 1.3, 0.5],
        [0.52, 0.86, 0.6], [0.78, 1.42, 0.46], [1.06, 0.78, 0.6], [1.34, 1.3, 0.5], [1.5, 0.66, 0.6]
      ];
      roots.forEach(function (r, ri) {
        var rx0 = inner.w * r[0], ry0 = inner.h * 0.6;
        var rx1 = rx0 + inner.w * ((ri % 2 ? 1 : -1) * (0.05 + rng() * 0.05));
        var ry1 = inner.h * r[1];
        var thick = Math.max(1.2, inner.w * 0.0062 * r[2]);
        c.strokeStyle = id === 'snow' ? 'rgba(150,164,170,.62)' : 'rgba(72,50,30,.72)';
        c.lineCap = 'round';
        c.lineWidth = thick;
        c.beginPath(); c.moveTo(rx0, ry0);
        c.bezierCurveTo(rx0 + inner.w * 0.04, ry0 + (ry1 - ry0) * 0.35, rx1 - inner.w * 0.05, ry0 + (ry1 - ry0) * 0.72, rx1, ry1);
        c.stroke();
        // 잔뿌리
        c.lineWidth = Math.max(0.8, thick * 0.3);
        for (var b = 1; b <= 4; b++) {
          var t = b / 5;
          var bx = rx0 + (rx1 - rx0) * t, by = ry0 + (ry1 - ry0) * t;
          c.beginPath(); c.moveTo(bx, by);
          c.quadraticCurveTo(bx + inner.w * 0.02, by + inner.h * 0.04, bx + inner.w * ((b % 2 ? 1 : -1) * 0.045), by + inner.h * 0.09);
          c.stroke();
        }
      });
      if (A.spriteAlpha('prop:roots') > 0) {
        [[0.12, 1.32], [0.86, 1.36], [1.36, 1.28]].forEach(function (rp) {
          c.save();
          c.globalAlpha = 0.38;
          c.globalCompositeOperation = 'multiply';
          c.translate(inner.w * rp[0], inner.h * rp[1]);
          var it = A.sprites['prop:roots'];
          var sc = (inner.h * 0.17) / it.dh;
          c.scale(sc, sc);
          A.sprite(c, 'prop:roots', { h: it.dh });
          c.restore();
        });
      }
    }

    // ── 굴 (개미굴·땅굴·모래굴) ──
    var burrows = id === 'desert' ? 5 : 4;
    for (var bu = 0; bu < burrows; bu++) {
      var bx2 = xL + wU * (0.1 + bu * (0.8 / burrows) + rng() * 0.05);
      var by2 = y0 + H2 * (0.12 + rng() * 0.2);
      var brx = inner.w * (0.03 + rng() * 0.028);
      var bry = inner.h * (0.014 + rng() * 0.01);
      // 굴 입구 — 흙을 파낸 자리
      c.save();
      c.fillStyle = 'rgba(0,0,0,.22)';
      A.ell(c, bx2, by2, brx, bry); c.fill();
      c.fillStyle = 'rgba(0,0,0,.28)';
      A.ell(c, bx2 - brx * 0.45, by2 + bry * 0.3, brx * 0.4, bry * 0.55); c.fill();
      c.strokeStyle = 'rgba(240,226,196,.22)'; c.lineWidth = Math.max(1, inner.h * 0.003);
      c.beginPath(); c.ellipse(bx2, by2 - bry * 0.3, brx * 0.98, bry * 0.85, 0, Math.PI * 1.05, Math.PI * 2); c.stroke();
      c.restore();
      // 굴길과 방
      var prevX = bx2, prevY = by2 + bry;
      for (var ch2 = 1; ch2 <= 2; ch2++) {
        var nx2 = bx2 + brx * ((bu % 2 ? 1 : -1) * (0.9 + ch2 * 0.7) + (rng() - 0.5) * 0.5);
        var ny2 = by2 + bry * (3.4 * ch2 + rng() * 1.2);
        c.strokeStyle = 'rgba(0,0,0,.17)'; c.lineWidth = inner.h * 0.016;
        c.lineCap = 'round';
        c.beginPath(); c.moveTo(prevX, prevY);
        c.quadraticCurveTo((prevX + nx2) / 2, (prevY + ny2) / 2 - bry, nx2, ny2);
        c.stroke();
        c.fillStyle = 'rgba(0,0,0,.26)';
        A.ell(c, nx2, ny2, brx * (0.7 - ch2 * 0.14), bry * 0.85); c.fill();
        prevX = nx2; prevY = ny2;
      }
    }

    // ── 묻힌 보석 · 숨은 버섯 ──
    if (A.spriteAlpha('prop:gems') > 0) {
      var gemSpots = id === 'desert' ? [[0.16, 1.78, 1.0], [0.66, 1.62, 0.8], [1.0, 1.86, 0.95], [1.44, 1.7, 0.85]]
        : (id === 'snow' ? [[0.3, 1.8, 0.8], [1.2, 1.86, 0.7]]
          : [[0.2, 1.78, 0.85], [0.94, 1.54, 0.95], [1.44, 1.84, 0.75]]);
      gemSpots.forEach(function (gp) {
        c.save();
        c.globalAlpha = 0.92;
        c.translate(inner.w * gp[0], inner.h * gp[1]);
        var it = A.sprites['prop:gems'];
        var sc = (inner.h * 0.1 * gp[2]) / it.dh;
        c.scale(sc, sc);
        A.sprite(c, 'prop:gems', { h: it.dh });
        c.restore();
        c.fillStyle = 'rgba(' + COL.glow + ',.10)';
        A.glow(c, 'rgba(' + COL.glow + ',1)', inner.w * gp[0], inner.h * (gp[1] - 0.03), inner.h * 0.08, 0.16);
      });
    }
    if (A.spriteAlpha('prop:mushrooms') > 0 && (id === 'forest' || id === 'pond')) {
      [[0.05, 1.46, 0.85], [0.62, 1.6, 1.0], [1.28, 1.52, 0.8]].forEach(function (mp) {
        c.save();
        c.globalAlpha = 0.9;
        c.translate(inner.w * mp[0], inner.h * mp[1]);
        var it = A.sprites['prop:mushrooms'];
        var sc = (inner.h * 0.1 * mp[2]) / it.dh;
        c.scale(sc, sc);
        A.sprite(c, 'prop:mushrooms', { h: it.dh });
        c.restore();
      });
    }
    if (A.spriteAlpha('deco:gc-moss') > 0) {
      // 흙속 이끼·지의
      [[0.42, 1.12], [1.12, 1.16], [0.8, 1.2]].forEach(function (mp) {
        c.save();
        c.globalAlpha = 0.3;
        c.translate(inner.w * mp[0], inner.h * mp[1]);
        var it = A.sprites['deco:gc-moss'];
        var sc = (inner.h * 0.05) / it.dh;
        c.scale(sc, sc);
        A.sprite(c, 'deco:gc-moss', { h: it.dh });
        c.restore();
      });
    }

    // ── 물속 심층 (연못 · 설원) ──
    if (id === 'pond' || id === 'snow') {
      var wy0 = y0 + H2 * (id === 'snow' ? 0.5 : 0.24);
      if (id === 'snow') {
        var ig = A.lin(c, 0, wy0 - inner.h * 0.05, 0, wy0 + inner.h * 0.03,
          [[0, 'rgba(236,250,255,.42)'], [0.5, 'rgba(206,238,250,.34)'], [1, 'rgba(170,214,232,.22)']]);
        c.fillStyle = ig;
        c.fillRect(xL, wy0 - inner.h * 0.05, wU, inner.h * 0.08);
        c.strokeStyle = 'rgba(250,255,255,.4)'; c.lineWidth = 1.4;
        c.beginPath(); c.moveTo(xL, wy0 - inner.h * 0.05); c.lineTo(xR, wy0 - inner.h * 0.055); c.stroke();
        var rngI = mulberry32(731);
        for (var ib = 0; ib < 22; ib++) {
          c.fillStyle = 'rgba(255,255,255,' + (0.1 + rngI() * 0.25) + ')';
          A.ell(c, xL + wU * rngI(), wy0 - inner.h * 0.05 + inner.h * 0.08 * rngI(), 1 + rngI() * 2.4, 1 + rngI() * 2); c.fill();
        }
      }
      var wg = A.lin(c, 0, wy0, 0, y1 + inner.h * 0.02, [
        [0, id === 'snow' ? 'rgba(168,212,230,.58)' : 'rgba(124,186,178,.62)'],
        [0.35, id === 'snow' ? 'rgba(70,124,156,.76)' : 'rgba(46,108,112,.82)'],
        [0.75, id === 'snow' ? 'rgba(26,62,92,.9)' : 'rgba(18,58,62,.9)'],
        [1, id === 'snow' ? 'rgba(12,32,52,.95)' : 'rgba(8,32,36,.95)']
      ]);
      c.save();
      c.beginPath();
      c.moveTo(xL, wy0 + inner.h * 0.03);
      c.lineTo(xR, wy0 - inner.h * 0.015);
      c.lineTo(xR, y1); c.lineTo(xL, y1); c.closePath();
      c.fillStyle = wg; c.fill();
      // 물의 표면 — 단면으로 보이는 물 선
      c.strokeStyle = id === 'snow' ? 'rgba(226,246,255,.5)' : 'rgba(214,244,238,.42)';
      c.lineWidth = Math.max(1.4, inner.h * 0.0035);
      c.beginPath();
      c.moveTo(xL, wy0 + inner.h * 0.03);
      c.lineTo(xR, wy0 - inner.h * 0.015);
      c.stroke();
      // 수초
      var rng3 = mulberry32(88 + id.length);
      for (var wv = 0; wv < 22; wv++) {
        var vx = xL + wU * rng3();
        var vh = inner.h * (0.08 + rng3() * 0.18);
        c.strokeStyle = 'rgba(118,178,150,' + (0.14 + rng3() * 0.2) + ')';
        c.lineWidth = Math.max(1, inner.w * 0.0024);
        c.beginPath(); c.moveTo(vx, y1);
        c.quadraticCurveTo(vx + inner.w * 0.014, y1 - vh * 0.6, vx + inner.w * (rng3() - 0.5) * 0.04, y1 - vh);
        c.stroke();
      }
      // 물빛 잔물결
      c.strokeStyle = 'rgba(226,248,248,.12)'; c.lineWidth = 1.2;
      for (var ww = 0; ww < 6; ww++) {
        var wyy = wy0 + H2 * (0.1 + ww * 0.13);
        c.beginPath();
        for (var xx3 = xL; xx3 <= xR; xx3 += wU * 0.04) {
          var yy3 = wyy + Math.sin((xx3 - xL) / inner.w * 3 + ww) * inner.h * 0.007;
          if (xx3 === xL) c.moveTo(xx3, yy3); else c.lineTo(xx3, yy3);
        }
        c.stroke();
      }
      // 바닥 모래
      c.fillStyle = 'rgba(20,32,36,.34)';
      A.ell(c, (xL + xR) / 2, y1 - inner.h * 0.02, wU * 0.5, inner.h * 0.035); c.fill();
      c.restore();
      if (id === 'snow') {
        var rng4 = mulberry32(451);
        for (var ic = 0; ic < 6; ic++) {
          var ix = xL + wU * (0.06 + ic * 0.18 + rng4() * 0.04);
          var iy = y0 + H2 * (0.3 + rng4() * 0.26);
          c.save();
          c.fillStyle = 'rgba(206,236,246,.15)';
          c.beginPath();
          c.moveTo(ix, iy + inner.h * 0.11);
          c.lineTo(ix + inner.w * 0.028, iy);
          c.lineTo(ix + inner.w * 0.068, iy + inner.h * 0.02);
          c.lineTo(ix + inner.w * 0.048, iy + inner.h * 0.14);
          c.closePath(); c.fill();
          c.strokeStyle = 'rgba(236,252,255,.22)'; c.lineWidth = 1; c.stroke();
          c.restore();
        }
      }
    }

  /* ── 땅속 층의 테라리움별 구경거리 ───────────────────────── */
  function paintUnderBiome(c, id, xL, xR, y0, y1, rng) {
    var wU = xR - xL, H2 = y1 - y0;
    function at(fx, fy) { return { x: inner.w * fx, y: inner.h * fy }; }

    // 지상에서 내려온 풀뿌리 — 흙 표면 바로 아래
    for (var g = 0; g < 26; g++) {
      var gx = xL + wU * rng();
      var gl = inner.h * (0.02 + rng() * 0.05);
      c.strokeStyle = id === 'snow' ? 'rgba(210,226,232,.22)' : 'rgba(96,74,48,.32)';
      c.lineWidth = Math.max(0.8, inner.w * 0.0014);
      c.beginPath(); c.moveTo(gx, y0);
      c.quadraticCurveTo(gx + inner.w * 0.004, y0 + gl * 0.6, gx + inner.w * (rng() - 0.5) * 0.012, y0 + gl);
      c.stroke();
    }

    if (id === 'forest' || id === 'pond') {
      // 개미굴 — 여러 방이 가는 길로 이어집니다
      var nests = id === 'forest' ? [[0.1, 1.2], [1.1, 1.16]] : [[0.2, 1.22]];
      nests.forEach(function (n, ni) {
        var bx = inner.w * n[0], by = inner.h * n[1];
        var rooms = [[0, 0, 0.05, 0.022], [0.07, 0.06, 0.038, 0.017], [-0.06, 0.08, 0.032, 0.015],
          [0.02, 0.14, 0.042, 0.018], [0.11, 0.15, 0.028, 0.013], [-0.09, 0.17, 0.026, 0.012]];
        c.save();
        rooms.forEach(function (r, ri) {
          var rx = bx + inner.w * r[0], ry = by + inner.h * r[1];
          if (ri > 0) {
            c.strokeStyle = 'rgba(0,0,0,.16)';
            c.lineWidth = inner.h * 0.007;
            c.beginPath(); c.moveTo(bx + inner.w * rooms[ri - 1][0], by + inner.h * rooms[ri - 1][1]);
            c.quadraticCurveTo((rx + bx) / 2, (ry + by) / 2 - inner.h * 0.01, rx, ry);
            c.stroke();
          }
          c.fillStyle = 'rgba(0,0,0,.3)';
          A.ell(c, rx, ry, inner.w * r[2], inner.h * r[3]); c.fill();
          c.strokeStyle = 'rgba(232,216,186,.12)'; c.lineWidth = 1;
          c.beginPath(); c.ellipse(rx, ry - inner.h * r[3] * 0.3, inner.w * r[2] * 0.9, inner.h * r[3] * 0.7, 0, Math.PI * 1.05, Math.PI * 2); c.stroke();
          // 방 안의 개미
          for (var a = 0; a < 3; a++) {
            c.fillStyle = 'rgba(40,32,24,.55)';
            A.ell(c, rx + inner.w * (rng() - 0.5) * r[2] * 1.2, ry + inner.h * (rng() - 0.5) * r[3] * 1.2,
              inner.w * 0.0018, inner.h * 0.0016); c.fill();
          }
        });
        c.restore();
      });
      // 묻힌 도토리 · 씨앗
      if (A.spriteAlpha('food:acorn')) {
        [[0.42, 1.34, 0.05], [0.72, 1.5, 0.045], [0.9, 1.28, 0.04]].forEach(function (sp) {
          c.save(); c.globalAlpha = 0.55;
          c.translate(inner.w * sp[0], inner.h * sp[1]);
          var it = A.sprites['food:acorn'];
          var sc = (inner.h * sp[2]) / it.dh;
          c.scale(sc, sc); A.sprite(c, 'food:acorn', { h: it.dh }); c.restore();
        });
      }
      // 이끼가 스민 흙결
      for (var mv = 0; mv < 16; mv++) {
        var mx = xL + wU * rng(), my = y0 + H2 * (0.05 + rng() * 0.4);
        c.fillStyle = 'rgba(126,166,96,' + (0.05 + rng() * 0.1) + ')';
        A.ell(c, mx, my, inner.w * (0.006 + rng() * 0.014), inner.h * (0.003 + rng() * 0.006), rng() * 2); c.fill();
      }
    }

    if (id === 'pond' || id === 'snow') {
      // 물속으로 스며드는 빛줄기
      var beamY = y0 + H2 * (id === 'pond' ? 0.24 : 0.2);
      for (var b = 0; b < 5; b++) {
        var bxx = xL + wU * (0.1 + b * 0.2 + rng() * 0.05);
        var bg2 = c.createLinearGradient(bxx, beamY, bxx + inner.w * 0.06, y1);
        var col = id === 'snow' ? '190,230,246' : '176,226,214';
        bg2.addColorStop(0, 'rgba(' + col + ',.16)');
        bg2.addColorStop(1, 'rgba(' + col + ',0)');
        c.fillStyle = bg2;
        c.beginPath();
        c.moveTo(bxx, beamY);
        c.lineTo(bxx + inner.w * 0.045, beamY);
        c.lineTo(bxx + inner.w * 0.1, y1);
        c.lineTo(bxx + inner.w * 0.02, y1);
        c.closePath(); c.fill();
      }
      // 조가비 · 잔돌
      if (A.spriteAlpha('gift:shell')) {
        [[0.24, 1.86, 0.03], [0.66, 1.9, 0.026], [1.18, 1.84, 0.028]].forEach(function (sp) {
          c.save(); c.globalAlpha = 0.5;
          c.translate(inner.w * sp[0], inner.h * sp[1]);
          var it = A.sprites['gift:shell'];
          var sc = (inner.h * sp[2]) / it.dh;
          c.scale(sc, sc); A.sprite(c, 'gift:shell', { h: it.dh }); c.restore();
        });
      }
      // 물밑 거품
      for (var bb2 = 0; bb2 < 18; bb2++) {
        var bxx2 = xL + wU * rng(), byy2 = y0 + H2 * (0.5 + rng() * 0.46);
        c.strokeStyle = 'rgba(226,246,250,' + (0.14 + rng() * 0.2) + ')';
        c.lineWidth = 0.8;
        A.ell(c, bxx2, byy2, 1 + rng() * 2, 1 + rng() * 2); c.stroke();
      }
    }

    if (id === 'desert') {
      // 마른 모래층의 갈라진 결
      for (var cr = 0; cr < 12; cr++) {
        var cx3 = xL + wU * rng(), cy3 = y0 + H2 * (0.03 + rng() * 0.16);
        c.strokeStyle = 'rgba(255,244,214,.12)'; c.lineWidth = 1;
        c.beginPath();
        c.moveTo(cx3, cy3);
        var px4 = cx3, py4 = cy3;
        for (var sgm = 0; sgm < 3; sgm++) {
          px4 += inner.w * (rng() - 0.5) * 0.03; py4 += inner.h * rng() * 0.02;
          c.lineTo(px4, py4);
        }
        c.stroke();
      }
      // 묻힌 뼈 · 도자기 조각
      c.save();
      c.strokeStyle = 'rgba(244,236,216,.34)';
      c.lineWidth = Math.max(1.4, inner.w * 0.003);
      c.lineCap = 'round';
      [[0.3, 1.6], [1.28, 1.74]].forEach(function (bn) {
        var bx2 = inner.w * bn[0], by2 = inner.h * bn[1];
        c.beginPath(); c.moveTo(bx2 - inner.w * 0.03, by2);
        c.quadraticCurveTo(bx2, by2 - inner.h * 0.014, bx2 + inner.w * 0.03, by2); c.stroke();
        for (var rb = -2; rb <= 2; rb++) {
          c.beginPath(); c.moveTo(bx2 + inner.w * 0.012 * rb, by2);
          c.lineTo(bx2 + inner.w * 0.012 * rb + inner.w * 0.004, by2 + inner.h * 0.008); c.stroke();
        }
      });
      c.restore();
      // 모래굴 — 입구가 밝게 빛납니다
      [[0.56, 1.22, 0.09], [1.0, 1.34, 0.07]].forEach(function (cv2) {
        var sx5 = inner.w * cv2[0], sy5 = inner.h * cv2[1];
        var rr5 = inner.w * cv2[2];
        var gg2 = A.rad(c, sx5, sy5, rr5 * 0.2, rr5,
          [[0, 'rgba(255,238,196,.34)'], [0.5, 'rgba(238,206,150,.16)'], [1, 'rgba(238,206,150,0)']]);
        c.fillStyle = gg2; A.ell(c, sx5, sy5, rr5, rr5 * 0.5); c.fill();
        c.fillStyle = 'rgba(0,0,0,.28)';
        A.ell(c, sx5, sy5 + rr5 * 0.08, rr5 * 0.55, rr5 * 0.24); c.fill();
      });
      if (A.spriteAlpha('prop:desert-rock')) {
        [[0.12, 1.46, 0.14], [1.4, 1.52, 0.12]].forEach(function (sp) {
          c.save(); c.globalAlpha = 0.5;
          c.translate(inner.w * sp[0], inner.h * sp[1]);
          var itr = A.sprites['prop:desert-rock'];
          var scr = (inner.h * sp[2]) / itr.dh;
          c.scale(scr, scr); A.sprite(c, 'prop:desert-rock', { h: itr.dh }); c.restore();
        });
      }
    }

    if (id === 'snow') {
      // 얼음 렌즈 · 서리 금
      for (var ic2 = 0; ic2 < 8; ic2++) {
        var ix2 = xL + wU * rng(), iy2 = y0 + H2 * (0.1 + rng() * 0.8);
        var iw2 = inner.w * (0.03 + rng() * 0.06);
        c.save();
        c.fillStyle = 'rgba(206,236,248,.14)';
        A.ell(c, ix2, iy2, iw2, inner.h * (0.006 + rng() * 0.01), rng() * 0.4); c.fill();
        c.strokeStyle = 'rgba(240,252,255,.24)'; c.lineWidth = 1; c.stroke();
        c.restore();
      }
      c.strokeStyle = 'rgba(240,252,255,.16)'; c.lineWidth = 1;
      for (var fr = 0; fr < 14; fr++) {
        var fx2 = xL + wU * rng(), fy2 = y0 + H2 * (0.02 + rng() * 0.3);
        c.beginPath(); c.moveTo(fx2, fy2);
        for (var s2b = 0; s2b < 3; s2b++) {
          fx2 += inner.w * (rng() - 0.5) * 0.025; fy2 += inner.h * rng() * 0.015;
          c.lineTo(fx2, fy2);
        }
        c.stroke();
      }
      if (A.spriteAlpha('prop:ice-block')) {
        [[0.34, 1.66, 0.055], [0.94, 1.52, 0.045]].forEach(function (sp) {
          c.save(); c.globalAlpha = 0.28;
          c.translate(inner.w * sp[0], inner.h * sp[1]);
          var itb = A.sprites['prop:ice-block'];
          var scb = (inner.h * sp[2]) / itb.dh;
          c.scale(scb, scb); A.sprite(c, 'prop:ice-block', { h: itb.dh }); c.restore();
        });
      }
      // 얼음 동굴 — 아치와 고드름
      [[0.26, 1.62, 0.1], [0.78, 1.74, 0.12]].forEach(function (cv3) {
        var ax = inner.w * cv3[0], ay = inner.h * cv3[1], ar = inner.w * cv3[2];
        c.save();
        c.fillStyle = 'rgba(190,226,240,.16)';
        c.beginPath();
        c.moveTo(ax - ar, ay + ar * 0.9);
        c.quadraticCurveTo(ax - ar, ay - ar * 0.5, ax, ay - ar * 0.62);
        c.quadraticCurveTo(ax + ar, ay - ar * 0.5, ax + ar, ay + ar * 0.9);
        c.closePath(); c.fill();
        c.strokeStyle = 'rgba(236,252,255,.3)'; c.lineWidth = 1.2; c.stroke();
        // 고드름
        c.fillStyle = 'rgba(236,252,255,.42)';
        for (var ic3 = -2; ic3 <= 2; ic3++) {
          var ix3 = ax + ic3 * ar * 0.34;
          var il3 = ar * (0.16 + rng() * 0.2);
          c.beginPath();
          c.moveTo(ix3 - ar * 0.05, ay - ar * 0.5);
          c.lineTo(ix3 + ar * 0.05, ay - ar * 0.5);
          c.lineTo(ix3, ay - ar * 0.5 + il3);
          c.closePath(); c.fill();
        }
        c.restore();
      });
      // 얼음 속 반짝임
      for (var sp2 = 0; sp2 < 26; sp2++) {
        if (rng() < 0.5) continue;
        A.sparkle(c, xL + wU * rng(), y0 + H2 * (0.1 + rng() * 0.85), 2 + rng() * 2.5, 'rgba(240,252,255,.9)', 0.3 + rng() * 0.4);
      }
    }
  }

    paintUnderBiome(c, id, xL, xR, y0, y1, rng);

    // 지상 흙 바로 아래 경계
    var rim = A.lin(c, 0, y0 - inner.h * 0.01, 0, y0 + inner.h * 0.12,
      [[0, 'rgba(56,40,24,.5)'], [1, 'rgba(56,40,24,0)']]);
    c.fillStyle = rim; c.fillRect(xL, y0 - inner.h * 0.01, wU, inner.h * 0.13);
  }

  /* ── 지상 층: 수채화 그림을 가로로 이어 붙입니다 ───────────── */
  function paintGround(c, xL, xR, y0, y1) {
    var bgDay = (biome && biome.bg && biome.bg.day) || 'assets/sprites/bg-jar-day.jpg';
    var raw = A.image(bgDay);
    var img = fadedBg(raw);
    if (!img) {
      c.fillStyle = A.lin(c, 0, y0, 0, y1, [[0, '#e9f0df'], [0.5, '#7f9a5e'], [0.78, '#6d5235'], [1, '#2a1e13']]);
      c.fillRect(xL, y0, xR - xL, y1 - y0);
      return;
    }
    // 지상 아래가 뚫려 보이지 않도록 흙 색을 먼저 깔아 둡니다
    c.fillStyle = A.lin(c, 0, y0, 0, y1, [[0, '#eef2df'], [0.55, '#86a063'], [0.78, '#6d5235'], [1, '#3a2a1a']]);
    c.fillRect(xL, y0, xR - xL, y1 - y0);
    var dh = (y1 - y0) * 1.06;
    var dw = dh * img.width / img.height;
    var cx = (xL + xR) / 2;
    var dx = cx - dw / 2;
    // 그림을 조금 내려 그려서 아래쪽(흐려지는 가장자리)이 땅속 위로 겹치게 합니다
    var dropY = (y1 - y0) * 0.07;

    // 가운데 원본
    c.save(); c.globalAlpha = 1;
    c.drawImage(img, dx, y0 - dh * 0.045 + dropY, dw, dh);
    c.restore();

    // 좌우는 거울로 이어 붙입니다 (그림의 흙 경계가 같은 높이에 오도록)
    var yTopDraw = y0 - dh * 0.045 + dropY;
    var leftEdge = dx, rightEdge = dx + dw;
    c.save();
    c.translate(leftEdge, 0); c.scale(-1, 1);
    c.drawImage(img, 0, yTopDraw, dw, dh);
    c.restore();
    c.save();
    c.translate(rightEdge, 0); c.scale(-1, 1);
    c.drawImage(img, -dw, yTopDraw, dw, dh);
    c.restore();
    // 한 번 더 (가장자리까지)
    c.save();
    c.translate(leftEdge - dw, 0); c.scale(-1, 1);
    c.drawImage(img, 0, yTopDraw, dw, dh);
    c.restore();
    c.save();
    c.translate(rightEdge + dw, 0); c.scale(-1, 1);
    c.drawImage(img, -dw, yTopDraw, dw, dh);
    c.restore();

    // 이어 붙인 자리를 안개로 지웁니다
    [[leftEdge, 'l'], [rightEdge, 'r']].forEach(function (e) {
      var ex = e[0];
      var w2 = inner.w * 0.14;
      var gg = A.lin(c, ex - w2, 0, ex + w2, 0,
        [[0, 'rgba(240,244,228,0)'], [0.5, 'rgba(240,244,228,.34)'], [1, 'rgba(240,244,228,0)']]);
      c.fillStyle = gg; c.fillRect(ex - w2, y0, w2 * 2, y1 - y0);
      var gg2 = A.lin(c, ex - w2 * 0.6, 0, ex + w2 * 0.6, 0,
        [[0, 'rgba(120,132,96,0)'], [0.5, 'rgba(230,236,214,.3)'], [1, 'rgba(120,132,96,0)']]);
      c.fillStyle = gg2; c.fillRect(ex - w2 * 0.6, y0 + (y1 - y0) * 0.3, w2 * 1.2, (y1 - y0) * 0.6);
    });
    // 그림 위쪽(하늘)을 하늘 층과 잇습니다
    var seam = A.lin(c, 0, y0 - inner.h * 0.07, 0, y0 + inner.h * 0.09,
      [[0, 'rgba(238,243,226,0)'], [0.42, 'rgba(238,243,226,.26)'], [1, 'rgba(238,243,226,0)']]);
    c.fillStyle = seam; c.fillRect(xL, y0 - inner.h * 0.07, xR - xL, inner.h * 0.16);
    // 그림 아래쪽(흙)을 땅속과 잇습니다
    var edge = A.lin(c, 0, y1 - inner.h * 0.14, 0, y1 + inner.h * 0.1,
      [[0, 'rgba(48,34,20,0)'], [0.4, 'rgba(44,31,19,.26)'], [0.62, 'rgba(44,31,19,.3)'], [1, 'rgba(44,31,19,0)']]);
    c.fillStyle = edge; c.fillRect(xL, y1 - inner.h * 0.14, xR - xL, inner.h * 0.24);
  }

  function ensureBG() {
    var rKey = Math.round(W) + 'x' + Math.round(H);
    if (!roomCv || roomKey !== rKey) buildRoom();
    var moodQ = Math.round(bgMood() * 4) / 4;
    var bday = (biome && biome.bg && biome.bg.day) || 'assets/sprites/bg-jar-day.jpg';
    var ready = A.image(bday) ? 'i' : '-';
    var wKey = rKey + ':' + moodQ + ':' + ready + ':' + biomeId() + ':' + Math.round(jar.w);
    if (!worldCv || worldKey !== wKey) { buildWorld(); worldKey = wKey; }
  }

  /* 카메라 — 세계를 비추는 창. 1배율에서 한 층이 화면에 꽉 찹니다. */
  function applyCamera(c) {
    c.translate(inner.x + inner.w * 0.5 - cam.cx * inner.w * cam.z,
      inner.y + inner.h * 0.5 - cam.cy * inner.h * cam.z);
    c.scale(cam.z, cam.z);
  }

  /* 병 종류별 위쪽 모양: 숲=코르크 · 연못=열린 아가리 · 사막=놋쇠 뚜껑 · 설원=철제 틀 */
  function drawJarTop(c) {
    var style = jarStyle();
    var lidX = jar.x + jar.w * 0.028, lidW = jar.w * 0.944;
    var lidY = jar.y - jar.lidH * 0.10, lidH = jar.lidH * 1.18;
    var lidR = Math.min(12, lidH * 0.42);
    if (style === 'bowl') {
      // 뚜껑 없이 열린 유리 아가리
      c.save();
      var rimY = jar.y + jar.lidH * 0.55;
      c.strokeStyle = 'rgba(228,246,244,.55)'; c.lineWidth = 3;
      c.beginPath(); c.ellipse(jar.x + jar.w / 2, rimY, jar.w * 0.455, jar.lidH * 0.6, 0, 0, Math.PI * 2); c.stroke();
      c.strokeStyle = 'rgba(255,255,255,.28)'; c.lineWidth = 1.2;
      c.beginPath(); c.ellipse(jar.x + jar.w / 2, rimY - 2, jar.w * 0.44, jar.lidH * 0.5, 0, 0, Math.PI * 2); c.stroke();
      c.fillStyle = 'rgba(198,232,230,.14)';
      c.beginPath(); c.ellipse(jar.x + jar.w / 2, rimY, jar.w * 0.45, jar.lidH * 0.55, 0, 0, Math.PI * 2); c.fill();
      c.restore();
      return;
    }
    if (style === 'hex') {
      // 놋쇠 뚜껑 + 육각 모서리 기둥
      c.save();
      var capH = Math.max(9, jar.lidH * 1.1);
      var g1 = A.lin(c, 0, lidY, 0, lidY + capH, [[0, '#e6c98a'], [0.45, '#b9924f'], [1, '#7a5c2c']]);
      c.fillStyle = g1;
      A.rr(c, lidX + jar.w * 0.06, lidY, lidW - jar.w * 0.12, capH, 4); c.fill();
      c.strokeStyle = 'rgba(84,58,20,.55)'; c.lineWidth = 1.2; c.stroke();
      c.fillStyle = 'rgba(255,244,214,.35)';
      A.rr(c, lidX + jar.w * 0.10, lidY + 2, lidW - jar.w * 0.20, capH * 0.22, 2); c.fill();
      // 뚜껑에 붙은 작은 손잡이
      c.strokeStyle = 'rgba(122,92,44,.9)'; c.lineWidth = 2.2; c.lineCap = 'round';
      var hx = jar.x + jar.w / 2, hy = lidY + 1;
      c.beginPath();
      c.moveTo(hx - jar.w * 0.035, hy);
      c.quadraticCurveTo(hx, hy - capH * 0.85, hx + jar.w * 0.035, hy);
      c.stroke();
      c.restore();
      return;
    }
    var metal = style === 'case';
    if (metal) {
      // 유리온실 철제 틀
      c.save();
      var topH = Math.max(10, jar.lidH * 1.0);
      var mg = A.lin(c, 0, lidY, 0, lidY + topH, [[0, '#cdd8dc'], [0.5, '#93a3a8'], [1, '#5e6b70']]);
      c.fillStyle = mg;
      A.rr(c, lidX + jar.w * 0.05, lidY, lidW - jar.w * 0.10, topH, 3); c.fill();
      c.strokeStyle = 'rgba(44,52,56,.5)'; c.lineWidth = 1.1; c.stroke();
      // 기둥
      c.strokeStyle = 'rgba(96,110,116,.75)'; c.lineWidth = 2;
      [0.05, 0.95].forEach(function (fx) {
        c.beginPath(); c.moveTo(jar.x + jar.w * fx, lidY + topH * 0.6); c.lineTo(jar.x + jar.w * fx, jar.y + jar.h - 4); c.stroke();
      });
      // 위에 앉은 눈
      c.fillStyle = 'rgba(248,252,255,.95)';
      A.ell(c, jar.x + jar.w * 0.5, lidY, jar.w * 0.26, topH * 0.42); c.fill();
      c.fillStyle = 'rgba(226,238,246,.9)';
      A.ell(c, jar.x + jar.w * 0.66, lidY + 1, jar.w * 0.15, topH * 0.3); c.fill();
      c.restore();
      return;
    }
    // 숲: 코르크 뚜껑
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

  /* ── 기본 식물 ─────────────────────────────────────────── */
  var baseFlora = [];
  var BIOME_FLORA = {
    forest: ['grass', 'grass', 'moss', 'grass', 'clover', 'fern', 'moss', 'mushroom', 'grass', 'clover'],
    pond: ['grass', 'reed', 'moss', 'grass', 'reed', 'clover', 'grass', 'moss', 'reed', 'grass'],
    desert: ['tuft', 'tuft', 'stone', 'tuft', 'tuft', 'stone', 'tuft', 'tuft', 'stone', 'tuft'],
    snow: ['tufsnow', 'snowmound', 'fern', 'tufsnow', 'tufsnow', 'snowmound', 'fern', 'tufsnow', 'tufsnow', 'snowmound']
  };
  function buildBaseFlora() {
    var rng = mulberry32(20261208);
    var id = (biome && biome.id) || 'forest';
    var kinds = BIOME_FLORA[id] || BIOME_FLORA.forest;
    baseFlora = [];
    for (var i = 0; i < 26; i++) {
      baseFlora.push({
        x: 0.035 + rng() * 0.93,
        y: 0.635 + rng() * 0.13,
        s: 0.9 + rng() * 0.9,
        kind: kinds[Math.floor(rng() * kinds.length)],
        phase: rng() * TAU,
        tint: rng()
      });
    }
    // 앞쪽 큰 풀
    baseFlora.push({ x: 0.075, y: 0.78, s: 1.35, kind: kinds[0], phase: 1.2, tint: 0.6 });
    baseFlora.push({ x: 0.93, y: 0.79, s: 1.25, kind: kinds[1], phase: 2.4, tint: 0.3 });
    [{ x: 0.245, y: 0.712, s: 2.1, p: 0.4 }, { x: 0.575, y: 0.722, s: 1.8, p: 1.8 }, { x: 0.79, y: 0.716, s: 1.6, p: 3.1 }, { x: 0.405, y: 0.726, s: 1.3, p: 2.2 }].forEach(function (m) {
      baseFlora.push({ x: m.x, y: m.y, s: m.s, kind: id === 'desert' ? 'stone' : (id === 'snow' ? 'snowmound' : 'moss'), phase: m.p, tint: 0.5 });
    });
    if (id !== 'desert') {
      [{ x: 0.30, y: 0.70 }, { x: 0.66, y: 0.705 }, { x: 0.87, y: 0.715 }].forEach(function (fl, i) {
        baseFlora.push({ x: fl.x, y: fl.y, s: 0.7, kind: id === 'snow' ? 'tufsnow' : 'flower', phase: i * 1.4, tint: 0.5 });
      });
    }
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
    var wasRain = weather === 'rain';
    prevWeather = weather; weather = w; weatherMix = animate === false ? 1 : 0;
    if (wasRain && w !== 'rain') {
      lastRainAt = time;
      // 비가 그치고 해가 나면 무지개가 걸립니다
      if (w === 'sun' && !isNightLook()) triggerEvent('rainbow', true);
    }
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
      anim: (zone === 'air' || zone === 'sky') ? 'fly'
        : ((zone === 'water' || zone === 'deepwater') ? 'swim' : (zone === 'canopy' ? 'perch' : 'idle')),
      animT: rand(1, 3), hidden: hidden, reveal: hidden ? 0 : 1,
      alpha: hidden ? 0.14 : 1, life: rand(50, 82) * (opts && opts.stayLong ? 1.4 : 1),
      age: 0, nextBlink: rand(2, 6), blink: false, blinkT: 0,
      eatDrop: null, eatT: 0, affinity: (opts && opts.affinity) || 0,
      leaving: 0, heart: 0, startle: 0, pet: 0,
      dirHold: 0, eatSpot: null,
      perch: null, perchT: 0, meet: 0, meetWith: null, mood: null, meetCd: rand(0.6, 3), sayCd: rand(1, 5),
      variant: (opts && opts.variant) || null, ambient: !!(opts && opts.ambient),
      rush: 0, win: 0, rippleT: rand(0.2, 1)
    };
    var fl = floorOf();
    if (zone === 'water') {
      c.x = (fl.wx0 + fl.wx1) / 2 + rand(-0.09, 0.09);
      c.y = (fl.wy0 + fl.wy1) / 2 + rand(-0.016, 0.016);
      c.tx = c.x; c.ty = c.y;
    } else if (zone === 'sky') {
      c.x = rand(WORLD.x0 + 0.16, WORLD.x1 - 0.16); c.y = rand(-0.86, 0.3);
      c.tx = rand(WORLD.x0 + 0.16, WORLD.x1 - 0.16); c.ty = rand(-0.8, 0.34);
      c.anim = 'fly';
    } else if (zone === 'canopy') {
      var cpp = canopyPerch();
      c.x = cpp.x; c.y = cpp.y; c.tx = cpp.x; c.ty = cpp.y; c.anim = 'perch'; c.perchT = rand(3, 7);
    } else if (zone === 'under') {
      c.x = rand(WORLD.x0 + 0.16, WORLD.x1 - 0.16); c.y = rand(1.12, 1.84);
      c.tx = c.x; c.ty = c.y; c.anim = 'walk';
    } else if (zone === 'deepwater') {
      c.x = rand(WORLD.x0 + 0.34, WORLD.x1 - 0.34); c.y = rand(1.36, 1.84);
      c.tx = c.x; c.ty = c.y; c.anim = 'swim';
    } else if (zone === 'air') {
      // 지금 보고 있는 층 가까이에서 날아옵니다 (하늘 층까지 오르내립니다)
      var ay0 = clamp(cam.cy - 0.45, -0.6, 0.5);
      var ay1 = clamp(cam.cy + 0.4, -0.5, 0.55);
      c.x = clamp(cam.cx + rand(-0.4, 0.4), WORLD.x0 + 0.18, WORLD.x1 - 0.18);
      c.y = rand(ay0, ay1);
      c.tx = clamp(c.x + rand(-0.3, 0.3), WORLD.x0 + 0.18, WORLD.x1 - 0.18); c.ty = rand(ay0, ay1);
    } else if (zone === 'branch') {
      var bp = slotPos('branch');
      c.x = bp.x; c.y = bp.y;
      c.tx = c.x; c.ty = c.y;
    } else if (zone === 'wall') {
      c.x = rand(0.25, 0.75); c.y = rand(0.4, 0.62);
      c.tx = c.x; c.ty = c.y;
    } else {
      var tries = 0;
      do {
        c.x = rand(WORLD.x0 + 0.16, WORLD.x1 - 0.16);
        tries++;
      } while (tries < 12 && creatures.some(function (o) {
        return o.sp.art.zone === zone && Math.abs(o.x - c.x) < 0.12;
      }));
      c.y = fl.gy0 + 0.014 + rand(0, 0.05);
      c.tx = c.x; c.ty = c.y;
    }
    // 숨은 손님은 지금 보는 화면 안에 숨습니다 (찾을 수 있도록)
    if (hidden) {
      var zrH = zoneRect(zone);
      c.x = clamp(cam.cx + rand(-0.3, 0.3), Math.max(zrH.x0, 0.06), Math.min(zrH.x1, 0.94));
      c.y = clamp(cam.cy + rand(-0.24, 0.24), zrH.y0, zrH.y1);
      if (zone === 'ground') { var flH = floorOf(); c.y = clamp(c.y, flH.gy0, flH.gy1); }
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
    var fl = floorOf();
    if (c.sp.art.zone === 'ground') ny = clamp(c.y, fl.gy0 - 0.008, fl.gy1 + 0.028);
    return { x: inner.x + inner.w * c.x, y: inner.y + inner.h * ny };
  }

  /* 걸음 속도 (초당 병 안 비율). 먹이에 다가갈 때와 그냥 거닐 때 함께 씁니다. */
  function moveSpeed(c) {
    var base = baseSpeed(c);
    // 먹이가 떨어지면 달려갑니다 (먹이 쟁탈전)
    return c.rush > 0 ? base * 1.8 : base;
  }
  function baseSpeed(c) {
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
    var fl = floorOf();
    if (zone === 'ground') {
      if (d.y < 0.60 || d.y > 0.965) return null;
      return { x: clamp(d.x, WORLD.x0 + 0.1, WORLD.x1 - 0.1), y: clamp(d.y, fl.gy0, fl.gy1) };
    }
    if (zone === 'water') {
      if (d.x < fl.wx0 - 0.06 || d.x > 0.97 || d.y < 0.78 || d.y > 0.965) return null;
      return { x: clamp(d.x, fl.wx0, fl.wx1), y: clamp(d.y, fl.wy0, fl.wy1) };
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
    // 먹이를 본 생물들이 달려듭니다 (먹이 쟁탈전)
    creatures.forEach(function (c) {
      var z = c.sp.art.zone;
      if (z !== 'ground' && z !== 'water') return;
      if (Math.hypot(c.x - nx, c.y - ny) < 0.5) c.rush = 2.4;
    });
  }

  function addGift(gift, nx, ny) {
    gifts.push({ gift: gift, x: clamp(nx, 0.08, 0.9), y: clamp(ny, 0.78, 0.9), age: 0, collected: false, t: rand(0, 4) });
    if (gifts.length > 5) gifts.shift();
  }

  function spawnDew() {
    if (dews.length >= 4) return;
    var x = rand(WORLD.x0 + 0.12, WORLD.x1 - 0.12), y = rand(-0.55, 0.92);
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
  var onomas = [];

  /* 의성어 — 생물 위에 손글씨처럼 떠오릅니다 */
  function sayOnoma(c, text, big) {
    if (!c || !text) return;
    var sc = c.sp.art.s || 1;
    onomas.push({
      x: c.x + rand(-0.012, 0.012), y: c.y - (c.sp.art.zone === 'under' || c.sp.art.zone === 'deepwater' ? 0.03 : 0.05),
      text: text, age: 0, life: big ? 2.8 : 2.1, rot: rand(-0.18, 0.18), s: unit() * sc
    });
    if (onomas.length > 8) onomas.shift();
  }
  function drawOnomas() {
    onomas.forEach(function (o) {
      var k = o.age / o.life;
      var a = Math.min(1, o.age * 4) * (1 - k);
      var p = px(o.x, o.y - k * 0.06);
      ctx.save();
      ctx.globalAlpha = Math.max(0, a) * 0.95;
      ctx.translate(p.x, p.y);
      ctx.rotate(o.rot * 0.5);
      ctx.textAlign = 'center';
      ctx.font = 'italic 600 ' + Math.round(o.s * 12.5) + 'px "Nanum Myeongjo", Georgia, serif';
      ctx.lineWidth = Math.max(2, o.s * 2.6);
      ctx.strokeStyle = 'rgba(252,248,236,.72)';
      ctx.strokeText(o.text, 0, 0);
      ctx.fillStyle = 'rgba(58,66,52,.92)';
      ctx.fillText(o.text, 0, 0);
      ctx.restore();
    });
  }

  /* 아기 → 어른: 만난 횟수와 먹이로 조금씩 자랍니다 */
  function growthScale(id) {
    var st = getState();
    if (!st) return 1;
    var n = ((st.counts && st.counts[id]) || 0) + Math.min(3, Math.floor(((st.fed && st.fed[id]) || 0) / 2));
    if (n < 3) return 0.66;
    if (n < 6) return 0.84;
    return 1;
  }

  function sprayAt(nx, ny) {
    var p = px(nx, ny);
    for (var i = 0; i < 14; i++) {
      var a = rand(-Math.PI, 0);
      puffs.push({ x: p.x, y: p.y, vx: Math.cos(a) * rand(20, 80), vy: Math.sin(a) * rand(10, 50), life: rand(0.5, 1.1), age: 0, r: rand(1, 3), tint: 'rgba(210,235,240,.55)' });
    }
    ripples.push({ x: p.x, y: p.y, age: 0, life: 0.6, max: 34, color: 'rgba(220,240,245,' });
  }

  /* ── 입력 ─────────────────────────────────────────────── */
  function screenToWorld(x, y) {
    return {
      x: cam.cx + (x - inner.x - inner.w * 0.5) / (inner.w * cam.z),
      y: cam.cy + (y - inner.y - inner.h * 0.5) / (inner.h * cam.z)
    };
  }

  var pan = { active: false, sx: 0, sy: 0, x: 0, y: 0, moved: false };
  var pointers = {};
  var pinch0 = 0, pinchZ = 1;

  function bind() {
    canvas.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId);
      var r = canvas.getBoundingClientRect();
      var x = e.clientX - r.left, y = e.clientY - r.top;
      pointer.down = true; pointer.x = x; pointer.y = y; pointer.active = true; pointer.last = performance.now();
      if (hooks.onGesture) hooks.onGesture();
      pointers[e.pointerId] = { x: x, y: y };
      var ids = Object.keys(pointers);
      if (ids.length >= 2) {
        // 두 손가락 — 집어서 확대·축소
        pan.active = false; drag = null;
        var a = pointers[ids[0]], b = pointers[ids[1]];
        pinch0 = Math.hypot(a.x - b.x, a.y - b.y) || 1; pinchZ = camGoal.z;
        return;
      }
      pan.active = true; pan.moved = false; pan.sx = x; pan.sy = y; pan.x = x; pan.y = y;
      if (tool === 'light') { beam.on = true; beam.x = x; beam.y = y; return; }
      if (build) {
        var st0 = getState();
        for (var i = 0; i < D.SLOTS.length; i++) {
          var sid = D.SLOTS[i].id;
          var sp2 = slotPos(sid);
          var pt = px(sp2.x, sp2.y);
          if (dist(x, y, pt.x - 0, pt.y - 12 * propScale()) > 30 * propScale() * cam.z + 10) continue;
          if (st0 && st0.slots[sid]) {
            drag = { slot: sid, x: sp2.x, y: sp2.y, sx: x, sy: y, moved: false };
            pan.active = false;
            return;
          }
          pan.active = false;
          if (hooks.onSlot) hooks.onSlot(sid);
          return;
        }
        for (var j = 0; j < D.SLOTS.length; j++) {
          var sid2 = D.SLOTS[j].id;
          if (!st0 || !st0.slots[sid2]) continue;
          var sp3 = slotPos(sid2);
          var pt2 = px(sp3.x, sp3.y);
          if (dist(x, y, pt2.x, pt2.y - 14 * propScale()) < 46 * propScale() * cam.z) {
            drag = { slot: sid2, x: sp3.x, y: sp3.y, sx: x, sy: y, moved: false };
            pan.active = false;
            return;
          }
        }
      }
    }, { passive: false });

    canvas.addEventListener('pointermove', function (e) {
      var r = canvas.getBoundingClientRect();
      var x = e.clientX - r.left, y = e.clientY - r.top;
      pointer.x = x; pointer.y = y; pointer.active = true; pointer.last = performance.now();
      if (pointers[e.pointerId]) { pointers[e.pointerId].x = x; pointers[e.pointerId].y = y; }
      var ids = Object.keys(pointers);
      if (ids.length >= 2) {
        var a = pointers[ids[0]], b = pointers[ids[1]];
        var d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
        if (pinch0 > 4) {
          camGoal.z = clamp(pinchZ * (d / pinch0), 0.14, 2.4);
          clampGoal();
        }
        return;
      }
      if (drag) {
        var w0 = screenToWorld(x, y);
        var nx0 = clamp(w0.x, 0.06, 0.94);
        var ny0 = clamp(w0.y, 0.24, 0.93);
        var st1 = getState();
        if (st1 && root.TEngine && root.TEngine.moveRange) {
          var rg = root.TEngine.moveRange(st1, drag.slot);
          nx0 = clamp(nx0, rg.x[0], rg.x[1]);
          ny0 = clamp(ny0, rg.y[0], rg.y[1]);
        }
        if (Math.hypot(x - drag.sx, y - drag.sy) > 4) drag.moved = true;
        drag.x = nx0; drag.y = ny0;
        return;
      }
      if (pan.active && pointer.down) {
        var dxy = Math.hypot(x - pan.sx, y - pan.sy);
        if (!pan.moved && dxy > 8) pan.moved = true;   // 8px 넘게 끌어야 카메라가 움직입니다
        if (pan.moved) {
          panByPx(x - pan.x, y - pan.y);
          pan.x = x; pan.y = y;
          return;
        }
      }
      if (tool === 'light' && pointer.down) { beam.on = true; beam.x = x; beam.y = y; }
      if (tool === 'spray' && pointer.down) {
        var now = performance.now();
        if (!pointer.sprayT || now - pointer.sprayT > 140) {
          pointer.sprayT = now;
          var wp2 = screenToWorld(x, y);
          sprayAt(wp2.x, wp2.y);
          if (hooks.onSpray) hooks.onSpray(wp2.x, wp2.y);
        }
      }
    });

    window.addEventListener('pointerup', function (e) {
      pointer.down = false;
      beam.on = false;
      beam.holdT = 0; beam.holdId = null;
      delete pointers[e.pointerId];
      var ids = Object.keys(pointers);
      if (ids.length < 2) { pinch0 = 0; }
      if (drag) {
        var d = drag; drag = null;
        if (d.moved && hooks.onMoveProp) hooks.onMoveProp(d.slot, d.x, d.y);
        pan.active = false;
        return;
      }
      if (pan.active && !pan.moved) {
        var r = canvas.getBoundingClientRect();
        var x = (e.clientX == null ? pan.sx : e.clientX - r.left);
        var y = (e.clientY == null ? pan.sy : e.clientY - r.top);
        handleTap(x, y);
      }
      pan.active = false; pan.moved = false;
    });
    window.addEventListener('pointercancel', function (e) {
      pointer.down = false; beam.on = false; drag = null; pan.active = false;
      delete pointers[e.pointerId];
    });
    canvas.addEventListener('wheel', function (e) {
      e.preventDefault();
      zoomBy(Math.exp(-e.deltaY * 0.0016));
    }, { passive: false });
    canvas.addEventListener('dblclick', function (e) {
      e.preventDefault();
      if (camGoal.z > 0.98) zoomBy(1.9); else resetZoom();
    });
  }

  function handleTap(x, y) {
    if (x < 0 || y < 0 || x > W || y > H) return;
    var wpt = screenToWorld(x, y);
    var nx = clamp(wpt.x, WORLD.x0 + 0.06, WORLD.x1 - 0.06);
    var ny = clamp(wpt.y, WORLD.y0 + 0.06, WORLD.y1 - 0.06);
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
    updateEvents(dt);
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
      if (c.rush > 0) c.rush -= dt;
      if (c.win > 0) c.win -= dt;
      if (c.meet > 0) { c.meet -= dt; if (c.meet <= 0) { c.meetWith = null; c.mood = null; } }
      if (c.meetCd > 0) c.meetCd -= dt;
      if (c.sayCd > 0) c.sayCd -= dt;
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

      // 손님이 자리를 잡고 조금 지나면 '찾아왔다'고 알립니다
      if (!c.arrived && !c.ambient && !c.hidden && c.age > 5.5) {
        c.arrived = true;
        if (hooks.onArrive) hooks.onArrive(c);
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
          c.eatDrop = dr; c.eatSpot = spot; c.eatT = 0; c.anim = 'walk'; c.won = 0;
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
            // 마지막 한 입을 먹은 생물이 승자 — 기뻐합니다
            if (c.eatDrop && (c.eatDrop.bites || 0) <= 0 && !c.won) {
              c.won = 1; c.win = 2.2; c.heart = 1.4;
              if (hooks.onWin) hooks.onWin(c, c.eatDrop);
            }
          }
        }
        continue;
      }

      var zone = c.sp.art.zone;

      // 소품 위로 기어올라 쉬기 (지상 생물)
      if (zone === 'ground' && c.perch) {
        var cpx = c.perch.x, cpy = c.perch.y;
        var cdx = cpx - c.x, cdy = cpy - c.y;
        var cdd = Math.hypot(cdx, cdy);
        if (cdd > 0.006) {
          c.anim = 'walk';
          var csp = moveSpeed(c) * 0.62;
          var cst = Math.min(cdd, csp * dt);
          if (cst > 0) { c.x += cdx / cdd * cst; c.y += cdy / cdd * cst; }
          setDir(c, cdx);
        } else {
          c.anim = 'perch';
          c.perchT -= dt;
          if (c.perchT <= 0) { c.perch = null; c.anim = 'idle'; c.animT = rand(0.8, 2.4); }
        }
        continue;
      }
      c.animT -= dt;
      if (c.animT <= 0) {
        c.animT = (zone === 'under' || zone === 'deepwater' || zone === 'sky' || zone === 'canopy')
          ? rand(1.1, 2.8) : rand(1.6, 4.6);
        if (zone === 'sky' || zone === 'air') {
          // 날개 달린 손님은 가지·바위·수련 위에 내려앉아 편하게 쉽니다
          var pch = (zone === 'air' && Math.random() < 0.55) ? pickPerch(c) : null;
          if (pch) { c.perch = pch; c.anim = 'fly'; c.tx = pch.x; c.ty = pch.y; }
          else {
            var zr = zoneRect(zone);
            c.perch = null;
            c.anim = Math.random() < 0.82 ? 'fly' : 'hover';
            c.tx = rand(zr.x0 + 0.05, zr.x1 - 0.05); c.ty = rand(zr.y0 + 0.06, zr.y1 - 0.06);
          }
        } else if (zone === 'canopy') {
          c.anim = Math.random() < 0.55 ? 'perch' : 'preen';
          c.perchT = rand(2.4, 5.4);
        } else if (zone === 'under') {
          var zu = zoneRect('under');
          var rr2 = Math.random();
          c.anim = rr2 < 0.72 ? 'walk' : (rr2 < 0.9 ? 'eat' : 'idle');
          c.tx = clamp(c.x + rand(-0.4, 0.4), zu.x0 + 0.04, zu.x1 - 0.04);
          c.ty = clamp(c.y + rand(-0.18, 0.18), zu.y0 + 0.04, zu.y1 - 0.04);
        } else if (zone === 'deepwater') {
          var zw = zoneRect('deepwater');
          c.anim = Math.random() < 0.78 ? 'swim' : 'hover';
          c.tx = clamp(c.x + rand(-0.24, 0.24), zw.x0 + 0.04, zw.x1 - 0.04);
          c.ty = clamp(c.y + rand(-0.08, 0.08), zw.y0 + 0.03, zw.y1 - 0.03);
        } else if (zone === 'water') {
          c.anim = Math.random() < 0.75 ? 'swim' : 'hover';
          c.tx = c.x + rand(-0.12, 0.12); c.ty = c.y + rand(-0.03, 0.03);
        } else if (zone === 'branch' || zone === 'wall') {
          c.anim = Math.random() < 0.35 ? 'preen' : 'idle';
        } else {
          var r = Math.random();
          var climbSpot = r > 0.88 ? pickPerch(c, true) : null;
          if (climbSpot) {
            c.perch = climbSpot; c.perchT = rand(2.5, 5.5); c.anim = 'walk';
          } else {
            if (r < 0.3) c.anim = 'walk';
            else if (r < 0.42) c.anim = 'nap';
            else if (r < 0.5) c.anim = 'stretch';
            else c.anim = 'idle';
            if (c.anim !== 'idle' && c.sayCd <= 0 && hooks.onMoment) {
              c.sayCd = rand(6, 14);
              if (c.anim === 'nap') hooks.onMoment(c, 'nap');
              else if (c.anim === 'stretch') hooks.onMoment(c, 'stretch');
            }
            if (c.anim === 'walk') c.tx = clamp(c.x + rand(-0.16, 0.16), 0.1, 0.9);
          }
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
          c.x = tx;
          if (!(zone === 'under' && c.ty != null && Math.abs(c.ty - c.y) > ARRIVE)) c.anim = 'idle';
        }
        if (zone === 'under' && c.ty != null) {
          var tdy = c.ty - c.y;
          if (Math.abs(tdy) > ARRIVE * 0.6) c.y += Math.sign(tdy) * Math.min(Math.abs(tdy), moveSpeed(c) * 0.34 * dt);
        }
      } else if (c.anim === 'fly' || c.anim === 'swim') {
        var speed = c.anim === 'fly' ? 0.06 : 0.045;
        c.x += (c.tx - c.x) * Math.min(1, dt * speed * 2);
        c.y += (c.ty - c.y) * Math.min(1, dt * speed * 2);
        if (Math.abs(c.tx - c.x) > 0.02) setDir(c, c.tx - c.x);
        if (Math.abs(c.tx - c.x) < 0.006 && Math.abs(c.ty - c.y) < 0.006) { c.x = c.tx; c.y = c.ty; }
        // 앉을 자리에 닿으면 날개를 접고 쉽니다
        if (c.perch && Math.abs(c.tx - c.x) < 0.014 && Math.abs(c.ty - c.y) < 0.014) {
          c.x = c.tx; c.y = c.ty;
          c.anim = 'perch'; c.perchT = rand(2.6, 5.6);
        } else if (!c.perch && Math.abs(c.tx - c.x) < 0.02 && Math.abs(c.ty - c.y) < 0.02 && Math.random() < 0.01) {
          c.tx = rand(0.2, 0.8); c.ty = zone === 'air' ? rand(0.2, 0.55) : c.y;
        }
        if ((zone === 'air' || zone === 'sky') && !c.perch) {
          var zr2 = zoneRect(zone);
          c.y = clamp(c.y, zr2.y0 + 0.02, zr2.y1);
        }
        if (zone === 'deepwater') {
          var zw2 = zoneRect('deepwater');
          c.y = clamp(c.y, zw2.y0, zw2.y1);
          c.x = clamp(c.x, zw2.x0, zw2.x1);
        }
        if (zone === 'water') {
          var fl2 = floorOf();
          c.y = clamp(c.y, fl2.wy0 - 0.002, fl2.wy1);
          c.x = clamp(c.x, fl2.wx0 - 0.02, fl2.wx1);
        }
      } else if (c.anim === 'perch') {
        c.perchT -= dt;
        if (c.perchT <= 0) {
          c.perch = null;
          if (zone === 'air') {
            c.anim = 'fly'; c.animT = rand(1.4, 3);
            c.tx = rand(0.2, 0.8); c.ty = rand(0.22, 0.55);
          } else { c.anim = 'idle'; c.animT = rand(1, 3); }
        }
      }

      // 물속 생물이 움직이면 잔물결이 생깁니다
      if (zone === 'water' || zone === 'deepwater') {
        c.rippleT -= dt;
        if (c.rippleT <= 0 && (c.anim === 'swim' || c.anim === 'fly' || c.anim === 'eat')) {
          c.rippleT = rand(0.5, 1.2);
          if (hooks.onMoment && Math.random() < 0.12) hooks.onMoment(c, 'swim');
          var wp = creaturePos(c);
          ripples.push({ x: wp.x, y: wp.y + 1, age: 0, life: 0.85, max: 13 * unit(), color: 'rgba(214,242,246,' });
        }
      }

      // 먹이를 먹고 난 뒤에는 원래 걷던 자리로 천천히 돌아옵니다
      var fl3 = floorOf();
      if (zone === 'ground' && !c.perch && Math.abs(c.y - clamp(c.y, fl3.gy0 + 0.014, fl3.gy1 - 0.02)) > 0.001) {
        c.y += (clamp(c.y, fl3.gy0 + 0.014, fl3.gy1 - 0.02) - c.y) * Math.min(1, dt * 1.6);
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
      var zc = zoneRect(zone);
      c.x = clamp(c.x, Math.max(0.02, zc.x0), Math.min(0.98, zc.x1));
    }

    // 생물끼리 마주치면 서로 보고 반응합니다
    meetTick(dt);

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
    for (var on = onomas.length - 1; on >= 0; on--) {
      onomas[on].age += dt;
      if (onomas[on].age > onomas[on].life) onomas.splice(on, 1);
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

  /* ── 앉을 자리 찾기 ────────────────────────────────────
   * 공중 생물은 병 안에 놓인 가지·바위·수련 위에 내려앉고,
   * 지상 생물은 바위·돌 소품 꼭대기에 올라갑니다.
   */
  function perchCandidates(ground) {
    var st = getState();
    var out = [];
    if (st && st.slots) {
      D.SLOTS.forEach(function (slot) {
        var id = st.slots[slot.id];
        if (!id) return;
        var it = ITEM[id];
        var tags = (it && it.tags) || [];
        if (ground && !(tags.indexOf('stone') >= 0 || tags.indexOf('hide') >= 0 || slot.id === 'rock')) return;
        var p = slotPos(slot.id);
        var lift = slot.id === 'branch' ? 0.004 : (slot.id === 'water' ? 0.008 : 0.03);
        if (ground) lift = 0.045;
        out.push({ x: p.x + rand(-0.012, 0.012), y: p.y - lift, kind: slot.id, ground: !!ground });
      });
    }
    if (!out.length) {
      var rock = slotPos('rock');
      out.push({ x: rock.x, y: ground ? rock.y - 0.045 : rock.y - 0.03, kind: 'rock', ground: !!ground });
    }
    return out;
  }

  function pickPerch(c, ground) {
    var list = perchCandidates(ground);
    if (!list.length) return null;
    return pick(list);
  }

  /* ── 생물 사이의 만남 ────────────────────────────────── */
  function meetTick(dt) {
    for (var i = 0; i < creatures.length; i++) {
      var a = creatures[i];
      if (a.hidden || a.eatDrop || a.leaving || a.meet > 0 || a.meetCd > 0) continue;
      for (var j = i + 1; j < creatures.length; j++) {
        var b = creatures[j];
        if (b.hidden || b.eatDrop || b.leaving || b.meet > 0 || b.meetCd > 0) continue;
        if (a.sp.art.zone !== b.sp.art.zone) continue;
        if (Math.hypot(a.x - b.x, a.y - b.y) > 0.115) continue;
        var kind;
        if (a.sp.kind === b.sp.kind) kind = Math.random() < 0.55 ? 'heart' : 'note';
        else if (a.sp.grade === 'legend' || b.sp.grade === 'legend') kind = Math.random() < 0.5 ? 'wary' : 'greet';
        else kind = pick(['heart', 'note', 'greet', 'wary']);
        a.meet = 2.6; b.meet = 2.6;
        a.meetWith = b; b.meetWith = a;
        a.mood = kind; b.mood = kind;
        a.meetCd = rand(15, 28); b.meetCd = a.meetCd;
        a.dir = b.x >= a.x ? 1 : -1;
        b.dir = a.x >= b.x ? 1 : -1;
        if (a.anim !== 'eat') a.anim = 'idle';
        if (b.anim !== 'eat') b.anim = 'idle';
        if (hooks.onMeet) hooks.onMeet(a, b, kind);
        break;
      }
    }
  }

  /* ── 돌발 자연 이벤트 ────────────────────────────────── */
  function updateEvents(dt) {
    if (ev.rainbow > 0) ev.rainbow = Math.max(0, ev.rainbow - dt);
    if (ev.aurora > 0) ev.aurora = Math.max(0, ev.aurora - dt);
    if (ev.swarm > 0) {
      ev.swarm = Math.max(0, ev.swarm - dt);
      ev.swarmDots.forEach(function (d) {
        d.ph += dt * d.sp;
        d.x += Math.sin(d.ph * 1.7) * dt * 0.02;
        d.y += Math.cos(d.ph * 1.3) * dt * 0.014;
        if (d.x < 0.12) d.x = 0.12; if (d.x > 0.9) d.x = 0.9;
        if (d.y < 0.24) d.y = 0.24; if (d.y > 0.66) d.y = 0.66;
      });
    }
    ev.next -= dt;
    if (ev.next <= 0) {
      ev.next = rand(34, 68);
      pickNaturalEvent();
    }
  }

  function pickNaturalEvent() {
    var night = weather === 'night' || isNightLook();
    var id = (biome && biome.id) || 'forest';
    var opts = [];
    if (id === 'snow' && night) opts.push('aurora');
    if (night && id !== 'desert') opts.push('swarm');
    if (weather === 'sun' && time - lastRainAt < 30) opts.push('rainbow');
    if (!opts.length) opts.push('motes');
    triggerEvent(pick(opts), true);
  }

  function triggerEvent(kind, announce) {
    if (kind === 'rainbow') { ev.rainbow = ev.rainbowMax = 22; }
    else if (kind === 'aurora') { ev.aurora = ev.auroraMax = 24; }
    else if (kind === 'swarm') {
      ev.swarm = ev.swarmMax = 22; ev.swarmDots = [];
      for (var i = 0; i < 10; i++) {
        ev.swarmDots.push({ x: rand(0.18, 0.82), y: rand(0.3, 0.6), ph: rand(0, TAU), sp: rand(0.3, 0.8), r: rand(0.8, 1.5) });
      }
    } else if (kind === 'motes') {
      for (var s = 0; s < 8; s++) {
        sparks.push({ x: inner.x + inner.w * rand(0.2, 0.8), y: inner.y + inner.h * rand(0.3, 0.6),
          vx: rand(-8, 8), vy: rand(-18, -6), life: rand(0.9, 1.7), age: 0, tint: '#fff3cf' });
      }
    }
    if (announce && hooks.onEvent) hooks.onEvent(kind);
  }

  /* ── 그리기 ───────────────────────────────────────────── */
  function draw(now) {
    ensureBG();
    stepCamera();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(roomCv, 0, 0, W, H);

    var st = getState();
    if (!st) return;

    ctx.save();
    applyCamera(ctx);
    ctx.drawImage(worldCv, wp.x, wp.y, wp.w, wp.h);
    ctx.save();
    glassPath(ctx); ctx.clip();
    drawSkyLife(now);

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

    // 땅속은 늘 조금 따뜻합니다 — 밤에도 굴과 뿌리가 보이도록
    var underGlow = A.lin(ctx, 0, inner.h * 1.0, 0, inner.h * 2.05,
      [[0, 'rgba(255,214,150,.14)'], [0.5, 'rgba(255,198,130,.06)'], [1, 'rgba(255,190,120,0)']]);
    ctx.fillStyle = underGlow; ctx.fillRect(jar.x, inner.h * 1.0, jar.w, inner.h * 1.05);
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
    ctx.save(); drawEvents(now); ctx.restore();
    ctx.save(); drawBubbles(); ctx.restore();
    ctx.save(); drawSparks(now); ctx.restore();
    ctx.save(); drawOnomas(); ctx.restore();
    ctx.save(); drawFloats(); ctx.restore();
    ctx.save(); drawRipples(); ctx.restore();
    ctx.save(); drawDew(now); ctx.restore();
    ctx.save(); drawPuffs(); ctx.restore();
    ctx.restore();

    drawGlass(now, st);
    if (build) drawSlots();
    if (beam.on) drawBeam(now);
    ctx.restore();          // 카메라
    drawWeatherEdge(now);
  }

  /* 하늘 층의 살아 있는 것들 — 해·달·별·멀리 나는 새 */
  function drawSkyLife(now) {
    var night = weather === 'night' || isNightLook();
    var sx = inner.w * 0.62, sy = inner.h * -0.62;
    if (!night) {
      A.glow(ctx, 'rgba(255,248,214,1)', sx, sy, inner.h * 0.62, 0.2);
      var g = A.rad(ctx, sx, sy, 0, inner.h * 0.09,
        [[0, 'rgba(255,252,238,.95)'], [0.6, 'rgba(255,248,212,.55)'], [1, 'rgba(255,246,200,0)']]);
      ctx.fillStyle = g;
      A.ell(ctx, sx, sy, inner.h * 0.09, inner.h * 0.09); ctx.fill();
    } else {
      A.glow(ctx, 'rgba(220,234,255,1)', sx, sy, inner.h * 0.5, 0.18);
      var mr = inner.h * 0.022;
      var mg = A.rad(ctx, sx - mr * 0.3, sy - mr * 0.3, mr * 0.1, mr,
        [[0, 'rgba(255,255,255,.98)'], [0.7, 'rgba(240,246,255,.92)'], [1, 'rgba(214,228,248,.8)']]);
      ctx.fillStyle = mg;
      A.ell(ctx, sx, sy, mr, mr); ctx.fill();
      ctx.fillStyle = 'rgba(198,214,238,.28)';
      A.ell(ctx, sx + mr * 0.34, sy + mr * 0.2, mr * 0.5, mr * 0.45); ctx.fill();
      var rng = mulberry32(611);
      for (var i = 0; i < 24; i++) {
        var stx = inner.w * wxr(rng()), sty = inner.h * (WORLD.y0 + rng() * 0.86);
        ctx.globalAlpha = Math.max(0, 0.32 + Math.sin(now * 1.6 + i) * 0.3);
        A.sparkle(ctx, stx, sty, 2 + rng() * 1.5, '#eaf4ff', 0.85);
      }
      ctx.globalAlpha = 1;
    }
    // 멀리 지나가는 새
    var t = now * 0.015;
    for (var b2 = 0; b2 < 3; b2++) {
      var bx = inner.w * wxr(((t + b2 * 0.37) % 1));
      var by = inner.h * (-0.8 + b2 * 0.13) + Math.sin(now * 0.7 + b2) * inner.h * 0.012;
      ctx.strokeStyle = 'rgba(56,64,60,.30)';
      ctx.lineWidth = Math.max(1, inner.h * 0.0022);
      ctx.beginPath();
      ctx.moveTo(bx - inner.h * 0.014, by);
      ctx.quadraticCurveTo(bx - inner.h * 0.006, by - inner.h * 0.009, bx, by);
      ctx.quadraticCurveTo(bx + inner.h * 0.006, by - inner.h * 0.009, bx + inner.h * 0.014, by);
      ctx.stroke();
    }
  }

  var shaftCv = null, shaftKey = '';
  function drawShafts(now) {
    var ph = timePhase();
    var alpha = 0.05;
    var warm = '255,238,200';
    alpha *= clamp(cam.z, 0.35, 1);
    if (weather === 'night' || ph === 'night') { warm = '190,215,255'; alpha = 0.05 * clamp(cam.z, 0.35, 1); }
    else if (weather === 'rain' || weather === 'fog') alpha = 0.035;
    else if (ph === 'sunset') { warm = '255,190,130'; alpha = 0.10; }
    else if (ph === 'morning' || ph === 'dawn') { warm = '255,225,185'; alpha = 0.095; }
    var ang = ph === 'morning' || ph === 'dawn' ? -0.5 : (ph === 'sunset' ? 0.45 : -0.15);
    var key = Math.round(W) + 'x' + Math.round(H) + ':' + ph + ':' + weather
      + ':' + Math.round(clamp(cam.z, 0.35, 1) * 40) + ':' + warm;
    if (!shaftCv || shaftKey !== key) {
      shaftCv = document.createElement('canvas');
      shaftCv.width = Math.max(2, Math.round(W));
      shaftCv.height = Math.max(2, Math.round(H));
      var sc = shaftCv.getContext('2d');
      sc.translate(inner.x + inner.w * 0.12, inner.y - inner.h * 1.02);
      sc.rotate(ang);
      var shaftH = inner.h * 2.1;
      for (var i = 0; i < 3; i++) {
        var w = inner.w * (0.05 + i * 0.025);
        var x = i * inner.w * 0.32;
        // 위에서 아래로 토막을 이어 그려 가장자리가 부드러운 빛기둥을 만듭니다
        var steps = 9;
        for (var s = 0; s < steps; s++) {
          var t0 = s / steps, t1 = (s + 1) / steps;
          var k0 = Math.pow(1 - t0, 1.4);
          var wx = w * (1 + t0 * 1.5);
          var wav = Math.sin(t0 * 4.6 + i * 2.1) * w * 0.3;
          var a0 = alpha * k0;
          var g = sc.createLinearGradient(x + wav, 0, x + wav + wx, 0);
          g.addColorStop(0, 'rgba(' + warm + ',0)');
          g.addColorStop(0.32, 'rgba(' + warm + ',' + (a0 * 0.95) + ')');
          g.addColorStop(0.66, 'rgba(' + warm + ',' + (a0 * 0.8) + ')');
          g.addColorStop(1, 'rgba(' + warm + ',0)');
          sc.fillStyle = g;
          sc.fillRect(x + wav, shaftH * t0, wx, shaftH * (t1 - t0) + 1);
        }
      }
      shaftKey = key;
    }
    ctx.drawImage(shaftCv, 0, 0, W, H);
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
      flower: 'deco:gc-flower', mushroom: 'prop:mushrooms', moss: 'deco:gc-moss',
      reed: 'prop:reeds', stone: 'prop:pebbles'
    };
    baseFlora.forEach(function (f) {
      var p = px(f.x, f.y);
      var s = f.s * propScale();
      var sway = Math.sin(time * 1.2 + f.phase) * 0.03 + swayBase;
      if (f.kind === 'tuft') { drawDryTuft(p.x, p.y, s, f.phase); return; }
      if (f.kind === 'snowmound') { drawSnowMound(p.x, p.y, s, f.phase); return; }
      if (f.kind === 'tufsnow') { drawSnowTuft(p.x, p.y, s, f.phase); return; }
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

  /* 마른 풀포기 (사막) */
  function drawDryTuft(x, y, s, ph) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = 'rgba(120,88,52,.16)';
    A.ell(ctx, 0, 1, 9 * s, 2.4 * s); ctx.fill();
    var sway = Math.sin(time * 1.1 + ph) * 0.05;
    ctx.strokeStyle = 'rgba(176,146,96,.85)'; ctx.lineWidth = Math.max(0.8, 1.1 * s);
    for (var i = -3; i <= 3; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 2.2 * s, 0);
      ctx.quadraticCurveTo(i * 3.4 * s + sway * 10, -7 * s, i * 6.2 * s + sway * 22, -13 * s - Math.abs(i) * 1.2 * s);
      ctx.stroke();
    }
    ctx.restore();
  }

  /* 눈더미 */
  function drawSnowMound(x, y, s, ph) {
    ctx.save();
    ctx.translate(x, y);
    s *= 0.72;
    ctx.fillStyle = 'rgba(176,198,216,.20)';
    A.ell(ctx, 0, 1.5, 12 * s, 3.2 * s); ctx.fill();
    var g = A.lin(ctx, 0, -8 * s, 0, 2, [[0, 'rgba(255,255,255,.82)'], [1, 'rgba(214,230,242,.62)']]);
    ctx.fillStyle = g;
    A.ell(ctx, 0, -1.2 * s, 11 * s, 5.6 * s); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.42)';
    A.ell(ctx, -2 * s, -2.6 * s, 4.4 * s, 1.8 * s); ctx.fill();
    ctx.restore();
  }

  /* 눈 덮인 작은 풀 */
  function drawSnowTuft(x, y, s, ph) {
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = 'rgba(122,146,124,.75)'; ctx.lineWidth = Math.max(0.8, 1.0 * s);
    var sway = Math.sin(time * 1.0 + ph) * 0.04;
    for (var i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 2 * s, 0);
      ctx.quadraticCurveTo(i * 2.6 * s + sway * 8, -6 * s, i * 4.4 * s + sway * 16, -10 * s - Math.abs(i) * 0.8 * s);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,.92)';
    A.ell(ctx, 0, -7 * s, 5.2 * s, 2.2 * s); ctx.fill();
    ctx.restore();
  }


  function drawFlora(st) {
    var slotsUsed = [];
    (st.flora || []).forEach(function (id, idx) {
      var sp = SPEC[id]; if (!sp) return;
      // 이 병에 살지 않는 식물은 그 병에서 보이지 않습니다
      if (sp.bio && biome && sp.bio.indexOf(biome.id) < 0) return;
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
      var wp2 = slotPos('water');
      var P = { x: px(wp2.x, wp2.y).x, y: px(wp2.x, wp2.y).y, rx: inner.w * 0.145, ry: inner.h * 0.048 };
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
      // 기본 물그릇 (사막에는 두지 않습니다)
      if (biome && biome.id === 'desert') return;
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
      var gs = growthScale(c.sp.id);
      var s = unit() * (c.sp.art.s || 1) * gs;
      var us = unit() * gs;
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
      var settled = !c.eatDrop && !c.leaving && (anim === 'idle' || anim === 'preen' || anim === 'nap' || anim === 'stretch' || anim === 'perch');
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
      if (c.sp.art.zone === 'under' || c.sp.art.zone === 'deepwater') {
        // 땅속 생물은 흙빛 그늘 속에 살짝 잠깁니다
        A.glow(ctx, 'rgba(38,26,16,1)', p.x, p.y - 10 * s, 26 * s, 0.16);
      }
      A.drawCreature(ctx, c.sp, {
        x: p.x, y: p.y + bobY - jump, s: us, dir: dir, t: c.t, anim: anim,
        phase: c.phase, blink: c.blink, gaze: gaze, alpha: c.alpha, variant: c.variant
      });
      if (c.eatDrop) {
        var caf = Math.max(0.4, (c.eatDrop.bites || 1) / 4);
        A.drawFood(ctx, c.eatDrop.item, p.x + (dir > 0 ? 15 : -15) * s, p.y - 3 * s, s * 0.9 * (0.72 + 0.28 * caf));
      }
      // 감정 표현
      if (anim === 'nap') A.zzz(ctx, p.x + 12 * s, p.y - 32 * s, c.t, 'rgba(80,95,90,.6)');
      // 만남의 반응 말풍선 — 하트 · 음표 · 인사 · 경계
      if (c.meet > 0 && c.mood) {
        var k2 = Math.min(1, c.meet / 0.5);
        var bx = p.x, by = p.y - 36 * s - Math.sin(now * 3 + c.phase) * 2;
        ctx.save();
        ctx.globalAlpha = 0.9 * k2;
        var bw = 20 * s, bh = 16 * s;
        ctx.fillStyle = 'rgba(252,248,236,.92)';
        A.rr(ctx, bx - bw / 2, by - bh, bw, bh, 6 * s); ctx.fill();
        ctx.beginPath();
        ctx.moveTo(bx - 3 * s, by - 1); ctx.lineTo(bx + 3 * s, by - 1); ctx.lineTo(bx, by + 4 * s);
        ctx.closePath(); ctx.fill();
        if (c.mood === 'heart') {
          A.heart(ctx, bx, by - bh * 0.5 + 2 * s, 0.42 * s + 0.18 * s, 'rgba(226,116,116,.95)');
        } else if (c.mood === 'note') {
          ctx.fillStyle = 'rgba(96,108,96,.95)';
          ctx.font = 'italic 600 ' + Math.round(11 * s) + 'px Georgia, serif';
          ctx.textAlign = 'center';
          ctx.fillText('♪', bx, by - bh * 0.28);
        } else if (c.mood === 'greet') {
          ctx.strokeStyle = 'rgba(96,108,96,.9)'; ctx.lineWidth = 1.4 * s; ctx.lineCap = 'round';
          for (var wv = 0; wv < 2; wv++) {
            ctx.beginPath();
            ctx.arc(bx - 4 * s, by - bh * 0.5, (4 + wv * 3) * s, -0.9, 0.9);
            ctx.stroke();
          }
        } else {
          ctx.fillStyle = 'rgba(186,132,86,.95)';
          ctx.font = 'bold ' + Math.round(11 * s) + 'px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('!', bx, by - bh * 0.26);
        }
        ctx.restore();
      }
      // 먹이 쟁탈전에서 이긴 생물
      if (c.win > 0) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, c.win);
        for (var ws = 0; ws < 3; ws++) {
          var ang2 = now * 2.2 + ws * 2.1;
          A.sparkle(ctx, p.x + Math.cos(ang2) * 14 * s, p.y - 26 * s + Math.sin(ang2) * 7 * s, 3.4 * s, '#ffe9a8', 0.9);
        }
        ctx.restore();
      }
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
        var x = inner.x + inner.w * wxr(p.x), y = inner.y + inner.h * wyr(p.y);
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
        var x = inner.x + inner.w * wxr(p.x), y = inner.y + inner.h * wyr(p.y);
        A.ell(ctx, x, y, p.r, p.r); ctx.fill();
      });
    } else if (weather === 'fog') {
      particles.fog.forEach(function (p) {
        var x = inner.x + inner.w * wxr(p.x), y = inner.y + inner.h * wyr(p.y);
        var rr = p.r * inner.w;
        var g = A.rad(ctx, x, y, 0, rr, [[0, 'rgba(225,232,228,' + p.a + ')'], [1, 'rgba(225,232,228,0)']]);
        ctx.fillStyle = g;
        A.ell(ctx, x, y, rr, rr * 0.45); ctx.fill();
      });
    } else if (weather === 'night' || isNightLook()) {
      // 별빛/먼지
      ctx.fillStyle = 'rgba(220,235,255,.35)';
      particles.stars.forEach(function (p) {
        var x = inner.x + inner.w * wxr(p.x), y = inner.y + inner.h * wyr(p.y);
        ctx.globalAlpha = 0.2 + Math.sin(time + p.ph) * 0.15;
        A.ell(ctx, x, y, p.r * 0.7, p.r * 0.7); ctx.fill();
      });
      ctx.globalAlpha = 1;
    } else {
      // 햇살 속 꽃가루: 부드러운 빛망울 + 작은 알갱이
      particles.motes.forEach(function (p, i) {
        var drift = Math.sin(time * 0.5 + p.ph) * 8;
        var x = inner.x + inner.w * wxr(p.x) + drift;
        var y = inner.y + inner.h * wyr(p.y);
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
      var pos = slotPos(slot.id);
      var p = px(drag && drag.slot === slot.id ? drag.x : pos.x, drag && drag.slot === slot.id ? drag.y : pos.y);
      if (id === 'pond') return; // 물은 drawWater에서
      var dragging = drag && drag.slot === slot.id;
      ctx.save();
      if (dragging) { ctx.shadowColor = 'rgba(60,70,40,.35)'; ctx.shadowBlur = 10; }
      A.shadow(ctx, p.x, p.y + 2, 20 * s, 4 * s, dragging ? 0.3 : 0.22);
      A.drawProp(ctx, id, { x: p.x, y: p.y, s: s, t: time, night: night });
      ctx.restore();
    });
  }

  /* 무지개 · 오로라 · 반딧불이 떼 */
  function drawEvents(now) {
    if (ev.rainbow > 0) {
      var fade = Math.min(1, ev.rainbow / 2.5) * Math.min(1, (ev.rainbowMax - ev.rainbow) / 1.6 + 0.25);
      ctx.save();
      ctx.globalAlpha = 0.5 * fade;
      var cx = inner.x + inner.w * 0.5, cy = inner.y + inner.h * 0.72;
      var R = inner.w * 0.62;
      ['rgba(232,128,128,', 'rgba(236,186,116,', 'rgba(238,226,132,', 'rgba(146,204,148,', 'rgba(138,176,236,'].forEach(function (c, i) {
        ctx.strokeStyle = c + '0.6)';
        ctx.lineWidth = inner.w * 0.013;
        ctx.beginPath();
        ctx.arc(cx, cy, R - i * inner.w * 0.015, Math.PI * 1.03, Math.PI * 1.97);
        ctx.stroke();
      });
      ctx.restore();
    }
    if (ev.aurora > 0) {
      var a = Math.min(1, ev.aurora / 3) * 0.5;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < 3; i++) {
        var g = ctx.createLinearGradient(0, inner.y, 0, inner.y + inner.h * 0.52);
        g.addColorStop(0, 'rgba(150,255,205,0)');
        g.addColorStop(0.35, 'rgba(120,240,185,' + (a * 0.42) + ')');
        g.addColorStop(0.7, 'rgba(150,200,255,' + (a * 0.24) + ')');
        g.addColorStop(1, 'rgba(150,255,205,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        var baseY = inner.y + inner.h * (-0.95 + i * 0.1);
        var xx;
        ctx.moveTo(inner.x, baseY);
        for (xx = 0; xx <= 1.001; xx += 0.05) {
          ctx.lineTo(inner.x + inner.w * wxr(xx), baseY + Math.sin(xx * 5 + time * 0.5 + i * 1.4) * inner.h * 0.032);
        }
        for (xx = 1.001; xx >= 0; xx -= 0.05) {
          ctx.lineTo(inner.x + inner.w * wxr(xx), baseY + inner.h * 0.62 + Math.sin(xx * 4 + time * 0.35 + i) * inner.h * 0.08);
        }
        ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    }
    if (ev.swarm > 0) {
      var fade2 = Math.min(1, ev.swarm / 2.5) * Math.min(1, (ev.swarmMax - ev.swarm) / 2 + 0.3);
      ev.swarmDots.forEach(function (d) {
        var x = inner.x + inner.w * wxr(d.x), y = inner.y + inner.h * (1.1 - d.y * 0.85);
        var blink = 0.45 + Math.sin(now * 2.4 + d.ph * 4) * 0.45;
        A.glow(ctx, 'rgba(214,246,150,1)', x, y, 14 * d.r, 0.22 * blink * fade2);
        ctx.fillStyle = 'rgba(228,250,170,' + (0.85 * blink * fade2) + ')';
        A.ell(ctx, x, y, 1.7 * d.r, 1.7 * d.r); ctx.fill();
      });
    }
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
      var p = px(slotPos(slot.id).x, slotPos(slot.id).y);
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
    setBiome: setBiome, biome: function () { return biome; }, triggerEvent: triggerEvent,
    clearEvents: function () { ev.rainbow = 0; ev.aurora = 0; ev.swarm = 0; ev.next = 30; },
    eventState: function () { return { rainbow: +ev.rainbow.toFixed(1), aurora: +ev.aurora.toFixed(1), swarm: +ev.swarm.toFixed(1) }; },
    slotScreen: function (id) { var p = px(slotPos(id).x, slotPos(id).y); return { x: p.x, y: p.y }; },
    debugWeather: function () { return { weather: weather, mix: weatherMix, rain: particles.rain.length, sample: particles.rain[0] }; },
    screenOf: function (c) {
      var p = creaturePos(c);
      return { x: p.x, y: p.y - 30 * unit() * (c.sp.art.s || 1) };
    },
    clear: function () { creatures = []; gifts = []; dews = []; onomas = []; },
    setLayer: setLayer, fitAll: fitAll, resetZoom: resetZoom, camera: camera,
    zoomBy: zoomBy, panBy: function (dx, dy) { panByPx(dx, dy); },
    layerOf: function () { return layerNow; },
    worldRect: function () { return WORLD; },
    screenToWorld: screenToWorld,
    onoma: sayOnoma, growth: growthScale,
    setVariant: function (c, v) { if (c) c.variant = v; },
    onomas: function () { return onomas.length; }
  };
}(typeof self !== 'undefined' ? self : this));
