/* 작은 생태계 3D — 탐사정 (비행정 · 잠수정 · 굴착기)
 * 관찰자가 아니라 생태계 속의 작은 물리적 존재가 되어 들어갑니다.
 *   공중·지표 → 프로펠러 비행정(hover drone)
 *   물속      → 전방 서치라이트 잠수정
 *   땅속      → 드릴 굴착기
 * 1인칭(조종석)과 3인칭(기체가 앞에 보이는 시점)을 오갈 수 있고,
 * 기체에도 중력·부력·관성이 걸립니다.
 */
(function (root) {
  'use strict';
  var THREE = root.THREE;
  var T = root.W3Terrain;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function damp(cur, goal, k, dt) { return lerp(cur, goal, Math.min(1, k * dt)); }

  var C = {
    on: false, view: 'tp', form: 'drone',
    x: 10, y: 6, z: 6.5, vx: 0, vy: 0, vz: 0,
    yaw: 0, pitch: 0, roll: 0, speed: 0, alt: 0, depth: 0,
    group: null, forms: {}, spinParts: [], leds: [], light: null,
    headlight: null, docked: false, envT: 0, part: 0, bob: 0,
    sig: 0, lastForm: '', enteredAt: 0
  };

  function mat(color, o) {
    return new THREE.MeshStandardMaterial(Object.assign({
      color: color, roughness: 0.48, metalness: 0.35, flatShading: true
    }, o || {}));
  }
  function mesh(geo, m, x, y, z) {
    var o = new THREE.Mesh(geo, m);
    o.position.set(x || 0, y || 0, z || 0);
    o.castShadow = true;
    return o;
  }

  /* 전조등의 빛기둥 — 등 뒤에서 보이지 않고, 앞쪽 공간에만 잔하게 */
  function makeBeam(hex, len, rad, op) {
    var g = new THREE.ConeGeometry(rad, len, 18, 1, true);
    g.translate(0, -len / 2, 0);
    g.rotateX(Math.PI / 2);
    var m = new THREE.MeshBasicMaterial({
      color: hex, transparent: true, opacity: op == null ? 0.12 : op,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false
    });
    var b = new THREE.Mesh(g, m);
    b.renderOrder = 4;
    return b;
  }

  /* ── 1) 비행정 — 프로펠러 4개 + 착륙 스키드 ─────────── */
  function buildDrone() {
    var g = new THREE.Group();
    var body = new THREE.Group();
    var hull = mat(0xdfe8ea, { roughness: 0.38, metalness: 0.45 });
    var trim = mat(0xc98a4a, { roughness: 0.5, metalness: 0.4 });
    var glass = mat(0x9fd8e8, { roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.72 });
    /* 둥근 몸통 */
    var pod = mesh(new THREE.SphereGeometry(0.13, 14, 10), hull, 0, 0, 0);
    pod.scale.set(1.05, 0.78, 1.35);
    body.add(pod);
    /* 조종석 유리 */
    var can = mesh(new THREE.SphereGeometry(0.085, 12, 9), glass, 0, 0.055, 0.06);
    can.scale.set(1, 0.8, 1.15);
    body.add(can);
    /* 앞 센서 눈 */
    body.add(mesh(new THREE.SphereGeometry(0.028, 8, 6), mat(0x2c3a3e, { emissive: 0x7fe0ff, emissiveIntensity: 0.8 }), 0, 0.005, 0.115));
    /* 금색 띠 */
    var band = mesh(new THREE.TorusGeometry(0.115, 0.012, 6, 16), trim, 0, 0.01, -0.02);
    band.rotation.x = Math.PI / 2;
    body.add(band);
    /* 네 팔 + 프로펠러 */
    var spins = [];
    [[-1, 1], [1, 1], [-1, -1], [1, -1]].forEach(function (s) {
      var arm = mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.17, 5), trim, s[0] * 0.11, 0.03, s[1] * 0.1);
      arm.rotation.z = Math.PI / 2 * s[0] * 0.55;
      arm.rotation.x = s[1] * 0.35;
      body.add(arm);
      var hub = new THREE.Group();
      hub.position.set(s[0] * 0.19, 0.055, s[1] * 0.16);
      var ring = mesh(new THREE.TorusGeometry(0.055, 0.008, 5, 14), hull, 0, 0, 0);
      ring.rotation.x = Math.PI / 2;
      hub.add(ring);
      var blade = new THREE.Group();
      for (var b = 0; b < 2; b++) {
        var bl = mesh(new THREE.BoxGeometry(0.085, 0.004, 0.014), mat(0xf2f6f4, { roughness: 0.6 }), 0, 0, 0);
        bl.rotation.y = b * Math.PI / 2;
        blade.add(bl);
      }
      hub.add(blade);
      spins.push(blade);
      body.add(hub);
    });
    /* 착륙 스키드 */
    [-1, 1].forEach(function (s) {
      var skid = mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.24, 5), trim, s * 0.08, -0.105, 0);
      skid.rotation.x = Math.PI / 2;
      body.add(skid);
      [-0.08, 0.08].forEach(function (zz) {
        var leg = mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.07, 5), trim, s * 0.08, -0.07, zz);
        body.add(leg);
      });
    });
    /* 전조등 빛기둥 */
    var beamD = makeBeam(0xcdeaff, 1.6, 0.34, 0.10);
    beamD.position.set(0, 0.02, 0.12);
    body.add(beamD);
    g.userData.beam = beamD;
    /* 아래쪽 관찰등 */
    var lamp = new THREE.PointLight(0xbfe8ff, 0.0, 1.6, 2);
    lamp.position.set(0, -0.1, 0.06);
    body.add(lamp);
    g.add(body);
    g.userData.spins = spins;
    g.userData.lamp = lamp;
    return g;
  }

  /* ── 2) 잠수정 — 전방 서치라이트 + 뒤 프로펠러 ───────── */
  function buildSub() {
    var g = new THREE.Group();
    var body = new THREE.Group();
    var hull = mat(0xe8d9a8, { roughness: 0.42, metalness: 0.3 });
    var trim = mat(0x3f7f8a, { roughness: 0.5, metalness: 0.35 });
    var glass = mat(0x9fe8f0, { roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.7 });
    var pod = mesh(new THREE.CylinderGeometry(0.105, 0.12, 0.34, 12), hull, 0, 0, 0);
    pod.rotation.x = Math.PI / 2;
    body.add(pod);
    var nose = mesh(new THREE.SphereGeometry(0.105, 12, 9), hull, 0, 0, 0.17);
    nose.scale.set(1, 1, 0.75);
    body.add(nose);
    /* 조종석 돔 */
    var dome = mesh(new THREE.SphereGeometry(0.075, 12, 9, 0, Math.PI * 2, 0, Math.PI / 2), glass, 0, 0.075, 0.05);
    body.add(dome);
    /* 함교 */
    var tower = mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.09, 8), trim, 0, 0.12, -0.02);
    body.add(tower);
    /* 전방 서치라이트 */
    var lampMat = mat(0xfff6d8, { emissive: 0xfff2c0, emissiveIntensity: 1.6 });
    var lamp = mesh(new THREE.SphereGeometry(0.032, 8, 6), lampMat, 0, -0.01, 0.215);
    body.add(lamp);
    var beamS = makeBeam(0xfff0cc, 2.6, 0.46, 0.14);
    beamS.position.set(0, -0.01, 0.22);
    body.add(beamS);
    g.userData.beam = beamS;
    var spot = new THREE.SpotLight(0xfff2c8, 0, 6, 0.5, 0.6, 1.2);
    spot.position.set(0, -0.01, 0.22);
    var tgt = new THREE.Object3D();
    tgt.position.set(0, -0.4, 2.2);
    body.add(tgt);
    spot.target = tgt;
    body.add(spot);
    /* 꼬리 프로펠러 */
    var tail = new THREE.Group();
    tail.position.set(0, 0, -0.2);
    var blade = new THREE.Group();
    for (var i = 0; i < 3; i++) {
      var bl = mesh(new THREE.BoxGeometry(0.005, 0.075, 0.012), mat(0xf0f4f2), 0, 0, 0);
      bl.rotation.z = i * Math.PI * 2 / 3;
      bl.position.y = 0.035;
      blade.add(bl);
    }
    tail.add(blade);
    tail.add(mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.05, 6), trim, 0, 0, 0).rotateX(Math.PI / 2));
    body.add(tail);
    /* 꼬리 날개 */
    var fin = mesh(new THREE.BoxGeometry(0.005, 0.1, 0.08), trim, 0, 0.03, -0.15);
    body.add(fin);
    /* 좌우 발라스트 핀 */
    [-1, 1].forEach(function (s) {
      var f = mesh(new THREE.BoxGeometry(0.11, 0.008, 0.06), trim, s * 0.13, -0.01, -0.03);
      f.rotation.z = s * 0.18;
      body.add(f);
    });
    g.add(body);
    g.userData.spins = [blade];
    g.userData.lamp = spot;
    g.userData.lampMat = lampMat;
    return g;
  }

  /* ── 3) 굴착기 — 앞 드릴 + 헤드라이트 ───────────────── */
  function buildDrill() {
    var g = new THREE.Group();
    var body = new THREE.Group();
    var hull = mat(0xb9a888, { roughness: 0.55, metalness: 0.35 });
    var steel = mat(0x9aa2a8, { roughness: 0.35, metalness: 0.7 });
    var trim = mat(0x8a5a3a, { roughness: 0.6, metalness: 0.25 });
    var glass = mat(0xbfe8e0, { roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.72 });
    var pod = mesh(new THREE.CylinderGeometry(0.1, 0.11, 0.3, 10), hull, 0, 0, -0.02);
    pod.rotation.x = Math.PI / 2;
    body.add(pod);
    var dome = mesh(new THREE.SphereGeometry(0.085, 12, 9, 0, Math.PI * 2, 0, Math.PI / 2), glass, 0, 0.055, 0.03);
    body.add(dome);
    /* 드릴 */
    var drillGrp = new THREE.Group();
    drillGrp.position.set(0, 0.0, 0.17);
    var cone = mesh(new THREE.ConeGeometry(0.075, 0.22, 9), steel, 0, 0, 0.1);
    cone.rotation.x = Math.PI / 2;
    drillGrp.add(cone);
    var flute = new THREE.Group();
    for (var i = 0; i < 3; i++) {
      var fl = mesh(new THREE.TorusGeometry(0.062 - i * 0.014, 0.008, 4, 12), mat(0x7f878c, { metalness: 0.8 }), 0, 0, 0.04 + i * 0.06);
      flute.add(fl);
    }
    drillGrp.add(flute);
    body.add(drillGrp);
    /* 헤드라이트 */
    var lampMat = mat(0xfff4d0, { emissive: 0xffe9a8, emissiveIntensity: 1.4 });
    var lamp = mesh(new THREE.SphereGeometry(0.026, 8, 6), lampMat, 0, 0.075, 0.14);
    body.add(lamp);
    var beamDr = makeBeam(0xffdca8, 3.0, 0.55, 0.13);
    beamDr.position.set(0, 0.07, 0.26);
    body.add(beamDr);
    g.userData.beam = beamDr;
    var spot = new THREE.SpotLight(0xffeec0, 0, 12, 0.95, 0.86, 1.25);
    spot.position.set(0, 0.07, 0.14);
    var tgt = new THREE.Object3D();
    tgt.position.set(0, -0.2, 2.4);
    body.add(tgt);
    spot.target = tgt;
    body.add(spot);
    /* 기체를 감싸는 은은한 작업등 — 굴 벽이 사방에서 보이게 */
    var glow = new THREE.PointLight(0xffd8ac, 0, 7.5, 1.3);
    glow.position.set(0, 0.02, 0.02);
    body.add(glow);
    /* 옆 트레드 */
    [-1, 1].forEach(function (s) {
      var tr = mesh(new THREE.BoxGeometry(0.035, 0.075, 0.26), trim, s * 0.105, -0.055, -0.02);
      body.add(tr);
      for (var k = -2; k <= 2; k++) {
        var lug = mesh(new THREE.BoxGeometry(0.04, 0.012, 0.02), steel, s * 0.105, -0.085, k * 0.05);
        body.add(lug);
      }
    });
    /* 뒤쪽 마감 — 빈 원판 대신 후미 해치·배기구·후미등 */
    var hatch = mesh(new THREE.CylinderGeometry(0.075, 0.078, 0.02, 12), mat(0x7d5c3c, { roughness: 0.7, metalness: 0.3 }), 0, -0.005, -0.17);
    hatch.rotation.x = Math.PI / 2;
    body.add(hatch);
    var hatchRing = mesh(new THREE.TorusGeometry(0.082, 0.008, 5, 16), steel, 0, -0.005, -0.165);
    body.add(hatchRing);
    [-1, 1].forEach(function (s) {
      body.add(mesh(new THREE.SphereGeometry(0.012, 7, 5), mat(0xffd9a0, { emissive: 0xffb060, emissiveIntensity: 0.9 }), s * 0.055, 0.045, -0.165));
    });
    /* 뒤 배기 */
    var ex = new THREE.Group();
    ex.position.set(0, 0.02, -0.19);
    for (var j = 0; j < 2; j++) {
      var bl = mesh(new THREE.BoxGeometry(0.005, 0.05, 0.01), steel, 0, 0, 0);
      bl.rotation.z = j * Math.PI / 2;
      ex.add(bl);
    }
    body.add(ex);
    g.add(body);
    g.userData.spins = [flute, ex];
    g.userData.lamp = spot;
    g.userData.glow = glow;
    g.userData.lampMat = lampMat;
    return g;
  }

  function init(W) {
    if (W) C.world = W;
    if (C.group) return C;
    C.group = new THREE.Group();
    C.group.visible = false;
    C.group.renderOrder = 3;
    C.group.userData.craft = true;
    C.forms.drone = buildDrone();
    C.forms.sub = buildSub();
    C.forms.drill = buildDrill();
    Object.keys(C.forms).forEach(function (k) {
      var f = C.forms[k];
      f.visible = false;
      C.group.add(f);
    });
    W.scene3.add(C.group);
    setForm('drone', true);
    return C;
  }

  function setForm(f, silent) {
    if (!C.forms[f]) return;
    if (C.form === f && !silent) return;
    Object.keys(C.forms).forEach(function (k) { C.forms[k].visible = (k === f); });
    C.form = f;
    C.sig++;
    if (!silent && C.on && C.group) C.group.scale.setScalar(0.75);
    if (C.on) C.view = C.view;
  }

  /* 환경 판정 — 물속이면 잠수정, 흙속이면 굴착기, 그 밖엔 비행정 */
  function envAt(W, x, y, z) {
    var ter = W.terrain;
    var surf = ter.surfaceY ? ter.surfaceY(x, z) : ter.heightAt(x, z);
    var wtop = 0;
    var cx = clamp(Math.floor(x / T.CELL), 0, T.NX - 1);
    var cz = clamp(Math.floor(z / T.CELL), 0, T.NZ - 1);
    var w = ter.water[cz * T.NX + cx];
    if (w > 0) wtop = w * T.CELL;
    if (wtop > 0 && y < wtop + 0.12 && y > surf - 0.35) return { env: 'water', surf: surf, wtop: wtop };
    if (y < surf - 0.22) return { env: 'under', surf: surf, wtop: wtop };
    return { env: 'air', surf: surf, wtop: wtop };
  }
  function formOf(env) { return env === 'water' ? 'sub' : env === 'under' ? 'drill' : 'drone'; }

  /* 탐사정 출발 — 지금 보던 지점 위에 살짝 떠서 시작합니다 */
  function start(W, opts) {
    opts = opts || {};
    init(W);
    C.on = true;
    C.docked = false;
    C.enteredAt = W.time || 0;
    C.view = opts.view || C.view || 'tp';
    var x = opts.x != null ? opts.x : 10, z = opts.z != null ? opts.z : 6.5;
    var surf = W.terrain.surfaceY ? W.terrain.surfaceY(x, z) : W.terrain.heightAt(x, z);
    C.x = clamp(x, 1.2, T.W - 1.2);
    C.z = clamp(z, 1.2, T.D - 1.2);
    C.y = opts.y != null ? opts.y : surf + 0.55;
    C.vx = C.vy = C.vz = 0;
    C.yaw = opts.yaw != null ? opts.yaw : (opts.yaw === 0 ? 0 : Math.PI * 0.15);
    C.pitch = opts.pitch != null ? opts.pitch : -0.12;
    C.roll = 0;
    C.group.visible = true;
    C.group.scale.setScalar(1);
    var e = envAt(W, C.x, C.y, C.z);
    setForm(formOf(e.env));
    syncMesh();
    return state(W);
  }

  function stop(W) {
    C.on = false;
    C.docked = false;
    if (C.group) C.group.visible = false;
    return false;
  }

  function setView(v, W) {
    if (v !== 'fp' && v !== 'tp') v = C.view === 'fp' ? 'tp' : 'fp';
    C.view = v;
    if (W && C.on) syncMesh();
    return C.view;
  }

  function syncMesh() {
    if (!C.group) return;
    var pure = C.form === 'drill' ? false : true;
    C.group.position.set(C.x, C.y, C.z);
    C.group.rotation.set(0, 0, 0);
    /* 모델의 앞쪽은 +Z — 카메라가 보는 방향(-sin yaw, -cos yaw)과 맞춥니다 */
    C.group.rotateY(C.yaw + Math.PI);
    C.group.rotateX(C.pitch * 0.85);
    C.group.rotateZ(C.roll || 0);
    /* 1인칭일 때는 기체 몸체가 카메라를 감싸 화면을 가리므로 메시만 숨깁니다.
       (조명은 몸체에 달려 있어 그대로 두어야 전방 탐사등이 켜집니다) */
    C.group.visible = C.on;
    var fpNow = C.on && (C.view === 'fp' || C.forceHide);
    Object.keys(C.forms).forEach(function (kk) {
      C.forms[kk].traverse(function (o) { if (o.isMesh) o.visible = !fpNow; });
    });
    /* 빛기둥은 밤·물속·땅속에서만 (낮 공중에서는 보이지 않게) */
    Object.keys(C.forms).forEach(function (kk) {
      var bm = C.forms[kk].userData.beam;
      if (!bm) return;
      bm.visible = C.on && !C.beamOff && kk === C.form && (kk !== 'drone' || nightish());
    });
    if (C.forms[C.form] && C.forms[C.form].userData.lamp) {
      var lamp = C.forms[C.form].userData.lamp;
      if (lamp.isSpotLight) {
        if (C.on) {
          lamp.intensity = C.form === 'sub' ? 3.4 : C.form === 'drill' ? 1.35 : 0;
          if (C.form === 'drill') {
            lamp.angle = 0.95; lamp.penumbra = 0.86; lamp.distance = 12; lamp.decay = 1.25;
          }
        } else lamp.intensity = 0;
      } else if (lamp.isPointLight) {
        lamp.intensity = C.on ? 0.8 : 0;
      }
    }
  }

  function nightish() {
    try { return !!(C.world && C.world.lightLevel && C.world.lightLevel() < 0.75); } catch (e) { return false; }
  }

  /* 기체 주변에 흙이 있으면 밀어내기 — 유리병 벽도 지킵니다 */
  function resolve(W) {
    var ter = W.terrain;
    C.x = clamp(C.x, 0.5, T.W - 0.5);
    C.z = clamp(C.z, 0.5, T.D - 0.5);
    C.y = clamp(C.y, 0.35, T.H - 0.5);
    var cx = clamp(Math.floor(C.x / T.CELL), 0, T.NX - 1);
    var cy = clamp(Math.floor(C.y / T.CELL), 0, T.NY - 1);
    var cz = clamp(Math.floor(C.z / T.CELL), 0, T.NZ - 1);
    if (ter.solid(cx, cy, cz)) {
      /* 흙에 닿으면 그 자리를 파고 들어갑니다(굴착기) */
      if (C.form === 'drill') {
        var n = ter.dig(C.x, C.y, C.z, 0.52);
        if (n) { ter.pendingDig = true; C.dug = (C.dug || 0) + n; }
      } else {
        C.y = Math.max(C.y, (ter.colTop(cx, cz) + 1) * T.CELL + 0.18);
        C.vy = Math.max(0, C.vy);
      }
    }
  }

  /* ── 매 프레임 ─────────────────────────────────────────
   * input: {fwd, strafe, lift, boost, yaw, pitch}  (각 -1..1)
   */
  function update(W, dt, input) {
    if (!C.on || !W || !W.terrain) return null;
    input = input || {};
    C.bob += dt;
    C.envT -= dt;

    /* 환경에 따라 형태를 바꿉니다 */
    if (C.envT <= 0) {
      C.envT = 0.2;
      var e0 = envAt(W, C.x, C.y, C.z);
      var want = formOf(e0.env);
      if (want !== C.form) setForm(want);
      C.alt = +(C.y - e0.surf).toFixed(2);
      C.depth = e0.wtop > 0 ? +Math.max(0, e0.wtop - C.y).toFixed(2) : 0;
    }
    var e = envAt(W, C.x, C.y, C.z);
    var env = e.env;

    var yawIn = input.yaw || 0, pitchIn = input.pitch || 0;
    C.yaw -= yawIn * dt * 1.9;
    C.pitch = clamp(C.pitch + pitchIn * dt * 1.5, -1.05, 1.05);

    var cy = Math.cos(C.yaw), sy = Math.sin(C.yaw);
    var fx = -sy * Math.cos(C.pitch), fz = -cy * Math.cos(C.pitch);
    var fy = Math.sin(C.pitch);
    var rx = cy, rz = -sy;
    var fwd = clamp(input.fwd || 0, -1, 1);
    var str = clamp(input.strafe || 0, -1, 1);
    var lift = clamp(input.lift || 0, -1, 1);

    var accel = env === 'water' ? 2.1 : env === 'under' ? 1.7 : 3.0;
    var dragK = env === 'water' ? 2.6 : env === 'under' ? 3.0 : 1.9;
    var maxSp = env === 'water' ? 1.7 : env === 'under' ? 1.6 : 3.1;

    C.vx += (fx * fwd + rx * str) * accel * dt;
    C.vz += (fz * fwd + rz * str) * accel * dt;
    C.vy += fy * fwd * accel * 0.75 * dt;

    if (env === 'air') {
      /* 살짝 뜬 채 호버 — 입력이 없으면 천천히 가라앉습니다 */
      C.vy += (lift * 2.6 - 0.55) * dt;
      C.vy *= Math.pow(0.16, dt);
      C.roll = damp(C.roll, clamp(-str * 0.28, -0.28, 0.28), 4, dt);
    } else if (env === 'water') {
      /* 부력 + 물 저항 */
      var sub = clamp((e.wtop - C.y) / 0.8, 0, 1);
      C.vy += (-lift * 1.9 - 0.22 + sub * 3.1) * dt;
      C.vy *= Math.pow(0.10, dt);
      C.vx *= Math.pow(1 - 0.5, dt);
      C.roll = damp(C.roll, clamp(-str * 0.18, -0.18, 0.18), 3, dt);
    } else {
      /* 땅속 — 드릴이 앞을 파며 무게 없이 떠 있습니다 */
      C.vy += lift * 1.1 * dt;
      C.vy *= Math.pow(0.12, dt);
      C.roll = damp(C.roll, 0, 3, dt);
    }

    var k = Math.pow(0.5, dt * dragK * 0.12);
    C.vx *= k; C.vz *= k;
    var sp = Math.hypot(C.vx, C.vz);
    if (sp > maxSp) { C.vx *= maxSp / sp; C.vz *= maxSp / sp; sp = maxSp; }
    C.vy = clamp(C.vy, -2.6, 2.6);
    C.speed = +Math.hypot(C.vx, C.vy, C.vz).toFixed(2);

    C.x += C.vx * dt;
    C.y += C.vy * dt;
    C.z += C.vz * dt;
    resolve(W);

    /* 굴착기는 앞쪽을 실제로 파냅니다 */
    if (C.form === 'drill') {
      C.digT = (C.digT || 0) - dt;
      if (C.digT <= 0) {
        var speedK = 0.05 + Math.min(1, sp / maxSp) * 0.55;
        C.digT = 0.16;
        var nx = C.x + fx * 0.34, ny = C.y + fy * 0.2, nz = C.z + fz * 0.34;
        var n2 = W.terrain.dig(nx, ny, nz, 0.62);
        /* 기체 몸통 자리도 함께 파서 좁은 굴에 끼지 않게 */
        W.terrain.dig(C.x, C.y, C.z, 0.5);
        if (n2) {
          W.terrain.pendingDig = true;
          if (W.puff) W.puff(nx, ny, nz, 3, 0x8a6a48);
          C.dug = (C.dug || 0) + n2;
        }
      }
    }

    /* 프로펠러·드릴 회전 */
    var spinning = C.group.visible || C.view === 'fp';
    var rate = env === 'air' ? 22 + sp * 5 : env === 'water' ? 9 + sp * 3 : 12 + sp * 4;
    var f0 = C.forms[C.form];
    if (f0 && f0.userData.spins) {
      f0.userData.spins.forEach(function (s, i) {
        if (!s) return;
        s.rotation.z = (s.rotation.z + dt * rate * (i % 2 ? -1 : 1)) % (Math.PI * 2);
      });
    }
    if (C.forms.sub && C.forms.sub.userData.lamp) {
      C.forms.sub.userData.lamp.intensity = C.form === 'sub' ? 3.4 : 0;
    }
    if (C.forms.drill && C.forms.drill.userData.lamp) {
      C.forms.drill.userData.lamp.intensity = C.form === 'drill' ? 1.35 : 0;
    }
    if (C.forms.drill && C.forms.drill.userData.glow) {
      C.forms.drill.userData.glow.intensity = C.form === 'drill' ? 0.55 : 0;
    }
    syncMesh();

    /* 흔적 — 물속 기포, 땅속 흙먼지, 공중 날갯바람 먼지 */
    C.trail = (C.trail || 0) - dt;
    if (C.trail <= 0) {
      C.trail = 0.09;
      var bx = C.x + sy * 0.18, bz = C.z + cy * 0.18;
      if (env === 'water' && W.bubbleAt) {
        W.bubbleAt(bx + (Math.random() - 0.5) * 0.14, C.y + 0.04, bz + (Math.random() - 0.5) * 0.14);
        if (W.puff && sp > 0.9) W.puff(bx, C.y, bz, 1, 0xcfe8f4);
      } else if (env === 'under') {
        if (W.puff && sp > 0.25) W.puff(bx, C.y, bz, 2, 0x8a6a48);
      } else if (W.puff && sp > 1.2) {
        W.puff(bx, C.y - 0.15, bz, 1, 0xbfae8c);
      }
    }
    return C;
  }

  /* 땅속 1인칭(기존 굴 탐험)에서 기체를 눈 위치에 붙입니다 */
  function syncUnder(W, fp) {
    if (!C.on || !fp) return;
    C.x = fp.eye.x; C.y = fp.eye.y; C.z = fp.eye.z;
    C.yaw = fp.yaw; C.pitch = fp.pitch;
    if (C.form !== 'drill') setForm('drill');
    var f0 = C.forms.drill;
    if (f0 && f0.userData.spins) {
      f0.userData.spins.forEach(function (s, i) {
        if (s) s.rotation.z = (s.rotation.z + 0.35 * (i ? -1 : 1)) % (Math.PI * 2);
      });
    }
    syncMesh();
  }

  /* 기체 위치·방향에서 카메라 자리를 계산합니다 */
  function cameraPose(scale) {
    var view = C.view;
    var cy = Math.cos(C.yaw), sy = Math.sin(C.yaw);
    var pitch = C.pitch;
    var dirX = -sy * Math.cos(pitch), dirY = Math.sin(pitch), dirZ = -cy * Math.cos(pitch);
    if (view === 'fp') {
      return {
        pos: { x: C.x, y: C.y + 0.06, z: C.z },
        look: { x: C.x + dirX * 3, y: C.y + 0.06 + dirY * 3, z: C.z + dirZ * 3 },
        fp: true
      };
    }
    var k = scale || 1;
    var back = 2.0 * k, up = 0.52 * k;
    return {
      pos: { x: C.x - dirX * back, y: C.y + up - dirY * back * 0.30, z: C.z - dirZ * back },
      look: { x: C.x + dirX * 0.35, y: C.y + 0.10 + dirY * 0.35, z: C.z + dirZ * 0.35 },
      fp: false
    };
  }

  /* 화면 끌기로 기수를 돌립니다 */
  function turn(dyaw, dpitch) {
    C.yaw += dyaw;
    C.pitch = clamp(C.pitch + dpitch, -1.05, 1.05);
  }

  /* 휠 — 앞뒤 추진 한 번 */
  function push(dir) {
    var sy = Math.sin(C.yaw), cy = Math.cos(C.yaw), cp = Math.cos(C.pitch);
    var force = dir > 0 ? 0.55 : -0.4;
    C.vx += -sy * cp * force;
    C.vz += -cy * cp * force;
    C.vy += Math.sin(C.pitch) * force * 0.6;
    if (C.form === 'air' && dir > 0) C.vy += 0.12;
  }

  function state(W) {
    return {
      on: C.on, form: C.form, view: C.view,
      x: +C.x.toFixed(2), y: +C.y.toFixed(2), z: +C.z.toFixed(2),
      speed: +(C.speed || 0), alt: C.alt || 0, depth: C.depth || 0,
      yaw: +C.yaw.toFixed(2), pitch: +C.pitch.toFixed(2),
      dug: C.dug || 0, sig: C.sig
    };
  }

  root.W3Craft = {
    init: init, start: start, stop: stop, setView: setView, state: state,
    update: update, syncUnder: syncUnder, cameraPose: cameraPose,
    turn: turn, push: push,
    envAt: envAt, formOf: formOf, obj: function () { return C; }
  };
}(typeof window !== 'undefined' ? window : this));
