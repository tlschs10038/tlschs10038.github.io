/* 작은 생태계 3D — 지형 (복셀 그리드 · 파기/메우기 · 물 · 저장)
 * 실제로 변형되는 3D 흙·모래·바위 단면입니다.
 * 청크(2×2)로 나눠 InstancedMesh 로 그리므로 모바일에서도 가볍습니다.
 */
(function (root) {
  'use strict';
  var THREE = root.THREE;

  var CELL = 0.5;
  var NX = 40, NZ = 26, NY = 22;
  var _tmpC = new THREE.Color(), _tmpC2 = new THREE.Color();
  var W = NX * CELL, D = NZ * CELL, H = NY * CELL;
  var CX = 2, CZ = 2;                       // 청크 수
  var CW = NX / CX, CD = NZ / CZ;
  /* 부드러운 곡면(등위면) — 칸 고체 여부를 8칸 상자로 부드럽게 만든 밀도장의
     0 등위면을 Surface Nets 로 이어 붙입니다. 코너 격자는 칸보다 하나 큽니다. */
  var DX = NX + 1, DY = NY + 1, DZ = NZ + 1;
  var DEN_EPS = 0.05;                       // 평평한 지표도 교차가 생기게(동점 회피)
  var CORNER_X = [0, 1, 0, 1, 0, 1, 0, 1];
  var CORNER_Y = [0, 0, 1, 1, 0, 0, 1, 1];
  var CORNER_Z = [0, 0, 0, 0, 1, 1, 1, 1];
  var EDGE_A = [0, 2, 4, 6, 0, 1, 4, 5, 0, 1, 2, 3];
  var EDGE_B = [1, 3, 5, 7, 2, 3, 6, 7, 4, 5, 6, 7];

  var AIR = 0;
  var M = { grass: 1, soil: 2, clay: 3, rock: 4, sand: 5, gravel: 6, snow: 7, moss: 8, mud: 9 };
  /* 바람 — 풀잎·고사리 정점 셰이더가 함께 씁니다 */
  var windU = { uTime: { value: 0 }, uWind: { value: 1 } };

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
    this.pondMask = new Uint8Array(NX * NZ);     // 설계된 연못 — 물이 흘러 빠지지 않게 고정
    this.biome = 'forest';
    this.time = 0;
    this.chunks = [];
    this.dirty = [true, true, true, true];
    this.dirtyAt = 0;
    this.waterDirty = true;
    this.noiseTex = this._noiseTexture();
    this.detailTex = this._detailTexture();
    /* 부드러운 곡면용 밀도장 · 정점 · 칸 색 */
    this.den = new Float32Array(DX * DY * DZ);
    this.vertIdx = new Int32Array(NX * NY * NZ);
    this.vertPos = new Float32Array(NX * NY * NZ * 3);
    this.vnor = new Float32Array(NX * NY * NZ * 3);
    this.vcol = new Float32Array(NX * NY * NZ * 3);
    this.cellCol = new Float32Array(NX * NY * NZ * 3);
    this.topY = new Float32Array(NX * NZ);
    this.hgt = new Float32Array(NX * NZ);          // 부드러운 지표 높이(칸 단위)
    this.hgtBase = new Float32Array(NX * NZ);      // 생성 당시의 연속 높이(칸 단위)
    this.hgtTmp = new Float32Array(NX * NZ);
    this.topIdx = new Int16Array(NX * NZ);
    this.rooms = [];                     // _seedTunnels 가 남기는 굴 방 중심(칸)
    /* 단면 절개(개미 사육장 보기) — 카메라 쪽 흙을 잘라 내고 잘린 면을 세웁니다 */
    this.slice = { on: false, axis: 'z', sign: 1, cut: NZ };
    this.ghost = false;          // 투시·단면에서 굴 속을 은은히 밝히는 빛
    this.hideSection = false;
    this._initMaterials();
    this._initChunks();
    this._initDecor();
    this._initSection();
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
    /* 여러 옥타브의 알갱이 — 큰 얼룩은 거의 없애고 고운 결만 남깁니다 */
    var grid = new Float32Array(S2 * S2);
    for (var i = 0; i < S2 * S2; i++) grid[i] = 0.5;
    [[16, 0.10], [8, 0.10], [4, 0.12], [2, 0.12], [1, 0.10]].forEach(function (oc) {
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
      var base = 220 + grid[j] * 30;
      var grain = (r() - 0.5) * 18;
      var v = Math.max(192, Math.min(255, base + grain));
      var k4 = j * 4;
      img.data[k4] = v;
      img.data[k4 + 1] = v * (0.985 + r() * 0.03);
      img.data[k4 + 2] = v * (0.96 + r() * 0.05);
      img.data[k4 + 3] = 255;
    }
    c.putImageData(img, 0, 0);
    var tex = new THREE.CanvasTexture(cv);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 1);
    tex.anisotropy = 4;
    return tex;
  };

  /* 표면 디테일 텍스처 — 흔들기용 노이즈보다 훨씬 큰 대비를 가진
     얼룩·알갱이 지도. 잔디의 마른 자리·푸른 자리, 모래의 결을
     이 한 장으로 칠합니다(색은 셰이더가 바이옴에 맞춰 섞음). */
  P._detailTexture = function () {
    var S = 256;
    var cv = document.createElement('canvas');
    cv.width = cv.height = S;
    var c = cv.getContext('2d');
    var img = c.createImageData(S, S);
    var rnd = mulberry32(4242);
    var acc = new Float32Array(S * S);
    for (var i = 0; i < acc.length; i++) acc[i] = 0.5;
    /* 옥타브별 value noise — 큰 얼룩에서 고운 알갱이까지 */
    [[4, 0.34], [8, 0.24], [16, 0.18], [32, 0.13], [64, 0.08], [128, 0.04]].forEach(function (oc) {
      var cell = oc[0], amp = oc[1], gw = Math.ceil(S / cell) + 2;
      var vals = new Float32Array(gw * gw);
      for (var k = 0; k < vals.length; k++) vals[k] = rnd();
      for (var y = 0; y < S; y++) {
        var gy = y / cell, y0 = Math.floor(gy), fy = gy - y0;
        fy = fy * fy * (3 - 2 * fy);
        for (var x = 0; x < S; x++) {
          var gx = x / cell, x0 = Math.floor(gx), fx = gx - x0;
          fx = fx * fx * (3 - 2 * fx);
          var a = vals[y0 * gw + x0], b = vals[y0 * gw + x0 + 1];
          var cc = vals[(y0 + 1) * gw + x0], d = vals[(y0 + 1) * gw + x0 + 1];
          var v1 = a + (b - a) * fx, v2 = cc + (d - cc) * fx;
          acc[y * S + x] += (v1 + (v2 - v1) * fy - 0.5) * amp;
        }
      }
    });
    /* 좁쌀 같은 흙 알갱이 */
    for (var j = 0; j < S * S; j++) {
      var v = acc[j] + (rnd() - 0.5) * 0.10;
      v = clamp(v, 0, 1);
      /* 살짝 가운데로 몰아 대비를 키움 */
      v = clamp(0.5 + (v - 0.5) * 1.35, 0, 1);
      var n8 = Math.round(v * 255);
      var k4 = j * 4;
      img.data[k4] = n8;
      img.data[k4 + 1] = Math.round(Math.min(255, n8 * 0.985));
      img.data[k4 + 2] = Math.round(Math.min(255, n8 * 0.945));
      img.data[k4 + 3] = 255;
    }
    c.putImageData(img, 0, 0);
    var tex = new THREE.CanvasTexture(cv);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = 4;
    return tex;
  };

  P._initMaterials = function () {
    /* 부드러운 흙 곡면 — 정점 색으로 지층·잔디를 칠합니다(복셀 상자 없음).
       흙 텍스처는 세 방향 투영을 법선으로 섞는 triplanar 로 샘플링해서,
       경사면·굴 벽에서 텍스처가 한 축으로 늘어나며 남기던 줄무늬가 없습니다. */
    var mat = new THREE.MeshStandardMaterial({
      map: this.noiseTex,
      vertexColors: true, roughness: 0.97, metalness: 0.0, flatShading: false,
      side: THREE.FrontSide
    });
    /* 땅속 1인칭 — 카메라 주변을 갈라 내고, 그 너머 흙은 옅게 비쳐 굴·뿌리·생물이 보이게 */
    this.uUnder = { value: 0 };
    this.uEye = { value: new THREE.Vector3(0, -50, 0) };
    this.uCutR = { value: 0.9 };    // 앞면(굴벽)을 갈라 내는 반경 — 코앞 벽이 화면을 덮지 않게
    this.uCutB = { value: 1.9 };    // 뒷면(흙 속에 파묻힌 자리)을 갈라 내는 반경 — 카메라를 감싼 흙을 들어냄
    this.uWet = { value: 0 };
    var uWet = this.uWet;
    this.uDetail = { value: this.detailTex };
    var uDetail = this.uDetail;
    var uUnder = this.uUnder, uEye = this.uEye, uCutR = this.uCutR, uCutB = this.uCutB;
    mat.onBeforeCompile = function (shader) {
      shader.uniforms.uUnder = uUnder;
      shader.uniforms.uEye = uEye;
      shader.uniforms.uCutR = uCutR;
      shader.uniforms.uCutB = uCutB;
      shader.uniforms.uWet = uWet;
      shader.uniforms.uDetail = uDetail;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vTriPos;\nvarying vec3 vTriN;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTriPos = position;\nvTriN = normal;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vTriPos;\nvarying vec3 vTriN;\nuniform float uUnder;\nuniform vec3 uEye;\nuniform float uCutR;\nuniform float uCutB;\nuniform float uWet;\nuniform sampler2D uDetail;')
        .replace('#include <map_fragment>', [
          '#ifdef USE_MAP',
          '  vec3 bw = abs(normalize(vTriN));',
          '  bw = pow(bw, vec3(5.0));',
          '  bw /= max(1e-4, bw.x + bw.y + bw.z);',
          '  vec3 tp = vTriPos * 0.9;',
          '  vec4 txt = texture2D(map, tp.zy) * bw.x + texture2D(map, tp.xz) * bw.y + texture2D(map, tp.xy) * bw.z;',
          '  diffuseColor *= txt;',
          '#endif',
          /* ── 표면 미세 디테일 ─────────────────────────────
             큰 얼룩과 고운 알갱이를 두 겹으로 겹쳐 잔디·모래가
             한 가지 색으로 칠한 판처럼 보이지 않게 합니다. */
          /* 대비가 큰 디테일 지도 — 바이옴 색 위에 얼룩과 알갱이를 얹음 */
          '  vec3 dm = texture2D(uDetail, vTriPos.xz * 0.16).rgb;',
          '  vec3 df = texture2D(uDetail, vTriPos.zy * 0.95).rgb;',
          '  vec3 df2 = texture2D(uDetail, vTriPos.xy * 0.95 + 0.37).rgb;',
          '  float mic = dot(vec3(bw.x, bw.y, bw.z), vec3(df.r, dm.r, df2.r));',
          '  float fine = clamp((texture2D(uDetail, vTriPos.xz * 4.2 + 0.61).r - 0.35) / 0.5, 0.0, 1.0);',
          '  float macro = clamp((dm.r - 0.30) / 0.45, 0.0, 1.0);',
          '  float grain = texture2D(uDetail, vTriPos.xz * 13.0 + 0.17).r;',
          '  diffuseColor.rgb *= 0.66 + 0.46 * mic + 0.13 * fine + 0.10 * (grain - 0.5);',
          '  diffuseColor.rgb *= mix(vec3(0.86, 0.96, 0.82), vec3(1.10, 1.04, 0.88), macro);',
          /* 경사면·절벽에는 이끼가 스밉니다 */
          '  vec3 nrm = normalize(vTriN);',
          '  float slope = 1.0 - clamp(nrm.y, 0.0, 1.0);',
          '  float mossN = texture2D(uDetail, vTriPos.xz * 0.21 + 0.27).r;',
          '  float moss = smoothstep(0.40, 0.92, slope) * smoothstep(0.34, 0.72, mossN);',
          '  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.26, 0.38, 0.19), moss * 0.52);',
          /* 비에 젖은 윗면은 어둡고 푸르게 가라앉습니다 */
          '  float wetTop = smoothstep(0.45, 0.95, nrm.y);',
          '  diffuseColor.rgb *= mix(1.0, 0.62, uWet * wetTop);',
          '  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.80, 0.94, 1.03), uWet * wetTop * 0.7);',
          /* 암반·자갈의 광물 알갱이 — 드물게 반짝 */
          '  float spk = step(0.986, fract(sin(dot(floor(vTriPos * 13.0), vec3(12.9, 78.2, 37.7))) * 43758.5));',
          '  diffuseColor.rgb += spk * vec3(0.10, 0.095, 0.07) * smoothstep(0.25, 0.8, slope);',
          /* 땅속 탐험 — 카메라 바로 앞(반경 uCutR) 흙만 갈라 냅니다.
             굴을 파며 다니므로 카메라 앞은 늘 뚫린 공기이고, 벽은 실제 지층 그대로
             불투명하게 남아 굴·뿌리·생물이 선명하게 보입니다. */
          '  if (uUnder > 0.001) {',
          '    float uD = length(vTriPos - uEye);',
          '    float uWob = 0.10 * sin(vTriPos.x * 3.7 + 1.7) * sin(vTriPos.y * 3.1 + 0.4) * sin(vTriPos.z * 4.1 + 2.2);',
          '    float uRF = max(0.25, uCutR + uWob);',
          '    float uRB = max(0.90, uCutB + uWob * 2.6);',
          /* 코앞의 굴벽(앞면)은 아주 가까울 때만, 카메라를 감싼 흙 속면(뒷면)은 넉넉히
             들어냅니다 — 어디로 파고들어도 카메라가 흙에 파묻혀 시커먼 화면이 되지 않고,
             들어낸 자리 너머의 지층 벽이 조명을 받아 보입니다. */
          '    if (gl_FrontFacing ? (uD < uRF * uUnder) : (uD < uRB * uUnder)) discard;',
          /* 굴벽이 밋밋하지 않도록 — 높이에 따른 지층 띠 + 알갱이 결 + 자갈 + 금 */
          '    float uLayer = sin(vTriPos.y * 3.1 + sin(vTriPos.x * 0.55) * 0.7 + sin(vTriPos.z * 0.47) * 0.6);',
          '    float uBand = uLayer * 0.5 + 0.5;',
          '    float uDepthT = clamp(vTriPos.y / 7.0, 0.0, 1.0);',
          '    vec3 uTopC = vec3(0.545, 0.376, 0.227);',
          '    vec3 uDeepC = vec3(0.400, 0.296, 0.212);',
          '    vec3 uRockC = vec3(0.520, 0.492, 0.455);',
          '    vec3 uStrata = mix(mix(uTopC, uDeepC, uBand), uRockC, uDepthT * (0.30 + 0.60 * uBand));',
          '    diffuseColor.rgb = mix(diffuseColor.rgb, uStrata, 0.40);',
          '    vec3 uCell = floor(vTriPos * 9.0);',
          '    float uGrain = fract(sin(dot(uCell, vec3(12.9898, 78.233, 37.719))) * 43758.5453);',
          '    vec3 uPeb = floor(vTriPos * 2.6);',
          '    float uPebble = fract(sin(dot(uPeb, vec3(7.13, 91.7, 41.3))) * 24634.6345);',
          '    float uCrack = abs(sin(vTriPos.y * 1.9 + sin(vTriPos.x * 1.15) * 1.9 + sin(vTriPos.z * 0.95) * 1.6));',
          '    diffuseColor.rgb *= (0.78 + 0.44 * uBand) * (0.90 + 0.20 * uGrain);',
          '    diffuseColor.rgb = mix(diffuseColor.rgb, uRockC * 1.15, smoothstep(0.88, 0.99, uPebble) * 0.75);',
          '    diffuseColor.rgb *= mix(0.66, 1.0, smoothstep(0.0, 0.20, uCrack));',
          /* 거리에 따라 살짝 가라앉게 — 깊이감 */
          '    diffuseColor.rgb *= mix(1.04, 0.74, clamp(uD / 9.0, 0.0, 1.0));',
          '  }'
        ].join('\n'));
    };
    mat.customProgramCacheKey = function () { return 'terr-under-v2'; };
    this.cubeMat = mat;
  };

  P._initChunks = function () {
    /* 투시(X-ray) 호환용 빈 선 메시(스무스 곡면에는 격자선이 없습니다) */
    this.edgeMat = new THREE.LineBasicMaterial({
      color: 0x2b1c10, transparent: true, opacity: 0.45, depthWrite: false
    });
    for (var ci = 0; ci < CX * CZ; ci++) {
      var geo = new THREE.BufferGeometry();
      var mesh = new THREE.Mesh(geo, this.cubeMat);
      mesh.castShadow = true; mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.userData.chunk = ci;
      this.scene.add(mesh);

      var em = new THREE.LineSegments(new THREE.BufferGeometry(), this.edgeMat);
      em.frustumCulled = false;
      em.visible = false;
      em.renderOrder = 3;
      this.scene.add(em);

      this.chunks.push({ mesh: mesh, edges: em, n: 0, filled: 0, cap: 0 });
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
    var geo = new THREE.BoxGeometry(CELL * 0.86, CELL * 0.86, CELL * 0.86);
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
  /* 땅속 1인칭 — 흙을 카메라 주변에서 갈라 내고 옅게 비칩니다.
     mix 0 → 평소(불투명), 1 → 완전 땅속(앞은 뚫리고 뒤는 비침). */
  P.setUnder = function (on, mix, eye, cutR, cutB) {
    var m = this.cubeMat;
    var v = mix == null ? (on ? 1 : 0) : clamp(mix, 0, 1);
    this.uUnder.value = v;
    if (eye) this.uEye.value.copy(eye);
    if (cutR != null) this.uCutR.value = cutR;
    if (cutB != null) this.uCutB.value = cutB;
    /* 흙은 불투명 그대로 — 카메라를 감싼 뒷면만 셰이더에서 갈라 냅니다 */
    if (this.underOn !== (v > 0.002) && !this._xrayOn) {
      m.transparent = false;
      m.depthWrite = true;
      m.opacity = 1;
      m.side = v > 0.002 ? THREE.DoubleSide : THREE.FrontSide;
      m.needsUpdate = true;
    }
    this.underOn = v > 0.002;
  };
  /* 투시(X-ray) 상태를 재질에 반영 — 땅속 모드와 겹치지 않게 한 곳에서 */
  P.setWet = function (v) {
    this.uWet.value = Math.max(0, Math.min(1, v));
  };

  P.setWind = function (t, w) {
    windU.uTime.value = t;
    windU.uWind.value = w;
  };

  P.setXray = function (on) {
    this._xrayOn = !!on;
    if (!this.underOn) {
      var m = this.cubeMat;
      m.transparent = !!on;
      m.opacity = on ? 0.10 : 1;
      m.depthWrite = !on;
      m.side = THREE.FrontSide;
      m.needsUpdate = true;
    }
    if (this.turfCap) this.turfCap.visible = !on;
  };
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
    /* 단면 절개는 더 쓰지 않습니다(지하는 굴 안으로 직접 들어갑니다) */
    mesh.visible = false;
    mesh.geometry.setDrawRange(0, 0);
    return;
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
      for (var z = 1; z < NZ - 1; z++) {
        for (var x = 1; x < NX - 1; x++) {
          if (this.mat[(y * NZ + z) * NX + x]) continue;
          if (this._hid(x, y, z)) continue;
          if (!this.mat[((y + 1) * NZ + z) * NX + x]) continue;   // 위가 막힌 굴만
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

  /* ── 부드러운 곡면 메시 (Surface Nets) ─────────────────
     칸 고체 여부를 코너 격자로 옮겨 8칸 상자로 부드럽게 만든 밀도장을 만들고,
     0 등위면을 Surface Nets 로 이어 둥근 흙 곡면을 만듭니다.
     삽·생물이 판 자리는 칸이 빠지는 대신 둥글게 패이고, 그 청크만 다시 만듭니다. */
  P._dAt = function (i, j, k) { return this.den[(j * DZ + k) * DX + i]; };

  /* 지표 높이 — 칸 기둥 높이를 두 번 부드럽게 펴 계단을 완만한 경사로.
     굴은 이 높이와 별도로 아래쪽 공기 칸에서 빼냅니다. */
  P._buildHeight = function () {
    var h = this.hgt, tmp = this.hgtTmp, topY = this.topY, topIdx = this.topIdx;
    var base = this.hgtBase;
    for (var z = 0; z < NZ; z++) {
      for (var x = 0; x < NX; x++) {
        var t = this.colTop(x, z);
        topIdx[z * NX + x] = t;
        var tv = t < 0 ? 0 : t + 1;
        var b = base[z * NX + x];
        if (!b) { h[z * NX + x] = tv; continue; }
        /* 파고 메운 만큼만 연속 높이에서 빼고 더합니다 — 계단 없이 매끈하게 */
        h[z * NX + x] = b + (tv - (Math.round(b) + 1));
      }
    }
    for (var pass = 0; pass < 2; pass++) {
      for (var z2 = 0; z2 < NZ; z2++) {
        for (var x2 = 0; x2 < NX; x2++) {
          var a = h[z2 * NX + (x2 > 0 ? x2 - 1 : x2)], b = h[z2 * NX + x2],
            c = h[z2 * NX + (x2 < NX - 1 ? x2 + 1 : x2)];
          tmp[z2 * NX + x2] = (a + b * 2 + c) * 0.25;
        }
      }
      for (var x3 = 0; x3 < NX; x3++) {
        for (var z3 = 0; z3 < NZ; z3++) {
          var a2 = tmp[(z3 > 0 ? z3 - 1 : z3) * NX + x3], b2 = tmp[z3 * NX + x3],
            c2 = tmp[(z3 < NZ - 1 ? z3 + 1 : z3) * NX + x3];
          h[z3 * NX + x3] = (a2 + b2 * 2 + c2) * 0.25;
        }
      }
    }
    for (var z4 = 0; z4 < NZ; z4++) {
      for (var x4 = 0; x4 < NX; x4++) topY[z4 * NX + x4] = h[z4 * NX + x4] * CELL;
    }
  };

  P._buildDensity = function () {
    var den = this.den, mat = this.mat, h = this.hgt, topIdx = this.topIdx;
    for (var j = 0; j <= NY; j++) {
      for (var k = 0; k <= NZ; k++) {
        var base = (j * DZ + k) * DX;
        var kz0 = (k > 0 ? k - 1 : k), kz1 = (k < NZ ? k : NZ - 1);
        for (var i = 0; i <= NX; i++) {
          var ix0 = (i > 0 ? i - 1 : i), ix1 = (i < NX ? i : NX - 1);
          var H = (h[kz0 * NX + ix0] + h[kz0 * NX + ix1] + h[kz1 * NX + ix0] + h[kz1 * NX + ix1]) * 0.25;
          var surf = H - j;
          if (surf > 1) surf = 1; else if (surf < -1) surf = -1;
          /* 아래에 파인 굴(지표 위 하늘은 제외) 공기 칸 수 */
          var air = 0;
          for (var dj = -1; dj <= 0; dj++) {
            var y = j + dj;
            if (y < 0 || y >= NY) continue;
            for (var dk = -1; dk <= 0; dk++) {
              var z = k + dk;
              if (z < 0 || z >= NZ) continue;
              for (var di = -1; di <= 0; di++) {
                var x = i + di;
                if (x < 0 || x >= NX) continue;
                if (mat[(y * NZ + z) * NX + x]) continue;
                if (topIdx[z * NX + x] <= y + 1) continue;
                air++;
              }
            }
          }
          var cave = 0.45 - air * 0.55;
          var v = cave < surf ? cave : surf;
          /* 병 가장자리 — 흙이 유리면에서 끝나도록 바깥을 공기로 두어 옆면을 세웁니다 */
          if (i === 0 || i === NX || k === 0 || k === NZ) v = -0.95;
          den[base + i] = v;
        }
      }
    }
  };

  /* 칸 단위 좌표의 밀도(삼선형) */
  P._field = function (x, y, z) {
    var i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
    var tx = x - i, ty = y - j, tz = z - k;
    i = clamp(i, 0, NX - 1); j = clamp(j, 0, NY - 1); k = clamp(k, 0, NZ - 1);
    var d = this.den, DXl = DX, DZl = DZ;
    /* 배열은 (y*DZ + z)*DX + x 순서 — x 는 +1, z 는 +DX, y 는 +DX*DZ */
    var o = (j * DZl + k) * DXl + i;
    var d00 = d[o], d10 = d[o + 1], d01 = d[o + DXl], d11 = d[o + DXl + 1];
    var u0 = d[o + DXl * DZl], u1 = d[o + DXl * DZl + 1],
      u2 = d[o + DXl * DZl + DXl], u3 = d[o + DXl * DZl + DXl + 1];
    var b0 = d00 + (d10 - d00) * tx, b1 = d01 + (d11 - d01) * tx;
    var t0 = u0 + (u1 - u0) * tx, t1 = u2 + (u3 - u2) * tx;
    var lo = b0 + (b1 - b0) * tz, hi = t0 + (t1 - t0) * tz;
    return lo + (hi - lo) * ty;
  };

  /* 칸 색 — 재질·깊이·칸 해시(파고 메워도 같은 자리) */
  P._colFor = function (m, x, y, z, out, o) {
    var pal = this.pal;
    var base;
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
    var shade = 1 + hrange(x, z, 300 + y, -0.075, 0.075) - (1 - y / NY) * 0.16;
    var c = _tmpC.setHex(base).multiplyScalar(shade);
    out[o] = c.r; out[o + 1] = c.g; out[o + 2] = c.b;
  };

  P._buildAux = function () {
    var cc = this.cellCol, mat = this.mat;
    var n3 = NX * NY * NZ;
    for (var i = 0; i < n3; i++) {
      var m = mat[i];
      if (!m) { cc[i * 3] = cc[i * 3 + 1] = cc[i * 3 + 2] = 0; continue; }
      var y = (i / (NX * NZ)) | 0;
      var rem = i - y * NX * NZ;
      var z2 = (rem / NX) | 0, x2 = rem - z2 * NX;
      this._colFor(m, x2, y, z2, cc, i * 3);
    }
  };

  /* 정점 색 — 주변 고체 칸 색을 평균하고, 위를 향한 윗면에 잔디·모래·눈을 턱 없이 덮습니다 */
  P._vcolor = function (px, py, pz, nx, ny, nz, out, o) {
    var cx = clamp(Math.floor(px / CELL), 0, NX - 2);
    var cy = clamp(Math.floor(py / CELL), 0, NY - 2);
    var cz = clamp(Math.floor(pz / CELL), 0, NZ - 2);
    var cc = this.cellCol, mat = this.mat;
    var r = 0, g = 0, b = 0, w = 0, capW = 0, capMat = 0;
    for (var dj = 0; dj <= 1; dj++) {
      for (var dk = 0; dk <= 1; dk++) {
        for (var di = 0; di <= 1; di++) {
          var x = cx + di, y = cy + dj, z = cz + dk;
          var m = mat[(y * NZ + z) * NX + x];
          if (!m) continue;
          var q = ((y * NZ + z) * NX + x) * 3;
          r += cc[q]; g += cc[q + 1]; b += cc[q + 2]; w++;
          /* 지표 재질(잔디·이끼·모래·눈)이 곁에 있으면 윗면을 그 색으로 */
          if (m === M.grass || m === M.moss || m === M.sand || m === M.snow) { capW++; capMat = m; }
        }
      }
    }
    if (!w) {
      for (var q2 = 0; q2 < 3 && !w; q2++) {
        for (var dj2 = -1; dj2 <= 1 && !w; dj2++) {
          for (var dk2 = -1; dk2 <= 1 && !w; dk2++) {
            for (var di2 = -1; di2 <= 1 && !w; di2++) {
              var x3 = cx + di2, y3 = cy + dj2, z3 = cz + dk2;
              if (x3 < 0 || x3 >= NX || y3 < 0 || y3 >= NY || z3 < 0 || z3 >= NZ) continue;
              var m3 = mat[(y3 * NZ + z3) * NX + x3];
              if (!m3) continue;
              var q3 = ((y3 * NZ + z3) * NX + x3) * 3;
              r = cc[q3]; g = cc[q3 + 1]; b = cc[q3 + 2]; w = 1;
              if (m3 === M.grass || m3 === M.moss || m3 === M.sand || m3 === M.snow) { capW = 1; capMat = m3; }
            }
          }
        }
      }
      if (!w) { r = 0.09; g = 0.06; b = 0.04; w = 1; }
    }
    r /= w; g /= w; b /= w;
    /* 윗면 잔디·이끼·모래·눈 — 그 기둥의 지표 재질로, 지표 가까운 정점에만 */
    var cix = clamp(Math.floor(px / CELL), 0, NX - 1), ciz = clamp(Math.floor(pz / CELL), 0, NZ - 1);
    var topI = this.topIdx[ciz * NX + cix];
    if (topI >= 0 && ny > -0.3) {
      var mT = mat[(topI * NZ + ciz) * NX + cix];
      var depthC = (this.topY[ciz * NX + cix] - py) / CELL;
      if (depthC < 1.15 && (mT === M.grass || mT === M.moss || mT === M.sand || mT === M.snow)) {
        var pal = this.pal;
        if (mT === M.snow) _tmpC.setHex(0xeff6fb);
        else if (mT === M.sand) _tmpC.setHex(pal.sand);
        else if (mT === M.moss) _tmpC.setHex(pal.moss);
        else _tmpC.setHex(pal.grass[0]).lerp(_tmpC2.setHex(pal.grass[1]),
          clamp((Math.sin(px * 1.9 + pz * 0.8) * 0.5 + 0.5), 0, 1) * 0.75);
        /* 지표 가까울수록 진하게, 경사는 살짝만 */
        var t1 = clamp(1 - depthC / 1.15, 0, 1);
        var t2 = clamp((ny + 0.3) / 0.75, 0, 1);
        var k2 = (0.45 + 0.55 * t1) * (0.55 + 0.45 * t2) * 0.96;
        r += (_tmpC.r - r) * k2; g += (_tmpC.g - g) * k2; b += (_tmpC.b - b) * k2;
      }
    }
    /* 물속·물가 — 잠긴 바닥은 깊이에 따라 빛을 먹어 푸르게 가라앉습니다 */
    var wlv = this.water[ciz * NX + cix];
    if (wlv > 0 && this.pondY != null) {
      var underW = wlv * CELL - py;
      if (underW > 0.01) {
        var absb = 1 - Math.exp(-underW * 2.1);
        var algae = clamp(0.5 + 0.5 * Math.sin(px * 1.7 + pz * 2.3), 0, 1);
        r *= 1 - 0.52 * absb; g *= 1 - 0.40 * absb; b *= 1 - 0.34 * absb;
        g += 0.030 * absb * algae; b += 0.035 * absb;
      } else if (underW > -0.16) {
        var damp = clamp(1 + underW / 0.16, 0, 1) * 0.7;
        r *= 1 - 0.26 * damp; g *= 1 - 0.16 * damp; b *= 1 - 0.08 * damp;
      }
    }
    /* 정점 얼룩·색조 변화 — 같은 초록으로 칠한 판처럼 보이지 않게
       마른 자리(누렇게)와 젖은 자리(진초록), 고운 반점을 세 겹으로 */
    var mx = Math.floor(px * 2.6), mz = Math.floor(pz * 2.6);
    var nA = hash2(mx, mz, 401), nB = hash2(Math.floor(px * 0.8) + 5, Math.floor(pz * 0.8) + 9, 402);
    var nC = hash2(Math.floor(px * 8.5) + 1, Math.floor(pz * 8.5) + 2, 403);
    var tone = 0.88 + (nB - 0.5) * 0.22 + (nA - 0.5) * 0.15 + (nC - 0.5) * 0.08;
    var warm = (nB - 0.5) * 0.13 + (nA - 0.5) * 0.07;
    r *= tone * (1 + warm);
    g *= tone;
    b *= tone * (1 - warm * 0.8);
    out[o] = r; out[o + 1] = g; out[o + 2] = b;
  };

  /* 칸마다 정점 하나(등위면 교차점 평균) + 부드러운 법선·색 */
  P._buildVerts = function () {
    var vi = this.vertIdx, vp = this.vertPos, vn = this.vnor, vc = this.vcol;
    var nv = 0, cs = new Float64Array(8);
    for (var k = 0; k < NZ; k++) {
      for (var j = 0; j < NY; j++) {
        for (var i = 0; i < NX; i++) {
          var ci = (j * NZ + k) * NX + i;
          cs[0] = this._dAt(i, j, k); cs[1] = this._dAt(i + 1, j, k);
          cs[2] = this._dAt(i, j + 1, k); cs[3] = this._dAt(i + 1, j + 1, k);
          cs[4] = this._dAt(i, j, k + 1); cs[5] = this._dAt(i + 1, j, k + 1);
          cs[6] = this._dAt(i, j + 1, k + 1); cs[7] = this._dAt(i + 1, j + 1, k + 1);
          var mask = 0;
          for (var q = 0; q < 8; q++) if (cs[q] > 0) mask |= (1 << q);
          if (mask === 0 || mask === 255) { vi[ci] = -1; continue; }
          var px = 0, py = 0, pz = 0, cnt = 0;
          for (var e = 0; e < 12; e++) {
            var a = EDGE_A[e], b = EDGE_B[e], ca = cs[a], cb = cs[b];
            if ((ca > 0) === (cb > 0)) continue;
            var t = ca / (ca - cb);
            px += CORNER_X[a] + (CORNER_X[b] - CORNER_X[a]) * t;
            py += CORNER_Y[a] + (CORNER_Y[b] - CORNER_Y[a]) * t;
            pz += CORNER_Z[a] + (CORNER_Z[b] - CORNER_Z[a]) * t;
            cnt++;
          }
          px = (i + px / cnt) * CELL; py = (j + py / cnt) * CELL; pz = (k + pz / cnt) * CELL;
          var o = nv * 3;
          vp[o] = px; vp[o + 1] = py; vp[o + 2] = pz;
          /* 법선 = 밀도 기울기의 반대(바깥) — 이웃 정점과 부드럽게 이어집니다 */
          var gx = this._field(px / CELL + 0.32, py / CELL, pz / CELL) - this._field(px / CELL - 0.32, py / CELL, pz / CELL);
          var gy = this._field(px / CELL, py / CELL + 0.32, pz / CELL) - this._field(px / CELL, py / CELL - 0.32, pz / CELL);
          var gz = this._field(px / CELL, py / CELL, pz / CELL + 0.32) - this._field(px / CELL, py / CELL, pz / CELL - 0.32);
          var gl = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1;
          gx /= -gl; gy /= -gl; gz /= -gl;
          vn[o] = gx; vn[o + 1] = gy; vn[o + 2] = gz;
          this._vcolor(px, py, pz, gx, gy, gz, vc, o);
          /* ── 정점 앰비언트 오클루전 ─────────────────────
             주변 여섯 방향을 찔러 흙이 에워싼 정도를 재고 색을
             어둡게 합니다. 움푹한 곳·바위 밑·굴 입구에 그늘이 앉아
             표면이 평평한 판처럼 보이지 않습니다. */
          var occ = 0, R2 = 0.62;
          if (this._field((px + R2) / CELL, py / CELL, pz / CELL) > 0) occ++;
          if (this._field((px - R2) / CELL, py / CELL, pz / CELL) > 0) occ++;
          if (this._field(px / CELL, (py + R2) / CELL, pz / CELL) > 0) occ++;
          if (this._field(px / CELL, (py - R2) / CELL, pz / CELL) > 0) occ++;
          if (this._field(px / CELL, py / CELL, (pz + R2) / CELL) > 0) occ++;
          if (this._field(px / CELL, py / CELL, (pz - R2) / CELL) > 0) occ++;
          var ao = clamp((occ - 1) / 5, 0, 1);
          var shade2 = 1 - ao * 0.46;
          vc[o] *= shade2; vc[o + 1] *= shade2; vc[o + 2] *= shade2;
          vi[ci] = nv;
          nv++;
        }
      }
    }
    this.vertCount = nv;
  };

  /* 청크 하나의 삼각형 메시 — 등위면을 가로지르는 격자 모서리마다 사각형 하나 */
  P._chunkMesh = function (ci) {
    var ch = this.chunks[ci];
    var cx0 = (ci & 1) ? NX / 2 : 0, cz0 = (ci & 2) ? NZ / 2 : 0;
    var vp = this.vertPos, vn = this.vnor, vc = this.vcol, vi = this.vertIdx;
    var pos = [], nor = [], col = [], uv = [];
    var self = this;
    function vIdx(x, y, z) {
      if (x < 0 || x >= NX || y < 0 || y >= NY || z < 0 || z >= NZ) return -1;
      return vi[(y * NZ + z) * NX + x];
    }
    var uvAxis = 1;      /* 법선이 섞인 자리는 두 투영을 부드럽게 섞어 이어 붙입니다 */
    function put(a) {
      var o = a * 3;
      pos.push(vp[o], vp[o + 1], vp[o + 2]);
      nor.push(vn[o], vn[o + 1], vn[o + 2]);
      col.push(vc[o], vc[o + 1], vc[o + 2]);
      /* 정점 법선이 가장 큰 축으로 투영 — 사각형마다 축을 바꿀 때 생기던
         경사면의 점선 이음매 없이, 칸 경계에서도 글자가 이어집니다. */
      var nx2 = Math.abs(vn[o]), ny2 = Math.abs(vn[o + 1]), nz2 = Math.abs(vn[o + 2]);
      var u, v;
      if (ny2 >= nx2 && ny2 >= nz2) { u = vp[o]; v = vp[o + 2]; }
      else if (nx2 >= nz2) { u = vp[o + 2]; v = vp[o + 1]; }
      else { u = vp[o]; v = vp[o + 1]; }
      uv.push(u * 0.9, v * 0.9);
    }
    function quad(a, b, c, d, ax, ay, az) {
      if (a < 0 || b < 0 || c < 0 || d < 0) return;
      var nax = Math.abs(ax), nay = Math.abs(ay), naz = Math.abs(az);
      uvAxis = (nay >= nax && nay >= naz) ? 1 : (nax >= naz ? 0 : 2);
      var o = a * 3;
      var e1x = vp[b * 3] - vp[o], e1y = vp[b * 3 + 1] - vp[o + 1], e1z = vp[b * 3 + 2] - vp[o + 2];
      var e2x = vp[c * 3] - vp[o], e2y = vp[c * 3 + 1] - vp[o + 1], e2z = vp[c * 3 + 2] - vp[o + 2];
      var gx = e1y * e2z - e1z * e2y, gy = e1z * e2x - e1x * e2z, gz = e1x * e2y - e1y * e2x;
      if (gx * ax + gy * ay + gz * az < 0) { var t = b; b = d; d = t; }
      put(a); put(b); put(c);
      put(a); put(c); put(d);
    }
    for (var lz = 0; lz < CD; lz++) {
      for (var lx = 0; lx < CW; lx++) {
        var x = cx0 + lx, z = cz0 + lz;
        for (var y = 0; y < NY; y++) {
          var d0 = this._dAt(x, y, z);
          /* x 모서리 */
          if ((d0 > 0) !== (this._dAt(x + 1, y, z) > 0)) {
            var sx = d0 > 0 ? 1 : -1;
            quad(vIdx(x, y - 1, z - 1), vIdx(x, y, z - 1), vIdx(x, y, z), vIdx(x, y - 1, z), sx, 0, 0);
          }
          /* y 모서리 */
          if ((d0 > 0) !== (this._dAt(x, y + 1, z) > 0)) {
            var sy = d0 > 0 ? 1 : -1;
            quad(vIdx(x - 1, y, z - 1), vIdx(x, y, z - 1), vIdx(x, y, z), vIdx(x - 1, y, z), 0, sy, 0);
          }
          /* z 모서리 */
          if ((d0 > 0) !== (this._dAt(x, y, z + 1) > 0)) {
            var sz = d0 > 0 ? 1 : -1;
            quad(vIdx(x - 1, y - 1, z), vIdx(x, y - 1, z), vIdx(x, y, z), vIdx(x - 1, y, z), 0, 0, sz);
          }
        }
      }
    }
    var g = ch.mesh.geometry;
    function set(name, arr, isize) {
      var att = g.getAttribute(name);
      if (!att || att.array.length < arr.length) {
        g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(arr), isize));
        att = g.getAttribute(name);
      } else {
        att.array.set(arr);
        att.needsUpdate = true;
      }
      att.setUsage(THREE.DynamicDrawUsage);
    }
    set('position', pos, 3); set('normal', nor, 3); set('color', col, 3); set('uv', uv, 2);
    g.setDrawRange(0, pos.length / 3);
    ch.n = pos.length / 3;
    ch.mesh.visible = ch.n > 0;
  };

  /* 투시·단면 시절의 복셀 격자선 — 스무스 곡면에서는 쓰지 않습니다 */
  P.buildEdges = function () {
    for (var ci = 0; ci < this.chunks.length; ci++) {
      var ch = this.chunks[ci];
      if (ch.edges) { ch.edges.visible = false; ch.edges.geometry.setDrawRange(0, 0); }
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
  /* 청크 경계 한 칸 안쪽이 바뀌면 이웃 청크도 다시 만들어야 곡면에 틈이 생기지 않습니다 */
  P._dirtyCell = function (x, z) {
    var hx = NX / 2, hz = NZ / 2;
    var sx = x >= hx ? 1 : 0, sz = z >= hz ? 2 : 0;
    this.dirty[sx + sz] = true;
    var ex = Math.abs(x - hx) <= 1, ez = Math.abs(z - hz) <= 1;
    if (ex) this.dirty[(1 - sx) + sz] = true;
    if (ez) this.dirty[sx + (2 - sz)] = true;
    if (ex && ez) this.dirty[(1 - sx) + (2 - sz)] = true;
  };
  P.markAll = function () { for (var i = 0; i < 4; i++) this.dirty[i] = true; };

  /* 칸 높이 → 세계 y */
  P.cellY = function (y) { return (y + 0.5) * CELL; };
  P.colTop = function (x, z) {   // 이 기둥의 가장 높은 흙 칸 index (-1 없음)
    for (var y = NY - 1; y >= 0; y--) if (this.mat[(y * NZ + z) * NX + x]) return y;
    return -1;
  };
  /* 흙만의 높이(물 제외) */
  P.groundAt = function (wx, wz) {
    var fx = clamp(wx / CELL - 0.5, 0, NX - 1), fz = clamp(wz / CELL - 0.5, 0, NZ - 1);
    var x0 = Math.floor(fx), z0 = Math.floor(fz);
    var tx = fx - x0, tz = fz - z0;
    var x1 = Math.min(NX - 1, x0 + 1), z1 = Math.min(NZ - 1, z0 + 1);
    var h = this.hgt;
    var a = h[z0 * NX + x0], b = h[z0 * NX + x1], c = h[z1 * NX + x0], d = h[z1 * NX + x1];
    return ((a + (b - a) * tx) * (1 - tz) + (c + (d - c) * tx) * tz) * CELL;
  };
  /* 세계 좌표의 지표 높이 — 그려지는 곡면과 같은 부드러운 높이.
     등위면(실제로 보이는 흙 표면)을 칸마다 재어 둔 surfCol 이 있으면 그것을
     씁니다. 칸 높이(hgt)만 쓰면 병 가장자리·파낸 자리에서 그려지는 곡면보다
     최대 1.1(≈2칸) 높게 나와, 그 위에 선 생물·풀이 허공에 뜹니다. */
  P.heightAt = function (wx, wz) {
    if (this.surfCol) return this.surfaceAt(wx, wz);
    var fx = clamp(wx / CELL - 0.5, 0, NX - 1), fz = clamp(wz / CELL - 0.5, 0, NZ - 1);
    var x0 = Math.floor(fx), z0 = Math.floor(fz);
    var tx = fx - x0, tz = fz - z0;
    var x1 = Math.min(NX - 1, x0 + 1), z1 = Math.min(NZ - 1, z0 + 1);
    var h = this.hgt;
    var a = h[z0 * NX + x0], b = h[z0 * NX + x1], c = h[z1 * NX + x0], d = h[z1 * NX + x1];
    var y = ((a + (b - a) * tx) * (1 - tz) + (c + (d - c) * tx) * tz) * CELL;
    var x = clamp(Math.floor(wx / CELL), 0, NX - 1), z = clamp(Math.floor(wz / CELL), 0, NZ - 1);
    var wl = this.water[z * NX + x];
    if (wl > 0) y = Math.max(y, wl * CELL);
    return y;
  };
  /* 등위면 높이를 칸마다(칸 중심) 재어 둔 배열 — 눈에 보이는 표면 그 자체 */
  P._buildSurfCol = function () {
    var n = NX * NZ;
    if (!this.surfCol) this.surfCol = new Float32Array(n);
    var sc = this.surfCol;
    for (var z = 0; z < NZ; z++) {
      for (var x = 0; x < NX; x++) {
        var est = this.hgt[z * NX + x];
        var cx = x + 0.5, cz = z + 0.5;
        var hi = Math.min(NY - 0.02, est + 1.4), lo = Math.max(0.02, est - 2.4);
        var y, val;
        if (this._field(cx, hi, cz) > 0) val = hi;
        else {
          var prev = hi, found = -1;
          for (y = hi - 0.4; y >= lo; y -= 0.4) {
            if (this._field(cx, y, cz) > 0) { found = y; break; }
            prev = y;
          }
          if (found < 0) val = lo;
          else {
            var a = found, b = prev;
            for (var i = 0; i < 6; i++) {
              var m = (a + b) * 0.5;
              if (this._field(cx, m, cz) > 0) a = m; else b = m;
            }
            val = a;
          }
        }
        sc[z * NX + x] = val * CELL;
      }
    }
  };

  /* 세계 좌표에서 눈에 보이는 흙 표면(등위면) 높이 — 물이 있으면 물높이까지 */
  P.surfaceAt = function (wx, wz) {
    var sc = this.surfCol;
    if (!sc) return this.heightAt(wx, wz);
    var fx = clamp(wx / CELL - 0.5, 0, NX - 1), fz = clamp(wz / CELL - 0.5, 0, NZ - 1);
    var x0 = Math.floor(fx), z0 = Math.floor(fz);
    var tx = fx - x0, tz = fz - z0;
    var x1 = Math.min(NX - 1, x0 + 1), z1 = Math.min(NZ - 1, z0 + 1);
    var a = sc[z0 * NX + x0], b = sc[z0 * NX + x1], c = sc[z1 * NX + x0], d = sc[z1 * NX + x1];
    var y = ((a + (b - a) * tx) * (1 - tz) + (c + (d - c) * tx) * tz);
    var x = clamp(Math.floor(wx / CELL), 0, NX - 1), z = clamp(Math.floor(wz / CELL), 0, NZ - 1);
    var wl = this.water[z * NX + x];
    if (wl > 0) y = Math.max(y, wl * CELL);
    return y;
  };

  /* 흙만의 표면(물 제외) — 물리에 쓰는 바닥 높이. 등위면이라 눈에 보이는 면과 같습니다. */
  P.soilAt = function (wx, wz) {
    var sc = this.surfCol;
    if (!sc) return this.groundAt(wx, wz);
    var fx = clamp(wx / CELL - 0.5, 0, NX - 1), fz = clamp(wz / CELL - 0.5, 0, NZ - 1);
    var x0 = Math.floor(fx), z0 = Math.floor(fz);
    var tx = fx - x0, tz = fz - z0;
    var x1 = Math.min(NX - 1, x0 + 1), z1 = Math.min(NZ - 1, z0 + 1);
    var a = sc[z0 * NX + x0], b = sc[z0 * NX + x1], c = sc[z1 * NX + x0], d = sc[z1 * NX + x1];
    return ((a + (b - a) * tx) * (1 - tz) + (c + (d - c) * tx) * tz);
  };

  P.waterAt = function (wx, wz) {
    var x = clamp(Math.floor(wx / CELL), 0, NX - 1);
    var z = clamp(Math.floor(wz / CELL), 0, NZ - 1);
    var wl = this.water[z * NX + x];
    if (wl <= 0) return 0;
    /* 깊이 = 물높이 − 흙 표면. heightAt 은 물높이까지 포함하므로 쓰지 않습니다. */
    return Math.max(0, wl * CELL - this.soilAt(wx, wz));
  };

  /* ── 정확한 그려지는 표면 높이 ─────────────────────────
     heightAt 은 칸 높이를 평탄화한 어림값이라, 등위면(실제로 보이는 곡면)과
     최대 0.1 정도 어긋납니다. 돌·소품을 ‘살짝 박히게’ 올리려면 실제 곡면이
     필요하므로, 밀도장을 위에서 아래로 훑어 0 등위면을 이분법으로 찾습니다. */
  P.surfaceY = function (wx, wz) {
    if (!this.hgt) return 0;
    var cx = clamp(wx / CELL, 0, NX - 0.001);
    var cz = clamp(wz / CELL, 0, NZ - 0.001);
    var x0 = Math.min(NX - 1, Math.floor(cx)), z0 = Math.min(NZ - 1, Math.floor(cz));
    var est = this.hgt[z0 * NX + x0];            // 칸 단위 어림 높이
    var hi = Math.min(NY - 0.02, est + 1.4);
    var lo = Math.max(0.02, est - 2.2);
    var step = 0.12;
    var yPrev = hi, dPrev = this._field(cx, hi, cz);
    if (dPrev > 0) return hi * CELL;
    for (var y = hi - step; y >= lo; y -= step) {
      var d = this._field(cx, y, cz);
      if (d > 0) {
        var a = y, b = yPrev;                    // a: 흙, b: 공기
        for (var i = 0; i < 9; i++) {
          var m = (a + b) * 0.5;
          if (this._field(cx, m, cz) > 0) a = m; else b = m;
        }
        return a * CELL;
      }
      yPrev = y; dPrev = d;
    }
    return lo * CELL;
  };

  /* 발자국(footprint) 안에서 가장 낮은 표면 — 경사면에서도 빈틈이 생기지 않게 */
  P.surfaceMin = function (wx, wz, r, n) {
    var m = this.surfaceY(wx, wz);
    if (!r || r <= 0.01) return m;
    n = n || 8;
    for (var i = 0; i < n; i++) {
      var a = i / n * Math.PI * 2;
      var v = this.surfaceY(wx + Math.cos(a) * r, wz + Math.sin(a) * r);
      if (v < m) m = v;
    }
    return m;
  };

  /* ── 지형 만들기 ─────────────────────────────────────── */
  /* 바이옴별 언덕 높이(칸 단위, 연속) — 생성과 저장 복원이 같은 곡면을 씁니다 */
  P._initNoise = function (biomeId) {
    this._n1 = noise2(biomeId === 'pond' ? 11 : biomeId === 'desert' ? 23 : biomeId === 'snow' ? 37 : 5);
    this._n2 = noise2(biomeId === 'pond' ? 71 : 43);
    this._nBase = biomeId === 'desert' ? 8.6 : 9.2;
    this._nAmp = biomeId === 'desert' ? 2.2 : biomeId === 'snow' ? 2.8 : 3.0;
    this._nBiome = biomeId;
  };
  P._hAt = function (biomeId, x, z) {
    if (!this._n1 || this._nBiome !== biomeId) this._initNoise(biomeId);
    var n1 = this._n1, n2 = this._n2;
    var u = x / (NX - 1), v = z / (NZ - 1);
    var h = this._nBase
      + n1(x * 0.075, z * 0.075) * this._nAmp
      + n2(x * 0.16, z * 0.16) * this._nAmp * 0.22
      + n2(x * 0.42, z * 0.42) * this._nAmp * 0.07;
    /* 병 가장자리는 조금 낮게 — 디오라마 단면이 보이도록 */
    h *= 0.72 + 0.28 * Math.sin(Math.PI * clamp(u, 0, 1)) * (0.7 + 0.3 * Math.sin(Math.PI * clamp(v, 0, 1)));
    if (biomeId === 'forest') {
      h += 1.9 * Math.exp(-Math.pow((u - 0.24) * 3.1, 2) - Math.pow((v - 0.55) * 2.4, 2));
    }
    if (biomeId === 'pond') {
      /* 연못 — 가운데는 넓고 평평한 바닥, 물가로 완만히 올라오는 사발.
         안쪽은 노이즈를 눌러 잔물결 하나 없이 매끈한 진흙·모래 바닥이 되게 합니다.
         (노이즈를 그대로 두면 바닥 봉우리가 물높이를 뚫고 올라와 물이 격자처럼 끊깁니다) */
      var dd = Math.hypot((u - 0.50) * 1.15, (v - 0.55) * 1.35);
      var bt = clamp((dd - 0.115) / 0.255, 0, 1);
      var bowl = 1 - bt * bt * (3 - 2 * bt);        // 1(바닥 가운데) → 0(물가)
      var bed = this._nBase * 0.585;                // ≈ 5.4칸 — 물가보다 1.3~2m 깊게
      h = h + (bed - h) * bowl * 0.94;
    }
    if (biomeId === 'snow') {
      h += 1.4 * Math.exp(-Math.pow((u - 0.7) * 3.2, 2) - Math.pow((v - 0.4) * 2.6, 2));
    }
    return h;
  };

  P.generate = function (biomeId) {
    this.biome = biomeId;
    var p = PAL[biomeId] || PAL.forest;
    this.pal = p;
    this.mat.fill(AIR);
    this.water.fill(0);
    if (this.pondMask) this.pondMask.fill(0);
    this._initNoise(biomeId);
    for (var z = 0; z < NZ; z++) {
      for (var x = 0; x < NX; x++) {
        var h = this._hAt(biomeId, x, z);
        this.hgtBase[z * NX + x] = h;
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
    /* 땅속 굴 몇 개 — 처음부터 지렁이·두더지가 다닐 길 */
    this._seedTunnels();
    this.markAll();
    this.waterDirty = true;
    this.rebuild(true);
    /* 연못 — 곡면을 실제로 잰 뒤에 물을 채웁니다.
       정수 칸 높이(colTop+1)로 물높이를 잡으면 화면에 그려지는 등위면과 거의 같은 높이에
       깔려 z-fighting(물이 초록 격자판으로 보이는 현상)이 생깁니다. */
    if (biomeId === 'pond') {
      this._fillPond();
      this.markAll();
      this.rebuild(true);
      this.waterDirty = true;
    }
  };

  /* 연못 물 — 눈에 보이는 지면 곡면(surfCol)을 재서 물높이를 정합니다.
     물가 고리에서 가장 낮은 지면보다 살짝 아래가 수면이고, 그보다 낮은 바닥은 모두 잠깁니다. */
  P._fillPond = function () {
    var sc = this.surfCol;
    if (!sc || this.biome !== 'pond') return;
    var x, z, i, floorY = Infinity, ringYs = [];
    for (z = 1; z < NZ - 1; z++) {
      for (x = 1; x < NX - 1; x++) {
        var u = (x + 0.5) / NX, v = (z + 0.5) / NZ;
        var dd = Math.hypot((u - 0.50) * 1.15, (v - 0.55) * 1.35);
        var s = sc[z * NX + x];
        if (dd < 0.22) { if (s < floorY) floorY = s; }            // 분지 바닥
        else if (dd > 0.33 && dd < 0.47) ringYs.push(s);          // 물가 둘레
      }
    }
    if (!isFinite(floorY) || !ringYs.length) return;
    ringYs.sort(function (a, b) { return a - b; });
    var lowRing = ringYs[Math.floor(ringYs.length * 0.18)];       // 둘레의 낮은 쪽
    /* 바닥에서 1.25m 깊이까지 — 둘레가 낮으면 그보다 7cm 아래에서 넘칩니다 */
    var waterY = Math.min(floorY + 1.25, lowRing - 0.07);
    if (waterY < floorY + 0.35) waterY = floorY + 0.35;
    var wl = waterY / CELL;
    var deep = 0;
    /* 연못은 한 덩어리입니다 — 가장 깊은 칸에서 연결된 바닥만 잠급니다.
       멀리 떨어진 낮은 구석까지 물이 번져 잔디밭이 잠기는 일을 막습니다. */
    var cand = new Uint8Array(NX * NZ), wet = new Uint8Array(NX * NZ);
    var bi = -1, bx = 0, bz = 0, bDep = -1;
    for (z = 1; z < NZ - 1; z++) {
      for (x = 1; x < NX - 1; x++) {
        var ub = (x + 0.5) / NX, vb = (z + 0.5) / NZ;
        var db = Math.hypot((ub - 0.50) * 1.15, (vb - 0.55) * 1.35);
        if (db > 0.50) continue;
        var depb = waterY - sc[z * NX + x];
        if (depb < 0.10) continue;
        cand[z * NX + x] = 1;
        if (depb > bDep) { bDep = depb; bx = x; bz = z; }
      }
    }
    if (bDep > 0) {
      var queue = [bz * NX + bx];
      wet[queue[0]] = 1;
      while (queue.length) {
        var qi = queue.shift();
        var qx = qi % NX, qz = (qi - qx) / NX;
        for (var k4 = 0; k4 < 4; k4++) {
          var ax = qx + (k4 === 0 ? 1 : k4 === 1 ? -1 : 0);
          var az = qz + (k4 === 2 ? 1 : k4 === 3 ? -1 : 0);
          if (ax < 1 || ax >= NX - 1 || az < 1 || az >= NZ - 1) continue;
          var ai = az * NX + ax;
          if (wet[ai] || !cand[ai]) continue;
          wet[ai] = 1; queue.push(ai);
        }
      }
      var fringe = [];
      for (z = 1; z < NZ - 1; z++) {
        for (x = 1; x < NX - 1; x++) {
          i = z * NX + x;
          if (wet[i] || cand[i]) continue;
          if (waterY - sc[i] < 0.015) continue;
          var u4 = (x + 0.5) / NX, v4 = (z + 0.5) / NZ;
          if (Math.hypot((u4 - 0.50) * 1.15, (v4 - 0.55) * 1.35) > 0.50) continue;
          var near = false;
          if (x > 0 && wet[i - 1]) near = true;
          if (x < NX - 1 && wet[i + 1]) near = true;
          if (z > 0 && wet[i - NX]) near = true;
          if (z < NZ - 1 && wet[i + NX]) near = true;
          if (near) fringe.push(i);
        }
      }
      for (var fi = 0; fi < fringe.length; fi++) wet[fringe[fi]] = 1;
    }
    for (z = 1; z < NZ - 1; z++) {
      for (x = 1; x < NX - 1; x++) {
        i = z * NX + x;
        if (!wet[i]) continue;
        this.water[i] = Math.min(NY - 1, wl);
        if (this.pondMask) this.pondMask[i] = 1;
        var depW = waterY - sc[i];
        if (depW > deep) deep = depW;
        /* 연못 바닥 — 물가 얕은 퇴는 젖은 진흙, 안쪽은 모래·자갈에 이끼가 드문드문 */
        var top = this.colTop(x, z);
        if (top > 0) {
          var hsh = (x * 7 + z * 13) % 13;
          var bedM = depW < 0.22 ? M.mud
            : (hsh < 2 ? M.gravel : (hsh < 4 ? M.moss : (hsh === 5 ? M.mud : M.sand)));
          this.mat[(top * NZ + z) * NX + x] = bedM;
          if (top > 1 && hsh === 6) this.mat[((top - 1) * NZ + z) * NX + x] = M.gravel;
        }
      }
    }
    this.pondY = waterY;
    this.pondDepth = deep;
    this.waterDirty = true;
  };

  /* 칸 좌표(실수) 반경 파기 — 지표를 뚫지 않게 표면 3칸 아래까지만 */
  P._tunnelAt = function (fx, fy, fz, r) {
    var cx = Math.round(fx), cy = Math.round(fy), cz = Math.round(fz);
    var R = Math.ceil(r);
    var n = 0;
    for (var dy = -R; dy <= R; dy++) {
      for (var dz = -R; dz <= R; dz++) {
        for (var dx = -R; dx <= R; dx++) {
          if (dx * dx + dy * dy + dz * dz > r * r) continue;
          var x = cx + dx, y = cy + dy, z = cz + dz;
          if (x < 1 || x >= NX - 1 || z < 1 || z >= NZ - 1 || y < 1 || y >= NY - 1) continue;
          /* 굴이 지표를 뚫고 나오지 않도록 표면 아래 네 칸은 남깁니다 */
          if (y > this.colTop(x, z) - 4) continue;
          var j = (y * NZ + z) * NX + x;
          if (this.mat[j]) { this.mat[j] = AIR; this._dirtyCell(x, z); n++; }
        }
      }
    }
    return n;
  };

  P._tunnelLine = function (a, b, r) {
    var dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    var len = Math.sqrt(dx * dx + dy * dy + dz * dz);
    var steps = Math.max(1, Math.ceil(len / 0.6));
    for (var i = 0; i <= steps; i++) {
      var t = i / steps;
      this._tunnelAt(a.x + dx * t, a.y + dy * t, a.z + dz * t, r);
    }
  };

  /* 땅속 굴 — 순환로(고리) + 넉넉한 방 + 방끼리 잇는 지름길.
     어느 방에서 들어가도 막다른 길에 걸리지 않고 한 바퀴 돌아 나올 수 있습니다. */
  P._seedTunnels = function () {
    var rnd = mulberry32(this.biome === 'desert' ? 8 : 21);
    this.rooms = [];
    var ccx = NX * (0.40 + rnd() * 0.16), ccz = NZ * (0.46 + rnd() * 0.12);
    var rx = NX * (0.235 + rnd() * 0.03), rz = NZ * (0.25 + rnd() * 0.04);
    var y0 = 4.1 + rnd() * 0.9;
    var ring = [];
    var steps = 132;
    for (var i = 0; i <= steps; i++) {
      var a = i / steps * Math.PI * 2;
      var x = ccx + Math.cos(a) * rx;
      var z = ccz + Math.sin(a) * rz;
      var y = y0 + Math.sin(a * 2 + 0.6) * 1.05 + Math.sin(a * 3 - 1.2) * 0.4;
      this._tunnelAt(x, y, z, 1.62);
      if (i % 11 === 0) ring.push({ x: x, y: y, z: z });
    }
    /* 방 3곳 — 고리 위에 앉혀 통로와 자연스럽게 이어집니다 */
    for (var k = 0; k < 3; k++) {
      var a2 = (k / 3) * Math.PI * 2 + 0.35 + rnd() * 0.12;
      var bx = ccx + Math.cos(a2) * rx, bz = ccz + Math.sin(a2) * rz;
      var by = y0 + Math.sin(a2 * 2 + 0.6) * 1.05;
      this._tunnelAt(bx, by, bz, 2.45);
      this._tunnelAt(bx, by - 0.9, bz, 1.9);
      this.rooms.push({ x: bx, y: by, z: bz });
    }
    /* 방 사이 지름길 2개 — 고리를 가로지르는 길(순환·분기) */
    if (ring.length > 6) {
      this._tunnelLine(ring[1], ring[Math.floor(ring.length * 0.55)], 1.5);
      this._tunnelLine(ring[Math.floor(ring.length * 0.75)], ring[Math.floor(ring.length * 0.28)], 1.5);
    }
    /* 방에서 위로 뻗는 세로 굴 — 굴이 입체적으로 이어집니다(표면 3칸 아래에서 멈춤) */
    for (var r2 = 0; r2 < this.rooms.length; r2++) {
      var rm = this.rooms[r2];
      var up = rm.y + 1.6 + rnd() * 0.6;
      this._tunnelLine({ x: rm.x, y: rm.y, z: rm.z }, { x: rm.x + (rnd() - 0.5) * 1.2, y: up, z: rm.z + (rnd() - 0.5) * 1.2 }, 1.28);
    }
    this.markAll();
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
    if (n) { this.waterDirty = true; this.pendingDig = true; }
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
    if (n) { this.waterDirty = true; this.pendingDig = true; }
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
  /* 기둥의 바닥 높이(칸 단위) — 눈에 보이는 등위면 기준.
     정수 칸(colTop+1)으로 잡으면 보이는 곡면과 어긋나 물과 지면이 겹칩니다. */
  P.floorCells = function (x, z) {
    if (this.surfCol) return this.surfCol[z * NX + x] / CELL;
    return this.colTop(x, z) + 1;
  };
  P.pour = function (wx, wz, amount) {
    var x = clamp(Math.floor(wx / CELL), 0, NX - 1);
    var z = clamp(Math.floor(wz / CELL), 0, NZ - 1);
    var i = z * NX + x;
    var surf = this.surfCol ? this.surfCol[i] : (this.colTop(x, z) + 1) * CELL;
    var top = Math.max((this.colTop(x, z) + 1) * CELL, surf) + 0.05;
    var cur = this.water[i] * CELL;
    var want = Math.max(cur, top) + amount;
    this.water[i] = Math.min(NY - 1, want / CELL);
    this.waterDirty = true;
    this._spreadWater();
    return this.water[i];
  };

  P._spreadWater = function () {
    var w = this.water, pm = this.pondMask;
    for (var pass = 0; pass < 3; pass++) {
      for (var z = 0; z < NZ; z++) {
        for (var x = 0; x < NX; x++) {
          var i = z * NX + x;
          if (w[i] <= 0) continue;
          if (pm && pm[i]) continue;              // 연못은 늘 같은 높이로 고여 있습니다
          var top = this.floorCells(x, z);
          if (w[i] < top) { w[i] = 0; continue; }
          for (var k = 0; k < 4; k++) {
            var nx = x + (k === 0 ? 1 : k === 1 ? -1 : 0);
            var nz = z + (k === 2 ? 1 : k === 3 ? -1 : 0);
            if (nx < 0 || nx >= NX || nz < 0 || nz >= NZ) continue;
            var j = nz * NX + nx;
            if (pm && pm[j]) continue;
            var ntop = this.floorCells(nx, nz);
            /* 바닥이 더 낮은 쪽으로만 흘러 고입니다 — 물가 언덕을 넘어 번지지 않게 */
            if (ntop > top - 0.01) continue;
            var diff = w[i] - Math.max(w[j], ntop);
            if (diff > 0.05) {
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
    /* 풀잎 — 곧은 원뿔 대신 세 마디로 휘어 오르는 잎사귀.
       밑동은 넓고 끝은 뾰족하며, 끝으로 갈수록 밝아집니다.
       바람은 정점 셰이더가 마디 높이에 따라 흔듭니다. */
    this.decorBlade = inst(bladeGeometry(), 16000, { side: THREE.DoubleSide, vertexColors: true });
    var bladeMat = this.decorBlade.material;
    bladeMat.onBeforeCompile = function (sh) {
      sh.uniforms.uTime = windU.uTime;
      sh.uniforms.uWind = windU.uWind;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform float uWind;')
        .replace('#include <begin_vertex>', [
          '#include <begin_vertex>',
          '#ifdef USE_INSTANCING',
          '  vec3 ip = instanceMatrix[3].xyz;',
          /* 코앞(카메라 반경 0.5m)의 풀은 줄여 화면을 가리지 않게 —
             1인칭·최대 줌인에서 잔디가 화면을 덮던 문제 */
          '  float dcam = length(ip.xz - cameraPosition.xz);',
          '  transformed *= mix(0.06, 1.0, smoothstep(0.32, 1.05, dcam));',
          '  float ph = ip.x * 1.63 + ip.z * 2.07;',
          '  float sw = sin(uTime * 1.45 + ph) * 0.62 + sin(uTime * 3.3 + ph * 1.9) * 0.38;',
          '  float hh = clamp(transformed.y / 0.34, 0.0, 1.4);',
          '  transformed.x += sw * hh * hh * 0.06 * uWind;',
          '  transformed.z += sw * hh * hh * 0.035 * uWind;',
          '#endif'
        ].join('\n'));
    };
    bladeMat.customProgramCacheKey = function () { return 'blade-wind-v2'; };

    /* 고사리 · 갈대 — 잎이 여러 장 겹친 작은 다발 */
    this.decorFern = inst(fernGeometry(), 900, { side: THREE.DoubleSide, vertexColors: true });
    var fernMat = this.decorFern.material;
    fernMat.onBeforeCompile = bladeMat.onBeforeCompile;
    fernMat.customProgramCacheKey = function () { return 'fern-wind-v2'; };

    var peb = new THREE.IcosahedronGeometry(0.075, 0);
    this.decorPeb = inst(peb, 700);
    var fl = new THREE.SphereGeometry(0.05, 6, 5);
    this.decorFlower = inst(fl, 420, { emissive: 0x111111 });
    this.decorMush = inst(new THREE.ConeGeometry(0.07, 0.09, 7), 160);
  };

  /* 지표 잔디면 — 스무스 곡면은 정점 색으로 칠하므로 만들지 않습니다 */
  P._buildTurf = function () {
    if (this.turfCap) { this.turfCap.geometry.setDrawRange(0, 0); this.turfCap.visible = false; }
  };

  /* ── 풀잎 지오메트리 ────────────────────────────────────
     세 마디로 휘어 오르는 잎. 정점 색은 밑동이 어둡고 끝이 밝습니다. */
  function bladeGeometry() {
    var segs = 3, W0 = 0.032, H = 0.32, BEND = 0.10;
    var pos = [], nrm = [], col = [], uvs = [];
    var pts = [];
    for (var i = 0; i <= segs; i++) {
      var t = i / segs;
      var w = W0 * (1 - 0.90 * t) + 0.0015;
      pts.push({ y: H * t, z: BEND * t * t, w: w, t: t });
    }
    /* 십자 잎 — 같은 잎을 90도 돌려 한 장 더 둡니다.
       위에서 내려다볼 때 납작한 면이 사라져 풀이 성기게 보이던 문제를 없앱니다. */
    function push(x, y, z, t, ang) {
      var ca = Math.cos(ang), sa = Math.sin(ang);
      var X = x * ca - z * sa;
      var Z = x * sa + z * ca;
      pos.push(X, y, Z);
      nrm.push(0, 0.92, 0.40);
      var k = 0.74 + 0.52 * t;
      col.push(k, k, k);
      uvs.push(0.5 + x * 8, t);
    }
    for (var a = 0; a < 2; a++) {
      var ang = a * Math.PI * 0.5;
      for (var s2 = 0; s2 < segs; s2++) {
        var A = pts[s2], B = pts[s2 + 1];
        push(-A.w, A.y, A.z, A.t, ang); push(A.w, A.y, A.z, A.t, ang); push(B.w, B.y, B.z, B.t, ang);
        push(-A.w, A.y, A.z, A.t, ang); push(B.w, B.y, B.z, B.t, ang); push(-B.w, B.y, B.z, B.t, ang);
      }
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    return g;
  }

  /* 고사리 — 줄기를 축으로 잎이 좌우로 갈라지는 다발 */
  function fernGeometry() {
    var pos = [], nrm = [], col = [], uvs = [];
    function push(x, y, z, c, t) {
      pos.push(x, y, z); nrm.push(0, 0.9, 0.44); col.push(c, c * 1.04, c * 0.9); uvs.push(0.5, t);
    }
    for (var f = 0; f < 5; f++) {
      var ang = f / 5 * Math.PI * 2;
      var ca = Math.cos(ang), sa = Math.sin(ang);
      var ln = 0.19 + (f % 2) * 0.08;
      for (var i = 0; i < 4; i++) {
        var t0 = i / 4, t1 = (i + 1) / 4;
        var r0 = ln * Math.sin(t0 * Math.PI * 0.62) * 0.62;
        var r1 = ln * Math.sin(t1 * Math.PI * 0.62) * 0.62;
        var y0 = 0.02 + ln * 0.92 * t0, y1 = 0.02 + ln * 0.92 * t1;
        var c0 = 0.5 + 0.5 * t0, c1 = 0.5 + 0.5 * t1;
        push(ca * r0, y0, sa * r0, c0, t0); push(ca * r1, y1, sa * r1, c1, t1);
        push(ca * (r1 + 0.035), y1 - 0.01, sa * (r1 + 0.035), c1 * 0.94, t1);
        push(ca * r0, y0, sa * r0, c0, t0); push(ca * (r1 + 0.035), y1 - 0.01, sa * (r1 + 0.035), c1 * 0.94, t1);
        push(ca * (r0 + 0.035), y0 - 0.01, sa * (r0 + 0.035), c0 * 0.94, t0);
      }
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    return g;
  }

  /* 표면 장식 재배치. 난수를 한 번도 쓰지 않고 칸 좌표 해시만 쓰므로
     파기·메우기로 다시 만들어도 같은 칸의 풀은 언제나 같은 자리에 섭니다. */
  P._rebuildDecor = function () {
    var pal = this.pal;
    var blade = this.decorBlade, peb = this.decorPeb, flow = this.decorFlower, mush = this.decorMush;
    var fern = this.decorFern;
    var nb = 0, np = 0, nf = 0, nm = 0, nfern = 0;
    var gA = pal.grass;
    var c = new THREE.Color();
    var capB = blade.instanceMatrix.count, capP = peb.instanceMatrix.count,
      capF = flow.instanceMatrix.count, capM = mush.instanceMatrix.count,
      capFern = fern ? fern.instanceMatrix.count : 0;
    var isSnow = this.biome === 'snow', isDesert = this.biome === 'desert';
    this._buildTurf();
    for (var z = 0; z < NZ; z++) {
      for (var x = 0; x < NX; x++) {
        if (this._hid(x, 0, z)) continue;
        /* 병 가장자리 한 줄은 등위면이 유리면 쪽으로 꺾여 내려갑니다.
           그 칸에 풀을 심으면 보이는 곡면보다 1m 넘게 떠 보이므로 비웁니다. */
        if (x === 0 || x === NX - 1 || z === 0 || z === NZ - 1) continue;
        var top = this.colTop(x, z);
        if (top < 0) continue;
        /* 파낸 절벽 같은 급경사면에는 풀·돌을 놓지 않습니다.
           칸 중심 높이로 놓으면 비탈 끝에서 허공에 뜨기 때문입니다. */
        var scA = this.surfCol;
        if (scA) {
          var c0 = scA[z * NX + x], dmax = 0, dv;
          dv = Math.abs(scA[z * NX + (x > 0 ? x - 1 : x)] - c0); if (dv > dmax) dmax = dv;
          dv = Math.abs(scA[z * NX + (x < NX - 1 ? x + 1 : x)] - c0); if (dv > dmax) dmax = dv;
          dv = Math.abs(scA[(z > 0 ? z - 1 : z) * NX + x] - c0); if (dv > dmax) dmax = dv;
          dv = Math.abs(scA[(z < NZ - 1 ? z + 1 : z) * NX + x] - c0); if (dv > dmax) dmax = dv;
          if (dmax > 0.62) continue;
        }
        /* 물에 잠긴 땅 — 풀·꽃은 자라지 않고, 물밑에 자갈만 깔립니다 */
        var wl = this.water[z * NX + x];
        var scW = this.surfCol ? this.surfCol[z * NX + x] : top * CELL;
        var underW2 = wl > 0 && wl * CELL > scW + 0.02;
        var m = this.mat[(top * NZ + z) * NX + x];
        var y = underW2 ? scW + 0.006 : this.heightAt((x + 0.5) * CELL, (z + 0.5) * CELL);
        var wx = (x + 0.5) * CELL, wz = (z + 0.5) * CELL;

        var r = hash2(x, z, 1);
        /* 잔디를 촘촘하게 — 한 칸에 여섯에서 열두 포기, 숲은 더 빽빽하게 */
        var blades = underW2 ? 0 : (isDesert ? (r < 0.22 ? 2 + Math.floor(hash2(x, z, 2) * 3) : 0)
          : (isSnow ? (r < 0.16 ? 2 : 0)
            : (r < 0.92 ? 9 + Math.floor(hash2(x, z, 2) * 7) : 0)));
        for (var b = 0; b < blades && nb < capB; b++) {
          var k = 11 + b * 6;
          var ox = hrange(x, z, k, -0.22, 0.22), oz = hrange(x, z, k + 1, -0.22, 0.22);
          var s = hrange(x, z, k + 2, 0.55, 1.12) * (isDesert ? 0.75 : 1);
          var lean = hrange(x, z, k + 3, -0.28, 0.28);
          var rot = hrange(x, z, k + 4, 0, Math.PI * 2);
          var o = nb * 16, mtx = blade.instanceMatrix.array;
          var cs = Math.cos(rot) * s, sn = Math.sin(rot) * s;
          mtx[o] = cs; mtx[o + 1] = 0; mtx[o + 2] = -sn; mtx[o + 3] = 0;
          mtx[o + 4] = lean * 0.55; mtx[o + 5] = s * (1 - Math.abs(lean) * 0.16); mtx[o + 6] = lean * 0.22; mtx[o + 7] = 0;
          mtx[o + 8] = sn; mtx[o + 9] = 0; mtx[o + 10] = cs; mtx[o + 11] = 0;
          mtx[o + 12] = wx + ox; mtx[o + 13] = y + 0.006; mtx[o + 14] = wz + oz; mtx[o + 15] = 1;
          c.setHex(isSnow ? 0xd9e6ee : (isDesert ? pal.grass[1] : gA[(x + z + b) % 3]));
          c.multiplyScalar(hrange(x, z, k + 5, 0.82, 1.18));
          blade.instanceColor.array[nb * 3] = c.r; blade.instanceColor.array[nb * 3 + 1] = c.g; blade.instanceColor.array[nb * 3 + 2] = c.b;
          nb++;
        }
        if (r > 0.90 && np < capP) {
          var o2 = np * 16, mx2 = peb.instanceMatrix.array;
          var sc = hrange(x, z, 31, 0.5, 1.3) * (underW2 ? 0.72 : 1);
          mx2[o2] = sc; mx2[o2 + 1] = 0; mx2[o2 + 2] = 0; mx2[o2 + 3] = 0;
          mx2[o2 + 4] = 0; mx2[o2 + 5] = sc * 0.8; mx2[o2 + 6] = 0; mx2[o2 + 7] = 0;
          mx2[o2 + 8] = 0; mx2[o2 + 9] = 0; mx2[o2 + 10] = sc; mx2[o2 + 11] = 0;
          mx2[o2 + 12] = wx + hrange(x, z, 32, -0.15, 0.15); mx2[o2 + 13] = y + 0.02; mx2[o2 + 14] = wz + hrange(x, z, 33, -0.15, 0.15); mx2[o2 + 15] = 1;
          c.setHex(isDesert ? 0x9c7c52 : (isSnow ? 0xb8c8d4 : (underW2 ? 0x6d7060 : 0x7d7466)));
          c.multiplyScalar(hrange(x, z, 34, 0.85, 1.15));
          peb.instanceColor.array[np * 3] = c.r; peb.instanceColor.array[np * 3 + 1] = c.g; peb.instanceColor.array[np * 3 + 2] = c.b;
          np++;
        }
        if (!isDesert && !isSnow && !underW2 && r > 0.965 && nf < capF) {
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
        /* 고사리 — 풀보다 큰 잎 다발이 숲 바닥을 채웁니다 */
        if (fern && !isDesert && !isSnow && !underW2 && r > 0.80 && nfern < capFern) {
          var of = nfern * 16, mf = fern.instanceMatrix.array;
          var fs2 = hrange(x, z, 61, 0.7, 1.35);
          var fr = hrange(x, z, 62, 0, Math.PI * 2);
          var cf = Math.cos(fr) * fs2, sf = Math.sin(fr) * fs2;
          mf[of] = cf; mf[of + 1] = 0; mf[of + 2] = -sf; mf[of + 3] = 0;
          mf[of + 4] = 0; mf[of + 5] = fs2; mf[of + 6] = 0; mf[of + 7] = 0;
          mf[of + 8] = sf; mf[of + 9] = 0; mf[of + 10] = cf; mf[of + 11] = 0;
          mf[of + 12] = wx + hrange(x, z, 63, -0.16, 0.16); mf[of + 13] = y + 0.005; mf[of + 14] = wz + hrange(x, z, 64, -0.16, 0.16); mf[of + 15] = 1;
          c.setHex(0x5f8f46);
          c.multiplyScalar(hrange(x, z, 65, 0.8, 1.15));
          fern.instanceColor.array[nfern * 3] = c.r; fern.instanceColor.array[nfern * 3 + 1] = c.g; fern.instanceColor.array[nfern * 3 + 2] = c.b;
          nfern++;
        }
        if (!isDesert && !underW2 && r > 0.978 && nm < capM) {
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
    if (fern) fern.count = nfern;
    [blade, fern, peb, flow, mush].forEach(function (m2) {
      if (!m2) return;
      m2.instanceMatrix.needsUpdate = true;
      m2.instanceColor.needsUpdate = true;
    });
  };

  /* ── 메시 다시 만들기 ────────────────────────────────── */
  P.rebuild = function (force) {
    var now = (root.performance && performance.now()) || Date.now();
    if (!force && now - this.dirtyAt < 90) return;
    this.dirtyAt = now;
    this.version = (this.version || 0) + 1;
    /* 밀도장·정점은 전체를 한 번에 (청크 경계에서도 곡면이 이어지도록) */
    this._buildHeight();
    this._buildDensity();
    this._buildSurfCol();
    this._buildAux();
    this._buildVerts();
    for (var ci = 0; ci < 4; ci++) {
      if (!this.dirty[ci] && !force) continue;
      this.dirty[ci] = false;
      this._chunkMesh(ci);
    }
    if (this.decorBlade) this._rebuildDecor();
    if (this.showEdges) this.buildEdges();
    this._buildGlow();
  };

  /* ── 물 표면 메시 ────────────────────────────────────── */
  P.buildWaterMesh = function (mat, target) {
    var pos = [], dep = [], idx = [];
    var v = 0;
    /* 0.125 격자 — 물가가 칸 계단이 아니라 부드러운 곡선이 되게 */
    var SUB = 4, step = CELL / SUB;
    for (var z = 0; z < NZ; z++) {
      for (var x = 0; x < NX; x++) {
        var wl = this.water[z * NX + x];
        if (wl <= 0) continue;
        var y = wl * CELL;
        for (var sz = 0; sz < SUB; sz++) {
          for (var sx = 0; sx < SUB; sx++) {
            var cx = (x + (sx + 0.5) / SUB) * CELL, cz = (z + (sz + 0.5) / SUB) * CELL;
            /* 그 자리의 눈에 보이는 흙 곡면이 물 위로 올라오면 물이 없습니다.
               0.045 여유를 두어 지면과 정확히 겹치는(z-fighting) 자리를 없앱니다. */
            if (this.soilAt(cx, cz) > y - 0.045) continue;
            var x0 = x * CELL + sx * step, x1 = x0 + step;
            var z0 = z * CELL + sz * step, z1 = z0 + step;
            /* 정점마다 실제 깊이 — 칸마다 끊기던 물빛 얼룩이 사라집니다 */
            var d00 = y - this.soilAt(x0, z0), d10 = y - this.soilAt(x1, z0),
              d11 = y - this.soilAt(x1, z1), d01 = y - this.soilAt(x0, z1);
            pos.push(x0, y, z0, x1, y, z0, x1, y, z1, x0, y, z1);
            dep.push(clamp(d00 / 1.5, 0, 1), clamp(d10 / 1.5, 0, 1),
              clamp(d11 / 1.5, 0, 1), clamp(d01 / 1.5, 0, 1));
            idx.push(v, v + 1, v + 2, v, v + 2, v + 3);
            v += 4;
          }
        }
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

  /* 굴 안 1인칭 시점을 놓을 자리 — 지표 아래 3칸 이상, 사방이 트인 공기 칸.
     넓은 방일수록(주변 공기가 많을수록) 점수가 높습니다. */
  P.burrowSpots = function () {
    var out = [];
    for (var y = 2; y < NY - 2; y++) {
      for (var z = 1; z < NZ - 1; z++) {
        for (var x = 1; x < NX - 1; x++) {
          if (this.mat[(y * NZ + z) * NX + x]) continue;
          if (y > this.colTop(x, z) - 3) continue;
          if (this.solid(x + 1, y, z) || this.solid(x - 1, y, z) ||
            this.solid(x, y, z + 1) || this.solid(x, y, z - 1) ||
            this.solid(x, y + 1, z) || this.solid(x, y - 1, z)) continue;
          var air = 0;
          for (var dy = -2; dy <= 2; dy++) {
            for (var dz = -2; dz <= 2; dz++) {
              for (var dx = -2; dx <= 2; dx++) {
                if (!this.solid(x + dx, y + dy, z + dz)) air++;
              }
            }
          }
          out.push({ x: x, y: y, z: z, air: air });
        }
      }
    }
    out.sort(function (a, b) { return b.air - a.air; });
    return out.slice(0, 40).map(function (s) {
      return { x: (s.x + 0.5) * CELL, y: (s.y + 0.5) * CELL, z: (s.z + 0.5) * CELL, air: s.air, cx: s.x, cy: s.y, cz: s.z };
    });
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
    return { r: rle, w: waters, b: this.biome, rooms: this.rooms, ver: 2 };
  };

  P.restore = function (data) {
    if (!data || !data.r) return false;
    /* 예전 연못(물이 지면과 같은 높이에 깔리던 판)은 복원하지 않습니다 — 새 분지로 다시 만듭니다 */
    if (data.b === 'pond' && data.ver !== 2) return false;
    /* 저장본의 바이옴으로 곡면 기본 높이를 잡아야 지형과 지표가 어깋나지 않습니다 */
    if (data.b) this.biome = data.b;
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
    this.rooms = data.rooms || [];
    /* 저장된 흙에서 연속 높이 기준을 다시 세웁니다(곡면이 계단 없이 이어지도록) */
    this._initNoise(this.biome);
    for (var z5 = 0; z5 < NZ; z5++) {
      for (var x5 = 0; x5 < NX; x5++) this.hgtBase[z5 * NX + x5] = this._hAt(this.biome, x5, z5);
    }
    /* 연못 — 저장본은 물을 2칸마다만 담아 두므로, 복원 뒤 잰 지면을 기준으로 다시 채웁니다.
       (물이 흘러 빠지지 않게 고정하는 pondMask·물밑 색도 여기서 같이 생깁니다) */
    if (this.pondMask) this.pondMask.fill(0);
    this.pondY = null;
    this.markAll();
    this.rebuild(true);
    if (data.b === 'pond') {
      this._fillPond();
      this.markAll();
      this.rebuild(true);
    }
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
