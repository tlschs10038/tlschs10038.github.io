/* 작은 생태계 3D — 지형 (복셀 그리드 · 파기/메우기 · 물 · 저장)
 * 실제로 변형되는 3D 흙·모래·바위 단면입니다.
 * 청크(2×2)로 나눠 InstancedMesh 로 그리므로 모바일에서도 가볍습니다.
 */
(function (root) {
  'use strict';
  var THREE = root.THREE;

  var CELL = 0.5;
  var NX = 40, NZ = 26, NY = 22;
  var W = NX * CELL, D = NZ * CELL, H = NY * CELL;
  var CX = 2, CZ = 2;                       // 청크 수
  var CW = NX / CX, CD = NZ / CZ;

  var AIR = 0;
  var M = { grass: 1, soil: 2, clay: 3, rock: 4, sand: 5, gravel: 6, snow: 7, moss: 8, mud: 9 };

  /* 흙 단면 팔레트 — 표토(어두운 부식토) → 심토 → 점토 → 암반 순으로 색이 이어집니다.
     잔디(풀)는 지표 캡에서만 보이고, 흙 칸의 옆면은 모두 흙색입니다. */
  var PAL = {
    forest: {
      grass: [0x6a9548, 0x79a552, 0x5b8540], soil: 0x4b3120, clay: 0x8a6340,
      rock: 0x6f6a61, sand: 0xc8b083, sandSide: 0xa88c62, gravel: 0x6b5844,
      snow: 0xe8f0f4, snowSide: 0xc9d8e2, moss: 0x5d8a4a, mud: 0x6b4a2b,
      top: 0x6f9c4c, sky: [0xd9ecf4, 0x9fc6d6], fog: 0xc9dfe2
    },
    pond: {
      grass: [0x578a4c, 0x68a05a, 0x477a42], soil: 0x483522, clay: 0x7d5a36,
      rock: 0x67695f, sand: 0xb9ad8a, sandSide: 0x9c8f6c, gravel: 0x62564a,
      snow: 0xe8f0f4, snowSide: 0xc9d8e2, moss: 0x54824a, mud: 0x644a2c,
      top: 0x5d8f52, sky: [0xcfe6ea, 0x8fb8c2], fog: 0xbfd8da
    },
    desert: {
      grass: [0xb99a5f, 0xc2a468, 0xa98b54], soil: 0x83602f, clay: 0xa87f4a,
      rock: 0x8a6a4a, sand: 0xd9b678, sandSide: 0xb28f5c, gravel: 0x8b7048,
      snow: 0xe8f0f4, snowSide: 0xcdd8e0, moss: 0x8a8a52, mud: 0x96703c,
      top: 0xcfae74, sky: [0xf3e3c8, 0xe0c49c], fog: 0xe6d3b4
    },
    snow: {
      grass: [0xe6eef4, 0xdfeaf1, 0xccdce8], soil: 0x4c4238, clay: 0x776a58,
      rock: 0x6f6c6b, sand: 0xc9d4dc, sandSide: 0xa9b7c2, gravel: 0x5f574c,
      snow: 0xf2f7fa, snowSide: 0xc3d3e0, moss: 0x7d9484, mud: 0x5f5545,
      top: 0xecf3f8, sky: [0xdceaf6, 0xb9cddd], fog: 0xd6e4ee
    }
  };

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }

  /* 칸 좌표 기반 결정론적 해시 — 같은 칸은 몇 번을 다시 만들어도 같은 값.
     장식(풀·돌·꽃)의 위치·회전·크기를 이 값으로만 정하므로 파고 메워도 제자리에 남습니다. */
  function hash2(x, z, salt) {
    var h = Math.imul(x + 0x9e37, 0x85ebca6b) ^ Math.imul(z + 0x3c6f, 0xc2b2ae35) ^
      Math.imul((salt | 0) + 0x27d4, 0x27d4eb2f);
    h ^= h >>> 15; h = Math.imul(h, 0x2545f491);
    h ^= h >>> 13; h = Math.imul(h, 0x3b9aca07);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }
  function hrange(x, z, salt, a, b) { return a + hash2(x, z, salt) * (b - a); }

  /* 부드러운 값 노이즈 (지형 언덕) */
  function noise2(seed) {
    var rnd = mulberry32(seed);
    var perm = new Uint8Array(512);
    for (var i = 0; i < 256; i++) perm[i] = i;
    for (var j = 255; j > 0; j--) {
      var k = Math.floor(rnd() * (j + 1)); var t = perm[j]; perm[j] = perm[k]; perm[k] = t;
    }
    for (var m = 0; m < 256; m++) perm[256 + m] = perm[m];
    function f(t) { return t * t * (3 - 2 * t); }
    return function (x, y) {
      var xi = Math.floor(x), yi = Math.floor(y);
      var xf = x - xi, yf = y - yi;
      function g(a, b) { return (perm[(a & 255) + perm[b & 255]] / 255) * 2 - 1; }
      var u = f(xf), v = f(yf);
      return lerp(lerp(g(xi, yi), g(xi + 1, yi), u), lerp(g(xi, yi + 1), g(xi + 1, yi + 1), u), v);
    };
  }

  function Terrain(scene) {
    this.scene = scene;
    this.mat = new Uint8Array(NX * NY * NZ);
    this.water = new Float32Array(NX * NZ);      // 물 표면 높이(칸 단위, 0이면 없음)
    this.biome = 'forest';
    this.time = 0;
    this.chunks = [];
    this.dirty = [true, true, true, true];
    this.dirtyAt = 0;
    this.waterDirty = true;
    this.noiseTex = this._noiseTexture();
    /* 단면 절개(개미 사육장 보기) — 카메라 쪽 흙을 잘라 내고 잘린 면을 세웁니다 */
    this.slice = { on: false, axis: 'z', sign: 1, cut: NZ };
    this.ghost = false;          // 투시·단면에서 굴 속을 은은히 밝히는 빛
    this.hideSection = false;
    this._initMaterials();
    this._initChunks();
    this._initDecor();
    this._initSection();
    this._initTunnelRim();
    this._initGlow();
    this.generate('forest');
  }

  var P = Terrain.prototype;

  P._noiseTexture = function () {
    var S2 = 128;
    var cv = document.createElement('canvas');
    cv.width = cv.height = S2;
    var c = cv.getContext('2d');
    var img = c.createImageData(S2, S2);
    var r = mulberry32(99);
    /* 여러 옥타브의 알갱이 + 작은 자갈·이끼 얼룩 */
    var grid = new Float32Array(S2 * S2);
    for (var i = 0; i < S2 * S2; i++) grid[i] = 0.5;
    [[8, 0.42], [4, 0.26], [2, 0.18], [1, 0.14]].forEach(function (oc) {
      var cell = oc[0], amp = oc[1], gw = Math.ceil(S2 / cell) + 2;
      var vals = new Float32Array(gw * gw);
      for (var k = 0; k < vals.length; k++) vals[k] = r();
      for (var y = 0; y < S2; y++) {
        for (var x = 0; x < S2; x++) {
          var gx = x / cell, gy = y / cell;
          var x0 = Math.floor(gx), y0 = Math.floor(gy);
          var fx = gx - x0, fy = gy - y0;
          fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
          var a = vals[y0 * gw + x0], b = vals[y0 * gw + x0 + 1];
          var cc = vals[(y0 + 1) * gw + x0], d = vals[(y0 + 1) * gw + x0 + 1];
          var v1 = a + (b - a) * fx, v2 = cc + (d - cc) * fx;
          grid[y * S2 + x] += (v1 + (v2 - v1) * fy - 0.5) * amp;
        }
      }
    });
    for (var j = 0; j < S2 * S2; j++) {
      /* 흙 알갱이 — 색을 하얗게 날리지 않도록 0.80~1.0 사이에서만 진동합니다 */
      var base = 224 + grid[j] * 34;
      var grain = (r() - 0.5) * 22;
      var v = Math.max(196, Math.min(255, base + grain));
      var k4 = j * 4;
      img.data[k4] = v;
      img.data[k4 + 1] = v * (0.985 + r() * 0.03);
      img.data[k4 + 2] = v * (0.96 + r() * 0.05);
      img.data[k4 + 3] = 255;
    }
    c.putImageData(img, 0, 0);
    /* 작은 자갈·이끼 점 — 흙 알갱이처럼 어둡게 */
    for (var p2 = 0; p2 < 120; p2++) {
      var px2 = r() * S2, py2 = r() * S2, rr2 = 0.8 + r() * 2.2;
      c.fillStyle = 'rgba(' + (r() < 0.5 ? '120,104,82' : '96,92,66') + ',' + (0.20 + r() * 0.30) + ')';
      c.beginPath(); c.arc(px2, py2, rr2, 0, Math.PI * 2); c.fill();
    }
    var tex = new THREE.CanvasTexture(cv);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 1);
    tex.anisotropy = 4;
    return tex;
  };

  P._initMaterials = function () {
    this.boxGeo = new THREE.BoxGeometry(CELL * 0.995, CELL * 0.995, CELL * 0.995);
    /* r149 에서는 정점 색(흰색)이 있어야 인스턴스 색이 곱해집니다 */
    var vc = new Float32Array(this.boxGeo.attributes.position.count * 3).fill(1);
    this.boxGeo.setAttribute('color', new THREE.BufferAttribute(vc, 3));
    this.cubeMat = new THREE.MeshStandardMaterial({
      map: this.noiseTex, bumpMap: this.noiseTex, bumpScale: 0.035,
      vertexColors: true, roughness: 0.96, metalness: 0.0, flatShading: false
    });
  };

  P._initChunks = function () {
    var cap = CW * CD * NY;
    /* 투시(X-ray) 때 흔의 외곽선이 남도록 같은 인스턴스 행렬을 공유하는 선 메시를 준비합니다 */
    this.edgeMat = new THREE.LineBasicMaterial({
      color: 0x2b1c10, transparent: true, opacity: 0.45, depthWrite: false
    });
    for (var ci = 0; ci < CX * CZ; ci++) {
      var im = new THREE.InstancedMesh(this.boxGeo, this.cubeMat, cap);
      im.castShadow = true; im.receiveShadow = true;
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.count = 0;
      im.frustumCulled = false;   /* r149 InstancedMesh 는 인스턴스 경계를 못 구해 화면 밖으로 컬링되므로 */
      im.userData.chunk = ci;
      var col = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
      col.setUsage(THREE.DynamicDrawUsage);
      im.instanceColor = col;
      im.instanceColor.needsUpdate = true;
      this.scene.add(im);

      var em = new THREE.LineSegments(new THREE.BufferGeometry(), this.edgeMat);
      em.frustumCulled = false;
      em.visible = false;
      em.renderOrder = 3;
      this.scene.add(em);

      this.chunks.push({ mesh: im, edges: em, n: 0, filled: 0 });
    }
  };

  /* ── 단면(절개면) 메시 ───────────────────────────────
     카메라 쪽 흙을 잘라 내면 그 자리에 지층 단면이 서야 합니다.
     잘린 면은 칸마다 쿼드로 깔고(굴은 구멍으로 남김), 칸 색은 지층 팔레트 그대로,
     굴에 닿은 모서리는 살짝 어둡게 해서 단면이 파인 깊이가 읽히게 합니다. */
  P._initSection = function () {
    var cap = Math.max(NX, NZ) * NY * 6;
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(cap * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(cap * 3), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(cap * 2), 2));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(cap * 3), 3));
    ['position', 'normal', 'uv', 'color'].forEach(function (k) {
      g.attributes[k].setUsage(THREE.DynamicDrawUsage);
    });
    g.setDrawRange(0, 0);
    var m = new THREE.MeshStandardMaterial({
      map: this.noiseTex, bumpMap: this.noiseTex, bumpScale: 0.03,
      roughness: 0.97, metalness: 0,
      vertexColors: true, side: THREE.FrontSide,
      emissive: 0x2a1c10, emissiveIntensity: 0.18
    });
    this.sectionMesh = new THREE.Mesh(g, m);
    this.sectionMesh.frustumCulled = false;
    this.sectionMesh.receiveShadow = true;
    this.sectionMesh.visible = false;
    this.sectionMesh.renderOrder = 1;
    this.scene.add(this.sectionMesh);
  };

  /* 굴 속 은은한 빛 — 막힌 공기 칸을 따뜻한 반투명 상자로 */
  P._initGlow = function () {
    var cap = 1600;
    var geo = new THREE.BoxGeometry(CELL * 0.995, CELL * 0.995, CELL * 0.995);
    var m = new THREE.MeshBasicMaterial({
      color: 0xffa860, transparent: true, opacity: 0.145, depthWrite: false,
      blending: THREE.AdditiveBlending, side: THREE.FrontSide, fog: false
    });
    this.glowMesh = new THREE.InstancedMesh(geo, m, cap);
    this.glowMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.glowMesh.count = 0;
    this.glowMesh.frustumCulled = false;
    this.glowMesh.renderOrder = 1;
    this.scene.add(this.glowMesh);
  };

  /* 지금 칸이 단면 절개로 잘려 나갔는지 */
  P._hid = function (x, y, z) {
    var s = this.slice;
    if (!s.on) return false;
    if (x < 0 || x >= NX || z < 0 || z >= NZ) return false;
    if (s.axis === 'z') return s.sign > 0 ? z >= s.cut : z < s.cut;
    return s.sign > 0 ? x >= s.cut : x < s.cut;
  };
  /* 화면에 실제로 그려지는 고체 (단면 밖은 공기로 취급) */
  P._solidVis = function (x, y, z) {
    return this.solid(x, y, z) && !this._hid(x, y, z);
  };
  P._matAt = function (x, y, z) {
    if (x < 0 || x >= NX || z < 0 || z >= NZ || y < 0 || y >= NY) return AIR;
    return this.mat[(y * NZ + z) * NX + x];
  };

  P.setSlice = function (on, axis, sign, cut) {
    var s = this.slice;
    on = !!on;
    var ax = axis || s.axis, sg = sign >= 0 ? 1 : -1;
    var lim = (ax === 'z' ? NZ : NX) - 1;
    var ct = clamp(Math.round(cut == null ? s.cut : cut), 1, lim);
    var changed = on !== s.on || (on && (ax !== s.axis || sg !== s.sign || ct !== s.cut));
    s.on = on; s.axis = ax; s.sign = sg; s.cut = ct;
    if (changed) {
      this.markAll();
      this.rebuild(true);
      this.waterDirty = true;
    }
    return s;
  };
  /* 투시·단면 공통 — 굴 속 빛 */
  P.setGhost = function (on) {
    if (!!on === !!this.ghost) return;
    this.ghost = !!on;
    if (this.glowMesh) this.glowMesh.visible = !!on;
    this._buildGlow();
  };
  P.setHideSection = function (on) {
    this.hideSection = !!on;
    if (this.sectionMesh) this.sectionMesh.visible = !!on ? false : this.slice.on;
  };

  /* 절개면에 드러나는 굴의 넓이 — 깊을수록(굴이 안쪽으로 이어질수록) 높게 */
  P.sliceScore = function (axis, sign, cut) {
    var n = axis === 'z' ? NX : NZ;
    var b = sign > 0 ? cut - 1 : cut;
    var total = 0;
    for (var u = 1; u < n - 1; u++) {
      for (var y = 2; y < NY - 2; y++) {
        var x = axis === 'z' ? u : b, z = axis === 'z' ? b : u;
        if (this.mat[this.idx(x, y, z)]) continue;
        if (!this.mat[this.idx(x, y + 1, z)]) continue;   // 위가 뚫린 곳(지표)은 굴이 아님
        var d = 0;
        for (var k = 1; k <= 3; k++) {
          var xx = axis === 'z' ? x : x - sign * k;
          var zz = axis === 'z' ? z - sign * k : z;
          if (xx < 0 || xx >= NX || zz < 0 || zz >= NZ) break;
          if (this.mat[this.idx(xx, y, zz)]) break;
          d++;
        }
        total += 1 + d * 0.55;
      }
    }
    return total;
  };

  /* 절개면을 따라 칸마다 굴이 얼마나 드러나는지 + 그 굴들의 높이 평균 */
  P.sliceRuns = function (axis, sign, cut) {
    var n = axis === 'z' ? NX : NZ;
    var b = sign > 0 ? cut - 1 : cut;
    var out = new Float32Array(n), ys = new Float32Array(n);
    for (var u = 0; u < n; u++) {
      var s = 0, sy = 0;
      for (var y = 2; y < NY - 2; y++) {
        var x = axis === 'z' ? u : b, z = axis === 'z' ? b : u;
        if (this.mat[this.idx(x, y, z)]) continue;
        if (!this.mat[this.idx(x, y + 1, z)]) continue;
        s += 1; sy += y;
      }
      out[u] = s;
      ys[u] = s ? sy / s : 0;
    }
    out.ys = ys;
    return out;
  };

  /* 잘린 면 만들기 — 지층 색 + 깊이 음영 + 굴 가장자리 그늘 */
  P._buildSection = function () {
    var mesh = this.sectionMesh;
    if (!mesh) return;
    var s = this.slice;
    if (!s.on || this.hideSection) {
      mesh.geometry.setDrawRange(0, 0);
      mesh.visible = false;
      return;
    }
    mesh.visible = true;
    var pal = this.pal || PAL.forest;
    var lateral = s.axis === 'z' ? NX : NZ;
    var b = s.sign > 0 ? s.cut - 1 : s.cut;
    var pc = s.cut * CELL + s.sign * 0.006;
    var P3 = mesh.geometry.attributes.position.array;
    var N3 = mesh.geometry.attributes.normal.array;
    var U2 = mesh.geometry.attributes.uv.array;
    var C3 = mesh.geometry.attributes.color.array;
    var cA = new THREE.Color();
    var v = 0, cap = Math.max(NX, NZ) * NY * 6;
    function cellAt(uu, yy) {
      if (uu < 0 || uu >= lateral || yy < 0 || yy >= NY) return AIR;
      var xx = s.axis === 'z' ? uu : b, zz = s.axis === 'z' ? b : uu;
      return this.mat[this.idx(xx, yy, zz)];
    }
    var self = this;
    for (var u = 0; u < lateral; u++) {
      for (var y = 0; y < NY; y++) {
        var matId = self.mat[self.idx(s.axis === 'z' ? u : b, y, s.axis === 'z' ? b : u)];
        if (!matId) continue;
        if (v + 6 > cap) break;
        var base;
        if (matId === M.grass) base = pal.soil;
        else if (matId === M.moss) base = pal.moss;
        else if (matId === M.snow) base = pal.snowSide || pal.snow;
        else if (matId === M.sand) base = pal.sandSide || pal.sand;
        else if (matId === M.soil) base = pal.soil;
        else if (matId === M.clay) base = pal.clay;
        else if (matId === M.rock) base = pal.rock;
        else if (matId === M.gravel) base = pal.gravel;
        else if (matId === M.mud) base = pal.mud;
        else base = pal.soil;
        /* 갓 잘린 흙은 조금 밝고 따뜻하게, 깊을수록 조금 가라앉게 */
        var shade = 1.34 + hrange(u, y, 511, -0.022, 0.022) - (1 - y / NY) * 0.10;
        var hasAbove = cellAt.call(this, u, y + 1) !== AIR;
        if (hasAbove && cellAt.call(this, u, y + 1) !== matId) shade -= 0.10;   // 지층 경계선
        cA.setHex(base).multiplyScalar(shade);
        cA.r = Math.min(1, cA.r * 1.02);
        cA.b *= 0.98;
        /* 모서리 그늘 — 옆·위·아래 칸이 굴(공기)이면 그 모서리를 어둡게 */
        var nL = cellAt.call(this, u - 1, y) === AIR, nR = cellAt.call(this, u + 1, y) === AIR;
        var nD = cellAt.call(this, u, y - 1) === AIR, nU = cellAt.call(this, u, y + 1) === AIR;
        var x0 = u * CELL, x1 = (u + 1) * CELL, y0 = y * CELL, y1 = (y + 1) * CELL;
        /* 꼭짓점별 그늘: 00(왼아래) 10(오른아래) 11(오른위) 01(왼위) */
        var k00 = 1 - 0.30 * ((nL ? 1 : 0) + (nD ? 1 : 0));
        var k10 = 1 - 0.30 * ((nR ? 1 : 0) + (nD ? 1 : 0));
        var k11 = 1 - 0.30 * ((nR ? 1 : 0) + (nU ? 1 : 0));
        var k01 = 1 - 0.30 * ((nL ? 1 : 0) + (nU ? 1 : 0));
        var ks = [k00, k10, k11, k00, k11, k01];
        var uvs = [[u, y], [u + 1, y], [u + 1, y + 1], [u, y], [u + 1, y + 1], [u, y + 1]];
        for (var i = 0; i < 6; i++) {
          var kk = ks[i];
          if (s.axis === 'z') {
            var px = (i === 0 || i === 3 || i === 5) ? x0 : x1;
            var py = (i < 2 || i === 3) ? y0 : y1;
            P3[v * 3] = px; P3[v * 3 + 1] = py; P3[v * 3 + 2] = pc;
            N3[v * 3] = 0; N3[v * 3 + 1] = 0; N3[v * 3 + 2] = s.sign;
          } else {
            var pz = (i === 0 || i === 3 || i === 5) ? x1 : x0;
            var py2 = (i < 2 || i === 3) ? y0 : y1;
            P3[v * 3] = pc; P3[v * 3 + 1] = py2; P3[v * 3 + 2] = pz;
            N3[v * 3] = s.sign; N3[v * 3 + 1] = 0; N3[v * 3 + 2] = 0;
          }
          U2[v * 2] = uvs[i][0]; U2[v * 2 + 1] = uvs[i][1];
          C3[v * 3] = cA.r * kk; C3[v * 3 + 1] = cA.g * kk; C3[v * 3 + 2] = cA.b * kk;
          v++;
        }
      }
    }
    mesh.geometry.setDrawRange(0, v);
    mesh.geometry.attributes.position.needsUpdate = true;
    mesh.geometry.attributes.normal.needsUpdate = true;
    mesh.geometry.attributes.uv.needsUpdate = true;
    mesh.geometry.attributes.color.needsUpdate = true;
  };

  /* 막힌 공기(굴) 칸을 은은한 빛으로 — 투시·단면에서 굴이 읽히게 */
  P._buildGlow = function () {
    var im = this.glowMesh;
    if (!im) return;
    if (!this.ghost) { im.count = 0; return; }
    var mtx = im.instanceMatrix.array;
    var n = 0, cap = im.instanceMatrix.count;
    for (var y = 1; y < NY - 1; y++) {
      for (var z = 0; z < NZ; z++) {
        for (var x = 0; x < NX; x++) {
          if (this.mat[(y * NZ + z) * NX + x]) continue;
          if (this._hid(x, y, z)) continue;
          var s = 0;
          if (this.solid(x + 1, y, z)) s++;
          if (this.solid(x - 1, y, z)) s++;
          if (this.solid(x, y, z + 1)) s++;
          if (this.solid(x, y, z - 1)) s++;
          if (this.solid(x, y + 1, z)) s++;
          if (this.solid(x, y - 1, z)) s++;
          if (s < 4) continue;
          if (n >= cap) break;
          var o = n * 16;
          mtx[o] = 1; mtx[o + 1] = 0; mtx[o + 2] = 0; mtx[o + 3] = 0;
          mtx[o + 4] = 0; mtx[o + 5] = 1; mtx[o + 6] = 0; mtx[o + 7] = 0;
          mtx[o + 8] = 0; mtx[o + 9] = 0; mtx[o + 10] = 1; mtx[o + 11] = 0;
          mtx[o + 12] = (x + 0.5) * CELL; mtx[o + 13] = (y + 0.5) * CELL; mtx[o + 14] = (z + 0.5) * CELL;
          mtx[o + 15] = 1;
          n++;
        }
      }
    }
    im.count = n;
    im.instanceMatrix.needsUpdate = true;
  };

  /* 굴 입구 테두리 그늘 — 잘린 면에 파인 구멍이 부드러운 그늘로 읽히게 */
  P._initTunnelRim = function () {
    var S = 64, cv = document.createElement('canvas');
    cv.width = cv.height = S;
    var c = cv.getContext('2d');
    var img = c.createImageData(S, S);
    for (var y = 0; y < S; y++) {
      for (var x = 0; x < S; x++) {
        var dx = (x + 0.5) / S * 2 - 1, dy = (y + 0.5) / S * 2 - 1;
        var r = Math.sqrt(dx * dx + dy * dy);
        var a = 0;
        if (r > 0.52) a = Math.min(1, (r - 0.52) / 0.22) * 0.62;
        if (r > 0.88) a *= Math.max(0, 1 - (r - 0.88) / 0.14);
        var o = (y * S + x) * 4;
        img.data[o] = 24; img.data[o + 1] = 15; img.data[o + 2] = 8;
        img.data[o + 3] = a * 255;
      }
    }
    c.putImageData(img, 0, 0);
    var tex = new THREE.CanvasTexture(cv);
    tex.needsUpdate = true;
    var cap = Math.max(NX, NZ) * NY * 6;
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(cap * 3), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(cap * 2), 2));
    g.attributes.position.setUsage(THREE.DynamicDrawUsage);
    g.attributes.uv.setUsage(THREE.DynamicDrawUsage);
    g.setDrawRange(0, 0);
    var m = new THREE.MeshBasicMaterial({
      map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true
    });
    this.rimMesh = new THREE.Mesh(g, m);
    this.rimMesh.frustumCulled = false;
    this.rimMesh.renderOrder = 4;
    this.rimMesh.visible = false;
    this.scene.add(this.rimMesh);
  };

  P._buildTunnelRim = function () {
    var mesh = this.rimMesh;
    if (!mesh) return;
    var s = this.slice;
    if (!s.on || this.hideSection) { mesh.geometry.setDrawRange(0, 0); mesh.visible = false; return; }
    var lateral = s.axis === 'z' ? NX : NZ;
    var b = s.sign > 0 ? s.cut - 1 : s.cut;
    var pc = s.cut * CELL + s.sign * 0.012;
    var P3 = mesh.geometry.attributes.position.array;
    var U2 = mesh.geometry.attributes.uv.array;
    var v = 0, cap = Math.max(NX, NZ) * NY * 6;
    var half = CELL * 0.60;
    for (var u = 0; u < lateral; u++) {
      for (var y = 1; y < NY - 1; y++) {
        var x = s.axis === 'z' ? u : b, z = s.axis === 'z' ? b : u;
        if (this.mat[this.idx(x, y, z)]) continue;            // 흙이면 구멍 아님
        if (!this.mat[this.idx(x, y + 1, z)]) continue;        // 지표로 열린 곳 제외
        if (v + 6 > cap) break;
        var u0 = u * CELL + CELL * 0.5 - half, u1 = u * CELL + CELL * 0.5 + half;
        var y0 = y * CELL + CELL * 0.5 - half, y1 = y * CELL + CELL * 0.5 + half;
        var q = [[u0, y0, 0, 0], [u1, y0, 1, 0], [u1, y1, 1, 1], [u0, y0, 0, 0], [u1, y1, 1, 1], [u0, y1, 0, 1]];
        for (var i = 0; i < 6; i++) {
          if (s.axis === 'z') {
            P3[v * 3] = q[i][0]; P3[v * 3 + 1] = q[i][1]; P3[v * 3 + 2] = pc;
          } else {
            P3[v * 3] = pc; P3[v * 3 + 1] = q[i][1]; P3[v * 3 + 2] = q[i][0];
          }
          U2[v * 2] = q[i][2]; U2[v * 2 + 1] = q[i][3];
          v++;
        }
      }
    }
    mesh.geometry.setDrawRange(0, v);
    mesh.geometry.attributes.position.needsUpdate = true;
    mesh.geometry.attributes.uv.needsUpdate = true;
    mesh.visible = v > 0;
  };

  /* 투시(X-ray)용 흙 외곽선 — 지금 그려진 복셀의 모서리만 뽑아 선으로.
     버퍼는 투시를 처음 켜는 순간에만 만듭니다(메모리·업로드 절약). */
  P.buildEdges = function () {
    var h = CELL * 0.5;
    var corners = [
      [-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1],
      [-1, 1, -1], [1, 1, -1], [1, 1, 1], [-1, 1, 1]
    ];
    var pairs = [
      [0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4],
      [0, 4], [1, 5], [2, 6], [3, 7]
    ];
    for (var ci = 0; ci < this.chunks.length; ci++) {
      var ch = this.chunks[ci];
      if (!ch.edges) continue;
      var cap = CW * CD * NY;
      if (!ch.edges.geometry.attributes.position) {
        ch.edges.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(cap * 72), 3));
        ch.edges.geometry.attributes.position.setUsage(THREE.DynamicDrawUsage);
      }
      var src = ch.mesh.instanceMatrix.array, n = ch.mesh.count;
      var arr = ch.edges.geometry.attributes.position.array;
      var k = 0;
      for (var i = 0; i < n; i++) {
        var o = i * 16;
        var cx = src[o + 12], cy = src[o + 13], cz = src[o + 14];
        for (var p = 0; p < 12; p++) {
          var a = corners[pairs[p][0]], b = corners[pairs[p][1]];
          arr[k++] = cx + a[0] * h; arr[k++] = cy + a[1] * h; arr[k++] = cz + a[2] * h;
          arr[k++] = cx + b[0] * h; arr[k++] = cy + b[1] * h; arr[k++] = cz + b[2] * h;
        }
      }
      ch.edges.geometry.setDrawRange(0, n * 24);
      ch.edges.geometry.attributes.position.needsUpdate = true;
    }
  };

  P.idx = function (x, y, z) { return (y * NZ + z) * NX + x; };
  P.inb = function (x, y, z) { return x >= 0 && x < NX && y >= 0 && y < NY && z >= 0 && z < NZ; };
  P.solid = function (x, y, z) {
    if (x < 0 || x >= NX || z < 0 || z >= NZ || y < 0) return true;   // 옆·바닥은 벽
    if (y >= NY) return false;
    return this.mat[(y * NZ + z) * NX + x] !== AIR;
  };
  P.get = function (x, y, z) {
    if (!this.inb(x, y, z)) return AIR;
    return this.mat[(y * NZ + z) * NX + x];
  };
  P.set = function (x, y, z, v) {
    if (!this.inb(x, y, z)) return;
    this.mat[(y * NZ + z) * NX + x] = v;
    this._dirtyCell(x, z);
  };
  P._dirtyCell = function (x, z) {
    var ci = (x >= NX / 2 ? 1 : 0) + (z >= NZ / 2 ? 2 : 0);
    this.dirty[ci] = true;
  };
  P.markAll = function () { for (var i = 0; i < 4; i++) this.dirty[i] = true; };

  /* 칸 높이 → 세계 y */
  P.cellY = function (y) { return (y + 0.5) * CELL; };
  P.colTop = function (x, z) {   // 이 기둥의 가장 높은 흙 칸 index (-1 없음)
    for (var y = NY - 1; y >= 0; y--) if (this.mat[(y * NZ + z) * NX + x]) return y;
    return -1;
  };
  /* 세계 좌표의 지표 높이 */
  P.heightAt = function (wx, wz) {
    var x = clamp(Math.floor(wx / CELL), 0, NX - 1);
    var z = clamp(Math.floor(wz / CELL), 0, NZ - 1);
    var t = this.colTop(x, z);
    var y = t < 0 ? 0 : (t + 1) * CELL;
    var wl = this.water[z * NX + x];
    if (wl > 0) y = Math.max(y, wl * CELL);
    return y;
  };
  P.waterAt = function (wx, wz) {
    var x = clamp(Math.floor(wx / CELL), 0, NX - 1);
    var z = clamp(Math.floor(wz / CELL), 0, NZ - 1);
    var wl = this.water[z * NX + x];
    if (wl <= 0) return 0;
    return Math.max(0, wl * CELL - this.heightAt(wx, wz));
  };

  /* ── 지형 만들기 ─────────────────────────────────────── */
  P.generate = function (biomeId) {
    this.biome = biomeId;
    var p = PAL[biomeId] || PAL.forest;
    this.pal = p;
    this.mat.fill(AIR);
    this.water.fill(0);
    var n1 = noise2(biomeId === 'pond' ? 11 : biomeId === 'desert' ? 23 : biomeId === 'snow' ? 37 : 5);
    var n2 = noise2(biomeId === 'pond' ? 71 : 43);
    var base = biomeId === 'desert' ? 8.6 : 9.2;
    var amp = biomeId === 'desert' ? 2.2 : biomeId === 'snow' ? 2.8 : 3.0;

    for (var z = 0; z < NZ; z++) {
      for (var x = 0; x < NX; x++) {
        var u = x / (NX - 1), v = z / (NZ - 1);
        var h = base
          + n1(x * 0.075, z * 0.075) * amp
          + n2(x * 0.16, z * 0.16) * amp * 0.22
          + n2(x * 0.42, z * 0.42) * amp * 0.07;
        /* 병 가장자리는 조금 낮게 — 디오라마 단면이 보이도록 */
        h *= 0.72 + 0.28 * Math.sin(Math.PI * clamp(u, 0, 1)) * (0.7 + 0.3 * Math.sin(Math.PI * clamp(v, 0, 1)));
        if (biomeId === 'forest') {
          /* 왼쪽 언덕 · 오른쪽 평지 */
          h += 1.9 * Math.exp(-Math.pow((u - 0.24) * 3.1, 2) - Math.pow((v - 0.55) * 2.4, 2));
        }
        if (biomeId === 'pond') {
          /* 가운데 오목한 연못 — 물이 고일 만큼 깊게 */
          var dd = Math.hypot((u - 0.50) * 1.15, (v - 0.55) * 1.35);
          h -= 4.4 * Math.exp(-Math.pow(dd * 1.9, 2));
        }
        if (biomeId === 'snow') {
          h += 1.4 * Math.exp(-Math.pow((u - 0.7) * 3.2, 2) - Math.pow((v - 0.4) * 2.6, 2));
        }
        var top = clamp(Math.round(h), 3, NY - 2);
        for (var y = 0; y <= top; y++) {
          var depth = top - y;
          var m;
          if (depth === 0) {
            m = biomeId === 'desert' ? M.sand : (biomeId === 'snow' ? M.snow : M.grass);
          } else if (depth <= 2) {
            /* 표토 — 부식토 */
            m = biomeId === 'desert' ? M.sand : (biomeId === 'snow' ? M.snow : M.soil);
          } else if (depth <= 5) {
            /* 심토 */
            m = biomeId === 'desert' ? M.sand : M.mud;
          } else if (depth <= 8) {
            /* 점토층 */
            m = M.clay;
          } else {
            /* 암반 */
            m = M.rock;
          }
          /* 자갈 알갱이 — 칸 해시로 정해 항상 같은 자리에 */
          this.mat[(y * NZ + z) * NX + x] = m;
        }
      }
    }
    /* 연못 · 물 — 분지 안쪽만, 둘레(rim)보다 한 칸 낮게 */
    if (biomeId === 'pond') {
      var rim = 0, inside = [];
      for (var z2 = 0; z2 < NZ; z2++) {
        for (var x2 = 0; x2 < NX; x2++) {
          var u2 = (x2 + 0.5) / NX, v2 = (z2 + 0.5) / NZ;
          var dd = Math.hypot((u2 - 0.50) * 1.15, (v2 - 0.55) * 1.35);
          var t2 = this.colTop(x2, z2) + 1;
          if (dd < 0.30) { rim = Math.max(rim, t2); inside.push(x2, z2, t2); }
        }
      }
      for (var k2 = 0; k2 < inside.length; k2 += 3) {
        var xx2 = inside[k2], zz2 = inside[k2 + 1], tt2 = inside[k2 + 2];
        if (tt2 < rim - 0.2) this.water[zz2 * NX + xx2] = rim - 0.35;
      }
    }
    /* 땅속 굴 몇 개 — 처음부터 지렁이·두더지가 다닐 길 */
    this._seedTunnels();
    this.markAll();
    this.waterDirty = true;
    this.rebuild(true);
  };

  P._seedTunnels = function () {
    var rnd = mulberry32(this.biome === 'desert' ? 8 : 21);
    var n = this.biome === 'desert' ? 3 : 4;
    for (var i = 0; i < n; i++) {
      var x = Math.floor(NX * (0.2 + rnd() * 0.6));
      var z = Math.floor(NZ * (0.25 + rnd() * 0.5));
      var y = Math.floor(3 + rnd() * 3);
      var len = 12 + Math.floor(rnd() * 14);
      var dir = rnd() < 0.5 ? -1 : 1;
      var shaftA = 3 + Math.floor(rnd() * 6), shaftB = 9 + Math.floor(rnd() * 6);
      for (var k = 0; k < len; k++) {
        y = clamp(y + (rnd() < 0.45 ? 1 : (rnd() < 0.6 ? 0 : -1)), 2, NY - 4);
        var xx = x + Math.floor(k * 0.8) * dir;
        if (xx < 1 || xx >= NX - 1) break;
        /* 굴이 지표를 뚫고 나오지 않도록 표면 아래 세 칸은 남겨 둡니다 */
        var capY = this.colTop(xx, z) - 3;
        if (y > capY) y = Math.max(2, capY);
        this._carve(xx, y, z, 1.16);
        if (rnd() < 0.4) this._carve(xx, y, z + 1, 1.02);
        /* 세로 굴 — 단면에서 위아래로 뻗은 길이 보입니다 */
        if (k === shaftA || k === shaftB) {
          var up = rnd() < 0.5 ? 1 : -1, yy = y;
          for (var v = 0; v < 3 + Math.floor(rnd() * 3); v++) {
            yy = clamp(yy + up, 2, NY - 4);
            if (yy > this.colTop(xx, z) - 3) break;
            this._carve(xx, yy, z, 1.06);
            if (yy <= 2 || yy >= NY - 4) break;
          }
        }
        /* 넓은 방 — 굴이 모이는 자리 */
        if (k === Math.floor(len * 0.55)) this._carve(xx, y, z, 1.55);
      }
    }
  };

  /* ── 파기 / 메우기 ────────────────────────────────────── */
  P._carve = function (cx, cy, cz, r) {
    var x0 = Math.max(0, cx - 1), x1 = Math.min(NX - 1, cx + 1);
    var z0 = Math.max(0, cz - 1), z1 = Math.min(NZ - 1, cz + 1);
    var y0 = Math.max(1, cy - 1), y1 = Math.min(NY - 2, cy + 1);
    for (var y = y0; y <= y1; y++)
      for (var z = z0; z <= z1; z++)
        for (var x = x0; x <= x1; x++) {
          var dx = x - cx, dy = y - cy, dz = z - cz;
          if (dx * dx + dy * dy + dz * dz <= r * r) {
            if (this.mat[(y * NZ + z) * NX + x]) {
              this.mat[(y * NZ + z) * NX + x] = AIR;
              this._dirtyCell(x, z);
            }
          }
        }
  };

  /* 세계 좌표 반경 파기 — 플레이어 삽 */
  P.dig = function (wx, wy, wz, radius) {
    radius = radius || 0.55;
    var c0 = this._cellsInSphere(wx, wy, wz, radius, true);
    var n = 0;
    for (var i = 0; i < c0.length; i += 3) {
      var x = c0[i], y = c0[i + 1], z = c0[i + 2];
      var j = (y * NZ + z) * NX + x;
      if (this.mat[j]) { this.mat[j] = AIR; this._dirtyCell(x, z); n++; }
    }
    if (n) this.waterDirty = true;
    this.rebuild(true);
    return n;
  };

  /* 세계 좌표 반경 메우기 */
  P.fill = function (wx, wy, wz, radius, matId) {
    radius = radius || 0.55;
    var c0 = this._cellsInSphere(wx, wy, wz, radius, false);
    var n = 0;
    for (var i = 0; i < c0.length; i += 3) {
      var x = c0[i], y = c0[i + 1], z = c0[i + 2];
      var j = (y * NZ + z) * NX + x;
      if (!this.mat[j]) { this.mat[j] = matId || M.soil; this._dirtyCell(x, z); n++; }
    }
    if (n) this.waterDirty = true;
    this.rebuild(true);
    return n;
  };

  P._cellsInSphere = function (wx, wy, wz, r, solidOnly) {
    var out = [];
    var x0 = clamp(Math.floor((wx - r) / CELL), 0, NX - 1), x1 = clamp(Math.ceil((wx + r) / CELL), 0, NX - 1);
    var z0 = clamp(Math.floor((wz - r) / CELL), 0, NZ - 1), z1 = clamp(Math.ceil((wz + r) / CELL), 0, NZ - 1);
    var y0 = clamp(Math.floor((wy - r) / CELL), 0, NY - 1), y1 = clamp(Math.ceil((wy + r) / CELL), 0, NY - 1);
    for (var y = y0; y <= y1; y++)
      for (var z = z0; z <= z1; z++)
        for (var x = x0; x <= x1; x++) {
          var dx = (x + 0.5) * CELL - wx, dy = (y + 0.5) * CELL - wy, dz = (z + 0.5) * CELL - wz;
          if (dx * dx + dy * dy + dz * dz > r * r) continue;
          var j = (y * NZ + z) * NX + x;
          if (solidOnly && !this.mat[j]) continue;
          if (!solidOnly && this.mat[j]) continue;
          out.push(x, y, z);
        }
    return out;
  };

  /* ── 물 ──────────────────────────────────────────────── */
  P.pour = function (wx, wz, amount) {
    var x = clamp(Math.floor(wx / CELL), 0, NX - 1);
    var z = clamp(Math.floor(wz / CELL), 0, NZ - 1);
    var i = z * NX + x;
    var top = (this.colTop(x, z) + 1) * CELL;
    var cur = this.water[i] * CELL;
    var want = Math.max(cur, top) + amount;
    this.water[i] = Math.min(NY - 1, want / CELL);
    this.waterDirty = true;
    this._spreadWater();
    return this.water[i];
  };

  P._spreadWater = function () {
    var w = this.water;
    for (var pass = 0; pass < 3; pass++) {
      for (var z = 0; z < NZ; z++) {
        for (var x = 0; x < NX; x++) {
          var i = z * NX + x;
          if (w[i] <= 0) continue;
          var top = (this.colTop(x, z) + 1);
          if (w[i] < top) { w[i] = 0; continue; }
          for (var k = 0; k < 4; k++) {
            var nx = x + (k === 0 ? 1 : k === 1 ? -1 : 0);
            var nz = z + (k === 2 ? 1 : k === 3 ? -1 : 0);
            if (nx < 0 || nx >= NX || nz < 0 || nz >= NZ) continue;
            var j = nz * NX + nx;
            var ntop = this.colTop(nx, nz) + 1;
            var diff = w[i] - Math.max(w[j], ntop);
            if (diff > 0.05 && ntop < w[i]) {
              var move = Math.min(diff * 0.45, 0.4);
              w[i] -= move; w[j] = Math.max(w[j], ntop) + move * 0.9;
            }
          }
        }
      }
    }
    this.waterDirty = true;
  };

  P.stepWater = function (dt) {
    this._spreadWater();
  };

  /* ── 표면 장식 — 풀잎·돌멩이·꽃 (지형 위에 실제로 자라 보이게) ── */
  P._initDecor = function () {
    var self = this;
    function inst(geo, count, matOpts) {
      var m = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial(Object.assign({
        vertexColors: false, roughness: 0.9, metalness: 0
      }, matOpts || {})), count);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.count = 0;
      m.castShadow = false; m.receiveShadow = false;
      m.frustumCulled = false;
      var col = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
      m.instanceColor = col;
      self.scene.add(m);
      return m;
    }
    /* 풀잎 — 살짝 휜 삼각형 */
    var blade = new THREE.ConeGeometry(0.055, 0.24, 4, 1, false);
    blade.translate(0, 0.12, 0);
    blade.scale(1, 1, 0.55);
    this.decorBlade = inst(blade, 9000, { side: THREE.DoubleSide });

    /* 지표 윗면 — 칸마다 박스 대신 하나로 이어진 잔디면(쿼드 병합)을 깝니다.
       흙 칸의 옆면은 전부 흙색이고, 초록은 이 윗면에만 보입니다. */
    this._turfQuadCap = NX * NZ * 5;
    var nq = this._turfQuadCap;
    var tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(nq * 18), 3));
    tg.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nq * 18), 3));
    tg.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(nq * 12), 2));
    tg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(nq * 18), 3));
    tg.attributes.position.setUsage(THREE.DynamicDrawUsage);
    tg.attributes.normal.setUsage(THREE.DynamicDrawUsage);
    tg.attributes.uv.setUsage(THREE.DynamicDrawUsage);
    tg.attributes.color.setUsage(THREE.DynamicDrawUsage);
    tg.setDrawRange(0, 0);
    var capMat = new THREE.MeshStandardMaterial({
      map: this.noiseTex, bumpMap: this.noiseTex, bumpScale: 0.05,
      roughness: 0.97, metalness: 0, vertexColors: true, side: THREE.DoubleSide
    });
    this.turfCap = new THREE.Mesh(tg, capMat);
    this.turfCap.receiveShadow = true;
    this.turfCap.castShadow = false;
    this.turfCap.frustumCulled = false;
    this.scene.add(this.turfCap);

    var peb = new THREE.IcosahedronGeometry(0.075, 0);
    this.decorPeb = inst(peb, 500);
    var fl = new THREE.SphereGeometry(0.055, 6, 5);
    this.decorFlower = inst(fl, 260, { emissive: 0x111111 });
    this.decorMush = inst(new THREE.ConeGeometry(0.07, 0.09, 7), 120);
  };

  /* 지표 잔디면 만들기 — 파기·메우기 뒤에 다시 부릅니다 */
  P._buildTurf = function () {
    var cap = this.turfCap;
    if (!cap) return;
    var pal = this.pal, gA = pal.grass;
    var P3 = cap.geometry.attributes.position.array;
    var N3 = cap.geometry.attributes.normal.array;
    var U2 = cap.geometry.attributes.uv.array;
    var C3 = cap.geometry.attributes.color.array;
    var c0 = new THREE.Color(), c1 = new THREE.Color(), c = new THREE.Color();
    var v = 0, uq = 0, capQ = this._turfQuadCap;
    var lift = 0.012;

    function quad(pts, uvs, nx, ny, nz, vert) {
      if (uq >= capQ) return;
      for (var i = 0; i < 6; i++) {
        P3[v * 3] = pts[i * 3]; P3[v * 3 + 1] = pts[i * 3 + 1]; P3[v * 3 + 2] = pts[i * 3 + 2];
        N3[v * 3] = nx; N3[v * 3 + 1] = ny; N3[v * 3 + 2] = nz;
        U2[v * 2] = uvs[i * 2]; U2[v * 2 + 1] = uvs[i * 2 + 1];
        C3[v * 3] = vert.r; C3[v * 3 + 1] = vert.g; C3[v * 3 + 2] = vert.b;
        v++;
      }
      uq++;
    }

    for (var z = 0; z < NZ; z++) {
      for (var x = 0; x < NX; x++) {
        if (this._hid(x, 0, z)) continue;
        var top = this.colTop(x, z);
        if (top < 0) continue;
        var m = this.mat[(top * NZ + z) * NX + x];
        if (m !== M.grass && m !== M.snow && m !== M.sand && m !== M.moss) continue;
        var wl = this.water[z * NX + x];
        if (wl > 0 && wl * CELL > top * CELL + 0.02) continue;
        var y = (top + 1) * CELL + lift;
        var x0 = x * CELL, x1 = (x + 1) * CELL, z0 = z * CELL, z1 = (z + 1) * CELL;
        if (m === M.snow) { c0.setHex(0xf0f6fa); c1.setHex(0xdae6f0); }
        else if (m === M.sand) { c0.setHex(pal.sand); c1.setHex(pal.grass[2]); }
        else if (m === M.moss) { c0.setHex(pal.moss); c1.setHex(pal.grass[2]); }
        else { c0.setHex(gA[0]); c1.setHex(gA[1]); }
        var t = clamp((Math.sin(x * 0.9 + z * 0.35) + Math.cos(z * 0.7 - x * 0.45)) * 0.25 + 0.5, 0, 1);
        c.copy(c0).lerp(c1, t);
        c.multiplyScalar(hrange(x, z, 91, 0.96, 1.04));
        /* 윗면 */
        quad([x0, y, z1, x1, y, z1, x1, y, z0, x0, y, z1, x1, y, z0, x0, y, z0],
          [x0 * 2, z1 * 2, x1 * 2, z1 * 2, x1 * 2, z0 * 2, x0 * 2, z1 * 2, x1 * 2, z0 * 2, x0 * 2, z0 * 2],
          0, 1, 0, c);
        /* 턱 — 옆 칸이 낮으면 잔디 가장자리를 그 칸 높이만큼 내립니다 */
        var sk = CELL;
        var csk = c.clone().multiplyScalar(0.88);
        var off = 0.008;   /* 복셀 면보다 살짝 바깥 — 흙 면과 겹쳐 보이지 않게 */
        var nb = [[-1, 0], [1, 0], [0, -1], [0, 1]];
        for (var k = 0; k < 4; k++) {
          var nx2 = x + nb[k][0], nz2 = z + nb[k][1];
          if (nx2 < 0 || nx2 >= NX || nz2 < 0 || nz2 >= NZ) continue;
          /* 잘라 낸 이웃 쪽은 턱을 내리지 않습니다 — 절개면이 그 자리를 막습니다 */
          var nt = this._hid(nx2, 0, nz2) ? top : this.colTop(nx2, nz2);
          if (nt >= top) continue;
          var yy = y - Math.min(sk, (top - nt) * CELL);
          if (nb[k][0] === -1) {
            quad([x0 - off, y, z0, x0 - off, y, z1, x0 - off, yy, z1, x0 - off, y, z0, x0 - off, yy, z1, x0 - off, yy, z0],
              [z0 * 2, y * 2, z1 * 2, y * 2, z1 * 2, yy * 2, z0 * 2, y * 2, z1 * 2, yy * 2, z0 * 2, yy * 2], -1, 0, 0, csk);
          } else if (nb[k][0] === 1) {
            quad([x1 + off, y, z1, x1 + off, y, z0, x1 + off, yy, z0, x1 + off, y, z1, x1 + off, yy, z0, x1 + off, yy, z1],
              [z1 * 2, y * 2, z0 * 2, y * 2, z0 * 2, yy * 2, z1 * 2, y * 2, z0 * 2, yy * 2, z1 * 2, yy * 2], 1, 0, 0, csk);
          } else if (nb[k][1] === -1) {
            quad([x1, y, z0 - off, x0, y, z0 - off, x0, yy, z0 - off, x1, y, z0 - off, x0, yy, z0 - off, x1, yy, z0 - off],
              [x1 * 2, y * 2, x0 * 2, y * 2, x0 * 2, yy * 2, x1 * 2, y * 2, x0 * 2, yy * 2, x1 * 2, yy * 2], 0, 0, -1, csk);
          } else {
            quad([x0, y, z1 + off, x1, y, z1 + off, x1, yy, z1 + off, x0, y, z1 + off, x1, yy, z1 + off, x0, yy, z1 + off],
              [x0 * 2, y * 2, x1 * 2, y * 2, x1 * 2, yy * 2, x0 * 2, y * 2, x1 * 2, yy * 2, x0 * 2, yy * 2], 0, 0, 1, csk);
          }
        }
      }
    }
    cap.geometry.setDrawRange(0, v);
    cap.geometry.attributes.position.needsUpdate = true;
    cap.geometry.attributes.normal.needsUpdate = true;
    cap.geometry.attributes.uv.needsUpdate = true;
    cap.geometry.attributes.color.needsUpdate = true;
    cap.visible = v > 0 && !this.hideTurf;
  };

  /* 표면 장식 재배치. 난수를 한 번도 쓰지 않고 칸 좌표 해시만 쓰므로
     파기·메우기로 다시 만들어도 같은 칸의 풀은 언제나 같은 자리에 섭니다. */
  P._rebuildDecor = function () {
    var pal = this.pal;
    var blade = this.decorBlade, peb = this.decorPeb, flow = this.decorFlower, mush = this.decorMush;
    var nb = 0, np = 0, nf = 0, nm = 0;
    var gA = pal.grass;
    var c = new THREE.Color();
    var capB = blade.instanceMatrix.count, capP = peb.instanceMatrix.count,
      capF = flow.instanceMatrix.count, capM = mush.instanceMatrix.count;
    var isSnow = this.biome === 'snow', isDesert = this.biome === 'desert';
    this._buildTurf();
    for (var z = 0; z < NZ; z++) {
      for (var x = 0; x < NX; x++) {
        if (this._hid(x, 0, z)) continue;
        var top = this.colTop(x, z);
        if (top < 0) continue;
        /* 물에 잠긴 땅은 장식 없음 */
        var wl = this.water[z * NX + x];
        if (wl > 0 && wl * CELL > top * CELL + 0.02) continue;
        var m = this.mat[(top * NZ + z) * NX + x];
        var y = (top + 1) * CELL;
        var wx = (x + 0.5) * CELL, wz = (z + 0.5) * CELL;

        var r = hash2(x, z, 1);
        var blades = isDesert ? (r < 0.16 ? 2 : 0)
          : (isSnow ? (r < 0.10 ? 2 : 0) : (r < 0.70 ? 3 + Math.floor(hash2(x, z, 2) * 4) : 0));
        for (var b = 0; b < blades && nb < capB; b++) {
          var k = 11 + b * 6;
          var ox = hrange(x, z, k, -0.18, 0.18), oz = hrange(x, z, k + 1, -0.18, 0.18);
          var s = hrange(x, z, k + 2, 0.6, 1.25) * (isDesert ? 0.9 : 1);
          var lean = hrange(x, z, k + 3, -0.28, 0.28);
          var rot = hrange(x, z, k + 4, 0, Math.PI * 2);
          var o = nb * 16, mtx = blade.instanceMatrix.array;
          var sx = Math.cos(rot) * s, sz = Math.sin(rot) * s;
          mtx[o] = sx; mtx[o + 1] = 0; mtx[o + 2] = -sz * 0.3; mtx[o + 3] = 0;
          mtx[o + 4] = lean * 0.35; mtx[o + 5] = s; mtx[o + 6] = lean * 0.2; mtx[o + 7] = 0;
          mtx[o + 8] = sz * 0.3; mtx[o + 9] = 0; mtx[o + 10] = sx; mtx[o + 11] = 0;
          mtx[o + 12] = wx + ox; mtx[o + 13] = y + 0.006; mtx[o + 14] = wz + oz; mtx[o + 15] = 1;
          c.setHex(isSnow ? 0xd9e6ee : (isDesert ? pal.grass[1] : gA[(x + z + b) % 3]));
          c.multiplyScalar(hrange(x, z, k + 5, 0.82, 1.18));
          blade.instanceColor.array[nb * 3] = c.r; blade.instanceColor.array[nb * 3 + 1] = c.g; blade.instanceColor.array[nb * 3 + 2] = c.b;
          nb++;
        }
        if (r > 0.90 && np < capP) {
          var o2 = np * 16, mx2 = peb.instanceMatrix.array;
          var sc = hrange(x, z, 31, 0.5, 1.3);
          mx2[o2] = sc; mx2[o2 + 1] = 0; mx2[o2 + 2] = 0; mx2[o2 + 3] = 0;
          mx2[o2 + 4] = 0; mx2[o2 + 5] = sc * 0.8; mx2[o2 + 6] = 0; mx2[o2 + 7] = 0;
          mx2[o2 + 8] = 0; mx2[o2 + 9] = 0; mx2[o2 + 10] = sc; mx2[o2 + 11] = 0;
          mx2[o2 + 12] = wx + hrange(x, z, 32, -0.15, 0.15); mx2[o2 + 13] = y + 0.02; mx2[o2 + 14] = wz + hrange(x, z, 33, -0.15, 0.15); mx2[o2 + 15] = 1;
          c.setHex(isDesert ? 0x9c7c52 : (isSnow ? 0xb8c8d4 : 0x7d7466));
          c.multiplyScalar(hrange(x, z, 34, 0.85, 1.15));
          peb.instanceColor.array[np * 3] = c.r; peb.instanceColor.array[np * 3 + 1] = c.g; peb.instanceColor.array[np * 3 + 2] = c.b;
          np++;
        }
        if (!isDesert && !isSnow && r > 0.965 && nf < capF) {
          var o3 = nf * 16, mx3 = flow.instanceMatrix.array;
          var fs = hrange(x, z, 41, 0.7, 1.1);
          mx3[o3] = fs; mx3[o3 + 1] = 0; mx3[o3 + 2] = 0; mx3[o3 + 3] = 0;
          mx3[o3 + 4] = 0; mx3[o3 + 5] = fs; mx3[o3 + 6] = 0; mx3[o3 + 7] = 0;
          mx3[o3 + 8] = 0; mx3[o3 + 9] = 0; mx3[o3 + 10] = fs; mx3[o3 + 11] = 0;
          mx3[o3 + 12] = wx + hrange(x, z, 42, -0.1, 0.1); mx3[o3 + 13] = y + 0.15; mx3[o3 + 14] = wz + hrange(x, z, 43, -0.1, 0.1); mx3[o3 + 15] = 1;
          var petals = [0xfaf3e2, 0xf7d9e2, 0xf2e39a, 0xe9c8f0];
          c.setHex(petals[Math.floor(hash2(x, z, 44) * petals.length) % petals.length]);
          flow.instanceColor.array[nf * 3] = c.r; flow.instanceColor.array[nf * 3 + 1] = c.g; flow.instanceColor.array[nf * 3 + 2] = c.b;
          nf++;
        }
        if (!isDesert && r > 0.978 && nm < capM) {
          var o4 = nm * 16, mx4 = mush.instanceMatrix.array;
          var ms = hrange(x, z, 51, 0.7, 1.2);
          mx4[o4] = ms; mx4[o4 + 1] = 0; mx4[o4 + 2] = 0; mx4[o4 + 3] = 0;
          mx4[o4 + 4] = 0; mx4[o4 + 5] = ms; mx4[o4 + 6] = 0; mx4[o4 + 7] = 0;
          mx4[o4 + 8] = 0; mx4[o4 + 9] = 0; mx4[o4 + 10] = ms; mx4[o4 + 11] = 0;
          mx4[o4 + 12] = wx + hrange(x, z, 52, -0.12, 0.12); mx4[o4 + 13] = y + 0.05; mx4[o4 + 14] = wz + hrange(x, z, 53, -0.12, 0.12); mx4[o4 + 15] = 1;
          c.setHex(hash2(x, z, 54) < 0.5 ? 0xd8b48a : 0xc98a6a);
          mush.instanceColor.array[nm * 3] = c.r; mush.instanceColor.array[nm * 3 + 1] = c.g; mush.instanceColor.array[nm * 3 + 2] = c.b;
          nm++;
        }
      }
    }
    blade.count = nb; peb.count = np; flow.count = nf; mush.count = nm;
    [blade, peb, flow, mush].forEach(function (m2) {
      m2.instanceMatrix.needsUpdate = true;
      m2.instanceColor.needsUpdate = true;
    });
  };

  /* ── 메시 다시 만들기 ────────────────────────────────── */
  P.rebuild = function (force) {
    var now = (root.performance && performance.now()) || Date.now();
    if (!force && now - this.dirtyAt < 110) return;
    this.dirtyAt = now;
    var pal = this.pal;

    for (var ci = 0; ci < 4; ci++) {
      if (!this.dirty[ci] && !force) continue;
      this.dirty[ci] = false;
      var ch = this.chunks[ci];
      var cx0 = (ci & 1) ? NX / 2 : 0, cz0 = (ci & 2) ? NZ / 2 : 0;
      var n = 0;
      var mtx = ch.mesh.instanceMatrix.array;
      var colArr = ch.mesh.instanceColor.array;
      var cA = new THREE.Color(), cB = new THREE.Color();
      for (var lz = 0; lz < CD; lz++) {
        for (var lx = 0; lx < CW; lx++) {
          var x = cx0 + lx, z = cz0 + lz;
          var cutCol = this._hid(x, 0, z);
          for (var y = 0; y < NY; y++) {
            if (cutCol) break;
            var m = this.mat[(y * NZ + z) * NX + x];
            if (!m) continue;
            /* 드러난 면만 — 단면 절개로 잘려 나간 이웃은 공기로 칩니다 */
            if (this._solidVis(x, y + 1, z) &&
              this._solidVis(x, y - 1, z) &&
              this._solidVis(x - 1, y, z) &&
              this._solidVis(x + 1, y, z) &&
              this._solidVis(x, y, z - 1) &&
              this._solidVis(x, y, z + 1)) continue;
            var topCell = !this._solidVis(x, y + 1, z);
            var base;
            /* 잔디·눈·모래는 지표 캡이 덮으므로, 흙 칸의 옆면은 전부 흙색입니다. */
            if (m === M.grass) base = pal.soil;
            else if (m === M.moss) base = pal.moss;
            else if (m === M.snow) base = pal.snowSide || pal.snow;
            else if (m === M.sand) base = pal.sandSide || pal.sand;
            else if (m === M.soil) base = pal.soil;
            else if (m === M.clay) base = pal.clay;
            else if (m === M.rock) base = pal.rock;
            else if (m === M.gravel) base = pal.gravel;
            else if (m === M.mud) base = pal.mud;
            else base = pal.soil;
            cA.setHex(base);
            var occl = 0;
            if (y + 1 < NY && !this._solidVis(x, y + 1, z)) occl++;
            if (y > 0 && !this._solidVis(x, y - 1, z)) occl++;
            if (x > 0 && !this._solidVis(x - 1, y, z)) occl++;
            if (x < NX - 1 && !this._solidVis(x + 1, y, z)) occl++;
            if (z > 0 && !this._solidVis(x, y, z - 1)) occl++;
            if (z < NZ - 1 && !this._solidVis(x, y, z + 1)) occl++;
            /* 층 경계(위 칸과 재질이 다름)는 살짝 어둡게 — 지층 선 */
            var above = this._solidVis(x, y + 1, z) ? this._matAt(x, y + 1, z) : AIR;
            var seam = (above !== AIR && above !== m) ? -0.17 : 0;
            /* 깊을수록 조금씩 어두워지되 읽히는 범위 안에서 */
            var depthT = 1 - (y / NY);
            var jitter = hrange(x, z, 300 + y, -0.05, 0.05) + (occl >= 4 ? 0.05 : 0);
            var shade = 1 + jitter + seam - depthT * 0.16 + (topCell ? 0.04 : 0);
            /* 단면 보기 — 잘린 면 뒤쪽(굴 벽)은 어둡게 가라앉혀 구멍이 또렷하게 */
            if (this.slice.on) shade *= (this.sliceDim == null ? 0.55 : this.sliceDim);
            cA.multiplyScalar(shade);
            var o = n * 16;
            var micro = topCell ? 1.02 : 1.004;
            mtx[o] = micro; mtx[o + 1] = 0; mtx[o + 2] = 0; mtx[o + 3] = 0;
            mtx[o + 4] = 0; mtx[o + 5] = micro + (topCell ? (hrange(x, z, 77, -0.02, 0.02)) : 0); mtx[o + 6] = 0; mtx[o + 7] = 0;
            mtx[o + 8] = 0; mtx[o + 9] = 0; mtx[o + 10] = micro; mtx[o + 11] = 0;
            mtx[o + 12] = (x + 0.5) * CELL;
            mtx[o + 13] = (y + 0.5) * CELL;
            mtx[o + 14] = (z + 0.5) * CELL;
            mtx[o + 15] = 1;
            var co = n * 3;
            colArr[co] = cA.r; colArr[co + 1] = cA.g; colArr[co + 2] = cA.b;
            n++;
            if (n >= ch.mesh.instanceMatrix.count) break;
          }
        }
      }
      ch.mesh.count = n;
      ch.mesh.instanceMatrix.needsUpdate = true;
      ch.mesh.instanceColor.needsUpdate = true;
    }
    if (this.decorBlade) this._rebuildDecor();
    if (this.showEdges) this.buildEdges();
    this._buildSection();
    this._buildTunnelRim();
    this._buildGlow();
  };

  /* ── 물 표면 메시 ────────────────────────────────────── */
  P.buildWaterMesh = function (mat, target) {
    var pos = [], dep = [], idx = [];
    var v = 0;
    for (var z = 0; z < NZ; z++) {
      for (var x = 0; x < NX; x++) {
        if (this._hid(x, 0, z)) continue;
        var wl = this.water[z * NX + x];
        if (wl <= 0) continue;
        var top = this.colTop(x, z) + 1;
        if (wl < top) continue;
        var y = wl * CELL;
        var x0 = x * CELL, x1 = (x + 1) * CELL, z0 = z * CELL, z1 = (z + 1) * CELL;
        var d = (wl - top) * CELL;
        pos.push(x0, y, z0, x1, y, z0, x1, y, z1, x0, y, z1);
        var dv = Math.min(1, d / 2);
        dep.push(dv, dv, dv, dv);
        idx.push(v, v + 1, v + 2, v, v + 2, v + 3);
        v += 4;
      }
    }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('adepth', new THREE.Float32BufferAttribute(dep, 1));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    if (target) {
      if (target.geometry) target.geometry.dispose();
      target.geometry = geo;
      target.visible = idx.length > 0;
    }
    return geo;
  };

  /* ── 저장 ────────────────────────────────────────────── */
  P.serialize = function () {
    var rle = [];
    var prev = this.mat[0], run = 0;
    for (var i = 0; i < this.mat.length; i++) {
      var v = this.mat[i];
      if (v === prev && run < 255) { run++; }
      else { rle.push(prev, run); prev = v; run = 1; }
    }
    rle.push(prev, run);
    var waters = [];
    for (var z = 0; z < NZ; z += 2) for (var x = 0; x < NX; x += 2) {
      var w = this.water[z * NX + x];
      if (w > 0) waters.push(x, z, Math.round(w * 20) / 20);
    }
    return { r: rle, w: waters, b: this.biome };
  };

  P.restore = function (data) {
    if (!data || !data.r) return false;
    this.mat.fill(AIR);
    var i = 0, k = 0;
    while (i < data.r.length && k < this.mat.length) {
      var v = data.r[i], n = data.r[i + 1];
      for (var j = 0; j < n && k < this.mat.length; j++) this.mat[k++] = v;
      i += 2;
    }
    this.water.fill(0);
    var w = data.w || [];
    for (var q = 0; q < w.length; q += 3) {
      var x = w[q], z = w[q + 1], lvl = w[q + 2];
      if (x < NX && z < NZ) this.water[z * NX + x] = lvl;
    }
    if (data.b && data.b !== this.biome) { /* 색은 바이옴에서 */ }
    this.markAll();
    this.rebuild(true);
    this.waterDirty = true;
    return true;
  };

  /* ── 레이 (복셀 DDA) ─────────────────────────────────── */
  P.raycast = function (origin, dir, maxDist) {
    maxDist = maxDist || 60;
    var step = CELL * 0.34;
    var t = 0;
    var last = null;
    while (t < maxDist) {
      var x = origin.x + dir.x * t, y = origin.y + dir.y * t, z = origin.z + dir.z * t;
      var cx = Math.floor(x / CELL), cy = Math.floor(y / CELL), cz = Math.floor(z / CELL);
      if (cx >= 0 && cx < NX && cz >= 0 && cz < NZ && cy >= 0 && cy < NY) {
        if (this.mat[(cy * NZ + cz) * NX + cx] && !this._hid(cx, cy, cz)) {
          return { x: x, y: y, z: z, cx: cx, cy: cy, cz: cz, mat: this.mat[(cy * NZ + cz) * NX + cx], prev: last };
        }
      }
      last = { x: x, y: y, z: z };
      t += step;
    }
    return null;
  };

  root.W3Terrain = {
    Terrain: Terrain, CELL: CELL, NX: NX, NZ: NZ, NY: NY,
    W: W, D: D, H: H, AIR: AIR, M: M, PAL: PAL
  };
}(typeof window !== 'undefined' ? window : this));
