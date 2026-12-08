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
  var tunnels = [];        // 땅속 생물이 파고 지나간 굴 궤적
  var moteBits = [];       // 깃털·잎 부스러기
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
  var GROUND_Y0 = 0.655;     // 지상 생물이 설 수 있는 앞쪽 흙 (병 앞자리)
  var GROUND_Y1 = 0.900;
  var WATER_X0 = 0.688;      // 물속에서 헤엄칠 수 있는 범위
  var WATER_X1 = 0.905;
  var WATER_Y0 = 0.842;
  var WATER_Y1 = 0.902;

  /* 병마다 생물이 딛는 땅·물 범위가 다릅니다 */
  function floorOf() {
    var f = biome && biome.floor;
    return {
      gy0: f ? f.gy[0] : GROUND_Y0, gy1: f ? f.gy[1] : GROUND_Y1,
      gx0: (f && f.gx) ? f.gx[0] : 0.075, gx1: (f && f.gx) ? f.gx[1] : 0.925,
      wx0: f ? f.wx[0] : WATER_X0, wx1: f ? f.wx[1] : WATER_X1,
      wy0: f ? f.wy[0] : WATER_Y0, wy1: f ? f.wy[1] : WATER_Y1
    };
  }
  /* 지상 생물이 딛는 면 — 멀수록 작고 흐리게, 가까울수록 크고 또렷하게 */
  function depthK(y) {
    var f = floorOf();
    var t = clamp((y - f.gy0) / Math.max(0.0001, f.gy1 - f.gy0), 0, 1);
    return { t: t, s: 0.90 + 0.26 * t, a: 0.90 + 0.10 * t };
  }
  function jarStyle() { return (biome && biome.jar) || 'jar'; }

  /* 물그릇/연못이 놓인 자리 — 물속 생물과 잔물결이 이 자리를 따릅니다 */
  function syncPondRect() {
    if (!inner) return;
    var p = slotPos('water');
    inner.pond = { x: inner.w * p.x, y: inner.h * p.y, rx: inner.w * 0.145, ry: inner.h * 0.048 };
  }

  /* 층마다 생물이 돌아다니는 범위 (세계 좌표) */
  function zoneRect(zone) {
    if (zone === 'under') return { x0: WORLD.x0 + 0.12, x1: WORLD.x1 - 0.12, y0: 1.06, y1: 1.94 };
    if (zone === 'deepwater') return { x0: WORLD.x0 + 0.3, x1: WORLD.x1 - 0.3, y0: 1.3, y1: 1.9 };
    if (zone === 'canopy') return { x0: WORLD.x0 + 0.16, x1: WORLD.x1 - 0.16, y0: -0.78, y1: -0.3 };
    if (zone === 'sky') return { x0: WORLD.x0 + 0.14, x1: WORLD.x1 - 0.14, y0: -0.95, y1: 0.42 };
    if (zone === 'air') return { x0: WORLD.x0 + 0.16, x1: WORLD.x1 - 0.16, y0: 0.16, y1: 0.66 };
    var f = floorOf();
    return { x0: f.gx0, x1: f.gx1, y0: f.gy0, y1: f.gy1 };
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
    tunnels = []; moteBits = [];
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
    // 모바일은 픽셀을 조금 덜어 60fps를 지키고, 넓은 화면은 2배까지 또렷하게
    dpr = Math.min(window.devicePixelRatio || 1, rect.width < 700 ? 1.5 : 2);
    W = Math.max(1, rect.width); H = Math.max(1, rect.height);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    /* inner = 1배율에서 화면에 보이는 한 층 (세계 좌표의 단위 자) */
    inner = { x: 0, y: 0, w: W, h: H };
    inner.ground = inner.h * 0.675;
    inner.pond = { x: inner.w * 0.86, y: inner.h * 0.872, rx: inner.w * 0.145, ry: inner.h * 0.048 };
    syncPondRect();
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
  /* 지금 화면에 보이는 세계 사각형 (픽셀) — 큰 색조 칠을 화면 크기로만 합니다 */
  function viewRect() {
    var z = Math.max(0.14, cam.z);
    var hw = 0.5 / z, hh = 0.5 / z;
    return {
      x: inner.x + inner.w * (cam.cx - hw), y: inner.y + inner.h * (cam.cy - hh),
      w: inner.w * hw * 2, h: inner.h * hh * 2
    };
  }
  function wxr(t) { return WORLD.x0 + t * (WORLD.x1 - WORLD.x0); }
  function wyr(t) { return WORLD.y0 + t * (WORLD.y1 - WORLD.y0); }
  function unit() { return clamp(Math.max(inner.w / 900, inner.h / 520), 0.95, 2.0); }
  function propScale() { return clamp(inner.h / 720, 0.75, 1.26); }

  function glassPath(c) {
    var x = jar.x, y = jar.y + jar.lidH * 0.55, w = jar.w, h = jar.h - jar.lidH * 0.55;
    var rad = jar.r;
    c.beginPath();
    if (jar.style === 'bowl') {
      // 둥근 어항: 옆으로 완만하게 불룩하고 바닥은 넓게 — 화면을 가두지 않도록
      var rr2 = Math.min(w * 0.10, h * 0.12);
      c.moveTo(x + w * 0.03, y);
      c.lineTo(x + w * 0.97, y);
      c.bezierCurveTo(x + w * 1.015, y + h * 0.42, x + w * 1.005, y + h - rr2, x + w * 0.93, y + h);
      c.lineTo(x + w * 0.07, y + h);
      c.bezierCurveTo(x - w * 0.005, y + h - rr2, x - w * 0.015, y + h * 0.42, x + w * 0.03, y);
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

  function biomeId() { return (biome && biome.id) || 'forest'; }

  /* 지금 이 병·이 시간의 빛깔 — 그림에 입히는 환경 색조 */
  function lightTint(zone) {
    var night = weather === 'night' || isNightLook();
    if (zone === 'under') return 'soil';
    if (zone === 'deepwater') return biomeId() === 'snow' ? 'aqua' : (biomeId() === 'pond' ? 'aqua' : 'soil');
    if (night) return 'night';
    var ph = timePhase();
    if (ph === 'sunset' || ph === 'evening') return 'dusk';
    var id = biomeId();
    if (id === 'desert') return 'sand';
    if (id === 'snow') return 'snow';
    if (id === 'pond') return 'pond';
    return 'forest';
  }
  function floraTint() {
    var night = weather === 'night' || isNightLook();
    if (night) return 'night';
    var ph = timePhase();
    if (ph === 'sunset' || ph === 'evening') return 'dusk';
    return biomeId() === 'desert' ? 'sand' : (biomeId() === 'snow' ? 'snow' : (biomeId() === 'pond' ? 'pond' : 'forest'));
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
      + ':' + (A.image(((biome && biome.bg && biome.bg.day) || 'assets/sprites/pano-forest-day.jpg')) ? 'i' : '-');
  }

  function paintJarScene(c) {
    var yTop = inner.h * WORLD.y0, yBot = inner.h * WORLD.y1;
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

    // ── 한 폭의 수채화 파노라마 (하늘·지상·땅속이 이어진 한 장) ──
    paintPanorama(c, xL, xR, yTop, yBot);

    // ── 빛과 깊이 — 그림을 덮지 않는 아주 옅은 결만 ──
    var wS = xR - xL;
    var pool = A.rad(c, xL + wS * 0.6, yTop + (yBot - yTop) * 0.1, 10, wS * 0.38,
      [[0, 'rgba(255,248,220,.07)'], [0.55, 'rgba(255,240,200,.02)'], [1, 'rgba(255,240,200,0)']]);
    c.fillStyle = pool; c.fillRect(xL, yTop, wS, yBot - yTop);
    var vgTop = A.lin(c, 0, yTop, 0, yTop + inner.h * 0.42,
      [[0, 'rgba(10,18,14,.14)'], [1, 'rgba(10,18,14,0)']]);
    c.fillStyle = vgTop; c.fillRect(xL, yTop, wS, inner.h * 0.42);
    var vgBot = A.lin(c, 0, yBot - inner.h * 0.5, 0, yBot,
      [[0, 'rgba(6,10,8,0)'], [1, 'rgba(6,10,8,.16)']]);
    c.fillStyle = vgBot; c.fillRect(xL, yBot - inner.h * 0.5, wS, inner.h * 0.5);
    var sideShade = A.lin(c, xL, 0, xL + wS * 0.10, 0, [[0, 'rgba(12,22,16,.18)'], [1, 'rgba(12,22,16,0)']]);
    c.fillStyle = sideShade; c.fillRect(xL, yTop, wS * 0.10, yBot - yTop);
    var sideShade2 = A.lin(c, xR, 0, xR - wS * 0.10, 0, [[0, 'rgba(12,22,16,.18)'], [1, 'rgba(12,22,16,0)']]);
    c.fillStyle = sideShade2; c.fillRect(xR - wS * 0.10, yTop, wS * 0.10, yBot - yTop);
    c.restore();  // 유리 클립

    // ── 유리 테두리 ──
    c.save();
    glassPath(c);
    c.strokeStyle = 'rgba(220,242,230,.42)'; c.lineWidth = Math.max(2, W * 0.0026); c.stroke();
    c.strokeStyle = 'rgba(250,255,248,.16)'; c.lineWidth = Math.max(6, W * 0.008); c.stroke();
    c.restore();
    drawJarTop(c);
  }

  /* ── 파노라마 배경 ─────────────────────────────────────────
   * 하늘·지상·땅속이 한 장에 이어진 수채화를 세 층에 맞춰 그립니다.
   * 그림의 지평선(pano.horizon)과 흙 단면(pano.soil)을 경계로 삼아
   * 각 층이 화면에서 정확히 1의 높이를 차지하도록 나눕니다. 잘라
   * 이어 붙이는 자리는 같은 그림의 같은 행이라 이음매가 보이지 않습니다.
   * 낮 그림 위에 저녁 그림을 bgMood 만큼 겹쳐 시간대를 만듭니다.
   */
  function paintPanorama(c, xL, xR, yTop, yBot) {
    var b = biome || {};
    var daySrc = (b.bg && b.bg.day) || 'assets/sprites/pano-forest-day.jpg';
    var duskSrc = (b.bg && b.bg.dusk) || daySrc;
    var imgD = A.image(daySrc) || A.image(duskSrc);
    var imgN = A.image(duskSrc);
    var wW = xR - xL, wH = yBot - yTop;
    var base = A.lin(c, 0, yTop, 0, yBot,
      [[0, '#e9f0df'], [0.34, '#eef2e0'], [0.66, '#6a5136'], [1, '#241a11']]);
    c.fillStyle = base; c.fillRect(xL, yTop, wW, wH);
    if (!imgD) return;
    var hz = (b.pano && b.pano.horizon) || 0.30;
    var soil = (b.pano && b.pano.soil) || 0.65;
    if (soil <= hz + 0.02) soil = hz + 0.02;
    var mood = clamp(bgMood(), 0, 1);
    var yG0 = 0, yG1 = inner.h;

    function band(a, b2, dy, dh) {
      if (dh <= 0.4 || b2 <= a) return;
      var sw = imgD.width, sh = imgD.height * (b2 - a);
      c.globalAlpha = 1;
      c.drawImage(imgD, 0, imgD.height * a, sw, sh, xL, dy, wW, dh);
      if (imgN && imgN !== imgD && mood > 0.01) {
        c.globalAlpha = mood;
        c.drawImage(imgN, 0, imgN.height * a, imgN.width, sh, xL, dy, wW, dh);
      }
      c.globalAlpha = 1;
    }

    // 하늘 띠 — 지평선 위로 아주 조금만 남겨 두어 지상 화면에도 공기가 있게
    var HORIZ = inner.h * 0.11;
    band(0, hz, yTop, yG0 + HORIZ - yTop);
    // 지상 띠 — 먼 쪽은 압축하고 앞 계단은 넓게 펴서, 실제 눈높이의 원근처럼 보이게
    var GAMMA = 1.55, SL = 40;
    var gTop = yG0 + HORIZ, gH = yG1 - gTop;
    for (var si = 0; si < SL; si++) {
      var v0 = si / SL, v1 = (si + 1) / SL;
      var w0 = Math.pow(v0, GAMMA), w1 = Math.pow(v1, GAMMA);
      band(hz + (soil - hz) * v0, hz + (soil - hz) * v1,
        gTop + gH * w0, gH * (w1 - w0));
    }
    // 땅속 띠
    band(soil, 1, yG1, yBot - yG1);
  }

  /* 가장자리를 부드럽게 지운 배경 그림 — 층과 층 사이에 선이 남지 않습니다 */
  var FADE = {};


  function boughW(t, w0) {
    return Math.max(w0 * 0.2, w0 * Math.pow(1 - t, 0.55) * (1 + 0.5 * Math.exp(-t * 9)));
  }







  function ensureBG() {
    var rKey = Math.round(W) + 'x' + Math.round(H);
    if (!roomCv || roomKey !== rKey) buildRoom();
    var moodQ = Math.round(bgMood() * 4) / 4;
    var bday = (biome && biome.bg && biome.bg.day) || 'assets/sprites/pano-forest-day.jpg';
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
    // 뒤 줄 — 멀리 있는 작은 풀. 조금 작고 옅게 그립니다.
    for (var b = 0; b < 9; b++) {
      baseFlora.push({
        x: 0.035 + rng() * 0.93,
        y: 0.772 + rng() * 0.042,
        s: 0.62 + rng() * 0.34,
        kind: kinds[Math.floor(rng() * kinds.length)],
        phase: rng() * TAU,
        tint: rng(), far: true
      });
    }
    // 앞 줄 — 생물이 서는 앞 계단의 키 작은 풀·이끼
    for (var i = 0; i < 18; i++) {
      baseFlora.push({
        x: 0.035 + rng() * 0.93,
        y: 0.862 + rng() * 0.072,
        s: 0.78 + rng() * 0.62,
        kind: kinds[Math.floor(rng() * kinds.length)],
        phase: rng() * TAU,
        tint: rng()
      });
    }
    // 앞쪽 큰 풀 — 화면 가장자리를 부드럽게 감싸는 전경
    baseFlora.push({ x: 0.045, y: 0.925, s: 1.45, kind: kinds[0], phase: 1.2, tint: 0.6 });
    baseFlora.push({ x: 0.955, y: 0.930, s: 1.35, kind: kinds[1], phase: 2.4, tint: 0.3 });
    [{ x: 0.245, y: 0.878, s: 1.7, p: 0.4 }, { x: 0.575, y: 0.886, s: 1.45, p: 1.8 }, { x: 0.79, y: 0.880, s: 1.3, p: 3.1 }, { x: 0.405, y: 0.892, s: 1.1, p: 2.2 }].forEach(function (m) {
      baseFlora.push({ x: m.x, y: m.y, s: m.s, kind: id === 'desert' ? 'stone' : (id === 'snow' ? 'snowmound' : 'moss'), phase: m.p, tint: 0.5 });
    });
    if (id !== 'desert') {
      [{ x: 0.30, y: 0.872 }, { x: 0.66, y: 0.876 }, { x: 0.87, y: 0.884 }].forEach(function (fl, i) {
        baseFlora.push({ x: fl.x, y: fl.y, s: 0.66, kind: id === 'snow' ? 'tufsnow' : 'flower', phase: i * 1.4, tint: 0.5 });
      });
    }
  }

  var FLORA_SPOTS = [
    { x: 0.078, y: 0.902 }, { x: 0.300, y: 0.908 }, { x: 0.600, y: 0.914 }, { x: 0.880, y: 0.904 },
    { x: 0.215, y: 0.862 }, { x: 0.520, y: 0.874 }, { x: 0.680, y: 0.864 }, { x: 0.945, y: 0.872 },
    { x: 0.130, y: 0.812 }, { x: 0.380, y: 0.806 }, { x: 0.640, y: 0.810 }, { x: 0.850, y: 0.818 }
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
    if (w === 'rain') return { c: 'rgba(56,88,108,1)', a: .22 };
    if (w === 'fog') return { c: 'rgba(198,208,198,1)', a: .14 };
    if (w === 'snow') return { c: 'rgba(200,220,240,1)', a: .11 };
    if (w === 'night') return { c: 'rgba(14,28,56,1)', a: .26 };
    var ph = timePhase();
    if (ph === 'dawn') return { c: 'rgba(255,178,148,1)', a: .10 };
    if (ph === 'morning') return { c: 'rgba(255,230,186,1)', a: .06 };
    if (ph === 'noon') return { c: 'rgba(255,246,216,1)', a: .03 };
    if (ph === 'sunset') return { c: 'rgba(255,158,88,1)', a: .10 };
    if (ph === 'evening') return { c: 'rgba(54,74,130,1)', a: .12 };
    return { c: 'rgba(14,28,56,1)', a: .24 };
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
      rush: 0, win: 0, rippleT: rand(0.2, 1), bubbleT: rand(0.5, 1.6)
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
      var nearSpot = null;
      // 소품·먹이가 있으면 그 곁에 머무는 개체가 있습니다 (자리 맥락)
      if (Math.random() < 0.55) {
        var anchors = [];
        var st0 = getState();
        if (st0 && st0.slots) {
          D.SLOTS.forEach(function (sl) {
            if (!st0.slots[sl.id] || sl.id === 'water') return;
            var pp = slotPos(sl.id);
            anchors.push({ x: pp.x, y: pp.y });
          });
        }
        if (anchors.length) nearSpot = pick(anchors);
      }
      do {
        if (nearSpot) {
          c.x = nearSpot.x + rand(-0.06, 0.06);
          c.y = nearSpot.y + rand(-0.008, 0.012);
        } else {
          c.x = rand(fl.gx0 + 0.03, fl.gx1 - 0.03);
          c.y = fl.gy0 + (fl.gy1 - fl.gy0) * rand(0.12, 0.94);
        }
        tries++;
      } while (tries < 14 && creatures.some(function (o) {
        return o.sp.art.zone === zone && Math.abs(o.x - c.x) < 0.085 && Math.abs(o.y - c.y) < 0.045;
      }));
      c.x = clamp(c.x, fl.gx0 + 0.01, fl.gx1 - 0.01);
      c.y = clamp(c.y, fl.gy0 + 0.004, fl.gy1);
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
      if (d.y < fl.gy0 - 0.09 || d.y > fl.gy1 + 0.03) return null;
      return { x: clamp(d.x, fl.gx0, fl.gx1), y: clamp(d.y, fl.gy0, fl.gy1) };
    }
    if (zone === 'water') {
      if (d.x < fl.wx0 - 0.06 || d.x > 0.97 || d.y < fl.wy0 - 0.1 || d.y > 0.98) return null;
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
      if (c.animT <= 0 && c.perch && (zone === 'air' || zone === 'sky') && c.anim === 'fly') {
        // 앉을 자리로 내려가는 중 — 도착할 때까지 목적지를 바꾸지 않습니다
        c.animT = 0.6;
      } else if (c.animT <= 0) {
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
        var speed = c.anim === 'fly' ? (c.perch ? 0.17 : 0.06) : 0.045;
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
      if (zone === 'ground' && !c.perch && Math.abs(c.y - clamp(c.y, fl3.gy0 + 0.004, fl3.gy1)) > 0.001) {
        c.y += (clamp(c.y, fl3.gy0 + 0.004, fl3.gy1) - c.y) * Math.min(1, dt * 1.6);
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

    // ── 땅속 생물의 굴 궤적 · 물고기 기포 · 개미 줄지어 걷기 ──
    var flNow = floorOf();
    for (var ci = 0; ci < creatures.length; ci++) {
      var cc = creatures[ci];
      if (cc.hidden || cc.leaving) continue;
      var cz = cc.sp.art.zone, cf = cc.sp.art.form;
      var cpz = creaturePos(cc);
      if (cz === 'under') {
        if (cc.tunX == null) { cc.tunX = cpz.x; cc.tunY = cpz.y; }
        else if (Math.hypot(cpz.x - cc.tunX, cpz.y - cc.tunY) > 7 * unit()) {
          tunnels.push({ id: cc.id, x1: cc.tunX, y1: cc.tunY, x2: cpz.x, y2: cpz.y, age: 0, life: 13,
            w: (cc.sp.art.s || 1) * (cf === 'salamander' ? 5.5 : 7) * unit() });
          if (tunnels.length > 90) tunnels.shift();
          cc.tunX = cpz.x; cc.tunY = cpz.y;
          if (Math.random() < 0.5) {
            puffs.push({ x: cpz.x + rand(-3, 3), y: cpz.y + rand(-1, 2), vx: rand(-12, 12), vy: rand(-26, -6),
              life: rand(0.45, 0.9), age: 0, r: rand(0.9, 2.3), tint: soilTint() });
          }
        }
      }
      if (cz === 'under' && cf === 'ant' && Math.random() < dt * 2.2) {
        puffs.push({ x: cpz.x + rand(-4, 4), y: cpz.y + 1, vx: rand(-6, 6), vy: rand(-14, -3),
          life: rand(0.35, 0.7), age: 0, r: rand(0.6, 1.4), tint: soilTint() });
      }
      if ((cz === 'water' || cz === 'deepwater') && (cf === 'fish' || cf === 'waterbeetle') && (cc.anim === 'swim' || cc.anim === 'fly')) {
        cc.bubbleT -= dt;
        if (cc.bubbleT <= 0) {
          cc.bubbleT = rand(0.75, 1.7);
          bubbles.push({ x: cpz.x + cc.dir * 12 * unit(), y: cpz.y - 2, r: rand(0.8, 1.7), age: 0, life: rand(1.1, 2.0) });
        }
      }
      // 개미는 앞선 개미를 따라 줄지어 걷습니다
      if (cf === 'ant' && cz === 'ground' && !cc.eatDrop && cc.anim !== 'nap') {
        var lead = null, ld = 0.34;
        for (var aj = 0; aj < creatures.length; aj++) {
          var aq = creatures[aj];
          if (aq === cc || aq.sp.art.form !== 'ant' || aq.sp.art.zone !== 'ground' || aq.leaving) continue;
          var dj = Math.hypot(aq.x - cc.x, aq.y - cc.y);
          if (dj < ld) { ld = dj; lead = aq; }
        }
        if (lead && Math.random() < dt * 1.4) {
          cc.tx = clamp(lead.x - lead.dir * 0.055, 0.12, 0.88);
          cc.ty = clamp(lead.y + 0.015, flNow.gy0, flNow.gy1);
          if (cc.anim === 'idle') cc.anim = 'walk';
        }
      }
    }
    for (var tn = tunnels.length - 1; tn >= 0; tn--) {
      tunnels[tn].age += dt;
      if (tunnels[tn].age > tunnels[tn].life) tunnels.splice(tn, 1);
    }
    for (var mb = moteBits.length - 1; mb >= 0; mb--) {
      var m2 = moteBits[mb];
      m2.age += dt;
      m2.x += (m2.vx + Math.sin(m2.age * 5 + m2.rot) * 6) * dt;
      m2.y += m2.vy * dt; m2.vy += 22 * dt;
      m2.rot += m2.vr * dt;
      if (m2.age > m2.life) moteBits.splice(mb, 1);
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
        var lift = slot.id === 'branch' ? 0.052 : (slot.id === 'water' ? 0.010 : 0.034);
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
    var vrc = viewRect();
    if (mixv < 1) {
      ctx.globalAlpha = prevT.a * (1 - mixv);
      ctx.fillStyle = prevT.c; ctx.fillRect(vrc.x, vrc.y, vrc.w, vrc.h);
    }
    ctx.globalAlpha = curT.a * mixv;
    ctx.fillStyle = curT.c; ctx.fillRect(vrc.x, vrc.y, vrc.w, vrc.h);
    ctx.globalAlpha = 1;

    drawSoftWash(now);
    drawAmbient(now);
    // 땅속은 조금 따뜻하게 — 밤에도 굴과 뿌리가 읽히도록
    var nightish = weather === 'night' || isNightLook();
    var liftA = nightish ? 0.30 : 0.10;
    if (vrc.y + vrc.h > inner.h * 1.0) {
      var underLift = A.lin(ctx, 0, inner.h * 1.0, 0, inner.h * 2.06,
        [[0, 'rgba(255,214,160,' + liftA + ')'], [0.5, 'rgba(255,200,140,' + (liftA * 0.5) + ')'], [1, 'rgba(255,190,120,0)']]);
      ctx.fillStyle = underLift;
      ctx.fillRect(vrc.x, Math.max(inner.h * 1.0, vrc.y), vrc.w, Math.min(inner.h * 1.06, vrc.y + vrc.h - inner.h));
    }
    drawTunnels();
    drawBackPlants();
    ctx.save(); drawBaseFlora(st); ctx.restore();
    ctx.save(); drawWater(st); ctx.restore();
    ctx.save(); drawFlora(st); ctx.restore();
    ctx.save(); drawProps(st); ctx.restore();
    ctx.save(); drawDrops(st); ctx.restore();
    ctx.save(); drawGifts(now); ctx.restore();
    ctx.save(); drawCreatures(st, now); ctx.restore();
    ctx.save(); drawFrontVeil(now); ctx.restore();
    ctx.save(); drawMoteBits(); ctx.restore();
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


  /* ── 살아 있는 배경 ────────────────────────────────────────
   * 정지한 한 장의 수채화가 아니라, 구름이 흐르고 안개가 스치고
   * 풀잎이 바람에 살랑이는 풍경이 되도록 아주 옅은 결들을 얹습니다.
   * 모두 미리 만들어 둔 그림 한 장과 가벼운 벡터 몇 개로 그립니다.
   */
  var AMB = { clouds: null, mist: null, mote: null, shim: null, glit: null };
  function makeBlobTex(w, h, n, seed, a0, a1, col) {
    col = col || '255,255,255';
    var cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    var c = cv.getContext('2d');
    var rng = mulberry32(seed);
    for (var i = 0; i < n; i++) {
      var cx = rng() * w, cy = h * (0.26 + rng() * 0.48);
      var rx = w * (0.09 + rng() * 0.15), ry = h * (0.16 + rng() * 0.30);
      var g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
      var a = a0 + rng() * (a1 - a0);
      g.addColorStop(0, 'rgba(' + col + ',' + a.toFixed(3) + ')');
      g.addColorStop(0.55, 'rgba(' + col + ',' + (a * 0.45).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(' + col + ',0)');
      [cx, cx - w, cx + w].forEach(function (px2) {
        if (px2 < -rx * 1.2 || px2 > w + rx * 1.2) return;
        c.save();
        c.translate(px2, cy); c.scale(rx, ry);
        c.fillStyle = g;
        c.beginPath(); c.arc(0, 0, 1, 0, TAU); c.fill();
        c.restore();
      });
    }
    return cv;
  }
  function ensureAmbTex() {
    if (AMB.clouds) return;
    AMB.clouds = makeBlobTex(512, 240, 14, 913, 0.16, 0.34, '184,198,204');
    AMB.cloudsN = makeBlobTex(512, 240, 12, 917, 0.12, 0.26, '226,234,246');
    AMB.mist = makeBlobTex(512, 96, 9, 531, 0.12, 0.28);
    var rng = mulberry32(77);
    AMB.mote = [];
    for (var i = 0; i < 30; i++) {
      AMB.mote.push({ x: rng(), y: 0.14 + rng() * 0.84, sp: 0.004 + rng() * 0.008,
        ph: rng() * TAU, r: 0.7 + rng() * 1.5, wob: 0.004 + rng() * 0.01 });
    }
    AMB.shim = [];
    for (var j = 0; j < 14; j++) {
      AMB.shim.push({ x: 0.02 + rng() * 0.96, y: 0.55 + rng() * 0.4, w: 0.02 + rng() * 0.06, ph: rng() * TAU });
    }
    AMB.glit = [];
    for (var k = 0; k < 26; k++) {
      AMB.glit.push({ x: 0.03 + rng() * 0.94, y: 0.60 + rng() * 0.36, ph: rng() * TAU, r: 0.8 + rng() * 1.6 });
    }
  }

  /* 화면에 걸치는 타일만 골라 그립니다 (큰 그림을 세 번씩 그리지 않도록) */
  function tileDraw(tex, xStart, y, w, h, alpha, period) {
    if (alpha <= 0.004 || !tex) return;
    var vl = WORLD.x0 + (cam.cx - 0.5 / Math.max(0.15, cam.z) - WORLD.x0) - 0.15;
    var vr = WORLD.x0 + (cam.cx + 0.5 / Math.max(0.15, cam.z) - WORLD.x0) + 0.15;
    var i0 = Math.floor((vl - xStart) / period) - 1;
    var i1 = Math.ceil((vr - xStart) / period) + 1;
    ctx.globalAlpha = alpha;
    for (var i = i0; i <= i1; i++) {
      var x = inner.w * (xStart + i * period);
      if (x > inner.w * vr || x + w < inner.w * vl) continue;
      ctx.drawImage(tex, x, y, w, h);
    }
    ctx.globalAlpha = 1;
  }

  /* 하늘을 지나가는 수채화 구름 */
  function drawSkyClouds(now) {
    var topEdge = cam.cy - 0.5 / Math.max(0.15, cam.z);
    if (topEdge > -0.12) return;   // 하늘 층을 보고 있을 때만
    ensureAmbTex();
    var span = WORLD.x1 - WORLD.x0;
    var wpx = inner.w * span;
    var cw = inner.w * 1.5, ch = inner.h * 0.52;
    var night = weather === 'night' || isNightLook();
    for (var L = 0; L < 2; L++) {
      var speed = L ? 0.020 : 0.011;
      var off = (now * speed + L * 0.41) % 1;
      var x0 = WORLD.x0 + off * span - 0.30;
      var y0 = inner.h * (-0.95 + L * 0.17) + Math.sin(now * 0.09 + L * 1.7) * inner.h * 0.006;
      tileDraw(night ? AMB.cloudsN : AMB.clouds, x0, y0, cw, ch, (night ? 0.09 : 0.18) - L * 0.06, span);
    }
  }

  /* 지평선에 낮게 깔려 천천히 흐르는 안개 */
  function drawHorizonMist(now) {
    ensureAmbTex();
    var span = WORLD.x1 - WORLD.x0;
    var mw = inner.w * 1.15, mh = inner.h * 0.20;
    var id = biomeId();
    var a = id === 'snow' ? 0.17 : (id === 'desert' ? 0.10 : (weather === 'fog' ? 0.22 : 0.145));
    if (weather === 'night') a *= 0.6;
    for (var L = 0; L < 2; L++) {
      var off = (now * (0.022 + L * 0.014) + L * 0.53) % 1;
      var x0 = WORLD.x0 + off * span - 0.2;
      var y0 = inner.h * (0.02 + L * 0.05) + Math.sin(now * 0.11 + L) * inner.h * 0.004;
      tileDraw(AMB.mist, x0, y0, mw, mh, a * (L ? 0.75 : 1), span);
    }
  }

  /* 숲 — 바람에 흩날리는 꽃가루·포자 */
  function drawPollen(now) {
    ensureAmbTex();
    var span = WORLD.x1 - WORLD.x0;
    var night = weather === 'night' || isNightLook();
    for (var i = 0; i < AMB.mote.length; i++) {
      var m = AMB.mote[i];
      var x = WORLD.x0 + ((m.x + now * m.sp) % 1) * span;
      var y = 0.10 + (m.y - 0.10) + Math.sin(now * 0.5 + m.ph) * m.wob;
      var tw = 0.45 + 0.55 * Math.sin(now * 1.6 + m.ph);
      ctx.globalAlpha = (night ? 0.12 : 0.30) * tw;
      ctx.fillStyle = night ? 'rgba(226,236,214,1)' : 'rgba(255,248,214,1)';
      A.ell(ctx, inner.w * x, inner.h * y, m.r * unit(), m.r * unit());
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  /* 연못 — 수면의 잔물결 하이라이트 */
  function drawWaterShimmer(now) {
    ensureAmbTex();
    var fl = floorOf();
    var night = weather === 'night' || isNightLook();
    ctx.save();
    ctx.lineCap = 'round';
    for (var i = 0; i < AMB.shim.length; i++) {
      var sh = AMB.shim[i];
      var y = sh.y;
      if (y < fl.wy0 - 0.10 || y > fl.wy1 + 0.05) continue;
      var a = (0.10 + 0.12 * Math.sin(now * 1.15 + sh.ph)) * (night ? 0.45 : 1);
      if (a <= 0.01) continue;
      var x = sh.x + Math.sin(now * 0.35 + sh.ph) * 0.03;
      var w = sh.w * (0.7 + 0.5 * Math.sin(now * 0.9 + sh.ph));
      ctx.strokeStyle = 'rgba(238,252,250,' + a.toFixed(3) + ')';
      ctx.lineWidth = 1.1 + (i % 3) * 0.4;
      ctx.beginPath();
      ctx.moveTo(inner.w * (x - w / 2), inner.h * y);
      ctx.quadraticCurveTo(inner.w * x, inner.h * (y - 0.004), inner.w * (x + w / 2), inner.h * y);
      ctx.stroke();
    }
    ctx.restore();
  }

  /* 물속 — 일렁이는 빛의 결 (커스틱) */
  function drawCaustics(now) {
    var id = biomeId();
    if (id !== 'pond' && id !== 'snow') return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var base = id === 'pond' ? 1.02 : 1.10;
    for (var i = 0; i < 5; i++) {
      var y = base + i * 0.17;
      var ph = now * (0.18 + i * 0.03) + i * 1.7;
      var a = 0.035 + 0.02 * Math.sin(now * 0.5 + i);
      ctx.strokeStyle = 'rgba(196,236,232,' + a.toFixed(3) + ')';
      ctx.lineWidth = inner.h * (0.012 + (i % 3) * 0.006);
      ctx.beginPath();
      var x0 = inner.w * WORLD.x0;
      var x1 = inner.w * WORLD.x1;
      ctx.moveTo(x0, inner.h * y);
      for (var x = x0; x <= x1; x += inner.w * 0.08) {
        var yy = inner.h * (y + Math.sin((x / inner.w) * 7 + ph) * 0.012);
        ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  /* 사막 — 아지랑이와 스쳐 가는 모래바람 */
  function drawHeatShimmer(now) {
    var fl = floorOf();
    ctx.save();
    ctx.lineCap = 'round';
    for (var i = 0; i < 5; i++) {
      var y = 0.14 + i * 0.075;
      var a = 0.020 + 0.012 * Math.sin(now * 0.8 + i * 1.4);
      ctx.strokeStyle = 'rgba(255,236,198,' + a.toFixed(3) + ')';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (var x = inner.w * WORLD.x0; x <= inner.w * WORLD.x1; x += inner.w * 0.05) {
        var yy = inner.h * (y + Math.sin(x / inner.w * 5.5 + now * 0.9 + i) * 0.006);
        if (x <= inner.w * WORLD.x0 + 1) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }
    for (var s = 0; s < 7; s++) {
      var t = (now * (0.05 + s * 0.006) + s * 0.17) % 1.4;
      var sx = inner.w * (WORLD.x0 + t * 2.32);
      var sy = inner.h * (0.56 + (s % 4) * 0.07) + Math.sin(now + s) * 2;
      var sa = 0.05 + 0.03 * Math.sin(now * 1.4 + s);
      ctx.strokeStyle = 'rgba(236,214,168,' + sa.toFixed(3) + ')';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + inner.w * (0.05 + (s % 3) * 0.02), sy - inner.h * 0.004);
      ctx.stroke();
    }
    ctx.restore();
  }

  /* 설원 — 얼음 결정의 반짝임과 바람에 흩날리는 잔눈 */
  function drawFrostGlitter(now) {
    ensureAmbTex();
    var night = weather === 'night' || isNightLook();
    var id = biomeId();
    for (var i = 0; i < AMB.glit.length; i++) {
      var g = AMB.glit[i];
      var tw = Math.sin(now * (1.2 + (i % 4) * 0.4) + g.ph);
      if (tw < 0.55) continue;
      var a = ((tw - 0.55) / 0.45) * (night ? 0.35 : 0.6);
      A.sparkle(ctx, inner.w * g.x, inner.h * g.y, g.r * unit(), id === 'snow' ? '#f4fbff' : '#f6f9dc', a);
    }
    // 낮게 흐르는 눈 안개
    var span = WORLD.x1 - WORLD.x0;
    var mw = inner.w * 1.0, mh = inner.h * 0.19;
    var off = (now * 0.012) % 1;
    var x0 = WORLD.x0 + off * span - 0.2;
    tileDraw(AMB.mist, x0, inner.h * 0.72, mw, mh, 0.085, span);
  }

  /* 이슬·수면의 은은한 반짝임 */
  function drawDewGlints(now) {
    ensureAmbTex();
    for (var i = 0; i < 10; i++) {
      var g = AMB.glit[i];
      var tw = Math.sin(now * 1.05 + g.ph * 1.7);
      if (tw < 0.72) continue;
      var a = ((tw - 0.72) / 0.28) * 0.35;
      A.sparkle(ctx, inner.w * g.x, inner.h * (g.y - 0.06), g.r * unit() * 0.8, '#eef7e2', a);
    }
  }

  /* 땅속 — 흙 사이를 천천히 떠도는 먼지와 스며드는 빛 */
  function drawSoilMotes(now) {
    ensureAmbTex();
    var span = WORLD.x1 - WORLD.x0;
    var night = weather === 'night' || isNightLook();
    ctx.save();
    for (var i = 0; i < AMB.mote.length; i += 2) {
      var m = AMB.mote[i];
      var x = WORLD.x0 + ((m.x + now * m.sp * 0.35) % 1) * span;
      var y = 1.05 + (m.y % 0.86) + Math.sin(now * 0.35 + m.ph) * 0.008;
      var a = (night ? 0.10 : 0.16) * (0.5 + 0.5 * Math.sin(now * 0.9 + m.ph));
      if (a <= 0.01) continue;
      ctx.globalAlpha = a;
      ctx.fillStyle = 'rgba(240,214,168,1)';
      A.ell(ctx, inner.w * x, inner.h * y, m.r * unit() * 0.8, m.r * unit() * 0.8);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // 흙을 스며드는 느린 빛의 띠
    var ph = now * 0.06;
    for (var k = 0; k < 2; k++) {
      var yy = inner.h * (1.12 + k * 0.36) + Math.sin(ph + k) * inner.h * 0.02;
      var g = A.lin(ctx, 0, yy - inner.h * 0.10, 0, yy + inner.h * 0.10,
        [[0, 'rgba(255,226,178,0)'], [0.5, 'rgba(255,226,178,' + (night ? 0.07 : 0.05) + ')'], [1, 'rgba(255,226,178,0)']]);
      ctx.fillStyle = g;
      ctx.fillRect(inner.w * WORLD.x0, yy - inner.h * 0.10, inner.w * (WORLD.x1 - WORLD.x0), inner.h * 0.2);
    }
    ctx.restore();
  }

  /* 초원 위를 천천히 지나가는 구름 그늘 — 풍경이 살아 있다는 가장 조용한 신호 */
  function drawCloudShadow(now) {
    var vr = viewRect();
    if (vr.y > inner.h * 0.62) return;
    ensureAmbTex();
    var span = WORLD.x1 - WORLD.x0;
    var sw = inner.w * 1.5, sh = inner.h * 0.55;
    var night = weather === 'night' || isNightLook();
    for (var L = 0; L < 2; L++) {
      var off = (now * (0.006 + L * 0.004) + L * 0.47) % 1;
      var x0 = WORLD.x0 + off * span - 0.4;
      var y0 = inner.h * (L ? 0.30 : 0.12);
      tileDraw(AMB.mist, x0, y0, sw, sh, night ? 0.025 : 0.038, span);
    }
  }

  function drawAmbient(now) {
    var id = biomeId();
    drawSkyClouds(now);
    drawHorizonMist(now);
    drawCloudShadow(now);
    if (id === 'forest') drawPollen(now);
    else if (id === 'pond') { drawWaterShimmer(now); drawCaustics(now); }
    else if (id === 'desert') drawHeatShimmer(now);
    else drawFrostGlitter(now);
    drawDewGlints(now);
    if (viewRect().y + viewRect().h > inner.h * 1.0) drawSoilMotes(now);
  }

  /* ── 전경 베일 ─────────────────────────────────────────────
   * 화면 가장자리에서 바람에 살랑이는 풀잎·갈대 실루엣.
   * 배경 원화에서 뽑은 수채화 톤으로만 아주 옅게 그립니다.
   */
  var VEIL_COL = {
    forest: '86,112,66', pond: '78,108,88', desert: '162,136,92', snow: '142,162,176'
  };
  function drawFrontVeil(now) {
    var vr0 = viewRect();
    if (vr0.y > inner.h * 0.62 || vr0.y + vr0.h < inner.h * 0.55) return;  // 지상 화면에서만
    var id = biomeId();
    var col = VEIL_COL[id] || VEIL_COL.forest;
    var night = weather === 'night' || isNightLook();
    var wind = Math.sin(now * 0.23) * 0.5 + Math.sin(now * 0.61 + 1.3) * 0.28;
    var a0 = night ? 0.14 : 0.24;
    var vr2 = viewRect();
    for (var side = 0; side < 2; side++) {
      var dir = side ? -1 : 1;
      var bx = side ? vr2.x + vr2.w + inner.w * 0.004 : vr2.x - inner.w * 0.004;
      ctx.save();
      ctx.translate(bx, vr2.y + vr2.h * 1.01);
      for (var i = 0; i < 9; i++) {
        var h = inner.h * (0.26 + (i % 4) * 0.075);
        var lean = dir * (0.10 + i * 0.016) + wind * (0.012 + (i % 3) * 0.006);
        var sway = Math.sin(now * (0.9 + (i % 3) * 0.2) + i * 1.3) * 0.02;
        ctx.strokeStyle = 'rgba(' + col + ',' + (a0 * (0.6 + (i % 3) * 0.2)).toFixed(3) + ')';
        ctx.lineWidth = Math.max(1.4, inner.h * 0.004 * (1 - (i % 4) * 0.12));
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.bezierCurveTo(inner.w * (lean * 0.3), -h * 0.4,
          inner.w * (lean * 0.9 + sway), -h * 0.78,
          inner.w * (lean * 1.5 + sway * 2), -h);
        ctx.stroke();
      }
      // 잎 몇 장
      for (var l = 0; l < 4; l++) {
        var lh = inner.h * (0.16 + l * 0.05);
        var lx = inner.w * (dir * (0.02 + l * 0.012)) + Math.sin(now * 0.8 + l) * 3;
        ctx.fillStyle = 'rgba(' + col + ',' + (a0 * 0.85).toFixed(3) + ')';
        ctx.beginPath();
        ctx.ellipse(lx, -lh, inner.h * 0.016, inner.h * 0.055, dir * 0.5 + Math.sin(now * 0.7 + l) * 0.05, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  /* 하늘 층의 살아 있는 것들 — 해·달·별·멀리 나는 새 */
  function drawSkyLife(now) {
    var night = weather === 'night' || isNightLook();
    // 해·달은 파노라마 그림 안에 이미 그려져 있습니다 — 여기서는 아주 옅은 빛무리만 더합니다
    var sx = inner.w * 0.62, sy = inner.h * -0.62;
    A.glow(ctx, night ? 'rgba(220,234,255,1)' : 'rgba(255,248,214,1)', sx, sy,
      inner.h * (night ? 0.5 : 0.62), night ? 0.12 : 0.12);
    if (night) {
      var rng = mulberry32(611);
      for (var i = 0; i < 26; i++) {
        var stx = inner.w * wxr(rng()), sty = inner.h * (WORLD.y0 + rng() * 0.88);
        ctx.globalAlpha = Math.max(0, 0.30 + Math.sin(now * 1.6 + i) * 0.28);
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

  /* 아주 옅은 사선 빛 — 폭포 같은 기둥 없이 수채화 위에 결만 남깁니다 */
  function drawSoftWash(now) {
    var ph = timePhase();
    var warm = '255,240,206', a = 0.045;
    var night = weather === 'night' || ph === 'night';
    if (night) { warm = '188,210,255'; a = 0.05; }
    else if (weather === 'rain' || weather === 'fog') { a = 0.026; }
    else if (ph === 'sunset') { warm = '255,192,132'; a = 0.07; }
    else if (ph === 'dawn' || ph === 'morning') { warm = '255,226,188'; a = 0.055; }
    a *= clamp(cam.z, 0.4, 1);
    var ang = (ph === 'morning' || ph === 'dawn') ? -0.52 : (ph === 'sunset' ? 0.42 : -0.16);
    ctx.save();
    glassPath(ctx); ctx.clip();
    ctx.translate(inner.x + inner.w * 0.5, inner.y - inner.h * 0.45);
    ctx.rotate(ang);
    var g = ctx.createLinearGradient(-inner.w * 0.55, 0, inner.w * 0.55, 0);
    g.addColorStop(0, 'rgba(' + warm + ',0)');
    g.addColorStop(0.5, 'rgba(' + warm + ',' + a + ')');
    g.addColorStop(1, 'rgba(' + warm + ',0)');
    ctx.fillStyle = g;
    ctx.fillRect(-inner.w * 0.55, 0, inner.w * 1.1, inner.h * 2.6);
    ctx.restore();
  }

  var shaftCv = null, shaftKey = '';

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
    var ftint = floraTint();
    baseFlora.forEach(function (f) {
      var p = px(f.x, f.y);
      var dk = depthK(f.y);
      var s = f.s * propScale() * (f.far ? 0.92 : dk.s);
      var sway = Math.sin(time * 1.2 + f.phase) * 0.03 + swayBase;
      if (f.kind === 'tuft') { drawDryTuft(p.x, p.y, s, f.phase); return; }
      if (f.kind === 'snowmound') { drawSnowMound(p.x, p.y, s, f.phase); return; }
      if (f.kind === 'tufsnow') { drawSnowTuft(p.x, p.y, s, f.phase); return; }
      var key = DECO[f.kind] || 'deco:gc-moss';
      var it = A.sprites[key];
      if (!it || !A.spriteAlpha(key)) return;
      A.softShadow(ctx, p.x, p.y + 1.2, 9.5 * s, 2.9 * s, (f.far ? 0.10 : 0.20) * dk.a);
      ctx.save();
      ctx.globalAlpha = f.far ? 0.88 : 1;
      ctx.translate(p.x, p.y);
      ctx.rotate(sway);
      ctx.scale(s, s);
      if (f.kind === 'grass') ctx.rotate((f.tint - 0.5) * 0.9);
      A.sprite(ctx, key, { h: it.dh * (f.kind === 'mushroom' ? 0.45 : 1), tint: ftint });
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
      var wspot = water ? slotPos('water') : null;
      var p = px(water ? wspot.x + (spot.x - 0.5) * 0.16 : spot.x, water ? wspot.y - 0.004 : spot.y);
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
        A.drawFlora(ctx, sp, { x: p.x, y: p.y, s: s, t: time, phase: idx, breeze: breeze, tint: 'aqua' });
        ctx.strokeStyle = 'rgba(200,230,235,.35)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.ellipse(p.x, p.y + 1, 14 * shs, 3 * shs, 0, 0, TAU); ctx.stroke();
      } else {
        A.softShadow(ctx, p.x, p.y + 1, 11 * shs, 3.3 * shs, 0.20);
        A.drawFlora(ctx, sp, { x: p.x, y: p.y, s: s, t: time, phase: idx, breeze: breeze, tint: floraTint() });
      }
    });
  }

  function drawWater(st) {
    syncPondRect();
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

  function soilTint() {
    var id = biomeId();
    if (id === 'snow') return 'rgba(178,200,214,.85)';
    if (id === 'desert') return 'rgba(210,170,112,.9)';
    if (id === 'pond') return 'rgba(104,96,64,.85)';
    return 'rgba(112,82,50,.9)';
  }

  /* 나는 손님이 앉거나 날아오를 때 흩날리는 깃털·잎 부스러기 */
  function spawnMoteBits(x, y, n) {
    var leaf = biomeId() === 'desert' ? 'rgba(206,166,104,.85)'
      : (biomeId() === 'snow' ? 'rgba(228,240,248,.9)' : 'rgba(126,150,92,.8)');
    for (var i = 0; i < n; i++) {
      moteBits.push({ x: x + rand(-7, 7), y: y + rand(-8, 4), vx: rand(-18, 18), vy: rand(-24, -4),
        age: 0, life: rand(0.9, 1.8), r: rand(1.4, 3.2), rot: rand(0, TAU), vr: rand(-3, 3),
        kind: i % 2 ? 'leaf' : 'feather', tint: i % 2 ? leaf : 'rgba(247,243,230,.9)' });
    }
    if (moteBits.length > 80) moteBits.splice(0, moteBits.length - 80);
  }

  /* 땅속 생물이 지나간 굴 자국 — 흙을 헤집은 어둡고 부드러운 궤적 */
  function drawTunnels() {
    if (!tunnels.length) return;
    // 한 생물이 지나간 자취를 하나의 이어진 굴로 그립니다
    var groups = {}, order = [];
    for (var i = 0; i < tunnels.length; i++) {
      var t = tunnels[i];
      if (t.age >= t.life) continue;
      var g = groups[t.id];
      if (!g) { g = groups[t.id] = { pts: [], age: t.age, life: t.life, w: t.w }; order.push(t.id); }
      g.pts.push([t.x1, t.y1], [t.x2, t.y2]);
      g.age = Math.max(g.age, t.age);
      g.w = t.w;
    }
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (var oi = 0; oi < order.length; oi++) {
      var gg = groups[order[oi]];
      if (!gg || gg.pts.length < 2) continue;
      var k = Math.max(0, 1 - gg.age / gg.life);
      if (k <= 0) continue;
      function path(dy) {
        ctx.beginPath();
        ctx.moveTo(gg.pts[0][0], gg.pts[0][1] + (dy || 0));
        for (var pi = 1; pi < gg.pts.length; pi++) ctx.lineTo(gg.pts[pi][0], gg.pts[pi][1] + (dy || 0));
      }
      // 파인 굴 — 어두운 홈
      ctx.strokeStyle = 'rgba(20,12,6,' + (0.42 * k) + ')';
      ctx.lineWidth = gg.w * 1.05; path(0); ctx.stroke();
      // 파낸 흙의 부드러운 결 — 홈 위쪽으로 밝은 테
      ctx.strokeStyle = 'rgba(206,172,118,' + (0.34 * k) + ')';
      ctx.lineWidth = gg.w * 0.5; path(-gg.w * 0.34); ctx.stroke();
      ctx.strokeStyle = 'rgba(248,232,200,' + (0.16 * k) + ')';
      ctx.lineWidth = Math.max(0.7, gg.w * 0.16); path(-gg.w * 0.5); ctx.stroke();
    }
    ctx.restore();
  }

  function drawMoteBits() {
    if (!moteBits.length) return;
    for (var i = 0; i < moteBits.length; i++) {
      var m = moteBits[i];
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - m.age / m.life);
      ctx.translate(m.x, m.y); ctx.rotate(m.rot);
      ctx.fillStyle = m.tint;
      if (m.kind === 'feather') A.ell(ctx, 0, 0, m.r * 1.9, m.r * 0.55, 0.3); else A.ell(ctx, 0, 0, m.r, m.r * 0.62);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawCreatures(st, now) {
    var list = creatures.slice().sort(function (a, b) {
      var pa = creaturePos(a), pb = creaturePos(b);
      return pa.y - pb.y;
    });
    list.forEach(function (c) {
      var p = creaturePos(c);
      var gs = growthScale(c.sp.id);
      var z = c.sp.art.zone;
      var underK = (z === 'under' ? 1.3 : 1);
      // 가까운 앞자리 생물은 조금 크고 또렷하게, 먼 뒤쪽은 작고 은은하게
      var dk = (z === 'ground') ? depthK(c.y) : { t: 0.5, s: 1, a: 1 };
      var us = unit() * gs * underK * dk.s;
      var spr = A.sprites['sp:' + c.sp.id];
      var dh0 = spr ? spr.dh : 20;
      // 점처럼 작던 생물(개미·새우·나비)은 눈에 들어오는 만큼만 키웁니다
      if (dh0 * us < 25) us = 25 / dh0;
      var s = us * (c.sp.art.s || 1);
      var tintNow = c.hidden ? null : lightTint(z);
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
      // 물 위에 떠 있는 개체는 잔물결만
      if (z === 'water') {
        A.softShadow(ctx, p.x, p.y + 2.5 * s, 15 * s, 4 * s, 0.22 * c.alpha, 'water');
        ctx.strokeStyle = 'rgba(230,250,250,' + (0.22 * c.alpha) + ')'; ctx.lineWidth = 0.9;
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
      var frm = c.sp.art.form;
      var jump = 0, sxK = 1, syK = 1, rotK = 0;
      // 개구리·토끼·모래고양이는 폴짝폴짝 — 포물선으로 떠올랐다 내려옵니다
      var hopper = (frm === 'frog' || c.sp.id === 'arctic-hare');
      if (hopper) {
        var hb = ((c.t * (frm === 'frog' ? 1.35 : 1.0) + c.phase) % 1);
        var airborne = hb < 0.62;
        var hk = airborne ? Math.sin(Math.PI * (hb / 0.62)) : 0;
        var moving2 = (anim === 'walk' || anim === 'hop');
        jump = moving2 ? hk * (frm === 'frog' ? 10 : 13) * s : 0;
        syK = moving2 ? (airborne ? 1.05 : 0.93) : 1 + Math.sin(c.t * 2 + c.phase) * 0.012;
        sxK = moving2 && !airborne ? 1.04 : 1;
        rotK = moving2 ? hk * 0.10 * (c.dir > 0 ? 1 : -1) : 0;
      }
      // 나는 손님은 날갯짓 — 상하 리듬과 몸의 기울기
      if (anim === 'fly' || anim === 'hover') {
        var bug = (frm === 'butterfly' || frm === 'dragonfly' || frm === 'firefly' || frm === 'beetle' || frm === 'waterbeetle');
        var hz2 = bug ? 13 : 9;
        var beat = Math.sin(c.t * hz2 + c.phase);
        bobY += beat * (bug ? 1.8 : 1.5) * s;
        syK *= 1 + beat * (bug ? 0.07 : 0.04);
        rotK += Math.sin(c.t * hz2 * 0.5 + c.phase) * (bug ? 0.07 : 0.04);
        rotK += clamp((c.ty - c.y) * 3.2, -0.3, 0.3) * 0.45;
      }
      // 나는 손님이 앉을 자리에 닿는 순간 — 깃털·잎이 흩날립니다
      if (c.prevAnim && c.prevAnim !== anim && !c.hidden && !c.leaving) {
        if ((c.prevAnim === 'fly' || c.prevAnim === 'hover') && c.anim === 'perch') {
          spawnMoteBits(p.x, p.y - 4 * s, 4);
        } else if (c.prevAnim === 'perch' && (c.anim === 'fly' || c.anim === 'hover')) {
          spawnMoteBits(p.x, p.y - 6 * s, 3);
        }
      }
      // 물고기는 몸을 좌우로 흔들며 헤엄칩니다
      if (frm === 'fish' || frm === 'waterbeetle') {
        rotK += Math.sin(c.t * 3.4 + c.phase) * 0.06;
        syK *= 1 + Math.sin(c.t * 6.8 + c.phase) * 0.022;
      }
      // 지렁이는 몸을 늘였다 줄이며 꿈틀거립니다
      if (c.sp.id === 'earthworm') {
        var wv2 = Math.sin(c.t * 2.3 + c.phase);
        sxK *= 1 + wv2 * 0.10;
        syK *= 1 - wv2 * 0.06;
      }
      // 두더지는 흙을 밀어내듯 몸을 부풀립니다
      if (c.sp.id === 'mole') {
        syK *= 1 + Math.sin(c.t * 4.2 + c.phase) * 0.05;
        sxK *= 1 - Math.sin(c.t * 4.2 + c.phase) * 0.03;
      }
      // 개미는 부지런한 잔걸음
      if (frm === 'ant') {
        bobY += Math.abs(Math.sin(c.t * 15 + c.phase)) * 1.2 * s;
        rotK += Math.sin(c.t * 15 + c.phase) * 0.02;
      }
      if (c.startle > 0) jump = -6 * s * (c.startle);
      if (c.pet > 0) jump = -Math.abs(Math.sin(c.t * 9)) * 3 * s;
      if (z === 'ground' || z === 'branch') {
        // 발밑의 부드러운 접지 그림자 — 뜨거나 뛰면 작아지고 옅어집니다
        var lift = Math.max(0, jump) + Math.max(0, -bobY);
        var jk = clamp(1 - lift / (16 * s), 0.30, 1);
        var sway2 = z === 'ground' ? Math.sin(c.t * 2 + c.phase) * 0.8 : 0;
        var shw = Math.min(30 * s, Math.max(8 * s, (spr ? (spr.w / spr.h) * dh0 * s * 0.80 : 11 * s)));
        var shy = shw * 0.30 * jk;
        var scy = p.y + shy * 0.55;
        A.softShadow(ctx, p.x + sway2, scy, shw * jk, shy,
          c.alpha * (0.40 + 0.22 * dk.t) * (0.55 + 0.45 * jk));
        A.softShadow(ctx, p.x + sway2 + shw * 0.06, scy + shy * 0.18, shw * 0.62 * jk, shy * 0.62,
          c.alpha * 0.34 * (0.5 + 0.5 * jk));
      }
      if (z === 'under' || z === 'deepwater') {
        // 어두운 흙·물속에서도 또렷이 보이도록 — 파낸 테와 아주 옅은 빛
        var utint = (z === 'deepwater') ? 'water' : 'soil';
        A.softShadow(ctx, p.x, p.y + 2.5 * s, 17 * s, 4.6 * s, 0.30 * c.alpha, utint);
        A.glow(ctx, 'rgba(255,226,176,1)', p.x, p.y - 8 * s, 30 * s, 0.13 * c.alpha);
      }
      A.drawCreature(ctx, c.sp, {
        x: p.x, y: p.y + bobY - jump, s: us, dir: dir, t: c.t, anim: anim,
        phase: c.phase, blink: c.blink, gaze: gaze, alpha: c.alpha * dk.a, variant: c.variant,
        sx: sxK, sy: syK, rot: rotK, tint: tintNow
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
      c.prevAnim = c.anim;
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
      var dkp = depthK(pos.y);
      var ps = s * (0.94 + 0.12 * dkp.t);
      ctx.save();
      if (dragging) { ctx.shadowColor = 'rgba(60,70,40,.35)'; ctx.shadowBlur = 10; }
      A.softShadow(ctx, p.x, p.y + 2, 21 * ps, 5.4 * ps, dragging ? 0.34 : 0.26);
      A.drawProp(ctx, id, { x: p.x, y: p.y, s: ps, t: time, night: night, tint: floraTint() });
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
    var vg = A.rad(ctx, jar.x + jar.w / 2, jar.y + jar.h * 0.55, jar.h * 0.26, jar.w * 0.78, [[0, 'rgba(0,0,0,0)'], [1, 'rgba(6,14,10,.20)']]);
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
    debugFx: function () { return { tunnels: tunnels.length, motes: moteBits.length, bubbles: bubbles.length }; },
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
    onomas: function () { return onomas.length; },
    resizeNow: function () { resize(); }
  };
}(typeof self !== 'undefined' ? self : this));
