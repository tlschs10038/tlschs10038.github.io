/* 작은 생태계 3D — 생물·식물·입자
 * 스프라이트가 아니라 실제 3D 메시로 짓습니다. 종마다 몸집·색·움직임이 다릅니다.
 */
(function (root) {
  'use strict';
  var THREE = root.THREE;
  var TAU = Math.PI * 2;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ── 공용 지오메트리 (한 번만) ─────────────────────────── */
  var G = {
    sphere: new THREE.SphereGeometry(1, 12, 9),
    sphereLite: new THREE.SphereGeometry(1, 9, 7),
    box: new THREE.BoxGeometry(1, 1, 1),
    cyl: new THREE.CylinderGeometry(1, 1, 1, 8),
    cone: new THREE.ConeGeometry(1, 1, 7),
    capsule: new THREE.CapsuleGeometry ? new THREE.CapsuleGeometry(1, 1, 4, 9) : new THREE.CylinderGeometry(1, 1, 1, 9),
    disc: new THREE.CircleGeometry(1, 12),
    torus: new THREE.TorusGeometry(1, 0.36, 7, 14)
  };

  var matCache = {};
  function mat(hex, opts) {
    var key = hex + (opts && opts.emissive ? 'e' + opts.emissive + (opts.op ? opts.op : 1) : '');
    if (matCache[key]) return matCache[key];
    var m = new THREE.MeshStandardMaterial({
      color: hex, roughness: opts && opts.rough != null ? opts.rough : 0.82,
      metalness: 0.0, flatShading: !!(opts && opts.flat)
    });
    if (opts && opts.emissive) {
      m.emissive = new THREE.Color(opts.emissive);
      m.emissiveIntensity = opts.op == null ? 1 : opts.op;
    }
    if (opts && opts.transparent) { m.transparent = true; m.opacity = opts.opacity == null ? 0.6 : opts.opacity; }
    matCache[key] = m;
    return m;
  }

  function mesh(geo, material, x, y, z, sx, sy, sz) {
    var m = new THREE.Mesh(geo, material);
    m.position.set(x || 0, y || 0, z || 0);
    m.scale.set(sx == null ? 1 : sx, sy == null ? (sx == null ? 1 : sx) : sy, sz == null ? (sx == null ? 1 : sx) : sz);
    m.castShadow = false; m.receiveShadow = false;
    return m;
  }

  function hex2num(h) {
    if (typeof h === 'number') return h;
    return parseInt(String(h).replace('#', ''), 16);
  }
  function shade(hex, k) {
    var c = new THREE.Color(hex2num(hex));
    c.multiplyScalar(k);
    return c.getHex();
  }
  function mixHex(a, b, t) {
    var c = new THREE.Color(hex2num(a)).lerp(new THREE.Color(hex2num(b)), t);
    return c.getHex();
  }

  /* ══ 생물 모델 ═══════════════════════════════════════════════
     우파루마운틴·동물의 숲 같은 SD(치비) 피규어 느낌으로 짓습니다.
     · 큰 머리 · 통통한 몸 · 짧고 둥근 팔다리
     · 반짝이는 큰 눈(하이라이트 두 점) · 발그레한 볼 · 작은 코와 미소
     · 종마다 다른 귀·꼬리·부리·날개·껍질
     애니메이션에 쓰는 부품 이름은 parts 에 그대로 담습니다.
     (legs / tail / head / body / wings / segs …)                     */

  /* ── 공용 지오메트리 (한 번만) ─────────────────────────── */
  var SG = {
    sph: new THREE.SphereGeometry(1, 26, 20),
    mid: new THREE.SphereGeometry(1, 20, 15),
    lo: new THREE.SphereGeometry(1, 16, 12),
    cap: new THREE.CapsuleGeometry ? new THREE.CapsuleGeometry(1, 1, 6, 18) : new THREE.CylinderGeometry(1, 1, 1, 18),
    cyl: new THREE.CylinderGeometry(1, 1, 1, 18),
    con: new THREE.ConeGeometry(1, 1, 20),
    disc: new THREE.CircleGeometry(1, 26),
    box: new THREE.BoxGeometry(1, 1, 1)
  };

  /* 회전체(라테) — y=-1..1 을 축으로 돌린 뒤 z축이 되도록 눕힙니다 */
  var LATHE = {};
  function latheZ(key, prof, seg) {
    if (!LATHE[key]) {
      var pts = [], N = 26;
      for (var i = 0; i <= N; i++) {
        var y = -1 + 2 * (i / N);
        pts.push(new THREE.Vector2(Math.max(0.0001, prof(y)), y));
      }
      var geo = new THREE.LatheGeometry(pts, seg || 28);
      geo.rotateX(Math.PI / 2);
      LATHE[key] = geo;
    }
    return LATHE[key];
  }
  /* 통통한 알 모양 — 가운데가 가장 두껍고 끝이 둥글게 닫힙니다 */
  function profEgg(y) { return Math.pow(Math.max(0, 1 - Math.pow(Math.abs(y), 2.5)), 0.40); }
  /* 물방울 — 위(앞)가 좁아지는 몸통 */
  function profDrop(y) { return Math.pow(Math.max(0, 1 - Math.pow(Math.abs(y), 2.1)), 0.5) * (0.90 - 0.13 * y); }
  /* 방추형 — 물고기 몸통 */
  function profFish(y) { return Math.pow(Math.max(0, 1 - Math.pow(Math.abs(y), 1.9)), 0.55) * (0.94 - 0.16 * y * y); }
  /* 길쭉한 관 — 지네·도마뱀 꼬리 */
  function profTube(y) { return Math.pow(Math.max(0, 1 - Math.pow(Math.abs(y), 3.2)), 0.32); }

  /* 색을 바른 회전체 — 몸 표면에 무늬를 정점 색으로 입힙니다(비단잉어 무늬 등) */
  function paintedLathe(prof, seg, sc, blobs, baseHex) {
    var pts = [], N = 30;
    for (var i = 0; i <= N; i++) {
      var yy = -1 + 2 * (i / N);
      pts.push(new THREE.Vector2(Math.max(0.0001, prof(yy)), yy));
    }
    var geo = new THREE.LatheGeometry(pts, seg || 28);
    geo.rotateX(Math.PI / 2);
    geo.scale(sc[0], sc[1], sc[2]);
    var pos = geo.attributes.position;
    var col = new Float32Array(pos.count * 3);
    var base = new THREE.Color(baseHex);
    var tmp = new THREE.Color();
    var bc = [], bl = blobs || [];
    bl.forEach(function (b) { bc.push(new THREE.Color(b.c)); });
    for (var v = 0; v < pos.count; v++) {
      var vx = pos.getX(v), vy = pos.getY(v), vz = pos.getZ(v);
      tmp.copy(base);
      for (var b2 = 0; b2 < bl.length; b2++) {
        var B = bl[b2];
        var dx = (vx - B.x) / B.rx, dy = (vy - B.y) / B.ry, dz = (vz - B.z) / B.rz;
        var d2 = dx * dx + dy * dy + dz * dz;
        if (d2 >= 1) continue;
        var w = 1 - d2; w = w * w * (3 - 2 * w);
        tmp.lerp(bc[b2], w * 0.96);
      }
      col[v * 3] = tmp.r; col[v * 3 + 1] = tmp.g; col[v * 3 + 2] = tmp.b;
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    return geo;
  }

  function torusArc(arc, tube, seg) {
    var key = 'ta' + arc.toFixed(2) + '_' + tube + '_' + seg;
    if (!LATHE[key]) LATHE[key] = new THREE.TorusGeometry(1, tube, 8, seg || 26, arc);
    return LATHE[key];
  }

  /* ── 재질 ──────────────────────────────────────────────── */
  var matCache = {};
  function mat(hex, opts) {
    opts = opts || {};
    var key = hex + '|' + (opts.rough == null ? 'd' : opts.rough) + '|' + (opts.emissive || 0) + '|' +
      (opts.op == null ? 1 : opts.op) + '|' + (opts.side || 0) + '|' + (opts.flat ? 1 : 0) + '|' + (opts.metal || 0);
    if (matCache[key]) return matCache[key];
    var m = new THREE.MeshStandardMaterial({
      color: hex,
      roughness: opts.rough == null ? 0.62 : opts.rough,
      metalness: opts.metal || 0.0,
      flatShading: !!opts.flat
    });
    if (opts.emissive) {
      m.emissive = new THREE.Color(opts.emissive);
      m.emissiveIntensity = opts.op == null ? 1 : opts.op;
    }
    if (opts.transparent || opts.op != null) {
      m.transparent = true;
      m.opacity = opts.op == null ? 0.85 : opts.op;
      m.depthWrite = false;
    }
    if (opts.side) m.side = opts.side;
    matCache[key] = m;
    return m;
  }
  var DOUBLE = THREE.DoubleSide;

  function mesh(geo, material, x, y, z, sx, sy, sz) {
    var m = new THREE.Mesh(geo, material);
    m.position.set(x || 0, y || 0, z || 0);
    m.scale.set(sx == null ? 1 : sx, sy == null ? (sx == null ? 1 : sx) : sy, sz == null ? (sx == null ? 1 : sx) : sz);
    m.castShadow = false; m.receiveShadow = false;
    return m;
  }
  /* 캡슐 — 중심 (x,y,z), 반지름 r, 캡까지 포함한 총 길이 len */
  function capsule(mtl, x, y, z, r, len) {
    var m = new THREE.Mesh(SG.cap, mtl);
    m.position.set(x || 0, y || 0, z || 0);
    m.scale.set(r, len / 3, r);
    m.castShadow = false; m.receiveShadow = false;
    return m;
  }
  function grp(parent, x, y, z) {
    var g = new THREE.Group();
    g.position.set(x || 0, y || 0, z || 0);
    if (parent) parent.add(g);
    return g;
  }

  function hex2num(h) {
    if (typeof h === 'number') return h;
    return parseInt(String(h).replace('#', ''), 16);
  }
  function shade(hex, k) {
    var c = new THREE.Color(hex2num(hex));
    c.multiplyScalar(k);
    return c.getHex();
  }
  function mixHex(a, b, t) {
    var c = new THREE.Color(hex2num(a)).lerp(new THREE.Color(hex2num(b)), t);
    return c.getHex();
  }
  function lighten(hex, k) { return mixHex(hex, 0xffffff, k == null ? 0.25 : k); }
  function darken(hex, k) { return mixHex(hex, 0x000000, k == null ? 0.25 : k); }

  /* ── 얼굴 ──────────────────────────────────────────────
     o = { r:눈 반지름, x:눈 간격, y, z, iris, blush, mouth, mouthW, nose, noseColor,
           lashes, brow }
     parts.eyes  : 눈 그룹 (깜박일 때 y 로 눌러 감음)
     parts.happy : 눈웃음(∩ ∩) 그룹 — 기분 좋을 때만 보임          */
  function makeFace(parent, o) {
    o = o || {};
    var er = o.r || 0.05;
    var ex = o.x != null ? o.x : er * 1.55;
    var ey = o.y != null ? o.y : 0;
    var ez = o.z != null ? o.z : er * 2.6;
    var irisCol = o.iris || 0x1d1512;
    var iris = mat(irisCol, { rough: 0.12 });
    var glint = mat(0xffffff, { rough: 0.25, emissive: 0xffffff, op: 0.42, transparent: true });
    var eyes = grp(parent, 0, ey, 0);
    var happy = grp(parent, 0, ey, 0);
    happy.visible = false;
    var lineMat = mat(darken(irisCol, 0.1), { rough: 0.4 });
    [-1, 1].forEach(function (s) {
      /* 눈동자 — 크고 촉촉한 검은 눈 */
      var e = mesh(SG.sph, iris, s * ex, 0, ez, er * 0.92, er * 1.06, er * 0.74);
      eyes.add(e);
      /* 큰 하이라이트 + 작은 하이라이트 */
      eyes.add(mesh(SG.sph, glint, s * ex - er * 0.30, er * 0.40, ez + er * 0.46,
        er * 0.40, er * 0.40, er * 0.30));
      eyes.add(mesh(SG.sph, glint, s * ex + er * 0.34, -er * 0.42, ez + er * 0.42,
        er * 0.20, er * 0.20, er * 0.16));
      /* 눈웃음 — 위로 볼록한 반원 */
      var arc = mesh(torusArc(Math.PI, 0.19, 22), lineMat, s * ex, -er * 0.06, ez + er * 0.44);
      arc.scale.set(er * 1.0, er * 1.0, er * 1.0);
      happy.add(arc);
      if (o.lashes) {
        var lash = mesh(SG.cap, lineMat, s * (ex + er * 0.55), er * 0.62, ez + er * 0.38, er * 0.11, er * 0.34, er * 0.11);
        lash.rotation.z = s * 0.7;
        eyes.add(lash);
      }
    });

    /* 발그레한 볼 */
    var blushCol = o.blush === false ? null : (o.blush || 0xf29a9a);
    var blushes = [];
    if (blushCol) {
      var bm = mat(blushCol, { rough: 0.9, op: 0.80, transparent: true });
      [-1, 1].forEach(function (s) {
        var b = mesh(SG.mid, bm, s * (ex + er * 1.28), -er * 0.78, ez * 0.92,
          er * 0.98, er * 0.56, er * 0.34);
        parent.add(b);
        blushes.push(b);
      });
    }

    /* 작은 코 */
    var nose = null;
    if (o.nose !== false) {
      nose = mesh(SG.sph, mat(o.noseColor || 0x4a3630, { rough: 0.35 }), 0, -er * 0.86, ez + er * 0.42,
        er * 0.44, er * 0.32, er * 0.34);
      parent.add(nose);
    }

    /* 미소 — 아래로 볼록한 반원 */
    var mouth = null;
    if (o.mouth !== false) {
      var mw = o.mouthW != null ? o.mouthW : er * 0.72;
      mouth = mesh(torusArc(Math.PI, 0.22, 20), lineMat, 0, -er * 1.28, ez + er * 0.30);
      mouth.rotation.z = Math.PI;
      mouth.scale.set(mw, mw * 0.85, mw);
      parent.add(mouth);
    }
    return { eyes: eyes, happy: happy, blush: blushes, nose: nose, mouth: mouth, r: er };
  }

  /* 볼주머니(먹이 먹을 때 빵빵) */
  function cheekPuffs(parent, o) {
    o = o || {};
    var r = o.r || 0.05;
    var m = mat(o.color || 0xe8c9a8, { rough: 0.8 });
    var out = [];
    [-1, 1].forEach(function (s) {
      var c = mesh(SG.sph, m, s * (o.x != null ? o.x : r * 1.8), o.y != null ? o.y : -r * 0.4, o.z != null ? o.z : r * 1.1,
        r * 0.75, r * 0.62, r * 0.55);
      c.userData.base = c.scale.clone();
      c.scale.multiplyScalar(0.001);
      c.visible = false;
      parent.add(c);
      out.push(c);
    });
    return out;
  }

  /* 수염 */
  function whiskers(parent, o) {
    o = o || {};
    var m = mat(o.color || 0xffffff, { rough: 1, op: 0.72, transparent: true });
    var out = [];
    [-1, 1].forEach(function (s) {
      for (var i = 0; i < 2; i++) {
        var w = mesh(SG.cyl, m, s * (o.x || 0.10), (o.y || 0) + i * 0.022, o.z || 0.20,
          0.0035, (o.len || 0.13), 0.0035);
        w.rotation.z = s * (Math.PI / 2 - 0.18 - i * 0.12);
        w.rotation.y = s * 0.30;
        parent.add(w);
        out.push(w);
      }
    });
    return out;
  }

  /* 눈알이 달린 더듬이(달팽이) */
  function stalkEye(parent, x, y, z, len, r, irisCol) {
    var g = grp(parent, x, y, z);
    var st = mesh(SG.cyl, mat(0xf0d8c0, { rough: 0.7 }), 0, len * 0.5, 0, r * 0.42, len, r * 0.42);
    g.add(st);
    var eye = mesh(SG.sph, mat(irisCol || 0x1d1512, { rough: 0.12 }), 0, len + r * 0.35, 0, r, r, r * 0.86);
    g.add(eye);
    g.add(mesh(SG.sph, mat(0xffffff, { rough: 0.2, emissive: 0xffffff, op: 0.42, transparent: true }),
      -r * 0.32, len + r * 0.62, r * 0.55, r * 0.38, r * 0.38, r * 0.22));
    return g;
  }

  /* 곡선을 따라 굵기가 변하는 관 — 꼬리·더듬이 같은 매끈한 부품 */
  function taperedTube(ptsArr, rFn, n, radial) {
    n = n || 22; radial = radial || 14;
    var curve = new THREE.CatmullRomCurve3(ptsArr.map(function (p) {
      return new THREE.Vector3(p[0], p[1], p[2]);
    }));
    var frames = curve.computeFrenetFrames(n, false);
    var pos = [], nor = [], uv = [], idx = [];
    for (var i = 0; i <= n; i++) {
      var u = i / n;
      var P = curve.getPoint(u);
      var r = Math.max(0.0001, rFn(u));
      var fi = Math.min(i, n - 1);
      var N = frames.normals[fi], B = frames.binormals[fi];
      for (var j = 0; j <= radial; j++) {
        var v = (j / radial) * Math.PI * 2;
        var cx = Math.cos(v), sx = Math.sin(v);
        var nx = N.x * cx + B.x * sx, ny = N.y * cx + B.y * sx, nz = N.z * cx + B.z * sx;
        pos.push(P.x + nx * r, P.y + ny * r, P.z + nz * r);
        var L = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
        nor.push(nx / L, ny / L, nz / L);
        uv.push(u, j / radial);
      }
    }
    for (var i2 = 0; i2 < n; i2++) {
      for (var j2 = 0; j2 < radial; j2++) {
        var a = i2 * (radial + 1) + j2, b = a + radial + 1;
        idx.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    return geo;
  }

  /* 꼬리 — 점들을 따라 둥근 덩어리를 이어 붙입니다(복슬복슬) */
  function tailChain(mtl, tipMtl, pts, radii) {
    var g = new THREE.Group();
    for (var i = 0; i < pts.length; i++) {
      var p = pts[i], r = radii[i];
      var m = mesh(SG.sph, i >= pts.length - 1 && tipMtl ? tipMtl : mtl, p[0], p[1], p[2], r, r * 0.96, r * 0.92);
      g.add(m);
    }
    return g;
  }

  var FORM_SCALE = {
    mammal: 1.0, bird: 0.95, fish: 0.85, frog: 0.9, salamander: 0.95, snail: 0.85, worm: 1.0,
    ant: 0.55, beetle: 0.6, ladybug: 0.5, waterbeetle: 0.55, longhorn: 0.6,
    butterfly: 0.6, dragonfly: 0.65, firefly: 0.5, cricket: 0.55, cicada: 0.5
  };

  /* ══ 포유류 ════════════════════════════════════════════
     큰 머리 · 통통한 몸 · 짧은 다리 · 종마다 다른 귀와 꼬리.
     주둥이는 따로 튀어나오지 않게 하고 코·입만 얼굴에 붙입니다. */
  function buildMammal(c, flags, opt) {
    opt = opt || {};
    var g = new THREE.Group();
    var p = mat(c[0], { rough: 0.52 });
    var sec = mat(c[1], { rough: 0.58 });
    var acc = mat(c[2], { rough: 0.5 });
    var inner = mat(mixHex(0xf59a9a, c[0], 0.16), { rough: 0.75 });
    var pink = mat(0xe07f8a, { rough: 0.4 });
    var hK = opt.headK || 1, eK = opt.eyeK || 1;
    var heavy = flags.heavy ? 1.07 : 1;
    var hr = 0.203 * hK * (flags.heavy ? 1.02 : 1);

    /* ── 몸통 : 아래가 통통한 알 ── */
    var body = mesh(latheZ('egg', profEgg), p, 0, 0.268, -0.02, 0.174 * heavy, 0.146 * heavy, 0.196 * heavy);
    g.add(body);
    /* 가슴의 밝은 털 */
    g.add(mesh(SG.mid, mat(mixHex(c[0], c[1], 0.55), { rough: 0.62 }), 0, 0.238, 0.128, 0.064 * heavy, 0.052 * heavy, 0.050 * heavy));

    /* ── 머리 ── */
    var head = grp(g, 0, 0.448, 0.045);
    head.add(mesh(SG.sph, p, 0, 0, 0, hr * 1.05, hr * 0.99, hr * 0.97));

    /* 얼굴 — 눈·코·입을 머리 표면에 직접 */
    var er = 0.048 * eK;
    var fc = makeFace(head, {
      r: er, x: hr * 0.345, y: hr * 0.06, z: hr * 0.86,
      nose: false, mouth: false, blush: 0xf08f92,
      iris: flags.bigEyes ? 0x14100e : 0x1d1512
    });
    /* 볼 솜털 — 얼굴을 넓고 귀엽게 */
    [-1, 1].forEach(function (s2) {
      head.add(mesh(SG.mid, mat(c[0], { rough: 0.56 }), s2 * hr * 0.72, -hr * 0.22, hr * 0.50,
        hr * 0.30, hr * 0.26, hr * 0.30));
    });
    /* 주둥이 둘레의 밝은 털 (얇게 붙인 패치) */
    head.add(mesh(SG.mid, mat(mixHex(c[0], c[1], 0.45), { rough: 0.6 }), 0, -hr * 0.36, hr * 0.74, hr * 0.24, hr * 0.155, hr * 0.145));
    /* 분홍 코 — 패치 앞면에 */
    head.add(mesh(SG.sph, pink, 0, -hr * 0.29, hr * 0.855, hr * 0.080, hr * 0.060, hr * 0.048));
    /* 미소 */
    var smo = mesh(torusArc(Math.PI, 0.13, 22), mat(0x6b4a3a, { rough: 0.5 }), 0, -hr * 0.47, hr * 0.855);
    smo.rotation.z = Math.PI;
    smo.scale.set(er * 0.78, er * 0.62, er * 0.78);
    head.add(smo);

    /* 수염 */
    if (flags.whiskers) {
      whiskers(head, { x: hr * 0.24, y: -hr * 0.30, z: hr * 0.78, len: hr * 0.62, color: 0xe8e0d0 });
    }

    /* ── 귀 ── */
    var ears = [];
    if (flags.ears === 'long') {
      [-1, 1].forEach(function (s) {
        var e = grp(head, s * hr * 0.40, hr * 0.72, -hr * 0.12);
        var out = mesh(latheZ('ear', profDrop), mat(c[0], { rough: 0.52 }), 0, hr * 0.62, 0,
          hr * 0.27, hr * 1.05, hr * 0.16);
        out.rotation.z = -s * 0.12;
        e.add(out);
        var inn = mesh(SG.mid, inner, 0, hr * 0.60, hr * 0.075, hr * 0.155, hr * 0.78, hr * 0.085);
        inn.rotation.z = -s * 0.12;
        e.add(inn);
        head.add(e);
        ears.push(e);
      });
    } else if (flags.ears === 'cat') {
      [-1, 1].forEach(function (s) {
        var e = grp(head, s * hr * 0.56, hr * 0.74, -hr * 0.04);
        var out = mesh(SG.con, mat(c[0], { rough: 0.52 }), 0, hr * 0.17, 0, hr * 0.44, hr * 0.52, hr * 0.26);
        out.rotation.z = -s * 0.26;
        e.add(out);
        var inn = mesh(SG.con, inner, 0, hr * 0.15, hr * 0.095, hr * 0.26, hr * 0.36, hr * 0.15);
        inn.rotation.z = -s * 0.26;
        e.add(inn);
        head.add(e);
        ears.push(e);
      });
    } else if (flags.ears === 'deer') {
      [-1, 1].forEach(function (s) {
        var e = grp(head, s * hr * 0.68, hr * 0.66, -hr * 0.08);
        var out = mesh(SG.mid, mat(c[0], { rough: 0.52 }), 0, 0, 0, hr * 0.30, hr * 0.42, hr * 0.16);
        out.rotation.z = -s * 0.42;
        e.add(out);
        var inn = mesh(SG.mid, inner, 0, 0, hr * 0.07, hr * 0.19, hr * 0.28, hr * 0.08);
        inn.rotation.z = -s * 0.42;
        e.add(inn);
        head.add(e);
        ears.push(e);
      });
    } else if (flags.ears === 'tiny') {
      [-1, 1].forEach(function (s) {
        head.add(mesh(SG.sph, mat(c[0], { rough: 0.55 }), s * hr * 0.74, hr * 0.58, -hr * 0.12,
          hr * 0.15, hr * 0.14, hr * 0.09));
      });
    } else {
      [-1, 1].forEach(function (s) {
        var e = grp(head, s * hr * 0.66, hr * 0.84, -hr * 0.02);
        e.add(mesh(SG.sph, mat(c[0], { rough: 0.52 }), 0, 0, 0, hr * 0.42, hr * 0.46, hr * 0.20));
        e.add(mesh(SG.mid, inner, 0, -hr * 0.02, hr * 0.115, hr * 0.19, hr * 0.21, hr * 0.08));
        head.add(e);
        ears.push(e);
      });
    }

    /* 뿔(산양) */
    if (flags.horns) {
      [-1, 1].forEach(function (s) {
        var hg = grp(head, s * hr * 0.40, hr * 0.76, -hr * 0.12);
        for (var i = 0; i < 3; i++) {
          hg.add(mesh(SG.sph, mat(0x9a8868, { rough: 0.5 }), s * i * hr * 0.09, hr * (0.09 + i * 0.15), -hr * i * 0.05,
            hr * (0.12 - i * 0.028), hr * (0.14 - i * 0.028), hr * (0.12 - i * 0.028)));
        }
        head.add(hg);
        ears.push(hg);
      });
    }

    /* 눈 주위 무늬(너구리·고라니) */
    if (flags.mask) {
      [-1, 1].forEach(function (s) {
        head.add(mesh(SG.mid, acc, s * hr * 0.37, hr * 0.10, hr * 0.76, er * 1.45, er * 1.20, er * 0.50));
      });
      head.add(mesh(SG.mid, mat(lighten(c[1], 0.45), { rough: 0.7 }), 0, hr * 0.46, hr * 0.74, er * 1.35, hr * 0.06, er * 0.45));
    }

    /* 먹을 때 빵빵해지는 볼주머니 */
    var cheeks = cheekPuffs(head, { r: er, x: er * 2.2, y: -er * 0.9, z: er * 1.2, color: lighten(c[1], 0.12) });

    /* ── 앞발 (가슴 앞에 모은 짧은 팔) ── */
    var arms = [];
    [-1, 1].forEach(function (s) {
      var a = grp(g, s * 0.082 * heavy, 0.250, 0.150);
      a.add(capsule(mat(c[0], { rough: 0.55 }), 0, -0.036, 0.008, 0.036, 0.090));
      a.add(mesh(SG.sph, mat(lighten(c[0], 0.10), { rough: 0.6 }), 0, -0.078, 0.020, 0.040, 0.032, 0.045));
      g.add(a);
      arms.push(a);
    });

    /* ── 다리 ── */
    var legs = [];
    [[-0.084, 0.112], [0.084, 0.112], [-0.100, -0.070], [0.100, -0.070]].forEach(function (lp) {
      var pivot = grp(g, lp[0] * heavy, 0.145, lp[1]);
      pivot.add(capsule(mat(c[0], { rough: 0.55 }), 0, -0.042, 0.0, 0.046, 0.108));
      pivot.add(mesh(SG.sph, mat(lighten(c[0], 0.08), { rough: 0.6 }), 0, -0.098, 0.020, 0.048, 0.032, 0.056));
      g.add(pivot);
      legs.push(pivot);
    });

    /* ── 꼬리 ── */
    var tail = new THREE.Group();
    tail.position.set(0, 0.30, -0.155);
    var tipM = mat(lighten(c[1], 0.45), { rough: 0.6 });
    if (flags.bushy && flags.mask) {
      /* 너구리 — 뒤로 뻗은 굵은 꼬리에 검은 고리 */
      var curveR = [[0, -0.05, 0.02], [0, -0.06, -0.12], [0, -0.02, -0.24], [0, 0.06, -0.33], [0, 0.14, -0.37]];
      tail.add(new THREE.Mesh(taperedTube(curveR, function (u) {
        return 0.040 + 0.052 * Math.sin(Math.PI * Math.min(1, 0.12 + u * 0.92));
      }, 22, 14), mat(lighten(c[0], 0.06), { rough: 0.6 })));
      [0.30, 0.55, 0.80].forEach(function (u, i) {
        var pp = [[0, -0.06, -0.12], [0, -0.02, -0.24], [0, 0.06, -0.33]][i];
        tail.add(mesh(SG.sph, acc, pp[0], pp[1], pp[2], 0.058 - i * 0.008, 0.058 - i * 0.008, 0.030));
      });
    } else if (flags.bushy && flags.whiteTip) {
      /* 여우 — 뒤로 길게 뻗었다 살짝 올라가는 꼬리, 끝은 흰색 */
      var curveF = [[0, -0.07, 0.02], [0, -0.12, -0.10], [0, -0.11, -0.21], [0, -0.05, -0.28], [0, 0.01, -0.315]];
      tail.add(new THREE.Mesh(taperedTube(curveF, function (u) {
        return 0.042 + 0.058 * Math.sin(Math.PI * Math.min(1, 0.10 + u * 0.92));
      }, 24, 16), p));
      tail.add(mesh(SG.sph, tipM, 0, 0.010, -0.318, 0.048, 0.046, 0.050));
    } else if (flags.bushy) {
      /* 다람쥐 — 등 뒤로 크게 말려 올라간 복슬 꼬리 (매끈한 관) */
      var curveS = [[0, -0.05, 0.03], [0, -0.11, -0.09], [0, -0.06, -0.20], [0, 0.08, -0.26],
        [0, 0.24, -0.25], [0, 0.36, -0.18], [0, 0.42, -0.07]];
      tail.add(new THREE.Mesh(taperedTube(curveS, function (u) {
        return 0.050 + 0.082 * Math.sin(Math.PI * Math.min(1, 0.06 + u * 0.94));
      }, 28, 18), mat(lighten(c[0], 0.10), { rough: 0.55 })));
      /* 꼬리 끝 솜 — 관 끝에 붙여 이어지게 */
      tail.add(mesh(SG.sph, mat(lighten(c[0], 0.10), { rough: 0.62 }), 0, 0.412, -0.082, 0.048, 0.048, 0.052));
      /* 꼬리 밑동의 밝은 털 */
      tail.add(new THREE.Mesh(taperedTube([[0, -0.09, -0.02], [0, -0.05, -0.13], [0, 0.02, -0.20]], function (u) {
        return 0.030 * (1 - 0.35 * u);
      }, 12, 10), mat(mixHex(c[0], c[1], 0.55), { rough: 0.7 })));
    } else if (flags.longTail) {
      var curveL = [[0, 0, 0.02], [0, 0.06, -0.12], [0, 0.14, -0.22], [0, 0.24, -0.30], [0, 0.36, -0.34]];
      tail.add(new THREE.Mesh(taperedTube(curveL, function (u) {
        return 0.048 * (1 - 0.62 * u);
      }, 20, 12), p));
      if (flags.stripes) {
        for (var k = 1; k <= 3; k++) {
          tail.add(mesh(SG.sph, acc, 0, 0.06 + k * 0.055, -0.12 - k * 0.062, 0.043, 0.016, 0.020));
        }
      }
    } else if (flags.curl) {
      var ct = mesh(torusArc(Math.PI * 1.45, 0.17, 28), mat(c[0], { rough: 0.55 }), 0, 0.10, -0.10);
      ct.rotation.y = Math.PI / 2;
      ct.rotation.z = 0.35;
      ct.scale.set(0.085, 0.085, 0.085);
      tail.add(ct);
    } else {
      tail.add(mesh(SG.sph, p, 0, 0.014, -0.030, 0.070, 0.066, 0.048));
      tail.add(mesh(SG.sph, tipM, 0, 0.020, -0.082, 0.038, 0.038, 0.026));
    }
    g.add(tail);

    /* 줄무늬(호랑이) */
    if (flags.stripes && !flags.longTail) {
      for (var si = 0; si < 3; si++) {
        var ring = mesh(torusArc(Math.PI * 2, 0.09, 22), acc, 0, 0.30 - si * 0.012, 0.075 - si * 0.115);
        ring.scale.set(0.146 - si * 0.012, 0.140 - si * 0.012, 0.146 - si * 0.012);
        ring.rotation.x = Math.PI / 2;
        g.add(ring);
      }
      head.add(mesh(SG.mid, acc, 0, hr * 0.54, hr * 0.42, hr * 0.065, hr * 0.18, hr * 0.12));
      head.add(mesh(SG.mid, acc, 0, hr * 0.40, hr * 0.70, hr * 0.060, hr * 0.12, hr * 0.10));
    }
    /* 가슴 띠(곰·고라니) */
    if (flags.band) {
      g.add(mesh(SG.mid, acc, 0, 0.255, 0.132, 0.088, 0.068, 0.048));
    }
    /* 날다람쥐 — 옆 날개막 */
    if (flags.membrane) {
      [-1, 1].forEach(function (s) {
        var mem = mesh(SG.mid, mat(mixHex(c[0], c[1], 0.30), { rough: 0.72, op: 0.96, transparent: true }),
          s * 0.150, 0.235, -0.02, 0.070, 0.080, 0.170);
        mem.rotation.z = s * 0.22;
        g.add(mem);
      });
    }
    /* 검은 귀끝 */
    if (flags.blackTip) {
      [-1, 1].forEach(function (s) {
        head.add(mesh(SG.sph, acc, s * hr * 0.40, hr * 1.44, -hr * 0.12, hr * 0.115, hr * 0.14, hr * 0.09));
      });
    }

    g.userData.parts = {
      legs: legs, arms: arms, head: head, tail: tail, body: body,
      eyes: fc.eyes, happy: fc.happy, cheeks: cheeks, ears: ears, blush: fc.blush, mouth: fc.mouth
    };
    return g;
  }

  /* ══ 새 ═══════════════════════════════════════════════
     통통한 물방울 몸통 · 큰 머리 · 짧은 부리 · 겹친 날개 */
  function buildBird(c, flags, opt) {
    opt = opt || {};
    var g = new THREE.Group();
    var p = mat(c[0], { rough: 0.55 });
    var sec = mat(c[1], { rough: 0.60 });
    var acc = mat(c[2], { rough: 0.50 });
    var hK = opt.headK || 1, eK = opt.eyeK || 1;
    var beakCol = flags.duck ? 0xe8a93c : 0xe8b45a;
    var headMat = flags.duck ? sec : p;

    /* 몸통 */
    var body = mesh(latheZ('drop', profDrop), p, 0, 0.265, -0.01, 0.175, 0.205, 0.235);
    g.add(body);
    g.add(mesh(SG.mid, sec, 0, 0.225, 0.085, 0.128, 0.135, 0.140));

    /* 머리 */
    var head = grp(g, 0, 0.455, 0.045);
    var hr = 0.168 * hK;
    head.add(mesh(SG.sph, headMat, 0, 0, 0, hr * 1.03, hr * 1.0, hr * 0.99));
    head.add(mesh(SG.mid, sec, 0, -hr * 0.42, hr * 0.60, hr * 0.62, hr * 0.42, hr * 0.42));

    /* 부리 */
    var beak = grp(head, 0, -hr * 0.12, hr * 0.86);
    if (flags.duck) {
      beak.add(mesh(SG.mid, mat(beakCol, { rough: 0.45 }), 0, -hr * 0.04, hr * 0.26, hr * 0.30, hr * 0.13, hr * 0.36));
    } else if (flags.hooked) {
      var hb = mesh(SG.con, mat(beakCol, { rough: 0.45 }), 0, -hr * 0.04, hr * 0.20, hr * 0.26, hr * 0.30, hr * 0.22);
      hb.rotation.x = Math.PI / 2 + 0.30;
      beak.add(hb);
    } else {
      var bl = flags.longBill ? 0.42 : 0.24;
      var b = mesh(SG.con, mat(beakCol, { rough: 0.45 }), 0, -hr * 0.02, hr * 0.20, hr * 0.24, hr * bl, hr * 0.20);
      b.rotation.x = Math.PI / 2;
      beak.add(b);
    }

    /* 얼굴 */
    var fr = 0.044 * eK;
    var fc = makeFace(head, {
      r: fr, x: fr * 1.72, y: hr * 0.16, z: hr * 0.80,
      nose: false, mouth: false, blush: 0xf0949a
    });

    /* 얼굴 원판(올빼미) */
    if (flags.roundHead) {
      [-1, 1].forEach(function (sd) {
        head.add(mesh(SG.sph, mat(lighten(c[1], 0.42), { rough: 0.85 }), sd * fr * 1.85, hr * 0.12, hr * 0.70,
          fr * 2.1, fr * 2.2, fr * 0.55));
      });
    }
    /* 머리 깃 */
    if (flags.crest) {
      for (var i = 0; i < 3; i++) {
        var cf = mesh(SG.con, acc, (i - 1) * hr * 0.22, hr * 0.88 + Math.abs(i - 1) * hr * 0.08, -hr * 0.04,
          hr * 0.09, hr * 0.34, hr * 0.07);
        cf.rotation.z = (i - 1) * 0.32;
        head.add(cf);
      }
    }
    g.add(head);

    /* 날개 — 몸에 붙인 얇은 두 겹 */
    var wings = [];
    [-1, 1].forEach(function (sd) {
      var pivot = grp(g, sd * 0.145, 0.335, 0.02);
      var w1 = mesh(SG.mid, mat(mixHex(c[1], c[2], 0.30), { rough: 0.6 }), sd * 0.016, -0.015, -0.030, 0.030, 0.098, 0.150);
      w1.rotation.z = sd * 0.14;
      pivot.add(w1);
      var w2 = mesh(SG.mid, acc, sd * 0.012, -0.060, -0.050, 0.024, 0.058, 0.130);
      w2.rotation.z = sd * 0.10;
      pivot.add(w2);
      pivot.userData.side = sd;
      g.add(pivot);
      wings.push(pivot);
    });

    /* 꼬리 깃 — 부채 */
    var tail = new THREE.Group();
    tail.position.set(0, 0.235, -0.215);
    var tn = flags.fanTail ? 5 : 3;
    for (var k = 0; k < tn; k++) {
      var a = (k - (tn - 1) / 2) * 0.26;
      var tf = mesh(SG.mid, k % 2 ? acc : sec, Math.sin(a) * 0.075, 0.005, -0.075,
        0.026, 0.016, 0.105);
      tf.rotation.y = a * 0.55;
      tf.rotation.x = -0.30;
      tail.add(tf);
    }
    g.add(tail);

    /* 다리 */
    var legs = [];
    [-1, 1].forEach(function (sd) {
      var pivot = grp(g, sd * 0.070, 0.150, 0.010);
      pivot.add(mesh(SG.cyl, mat(0xd8a24a, { rough: 0.6 }), 0, -0.055, 0, 0.014, 0.105, 0.014));
      for (var t2 = -1; t2 <= 1; t2++) {
        var toe = mesh(SG.cyl, mat(0xd8a24a, { rough: 0.6 }), t2 * 0.022, -0.108, 0.022, 0.009, 0.048, 0.009);
        toe.rotation.x = 1.2;
        toe.rotation.z = t2 * 0.25;
        pivot.add(toe);
      }
      g.add(pivot);
      legs.push(pivot);
    });

    g.userData.parts = {
      wings: wings, head: head, legs: legs, body: body, tail: tail,
      eyes: fc.eyes, happy: fc.happy, blush: fc.blush
    };
    return g;
  }

  /* ══ 물고기 ═══════════════════════════════════════════
     방추형 몸 · 비단잉어 무늬 · 살랑이는 지느러미 · 납작하게 붙은 맑은 눈 */
  function buildFish(c, flags, opt) {
    opt = opt || {};
    var g = new THREE.Group();
    var fg = grp(g, 0, 0.185, 0);
    var sec = mat(lighten(c[1], 0.10), { rough: 0.44 });
    var acc = mat(c[2], { rough: 0.4 });
    var long = flags.long ? 1.45 : 1;
    var eK = opt.eyeK || 1;
    var HL = 0.285 * long;
    var sid = flags.id || '';

    /* 몸통 — 위아래로 둥글고 코 쪽이 살짝 뾰족한 방추형.
       무늬는 몸통 정점 색으로 발라 표면에 딱 붙게 합니다(떠 보이는 판이 없게). */
    var patched = /koi|carp|goldfish|mandarin|bitterling|aurora|ice-fish/.test(sid) || flags.spots;
    var blobs = [];
    if (patched) {
      blobs = [
        { c: c[2], x: 0.020, y: 0.140, z: 0.070 * long, rx: 0.090, ry: 0.075, rz: 0.115 * long },
        { c: c[1], x: -0.028, y: 0.135, z: -0.105 * long, rx: 0.078, ry: 0.070, rz: 0.100 * long },
        { c: c[2], x: 0.012, y: 0.130, z: 0.235 * long, rx: 0.060, ry: 0.060, rz: 0.080 * long },
        { c: c[1], x: 0.040, y: 0.120, z: -0.270 * long, rx: 0.046, ry: 0.050, rz: 0.060 * long }
      ];
    }
    var bodyGeo = paintedLathe(profFish, 30, [0.128, 0.168, HL], blobs, c[0]);
    var body = new THREE.Mesh(bodyGeo, new THREE.MeshStandardMaterial({
      color: 0xffffff, vertexColors: !!blobs.length, roughness: 0.34, metalness: 0.0
    }));
    fg.add(body);
    /* 코끝 — 회전체 끝의 작은 구멍을 막는 둥근 캡 */
    fg.add(mesh(SG.mid, mat(c[0], { rough: 0.34 }), 0, 0, HL - 0.020, 0.014, 0.017, 0.014));
    /* 배 — 크림색으로 밝게 받쳐 주는 아랫면 */
    fg.add(mesh(SG.mid, sec, 0, -0.090, 0.03, 0.080, 0.062, 0.172 * long));
    /* 등 — 살짝 어두운 윗면(표면에만 살짝 드러나게) */
    fg.add(mesh(SG.mid, shade(c[0], 0.95), 0, 0.078, -0.02, 0.090, 0.076, 0.184 * long));

    /* 꼬리지느러미 — 둥글게 펼쳐진 부드러운 부채 */
    var tail = new THREE.Group();
    tail.position.set(0, 0, -HL + 0.020);
    (function () {
      var sp = flags.fanTail ? 0.190 : 0.146;
      var sh = new THREE.Shape();
      sh.moveTo(0, 0.014);
      sh.bezierCurveTo(0.022, 0.080, 0.082, 0.122, 0.156 * (sp / 0.146), 0.104 * (sp / 0.146));
      sh.bezierCurveTo(0.182 * (sp / 0.146), 0.064, 0.160 * (sp / 0.146), 0.022, 0.134 * (sp / 0.146), 0.000);
      sh.bezierCurveTo(0.160 * (sp / 0.146), -0.022, 0.182 * (sp / 0.146), -0.064, 0.156 * (sp / 0.146), -0.104 * (sp / 0.146));
      sh.bezierCurveTo(0.082, -0.122, 0.022, -0.080, 0, -0.014);
      sh.bezierCurveTo(-0.006, 0, -0.006, 0, 0, 0.014);
      var geo = new THREE.ShapeGeometry(sh, 22);
      geo.rotateY(Math.PI / 2);
      tail.add(new THREE.Mesh(geo, mat(mixHex(c[2], c[1], 0.52), { rough: 0.44, op: 0.96, transparent: true, side: DOUBLE })));
      /* 가운데 살 — 옅은 결 */
      var inner = new THREE.Mesh(geo, mat(lighten(c[1], 0.38), { rough: 0.48, op: 0.66, transparent: true, side: DOUBLE }));
      inner.scale.set(0.58, 0.60, 0.62);
      inner.position.z = -0.006;
      tail.add(inner);
    })();
    fg.add(tail);
    /* 꼬리 밑동 — 지느러미가 몸에서 이어져 보이게 */
    fg.add(mesh(SG.mid, mat(c[0], { rough: 0.36 }), 0, 0, -HL + 0.030, 0.030, 0.032, 0.052));

    /* 등지느러미 — 등中线을 따라 부드럽게 솟은 지느러미 */
    (function () {
      var crest = new THREE.Mesh(taperedTube([[0, 0.142, 0.110 * long], [0, 0.148, 0.030 * long],
        [0, 0.142, -0.070 * long], [0, 0.126, -0.180 * long]], function (u) {
        return 0.026 * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, 0.16 + u * 0.84)));
      }, 18, 10), mat(mixHex(c[2], c[1], 0.24), { rough: 0.46, side: DOUBLE }));
      crest.scale.x = 0.30;
      crest.scale.y = flags.spinyFin ? 1.55 : 1;
      fg.add(crest);
    })();

    /* 가슴지느러미 — 옆구리에 붙어 살랑이는 작은 날개 */
    var fins = [];
    [-1, 1].forEach(function (sd) {
      var holder = grp(fg, sd * 0.094, -0.020, 0.070 * long);
      holder.rotation.y = sd * (Math.PI / 2 - 0.42);
      holder.rotation.x = -0.42;
      var f = new THREE.Mesh(SG.disc, mat(lighten(c[1], 0.26), { rough: 0.42, op: 0.84, transparent: true, side: DOUBLE }));
      f.scale.set(0.068, 0.036, 1);
      f.position.z = 0.010;
      holder.add(f);
      fins.push(holder);
    });

    /* 눈 — 옆면에 납작하게 붙은 맑은 눈, 큰 검은 눈동자와 반짝임 */
    var er = 0.033 * eK;
    var ez = 0.148 * long, ex = 0.078;
    var eyes = grp(fg, 0, 0, 0);
    var happy = grp(fg, 0, 0, 0);
    happy.visible = false;
    var iris = mat(0x1b1512, { rough: 0.10 });
    var glint = mat(0xffffff, { rough: 0.22, emissive: 0xffffff, op: 0.5, transparent: true });
    [-1, 1].forEach(function (sd) {
      /* 눈알 — 동글동글한 검은 눈 */
      eyes.add(mesh(SG.sph, iris, sd * ex, 0.044, ez, er * 0.92, er * 1.02, er * 0.74));
      /* 반짝임 두 점 */
      eyes.add(mesh(SG.sph, glint, sd * ex - er * 0.28, 0.060, ez + er * 0.46, er * 0.28, er * 0.28, er * 0.16));
      eyes.add(mesh(SG.sph, glint, sd * ex + er * 0.26, 0.032, ez + er * 0.40, er * 0.13, er * 0.13, er * 0.09));
      var arc = mesh(torusArc(Math.PI, 0.2, 18), iris, sd * (ex + er * 0.16), 0.044, ez + er * 0.24);
      arc.scale.set(er * 0.60, er * 0.60, er * 0.60);
      arc.rotation.y = sd * Math.PI / 2;
      happy.add(arc);
    });
    fg.add(eyes); fg.add(happy);

    /* 입 — 주둥이 끝의 작은 미소 */
    fg.add(new THREE.Mesh(taperedTube([[-0.028, -0.014, HL - 0.046], [-0.014, -0.026, HL - 0.028], [0, -0.030, HL - 0.020],
      [0.014, -0.026, HL - 0.028], [0.028, -0.014, HL - 0.046]], function (u) {
      return 0.0046 + 0.0034 * Math.sin(Math.PI * u);
    }, 14, 8), mat(shade(c[2], 0.80), { rough: 0.5 })));
    if (flags.whisker) {
      [-1, 1].forEach(function (sd) {
        var w = mesh(SG.cyl, mat(0xe8dcc8, { rough: 0.6 }), sd * 0.026, -0.052, HL - 0.022, 0.0045, 0.110, 0.0045);
        w.rotation.x = 1.05; w.rotation.z = sd * 0.5;
        fg.add(w);
      });
    }

    g.userData.parts = { body: body, tail: tail, dorsal: null, eyes: eyes, happy: happy, fins: fins };
    return g;
  }

  /* ══ 개구리 ═══════════════════════════════════════════
     배를 땅에 붙이고 웅크린 넙적한 몸 · 접힌 뒷다리 · 볼록 눈 · 넓은 미소 */
  function buildFrog(c, flags, opt) {
    opt = opt || {};
    var g = new THREE.Group();
    var p = mat(c[0], { rough: 0.5 });
    var sec = mat(lighten(c[1], 0.05), { rough: 0.62 });
    var acc = mat(c[2], { rough: 0.5 });
    var eK = opt.eyeK || 1;

    /* 몸통—— 배를 땅에 붙인 납작하고 넓은 몸 */
    var body = mesh(SG.mid, p, 0, 0.142, -0.015, 0.222, 0.126, 0.230);
    g.add(body);
    /* 등 — 조금 어두운 윗면이 살짝 드러나 이색 등딱지처럼 */
    g.add(mesh(SG.mid, shade(c[0], 0.90), 0, 0.158, -0.020, 0.208, 0.124, 0.216));
    /* 크림색 배 — 앞·아래를 감싸는 둥근 배 */
    g.add(mesh(SG.mid, sec, 0, 0.080, 0.060, 0.176, 0.092, 0.172));

    /* 머리 — 몸 앞에 낮게 붙은 넓은 머리 */
    var head = grp(g, 0, 0.164, 0.126);
    head.add(mesh(SG.mid, p, 0, 0, 0, 0.196, 0.110, 0.150));
    head.add(mesh(SG.mid, shade(c[0], 0.90), 0, 0.014, -0.010, 0.190, 0.104, 0.144));
    /* 턱 밑 크림색 */
    head.add(mesh(SG.mid, sec, 0, -0.066, 0.006, 0.128, 0.038, 0.100));

    /* 볼록 눈 — 머리 위로 솟은 두 눈 */
    var eyes = grp(head, 0, 0, 0);
    var happy = grp(head, 0, 0, 0);
    happy.visible = false;
    var er = 0.057 * eK;
    var iris = mat(0x171210, { rough: 0.10 });
    var glint = mat(0xffffff, { rough: 0.22, emissive: 0xffffff, op: 0.5, transparent: true });
    [-1, 1].forEach(function (s) {
      var ex = s * 0.091, ey = 0.076, ez = 0.024;
      /* 눈두덩 — 머리에서 솟은 둥근 테 */
      head.add(mesh(SG.mid, p, ex, ey - 0.026, ez - 0.020, er * 1.16, er * 1.02, er * 1.02));
      /* 흰자 — 둥글게 솟은 눈알 */
      eyes.add(mesh(SG.sph, mat(0xfbf6e8, { rough: 0.32 }), ex, ey + 0.012, ez + 0.004, er * 0.98, er * 1.00, er * 0.94));
      /* 검은 눈동자 — 앞을 봄 */
      eyes.add(mesh(SG.sph, iris, ex, ey + 0.014, ez + er * 0.66, er * 0.70, er * 0.76, er * 0.56));
      eyes.add(mesh(SG.sph, glint, ex - er * 0.28, ey + er * 0.40, ez + er * 0.94, er * 0.30, er * 0.30, er * 0.18));
      eyes.add(mesh(SG.sph, glint, ex + er * 0.30, ey - er * 0.24, ez + er * 0.86, er * 0.14, er * 0.14, er * 0.10));
      var arc = mesh(torusArc(Math.PI, 0.2, 20), iris, ex, ey + 0.014, ez + er * 0.70);
      arc.scale.set(er * 0.86, er * 0.86, er * 0.86);
      happy.add(arc);
      /* 콧구멍 */
      head.add(mesh(SG.sph, acc, s * 0.035, 0.006, 0.144, 0.0095, 0.0075, 0.008));
    });
    head.add(eyes); head.add(happy);

    /* 입 — 머리 표면을 따라 넓게 벌어진 미소 */
    head.add(new THREE.Mesh(taperedTube([[-0.148, 0.000, 0.098], [-0.102, -0.018, 0.130], [-0.050, -0.030, 0.152],
      [0, -0.034, 0.160], [0.050, -0.030, 0.152], [0.102, -0.018, 0.130], [0.148, 0.000, 0.098]], function (u) {
      return 0.0060 + 0.0055 * Math.sin(Math.PI * u);
    }, 24, 10), mat(0x4a3a30, { rough: 0.5 })));

    /* 볼터치 */
    var bm = mat(0xf58a94, { rough: 0.85, op: 0.9, transparent: true });
    [-1, 1].forEach(function (s) {
      head.add(mesh(SG.mid, bm, s * 0.136, -0.030, 0.084, 0.032, 0.018, 0.013));
    });

    /* 다리 — 앞발 둘 · 뒤에 접힌 큼직한 뒷다리 둘 */
    var legs = [];
    [-1, 1].forEach(function (s) {
      var arm = grp(g, s * 0.108, 0.066, 0.126);
      var au = mesh(SG.cap, mat(lighten(c[0], 0.06), { rough: 0.58 }), 0, -0.026, 0.022, 0.026, 0.082, 0.026);
      au.rotation.x = 1.15;
      arm.add(au);
      for (var t = -1; t <= 1; t++) {
        var toe = mesh(SG.cap, mat(lighten(c[1], 0.02), { rough: 0.65 }), t * 0.022, -0.058, 0.062, 0.011, 0.040, 0.011);
        toe.rotation.x = 0.45;
        toe.rotation.z = t * 0.32;
        arm.add(toe);
      }
      g.add(arm);
      legs.push(arm);
    });
    [-1, 1].forEach(function (s) {
      /* 허벅지 — 몸 옆에 붙여 접은 둥근 덩어리 */
      var hip = grp(g, s * 0.148, 0.108, -0.062);
      hip.add(mesh(SG.mid, shade(c[0], 0.97), 0, 0, 0, 0.100, 0.096, 0.128));
      hip.add(mesh(SG.mid, shade(c[0], 1.03), s * 0.026, 0.014, 0.012, 0.064, 0.062, 0.088));
      g.add(hip);
      legs.push(hip);
      /* 발 — 앞으로 뻗은 발등과 발가락 */
      var foot = grp(g, s * 0.156, 0.038, 0.048);
      var fmesh = mesh(SG.cap, mat(lighten(c[0], 0.06), { rough: 0.58 }), 0, 0, 0.004, 0.030, 0.090, 0.030);
      fmesh.rotation.x = 1.30;
      foot.add(fmesh);
      for (var t2 = -1; t2 <= 1; t2++) {
        var toe2 = mesh(SG.cap, mat(lighten(c[1], 0.02), { rough: 0.65 }), t2 * 0.026, -0.030, 0.048, 0.012, 0.048, 0.012);
        toe2.rotation.x = 0.55;
        toe2.rotation.z = t2 * 0.36;
        foot.add(toe2);
      }
      g.add(foot);
    });

    /* 등 무늬 */
    if (flags.spots || flags.stripes) {
      for (var i = 0; i < 4; i++) {
        g.add(mesh(SG.mid, acc, (i % 2 ? 0.072 : -0.072), 0.214 - Math.abs(i - 1.5) * 0.010, -0.030 - i * 0.062, 0.028, 0.011, 0.032));
      }
      g.add(mesh(SG.mid, acc, 0, 0.246, -0.055, 0.020, 0.010, 0.026));
    }
    g.userData.parts = { body: body, head: head, legs: legs, eyes: eyes, happy: happy };
    return g;
  }

  /* ══ 도롱뇽 ═══════════════════════════════════════════
     통통한 가슴 · 복슬한 아가미 · 짧은 네 다리 · 부드러운 곡선 꼬리 */
  function buildSalamander(c, flags, opt) {
    opt = opt || {};
    var g = new THREE.Group();
    var p = mat(lighten(c[0], 0.14), { rough: 0.46 });
    var sec = mat(lighten(c[1], 0.04), { rough: 0.55 });
    var acc = mat(c[2], { rough: 0.50 });
    var eK = opt.eyeK || 1;
    var finM = mat(mixHex(c[1], 0xfff6e2, 0.45), { rough: 0.50, op: 0.80, transparent: true, side: DOUBLE });
    var gillM = mat(0xffb7a0, { rough: 0.44, side: DOUBLE });
    var gillTip = mat(0xffd8c6, { rough: 0.42, side: DOUBLE });

    /* 몸통 — 통통한 가슴과 배 */
    var body = mesh(SG.mid, p, 0, 0.112, 0.045, 0.112, 0.100, 0.140);
    g.add(body);
    g.add(mesh(SG.mid, p, 0, 0.106, -0.070, 0.098, 0.090, 0.150));
    /* 배 — 크림색 */
    g.add(mesh(SG.mid, sec, 0, 0.070, 0.055, 0.094, 0.068, 0.128));
    g.add(mesh(SG.mid, sec, 0, 0.064, -0.080, 0.078, 0.058, 0.126));

    /* 꼬리 — 뒤로 갈수록 가늘어지는 곡선 꼬리 */
    var tail = new THREE.Group();
    tail.position.set(0, 0.098, -0.185);
    tail.add(new THREE.Mesh(taperedTube([[0, 0, 0], [0, -0.002, -0.058], [0, -0.010, -0.115], [0, -0.026, -0.170]], function (u) {
      return 0.052 * (1 - 0.88 * u);
    }, 16, 12), p));
    /* 꼬리 지느러미 — 위로 옅게 흐르는 프릴 */
    var tf = new THREE.Mesh(taperedTube([[0, 0.020, -0.008], [0, 0.026, -0.070], [0, 0.018, -0.132], [0, 0.004, -0.172]], function (u) {
      return 0.030 * (1 - 0.68 * u);
    }, 14, 10), finM);
    tf.scale.x = 0.30;
    tail.add(tf);
    g.add(tail);

    /* 머리 — 납작하고 둥근 머리 */
    var head = grp(g, 0, 0.118, 0.196);
    head.add(mesh(SG.mid, p, 0, 0, 0, 0.098, 0.078, 0.096));
    head.add(mesh(SG.mid, sec, 0, -0.042, 0.018, 0.070, 0.034, 0.074));
    head.add(mesh(SG.mid, p, 0, -0.012, 0.060, 0.064, 0.046, 0.046));

    /* 볼록 눈 — 머리 위로 살짝 솟은 눈 */
    var eyes = grp(head, 0, 0, 0);
    var happy = grp(head, 0, 0, 0);
    happy.visible = false;
    var er = 0.034 * eK;
    var iris = mat(0x1a1310, { rough: 0.10 });
    var glint = mat(0xffffff, { rough: 0.22, emissive: 0xffffff, op: 0.5, transparent: true });
    [-1, 1].forEach(function (sd) {
      var ex = sd * 0.056, ey = 0.040, ez = 0.026;
      head.add(mesh(SG.mid, p, ex, ey - 0.020, ez - 0.012, er * 1.14, er * 1.04, er * 1.04));
      eyes.add(mesh(SG.sph, mat(0xfbf6e8, { rough: 0.32 }), ex, ey + 0.006, ez + 0.002, er * 0.94, er * 0.96, er * 0.90));
      eyes.add(mesh(SG.sph, iris, ex, ey + 0.008, ez + er * 0.62, er * 0.68, er * 0.74, er * 0.54));
      eyes.add(mesh(SG.sph, glint, ex - er * 0.26, ey + er * 0.40, ez + er * 0.92, er * 0.28, er * 0.28, er * 0.18));
      var arc = mesh(torusArc(Math.PI, 0.2, 18), iris, ex, ey + 0.008, ez + er * 0.66);
      arc.scale.set(er * 0.84, er * 0.84, er * 0.84);
      happy.add(arc);
      /* 콧구멍 */
      head.add(mesh(SG.sph, acc, sd * 0.020, 0.000, 0.098, 0.007, 0.006, 0.006));
    });
    head.add(eyes); head.add(happy);

    /* 미소 */
    head.add(new THREE.Mesh(taperedTube([[-0.048, -0.014, 0.076], [-0.024, -0.028, 0.096], [0, -0.030, 0.102],
      [0.024, -0.028, 0.096], [0.048, -0.014, 0.076]], function (u) {
      return 0.0044 + 0.0040 * Math.sin(Math.PI * u);
    }, 16, 8), mat(0x5a4030, { rough: 0.5 })));

    /* 볼터치 */
    var bm = mat(0xf59a9a, { rough: 0.9, op: 0.70, transparent: true });
    [-1, 1].forEach(function (sd) {
      head.add(mesh(SG.mid, bm, sd * 0.068, -0.020, 0.058, 0.020, 0.011, 0.009));
    });

    /* 아가미 — 머리 뒤에서 부챗살처럼 솟은 복슬 아가미 세 갈래 */
    [-1, 1].forEach(function (sd) {
      for (var k = 0; k < 3; k++) {
        var len = 0.092 - k * 0.010;
        var base = grp(g, sd * 0.054, 0.172 - k * 0.013, 0.150 - k * 0.004);
        base.rotation.z = -sd * (0.52 - k * 0.20);
        base.rotation.x = -0.30 - k * 0.12;
        for (var j = 0; j < 5; j++) {
          var u = j / 4;
          var r = 0.017 * (1 - 0.52 * u);
          base.add(mesh(SG.mid, j === 2 ? gillM : gillTip,
            sd * len * u * 0.52, len * (u * 0.96 - u * u * 0.20), -len * u * 0.42, r, r * 0.94, r));
        }
        g.add(base);
      }
    });

    /* 다리 — 짧고 통통한 네 다리 */
    var legs = [];
    [[-0.082, 0.112, 0.140], [0.082, 0.112, 0.140], [-0.076, 0.104, -0.062], [0.076, 0.104, -0.062]].forEach(function (lp) {
      var sd = lp[0] > 0 ? 1 : -1;
      var pivot = grp(g, lp[0], 0.058, lp[2]);
      pivot.add(mesh(SG.mid, p, 0, 0.010, 0, 0.034, 0.032, 0.042));
      var leg = mesh(SG.cap, mat(lighten(c[0], 0.08), { rough: 0.55 }), sd * 0.026, -0.020, 0.008, 0.019, 0.044, 0.019);
      leg.rotation.z = sd * 0.80;
      pivot.add(leg);
      for (var t3 = -1; t3 <= 1; t3++) {
        var toe = mesh(SG.cap, mat(lighten(c[1], 0.02), { rough: 0.6 }), sd * 0.046 + t3 * 0.014, -0.042, 0.024, 0.008, 0.026, 0.008);
        toe.rotation.x = 0.40;
        toe.rotation.z = sd * 0.34 + t3 * 0.26;
        pivot.add(toe);
      }
      g.add(pivot);
      legs.push(pivot);
    });

    /* 등 점무늬 — 표면에 살짝 얹힌 동글동글한 점 */
    if (flags.spots) {
      var dots = [[-0.038, 0.194, 0.086], [0.042, 0.188, 0.030], [-0.030, 0.176, -0.048],
        [0.034, 0.168, -0.104], [-0.018, 0.152, -0.150]];
      dots.forEach(function (d) {
        g.add(mesh(SG.mid, mat(mixHex(c[2], c[1], 0.28), { rough: 0.45 }), d[0], d[1] - 0.008, d[2], 0.020, 0.010, 0.025));
      });
    }
    g.userData.parts = { head: head, tail: tail, legs: legs, body: body, eyes: eyes, happy: happy };
    return g;
  }

  /* ══ 곤충 ════════════════════════════════════════════ */
  function buildInsect(c, flags, kind) {
    var g = new THREE.Group();
    var p = mat(c[0], { rough: 0.35 });
    var sec = mat(c[1], { rough: 0.45 });
    var acc = mat(c[2], { rough: 0.4 });
    var legs = [];
    var eyes, happy;

    function insectFace(head, r, z) {
      var eyesG = grp(head, 0, 0, 0);
      var hap = grp(head, 0, 0, 0);
      hap.visible = false;
      var ir = mat(0x17120f, { rough: 0.1 });
      var gl = mat(0xffffff, { rough: 0.2, emissive: 0xffffff, op: 0.45, transparent: true });
      [-1, 1].forEach(function (s) {
        eyesG.add(mesh(SG.sph, ir, s * r * 2.0, r * 0.25, z, r * 0.85, r, r * 0.7));
        eyesG.add(mesh(SG.sph, gl, s * r * 2.0 - r * 0.3, r * 0.6, z + r * 0.45, r * 0.34, r * 0.34, r * 0.2));
        var arc = mesh(torusArc(Math.PI, 0.2, 18), ir, s * r * 2.0, r * 0.3, z + r * 0.5);
        arc.scale.set(r * 0.9, r * 0.9, r * 0.9);
        hap.add(arc);
      });
      head.add(eyesG); head.add(hap);
      /* 미소 */
      var mo = mesh(torusArc(Math.PI, 0.2, 16), mat(0x2a1c14, { rough: 0.4 }), 0, -r * 0.9, z + r * 0.15);
      mo.rotation.z = Math.PI;
      mo.scale.set(r * 0.9, r * 0.7, r * 0.9);
      head.add(mo);
      return { eyes: eyesG, happy: hap };
    }
    function antenna(head, r, len, ball) {
      [-1, 1].forEach(function (s) {
        var a = mesh(SG.cyl, acc, s * r * 1.3, r * 1.1 + len * 0.4, r * 0.6, r * 0.13, len, r * 0.13);
        a.rotation.z = s * 0.55;
        a.rotation.x = -0.45;
        head.add(a);
        if (ball) head.add(mesh(SG.sph, acc, s * r * 2.0, r * 1.1 + len * 0.85, r * 0.85, r * 0.3, r * 0.3, r * 0.3));
      });
    }
    /* 다리 — 허벅지·정강이 두 마디를 무릎에서 꺾어 땅을 딛는 모양.
       바늘처럼 곧은 막대기 하나던 다리를 관절 있는 곤충 다리로 바꿉니다. */
    function sixLegs(bodyR, y, sideX, spread) {
      var legMat = mat(0x2f2620, { rough: 0.5 });
      var tipMat = mat(0x1e1813, { rough: 0.6 });
      for (var l = 0; l < 6; l++) {
        var s = l % 2 ? 1 : -1;
        var zp = 0.10 - Math.floor(l / 2) * spread;
        var lp = grp(g, s * sideX * 0.92, y, zp);
        var r1 = bodyR * 0.115, r2 = bodyR * 0.10;
        var len1 = bodyR * 0.62, len2 = bodyR * 0.82;
        /* 허벅지 — 바깥·위로 뻗어 무릎을 만듭니다 */
        var up = capsule(legMat, s * len1 * 0.40, len1 * 0.16, 0, r1, len1);
        up.rotation.z = s * -1.02;
        lp.add(up);
        /* 정강이 — 무릎에서 아래·안쪽으로 꺾입니다 */
        var kn = grp(lp, s * len1 * 0.78, len1 * 0.26, 0);
        var dn = capsule(legMat, s * len2 * 0.06, -len2 * 0.36, 0, r2, len2);
        dn.rotation.z = s * 0.30;
        kn.add(dn);
        /* 발끝 — 땅을 딛는 작은 마디 */
        kn.add(mesh(SG.sph, tipMat, s * len2 * 0.20, -len2 * 0.74, 0, r1 * 0.8, r1 * 0.55, r1 * 1.5));
        lp.userData.knee = kn;
        g.add(lp);
        legs.push(lp);
      }
    }

    if (kind === 'ant') {
      /* 개미 — 머리·가슴·배 세 덩어리 */
      g.add(mesh(SG.sph, p, 0, 0.105, -0.105, 0.075, 0.070, 0.090));
      g.add(mesh(SG.sph, shade(c[0], 1.08), 0, 0.110, 0.005, 0.045, 0.042, 0.048));
      var head = grp(g, 0, 0.120, 0.100);
      head.add(mesh(SG.sph, shade(c[0], 0.95), 0, 0, 0, 0.062, 0.058, 0.055));
      var f = insectFace(head, 0.016, 0.040);
      eyes = f.eyes; happy = f.happy;
      antenna(head, 0.016, 0.075, true);
      sixLegs(0.075, 0.075, 0.055, 0.075);
      /* 겹눈 느낌의 볼 */
      [-1, 1].forEach(function (s) {
        head.add(mesh(SG.sph, mat(0x120e0c, { rough: 0.15 }), s * 0.045, 0.005, 0.030, 0.022, 0.026, 0.020));
      });
    } else {
      /* 등딱지 곤충 */
      var shellR = kind === 'ladybug' ? 0.115 : (kind === 'firefly' ? 0.085 : 0.10);
      var shellMat = kind === 'firefly' ? acc : p;
      var shell = mesh(SG.mid, shellMat, 0, 0.105, -0.015, shellR, shellR * 0.78, shellR * 1.28);
      g.add(shell);
      /* 딱지 날개 이음매 */
      if (kind !== 'firefly') {
        g.add(mesh(SG.box, mat(shade(c[0], 0.55), { rough: 0.4 }), 0, 0.145, -0.015, shellR * 0.035, shellR * 0.28, shellR * 2.3));
      }
      /* 배 쪽 */
      g.add(mesh(SG.mid, shade(c[0], 0.85), 0, 0.062, 0.01, shellR * 0.9, shellR * 0.42, shellR * 1.15));

      /* 머리 */
      var head = grp(g, 0, 0.108, shellR * 1.20);
      head.add(mesh(SG.sph, kind === 'ladybug' ? mat(0x24201c, { rough: 0.3 }) : sec, 0, 0, 0, 0.052, 0.048, 0.042));
      /* 앞가슴판 — 머리와 등딱지 사이의 어두운 마디 */
      if (kind === 'ladybug') {
        g.add(mesh(SG.mid, mat(0x26211c, { rough: 0.35 }), 0, 0.098, shellR * 0.95,
          shellR * 0.58, shellR * 0.42, shellR * 0.34));
      }
      var bf = insectFace(head, 0.014, 0.032);
      eyes = bf.eyes; happy = bf.happy;
      antenna(head, 0.016, 0.06, kind === 'ladybug' || kind === 'longhorn');

      if (kind === 'ladybug' || flags.spots) {
        /* 등딱지 표면을 따라 앉힌 점 — 돔 밖에 둥둥 또 보이지 않게 곡면 위에 붙입니다 */
        var domY = 0.105, domZ = -0.015;
        var spX = shellR, spY = shellR * 0.78, spZ = shellR * 1.28;
        var spotMat = mat(kind === 'ladybug' ? 0x1d1915 : acc, { rough: 0.4 });
        var spots = kind === 'ladybug'
          ? [[0.52, 0.60], [-0.52, 0.60], [1.24, 0.58], [-1.24, 0.58], [2.36, 0.32], [-2.36, 0.32], [0.02, 0.14]]
          : [[0.62, 0.55], [-0.62, 0.55], [2.30, 0.40], [-2.30, 0.40]];
        for (var i = 0; i < spots.length; i++) {
          var ax = spots[i][0], hh = spots[i][1];
          var rr = Math.sqrt(Math.max(0.08, 1 - hh * hh));
          var sR = shellR * (kind === 'ladybug' ? 0.24 : 0.20);
          var sm = mesh(SG.mid, spotMat,
            Math.sin(ax) * spX * rr * 0.90, domY + spY * hh, domZ + Math.cos(ax) * spZ * rr * 0.90,
            sR, sR * 0.38, sR);
          sm.rotation.x = -hh * 0.55;
          g.add(sm);
        }
      }
      if (kind === 'longhorn' || flags.longHorn) {
        [-1, 1].forEach(function (s) {
          var a1 = mesh(SG.cyl, acc, s * 0.030, 0.19, shellR * 1.45, 0.006, 0.19, 0.006);
          a1.rotation.x = -0.85; a1.rotation.z = s * 0.35;
          g.add(a1);
        });
      }
      if (kind === 'firefly') {
        var glow = new THREE.Mesh(SG.sph, new THREE.MeshStandardMaterial({
          color: 0xfff4b0, emissive: 0xffe066, emissiveIntensity: 2.4, roughness: 0.3
        }));
        glow.position.set(0, 0.095, -shellR * 1.15);
        glow.scale.set(0.058, 0.052, 0.070);
        g.add(glow);
        g.userData.glow = glow;
        /* 접힌 날개 */
        [-1, 1].forEach(function (s) {
          g.add(mesh(SG.mid, mat(0xe8f0d8, { rough: 0.4, op: 0.55, transparent: true }), s * 0.045, 0.135, -0.05, 0.012, 0.045, 0.10));
        });
      }
      sixLegs(shellR, 0.062, shellR * 0.85, shellR * 0.72);
      g.userData.elytra = shell;
    }
    g.userData.sizeK = 1.22;
    g.userData.parts = { legs: legs, eyes: eyes, happy: happy };
    return g;
  }

  /* ══ 나비 ════════════════════════════════════════════
     앞·뒷날개 실루엣 · 날개 테두리와 무늬 · 곤봉 더듬이 */
  function buildButterfly(c, flags) {
    var g = new THREE.Group();
    var p = mat(c[0], { rough: 0.55 });
    var sec = mat(c[1], { rough: 0.55 });
    var acc = mat(c[2], { rough: 0.50 });

    /* 몸통 — 가슴은 복슬, 배는 마디 */
    var body = capsule(mat(mixHex(c[1], c[0], 0.25), { rough: 0.6 }), 0, 0, 0.002, 0.019, 0.150);
    body.rotation.x = Math.PI / 2;
    g.add(body);
    for (var i = 0; i < 3; i++) {
      g.add(mesh(SG.mid, shade(c[1], 1.14), 0, 0.001, -0.062 - i * 0.026,
        0.023 - i * 0.004, 0.019, 0.021));
    }
    /* 털복숭이 가슴 */
    g.add(mesh(SG.mid, mat(mixHex(c[0], 0xffffff, 0.35), { rough: 0.85 }), 0, 0.004, 0.048, 0.034, 0.030, 0.040));

    var head = grp(g, 0, 0.004, 0.096);
    head.add(mesh(SG.sph, sec, 0, 0, 0, 0.033, 0.032, 0.031));
    var ir = mat(0x17120f, { rough: 0.1 });
    var gl = mat(0xffffff, { rough: 0.2, emissive: 0xffffff, op: 0.5, transparent: true });
    var eyes = grp(head, 0, 0, 0);
    var happy = grp(head, 0, 0, 0);
    happy.visible = false;
    [-1, 1].forEach(function (s) {
      eyes.add(mesh(SG.sph, ir, s * 0.021, 0.005, 0.019, 0.015, 0.017, 0.013));
      eyes.add(mesh(SG.sph, gl, s * 0.021 - 0.005, 0.012, 0.029, 0.006, 0.006, 0.004));
      var arc = mesh(torusArc(Math.PI, 0.2, 14), ir, s * 0.021, 0.005, 0.028);
      arc.scale.set(0.014, 0.014, 0.014);
      happy.add(arc);
      /* 곤봉 더듬이 — 부드럽게 휘는 채와 동그란 끝 */
      var ant = new THREE.Mesh(taperedTube([[0, 0, 0], [s * 0.014, 0.038, 0.014], [s * 0.030, 0.070, 0.034],
        [s * 0.040, 0.086, 0.054]], function (u) { return 0.0044 * (1 - 0.25 * u); }, 12, 7), mat(0x3a3028, { rough: 0.5 }));
      head.add(ant);
      head.add(mesh(SG.sph, mat(0x3a3028, { rough: 0.4 }), s * 0.041, 0.089, 0.056, 0.0095, 0.0095, 0.0095));
    });
    head.add(eyes); head.add(happy);
    g.add(head);

    /* 날개 — 앞날개(길게 뻗은 끝) · 뒷날개(작고 둥근 로브) 실루엣 */
    var wings = [];
    (function () {
      function foreShape(k) {
        var sh = new THREE.Shape();
        sh.moveTo(0.016, 0.014);
        sh.bezierCurveTo(0.055 * k, 0.100 * k, 0.132 * k, 0.198 * k, 0.214 * k, 0.192 * k);
        sh.bezierCurveTo(0.264 * k, 0.160 * k, 0.258 * k, 0.052 * k, 0.196 * k, 0.000 * k);
        sh.bezierCurveTo(0.150 * k, -0.030 * k, 0.086 * k, -0.024 * k, 0.040 * k, -0.006 * k);
        sh.bezierCurveTo(0.026 * k, -0.002 * k, 0.018, 0.004, 0.016, 0.014);
        return sh;
      }
      function hindShape(k) {
        var sh = new THREE.Shape();
        sh.moveTo(0.014, -0.014);
        sh.bezierCurveTo(0.076 * k, -0.026 * k, 0.152 * k, -0.058 * k, 0.164 * k, -0.124 * k);
        sh.bezierCurveTo(0.172 * k, -0.190 * k, 0.108 * k, -0.248 * k, 0.062 * k, -0.220 * k);
        sh.bezierCurveTo(0.028 * k, -0.196 * k, 0.018 * k, -0.120 * k, 0.014, -0.014);
        return sh;
      }
      function wingMesh(shape, k, color, op, lift) {
        var geo = new THREE.ShapeGeometry(shape, 24);
        geo.rotateX(Math.PI / 2);
        var m = new THREE.Mesh(geo, mat(color, { rough: 0.58, side: DOUBLE, op: op, transparent: true }));
        m.scale.x = k;
        m.position.y = lift || 0;
        return m;
      }

      [-1, 1].forEach(function (s) {
        var pivot = grp(g, 0.008 * s, 0.006, 0.004);
        pivot.scale.set(s * 1.22, 1.18, 1.18);
        /* 테두리 — 살짝 큰 어두운 판을 밑에 깔아 날개 끝 라인을 세웁니다 */
        pivot.add(wingMesh(foreShape(1.028), 1, c[1], 0.96, -0.0035));
        pivot.add(wingMesh(hindShape(1.035), 1, c[1], 0.96, -0.0035));
        /* 앞날개 · 뒷날개 */
        pivot.add(wingMesh(foreShape(1), 1, c[0], 0.98, 0));
        pivot.add(wingMesh(hindShape(1), 1, mixHex(c[0], c[2], 0.45), 0.98, 0));
        /* 날개 무늬 — 앞날개 큰 점, 뒷날개 작은 점 */
        var d1 = new THREE.Mesh(SG.disc, mat(c[2] || c[1], { rough: 0.6, side: DOUBLE }));
        d1.rotation.x = -Math.PI / 2;
        d1.scale.set(0.046, 0.056, 1);
        d1.position.set(0.162, 0.005, 0.108);
        pivot.add(d1);
        var d2 = new THREE.Mesh(SG.disc, mat(0xfbf4e2, { rough: 0.7, side: DOUBLE }));
        d2.rotation.x = -Math.PI / 2;
        d2.scale.set(0.022, 0.026, 1);
        d2.position.set(0.186, 0.006, 0.062);
        pivot.add(d2);
        var d3 = new THREE.Mesh(SG.disc, mat(0xfbf4e2, { rough: 0.7, side: DOUBLE }));
        d3.rotation.x = -Math.PI / 2;
        d3.scale.set(0.018, 0.022, 1);
        d3.position.set(0.086, 0.006, -0.158);
        pivot.add(d3);
        /* 날개 밑동의 어두운 살 */
        pivot.add(mesh(SG.mid, mat(c[1], { rough: 0.6 }), 0.036, 0.004, 0.012, 0.032, 0.006, 0.022));
        pivot.userData.side = s;
        g.add(pivot);
        wings.push(pivot);
      });
    })();

    g.userData.sizeK = 1.45;
    g.userData.parts = { wings: wings, head: head, eyes: eyes, happy: happy };
    return g;
  }

  /* ══ 잠자리 ═════════════════════════════════════════ */
  function buildDragonfly(c, flags) {
    var g = new THREE.Group();
    var p = mat(c[0], { rough: 0.42 });
    var sec = mat(c[1], { rough: 0.45 });
    var acc = mat(c[2], { rough: 0.4 });

    var body = grp(g, 0, 0.01, 0);
    body.add(mesh(SG.mid, p, 0, 0, -0.16, 0.028, 0.026, 0.15));
    body.add(mesh(latheZ('tube', profTube), p, 0, 0, -0.24, 0.024, 0.024, 0.11));
    body.add(mesh(SG.mid, p, 0, 0.005, -0.03, 0.040, 0.038, 0.055));
    for (var i = 0; i < 4; i++) {
      body.add(mesh(SG.mid, acc, 0, 0.012, -0.10 - i * 0.05, 0.017, 0.014, 0.010));
    }
    g.add(body);

    var head = grp(g, 0, 0.02, 0.055);
    head.add(mesh(SG.mid, sec, 0, 0, 0, 0.052, 0.048, 0.042));
    /* 큰 겹눈 두 개 */
    var eyes = grp(head, 0, 0, 0);
    var happy = grp(head, 0, 0, 0);
    happy.visible = false;
    [-1, 1].forEach(function (s) {
      eyes.add(mesh(SG.sph, mat(0x2f6f6a, { rough: 0.15 }), s * 0.035, 0.012, 0.028, 0.032, 0.032, 0.030));
      eyes.add(mesh(SG.sph, mat(0xffffff, { rough: 0.2, emissive: 0xffffff, op: 0.5, transparent: true }),
        s * 0.020, 0.030, 0.048, 0.010, 0.010, 0.006));
      var arc = mesh(torusArc(Math.PI, 0.2, 14), mat(0x203a38, { rough: 0.3 }), s * 0.032, 0.012, 0.050);
      arc.scale.set(0.022, 0.022, 0.022);
      happy.add(arc);
    });
    head.add(eyes); head.add(happy);
    g.add(head);

    /* 날개 4장 — 얇고 투명한 타원 */
    var wings = [];
    [[0.03, 0.16, 0.30], [0.03, 0.16, 0.26]].forEach(function (cfg, row) {
      [-1, 1].forEach(function (s) {
        var pivot = grp(g, 0, 0.03, cfg[0] - row * 0.055);
        var sh = new THREE.Shape();
        sh.moveTo(0, 0);
        sh.bezierCurveTo(cfg[2] * 0.35, 0.075, cfg[2] * 0.95, 0.05, cfg[2], 0.0);
        sh.bezierCurveTo(cfg[2] * 0.9, -0.035, cfg[2] * 0.3, -0.045, 0, 0);
        var geo = new THREE.ShapeGeometry(sh, 16);
        geo.rotateX(-Math.PI / 2);
        var w = new THREE.Mesh(geo, mat(0xdfeef2, { rough: 0.15, op: 0.42, transparent: true, side: DOUBLE }));
        w.scale.x = s;
        pivot.add(w);
        pivot.userData.side = s;
        g.add(pivot);
        wings.push(pivot);
      });
    });
    g.userData.parts = { wings: wings, head: head, eyes: eyes, happy: happy, body: body };
    return g;
  }

  /* ══ 달팽이 ═════════════════════════════════════════ */
  function buildSnail(c, flags) {
    var g = new THREE.Group();
    var p = mat(c[0], { rough: 0.4 });
    var sec = mat(c[1], { rough: 0.55 });
    var acc = mat(c[2], { rough: 0.5 });

    /* 발 — 납작하고 길쭉한 몸 */
    g.add(mesh(SG.mid, sec, 0, 0.045, 0.02, 0.105, 0.052, 0.21));
    g.add(mesh(SG.mid, shade(c[1], 1.04), 0, 0.018, 0.05, 0.095, 0.020, 0.18));

    /* 소용돌이 껍질 — 나선을 따라 도는 관 */
    (function () {
      var N = 90, pts = [];
      for (var i = 0; i <= N; i++) {
        var t = i / N;
        var ang = t * Math.PI * 4.6;
        var rad = 0.115 * (1 - t * 0.92);
        pts.push(new THREE.Vector3(Math.sin(ang) * rad * 0.30, Math.cos(ang) * rad, Math.sin(ang) * rad));
      }
      /* 화면 기준 옆으로 감기도록 축을 눕힘 */
      var curve = new THREE.CatmullRomCurve3(pts);
      var tube = new THREE.TubeGeometry(curve, 120, 0.045, 10, false);
      var sh = new THREE.Mesh(tube, mat(c[0], { rough: 0.38 }));
      sh.position.set(0, 0.155, -0.03);
      sh.rotation.y = 0;
      g.add(sh);
      var inner = new THREE.Mesh(new THREE.TubeGeometry(curve, 90, 0.020, 8, false), mat(lighten(c[0], 0.25), { rough: 0.5 }));
      inner.position.copy(sh.position);
      inner.position.x += 0.028;
      g.add(inner);
      g.userData.shell = sh;
    })();

    /* 머리 */
    var head = grp(g, 0, 0.075, 0.185);
    head.add(mesh(SG.mid, sec, 0, 0, 0, 0.060, 0.050, 0.058));
    /* 눈더듬이 */
    var stalkL = stalkEye(head, -0.030, 0.020, 0.020, 0.075, 0.026, 0x1d1512);
    var stalkR = stalkEye(head, 0.030, 0.020, 0.020, 0.075, 0.026, 0x1d1512);
    /* 작은 더듬이 */
    [-1, 1].forEach(function (s) {
      var a = mesh(SG.cyl, sec, s * 0.018, 0.030, 0.040, 0.005, 0.038, 0.005);
      a.rotation.z = s * 0.3; a.rotation.x = -0.5;
      head.add(a);
    });
    /* 미소 */
    var mo = mesh(torusArc(Math.PI, 0.2, 16), mat(0x6b4a3a, { rough: 0.5 }), 0, -0.024, 0.048);
    mo.rotation.z = Math.PI;
    mo.scale.set(0.030, 0.024, 0.030);
    head.add(mo);
    /* 볼터치 */
    var bm = mat(0xf4a0a0, { rough: 0.9, op: 0.6, transparent: true });
    [-1, 1].forEach(function (s) {
      head.add(mesh(SG.mid, bm, s * 0.048, -0.012, 0.036, 0.022, 0.014, 0.012));
    });

    g.userData.sizeK = 0.78;
    g.userData.parts = { head: head, stalks: [stalkL, stalkR], eyes: null };
    return g;
  }

  /* ══ 지렁이 ═════════════════════════════════════════ */
  function buildWorm(c, flags) {
    /* 마디가 이어진 부드러운 관 — 머리에 귀여운 얼굴.
       마디 위치는 sim 쪽에서 굴을 따라 배치합니다. */
    var g = new THREE.Group();
    var p = mat(c[0], { rough: 0.36 });
    var sec = mat(mixHex(hex2num(c[1]), hex2num(c[0]), 0.35), { rough: 0.32 });
    var tip = mat(shade(c[2], 1.15), { rough: 0.45 });
    var N = 16, LEN = 1.34, segs = [];
    for (var i = 0; i < N; i++) {
      var t = i / (N - 1);
      var body = Math.pow(Math.sin(Math.PI * (0.10 + 0.80 * t)), 0.42);
      var r = 0.096 * (0.50 + 0.52 * body);
      var isBand = (i === 6 || i === 7);
      var m = mesh(SG.mid, isBand ? sec : (i === N - 1 ? tip : p), 0, 0, -t * LEN, r, r * 0.96, r * 1.45);
      m.userData.rad = r;
      m.userData.t = t;
      g.add(m);
      segs.push(m);
    }
    /* 얼굴 — 머리 마디 위치에 sim 이 따라 붙입니다 */
    var face = new THREE.Group();
    var fr = 0.026;
    var eyes = grp(face, 0, 0, 0);
    var gl = mat(0xffffff, { rough: 0.2, emissive: 0xffffff, op: 0.5, transparent: true });
    var ir = mat(0x2a1a16, { rough: 0.12 });
    [-1, 1].forEach(function (s) {
      eyes.add(mesh(SG.sph, ir, s * fr * 1.9, fr * 0.30, fr * 3.8, fr * 0.95, fr * 1.05, fr * 0.7));
      eyes.add(mesh(SG.sph, gl, s * fr * 1.9 - fr * 0.3, fr * 0.7, fr * 3.8 + fr * 0.5, fr * 0.36, fr * 0.36, fr * 0.2));
    });
    face.add(eyes);
    var bm = mat(0xf59a9a, { rough: 0.9, op: 0.7, transparent: true });
    [-1, 1].forEach(function (s) {
      face.add(mesh(SG.mid, bm, s * fr * 3.1, -fr * 0.6, fr * 3.6, fr * 1.1, fr * 0.65, fr * 0.4));
    });
    var mo = mesh(torusArc(Math.PI, 0.2, 16), mat(0x5a3a30, { rough: 0.5 }), 0, -fr * 0.9, fr * 4.0);
    mo.rotation.z = Math.PI;
    mo.scale.set(fr * 0.85, fr * 0.7, fr * 0.85);
    face.add(mo);
    face.visible = true;
    g.add(face);

    g.userData.parts = { segs: segs, face: face, eyes: eyes };
    g.userData.wormLen = LEN;
    return g;
  }

  /* opts.colors : 유전으로 물려받은 [기본, 보조, 점] 색
     opts.scale  : 아기(0.55) → 어린이(0.78) → 어른(1) 크기 배율
     opts.variant: 희귀 변이(알비노·황금·에메랄드·오닉스) 색
     opts.stage  : 0 아기 · 1 어린이 · 2 성체 — 아기는 머리·눈이 더 큽니다 */
  function buildCreatureModel(sp, opts) {
    opts = opts || {};
    var srcCols = (opts.colors && opts.colors.length) ? opts.colors : null;
    if (!srcCols && opts.variant && root.W3Breed && root.W3Breed.paletteOf) {
      srcCols = root.W3Breed.paletteOf(sp, opts.variant);
    }
    var c = (srcCols || sp.art.c || ['#8a8a7a', '#d8d0bc', '#4a4a3a']).map(hex2num);
    var fl = (sp.art.fl || []).join(' ');
    var flags = {
      ears: '',
      bushy: /bushyTail/.test(fl), curl: /curlTail/.test(fl), heavy: /heavy/.test(fl),
      whiskers: /whiskers|whisker/.test(fl), stripes: /stripes|bars/.test(fl), horns: /horns/.test(fl),
      spots: /spots|shellSpots/.test(fl), long: /longBody/.test(fl), duck: /duckBill/.test(fl),
      elytra: /shellSpots/.test(fl), longHorn: /longHorn|longAntennae/.test(fl),
      longTail: /longTail/.test(fl), stubTail: /stubTail|shortTail/.test(fl),
      whiteTip: /whiteTip/.test(fl), blackTip: /blackTip/.test(fl), mask: /mask/.test(fl),
      band: /band/.test(fl), membrane: /membrane/.test(fl), bigEyes: /bigEyes/.test(fl),
      longSnout: /longSnout/.test(fl), crest: /crest/.test(fl), roundHead: /roundHead/.test(fl),
      fanTail: /fanTail/.test(fl), hooked: /hookedBill/.test(fl), longBill: /longBill/.test(fl),
      spinyFin: /spinyFin/.test(fl), cheek: /cheek/.test(fl),
      id: sp.id || ''
    };
    /* 귀 모양 — 종에 따라 (여우·고양이는 뾰족, 토끼는 길게, 고라니는 큰 둥근 귀) */
    var sid = sp.id || '';
    if (/hare|rabbit/.test(sid)) flags.ears = 'long';
    else if (/fox|fennec/.test(sid)) flags.ears = 'cat';
    else if (/gorani|serow/.test(sid)) flags.ears = 'deer';
    else if (/cat/.test(sid)) flags.ears = 'cat';
    else if (/mole/.test(sid)) flags.ears = 'tiny';
    else if (/longEars/.test(fl)) flags.ears = 'long';
    else if (/catEars/.test(fl)) flags.ears = 'cat';
    else flags.ears = 'round';

    /* 아기일수록 머리·눈이 커집니다 */
    var st = opts.stage == null ? 2 : opts.stage;
    var opt = {
      headK: st === 0 ? 1.26 : st === 1 ? 1.11 : 1,
      eyeK: st === 0 ? 1.34 : st === 1 ? 1.14 : 1
    };
    var form = sp.art.form;
    var g;
    if (form === 'worm') g = buildWorm(c, flags);
    else if (form === 'mammal') g = buildMammal(c, flags, opt);
    else if (form === 'bird') g = buildBird(c, flags, opt);
    else if (form === 'fish') g = buildFish(c, flags, opt);
    else if (form === 'frog') g = buildFrog(c, flags, opt);
    else if (form === 'salamander') g = buildSalamander(c, flags, opt);
    else if (form === 'snail') g = buildSnail(c, flags);
    else if (form === 'butterfly') g = buildButterfly(c, flags);
    else if (form === 'dragonfly') g = buildDragonfly(c, flags);
    else if (form === 'ant') g = buildInsect(c, flags, 'ant');
    else if (form === 'ladybug') g = buildInsect(c, flags, 'ladybug');
    else if (form === 'firefly') g = buildInsect(c, flags, 'firefly');
    else if (form === 'longhorn') g = buildInsect(c, flags, 'beetle');
    else if (form === 'cricket' || form === 'cicada') g = buildInsect(c, flags, 'beetle');
    else if (form === 'waterbeetle') g = buildInsect(c, flags, 'beetle');
    else if (form === 'beetle') g = buildInsect(c, flags, 'beetle');
    else g = buildMammal(c, flags, opt);

    var base = (FORM_SCALE[form] || 1) * (sp.art.s || 1) * (form === 'worm' ? 1.05 : 1.45) * (g.userData.sizeK || 1);
    var grow = opts.scale != null ? opts.scale : 1;
    g.scale.setScalar(base * grow);
    g.userData.baseScale = base;
    /* 발밑 접지 그림자 — 허공에 뜨지 않게 */
    var shCv = document.createElement('canvas');
    shCv.width = shCv.height = 64;
    var sc2 = shCv.getContext('2d');
    var gr = sc2.createRadialGradient(32, 32, 2, 32, 32, 31);
    gr.addColorStop(0, 'rgba(20,26,18,0.55)');
    gr.addColorStop(0.55, 'rgba(20,26,18,0.26)');
    gr.addColorStop(1, 'rgba(20,26,18,0)');
    sc2.fillStyle = gr; sc2.fillRect(0, 0, 64, 64);
    var shTex = new THREE.CanvasTexture(shCv);
    var sh = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.0),
      new THREE.MeshBasicMaterial({ map: shTex, transparent: true, depthWrite: false, opacity: 0.9 }));
    sh.rotation.x = -Math.PI / 2;
    sh.position.y = 0.02;
    sh.renderOrder = 1;
    /* 땅속 생물의 그림자는 굴 바닥에 붙여 그립니다(떠 보이지 않게) */
    if (sp.art.zone === 'under') { sh.material.opacity = 0.55; sh.scale.set(0.8, 0.8, 1); sh.visible = false; }
    g.add(sh);
    g.userData.shadow = sh;
    g.userData.form = form;
    return g;
  }

  /* ── 식물 모델 ─────────────────────────────────────────── */
  function buildPlantModelInner(sp, stage) {
    var c = (sp.art.c || ['#5f8a4a', '#8fb06a', '#3f6034']).map(hex2num);
    var form = sp.art.form;
    var g = new THREE.Group();
    var p = mat(c[0]), sec = mat(c[1]), acc = mat(c[2]);
    var k = [0.18, 0.45, 0.75, 1][clamp(stage, 0, 3)];
    if (stage === 0) {
      g.add(mesh(G.sphereLite, mat(0x4a3a26, { rough: 1 }), 0, 0.03, 0, 0.10, 0.04, 0.10));
      g.add(mesh(G.sphereLite, mat(0xd8c08a), 0, 0.06, 0, 0.03, 0.03, 0.045));
      g.userData.h = 0.12;
      return g;
    }
    if (form === 'moss') {
      var n = stage < 2 ? 3 : 7;
      for (var i = 0; i < n; i++) {
        var a = i / n * TAU;
        var r = 0.06 + (i % 3) * 0.05;
        g.add(mesh(G.sphereLite, i % 2 ? p : sec, Math.cos(a) * r, 0.04 + (i % 2) * 0.02, Math.sin(a) * r, 0.09 * k, 0.06 * k, 0.09 * k));
      }
      g.userData.h = 0.16 * k;
      return g;
    }
    if (form === 'fern') {
      var fronds = stage < 2 ? 3 : (stage === 2 ? 5 : 8);
      for (var f = 0; f < fronds; f++) {
        var fa = f / fronds * TAU;
        var leaf = new THREE.Group();
        leaf.rotation.y = fa;
        var stem = mesh(G.cyl, p, 0, 0.30 * k, 0, 0.012, 0.60 * k, 0.012);
        leaf.add(stem);
        for (var l = 0; l < 5; l++) {
          var ly = 0.12 + l * 0.10;
          var size = (0.17 - l * 0.02) * k;
          [-1, 1].forEach(function (s) {
            var lf = mesh(G.sphereLite, l % 2 ? sec : p, s * size * 0.7, ly * k * 1.6, 0, size, 0.035, size * 0.34);
            lf.rotation.z = s * -0.5;
            leaf.add(lf);
          });
        }
        leaf.rotation.z = 0.25;
        g.add(leaf);
      }
      g.userData.h = 0.7 * k;
      return g;
    }
    if (form === 'reed') {
      var h = 1.5 * k;
      g.add(mesh(G.cyl, p, 0, h / 2, 0, 0.022, h, 0.022));
      for (var r2 = 0; r2 < 4; r2++) {
        var a2 = r2 / 4 * TAU;
        var st2 = mesh(G.cyl, sec, Math.cos(a2) * 0.02, h * 0.5, Math.sin(a2) * 0.02, 0.014, h * 0.9, 0.014);
        st2.rotation.z = Math.cos(a2) * 0.18; st2.rotation.x = Math.sin(a2) * 0.18;
        g.add(st2);
      }
      if (stage >= 2) {
        g.add(mesh(G.sphereLite, acc, 0, h + 0.04, 0, 0.05, 0.12, 0.05));
      }
      if (stage >= 3) {
        for (var s3 = -1; s3 <= 1; s3++) g.add(mesh(G.sphereLite, acc, s3 * 0.06, h + 0.10, 0.02, 0.03, 0.08, 0.03));
      }
      g.userData.h = h + 0.2;
      return g;
    }
    if (form === 'waterplant') {
      var pads = stage < 2 ? 2 : 5;
      for (var w = 0; w < pads; w++) {
        var wa = w / pads * TAU + 0.3;
        var pad = mesh(G.cyl, mat(c[2], { rough: 0.8 }), Math.cos(wa) * 0.10 * k, 0.01, Math.sin(wa) * 0.10 * k, 0.16 * k, 0.01, 0.16 * k);
        pad.rotation.y = wa;
        g.add(pad);
      }
      if (stage >= 2) g.add(mesh(G.sphere, p, 0, 0.08 * k, 0, 0.05 * k, 0.06 * k, 0.05 * k));
      if (stage >= 3) {
        for (var pt = 0; pt < 5; pt++) {
          var pa = pt / 5 * TAU;
          g.add(mesh(G.sphere, mat(0xf2d9e6), Math.cos(pa) * 0.06 * k, 0.13 * k, Math.sin(pa) * 0.06 * k, 0.035, 0.02, 0.035));
        }
      }
      g.userData.h = 0.2 * k;
      return g;
    }
    /* 꽃 · 나무 · 그 밖 */
    var treeish = /shrub|tree/.test((sp.art.fl || []).join(' '));
    var stemH = (treeish ? 0.9 : 0.55) * k;
    g.add(mesh(G.cyl, sec, 0, stemH / 2, 0, 0.018 + 0.01 * k, stemH, 0.018 + 0.01 * k));
    var leaves = stage < 2 ? 2 : 4;
    for (var lv = 0; lv < leaves; lv++) {
      var la = lv / leaves * TAU + 0.4;
      var lf2 = mesh(G.sphereLite, lv % 2 ? p : sec, Math.cos(la) * 0.10 * k, stemH * (0.35 + lv * 0.12), Math.sin(la) * 0.10 * k,
        0.09 * k, 0.034, 0.05 * k);
      lf2.rotation.z = Math.cos(la) * 0.5;
      lf2.rotation.x = Math.sin(la) * 0.5;
      g.add(lf2);
    }
    if (stage >= 3) {
      var bloom = new THREE.Group();
      bloom.position.set(0, stemH + 0.02, 0);
      var petals = form === 'flower' ? 6 : 5;
      for (var pp = 0; pp < petals; pp++) {
        var pAng = pp / petals * TAU;
        var petal = mesh(G.sphereLite, p, Math.cos(pAng) * 0.055 * k, 0.01, Math.sin(pAng) * 0.055 * k, 0.045 * k, 0.028, 0.03 * k);
        petal.rotation.y = -pAng;
        bloom.add(petal);
      }
      bloom.add(mesh(G.sphereLite, mat(form === 'flower' && /dandelion/.test((sp.art.fl || []).join(' ')) ? 0xf6efc8 : acc), 0, 0.012, 0, 0.028 * k, 0.02, 0.028 * k));
      g.add(bloom);
      g.userData.bloom = bloom;
    }
    g.userData.h = stemH + 0.12;
    return g;
  }

  /* 뿌리 — 흙속으로 내려간 가는 줄기 (투시·단면에서 보입니다) */
  function addRoots(g, sp, stage) {
    if (!stage) return;
    var h = g.userData.h || 0.3;
    var k = clamp(h / 0.7, 0.4, 1.5);
    var rnd = mulberry32(hex2num((sp.art.c && sp.art.c[2]) || '#5f8a4a') + stage * 7);
    var parts = [], total = 0;
    var n = stage >= 3 ? 4 : 3;
    for (var i = 0; i < n; i++) {
      var ang = (i / n) * TAU + rnd() * 0.9;
      var len = (0.24 + rnd() * 0.26) * k * 1.5;
      var geo = new THREE.CylinderGeometry(0.0028, 0.012, len, 4, 1, true).toNonIndexed();
      geo.translate(0, -len / 2, 0);
      geo.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(
        new THREE.Euler(Math.sin(ang) * 0.85, 0, Math.cos(ang) * 0.85)));
      geo.translate(Math.cos(ang) * 0.03, 0.02, Math.sin(ang) * 0.03);
      parts.push(geo);
      total += geo.attributes.position.count;
    }
    var pos = new Float32Array(total * 3), nor = new Float32Array(total * 3);
    var off = 0;
    parts.forEach(function (p2) {
      pos.set(p2.attributes.position.array, off * 3);
      nor.set(p2.attributes.normal.array, off * 3);
      off += p2.attributes.position.count;
      p2.dispose();
    });
    var rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    rg.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    var roots = new THREE.Mesh(rg, mat(0xa08c69, { rough: 1 }));
    roots.userData.roots = true;
    roots.frustumCulled = false;
    g.add(roots);
  }

  function buildPlantModel(sp, stage) {
    var g = buildPlantModelInner(sp, stage);
    addRoots(g, sp, stage || 0);
    return g;
  }

  /* ── 입자 (먼지 · 물방울 · 꽃가루) ─────────────────────── */
  var _dotTex = null;
  function dotTexture() {
    if (_dotTex) return _dotTex;
    var cv = document.createElement('canvas');
    cv.width = cv.height = 32;
    var c = cv.getContext('2d');
    var g = c.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.45, 'rgba(255,255,255,0.85)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 32, 32);
    _dotTex = new THREE.CanvasTexture(cv);
    return _dotTex;
  }
  function ParticleField(max, color, size, opts) {
    opts = opts || {};
    var geo = new THREE.BufferGeometry();
    var pos = new Float32Array(max * 3);
    var col = new Float32Array(max * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    var mtl = new THREE.PointsMaterial({
      size: size, vertexColors: true, transparent: true, opacity: opts.opacity == null ? 0.95 : opts.opacity,
      depthWrite: false, sizeAttenuation: true, map: dotTexture(), alphaTest: 0.02
    });
    var pts = new THREE.Points(geo, mtl);
    pts.frustumCulled = false;
    this.max = max; this.geo = geo; this.mesh = pts; this.n = 0;
    this.p = [];
    this.color = new THREE.Color(color);
    for (var i = 0; i < max; i++) this.p.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, age: 0, r: 0, g: 0, b: 0, grav: -9.8, size: 1 });
    this.dirty = true;
  }
  ParticleField.prototype.spawn = function (x, y, z, vx, vy, vz, life, col, grav) {
    var q = null;
    for (var i = 0; i < this.max; i++) {
      var p = this.p[i];
      if (p.age >= p.life) { q = p; break; }
    }
    if (!q) { q = this.p[Math.floor(Math.random() * this.max)]; }
    q.x = x; q.y = y; q.z = z; q.vx = vx; q.vy = vy; q.vz = vz;
    q.life = life; q.age = 0; q.grav = grav == null ? -9.8 : grav;
    this.dirty = true;
    var c = col ? new THREE.Color(col) : this.color;
    q.r = c.r; q.g = c.g; q.b = c.b;
  };
  ParticleField.prototype.update = function (dt) {
    /* 살아 있는 입자가 없으면 전체 배열 순회와 버퍼 업로드를 건너뜁니다 */
    if (!this.dirty && this.n === 0) return;
    var arr = this.geo.attributes.position.array;
    var carr = this.geo.attributes.color.array;
    var n = 0;
    for (var i = 0; i < this.max; i++) {
      var p = this.p[i];
      if (p.age >= p.life) continue;
      p.age += dt;
      p.vy += p.grav * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.age >= p.life) continue;
      var k = 1 - p.age / p.life;
      arr[n * 3] = p.x; arr[n * 3 + 1] = p.y; arr[n * 3 + 2] = p.z;
      carr[n * 3] = p.r * (0.5 + k * 0.5); carr[n * 3 + 1] = p.g * (0.5 + k * 0.5); carr[n * 3 + 2] = p.b * (0.5 + k * 0.5);
      n++;
    }
    this.geo.setDrawRange(0, n);
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.color.needsUpdate = true;
    this.n = n;
    this.dirty = n > 0;
  };

  root.W3Life = {
    buildCreatureModel: buildCreatureModel,
    buildPlantModel: buildPlantModel,
    ParticleField: ParticleField,
    mat: mat, G: G, mesh: mesh, hex2num: hex2num, shade: shade, mixHex: mixHex, rand: rand, clamp: clamp
  };
}(typeof window !== 'undefined' ? window : this));
