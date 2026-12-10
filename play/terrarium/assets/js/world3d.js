/* 작은 생태계 3D — 무대
 * WebGL 테라리움 · 카메라 · 도구 · 저장 · HUD 연결.
 * window.TScene 으로 app.js 가 쓰는 장면 API 를 그대로 내보냅니다.
 */
(function (root) {
  'use strict';
  var THREE = root.THREE;
  var D = window.TData;
  var TL = window.W3Terrain, L = window.W3Life, SIM = window.W3Sim;
  var CELL = TL.CELL, WX = TL.W, WZ = TL.D, WY = TL.H;

  var TAU = Math.PI * 2;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function lerp(a, b, t) { return a + (b - a) * t; }

  var W = null;                     // world
  var renderer, scene3, camera, canvas, hooks = {};
  var cssW = 1, cssH = 1, dpr = 1;
  var time = 0, timeScale = 1, hour = 12;
  var weather = 'sun', weatherMix = 1, prevWeather = 'sun';
  var tool = 'pet';
  var cam = { theta: 0.32, phi: 1.18, dist: 19, tx: WX * 0.5, ty: 4.6, tz: WZ * 0.5 };
  var camGoal = { theta: 0.32, phi: 1.18, dist: 19, tx: WX * 0.5, ty: 4.6, tz: WZ * 0.5 };
  var mode = 'tool';                // 'tool' | 'view'
  /* 가상 조이스틱 — 언제나 화면 왼쪽 아래에서 이동을 맡습니다.
     (끌기는 늘 시점 회전, 조이스틱은 이동 — 모드를 고를 필요가 없습니다.) */
  var joy = { on: false, id: null, x: 0, y: 0, dx: 0, dy: 0, el: null, knob: null, r: 44 };
  /* 땅속 1인칭 — 굴에 갇히지 않고 흙 속을 자유롭게 나는 ‘탐험 시점’
     (벽 충돌 없음 · 유리병 경계만 지킵니다) */
  var fp = { on: false, yaw: 0, pitch: 0, eye: { x: 0, y: 0, z: 0 } };
  var fpGoal = { yaw: 0, pitch: 0, eye: { x: 0, y: 0, z: 0 } };
  var FP_R = 0.30;                  // 몸통 반경(정보 표시용)
  var underMix = 0, underGoal = 0, fpCool = 0, fpLift = 0, underFlip = false;
  var underCut = 2.3, underCutGoal = 2.3;
  var fpFade = 0, fpFadeTimer = 0, fadeEl = null;
  var follow = null;
  var xray = 0;
  /* 단면 절개 — 지하 뷰에서 카메라 쪽 흙을 잘라 내고 잘린 면을 세웁니다 */
  var sliceOn = 0, sliceAxis = 'z', sliceSign = 1, sliceCut = 0, sliceScore = 0;
  var sunLight, hemi, ambient, moonLight, underLight, underLamps = [], underSpot = null, underSpotTarget = null;
  var skyMesh, sunMesh, moonMesh, clouds = [], glassGroup, caseGroup, raycaster;
  var orbs = [], foods = [], sparkBursts = [];
  var pointer = { x: 0, y: 0, down: false, dragging: false, moved: 0, last: 0, id: null };
  var touches = {};
  var pinchState = null;
  var lastFrame = 0, frames = 0, fpsT = 0, fps = 60, lowPerf = 0;
  var biomeId = 'forest';
  var biomeDef = null;
  var plantable = [];
  var lastDig = 0, lastPour = 0, lastFill = 0;
  var hud = { eco: 0, plants: 0, creatures: 0, water: 0 };
  var eventState = { rainbow: 0, aurora: 0, swarm: 0 };

  /* ── 재질·색 도우미 ─────────────────────────────────── */
  function col(hex) { return new THREE.Color(hex); }
  function biomePalette() {
    return TL.PAL[biomeId] || TL.PAL.forest;
  }

  /* ── 준비 ────────────────────────────────────────────── */
  function init(cv, h) {
    canvas = cv; hooks = h || {};
    if (cv && cv.parentNode && !fadeEl) {
      fadeEl = document.createElement('div');
      fadeEl.className = 'w3-fade';
      cv.parentNode.appendChild(fadeEl);
    }
    var st = hooks.getState ? hooks.getState() : null;
    if (st && st.biome) biomeId = st.biome;
    biomeDef = (D.BIOMES || []).filter(function (b) { return b.id === biomeId; })[0] || D.BIOMES[0];

    if (THREE.ColorManagement) THREE.ColorManagement.legacyMode = false;
    renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: false, powerPreference: 'high-performance' });
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.setClearColor(0x0f1712, 1);
    if (THREE.ACESFilmicToneMapping) {
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 0.82;
    }
    if ('outputEncoding' in renderer) renderer.outputEncoding = THREE.sRGBEncoding;
    else if ('outputColorSpace' in renderer) renderer.outputColorSpace = THREE.SRGBColorSpace;

    scene3 = new THREE.Scene();
    scene3.fog = new THREE.FogExp2(0xbcd2cf, 0.0035);

    camera = new THREE.PerspectiveCamera(42, 1, 0.1, 400);
    raycaster = new THREE.Raycaster();

    W = {
      scene3: scene3, terrain: null, creatures: [], plants: [], hooks: hooks,
      weather: weather, timeScale: 1, time: 0,
      spark: function (x, y, z, n, c) { sparkBursts.push({ x: x, y: y, z: z, n: n, c: c, t: 0 }); },
      puff: function (x, y, z, n, c) { spawnDust(x, y, z, n, c); },
      ripple: function (x, y, z) { addRing(x, y, z); },
      bubbleAt: function (x, y, z) { spawnBubble(x, y, z); },
      findWater: findWaterSpot,
      findWaterNear: findWaterSpot,
      lightLevel: lightLevel,
      pickPlant: pickPlantFor,
      plantSeedNear: function (x, z, tag) { return SIM.plantSeedNear(W, x, z, tag); },
      nearestFood: nearestFood
    };

    buildSky();
    buildCase();
    buildUnderShell();
    buildLights();
    W.terrain = new TL.Terrain(scene3);
    W.terrain.generate(biomeId);
    buildWater();
    W.dust = new L.ParticleField(420, 0x8a7350, 0.11, {});
    scene3.add(W.dust.mesh);
    W.splash = new L.ParticleField(320, 0xbfe4ef, 0.10, {});
    scene3.add(W.splash.mesh);
    W.rain = new L.ParticleField(700, 0xbfdcec, 0.075, { opacity: 0.7 });
    scene3.add(W.rain.mesh);

    loadBiome(biomeId);
    seedPlants();
    scatterDecor();
    resize();
    setLayer('ground');
    bindInput();
    setWeather(weather, false);
    lastFrame = performance.now();
    requestAnimationFrame(loop);
    if (hooks.onReady) hooks.onReady();
  }

  /* 하늘 — 그라데이션 돔 + 해/달 + 구름 */
  function buildSky() {
    var geo = new THREE.SphereGeometry(180, 24, 16);
    var mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      uniforms: {
        top: { value: new THREE.Color(0xa9cfe4) },
        bottom: { value: new THREE.Color(0xf6ecd2) },
        sunDir: { value: new THREE.Vector3(0.4, 0.7, 0.3) },
        glow: { value: new THREE.Color(0xfff3cf) },
        night: { value: 0 }
      },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: [
        'uniform vec3 top; uniform vec3 bottom; uniform vec3 glow; uniform vec3 sunDir; uniform float night;',
        'varying vec3 vP;',
        'void main(){',
        '  float h = clamp(vP.y*0.5+0.5, 0.0, 1.0);',
        '  vec3 c = mix(bottom, top, pow(h, 0.85));',
        '  float d = max(0.0, dot(normalize(vP), normalize(sunDir)));',
        '  c += glow * pow(d, 6.0) * (1.0 - night*0.75) * 0.55;',
        '  gl_FragColor = vec4(c, 1.0);',
        '}'
      ].join('\n')
    });
    skyMesh = new THREE.Mesh(geo, mat);
    skyMesh.frustumCulled = false;
    scene3.add(skyMesh);

    sunMesh = new THREE.Mesh(new THREE.SphereGeometry(3.2, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xfff2c4 }));
    scene3.add(sunMesh);
    moonMesh = new THREE.Mesh(new THREE.SphereGeometry(2.2, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xdfe8ff }));
    scene3.add(moonMesh);

    /* 구름 — 뭉게구름을 둥근 덩어리로 */
    for (var i = 0; i < 7; i++) {
      var g = new THREE.Group();
      var n = 3 + Math.floor(Math.random() * 3);
      for (var k = 0; k < n; k++) {
        var m = new THREE.Mesh(new THREE.SphereGeometry(rand(2.2, 4.4), 10, 8),
          new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, transparent: true, opacity: 0.82 }));
        m.position.set(rand(-5, 5), rand(-0.8, 1.2), rand(-2.5, 2.5));
        m.scale.y = 0.62;
        g.add(m);
      }
      g.position.set(rand(-40, 40), rand(16, 24), rand(-45, -20));
      scene3.add(g);
      clouds.push({ g: g, sp: rand(0.25, 0.7), base: g.position.y });
    }
  }

  /* 유리 케이스 · 나무 받침 */
  function buildCase() {
    caseGroup = new THREE.Group();
    scene3.add(caseGroup);

    /* 받침대 */
    var baseMat = new THREE.MeshStandardMaterial({ color: 0x3f2d1e, roughness: 0.9, metalness: 0.03 });
    var base = new THREE.Mesh(new THREE.BoxGeometry(WX + 1.0, 1.4, WZ + 1.0), baseMat);
    base.position.set(WX / 2, -0.7, WZ / 2);
    caseGroup.add(base);
    var lip = new THREE.Mesh(new THREE.BoxGeometry(WX + 1.3, 0.24, WZ + 1.3),
      new THREE.MeshStandardMaterial({ color: 0x5a4128, roughness: 0.75 }));
    lip.position.set(WX / 2, -1.45, WZ / 2);
    caseGroup.add(lip);

    /* 유리 — 네 옆면만 아주 옅게 (뚜껑 없이 열린 테라리움) */
    glassGroup = new THREE.Group();
    var glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xeafaf6, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.05,
      side: THREE.DoubleSide, depthWrite: false
    });
    var panes = [
      { w: WX, h: WY, p: [WX / 2, WY / 2, 0], r: [0, 0, 0] },
      { w: WX, h: WY, p: [WX / 2, WY / 2, WZ], r: [0, 0, 0] },
      { w: WZ, h: WY, p: [0, WY / 2, WZ / 2], r: [0, Math.PI / 2, 0] },
      { w: WZ, h: WY, p: [WX, WY / 2, WZ / 2], r: [0, Math.PI / 2, 0] }
    ];
    /* 유리면은 생략 — 반사 띠가 지형을 가려서 테두리 선과 기둥만 남깁니다 */
    /* 유리 모서리 선 */
    var edgeMat = new THREE.LineBasicMaterial({ color: 0xe4f4ec, transparent: true, opacity: 0.42 });
    var pts = [
      [0, 0, 0], [WX, 0, 0], [WX, 0, WZ], [0, 0, WZ],
      [0, WY, 0], [WX, WY, 0], [WX, WY, WZ], [0, WY, WZ]
    ];
    var lines = [];
    [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]].forEach(function (e) {
      lines.push(pts[e[0]][0], pts[e[0]][1], pts[e[0]][2], pts[e[1]][0], pts[e[1]][1], pts[e[1]][2]);
    });
    var eg = new THREE.BufferGeometry();
    eg.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
    glassGroup.add(new THREE.LineSegments(eg, edgeMat));
    caseGroup.add(glassGroup);

    /* 케이스 그림자 */
    var shGeo = new THREE.PlaneGeometry(WX + 5, WZ + 5);
    var shCv = document.createElement('canvas');
    shCv.width = shCv.height = 128;
    var sc = shCv.getContext('2d');
    var grd = sc.createRadialGradient(64, 64, 6, 64, 64, 62);
    grd.addColorStop(0, 'rgba(0,0,0,0.55)');
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    sc.fillStyle = grd; sc.fillRect(0, 0, 128, 128);
    var shTex = new THREE.CanvasTexture(shCv);
    var sh = new THREE.Mesh(shGeo, new THREE.MeshBasicMaterial({ map: shTex, transparent: true, depthWrite: false }));
    sh.rotation.x = -Math.PI / 2;
    sh.position.set(WX / 2, -1.58, WZ / 2);
    caseGroup.add(sh);
  }

  /* 땅속에서 바깥(유리병 밖 빈 곳)이 뻥 뚫려 보이지 않게 두르는 흙벽 */
  var underShell = null;
  function buildUnderShell() {
    var geo = new THREE.BoxGeometry(WX + 0.7, WY + 2.4, WZ + 0.7);
    var mat = new THREE.MeshBasicMaterial({ color: 0x2a1a0e, side: THREE.BackSide, fog: true });
    underShell = new THREE.Mesh(geo, mat);
    underShell.position.set(WX / 2, WY / 2 - 1.1, WZ / 2);
    underShell.visible = false;
    underShell.frustumCulled = false;
    scene3.add(underShell);
  }

  function buildLights() {
    hemi = new THREE.HemisphereLight(0xdfeef6, 0x4a3f2e, 0.22);
    scene3.add(hemi);
    ambient = new THREE.AmbientLight(0xffffff, 0.07);
    scene3.add(ambient);
    sunLight = new THREE.DirectionalLight(0xfff4dc, 1.0);
    sunLight.position.set(WX * 0.15, 22, WZ * 1.1);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = 1024;
    sunLight.shadow.mapSize.height = 1024;
    var sc0 = sunLight.shadow.camera;
    sc0.left = -WX * 0.8; sc0.right = WX * 0.8; sc0.top = WZ * 0.8; sc0.bottom = -WZ * 0.8;
    sc0.near = 1; sc0.far = 90;
    sc0.updateProjectionMatrix();
    sunLight.shadow.bias = -0.0016;
    sunLight.shadow.normalBias = 0.02;
    scene3.add(sunLight);
    sunLight.target.position.set(WX / 2, 3, WZ / 2);
    scene3.add(sunLight.target);
    var fill = new THREE.DirectionalLight(0xcfe4ff, 0.45);
    fill.position.set(-12, 10, 22);
    scene3.add(fill);
    /* 흙 단면을 읽히게 하는 약한 전면광 — 해가 뒤쪽에 있어도 흙벽이 새까맣지 않게 */
    var front = new THREE.DirectionalLight(0xffe8cc, 0.30);
    front.position.set(WX * 1.2, 5, WZ * 1.8);
    scene3.add(front);
    moonLight = new THREE.DirectionalLight(0x9db8e0, 0.0);
    moonLight.position.set(-10, 16, -8);
    scene3.add(moonLight);
    /* 단면 보기 전용 — 잘린 흙면을 비추는 은은한 지하 등불 */
    underLight = new THREE.DirectionalLight(0xffe6c4, 0.0);
    underLight.position.set(WX * 0.5, 9, WZ + 12);
    scene3.add(underLight);
    underLight.target.position.set(WX * 0.5, 3, WZ * 0.5);
    scene3.add(underLight.target);
    /* 굴 속 등불 — 단면 보기에서만 켜집니다(빛 개수는 처음부터 고정해 셰이더 재컴파일 없이) */
    underLamps = [
      new THREE.PointLight(0xffb877, 0, 7.0, 1.4),
      new THREE.PointLight(0xffc48a, 0, 7.0, 1.4),
      new THREE.PointLight(0xffbe86, 0, 6.5, 1.4)
    ];
    underLamps.forEach(function (l) { scene3.add(l); });
    /* 탐험 등불 — 카메라가 보는 쪽을 비추는 헤드랜턴 */
    underSpot = new THREE.SpotLight(0xfff0d2, 0, 26, 0.95, 0.55, 1.0);
    underSpot.position.set(WX / 2, -10, WZ / 2);
    scene3.add(underSpot);
    underSpotTarget = new THREE.Object3D();
    underSpotTarget.position.set(WX / 2, -9, WZ / 2 - 4);
    scene3.add(underSpotTarget);
    underSpot.target = underSpotTarget;
    W.fill = fill;
    W.front = front;
  }

  /* ── 물 ──────────────────────────────────────────────── */
  var waterMat = null;
  function buildWater() {
    waterMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uShallow: { value: new THREE.Color(biomeId === 'pond' ? 0x59a8a8 : 0x6fb7c4) },
        uDeep: { value: new THREE.Color(0x1d4f5e) },
        uOpacity: { value: 0.72 }
      },
      vertexShader: [
        'attribute float adepth; varying float vD; varying vec3 vW;',
        'uniform float uTime;',
        'void main(){ vD = adepth; vec3 p = position;',
        ' p.y += sin(p.x*2.1 + uTime*1.7)*0.018 + sin(p.z*2.6 - uTime*1.3)*0.014;',
        ' vW = p; gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.0); }'
      ].join('\n'),
      fragmentShader: [
        'uniform vec3 uShallow; uniform vec3 uDeep; uniform float uOpacity; uniform float uTime;',
        'varying float vD; varying vec3 vW;',
        'void main(){',
        '  vec3 c = mix(uShallow, uDeep, clamp(vD*1.2,0.0,1.0));',
        '  float s = sin(vW.x*3.0+uTime*2.0)*sin(vW.z*3.4-uTime*1.6);',
        '  c += s*0.06;',
        '  gl_FragColor = vec4(c, uOpacity);',
        '}'
      ].join('\n')
    });
    W.waterMesh = new THREE.Mesh(new THREE.BufferGeometry(), waterMat);
    W.waterMesh.frustumCulled = false;
    W.waterMesh.renderOrder = 2;
    scene3.add(W.waterMesh);
  }
  function refreshWater() {
    W.terrain.buildWaterMesh(waterMat, W.waterMesh);
  }

  /* ── 바이옴 ─────────────────────────────────────────── */
  function loadBiome(id) {
    biomeId = id;
    biomeDef = (D.BIOMES || []).filter(function (b) { return b.id === id; })[0] || D.BIOMES[0];
    var saved = readSave(id);
    if (saved) {
      W.terrain.restore(saved.terrain);
      W.terrain.biome = id;
      W.terrain.pal = TL.PAL[id] || TL.PAL.forest;
      W.terrain.markAll();
      W.terrain.rebuild(true);
      W.plants.forEach(function (p) { scene3.remove(p.group); });
      W.plants.length = 0;
      (saved.plants || []).forEach(function (pd) {
        var sp = SIM.spec(pd.s);
        if (sp) SIM.plantAt(W, pd.x, pd.z, sp, pd.st);
      });
    } else {
      W.terrain.generate(id);
      W.plants.forEach(function (p) { scene3.remove(p.group); });
      W.plants.length = 0;
    }
    refreshWater();
    seedPlants();
    scatterDecor();
    applySkyColors(true);
    updatePlantable();
    if (sliceOn) sliceSetup(true);
  }

  function seedPlants() {
    if (W.plants.length) return;
    var plist = plantable;
    for (var i = 0; i < 10; i++) {
      var sp = plist[Math.floor(Math.random() * plist.length)];
      if (!sp) continue;
      var x = rand(2, WX - 2), z = rand(2.5, WZ - 2.5);
      if (W.terrain.waterAt(x, z) > 0.4) continue;
      SIM.plantAt(W, x, z, sp, 1 + Math.floor(Math.random() * 3));
    }
  }

  function updatePlantable() {
    plantable = (D.SPECIES || []).filter(function (s) {
      return s.art.zone === 'flora' && (s.art.form === 'flower' || s.art.form === 'fern' ||
        s.art.form === 'reed' || s.art.form === 'waterplant' || s.art.form === 'moss');
    });
  }
  function pickPlantFor(tag) {
    var list = plantable;
    if (!list.length) return null;
    if (tag && tag.indexOf('seed:') === 0) {
      var id = tag.slice(5);
      var s = list.filter(function (x) { return x.id === id; })[0];
      if (s) return s;
    }
    return list[Math.floor(Math.random() * list.length)];
  }

  /* ── 하늘 색 · 조명 ─────────────────────────────────── */
  function timePhase() {
    var h = hour;
    if (h < 5) return 'night';
    if (h < 7) return 'dawn';
    if (h < 11) return 'morning';
    if (h < 16) return 'noon';
    if (h < 18.5) return 'sunset';
    if (h < 21) return 'evening';
    return 'night';
  }
  function isNightLook() {
    var ph = timePhase();
    return weather === 'night' || (weather !== 'rain' && (ph === 'night' || ph === 'evening'));
  }
  function lightLevel() {
    if (isNightLook()) return 0.28;
    if (weather === 'rain') return 0.5;
    if (weather === 'fog') return 0.62;
    if (weather === 'snow') return 0.72;
    return 1;
  }
  function applySkyColors(instant) {
    var pal = biomePalette();
    var night = isNightLook();
    var skyTop = new THREE.Color(pal.sky[0]), skyBot = new THREE.Color(pal.sky[1]);
    var duskT = (timePhase() === 'sunset' || timePhase() === 'evening') ? 0.65 : (timePhase() === 'dawn' ? 0.35 : 0);
    if (duskT > 0) {
      skyTop.lerp(new THREE.Color(0x5a5f8f), duskT * 0.55);
      skyBot.lerp(new THREE.Color(0xf2a469), duskT * 0.7);
    }
    if (night) {
      skyTop.lerp(new THREE.Color(0x0e1a33), 0.86);
      skyBot.lerp(new THREE.Color(0x22314f), 0.8);
    }
    if (weather === 'rain') { skyTop.lerp(new THREE.Color(0x7f939c), 0.55); skyBot.lerp(new THREE.Color(0x9fb0b4), 0.5); }
    if (weather === 'fog') { skyTop.lerp(new THREE.Color(0xc8cfcc), 0.5); skyBot.lerp(new THREE.Color(0xd8dcda), 0.55); }
    if (weather === 'snow') { skyTop.lerp(new THREE.Color(0xc8d8e6), 0.4); skyBot.lerp(new THREE.Color(0xe4eef4), 0.4); }
    skyMesh.material.uniforms.top.value.copy(skyTop);
    skyMesh.material.uniforms.bottom.value.copy(skyBot);
    skyMesh.material.uniforms.night.value = night ? 1 : 0;
    scene3.fog.color.copy(skyBot).lerp(skyTop, 0.3);
    scene3.background = null;
    renderer.setClearColor(scene3.fog.color, 1);

    /* 해 위치 */
    var ang = (hour - 6) / 12 * Math.PI;
    var sx = WX / 2 + Math.cos(Math.PI - ang) * 52;
    var sy = Math.sin(ang) * 40 + 4;
    sunMesh.position.set(sx, sy, -30);
    sunMesh.visible = !night && weather !== 'snow';
    moonMesh.position.set(-sx * 0.8, Math.abs(Math.sin(ang + Math.PI)) * 34 + 6, -34);
    moonMesh.visible = night;
    skyMesh.material.uniforms.sunDir.value.set((sx - WX / 2) / 60, Math.max(0.05, sy / 50), -0.4).normalize();

    sunLight.position.set(sx * 0.5 + WX * 0.2, Math.max(6, sy * 0.8), WZ * 0.2 - 10);
    var li = lightLevel();
    sunLight.intensity = night ? 0.1 : 0.95 * li;
    sunLight.color.set(night ? 0x94aee0 : (duskT > 0 ? 0xffc38f : (weather === 'rain' ? 0xd6e2e8 : 0xfff3d8)));
    hemi.intensity = night ? 0.30 : 0.22 + li * 0.22;
    hemi.color.copy(skyTop);
    hemi.groundColor.set(new THREE.Color(pal.soil).multiplyScalar(night ? 0.6 : 1.25));
    ambient.intensity = night ? 0.14 : 0.09 + li * 0.05;
    moonLight.intensity = night ? 0.22 : 0;
    if (W.fill) W.fill.intensity = night ? 0.14 : 0.42;
    if (W.front) W.front.intensity = night ? 0.10 : 0.30;
    waterMat.uniforms.uShallow.value.set(biomeId === 'pond' ? 0x4f9e9e : 0x69b2c0);
    if (night) {
      waterMat.uniforms.uShallow.value.multiplyScalar(0.55);
      waterMat.uniforms.uDeep.value.set(0x102a38);
    } else {
      waterMat.uniforms.uDeep.value.set(0x1d4f5e);
    }
  }

  /* ── 날씨 ───────────────────────────────────────────── */
  function setWeather(w, animate) {
    if (!W) return;
    prevWeather = weather; weather = w;
    weatherMix = animate === false ? 1 : 0;
    W.weather = w;
    applySkyColors();
    if (w === 'rain') {
      hud.rainOn = true;
    }
  }
  function setHour(h) { hour = h; if (W) applySkyColors(); }

  /* ── 시간 ───────────────────────────────────────────── */
  function setTimeScale(v) {
    timeScale = v;
    if (W) W.timeScale = v;
  }
  function getTimeScale() { return timeScale; }

  /* ── 카메라 ─────────────────────────────────────────── */
  function resize() {
    if (!renderer) return;
    var rect = canvas.getBoundingClientRect();
    cssW = Math.max(1, rect.width); cssH = Math.max(1, rect.height);
    var cap = cssW < 700 ? 1.6 : 2.0;
    if (lowPerf) cap = Math.min(cap, 1.25);
    dpr = Math.min(window.devicePixelRatio || 1, cap);
    renderer.setPixelRatio(dpr);
    renderer.setSize(cssW, cssH, false);
    camera.aspect = cssW / cssH;
    /* 세로 화면에서는 더 넓게 담기 */
    var portrait = cssH > cssW * 1.15;
    camera.fov = fp.on ? 66 : (portrait ? 46 : 38);
    camera.updateProjectionMatrix();
    clampCam();
  }

  function clampCam() {
    if (fp.on) {
      fpGoal.pitch = clamp(fpGoal.pitch, -1.45, 1.45);
      var e = fpGoal.eye;
      /* 유리병 바깥으로만 나가지 않게 — 흙이든 굴이든 어디로든 갑니다 */
      e.x = clamp(e.x, 0.42, WX - 0.42);
      e.z = clamp(e.z, 0.42, WZ - 0.42);
      e.y = clamp(e.y, 0.26, WY - 0.30);
      return;
    }
    camGoal.phi = clamp(camGoal.phi, 0.20, 1.48);
    camGoal.dist = clamp(camGoal.dist, 4.2, 46);
    camGoal.tx = clamp(camGoal.tx, 0, WX);
    camGoal.tz = clamp(camGoal.tz, 0, WZ);
    /* 아래를 보고 밀면 초점이 지면 아래로 내려갑니다(땅속 진입) — 넉넉히 허용 */
    camGoal.ty = clamp(camGoal.ty, -26, WY);
  }

  /* 화면 한 픽셀이 옮기는 세계 거리 — 끌면 손끝에 붙어 움직이도록 */
  function panScale() {
    return 2 * camGoal.dist * Math.tan((camera.fov * Math.PI / 180) / 2) / Math.max(1, cssH);
  }

  /* 화면 평행 이동(팬) — 시선 기준 좌우, 화면 위아래는 높이 */
  function orbitPan(dx, dy) {
    var sc = panScale();
    var rx = Math.cos(camGoal.theta), rz = -Math.sin(camGoal.theta);
    camGoal.tx -= rx * dx * sc;
    camGoal.tz -= rz * dx * sc;
    camGoal.ty += dy * sc;
    follow = null;
    clampCam();
  }
  /* 앞뒤·좌우로 옮기기(걸음) — 화면 위아래 끌기는 앞뒤.
     아래를 보는 각도로 숙인 채 앞으로 밀면 초점이 지면 쪽으로 내려가,
     모드 전환 없이 그대로 땅속으로 들어갑니다. */
  function orbitWalk(fwd, strafe) {
    var fx = -Math.sin(camGoal.theta), fz = -Math.cos(camGoal.theta);
    var rx = Math.cos(camGoal.theta), rz = -Math.sin(camGoal.theta);
    camGoal.tx += fx * fwd + rx * strafe;
    camGoal.tz += fz * fwd + rz * strafe;
    /* 아래를 보고 밀면 — 바라보는 지면 지점부터 그대로 땅속으로 들어갑니다 */
    var down = Math.cos(camGoal.phi) - 0.50;
    if (down > 0 && fwd > 0) {
      camGoal.ty -= fwd * down * 1.1;
      camGoal.dist = clamp(camGoal.dist - fwd * down * 1.6, 4.2, 46);
    }
    follow = null;
    clampCam();
    /* 초점이 지면 아래로 내려갔으면 그 지점부터 땅속으로 */
    if (down > 0.10 && fwd > 0 && !fp.on && fpCool <= 0) {
      var tx2 = clamp(camGoal.tx, 1, WX - 1), tz2 = clamp(camGoal.tz, 1, WZ - 1);
      if (camGoal.ty < surfaceAt(tx2, tz2) - 0.05) diveToTarget();
    }
  }

  /* ── 땅속 탐험 — 자유 비행 ────────────────────────────
     예전처럼 좁은 굴 안에 갇히지 않고, 흙 속 어디로든 자유롭게 날아다닙니다.
     유리병 벽만 넘지 않고, 위로 올라와 지표를 뚫고 나오면 저절로 지상 뷰로 돌아갑니다. */
  /* 그 자리에 카메라 몸통(반경 FP_R)이 들어갈 수 있는지 — 정보 표시용 */
  function fpFree(x, y, z) {
    if (!W || !W.terrain) return false;
    var T = W.terrain, r = FP_R;
    var x0 = Math.floor((x - r) / CELL), x1 = Math.floor((x + r) / CELL);
    var y0 = Math.floor((y - r) / CELL), y1 = Math.floor((y + r) / CELL);
    var z0 = Math.floor((z - r) / CELL), z1 = Math.floor((z + r) / CELL);
    for (var cy = y0; cy <= y1; cy++) {
      for (var cz = z0; cz <= z1; cz++) {
        for (var cx = x0; cx <= x1; cx++) {
          if (T.solid(cx, cy, cz)) return false;
        }
      }
    }
    return true;
  }

  /* 지금 보이는 곡면의 높이(등위면) — heightAt 어림값보다 정확합니다 */
  function surfaceAt(x, z) {
    if (!W || !W.terrain) return 0;
    return W.terrain.surfaceY ? W.terrain.surfaceY(x, z) : W.terrain.heightAt(x, z);
  }

  function fpWalk(fwd, strafe, lift) {
    var yaw = fpGoal.yaw, p2 = fpGoal.pitch;
    var cp = Math.cos(p2), sp = Math.sin(p2);
    var fx = -Math.sin(yaw) * cp, fy = sp, fz = -Math.cos(yaw) * cp;
    var rx = Math.cos(yaw), rz = -Math.sin(yaw);
    var e = fpGoal.eye;
    e.x += fx * fwd + rx * strafe;
    e.y += fy * fwd + (lift || 0);
    e.z += fz * fwd + rz * strafe;
    clampCam();
    /* 지표는 ‘천장’처럼 — 고개를 들어(또는 상승 버튼으로) 올라갈 때만 밖으로 나갑니다.
       그냥 앞으로 가다가는 땅 위로 솟구쳐 나오지 않습니다. */
    if (W && W.terrain) {
      var surf = surfaceAt(e.x, e.z);
      if (e.y > surf - 0.14 && fpGoal.pitch < 0.34 && !(lift > 0)) e.y = surf - 0.14;
    }
  }
  function fpTurn(dyaw, dpitch) {
    fpGoal.yaw += dyaw;
    fpGoal.pitch = clamp(fpGoal.pitch + dpitch, -1.45, 1.45);
  }
  /* 몸이 흙을 지나면 그 자리를 파냅니다(굴 파기). 한 번에 너무 자주 파지 않도록
     조금씩만, 눈금에 걸쳐 처리합니다. */
  var lastCarve = 0;
  function carveUnder(dt) {
    var now = performance.now();
    if (now - lastCarve < 90) return;
    lastCarve = now;
    var T = W.terrain, e = fp.eye;
    var cx = Math.floor(e.x / CELL), cy = Math.floor(e.y / CELL), cz = Math.floor(e.z / CELL);
    var r = 1.34;
    var need = T.solid(cx, cy, cz) ||
      T.solid(cx + 1, cy, cz) || T.solid(cx - 1, cy, cz) ||
      T.solid(cx, cy, cz + 1) || T.solid(cx, cy, cz - 1) ||
      T.solid(cx, cy + 1, cz) || T.solid(cx, cy - 1, cz);
    if (!need) return;
    var n = T.dig(e.x, e.y + 0.12, e.z, r);
    if (n) T.pendingDig = true;
  }
  /* 카메라가 보는 방향(위아래 포함) */
  function viewAngle() {
    var yaw, pitch;
    if (fp.on) { yaw = fpGoal.yaw; pitch = fpGoal.pitch; }
    else {
      var dx = camGoal.tx - camera.position.x, dy = camGoal.ty - camera.position.y, dz = camGoal.tz - camera.position.z;
      var l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
      yaw = Math.atan2(-dx / l, -dz / l);
      pitch = Math.asin(clamp(dy / l, -0.999, 0.999));
    }
    return { yaw: yaw, pitch: pitch };
  }

  /* 굴 중에서 시야가 가장 트인 자리 — 「땅속」 버튼이 이 자리로 들어갑니다 */
  function bestBurrowPose() {
    if (!W || !W.terrain) return null;
    var spots = W.terrain.burrowSpots();
    var best = null;
    var n = Math.min(spots.length, 40);
    for (var i = 0; i < n; i++) {
      var s = spots[i];
      if (!fpFree(s.x, s.y, s.z)) continue;
      var bestYaw = 0, bestLen = -1;
      for (var a = 0; a < 16; a++) {
        var yaw = a / 16 * TAU;
        var len = 0;
        for (var d = 0.3; d < 9; d += 0.3) {
          if (!fpFree(s.x - Math.sin(yaw) * d, s.y, s.z - Math.cos(yaw) * d)) break;
          len = d;
        }
        if (len > bestLen) { bestLen = len; bestYaw = yaw; }
      }
      var score = bestLen + Math.min(s.air, 90) * 0.012;
      /* 땅속 생물이 가까이 있으면 그 자리를 먼저 — 들어가자마자 지렁이·두더지가 보이게 */
      var nearC = null, nearD = 99;
      W.creatures.forEach(function (c) {
        if (!c.sp || (c.sp.art.zone || '') !== 'under') return;
        var d2 = Math.hypot(c.wx - s.x, c.wy - s.y, c.wz - s.z);
        if (d2 < nearD) { nearD = d2; nearC = c; }
      });
      if (nearC && nearD < 7) {
        score += (7 - nearD) * 1.6;
        bestYaw = Math.atan2(-(nearC.wx - s.x), -(nearC.wz - s.z));
      }
      if (!best || score > best.score) {
        best = { x: s.x, y: s.y, z: s.z, yaw: bestYaw, len: bestLen, score: score, look: nearD < 7 ? nearC : null };
      }
    }
    if (best) return best;
    /* 굴이 없으면 땅속 가운데로 */
    var cx = WX * 0.5, cz = WZ * 0.5, cy = Math.max(1.6, surfaceAt(cx, cz) - 3);
    for (var k = spots.length - 1; k >= 0; k--) {
      return { x: spots[k].x, y: spots[k].y, z: spots[k].z, yaw: 0.6, len: 2, score: 0 };
    }
    return { x: cx, y: cy, z: cz, yaw: 0.6, len: 2, score: 0 };
  }

  /* 화면을 살짝 어둡게 덮었다가 그 사이에 카메라를 옮깁니다 */
  function fadeCut(fn) {
    if (!fadeEl) { fn(); return; }
    clearTimeout(fpFadeTimer);
    fadeEl.style.opacity = '1';
    fpFadeTimer = setTimeout(function () {
      fn();
      setTimeout(function () { fadeEl.style.opacity = '0'; }, 70);
    }, 200);
  }

  /* 땅속으로 — eye 자리에서 시작합니다 */
  function enterUnder(x, y, z, yaw, pitch) {
    fp.on = true;
    fpGoal.eye.x = fp.eye.x = x;
    fpGoal.eye.y = fp.eye.y = y;
    fpGoal.eye.z = fp.eye.z = z;
    fpGoal.yaw = fp.yaw = yaw || 0;
    fpGoal.pitch = fp.pitch = clamp(pitch || 0, -1.45, 1.45);
    fpCool = 0.9;
    underGoal = 1;
    lastCarve = 0;
    follow = null;
    sliceOff();
    camera.near = 0.05;
    camera.fov = 66;
    camera.updateProjectionMatrix();
    lantern(true);
    mode = 'view';
    syncUnderPad();
    return true;
  }

  /* 지상 뷰로 — 지금 보고 있는 방향을 그대로 이어받아 카메라가 빠져나옵니다 */
  function exitUnder(instant) {
    if (!fp.on) return false;
    var e = { x: fp.eye.x, y: fp.eye.y, z: fp.eye.z };
    var yaw = fp.yaw, pitch = fp.pitch;
    fp.on = false;
    underGoal = 0;
    fpLift = 0;
    fpCool = 1.6;            /* 방금 나왔으니 곧바로 다시 빨려 들어가지 않게 */
    lantern(false);
    camera.near = 0.1;
    underFlip = true;
    var d = cssH > cssW * 1.15 ? 7.2 : 8.6;
    var th = yaw, ph = clamp(Math.PI / 2 + pitch, 0.24, 1.46);
    var sp = Math.sin(ph), cp = Math.cos(ph);
    var tx = clamp(e.x - Math.sin(th) * sp * d, 0, WX);
    var ty = clamp(e.y - cp * d - 1.2, 0, WY);
    var tz = clamp(e.z - Math.cos(th) * sp * d, 0, WZ);
    cam.theta = camGoal.theta = th;
    cam.phi = camGoal.phi = ph;
    cam.dist = camGoal.dist = d;
    cam.tx = camGoal.tx = tx;
    cam.ty = camGoal.ty = ty;
    cam.tz = camGoal.tz = tz;
    camGoal.dist = d * (cssH > cssW * 1.15 ? 2.5 : 2.0);
    camera.fov = cssH > cssW * 1.15 ? 46 : 38;
    camera.updateProjectionMatrix();
    syncUnderPad();
    return true;
  }

  /* 바라보는 지면 지점을 향해 — 그 자리에서 땅속으로 들어갑니다(모드 전환 없음) */
  function diveToTarget() {
    if (fp.on) return false;
    var v = viewAngle();
    var sx = clamp(camGoal.tx, 1, WX - 1), sz = clamp(camGoal.tz, 1, WZ - 1);
    var sy = surfaceAt(sx, sz);
    var ey = clamp(Math.min(camGoal.ty, sy - 0.35), 0.6, WY - 0.4);
    var yaw = v.yaw, pitch = clamp(v.pitch, -1.1, 0.5);
    fadeCut(function () { enterUnder(sx, ey, sz, yaw, pitch); });
    return true;
  }

  /* 지상 카메라가 땅을 뚫고 내려가면 그 자리에서 그대로 땅속 탐험으로 */
  function diveIn() {
    if (fp.on) return false;
    var p = camera.position;
    var v = viewAngle();
    var sy = surfaceAt(p.x, p.z);
    var ey = Math.min(p.y, sy - 0.10);
    return enterUnder(p.x, ey, p.z, v.yaw, v.pitch);
  }

  /* 굴 속 등불 — 셰이더를 다시 만들지 않고 기존 점광원을 그대로 씁니다 */
  function lantern(on) {
    if (!on) {
      if (underLamps) underLamps.forEach(function (l) { l.intensity = 0; });
      if (underSpot) underSpot.intensity = 0;
      return;
    }
    updateLantern();
  }
  function updateLantern() {
    if (!fp.on || !underLamps || underLamps.length < 3) return;
    var e = fp.eye;
    underLamps[0].position.set(e.x, e.y + 0.08, e.z);
    underLamps[0].intensity = 1.35;
    underLamps[0].distance = 10;
    underLamps[1].position.set(e.x + Math.cos(fp.yaw) * 0.4, e.y + 0.62, e.z - Math.sin(fp.yaw) * 0.4);
    underLamps[1].intensity = 0.5;
    underLamps[1].distance = 9;
    underLamps[2].position.set(e.x, e.y - 0.62, e.z);
    underLamps[2].intensity = 0.35;
    underLamps[2].distance = 6;
    if (underSpot && underSpotTarget) {
      var cy = Math.cos(fp.pitch), sy = Math.sin(fp.pitch);
      underSpot.position.set(e.x, e.y + 0.06, e.z);
      underSpotTarget.position.set(e.x - Math.sin(fp.yaw) * cy * 6, e.y + sy * 6, e.z - Math.cos(fp.yaw) * cy * 6);
      underSpot.intensity = 4.6;
    }
  }

  /* 땅속일 때의 하늘·안개·유리 — 흙 너머 하늘이 새어 보이지 않게 */
  function applyUnderLook(k) {
    var on = k > 0.002;
    var skin = on ? 1 - k : k;
    if (skyMesh) skyMesh.visible = !on;
    clouds.forEach(function (c) { c.g.visible = !on; });
    if (on) {
      if (sunMesh) sunMesh.visible = false;
      if (moonMesh) moonMesh.visible = false;
      if (caseGroup) caseGroup.visible = false;
      glassGroup.visible = false;
      if (underShell) underShell.visible = true;
      scene3.fog.color.setHex(0x180d05);
      scene3.fog.density = 0.05;
      renderer.setClearColor(0x120a04, 1);
      if (W.front) W.front.intensity = 0.16;
      if (W.fill) W.fill.intensity = 0.20;
      hemi.intensity = 0.78;
      hemi.color.setHex(0x9fb2cc);
      hemi.groundColor.setHex(0x3d2714);
      ambient.intensity = 0.16;
    } else if (underFlip) {
      underFlip = false;
      if (sunMesh) sunMesh.visible = !isNightLook();
      if (moonMesh) moonMesh.visible = isNightLook();
      if (caseGroup) caseGroup.visible = true;
      if (underShell) underShell.visible = false;
      glassGroup.visible = !xray;
      if (W.terrain.setGhost) W.terrain.setGhost(!!xray);
      applySkyColors(true);
    }
  }

  function updateCamera(dt) {
    if (fp.on) {
      /* 땅속 — 눈(eye)은 정확히, 고개만 부드럽게 */
      var kf = Math.min(1, dt * 15);
      fp.yaw += (fpGoal.yaw - fp.yaw) * kf;
      fp.pitch += (fpGoal.pitch - fp.pitch) * kf;
      fp.eye.x = fpGoal.eye.x; fp.eye.y = fpGoal.eye.y; fp.eye.z = fpGoal.eye.z;
      /* 나는 느낌 — 아주 살짝 흔들림 */
      var bob = Math.sin(time * 7.2) * 0.006;
      camera.position.set(fp.eye.x, fp.eye.y + bob, fp.eye.z);
      var cp2 = Math.cos(fp.pitch), sp2 = Math.sin(fp.pitch);
      camera.lookAt(fp.eye.x - Math.sin(fp.yaw) * cp2, camera.position.y + sp2, fp.eye.z - Math.cos(fp.yaw) * cp2);
      updateLantern();
      /* 위로 올라와 지표를 뚫고 나오면 저절로 지상 뷰로 */
      if (fpCool > 0) fpCool = Math.max(0, fpCool - dt);
      else if (fp.eye.y > surfaceAt(fp.eye.x, fp.eye.z) + 0.28) exitUnder(false);
      return;
    }
    if (follow) {
      camGoal.tx = follow.wx; camGoal.tz = follow.wz; camGoal.ty = follow.wy + 0.3;
      camGoal.dist = lerp(camGoal.dist, 4.6, Math.min(1, dt * 2));
      camGoal.phi = lerp(camGoal.phi, 1.18, Math.min(1, dt * 1.5));
    }
    if (sliceOn) {
      /* 돌려 보면 단면도 함께 돌아섭니다 — 45°를 넘으면 옆면으로 다시 자름 */
      var ax = camAxis();
      if (ax.axis !== sliceAxis || ax.sign !== sliceSign) sliceSetup(true);
    }
    var k = Math.min(1, dt * 7);
    cam.theta += (camGoal.theta - cam.theta) * k;
    cam.phi += (camGoal.phi - cam.phi) * k;
    cam.dist += (camGoal.dist - cam.dist) * k;
    cam.tx += (camGoal.tx - cam.tx) * k;
    cam.ty += (camGoal.ty - cam.ty) * k;
    cam.tz += (camGoal.tz - cam.tz) * k;
    var sp = Math.sin(cam.phi), cp = Math.cos(cam.phi);
    camera.position.set(
      cam.tx + Math.sin(cam.theta) * sp * cam.dist,
      cam.ty + cp * cam.dist + 1.2,
      cam.tz + Math.cos(cam.theta) * sp * cam.dist
    );
    /* 유리병 밖으로는 나가지 않게 */
    camera.position.x = clamp(camera.position.x, 0.35, WX - 0.35);
    camera.position.z = clamp(camera.position.z, 0.35, WZ - 0.35);
    camera.position.y = Math.min(camera.position.y, WY + 8);
    camera.lookAt(cam.tx, cam.ty, cam.tz);
    /* 카메라가 흙 속으로 내려가면 앞을 갈라 내는 땅속 탐험으로 바로 넘어갑니다.
       (아래를 보고 조이스틱을 밀면 모드 전환 없이 그대로 흙 속으로 들어갑니다.) */
    if (W && W.terrain) {
      var gh = W.terrain.heightAt(camera.position.x, camera.position.z) + 0.35;
      if (camera.position.y < gh) {
        if (camGoal.phi < 0.98 && cam.dist < 26 && fpCool <= 0) {
          diveIn();
          return;
        }
        camera.position.y = gh;
        camera.lookAt(cam.tx, cam.ty, cam.tz);
      }
    }
  }

  /* ── 단면 절개 ──────────────────────────────────────── */
  function camAxis() {
    var c = Math.cos(camGoal.theta), s = Math.sin(camGoal.theta);
    if (Math.abs(c) >= Math.abs(s)) return { axis: 'z', sign: c >= 0 ? 1 : -1 };
    return { axis: 'x', sign: s >= 0 ? 1 : -1 };
  }
  /* 카메라 쪽을 자를 때, 굴이 가장 많이 드러나는 깊이를 고릅니다 */
  function bestSlice(axis, sign) {
    var T = W.terrain, n = axis === 'z' ? TL.NZ : TL.NX;
    var lo = Math.round(n * 0.30), hi = Math.round(n * 0.80);
    var best = -1, cut = Math.round(n * 0.5);
    for (var c = lo; c <= hi; c++) {
      var v = T.sliceScore(axis, sign, c);
      /* 땅속 생물이 그 깊이에 있으면 그 면을 고릅니다 — 잘린 단면에서 바로 보이도록 */
      var plane = c * CELL;
      W.creatures.forEach(function (cr) {
        if (!cr.sp || (cr.sp.art.zone || '') !== 'under') return;
        var dep = axis === 'z' ? cr.wz : cr.wx;
        var behind = sign > 0 ? plane - dep : dep - plane;
        if (behind > 0.15 && behind < 1.7) v += 16;   // 단면 바로 안쪽에 있는 생물
      });
      if (v > best) { best = v; cut = c; }
    }
    return { cut: cut, score: Math.max(0, best) };
  }
  /* 절개면을 따라 굴이 가장 많이 몰린 자리 — 시선을 둘 곳 (가로 위치와 높이) */
  function bestSpot(axis, sign, cut) {
    var runs = W.terrain.sliceRuns(axis, sign, cut), ys = runs.ys;
    /* 단면 가까이에 땅속 생물이 있으면 그 자리를 먼저 보여 줍니다 */
    var plane = cut * CELL;
    W.creatures.forEach(function (c) {
      if (!c.sp || (c.sp.art.zone || '') !== 'under') return;
      var lat = axis === 'z' ? c.wx : c.wz;
      var dep = axis === 'z' ? c.wz : c.wx;
      var behind = sign > 0 ? plane - dep : dep - plane;
      if (behind < 0.1 || behind > 2.4) return;
      var u0 = Math.floor(lat / CELL);
      for (var k = -4; k <= 4; k++) {
        var u = u0 + k;
        if (u >= 0 && u < runs.length) runs[u] += 5;
      }
    });
    var n = runs.length, best = -1, center = Math.floor(n / 2);
    for (var i = 0; i < n; i++) {
      var s = 0;
      for (var k = -5; k <= 5; k++) { var j = i + k; if (j >= 0 && j < n) s += runs[j]; }
      if (s > best) { best = s; center = i; }
    }
    var sy = 0, sn = 0;
    for (var k2 = -3; k2 <= 3; k2++) {
      var j2 = center + k2;
      if (j2 < 0 || j2 >= n) continue;
      if (runs[j2] > 0) { sy += ys[j2] * runs[j2]; sn += runs[j2]; }
    }
    return { u: center, y: sn ? sy / sn : 0 };
  }

  function sliceSetup(keepView) {
    if (!W || !W.terrain) return;
    var a = camAxis();
    var b = bestSlice(a.axis, a.sign);
    sliceOn = 1; sliceAxis = a.axis; sliceSign = a.sign;
    sliceCut = b.cut; sliceScore = b.score;
    W.terrain.setSlice(true, sliceAxis, sliceSign, sliceCut);
    W.viewPlane = { on: true, axis: sliceAxis, sign: sliceSign, plane: sliceCut * CELL, cut: sliceCut };
    W.terrain.setGhost(false);
    /* 절개면을 비추는 은은한 지하 등불 — 앞에서 고르게, 굴 속은 안쪽에서 */
    if (underLight) {
      underLight.intensity = 0.72;
      underLight.position.set(WX * 0.5, 8, WZ + 10);
      underLight.target.position.set(WX * 0.5, 3.2, WZ * 0.3);
    }
    var plane = sliceCut * CELL;
    var sp2 = bestSpot(sliceAxis, sliceSign, sliceCut);
    var lat = (sp2.u + 0.5) * CELL;
    var lampY = sp2.y ? clamp((sp2.y + 0.4) * CELL, 1.6, 6) : 3.2;
    underLamps.forEach(function (l, i) {
      var off = [-3.0, 0.2, 3.4][i];
      var d = sliceCut * CELL - sliceSign * (1.3 + i * 0.15);
      if (sliceAxis === 'z') l.position.set(clamp(lat + off, 1, WX - 1), lampY + (i % 2) * 0.7, d);
      else l.position.set(d, lampY + (i % 2) * 0.7, clamp(lat + off, 1, WZ - 1));
      l.intensity = i === 1 ? 4.0 : 3.4;
    });
    if (!keepView) {
      if (sliceAxis === 'z') { camGoal.tx = lat; camGoal.tz = plane - sliceSign * 2.4; }
      else { camGoal.tz = lat; camGoal.tx = plane - sliceSign * 2.4; }
      camGoal.ty = sp2.y ? clamp((sp2.y + 0.7) * CELL, 2.6, 3.05) : 2.9;
    }
    /* 단면을 조금 비스듬히 — 평면도가 아니라 들여다보는 느낌 */
    var base = sliceAxis === 'z' ? (sliceSign > 0 ? 0 : Math.PI) : (sliceSign > 0 ? Math.PI / 2 : -Math.PI / 2);
    camGoal.theta = base - sliceSign * 0.17;
    camGoal.phi = 1.32;
    var portrait = cssH > cssW * 1.15;
    camGoal.dist = portrait ? 13.2 : 14.2;
    /* 세로로 긴 화면은 아래쪽 빈 하늘이 많아 시선을 조금 내립니다 */
    if (W.terrain.sectionMesh) W.terrain._buildSection();
    if (W.terrain.glowMesh) W.terrain._buildGlow();
  }

  function sliceOff() {
    if (!sliceOn) return;
    sliceOn = 0;
    if (underLight) underLight.intensity = 0;
    underLamps.forEach(function (l) { l.intensity = 0; });
    if (W && W.terrain) {
      W.terrain.setSlice(false);
      W.terrain.setGhost(!!xray);
    }
    if (W) W.viewPlane = null;
    syncSliceVisibility();
  }

  /* 잘라 낸 앞쪽 허공에 있는 생물·식물·이슬은 가립니다 */
  function sliceHides(px, pz) {
    if (!sliceOn) return false;
    if (sliceAxis !== 'z') { var q = px; px = pz; pz = q; }
    var p = sliceCut * CELL;
    return sliceSign > 0 ? pz >= p - 0.02 : pz < p + 0.02;
  }
  function syncSliceVisibility() {
    if (!W) return;
    var i, o, hid;
    for (i = 0; i < W.creatures.length; i++) {
      o = W.creatures[i];
      hid = sliceHides(o.wx, o.wz);
      if (o.group.visible === hid) o.group.visible = !hid;
    }
    for (i = 0; i < W.plants.length; i++) {
      o = W.plants[i];
      hid = sliceHides(o.wx, o.wz);
      if (o.group.visible === hid) o.group.visible = !hid;
    }
    for (i = 0; i < orbs.length; i++) {
      o = orbs[i];
      var mp = o.mesh.position;
      hid = sliceHides(mp.x, mp.z);
      if (o.mesh.visible === hid) o.mesh.visible = !hid;
    }
    for (i = 0; i < foods.length; i++) {
      o = foods[i];
      var fp = o.mesh.position;
      hid = sliceHides(fp.x, fp.z);
      if (o.mesh.visible === hid) o.mesh.visible = !hid;
    }
  }

  function setLayer(name) {
    follow = null;
    if (name === 'under') {
      /* 땅속 — 흙 속으로 자유롭게 들어가 둘러봅니다 */
      if (fp.on) return true;
      var pose = bestBurrowPose();
      if (!pose) return false;
      fadeCut(function () {
        /* 땅속 생물이 있으면 그 앞 2m에서 바라보는 자리로 — 들어가자마자 보이게 */
        var c = null, cd = 99;
        W.creatures.forEach(function (o) {
          if (!o.sp || (o.sp.art.zone || '') !== 'under') return;
          var d2 = Math.hypot(o.wx - pose.x, o.wy - pose.y, o.wz - pose.z);
          if (d2 < cd) { cd = d2; c = o; }
        });
        if (c && cd < 9) {
          var ang = Math.atan2(pose.z - c.wz, pose.x - c.wx) + 0.9;
          var ex = clamp(c.wx + Math.cos(ang) * 3.1, 1.6, WX - 1.6);
          var ez = clamp(c.wz + Math.sin(ang) * 3.1, 1.6, WZ - 1.6);
          var sy2 = surfaceAt(ex, ez);
          var ey2 = clamp(c.wy + 0.35, 0.9, Math.max(0.9, sy2 - 1.75));
          var dxx = c.wx - ex, dyy = (c.wy + 0.25) - ey2, dzz = c.wz - ez;
          enterUnder(ex, ey2, ez, Math.atan2(-dxx, -dzz), Math.asin(clamp(dyy / (Math.hypot(dxx, dyy, dzz) || 1), -0.30, 0.12)));
          return;
        }
        var pitch = -0.06;
        if (pose.look) {
          var dx3 = pose.look.wx - pose.x, dy3 = (pose.look.wy || pose.y) - pose.y, dz3 = pose.look.wz - pose.z;
          var ll = Math.sqrt(dx3 * dx3 + dy3 * dy3 + dz3 * dz3) || 1;
          pitch = Math.asin(clamp(dy3 / ll, -0.26, 0.10));
        }
        enterUnder(pose.x, pose.y, pose.z, pose.yaw, pitch);
      });
      if (hooks.onLayer) hooks.onLayer('under');
      return true;
    }
    if (fp.on) exitUnder(false);
    if (name === 'all') { sliceOff(); fitAll(); return true; }
    sliceOff();
    if (name === 'sky') { camGoal.tx = WX / 2; camGoal.ty = WY * 0.62; camGoal.tz = WZ / 2; camGoal.dist = 20; camGoal.phi = 1.2; }
    else { camGoal.tx = WX / 2; camGoal.ty = 4.6; camGoal.tz = WZ / 2; camGoal.dist = 19; camGoal.phi = 1.16; }
    camGoal.theta = 0.72;
    if (hooks.onLayer) hooks.onLayer(name);
    return true;
  }
  function fitAll() {
    follow = null;
    if (fp.on) exitUnder(true);
    sliceOff();
    camGoal.tx = WX / 2; camGoal.ty = WY * 0.42; camGoal.tz = WZ / 2;
    var portrait = cssH > cssW * 1.15;
    camGoal.dist = portrait ? Math.max(WX, WZ) * 1.72 : Math.max(WX, WZ) * 1.02;
    camGoal.phi = 1.0; camGoal.theta = 0.5;
    if (hooks.onLayer) hooks.onLayer('all');
  }
  function layerOf() {
    if (fp.on) return 'under';
    if (follow) return 'follow';
    if (camGoal.dist > Math.max(WX, WZ) * 1.35) return 'all';
    if (camGoal.ty < 2.6) return 'under';
    if (camGoal.ty > 6) return 'sky';
    return 'ground';
  }
  function cameraInfo() {
    if (fp.on) return { theta: fp.yaw, phi: fp.pitch, dist: 0.4, tx: fp.eye.x, ty: fp.eye.y, tz: fp.eye.z, layer: 'under', fp: true, under: true };
    return { theta: cam.theta, phi: cam.phi, dist: cam.dist, tx: cam.tx, ty: cam.ty, tz: cam.tz, layer: layerOf(), fp: false, under: underMix > 0.5 };
  }
  function burrowInfo() {
    if (!W || !W.terrain) return { on: false };
    var T = W.terrain;
    var e = fp.on ? fp.eye : { x: cam.tx, y: cam.ty, z: cam.tz };
    var cx = Math.floor(e.x / CELL), cy = Math.floor(e.y / CELL), cz = Math.floor(e.z / CELL);
    return {
      on: !!fp.on, eye: { x: e.x, y: e.y, z: e.z }, yaw: fp.yaw, pitch: fp.pitch,
      cell: { x: cx, y: cy, z: cz }, solid: T.solid(cx, cy, cz), free: fpFree(e.x, e.y, e.z),
      room: W.terrain.rooms ? W.terrain.rooms.length : 0,
      above: +(T.heightAt(e.x, e.z) - e.y).toFixed(2),
      surface: +surfaceAt(e.x, e.z).toFixed(2), mix: +underMix.toFixed(2),
      bounds: { x: [+(e.x).toFixed(2), 0.42, +(WX - 0.42).toFixed(2)], y: [+(e.y).toFixed(2), 0.26, +(WY - 0.30).toFixed(2)] }
    };
  }
  /* 옛 회전/이동 토글 API — 이제 토글 없이 늘 회전이라 자리만 남겨 둡니다 */
  function setGesture() { return 'rotate'; }
  function getGesture() { return 'rotate'; }
  function setFollow(c) { follow = c || null; if (c) { camGoal.dist = 4.6; } return !!follow; }
  function toggleXray() { xray = xray ? 0 : 1; applyXray(); return xray; }
  function applyXray() {
    if (!W || !W.terrain) return;
    var T = W.terrain;
    /* 흙은 아주 연한 실루엣으로 물러나고, 굴·생물·뿌리가 앞에 남도록.
       (땅속 모드와 같은 재질을 쓰므로 지금 상태를 한 곳에 넘깁니다) */
    T.setXray(!!xray);
    /* 빽빽한 복셀 격자선은 끕니다 — 화면을 검게 덮어 굴이 안 보입니다 */
    T.showEdges = false;
    T.chunks.forEach(function (ch) { if (ch.edges) ch.edges.visible = false; });
    T.hideTurf = !!xray;
    if (T.turfCap) T.turfCap.visible = !xray && !fp.on;
    if (T.decorBlade) {
      [T.decorBlade, T.decorPeb, T.decorFlower, T.decorMush]
        .forEach(function (d2) { if (d2) d2.visible = !xray; });
    }
    glassGroup.visible = !xray && !fp.on;
    /* 잘린 면은 투시에선 안 보이게(흙 자체가 빛으로) */
    if (T.setHideSection) T.setHideSection(!!xray);
    if (T._buildSection) T._buildSection();
    if (T.setGhost) T.setGhost(!!xray);
  }

  /* ── 입력 ───────────────────────────────────────────── */
  var keys = {};
  var multiTouch = false;

  function bindInput() {
    canvas.addEventListener('pointerdown', onDown, { passive: false });
    canvas.addEventListener('pointermove', onMove, { passive: false });
    canvas.addEventListener('pointerup', onUp, { passive: false });
    canvas.addEventListener('pointercancel', onUp, { passive: false });
    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKey);
    window.addEventListener('blur', function () { keys = {}; });
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', function () { setTimeout(resize, 120); setTimeout(resize, 420); });
    bindJoystick();
    bindUnderPad();
  }

  /* ── 땅속 버튼 ───────────────────────────────────────
     언제든 한 번에 땅속으로 들어가고, 땅속에서는 한 번에 지표로 나오는 버튼.
     땅속에서는 상승·하강 버튼도 함께 보입니다. */
  function underLabel() {
    var en = (document.documentElement.lang || 'ko').indexOf('en') === 0;
    if (fp.on) return en ? 'Back to surface' : '지표로 나가기';
    return en ? 'Enter the soil' : '땅속 들어가기';
  }
  var padEl = null, padBtn = null, liftEl = null;
  function bindUnderPad() {
    if (padEl) return;
    var host = canvas.parentNode || document.body;
    var pad = document.createElement('div');
    pad.className = 'w3-underpad';
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'w3-underbtn';
    btn.innerHTML = '<span class="w3-underdot" aria-hidden="true"></span><span class="w3-underlabel"></span>';
    btn.addEventListener('click', function (e) {
      e.preventDefault(); e.stopPropagation();
      if (fp.on) exitUnder(false);
      else setLayer('under');
    });
    var lift = document.createElement('div');
    lift.className = 'w3-lift';
    [['1', '▲'], ['-1', '▼']].forEach(function (pair) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'w3-liftbtn';
      b.setAttribute('data-lift', pair[0]);
      b.setAttribute('aria-label', pair[0] === '1' ? '상승 / up' : '하강 / down');
      b.textContent = pair[1];
      var set = function (v) { return function (ev) { ev.preventDefault(); fpLift = v; }; };
      b.addEventListener('pointerdown', set(parseInt(pair[0], 10)), { passive: false });
      b.addEventListener('pointerup', set(0), { passive: false });
      b.addEventListener('pointercancel', set(0), { passive: false });
      b.addEventListener('pointerleave', set(0), { passive: false });
      lift.appendChild(b);
    });
    pad.appendChild(btn);
    pad.appendChild(lift);
    host.appendChild(pad);
    padEl = pad; padBtn = btn; liftEl = lift;
    syncUnderPad();
  }
  function syncUnderPad() {
    if (!padEl) return;
    padEl.classList.toggle('is-under', !!fp.on);
    var lb = padBtn.querySelector('.w3-underlabel');
    if (lb) lb.textContent = underLabel();
    padBtn.setAttribute('aria-pressed', fp.on ? 'true' : 'false');
    if (liftEl) liftEl.style.display = fp.on ? '' : 'none';
  }

  /* ── 가상 조이스틱 ───────────────────────────────────
     화면 왼쪽 아래(도구 막대 위)에 반투명 패드를 두고, 잡은 채 끌면 그 방향으로
     걷습니다. 지상에서는 카메라 기준 평행 이동, 굴 속에서는 앞뒤·좌우 걷기입니다. */
  function bindJoystick() {
    if (joy.el) return;
    var host = canvas.parentNode || document.body;
    var el = document.createElement('div');
    el.className = 'w3-joy';
    el.setAttribute('role', 'group');
    el.setAttribute('aria-label', '이동 조이스틱 · Move');
    var ring = document.createElement('span');
    ring.className = 'w3-joy-ring';
    var knob = document.createElement('span');
    knob.className = 'w3-joy-knob';
    el.appendChild(ring); el.appendChild(knob);
    host.appendChild(el);
    joy.el = el; joy.knob = knob;
    var resizeJoy = function () {
      var w = el.getBoundingClientRect().width || 112;
      joy.r = Math.max(28, w * 0.33);
    };
    resizeJoy();
    window.addEventListener('resize', resizeJoy);
    window.addEventListener('orientationchange', function () { setTimeout(resizeJoy, 200); });

    function setFrom(e) {
      var b = el.getBoundingClientRect();
      var cx = b.left + b.width / 2, cy = b.top + b.height / 2;
      var dx = e.clientX - cx, dy = e.clientY - cy;
      var d = Math.hypot(dx, dy);
      var max = joy.r;
      if (d > max && d > 0) { dx = dx / d * max; dy = dy / d * max; d = max; }
      joy.dx = dx; joy.dy = dy;
      joy.x = max ? dx / max : 0;
      joy.y = max ? dy / max : 0;
      knob.style.transform = 'translate(-50%, -50%) translate(' + dx + 'px,' + dy + 'px)';
    }
    el.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      if (joy.id !== null) return;
      joy.id = e.pointerId;
      joy.on = true;
      el.classList.add('is-on');
      el.setPointerCapture && el.setPointerCapture(e.pointerId);
      setFrom(e);
    }, { passive: false });
    el.addEventListener('pointermove', function (e) {
      if (joy.id !== e.pointerId) return;
      e.preventDefault();
      setFrom(e);
    }, { passive: false });
    function endJoy(e) {
      if (joy.id !== e.pointerId) return;
      joy.id = null; joy.on = false;
      joy.x = 0; joy.y = 0; joy.dx = 0; joy.dy = 0;
      el.classList.remove('is-on');
      knob.style.transform = 'translate(-50%, -50%)';
    }
    el.addEventListener('pointerup', endJoy, { passive: false });
    el.addEventListener('pointercancel', endJoy, { passive: false });
    el.addEventListener('lostpointercapture', endJoy, { passive: false });
  }

  /* 조이스틱 방향으로 매 프레임 걷기 — 지상은 평행 이동, 굴 속은 1인칭 걷기 */
  function joyStep(dt) {
    if (!joy.on) return;
    var mag = Math.hypot(joy.x, joy.y);
    if (mag < 0.10) return;
    var k = Math.min(1, (mag - 0.10) / 0.90);
    var fwd = -joy.y, strafe = joy.x;
    if (fp.on) {
      var sp = 3.0 * k * dt;
      fpWalk(fwd * sp, strafe * sp, fpLift * 2.6 * k * dt);
    } else {
      var sp2 = clamp(camGoal.dist * 0.22, 1.4, 6.2) * k * dt;
      orbitWalk(fwd * sp2, strafe * sp2);
    }
    follow = null;
  }

  function localPos(e) {
    var r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  function onDown(e) {
    canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId);
    var p = localPos(e);
    touches[e.pointerId] = { x: p.x, y: p.y, sx: p.x, sy: p.y, t: performance.now(), type: e.pointerType, kind: null };
    var ids = Object.keys(touches);
    if (ids.length >= 2) {
      var a = touches[ids[0]], b = touches[ids[1]];
      pinchState = {
        d: Math.hypot(a.x - b.x, a.y - b.y),
        theta: Math.atan2(b.y - a.y, b.x - a.x),
        cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2
      };
      pointer.dragging = false;
      multiTouch = true;
      return;
    }
    pointer.down = true; pointer.moved = 0;
    pointer.x = p.x; pointer.y = p.y; pointer.last = performance.now();
    if (hooks.onGesture) hooks.onGesture();
    if (!fp.on && e.pointerType === 'mouse' && e.button === 0 && mode === 'tool' && tool !== 'pet' && tool !== 'plant' && tool !== 'food') {
      /* 누르는 즉시 적용하는 도구(삽·메우기·물·손전등) — 끌면 이어서 적용합니다.
         손길·심기·먹이는 톡 누를 때 한 번만 동작해야 하므로 손을 뗄 때 처리합니다. */
      touches[e.pointerId].kind = 'tool';
      applyTool(p.x, p.y, true);
    }
  }

  function onMove(e) {
    var p = localPos(e);
    var t = touches[e.pointerId];
    if (!t) { pointer.x = p.x; pointer.y = p.y; return; }
    var dx = p.x - t.x, dy = p.y - t.y;
    t.x = p.x; t.y = p.y;
    pointer.moved += Math.abs(dx) + Math.abs(dy);

    var ids = Object.keys(touches);
    if (ids.length >= 2 && pinchState) {
      /* 두 손가락 — 벌리면 확대, 비틀면 회전 (굴 속에서는 앞뒤로 걷기) */
      var a = touches[ids[0]], b = touches[ids[1]];
      var nd = Math.hypot(a.x - b.x, a.y - b.y);
      var ang = Math.atan2(b.y - a.y, b.x - a.x);
      var cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
      var dcx = cx - pinchState.cx, dcy = cy - pinchState.cy;
      var dth = ang - pinchState.theta;
      if (pinchState.d > 8) {
        var ratio = pinchState.d / Math.max(8, nd);
        if (fp.on) {
          /* 굴 안 — 벌리면 앞으로, 옆으로 끌면 옆걸음 */
          fpWalk(-(ratio - 1) * 2.6, -dcx * 0.006);
        } else {
          camGoal.dist = clamp(camGoal.dist * ratio, 4.5, 46);
          if (Math.abs(dth) > 0.05) camGoal.theta -= dth * 0.9;
        }
      }
      pinchState.d = nd; pinchState.theta = ang;
      pinchState.cx = cx; pinchState.cy = cy;
      return;
    }

    var kind = t.kind;
    if (kind === 'tool' || (!fp.on && mode === 'tool' && tool !== 'pet')) {
      if (Math.abs(dx) + Math.abs(dy) > 2) { pointer.dragging = true; applyTool(p.x, p.y, false); }
    } else if (fp.on) {
      fpTurn(-dx * 0.0062, -dy * 0.0055);
      follow = null;
    } else {
      camGoal.theta -= dx * 0.008;
      camGoal.phi = clamp(camGoal.phi - dy * 0.006, 0.22, 1.48);
      follow = null;
    }
    if (pointer.down) pointer.dragging = pointer.dragging || pointer.moved > 9;
  }

  function onUp(e) {
    var t = touches[e.pointerId];
    delete touches[e.pointerId];
    var ids = Object.keys(touches);
    if (ids.length < 2) pinchState = null;
    if (ids.length === 0) multiTouch = false;
    if (!t) return;
    var p = localPos(e);
    var quick = !multiTouch && performance.now() - t.t < 420 && pointer.moved < 12;
    if (quick && !t.kind && !fp.on && mode === 'tool' && e.button !== 2) {
      applyTool(p.x, p.y, false, true);
    }
    pointer.down = false; pointer.dragging = false; pointer.moved = 0;
  }

  function onWheel(e) {
    e.preventDefault();
    if (fp.on) {
      fpWalk(e.deltaY > 0 ? -0.5 : 0.5, 0);
      return;
    }
    var k = Math.exp((e.deltaY > 0 ? 1 : -1) * 0.12);
    camGoal.dist = clamp(camGoal.dist * k, 4.5, 46);
    follow = null;
  }

  function onKey(e) {
    if (e.target && /input|textarea/i.test(e.target.tagName)) return;
    var k = e.key.toLowerCase();
    keys[k] = e.type === 'keydown';
    var moved = false;
    if (k === 'q') { if (fp.on) fpTurn(0.10, 0); else camGoal.theta += 0.12; moved = true; }
    if (k === 'e') { if (fp.on) fpTurn(-0.10, 0); else camGoal.theta -= 0.12; moved = true; }
    if (k === 'r') { if (!fp.on) { camGoal.dist = clamp(camGoal.dist * 0.9, 4.5, 46); moved = true; } }
    if (k === 'f') { if (!fp.on) { camGoal.dist = clamp(camGoal.dist * 1.1, 4.5, 46); moved = true; } }
    if (k === ' ' && fp.on) e.preventDefault();
    if (moved) { follow = null; clampCam(); }
  }

  /* WASD·방향키 — 누르고 있는 동안 매 프레임 부드럽게 (확대해도 같은 속도감) */
  function keyPan(dt) {
    var f = 0, s2 = 0;
    if (keys['w'] || keys['arrowup']) f += 1;
    if (keys['s'] || keys['arrowdown']) f -= 1;
    if (keys['a'] || keys['arrowleft']) s2 -= 1;
    if (keys['d'] || keys['arrowright']) s2 += 1;
    var lift = 0;
    if (fp.on) {
      if (keys['r'] || keys[' '] || keys['pageup']) lift += 1;
      if (keys['f'] || keys['pagedown'] || keys['x']) lift -= 1;
    }
    if (!f && !s2 && !lift) return;
    var sp = (keys['shift'] ? 2.4 : 1) * dt * (fp.on ? 3.6 : 3.4);
    var k = f && s2 ? 0.7071 : 1;
    if (fp.on) fpWalk(f * sp * k, s2 * sp * k, lift * sp * 0.9);
    else orbitWalk(f * sp * k, s2 * sp * k);
    follow = null;
  }

  /* ── 도구 ───────────────────────────────────────────── */
  function setTool(t) { tool = t; if (t !== 'pet') mode = 'tool'; }
  function setMode(m) { mode = m; if (m === 'view') follow = null; return mode; }
  function getMode() { return mode; }

  function rayFrom(x, y) {
    var ndc = new THREE.Vector2((x / cssW) * 2 - 1, -(y / cssH) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    return raycaster.ray;
  }

  function terrainHit(x, y) {
    var ray = rayFrom(x, y);
    return W.terrain.raycast(ray.origin, ray.direction, 90);
  }

  function pickObject(x, y) {
    var ndc = new THREE.Vector2((x / cssW) * 2 - 1, -(y / cssH) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    /* 생물 먼저 (단면 밖으로 잘려 나간 것은 빼고) */
    var objs = [];
    W.creatures.forEach(function (c) { if (c.group.visible !== false) objs.push(c.group); });
    W.plants.forEach(function (p) { if (p.group.visible !== false) objs.push(p.group); });
    var hits = raycaster.intersectObjects(objs, true);
    if (hits.length) {
      var o = hits[0].object;
      while (o && !o.userData._creature && !o.userData._plant && o.parent) o = o.parent;
      if (o && o.userData._creature) return { type: 'creature', c: o.userData._creature };
      if (o && o.userData._plant) return { type: 'plant', p: o.userData._plant };
    }
    /* 화면에서 가까운 생물 (작은 몸도 잘 눌리도록) */
    var bestC = null, bestD = 46;
    W.creatures.forEach(function (c) {
      if (c.group.visible === false) return;
      var v = new THREE.Vector3(c.wx, c.wy + (c.group.userData.h || 0.55), c.wz).project(camera);
      if (v.z > 1) return;
      var sx2 = (v.x * 0.5 + 0.5) * cssW, sy2 = (-v.y * 0.5 + 0.5) * cssH;
      var dd = Math.hypot(sx2 - x, sy2 - y);
      if (dd < bestD) { bestD = dd; bestC = c; }
    });
    if (bestC) return { type: 'creature', c: bestC };
    /* 수확 버블 */
    for (var i = 0; i < orbs.length; i++) {
      var orb = orbs[i];
      if (orb.mesh.visible === false) continue;
      var v = orb.mesh.position.clone().project(camera);
      var sx = (v.x * 0.5 + 0.5) * cssW, sy = (-v.y * 0.5 + 0.5) * cssH;
      if (Math.hypot(sx - x, sy - y) < Math.max(22, orb.r * 220)) return { type: 'orb', orb: orb };
    }
    return null;
  }

  function applyTool(x, y, down, tap) {
    if (tool === 'pet') {
      if (!tap) return;
      var obj = pickObject(x, y);
      if (obj && obj.type === 'creature') {
        if (obj.c.hidden) { revealCreature(obj.c); return; }
        if (hooks.onCreature) hooks.onCreature(obj.c);
        return;
      }
      if (obj && obj.type === 'orb') { harvestOrb(obj.orb); return; }
      if (obj && obj.type === 'plant') { if (hooks.onPlantTap) hooks.onPlantTap(obj.p); return; }
      var hit = terrainHit(x, y);
      if (hit && hooks.onEmpty) hooks.onEmpty(hit.x / WX, 1 - hit.y / WY, x, y);
      return;
    }
    if (tool === 'dig') {
      var now = performance.now();
      if (!tap && now - lastDig < 110) return;
      lastDig = now;
      var h1 = terrainHit(x, y);
      if (!h1) return;
      var n = W.terrain.dig(h1.x, h1.y, h1.z, 0.62);
      if (n) {
        spawnDust(h1.x, h1.y, h1.z, 7, 0x8a6a48);
        if (hooks.onEdit) hooks.onEdit('dig', n, h1);
      }
      W.terrain.rebuild(false);
      refreshWater();
      return;
    }
    if (tool === 'fill') {
      var now2 = performance.now();
      if (!tap && now2 - lastFill < 160) return;
      lastFill = now2;
      var h2 = terrainHit(x, y);
      if (!h2) return;
      if (hooks.spend && !hooks.spend(1)) { if (hooks.onNoDew) hooks.onNoDew(); return; }
      W.terrain.fill(h2.x, h2.y + CELL * 0.4, h2.z, 0.6, TL.M.soil);
      spawnDust(h2.x, h2.y, h2.z, 6, 0x6d4f33);
      if (hooks.onEdit) hooks.onEdit('fill', 1, h2);
      W.terrain.rebuild(false);
      refreshWater();
      return;
    }
    if (tool === 'water' || tool === 'spray') {
      var now3 = performance.now();
      if (!tap && now3 - lastPour < 120) return;
      lastPour = now3;
      var h3 = terrainHit(x, y);
      if (!h3) return;
      if (hooks.spend && !hooks.spend(1)) { if (hooks.onNoDew) hooks.onNoDew(); return; }
      W.terrain.pour(h3.x, h3.z, 0.09);
      for (var i = 0; i < 8; i++) {
        W.splash.spawn(h3.x + rand(-0.2, 0.2), h3.y + rand(0.1, 0.5), h3.z + rand(-0.2, 0.2),
          rand(-0.3, 0.3), rand(0.6, 1.6), rand(-0.3, 0.3), rand(0.35, 0.8), 0xcdeef7, -7);
      }
      refreshWater();
      if (hooks.onEdit) hooks.onEdit('water', 1, h3);
      return;
    }
    if (tool === 'plant') {
      if (!tap) return;
      var h4 = terrainHit(x, y);
      if (!h4) return;
      if (hooks.onPlantRequest) hooks.onPlantRequest(h4.x, h4.z, h4);
      return;
    }
    if (tool === 'food') {
      if (!tap) return;
      var h5 = terrainHit(x, y);
      if (!h5) return;
      if (hooks.onDrop) hooks.onDrop(h5.x / WX, 1 - h5.y / WY, h5);
      return;
    }
    if (tool === 'light') {
      var h6 = terrainHit(x, y);
      if (h6 && hooks.onLight) hooks.onLight(h6);
      return;
    }
  }

  /* ── 생물 API ───────────────────────────────────────── */
  function addCreature(id, opts) {
    var c = SIM.spawn(W, id, opts || {});
    if (!c) return null;
    c.group.userData._creature = c;
    c.group.traverse(function (o) { if (o.isMesh) o.userData._creature = c; });
    return c;
  }
  function removeCreature(c) { SIM.remove(W, c); }
  function creatures() { return W.creatures; }
  function creatureAt(x, y) {
    var o = pickObject(x, y);
    return o && o.type === 'creature' ? o.c : null;
  }
  function revealCreature(c) {
    c.hidden = false;
    c.group.traverse(function (o) {
      if (o.material) { o.material.transparent = false; o.material.opacity = 1; }
    });
    if (hooks.onReveal) hooks.onReveal(c);
    if (hooks.onCreature) hooks.onCreature(c);
    W.spark(c.wx, c.wy + 0.5, c.wz, 8, 0xfff0b8);
  }
  function screenOf(c) {
    if (!c || !c.group) return null;
    var v = new THREE.Vector3(c.wx, c.wy + (c.group.userData.h || 0.75), c.wz).project(camera);
    var rect = canvas.getBoundingClientRect();
    return {
      x: rect.left + (v.x * 0.5 + 0.5) * rect.width,
      y: rect.top + (-v.y * 0.5 + 0.5) * rect.height
    };
  }

  function nearestFood(c) {
    var best = null, bd = 1e9;
    foods.forEach(function (f) {
      if (!f.alive) return;
      var d = Math.hypot(f.x - c.wx, f.z - c.wz);
      if (d < bd) { bd = d; best = f; }
    });
    if (best && bd < 9) return best;
    return null;
  }

  function findWaterSpot() {
    var best = null, bd = 0;
    for (var z = 1; z < WZ - 1; z += 2) {
      for (var x = 1; x < WX - 1; x += 2) {
        var d = W.terrain.waterAt(x, z);
        if (d > 0.2) {
          var y = W.terrain.heightAt(x, z);
          if (!best || d > bd) { best = { x: x, z: z, y: y + d * 0.5 }; bd = d; }
        }
      }
    }
    return best || { x: WX * 0.5, z: WZ * 0.5, y: W.terrain.heightAt(WX * 0.5, WZ * 0.5) };
  }

  /* ── 바닥에 정확히 앉히기 ─────────────────────────────
     곡면 지형에 물체를 올릴 때 중심 높이만 쓰면 경사면에서 한쪽이 떠 보입니다.
     발자국(footprint) 안에서 ‘가장 낮은’ 표면을 찾아, 물체의 밑바닥을 그보다
     살짝(0.03~0.13) 파묻습니다. 어느 각도에서 봐도 틈이 보이지 않습니다. */
  var groundItems = [], settledVersion = -1;
  var _gv = null;
  /* 물체의 ‘진짜’ 밑바닥 — 회전한 상자의 AABB 는 실제보다 낮게 나와 돌이 떠 보입니다.
     정점을 직접 옮겨 최저점과 가로 폭을 구합니다. */
  function groundFit(obj) {
    obj.updateMatrixWorld(true);
    if (!_gv) _gv = new THREE.Vector3();
    var minY = Infinity, minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity, any = false;
    obj.traverse(function (o) {
      if (!o.isMesh || !o.geometry || !o.geometry.attributes || !o.geometry.attributes.position) return;
      var pos = o.geometry.attributes.position;
      for (var i = 0; i < pos.count; i++) {
        _gv.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
        if (_gv.y < minY) minY = _gv.y;
        if (_gv.x < minX) minX = _gv.x;
        if (_gv.x > maxX) maxX = _gv.x;
        if (_gv.z < minZ) minZ = _gv.z;
        if (_gv.z > maxZ) maxZ = _gv.z;
        any = true;
      }
    });
    if (!any) return { bottom: -0.02, w: 0.2, d: 0.2, top: 0.2 };
    return { bottom: minY - obj.position.y, w: maxX - minX, d: maxZ - minZ, top: minY - obj.position.y };
  }
  function placeOnGround(obj, x, z, opt) {
    opt = opt || {};
    var T = W.terrain;
    obj.position.x = x;
    obj.position.z = z;
    if (opt.yaw != null) obj.rotation.y = opt.yaw;
    var fit = opt.fit || groundFit(obj);
    var foot = opt.foot != null ? opt.foot
      : Math.max(0.06, Math.min(0.62, Math.max(fit.w, fit.d) * 0.42));
    var base = T.surfaceMin(x, z, foot, opt.n || 8);
    var sink = opt.sink != null ? opt.sink : 0.06;
    obj.position.y = base - sink - fit.bottom;
    return { foot: foot, sink: sink, fit: fit };
  }
  /* 지형이 바뀌면 등록된 장식·소품을 새 표면에 바로 다시 앉힙니다 */
  function settleAll() {
    if (!W || !W.terrain) return;
    for (var i = 0; i < groundItems.length; i++) {
      var it = groundItems[i];
      if (!it || !it.obj) continue;
      placeOnGround(it.obj, it.x, it.z, { yaw: it.obj.rotation.y, foot: it.foot, sink: it.sink, n: 5, fit: it.fit });
      if (it.light) {
        it.light.position.set(it.obj.position.x, it.obj.position.y + 1.3, it.obj.position.z);
      }
    }
  }

  /* ── 디오라마 장식 (바위·유목·버섯·등불) ──────────────── */
  var decorGroup = null, lanternLight = null, glowMats = [], decorMeshes = [];
  function scatterDecor() {
    decorMeshes.forEach(function (o) { scene3.remove(o); });
    decorMeshes.length = 0;
    glowMats = [];
    groundItems = [];
    var rockM = new THREE.MeshStandardMaterial({ color: 0x8a8478, roughness: 0.95, flatShading: true });
    var rockM2 = new THREE.MeshStandardMaterial({ color: 0x6f6a60, roughness: 0.95, flatShading: true });
    var woodM = new THREE.MeshStandardMaterial({ color: 0x5f4327, roughness: 0.95 });
    var mossM = new THREE.MeshStandardMaterial({ color: 0x5d8a46, roughness: 1, flatShading: true });
    var rnd = (function (a) { return function () { a = (a * 1664525 + 1013904223) % 4294967296; return a / 4294967296; }; })(12345);
    var isSnow = biomeId === 'snow', isDesert = biomeId === 'desert';
    for (var i = 0; i < 26; i++) {
      var x = 1.6 + rnd() * (WX - 3.2), z = 1.6 + rnd() * (WZ - 3.2);
      if (W.terrain.waterAt(x, z) > 0.6) continue;
      var kind = rnd();
      var g = new THREE.Group();
      var item = { obj: g, x: x, z: z };
      if (kind < 0.42) {
        /* 바위 — 덩어리마다 실제로 흙에 박히도록 따로 앉힙니다 */
        var nR = 1 + Math.floor(rnd() * 3);
        for (var r2 = 0; r2 < nR; r2++) {
          var rr = 0.22 + rnd() * 0.38;
          var rk = new THREE.Mesh(new THREE.DodecahedronGeometry(rr, 0), rnd() < 0.5 ? rockM : rockM2);
          rk.position.set(x + (rnd() - 0.5) * 0.5, 0, z + (rnd() - 0.5) * 0.5);
          rk.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
          rk.scale.y = 0.75 + rnd() * 0.3;
          rk.castShadow = true; rk.receiveShadow = true;
          scene3.add(rk); decorMeshes.push(rk);
          var info = placeOnGround(rk, rk.position.x, rk.position.z,
            { foot: rr * 0.62, sink: Math.min(0.15, rr * 0.34) + 0.04, n: 8 });
          var rockRec = { obj: rk, x: rk.position.x, z: rk.position.z, foot: info.foot, sink: info.sink, fit: info.fit };
          groundItems.push(rockRec);
          if (rnd() < 0.6) {
            var ms = new THREE.Mesh(new THREE.SphereGeometry(rr * 0.85, 7, 5), mossM);
            ms.scale.set(1, 0.32, 1);
            ms.position.set(rk.position.x, rk.position.y + rr * 0.52, rk.position.z);
            ms.castShadow = true;
            scene3.add(ms); decorMeshes.push(ms);
            /* 이끼는 바위에 붙어 있으므로 바위를 따라 다시 앉힙니다 */
            rockRec.moss = ms;
            rockRec.mossLift = rr * 0.52;
          }
        }
      } else if (kind < 0.62) {
        /* 유목 — 비탈을 따라 눕힙니다 */
        var len = 0.9 + rnd() * 1.2;
        var log = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, len, 7), woodM);
        var ang = rnd() * Math.PI * 2;
        var hx = Math.cos(ang) * len * 0.42, hz = Math.sin(ang) * len * 0.42;
        var y1 = W.terrain.surfaceY(x - hx, z - hz), y2 = W.terrain.surfaceY(x + hx, z + hz);
        var dir = new THREE.Vector3(hx * 2, y2 - y1, hz * 2).normalize();
        var q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
        var roll = new THREE.Quaternion().setFromAxisAngle(dir, rnd() * Math.PI * 2);
        log.quaternion.copy(roll).multiply(q);
        log.castShadow = true;
        g.add(log);
        item.sink = 0.075;
        item.foot = Math.min(0.62, len * 0.34);
      } else if (kind < 0.80) {
        /* 버섯 무리 — 밤에는 발광 */
        var n = 2 + Math.floor(rnd() * 4);
        for (var k = 0; k < n; k++) {
          var st = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.14, 6), new THREE.MeshStandardMaterial({ color: 0xece0c8 }));
          var mc = rnd() < 0.35 ? 0x8fd4e8 : 0xc4694a;
          var capM = new THREE.MeshStandardMaterial({ color: mc, roughness: 0.7, emissive: new THREE.Color(mc).multiplyScalar(0.0), emissiveIntensity: 0 });
          var cap = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), capM);
          var bx = (rnd() - 0.5) * 0.5, bz = (rnd() - 0.5) * 0.5;
          st.position.set(bx, 0.07, bz); cap.position.set(bx, 0.145, bz);
          g.add(st); g.add(cap);
          cap.castShadow = true;
          glowMats.push(capM);
        }
      } else if (kind < 0.92) {
        /* 나무 한 그루 */
        var h = 1.6 + rnd() * 1.6;
        var trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.16, h, 7), woodM);
        trunk.position.set(0, h / 2, 0);
        trunk.castShadow = true;
        g.add(trunk);
        for (var c2 = 0; c2 < 3; c2++) {
          var cr = 0.55 + rnd() * 0.35;
          var crown = new THREE.Mesh(new THREE.SphereGeometry(cr, 8, 6),
            new THREE.MeshStandardMaterial({ color: isSnow ? 0xdfeaf1 : (isDesert ? 0x8a8f52 : 0x4f7f3e), roughness: 0.95, flatShading: true }));
          crown.position.set((rnd() - 0.5) * 0.35, h - 0.2 + (rnd() - 0.5) * 0.3, (rnd() - 0.5) * 0.35);
          crown.castShadow = true;
          g.add(crown);
        }
        item.foot = 0.16; item.sink = 0.06;
      } else {
        /* 등불 — 밤에 켜집니다 */
        var post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 1.1, 6), woodM);
        post.position.set(0, 0.55, 0);
        g.add(post);
        var lampMat = new THREE.MeshStandardMaterial({ color: 0xffe2a0, emissive: 0xffc266, emissiveIntensity: 0.2, roughness: 0.4 });
        var lamp = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 7), lampMat);
        lamp.position.set(0, 1.18, 0);
        g.add(lamp);
        glowMats.push(lampMat);
        if (!lanternLight) {
          lanternLight = new THREE.PointLight(0xffc266, 0, 9, 2);
          g.add(lanternLight);
          lanternLight.position.set(0, 1.3, 0);
          item.light = null;
        }
        item.foot = 0.12; item.sink = 0.05;
      }
      if (g.children.length) {
        scene3.add(g); decorMeshes.push(g);
        var pinfo = placeOnGround(g, x, z, { yaw: rnd() * Math.PI * 2, foot: item.foot, sink: item.sink, n: 8 });
        item.foot = pinfo.foot; item.sink = pinfo.sink; item.fit = pinfo.fit;
        groundItems.push(item);
      }
    }
    /* 이끼는 바위 위에 붙입니다 */
    groundItems.forEach(function (it) {
      if (it.moss) it.moss.position.y = it.obj.position.y + it.mossLift;
    });
    applyNightGlow();
  }
  function applyNightGlow() {
    var night = isNightLook();
    glowMats.forEach(function (m) {
      m.emissiveIntensity = night ? 1.6 : 0.05;
    });
    if (lanternLight) lanternLight.intensity = night ? 5.5 : 0;
  }

  /* ── 소품 (배치 탭에서 놓은 것들) ────────────────────── */
  var propGroups = {}, propSig = '', propRecs = {};
  var PROP_POS = {
    groundL: [0.26, 0.66], rock: [0.50, 0.54], groundR: [0.74, 0.68],
    branch: [0.63, 0.46], water: [0.83, 0.72]
  };
  function makeProp(id) {
    var g = new THREE.Group();
    var rockM = new THREE.MeshStandardMaterial({ color: 0x7d7668, roughness: 0.95, flatShading: true });
    var mossM = new THREE.MeshStandardMaterial({ color: 0x5f8a46, roughness: 1, flatShading: true });
    var woodM = new THREE.MeshStandardMaterial({ color: 0x6b4c30, roughness: 0.9 });
    if (/rock|stone|gems/.test(id)) {
      var n = id === 'gems' ? 4 : 3;
      for (var i = 0; i < n; i++) {
        var r = new THREE.Mesh(new THREE.DodecahedronGeometry(rand(0.24, 0.42), 0), id === 'gems' ? new THREE.MeshStandardMaterial({ color: 0x8fd2e0, roughness: 0.3, metalness: 0.4 }) : rockM);
        r.position.set(rand(-0.3, 0.3), rand(0.1, 0.22), rand(-0.3, 0.3));
        r.rotation.set(rand(0, 3), rand(0, 3), rand(0, 3));
        g.add(r);
      }
      var moss = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), mossM);
      moss.scale.set(1, 0.35, 1); moss.position.y = 0.32;
      g.add(moss);
    } else if (/pond|water/.test(id)) {
      var dish = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.42, 0.18, 16), new THREE.MeshStandardMaterial({ color: 0x9a8e78, roughness: 0.9 }));
      dish.position.y = 0.09; g.add(dish);
      var wat = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.04, 16), new THREE.MeshStandardMaterial({ color: 0x4f9fb0, roughness: 0.15, metalness: 0.2, transparent: true, opacity: 0.85 }));
      wat.position.y = 0.17; g.add(wat);
    } else if (/nest/.test(id)) {
      var nest = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.09, 8, 16), new THREE.MeshStandardMaterial({ color: 0x8a6a42, roughness: 1 }));
      nest.rotation.x = Math.PI / 2; nest.position.y = 0.1; g.add(nest);
      var egg = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshStandardMaterial({ color: 0xf2ead2, roughness: 0.6 }));
      egg.scale.y = 1.2; egg.position.y = 0.15; g.add(egg);
    } else if (/branch|bough|roots|log/.test(id)) {
      var log = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 1.5, 8), woodM);
      log.rotation.z = Math.PI / 2.1; log.position.y = 0.2; g.add(log);
      var twig = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.7, 6), woodM);
      twig.position.set(0.2, 0.4, 0.1); twig.rotation.z = 0.7; g.add(twig);
    } else if (/mushroom/.test(id)) {
      for (var k = 0; k < 4; k++) {
        var st = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.16, 6), new THREE.MeshStandardMaterial({ color: 0xe8dcc2 }));
        var cap = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xc4694a, roughness: 0.8 }));
        st.position.set(rand(-0.2, 0.2), 0.08, rand(-0.2, 0.2)); cap.position.copy(st.position); cap.position.y = 0.17;
        g.add(st); g.add(cap);
      }
    } else if (/fern|pot|camellia|cherry|cactus|pine|snow-pine/.test(id)) {
      var pot = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.22, 0.34, 10), new THREE.MeshStandardMaterial({ color: 0xb06a4a, roughness: 0.9 }));
      pot.position.y = 0.17; g.add(pot);
      for (var f = 0; f < 5; f++) {
        var fr = new THREE.Mesh(new THREE.SphereGeometry(0.2, 7, 5), mossM);
        fr.scale.set(1, 0.3, 0.45); fr.position.set(rand(-0.1, 0.1), 0.4 + f * 0.1, rand(-0.05, 0.05));
        fr.rotation.y = f; g.add(fr);
      }
    } else {
      /* 그 밖의 소품 — 작은 나무판·조약돌 더미 */
      for (var q = 0; q < 3; q++) {
        var pe = new THREE.Mesh(new THREE.DodecahedronGeometry(0.12, 0), rockM);
        pe.position.set(rand(-0.2, 0.2), 0.08, rand(-0.2, 0.2)); g.add(pe);
      }
    }
    return g;
  }
  function syncProps() {
    var st = getState();
    if (!st || !st.slots) return;
    var sig = JSON.stringify(st.slots);
    if (sig !== propSig) {
      propSig = sig;
      Object.keys(propGroups).forEach(function (k) {
        scene3.remove(propGroups[k]); delete propGroups[k];
      });
      Object.keys(propRecs).forEach(function (k) {
        var i = groundItems.indexOf(propRecs[k]);
        if (i >= 0) groundItems.splice(i, 1);
        delete propRecs[k];
      });
      Object.keys(st.slots).forEach(function (slot) {
        var item = st.slots[slot];
        if (!item) return;
        var p = PROP_POS[slot] || [0.5, 0.6];
        var x = p[0] * WX, z = p[1] * WZ;
        var g = makeProp(item);
        scene3.add(g);
        var info = placeOnGround(g, x, z, { yaw: rand(0, Math.PI * 2), sink: 0.05, n: 8 });
        propGroups[slot] = g;
        propRecs[slot] = { obj: g, x: x, z: z, foot: info.foot, sink: info.sink, fit: info.fit };
      });
      rebuildGroundList();
    }
  }
  /* 장식 + 소품을 한 목록으로 — 지형이 바뀌면 함께 다시 앉힙니다 */
  function rebuildGroundList() {
    Object.keys(propRecs).forEach(function (k) {
      var rec = propRecs[k];
      if (groundItems.indexOf(rec) < 0) groundItems.push(rec);
    });
  }
  function getState() { return hooks.getState ? hooks.getState() : null; }

  /* ── 먹이 ───────────────────────────────────────────── */
  function feedAt(nx, ny, itemId, hit) {
    var x = (nx != null ? nx : 0.5) * WX, z = (ny != null ? ny : 0.55) * WZ;
    if (hit) { x = hit.x; z = hit.z; }
    var y = W.terrain.heightAt(x, z);
    var mesh = new THREE.Mesh(new THREE.SphereGeometry(0.10, 8, 6),
      new THREE.MeshStandardMaterial({ color: 0xcf9a52, roughness: 0.7 }));
    mesh.position.set(x, y + 0.10, z);
    W.scene3.add(mesh);
    var drop = { id: 'd' + Math.random().toString(36).slice(2, 7), x: x, y: y, z: z, mesh: mesh, alive: true, item: itemId, t: 0 };
    foods.push(drop);
    W.creatures.forEach(function (c) {
      var z2 = c.sp.art.zone;
      if (z2 === 'ground' || z2 === 'water') {
        if (Math.hypot(c.wx - x, c.wz - z) < 8) { c.eatDrop = drop; c.state = 'walk'; c.tx = x; c.tz = z; }
      }
    });
    if (foods.length > 8) {
      var old = foods.shift();
      if (old && old.mesh) W.scene3.remove(old.mesh);
    }
    return drop;
  }
  function updateFoods(dt) {
    for (var i = foods.length - 1; i >= 0; i--) {
      var f = foods[i];
      f.t += dt;
      f.mesh.position.y = f.y + 0.10 + Math.sin(f.t * 3) * 0.01;
      if (f.t > 180) { W.scene3.remove(f.mesh); foods.splice(i, 1); f.alive = false; }
    }
  }

  /* ── 수확 버블 ──────────────────────────────────────── */
  var orbGeo = null, orbMatCache = {};
  function orbGeometry() {
    if (!orbGeo) orbGeo = new THREE.SphereGeometry(1, 14, 10);
    return orbGeo;
  }
  function spawnOrb(x, y, z, kind) {
    if (orbs.length > 14) return;
    var g = new THREE.Group();
    var colr = kind === 'heart' ? 0xf6b8c4 : kind === 'gem' ? 0xa8d8f0 : 0xd8f4f2;
    var core = new THREE.Mesh(orbGeometry(), new THREE.MeshStandardMaterial({
      color: colr, emissive: colr, emissiveIntensity: 0.55, roughness: 0.15, metalness: 0.1,
      transparent: true, opacity: 0.92
    }));
    core.scale.setScalar(0.13);
    g.add(core);
    var halo = new THREE.Mesh(orbGeometry(), new THREE.MeshBasicMaterial({
      color: colr, transparent: true, opacity: 0.18, depthWrite: false
    }));
    halo.scale.setScalar(0.24);
    g.add(halo);
    g.position.set(x, y, z);
    scene3.add(g);
    orbs.push({ mesh: g, x: x, y: y, z: z, r: 0.16, t: rand(0, 6), life: rand(22, 40), kind: kind || 'dew', core: core, halo: halo });
  }
  function harvestOrb(o) {
    W.spark(o.x, o.y, o.z, 10, 0xdff6ff);
    for (var i = 0; i < 8; i++) {
      W.splash.spawn(o.x, o.y, o.z, rand(-1, 1), rand(0.5, 2), rand(-1, 1), rand(0.4, 0.8), 0xd8f4ff, -3);
    }
    scene3.remove(o.mesh);
    var i2 = orbs.indexOf(o);
    if (i2 >= 0) orbs.splice(i2, 1);
    if (hooks.onDew) hooks.onDew(projectPx(o.x, o.y, o.z).x, projectPx(o.x, o.y, o.z).y, 0.2);
    addRing(o.x, o.y, o.z);
  }
  function projectPx(x, y, z) {
    var v = new THREE.Vector3(x, y, z).project(camera);
    var rect = canvas.getBoundingClientRect();
    return { x: rect.left + (v.x * 0.5 + 0.5) * rect.width, y: rect.top + (-v.y * 0.5 + 0.5) * rect.height };
  }
  function updateOrbs(dt) {
    var t = time;
    for (var i = orbs.length - 1; i >= 0; i--) {
      var o = orbs[i];
      o.t += dt;
      o.mesh.position.y = o.y + Math.sin(o.t * 1.6) * 0.12;
      o.mesh.rotation.y += dt * 0.9;
      o.core.scale.setScalar(0.13 + Math.sin(o.t * 3) * 0.006);
      o.halo.scale.setScalar(0.24 + Math.sin(o.t * 2.2) * 0.03);
      if (o.t > o.life) {
        scene3.remove(o.mesh); orbs.splice(i, 1);
      }
    }
    /* 새 버블 — 식물·생물 위에 둥실 */
    if (Math.random() < dt * 0.55 && orbs.length < 8) {
      var src = null;
      if (W.plants.length && Math.random() < 0.6) src = W.plants[Math.floor(Math.random() * W.plants.length)];
      if (src) {
        spawnOrb(src.wx + rand(-0.2, 0.2), src.wy + src.h + 0.4, src.wz + rand(-0.2, 0.2), Math.random() < 0.2 ? 'heart' : 'dew');
      } else if (W.creatures.length) {
        var c = W.creatures[Math.floor(Math.random() * W.creatures.length)];
        if (c.sp.art.zone === 'ground' || c.sp.art.zone === 'air') spawnOrb(c.wx, c.wy + 0.9, c.wz, Math.random() < 0.25 ? 'gem' : 'dew');
      }
    }
  }

  /* ── 흙먼지 · 물방울 ───────────────────────────────── */
  function spawnDust(x, y, z, n, c) {
    for (var i = 0; i < n; i++) {
      W.dust.spawn(x + rand(-0.15, 0.15), y + rand(-0.1, 0.25), z + rand(-0.15, 0.15),
        rand(-0.8, 0.8), rand(0.8, 2.4), rand(-0.8, 0.8), rand(0.4, 0.9), c, -6.5);
    }
  }
  function spawnBubble(x, y, z) {
    W.splash.spawn(x, y, z, rand(-0.1, 0.1), rand(0.3, 0.9), rand(-0.1, 0.1), rand(0.6, 1.2), 0xd0eef7, 0.4);
  }
  var rings = [];
  function addRing(x, y, z) {
    var geo = new THREE.RingGeometry(0.06, 0.11, 18);
    var m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xdff6ff, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, y + 0.02, z);
    scene3.add(m);
    rings.push({ m: m, t: 0 });
  }
  function updateRings(dt) {
    for (var i = rings.length - 1; i >= 0; i--) {
      var r = rings[i];
      r.t += dt;
      var k = r.t / 0.9;
      r.m.scale.setScalar(1 + k * 4);
      r.m.material.opacity = 0.7 * (1 - k);
      if (k >= 1) { scene3.remove(r.m); r.m.geometry.dispose(); rings.splice(i, 1); }
    }
  }

  /* ── 저장 ───────────────────────────────────────────── */
  var SAVE_KEY = 'TC3D.v1';
  function allSaves() {
    try { return JSON.parse(localStorage.getItem(SAVE_KEY) || '{}'); } catch (e) { return {}; }
  }
  function readSave(id) {
    var s = allSaves();
    return s[id] || null;
  }
  function saveBiome() {
    if (!W || !W.terrain) return;
    var s = allSaves();
    s[biomeId] = {
      terrain: W.terrain.serialize(),
      plants: W.plants.map(function (p) { return { s: p.sp.id, x: +p.wx.toFixed(2), z: +p.wz.toFixed(2), st: p.stage }; })
    };
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(s)); } catch (e) {}
  }
  function resetBiome() {
    var s = allSaves();
    delete s[biomeId];
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(s)); } catch (e) {}
    W.plants.forEach(function (p) { scene3.remove(p.group); });
    W.plants.length = 0;
    W.terrain.generate(biomeId);
    refreshWater();
    seedPlants();
    W.creatures.slice().forEach(function (c) { SIM.remove(W, c); });
    saveBiome();
  }

  /* ── 꽃가루·비·눈 ──────────────────────────────────── */
  function updateWeatherFX(dt) {
    if (weather === 'rain') {
      for (var i = 0; i < 6; i++) {
        W.rain.spawn(cam.tx + rand(-12, 12), cam.ty + rand(2, 9), cam.tz + rand(-10, 10),
          rand(-0.2, 0.2), -8, rand(-0.2, 0.2), 0.8, 0xa8cfe0, -12);
      }
      /* 빗방울이 지면에 물을 조금씩 */
      if (Math.random() < dt * 0.8) {
        var x = rand(1, WX - 1), z = rand(1, WZ - 1);
        W.terrain.pour(x, z, 0.01);
      }
    } else if (weather === 'snow') {
      for (var j = 0; j < 3; j++) {
        W.rain.spawn(cam.tx + rand(-12, 12), cam.ty + rand(2, 9), cam.tz + rand(-10, 10),
          rand(-0.3, 0.3), -0.8, rand(-0.3, 0.3), 3.2, 0xffffff, -0.2);
      }
    }
    W.rain.update(dt);
    W.dust.update(dt);
    W.splash.update(dt);
  }

  /* ── 프레임 ─────────────────────────────────────────── */
  function loop(now) {
    requestAnimationFrame(loop);
    var dt = Math.min(0.05, (now - lastFrame) / 1000 || 0.016);
    lastFrame = now;
    if (document.hidden) return;
    frames++; fpsT += dt;
    if (fpsT > 1) {
      fps = frames / fpsT; frames = 0; fpsT = 0;
      if (fps < 34 && !lowPerf) { lowPerf = 1; resize(); }
      else if (fps > 52 && lowPerf) { lowPerf = 0; resize(); }
    }
    var sdt = dt * timeScale;
    time += sdt;
    W.time = time;
    if (timeScale > 0) {
      SIM.updateCreatures(W, sdt);
      SIM.updatePlants(W, sdt);
      updateFoods(sdt);
      updateOrbs(sdt);
      if (Math.random() < sdt * 0.5) W.terrain.stepWater(sdt);
      /* 생물이 판 굴은 한 프레임에 한 번만 지형에 반영합니다(90ms 제한)
         — 여러 마리가 동시에 파도 메시를 거듭 만들지 않게. */
      if (W.terrain.pendingDig) {
        W.terrain.pendingDig = false;
        W.terrain.rebuild(false);
        if (W.terrain.waterDirty) refreshWater();
      }
    }
    updateRings(dt);
    syncProps();
    /* 흙이 바뀌면(파기·메우기·생물 굴) 소품 높이도 바로 다시 앉힙니다 */
    if (W.terrain.version !== settledVersion) { settledVersion = W.terrain.version; settleAll(); }
    /* 땅속 모드 — 카메라 주변 흙 갈라 내기 */
    var um = underGoal;
    if (underMix !== um) {
      underMix += (um - underMix) * Math.min(1, dt * 6);
      if (Math.abs(um - underMix) < 0.003) underMix = um;
    }
    underCut = 0.46;
    W.terrain.setUnder(underMix > 0.002, underMix, camera.position, underCut);
    /* 땅속에서는 지나가는 자리의 흙을 실제로 파냅니다 — 몸이 흙에 갇히지 않고,
       남은 굴벽은 진짜 지층 그대로 보입니다. */
    if (fp.on && W.terrain && timeScale > 0) carveUnder(dt);
    applyUnderLook(underMix);
    if (sliceOn) syncSliceVisibility();
    updateWeatherFX(dt);
    keyPan(dt);
    joyStep(dt);
    updateCamera(dt);
    skyMesh.position.copy(camera.position);
    clouds.forEach(function (c) {
      c.g.position.x += c.sp * dt;
      if (c.g.position.x > 60) c.g.position.x = -60;
    });
    waterMat.uniforms.uTime.value = time;
    if (Math.random() < 0.02) applyNightGlow();
    if (Math.random() < 0.08) refreshWater();
    if (Math.random() < dt * 0.35 && isNightLook()) {
      /* 밤 반딧불이 */
      W.splash.spawn(cam.tx + rand(-6, 6), cam.ty + rand(-1, 2), cam.tz + rand(-6, 6), rand(-0.2, 0.2), rand(0.1, 0.4), rand(-0.2, 0.2), 3, 0xfff0a0, 0.05);
    }
    renderer.render(scene3, camera);
    /* 생물·식물 상태를 app 쪽에 알립니다 */
    if (hooks.onTick) hooks.onTick(dt, hudOf());
    if (Math.random() < 0.01) saveBiome();
  }

  function hudOf() {
    return {
      fps: Math.round(fps), timeScale: timeScale, plants: W.plants.length,
      creatures: W.creatures.length, orbs: orbs.length,
      water: Math.round(W.terrain.water.reduce(function (a, b) { return a + b; }, 0)),
      xray: !!xray, mode: mode, dist: cam.dist,
      slice: !!sliceOn, cut: sliceCut, axis: sliceAxis
    };
  }

  /* ── app.js 가 쓰는 API ─────────────────────────────── */
  function showFloat(x, y, text, color, drop) {
    var host = document.getElementById('w3floats');
    if (!host) {
      host = document.createElement('div');
      host.id = 'w3floats';
      host.className = 'w3-floats';
      var panel = document.getElementById('jarPanel') || document.body;
      panel.appendChild(host);
    }
    var rect = canvas.getBoundingClientRect();
    var pan = host.getBoundingClientRect();
    var el = document.createElement('div');
    el.className = 'w3-float' + (drop ? ' is-drop' : '');
    el.textContent = text;
    el.style.color = color || '#f6efd8';
    el.style.left = (x - rect.left - pan.left) + 'px';
    el.style.top = (y - rect.top - pan.top) + 'px';
    host.appendChild(el);
    setTimeout(function () { el.remove(); }, 1300);
  }

  function showHeart(nx, ny, n) {
    /* nx, ny 는 세계 정규 좌표(가로, 세로) */
    var x = clamp(nx, 0, 1) * WX;
    var z = WZ * 0.55;
    var y = W.terrain.heightAt(x, z) + 0.45;
    /* 가까운 생물이 있으면 그 위에 */
    var best = null, bd = 4;
    W.creatures.forEach(function (c) {
      var d = Math.hypot(c.wx - x, c.wz - z);
      if (d < bd) { bd = d; best = c; }
    });
    if (best) { x = best.wx; y = best.wy + 0.8; z = best.wz; }
    for (var i = 0; i < (n || 4); i++) {
      W.splash.spawn(x + rand(-0.2, 0.2), y + rand(-0.1, 0.3), z + rand(-0.2, 0.2),
        rand(-0.5, 0.5), rand(0.8, 1.8), rand(-0.5, 0.5), rand(0.7, 1.2), 0xf3b7bf, 0.4);
    }
  }
  function dewBurst(x, y) { /* 화면 좌표 — 가까운 버블 대신 반짝임 */ }

  function onoma(c, text) {
    if (!c) return;
    var p = projectPx(c.wx, c.wy + 0.9, c.wz);
    showFloat(p.x, p.y, text, '#fff8e2');
  }

  function addGift(gift, nx, ny) { /* 3D 기념품은 버블로 대신합니다 */ }
  function snapshot() {
    renderer.render(scene3, camera);
    try { return canvas.toDataURL('image/jpeg', 0.9); } catch (e) { return null; }
  }
  function clear() {
    W.creatures.slice().forEach(function (c) { SIM.remove(W, c); });
    foods.forEach(function (f) { scene3.remove(f.mesh); });
    foods.length = 0;
    orbs.forEach(function (o) { scene3.remove(o.mesh); });
    orbs.length = 0;
  }

  function setBiome(id, silent) {
    var b = (D.BIOMES || []).filter(function (x) { return x.id === id; })[0];
    if (!b) return false;
    if (b.id === biomeId && W.terrain.pal) {
      if (silent) return true;
    }
    saveBiome();
    W.creatures.slice().forEach(function (c) { SIM.remove(W, c); });
    loadBiome(id);
    if (!silent && hooks.onBiome) hooks.onBiome(b);
    return true;
  }

  function eventStateOf() { return eventState; }
  function triggerEvent(kind, announce) {
    if (kind === 'rainbow') eventState.rainbow = 1;
    else if (kind === 'aurora') eventState.aurora = 1;
    else if (kind === 'swarm') eventState.swarm = 1;
    if (hooks.onEvent) hooks.onEvent(kind, announce);
  }

  function spawnPlantSeed(x, z, spId) {
    var sp = spId ? SIM.spec(spId) : null;
    if (!sp) sp = pickPlantFor(null);
    if (!sp) return null;
    if (W.terrain.waterAt(x, z) > 0.45) return null;
    var p = SIM.plantAt(W, clamp(x, 1, WX - 1), clamp(z, 1, WZ - 1), sp, 0);
    W.puff(p.wx, p.wy + 0.1, p.wz, 5, 0x8f7a4a);
    saveBiome();
    return p;
  }

  root.TScene = {
    init: init, resize: resize, setBiome: setBiome, setWeather: setWeather, setHour: setHour,
    setTool: setTool, setMode: setMode, getMode: getMode,
    setGesture: setGesture, gesture: getGesture,
    joy: function () { return { on: !!joy.on, x: joy.x, y: joy.y, dx: joy.dx, dy: joy.dy }; },
    fpTeleport: function (x, y, z, yaw, pitch, instant) {
      enterUnder(x, y, z, yaw || 0, pitch || 0);
      if (instant) {
        fp.eye.x = x; fp.eye.y = y; fp.eye.z = z;
        fp.yaw = fpGoal.yaw; fp.pitch = fpGoal.pitch;
      }
      clampCam();
      return burrowInfo();
    },
    enterBurrow: function () { return setLayer('under'); },
    exitBurrow: function (instant) { return exitUnder(!!instant); },
    enterUnder: enterUnder, exitUnder: exitUnder, diveIn: diveIn,
    underState: function () { return { on: !!fp.on, mix: +underMix.toFixed(3), goal: underGoal, surface: +surfaceAt(fp.eye.x, fp.eye.z).toFixed(2) }; },
    burrow: burrowInfo,
    addCreature: addCreature, removeCreature: removeCreature, creatures: creatures,
    creatureAt: creatureAt, screenOf: screenOf, showFloat: showFloat, showHeart: showHeart,
    dewBurst: dewBurst, onoma: onoma, addGift: addGift, feedAt: feedAt,
    snapshot: snapshot, clear: clear, setLayer: setLayer, fitAll: fitAll, layerOf: layerOf,
    buildMode: function () { return true; },
    camera: cameraInfo, eventState: eventStateOf, triggerEvent: triggerEvent,
    timePhase: timePhase, isNightLook: isNightLook,
    setTimeScale: setTimeScale, getTimeScale: getTimeScale, toggleXray: toggleXray,
    sliceInfo: function () {
      return { on: !!sliceOn, axis: sliceAxis, sign: sliceSign, cut: sliceCut, score: Math.round(sliceScore), plane: +(sliceCut * CELL).toFixed(2) };
    },
    setSliceView: function (on) {
      if (on) sliceSetup(false); else sliceOff();
      return { on: !!sliceOn, axis: sliceAxis, sign: sliceSign, cut: sliceCut };
    },
    setSliceCut: function (cut) {
      if (!sliceOn) sliceSetup(false);
      sliceCut = Math.max(1, Math.min(sliceAxis === 'z' ? TL.NZ - 1 : TL.NX - 1, Math.round(cut)));
      W.terrain.setSlice(true, sliceAxis, sliceSign, sliceCut);
      W.viewPlane = { on: true, axis: sliceAxis, sign: sliceSign, plane: sliceCut * CELL, cut: sliceCut };
      syncSliceVisibility();
      return sliceCut;
    },
    setFollow: setFollow, resetBiome: resetBiome, spawnPlantSeed: spawnPlantSeed,
    plantable: function () { return plantable; },
    props: function () {
      var out = [];
      Object.keys(propGroups).forEach(function (slot) {
        var g = propGroups[slot];
        var fit = groundFit(g);
        var bb = new THREE.Box3().setFromObject(g);
        out.push({
          slot: slot, item: getState() && getState().slots ? getState().slots[slot] : null,
          x: +g.position.x.toFixed(2), y: +g.position.y.toFixed(3), z: +g.position.z.toFixed(2),
          bottom: +(g.position.y + fit.bottom).toFixed(3),
          surface: +surfaceAt(g.position.x, g.position.z).toFixed(3)
        });
      });
      return out;
    },
    plantInfo: function () {
      return W.plants.map(function (p) { return { uid: p.id, id: p.sp.id, x: +p.wx.toFixed(2), z: +p.wz.toFixed(2), stage: p.stage, grow: +p.grow.toFixed(2), water: +p.water.toFixed(2) }; });
    },
    stats: function () { return hudOf(); },
    groundAt: function (x, z) { return W.terrain.heightAt(x, z); },
    world: function () { return { WX: WX, WZ: WZ, WY: WY, terrain: W.terrain, plants: W.plants, creatures: W.creatures }; },
    digTest: function (x, y, z, r) { return W.terrain.dig(x, y, z, r || 0.6); },
    waterTest: function (x, z, amt) { W.terrain.pour(x, z, amt || 0.5); refreshWater(); return W.terrain.waterAt(x, z); },
    countCells: function () { return W.terrain.mat.reduce(function (a, b) { return a + (b ? 1 : 0); }, 0); },
    tunnels: function () {
      var t = 0;
      for (var i = 0; i < W.terrain.mat.length; i++) if (!W.terrain.mat[i]) t++;
      return t;
    },
    setCamera: function (o) {
      if (o.theta != null) camGoal.theta = o.theta;
      if (o.phi != null) camGoal.phi = o.phi;
      if (o.dist != null) camGoal.dist = o.dist;
      if (o.tx != null) camGoal.tx = o.tx;
      if (o.ty != null) camGoal.ty = o.ty;
      if (o.tz != null) camGoal.tz = o.tz;
      if (o.instant) { cam.theta = camGoal.theta; cam.phi = camGoal.phi; cam.dist = camGoal.dist; cam.tx = camGoal.tx; cam.ty = camGoal.ty; cam.tz = camGoal.tz; }
      clampCam();
    },
    saveNow: saveBiome,
    fps: function () { return Math.round(fps); },
    ver: 'v3-nx32',
    dbg: function () { return { scene3: scene3, camera: camera, caseGroup: caseGroup, glassGroup: glassGroup, sun: sunLight, hemi: hemi, ambient: ambient, sky: skyMesh, renderer: renderer }; }
  };
}(typeof window !== 'undefined' ? window : this));
