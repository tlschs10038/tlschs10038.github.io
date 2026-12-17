/* 작은 생태계 3D — 무대
 * WebGL 테라리움 · 카메라 · 도구 · 저장 · HUD 연결.
 * window.TScene 으로 app.js 가 쓰는 장면 API 를 그대로 내보냅니다.
 */
(function (root) {
  'use strict';
  var THREE = root.THREE;
  var D = window.TData;
  var TL = window.W3Terrain, L = window.W3Life, SIM = window.W3Sim;
  var PHYS = window.W3Phys, BREED = window.W3Breed, CRAFT = window.W3Craft;
  var CELL = TL.CELL, WX = TL.W, WZ = TL.D, WY = TL.H;

  var TAU = Math.PI * 2;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function lerp(a, b, t) { return a + (b - a) * t; }

  var W = null;                     // world
  var renderer, scene3, camera, canvas, hooks = {};
  var cssW = 1, cssH = 1, dpr = 1;
  var time = 0, timeScale = 1, hour = 12, skyHour = 12;
  var weather = 'sun', weatherMix = 1, prevWeather = 'sun';
  var tool = 'pet';
  var cam = { theta: 0.32, phi: 1.30, dist: 20.5, tx: WX * 0.5, ty: 3.9, tz: WZ * 0.5 };
  var camGoal = { theta: 0.32, phi: 1.30, dist: 20.5, tx: WX * 0.5, ty: 3.9, tz: WZ * 0.5 };
  var mode = 'tool';                // 'tool' | 'view'
  /* 가상 조이스틱 — 언제나 화면 왼쪽 아래에서 이동을 맡습니다.
     (끌기는 늘 시점 회전, 조이스틱은 이동 — 모드를 고를 필요가 없습니다.) */
  var joy = { on: false, id: null, x: 0, y: 0, dx: 0, dy: 0, el: null, knob: null, r: 44 };
  /* 땅속 1인칭 — 굴에 갇히지 않고 흙 속을 자유롭게 나는 ‘탐험 시점’
     (벽 충돌 없음 · 유리병 경계만 지킵니다) */
  var fp = { on: false, yaw: 0, pitch: 0, eye: { x: 0, y: 0, z: 0 } };
  var fpGoal = { yaw: 0, pitch: 0, eye: { x: 0, y: 0, z: 0 } };
  /* 탐사정 카메라 — 기체를 따라가는 시점(부드럽게 보간) */
  var craftCam = { x: 0, y: 0, z: 0, lx: 0, ly: 0, lz: 0, init: false };
  var FP_R = 0.30;                  // 몸통 반경(정보 표시용)
  /* ── 오픈월드 리그 ────────────────────────────────────────
     마인크래프트 PE·표준 3D 오픈월드와 같은 조작감의 중심축입니다.
     ‘내가 서 있는 자리(눈)’ 하나 + 시선(yaw/pitch) + 카메라 거리(dist).
     지표에서도 지하·공중·물속과 똑같이 이 리그 하나로 움직이고 봅니다.
       · 조이스틱/WASD = 보는 방향(yaw) 기준 전·후·좌·우
       · 화면 끌기     = 그 자리에서 고개 돌리기 (수평 360°, 수직 ±82°)
       · 핀치/휠       = 카메라 거리 (1인칭 0 ↔ 숄더 ↔ 전체 조감) */
  var rig = {
    x: WX * 0.5, y: 0, z: WZ * 0.5,
    yaw: 0.72, pitch: -0.46,
    dist: 16.5, distGoal: 16.5,
    vy: 0, grounded: true
  };
  var EYE_H = 0.46;                 // 지표를 걸을 때 눈 높이
  var PITCH_MAX = 1.4312;           // ±82° — 짐벌락 없이 끝까지
  /* ── 카메라 충돌 ────────────────────────────────────────
     지표에서 뒤가 지형에 막힐 때 ‘거리를 줄이면’ 화면이 흙벽으로 가득 차는
     줌인이 됩니다(정환 님이 지적한 증상). 그래서 지표에서는 거리를 그대로 두고
     카메라를 ‘들어 올려’ 지형을 넘어봅니다. 들어 올릴 높이는 방향에 따라
     연속으로 계산되므로 화면이 튀지 않습니다. */
  var CAM_R = 0.36;                 // 카메라 몸통 반경 — 지형에 이만큼 여유
  var CAM_LIFT_MAX = 3.2;           // 들어 올리는 최대 높이
  var CAM_NEAR = 1.25;              // 그래도 막히면 이보다 가까워지지 않습니다
  var camAct = -1;                  // 지표 밖(탐사정·굴) 카메라의 실제 거리(부드럽게)
  var camAir = -1;                  // 땅속 카메라의 실제 거리(부드럽게)
  var DIST_MIN = 0.0, DIST_MAX = 42; // 카메라 거리: 0 = 1인칭
  var distSaved = 8.0;              // 1인칭에서 돌아올 때 기억해 두는 거리
  var rigLift = 0;                  // ▲(1)/▼(-1) 버튼을 누르고 있는 동안
  var liftHold = 0, diveHold = 0;   // 탭=점프 / 길게=비행·하강 판별
  var underMix = 0, underGoal = 0, fpCool = 0, fpLift = 0, underFlip = false;
  /* 줌으로 지표→지하를 오가는 전환 */
  var zoomDive = null, fpOut = 0, fly = null;
  var underCut = 0.55, underCutB = 1.9, underCutGoal = 2.3;
  var fpFade = 0, fpFadeTimer = 0, fadeEl = null;
  var follow = null;
  var xray = 0;
  /* 단면 절개 — 지하 뷰에서 카메라 쪽 흙을 잘라 내고 잘린 면을 세웁니다 */
  var sliceOn = 0, sliceAxis = 'z', sliceSign = 1, sliceCut = 0, sliceScore = 0;
  var sunLight, hemi, ambient, moonLight, underLight, underLamps = [], underSpot = null, underSpotTarget = null;
  var skyFogBase = new THREE.Color(0xbcd2cf);
  var lightBase = { hemi: 0.22, ambient: 0.07, sun: 1.0, fill: 0.45, front: 0.30, moon: 0 };
  var UNDER_FOG = new THREE.Color(0x3e2c1e);
  var UNDER_CLEAR = new THREE.Color(0x271a11);
  var skyMesh, sunMesh, moonMesh, clouds = [], glassGroup, caseGroup, raycaster;
  var orbs = [], foods = [], sparkBursts = [];
  var pointer = { x: 0, y: 0, down: false, dragging: false, moved: 0, last: 0, id: null, type: 'touch' };
  var mouseToolT = null;            // (옛) 마우스 클릭-도구 타이머
  var mouseToolPid = null, mouseToolT0 = 0;   // 클릭-도구 판별: 누른 포인터·시각
  var touches = {};
  var pinchState = null;
  var lastFrame = 0, frames = 0, fpsT = 0, fps = 60, lowPerf = 0;
  /* 프레임마다 확률로 돌리던 무거운 일을 시간·상태 기반으로 바꿉니다 */
  var stageVisible = true;                 // 캔버스가 화면 밖에 있으면 렌더·시뮬레이션 쉼
  var waterT = 0, glowT = 0, glowNight = null, glowCount = -1, saveT = 0;
  var rainAcc = 0, snowAcc = 0;            // 비·눈 입자 생성 누적기(프레임률 무관)
  var underSent = -1, underLookSent = -1;  // 땅속 상태가 그대로면 유니폼 재전송 생략
  var UNDER_HEMI = null, UNDER_GROUND = null; // 매 프레임 Color 할당 방지(첫 사용 때 생성)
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
  var ctxReloadT = 0, ctxResetT = 0, drewOnce = false;
  function softReload() {
    var n = 0;
    try { n = parseInt(sessionStorage.getItem('terr.gl') || '0', 10) || 0; } catch (e) {}
    if (n >= 2) { if (fadeEl) fadeEl.style.opacity = '0'; return; }
    try { sessionStorage.setItem('terr.gl', String(n + 1)); } catch (e) {}
    try { location.reload(); } catch (e) {}
  }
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
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setClearColor(0x0f1712, 1);
    if (THREE.ACESFilmicToneMapping) {
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 0.82;
    }
    if ('outputEncoding' in renderer) renderer.outputEncoding = THREE.sRGBEncoding;
    else if ('outputColorSpace' in renderer) renderer.outputColorSpace = THREE.SRGBColorSpace;
    /* WebGL 컨텍스트를 잃으면 화면이 하얗게 굳습니다 — 안드로이드에서 앱을 내려놓았다
       돌아올 때 흔합니다. 저장된 테라리움은 그대로이므로 스스로 한 번 다시 그립니다.
       (같은 세션에서 두 번까지만 — 계속 실패하면 새로 고침 반복을 멈춥니다) */
    cv.addEventListener('webglcontextlost', function (e) {
      e.preventDefault();                    /* 복구를 허용합니다 */
      if (root.__terrNoReload) return;       /* 자동 검증용 스위치 */
      if (!drewOnce) return;                 /* 첫 화면 전 손실 — three.js 가 스스로 복구합니다 */
      if (fadeEl) fadeEl.style.opacity = '1';
      clearTimeout(ctxReloadT);
      ctxReloadT = setTimeout(softReload, 1600);
    }, false);
    cv.addEventListener('webglcontextrestored', function () {
      clearTimeout(ctxReloadT); ctxReloadT = 0;
      if (fadeEl) fadeEl.style.opacity = '0';
    }, false);
    clearTimeout(ctxResetT);
    ctxResetT = setTimeout(function () { try { sessionStorage.removeItem('terr.gl'); } catch (e) {} }, 15000);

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
      eggs: [],
      findWater: findWaterSpot,
      findWaterNear: findWaterSpot,
      lightLevel: lightLevel,
      pickPlant: pickPlantFor,
      plantSeedNear: function (x, z, tag) { return SIM.plantSeedNear(W, x, z, tag); },
      nearestFood: nearestFood,
      perchAt: perchAt
    };

    buildSky();
    buildCase();
    buildUnderShell();
    buildLights();
    W.terrain = new TL.Terrain(scene3);
    W.terrain.generate(biomeId);
    buildWater();
    buildAim();
    W.dust = new L.ParticleField(420, 0x8a7350, 0.11, {});
    scene3.add(W.dust.mesh);
    if (CRAFT) CRAFT.init(W);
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
    /* 설명·FAQ를 읽으러 스크롤해 병이 화면 밖으로 나가면 3D를 쉬게 합니다.
       사진 캡처(renderOnce)는 이 상태와 무관하게 그 자리에서 다시 그립니다. */
    if (window.IntersectionObserver && canvas) {
      new IntersectionObserver(function (es) {
        stageVisible = !!(es[0] && es[0].isIntersecting);
      }, { threshold: 0.02 }).observe(canvas);
    }
    /* 주기 저장(12초) 사이 지형 편집이 탭 종료로 사라지지 않게 */
    document.addEventListener('visibilitychange', function () { if (document.hidden) saveBiome(); });
    window.addEventListener('pagehide', saveBiome);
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
    var geo = new THREE.SphereGeometry(Math.max(WX, WZ) * 1.45, 24, 16);
    var mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
      uniforms: {
        cTop: { value: new THREE.Color(0x3d2a1a) },
        cMid: { value: new THREE.Color(0x6a4a2e) },
        cLow: { value: new THREE.Color(0x4a3320) }
      },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: [
        'uniform vec3 cTop; uniform vec3 cMid; uniform vec3 cLow; varying vec3 vP;',
        'void main(){',
        '  float h = clamp(vP.y * 0.5 + 0.5, 0.0, 1.0);',
        '  vec3 c = h < 0.5 ? mix(cLow, cMid, h * 2.0) : mix(cMid, cTop, (h - 0.5) * 2.0);',
        '  gl_FragColor = vec4(c, 1.0);',
        '}'
      ].join('\n')
    });
    underShell = new THREE.Mesh(geo, mat);
    /* 땅속 배경 — 늘 가장 먼저 깔려, 흙에 뚫린 틈으로 시커먼 허공이 보이지 않게 합니다 */
    underShell.renderOrder = -3;
    underShell.position.set(WX / 2, 2.4, WZ / 2);
    underShell.visible = false;
    underShell.frustumCulled = false;
    scene3.add(underShell);
  }

  function buildLights() {
    hemi = new THREE.HemisphereLight(0xdfeef6, 0x4a3f2e, 0.18);
    scene3.add(hemi);
    ambient = new THREE.AmbientLight(0xffffff, 0.07);
    scene3.add(ambient);
    sunLight = new THREE.DirectionalLight(0xfff4dc, 1.32);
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
    underSpot.position.set(WX / 2, -10, WZ / 2);    scene3.add(underSpot);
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
        uShallow: { value: new THREE.Color(biomeId === 'pond' ? 0x63c8c4 : 0x78c2cc) },
        uDeep: { value: new THREE.Color(0x175a70) },
        uOpacity: { value: 0.60 },
        uSky: { value: new THREE.Color(0xbfd8e2) },
        uSunDir: { value: new THREE.Vector3(0.4, 0.8, 0.2) },
        uSunCol: { value: new THREE.Color(0xfff1cf) }
      },
      vertexShader: [
        'attribute float adepth; varying float vD; varying vec3 vW;',
        'uniform float uTime;',
        'void main(){ vD = adepth; vec3 p = position;',
        ' p.y += sin(p.x*2.1 + uTime*1.7)*0.022 + sin(p.z*2.6 - uTime*1.3)*0.017',
        '      + sin((p.x+p.z)*4.3 + uTime*2.6)*0.008;',
        ' vW = p; gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.0); }'
      ].join('\n'),
      fragmentShader: [
        'uniform vec3 uShallow; uniform vec3 uDeep; uniform vec3 uSky; uniform vec3 uSunDir; uniform vec3 uSunCol;',
        'uniform float uOpacity; uniform float uTime;',
        'varying float vD; varying vec3 vW;',
        'void main(){',
        /* 물결 법선 — 잔물결이 빛을 가르며 흐릅니다 */
        '  float wx = sin(vW.x*3.1 + uTime*1.7) * cos(vW.z*2.4 - uTime*1.3);',
        '  float wz = cos(vW.x*2.2 - uTime*1.1) * sin(vW.z*3.3 + uTime*1.9);',
        '  vec3 N = normalize(vec3(wx*0.085, 1.0, wz*0.085));',
        '  vec3 V = normalize(cameraPosition - vW);',
        '  float fres = pow(1.0 - clamp(dot(V, N), 0.0, 1.0), 3.0);',
        '  vec3 deep = mix(uShallow, uDeep, clamp(vD*1.15, 0.0, 1.0));',
        '  vec3 c = mix(deep, uSky, 0.08 + fres*0.50);',
        /* 물속 바닥에 비치는 잔물결 집광(caustics) — 얕은 곳에 얇은 무늬로만 */
        '  float ca = sin(vW.x*9.0 + uTime*1.15) * sin(vW.z*8.0 - uTime*0.85)',
        '           + sin((vW.x - vW.z)*11.5 + uTime*0.7) * 0.5;',
        '  ca = pow(max(ca, 0.0), 3.2);',
        '  c += vec3(0.62, 0.70, 0.64) * ca * (1.0 - clamp(vD*1.9, 0.0, 1.0)) * 0.20;',
        '  float s = sin(vW.x*3.0+uTime*2.0)*sin(vW.z*3.4-uTime*1.6);',
        '  c += s*0.022;',
        /* 해 반짝임 */
        '  vec3 H = normalize(normalize(uSunDir) + V);',
        '  c += uSunCol * pow(max(dot(N, H), 0.0), 120.0) * 1.05;',
        /* 물가 — 아주 얕은 데서만 하얀 포말이 살짝, 가장자리는 투명하게 사라집니다 */
        '  float edgeT = smoothstep(0.010, 0.042, vD);',
        '  float foam = (1.0 - edgeT) * (0.55 + 0.45*sin(vW.x*9.0 + vW.z*7.0 + uTime*2.2));',
        '  c = mix(c, vec3(0.94, 0.97, 0.96), clamp(foam, 0.0, 1.0) * 0.20);',
        /* 엎은 물은 투명하고 깊은 물만 살짝 푸르게 — 바닥 결이 그대로 보입니다 */
        '  float a = mix(0.44, 0.86, clamp(vD*1.7, 0.0, 1.0)) + fres*0.15;',
        '  a *= smoothstep(0.0, 0.030, vD);',
        '  gl_FragColor = vec4(c, clamp(a + foam*0.05, 0.0, 0.94));',
        '}'
      ].join('\n')
    });
    W.waterMesh = new THREE.Mesh(new THREE.BufferGeometry(), waterMat);
    W.waterMesh.frustumCulled = false;
    W.waterMesh.renderOrder = 2;
    scene3.add(W.waterMesh);
  }
  function refreshWater() {
    if (W && W.terrain) W.terrain.waterDirty = false;
    W.terrain.buildWaterMesh(waterMat, W.waterMesh);
  }

  /* ── 3D 조준 인디케이터 + 조준 보정 ───────────────────
     · 지형 도구 — 가리키는 표면에 링을 붙입니다. 레이캐스트가 0.17m 간격으로
       샘플해 점이 계단처럼 튀던 것을 이분법으로 표면까지 좁히고, 위치·방향을
       부드럽게 이어 링이 흔들리지 않습니다(3인칭·1인칭 공통).
     · 쓰다듬기 도구 — 십자선(＋) 반경 38px 안에서 가장 가까운 생물·알·수확 버블·
       식물에 링이 달라붙고 금빛으로 바뀌어 ‘지금 잡혔다’를 알립니다. 한 번 잡힌
       대상은 1.35배(≈51px)까지 놓지 않아 두 마리 사이에서 링이 떨리지 않습니다.
       [사용] 은 잡힌 대상에 정확히 들어갑니다. */
  var aimRing = null, aimPulse = 0, aimHit = null, aimTick = 0;
  var aimTarget = null;             // { kind, ref, x, y, z, sx, sy, d, dist }
  var aimRaw = null;                // 이분 정밀화 전의 레이캐스트 지점(계측용)
  var aimScanT = 0;                 // 다음 대상 스캔까지의 시간
  var AIM_R = 38;                   // 조준선에서 대상까지 붙는 반경(px)
  var AIM_R_KEEP = 1.35;            // 이미 잡은 대상을 놓지 않는 배율
  var aimPos = new THREE.Vector3(), aimQuat = new THREE.Quaternion();
  var aimReady = false;             // 첫 배치 — 보간 없이 바로 놓습니다
  var AIM_LOCK_HEX = 0xffe6a4;      // 잡았을 때의 금빛
  var lockOn = false, xhairEl = null;
  function buildAim() {
    var geo = new THREE.CircleGeometry(0.44, 48);
    var mtl = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending, fog: false,
      uniforms: {
        uC: { value: new THREE.Color(0xd8f0b4) },
        uT: { value: 0 },
        uA: { value: 1 }
      },
      vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: [
        'uniform vec3 uC; uniform float uT; uniform float uA; varying vec2 vU;',
        'void main(){',
        '  vec2 p = vU * 2.0 - 1.0;',
        '  float r = length(p);',
        '  float ring = smoothstep(0.70, 0.78, r) * (1.0 - smoothstep(0.88, 0.96, r));',
        '  float inner = smoothstep(0.24, 0.30, r) * (1.0 - smoothstep(0.34, 0.40, r));',
        '  float a = atan(p.y, p.x);',
        '  float tick = pow(max(0.0, cos(a * 4.0)), 24.0) * smoothstep(0.50, 0.62, r) * (1.0 - smoothstep(0.92, 1.0, r));',
        '  float cross = (1.0 - smoothstep(0.0, 0.045, abs(p.x))) * step(0.58, abs(p.y))',
        '              + (1.0 - smoothstep(0.0, 0.045, abs(p.y))) * step(0.58, abs(p.x));',
        '  float pulse = 0.72 + 0.28 * sin(uT * 3.4);',
        '  float alpha = (ring * 0.55 + inner * 0.35 + tick * 0.55 + cross * 0.35) * uA * pulse;',
        '  gl_FragColor = vec4(uC, alpha * 0.85);',
        '}'
      ].join('\n')
    });
    aimRing = new THREE.Mesh(geo, mtl);
    aimRing.visible = false;
    aimRing.renderOrder = 6;
    aimRing.frustumCulled = false;
    scene3.add(aimRing);
  }
  function aimColors(t) {
    return t === 'water' || t === 'spray' ? 0xbfe9ff
      : t === 'plant' ? 0xd8f2b0
      : t === 'food' ? 0xffd9a0
      : t === 'fill' ? 0xf0d8b0
      : t === 'light' ? 0xfff3c0
      : 0xd8f0b4;
  }
  /* 캔버스 안 좌표(px) — 조준 보정 반경과 같은 자로 재기 */
  function canvasPx(x, y, z) {
    var v = new THREE.Vector3(x, y, z).project(camera);
    if (v.z > 1) return null;              /* 카메라 뒤 */
    return { x: (v.x * 0.5 + 0.5) * cssW, y: (-v.y * 0.5 + 0.5) * cssH };
  }
  /* 레이캐스트는 0.5칸의 0.34 간격(0.17m)으로 샘플해 표면 점이 계단처럼 튑니다.
    마지막 공기 샘플(prev)과 흙 샘플 사이를 다섯 번 이분해 표면 점을 연속으로 잡습니다. */
  function refineHit(hit) {
    if (!hit || !hit.prev || !W || !W.terrain) return hit;
    var T = W.terrain;
    var a = hit.prev, b = hit;
    var nx = TL.NX, ny = TL.NY, nz = TL.NZ;
    for (var i = 0; i < 5; i++) {
      var mx = (a.x + b.x) * 0.5, my = (a.y + b.y) * 0.5, mz = (a.z + b.z) * 0.5;
      var cx = Math.floor(mx / CELL), cy = Math.floor(my / CELL), cz = Math.floor(mz / CELL);
      if (cx >= 0 && cx < nx && cy >= 0 && cy < ny && cz >= 0 && cz < nz &&
          T.mat[(cy * nz + cz) * nx + cx]) b = { x: mx, y: my, z: mz };
      else a = { x: mx, y: my, z: mz };
    }
    return { x: b.x, y: b.y, z: b.z, cx: hit.cx, cy: hit.cy, cz: hit.cz, mat: hit.mat };
  }
  /* 조준선 반경 안에서 가장 가까운 상호작용 대상 — 생물 > 알 > 수확 버블 > 식물 */
  function aimVisible(wx, wy, wz) {
    var o = camera.position;
    var dx = wx - o.x, dy = wy - o.y, dz = wz - o.z;
    var L = Math.hypot(dx, dy, dz);
    if (L < 0.05) return true;
    var hit = null;
    try {
      hit = W.terrain.raycast(o, { x: dx / L, y: dy / L, z: dz / L }, Math.max(0.2, L - 0.12));
    } catch (e) { hit = null; }
    if (!hit) return true;
    /* 카메라가 흙을 갈라 낸 땅속에서는 코앞이 흙으로 잡힙니다 — 그건 가림이 아닙니다 */
    if (Math.hypot(hit.x - o.x, hit.y - o.y, hit.z - o.z) < 0.45) return true;
    return false;
  }
  function aimCandidate() {
    if (!W) return null;
    var cx = cssW * 0.5, cy = cssH * 0.5;
    var best = null;
    function consider(kind, ref, wx, wy, wz, bonus) {
      var s = canvasPx(wx, wy, wz);
      if (!s) return;
      var d = Math.hypot(s.x - cx, s.y - cy);
      var kept = !!(aimTarget && aimTarget.kind === kind && aimTarget.ref === ref);
      if (d > AIM_R * (kept ? AIM_R_KEEP : 1)) return;
      /* 흙 뒤에 가려진 대상은 잡지 않습니다 — 그 대상(정수리 쪽)으로 직접 광선을 쏘아 확인.
         발밑이 풀숲에 가려도 머리가 보이면 잡히도록 조금 위에서 봅니다. */
      if (best && d - bonus > best.score) return;
      if (!aimVisible(wx, wy + 0.22, wz)) return;
      var dist = Math.hypot(wx - camera.position.x, wy - camera.position.y, wz - camera.position.z);
      var score = d - bonus;
      if (!best || score < best.score) best = { kind: kind, ref: ref, uid: ref.uid || ref.id || null, x: wx, y: wy, z: wz, sx: s.x, sy: s.y, d: d, dist: dist, score: score };
    }
    var i, c;
    for (i = 0; i < W.creatures.length; i++) {
      c = W.creatures[i];
      if (!c.group || c.group.visible === false) continue;
      consider('creature', c, c.wx, c.wy + (c.group.userData.h || 0.55) * 0.62, c.wz, 6);
    }
    var eggList = BREED ? BREED.eggs() : [];
    for (i = 0; i < eggList.length; i++) {
      var eg = eggList[i];
      if (!eg.mesh || eg.mesh.visible === false) continue;
      consider('egg', eg, eg.x, (eg.body ? eg.body.y : eg.y) + 0.2, eg.z, 4);
    }
    for (i = 0; i < orbs.length; i++) {
      var ob = orbs[i];
      if (!ob.mesh || ob.mesh.visible === false) continue;
      consider('orb', ob, ob.mesh.position.x, ob.mesh.position.y, ob.mesh.position.z, 2);
    }
    for (i = 0; i < W.plants.length; i++) {
      var p = W.plants[i];
      if (!p.group || p.group.visible === false) continue;
      consider('plant', p, p.wx, p.wy + (p.h || 0.3) * 0.5, p.wz, 0);
    }
    return best;
  }
  /* 잡힌 대상 → pickObject 와 같은 모양으로 */
  function aimObject() {
    if (!aimTarget) return null;
    var k = aimTarget.kind;
    return k === 'creature' ? { type: 'creature', c: aimTarget.ref }
      : k === 'egg' ? { type: 'egg', egg: aimTarget.ref }
      : k === 'orb' ? { type: 'orb', orb: aimTarget.ref }
      : k === 'plant' ? { type: 'plant', p: aimTarget.ref } : null;
  }
  function setLock(on) {
    if (lockOn === on) return;
    lockOn = on;
    if (!xhairEl) xhairEl = document.querySelector('.w3-xhair');
    if (xhairEl) xhairEl.classList.toggle('is-lock', on);
  }
  function updateAim(dt) {
    if (!aimRing) return;
    var locked = !!(tool === 'pet' && aimTarget);
    aimPulse += dt * (locked ? 1.7 : 1);
    /* 조준선(＋)이 가리키는 곳 — 지표·굴벽·공중 어디서나 같은 곳에 붙습니다 */
    var want = !!W && !(CRAFT && CRAFT.state().on && CRAFT.state().view === 'fp');
    if (!want) { aimRing.visible = false; aimTarget = null; setLock(false); return; }
    aimScanT -= dt;
    /* 시점을 돌리거나 도구를 누르는 동안에는 매 프레임 — 링이 손끝보다 늦지 않게 */
    var busy = pointer.down || actDown || Math.abs(lookSpd) > 40;
    if (aimScanT <= 0) {
      aimScanT = busy ? 0.016 : 0.07;
      var hit = null;
      try { hit = terrainHit(cssW * 0.5, cssH * 0.5); } catch (e) { hit = null; }
      aimRaw = hit;
      aimHit = hit ? refineHit(hit) : null;
      aimTarget = tool === 'pet' ? aimCandidate() : null;
      setLock(!!aimTarget);
    }
    locked = !!(tool === 'pet' && aimTarget);
    setLock(locked);
    if (!aimHit && !locked) { aimRing.visible = false; return; }

    var goal = _aimGoalV, goalQ = _aimGoalQ, sc;
    if (locked) {
      /* 대상 한가운데 — 카메라를 향해 똑바로 서서 어느 각도에서나 같은 모양.
         크기는 화면에서 늘 같은 반경(생물 27px)이 되게 거리에 비례해 키웁니다 —
         작은 개구리도 링 안에 또렷이 들어오고, 멀리 있어도 잃어버리지 않습니다. */
      var t = aimTarget;
      var rpx = t.kind === 'creature' ? 27 : t.kind === 'egg' ? 22 : t.kind === 'orb' ? 17 : 26;
      var tanF = Math.tan(camera.fov * Math.PI / 360);
      var rWorld = 2 * rpx * t.dist * tanF / Math.max(240, cssH);
      goal.set(t.x, t.y, t.z);
      goalQ.copy(camera.quaternion);
      sc = clamp(rWorld / 0.44, 0.16, 4.2);
    } else {
      var h = aimHit;
      var cx = (Math.floor(h.x / CELL) + 0.5) * CELL;
      var cy = (Math.floor(h.y / CELL) + 0.5) * CELL;
      var cz = (Math.floor(h.z / CELL) + 0.5) * CELL;
      var n = _aimNrmV.set(h.x - cx, h.y - cy, h.z - cz);
      if (n.lengthSq() < 0.0004) n.set(0, 1, 0);
      n.normalize();
      /* 카메라 앞면만: 표면에서 조금 띄워 z-파이팅 회피 */
      goal.set(h.x + n.x * 0.012, h.y + n.y * 0.012, h.z + n.z * 0.012);
      goalQ.setFromUnitVectors(_aimZAxis, n);
      var base = tool === 'dig' ? 1.0 : tool === 'fill' ? 0.9 : tool === 'water' ? 0.85 : 0.8;
      var dd = Math.hypot(h.x - camera.position.x, h.y - camera.position.y, h.z - camera.position.z);
      sc = base * clamp(dd / 5, 0.55, 2.4);
    }
    /* 위치·방향 모두 부드럽게 — 표면 칸이 바뀌어도 링이 튀지 않습니다.
       방향은 각속도도 제한합니다(초당 9rad) — 칸이 바뀌며 법선이 뒤집혀도
       한 프레임에 확 돌아가지 않고 짧게 미끄러져 자리를 잡습니다. */
    var k = aimReady ? 1 - Math.exp(-dt * 26) : 1;
    aimPos.lerp(goal, k);
    if (aimReady) {
      var ang = aimQuat.angleTo(goalQ);
      if (ang > 1e-4 && ang * k > dt * 9) k = (dt * 9) / ang;
    }
    aimQuat.slerp(goalQ, k);
    aimReady = true;
    aimRing.position.copy(aimPos);
    aimRing.quaternion.copy(aimQuat);
    aimRing.scale.setScalar(sc * (1 + Math.sin(aimPulse * 3.4) * (locked ? 0.05 : 0.03)));
    aimRing.material.uniforms.uC.value.setHex(locked
      ? (aimTarget.kind === 'orb' ? 0xa9ecff : aimTarget.kind === 'plant' ? 0xd9ffb0 : AIM_LOCK_HEX)
      : aimColors(tool));
    aimRing.material.uniforms.uT.value = aimPulse;
    aimRing.material.uniforms.uA.value = (pointer.down || actDown) ? 1 : (locked ? 0.95 : 0.82);
    aimRing.visible = true;
  }
  var _aimGoalV = new THREE.Vector3(), _aimGoalQ = new THREE.Quaternion(), _aimNrmV = new THREE.Vector3();
  var _aimZAxis = new THREE.Vector3(0, 0, 1);

  /* ── 바이옴 ─────────────────────────────────────────── */
  function loadBiome(id) {
    biomeId = id;
    biomeDef = (D.BIOMES || []).filter(function (b) { return b.id === id; })[0] || D.BIOMES[0];
    var saved = readSave(id);
    if (BREED) BREED.clear(W);
    PHYS.clear();
    foods.length = 0;
    /* 예저에 있던 연못(물이 지면과 겹쳐 격자로 보이던 판)은 저장본을 버리고 다시 만듭니다.
       새 연못은 사발 모양 분지 + 진짜 수심이므로 저장된 지형이 있으면 그것만은 못 씁니다. */
    if (saved && saved.terrain && saved.terrain.b === 'pond' && saved.terrain.ver !== 2) saved = null;
    var restored = false;
    if (saved) restored = W.terrain.restore(saved.terrain);
    if (restored) {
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
    if (!restored) pondDressing();
    scatterDecor();
    buildCaveDecor();
    applySkyColors(true);
    updatePlantable();
    if (saved && saved.eggs && BREED) BREED.restore(W, saved.eggs);
    /* 새 테라리움 — 가운데 지표에 섭니다 (높이는 지형이 정해 줍니다) */
    rig.x = WX / 2; rig.z = WZ / 2;
    rig.y = rigFloor(rig.x, rig.z);
    rig.vy = 0; rig.grounded = true;
    /* 세로 화면은 하늘이 넓게 비어 보이므로 조금 더 내려다봅니다 */
    var portrait0 = cssH > cssW * 1.15;
    rig.pitch = portrait0 ? -0.62 : -0.46;
    rig.dist = rig.distGoal = portrait0 ? 15 : 16.5;
    fpDist = fpDistGoal = 0;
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

  /* 연못 단장 — 연잎·부레옥잠은 얕은 물에 뜨고, 갈대는 물가에 섭니다.
     물식물은 물이 있어야 뿌리내리므로 기본 씨뿌리기에서는 빠져 있습니다. */
  function pondDressing() {
    if (!W || biomeId !== 'pond') return;
    var T = W.terrain;
    var lotus = SIM.spec('lotus'), hyac = SIM.spec('waterhyacinth'), reed = SIM.spec('silvergrass');
    if (!lotus && !hyac && !reed) return;
    var shallow = [], shore = [];
    for (var z = 1; z < WZ - 1; z += 0.5) {
      for (var x = 1; x < WX - 1; x += 0.5) {
        var d = T.waterAt(x, z);
        if (d > 0.07 && d < 0.5) shallow.push({ x: x, z: z, d: d });
        else if (d === 0 && T.waterAt(x, z + 0.5) > 0.05 && T.waterAt(x, z - 0.5) > 0.05) shore.push({ x: x, z: z });
        else if (d === 0 && T.waterAt(x + 0.5, z) > 0.05 && T.waterAt(x - 0.5, z) > 0.05) shore.push({ x: x, z: z });
      }
    }
    function spaced(list, minD, n) {
      var out = [];
      for (var t = 0; t < 220 && out.length < n && list.length; t++) {
        var c = list[Math.floor(Math.random() * list.length)];
        var ok = true;
        for (var k = 0; k < out.length; k++) {
          if (Math.hypot(out[k].x - c.x, out[k].z - c.z) < minD) { ok = false; break; }
        }
        if (ok) out.push(c);
      }
      return out;
    }
    var pads = spaced(shallow, 1.5, 4);
    for (var i = 0; i < pads.length; i++) {
      var sp = (i === 1 && hyac) ? hyac : (lotus || hyac);
      if (sp) SIM.plantAt(W, pads[i].x, pads[i].z, sp, 3);
    }
    var reeds = spaced(shore, 1.4, 6);
    if (reed) for (var r = 0; r < reeds.length; r++) SIM.plantAt(W, reeds[r].x, reeds[r].z, reed, 2 + Math.floor(Math.random() * 2));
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
    skyFogBase.copy(scene3.fog.color);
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
    sunLight.intensity = night ? 0.10 : 1.14 * li;
    sunLight.color.set(night ? 0x94aee0 : (duskT > 0 ? 0xffc38f : (weather === 'rain' ? 0xd6e2e8 : 0xfff3d8)));
    hemi.intensity = night ? 0.30 : 0.28 + li * 0.20;
    hemi.color.copy(skyTop);
    hemi.groundColor.set(new THREE.Color(pal.soil).multiplyScalar(night ? 0.6 : 1.25));
    ambient.intensity = night ? 0.12 : 0.08 + li * 0.05;
    moonLight.intensity = night ? 0.22 : 0;
    if (W.fill) W.fill.intensity = night ? 0.18 : 0.52;
    if (W.front) W.front.intensity = night ? 0.14 : 0.42;
    /* 땅속 조명이 이 위에 덮어쓰므로 지상 기본값을 따로 기억해 둡니다 */
    lightBase.sun = sunLight.intensity;
    lightBase.hemi = hemi.intensity;
    lightBase.ambient = ambient.intensity;
    lightBase.moon = moonLight.intensity;
    lightBase.fill = W.fill ? W.fill.intensity : 0.42;
    lightBase.front = W.front ? W.front.intensity : 0.30;
    waterMat.uniforms.uShallow.value.set(biomeId === 'pond' ? 0x63c8c4 : 0x78c2cc);
    /* 수면이 비추는 하늘과 해 */
    waterMat.uniforms.uSky.value.copy(skyBot).lerp(skyTop, 0.55);
    waterMat.uniforms.uSunDir.value.set((sx - WX / 2) / 60, Math.max(0.12, sy / 50), -0.4).normalize();
    waterMat.uniforms.uSunCol.value.set(night ? 0x9fb6e0 : (duskT > 0 ? 0xffc98f : 0xfff4d6));
    if (night) {
      waterMat.uniforms.uShallow.value.multiplyScalar(0.55);
      waterMat.uniforms.uDeep.value.set(0x102a38);
      waterMat.uniforms.uOpacity.value = 0.78;
    } else {
      waterMat.uniforms.uDeep.value.set(0x175a70);
      waterMat.uniforms.uOpacity.value = 0.60;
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
  function setHour(h) {
    /* 실제 시각은 배속 1×에서만 따릅니다 — 타임랩스 중에는 하늘이 스스로 흐릅니다 */
    if (timeScale > 1) return;
    hour = h; if (W) applySkyColors();
  }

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
      fpGoal.pitch = clamp(fpGoal.pitch, -PITCH_MAX, PITCH_MAX);
      var e = fpGoal.eye;
      /* 유리병 바깥으로만 나가지 않게 — 흙이든 굴이든 어디로든 갑니다.
         가장자리 0.9 는 남겨 두어 유리면에 끼어 흙에 파묻히는 일이 없게. */
      e.x = clamp(e.x, 0.90, WX - 0.90);
      e.z = clamp(e.z, 0.90, WZ - 0.90);
      e.y = clamp(e.y, 0.30, WY - 0.30);
      return;
    }
    /* 리그 — 내가 서 있는 자리와 시선, 카메라 거리 */
    rig.pitch = clamp(rig.pitch, -PITCH_MAX, PITCH_MAX);
    rig.distGoal = clamp(rig.distGoal, DIST_MIN, DIST_MAX);
    rig.dist = clamp(rig.dist, DIST_MIN, DIST_MAX);
    rig.x = clamp(rig.x, 0.45, WX - 0.45);
    rig.z = clamp(rig.z, 0.45, WZ - 0.45);
    rig.y = clamp(rig.y, -2, WY + 3);
    /* 옛 궤도 카메라 상태 — 단면 보기·API 호환이라 함께 맞춰 둡니다 */
    camGoal.phi = clamp(camGoal.phi, 0.10, 3.04);
    camGoal.dist = clamp(camGoal.dist, 0.4, 46);
    camGoal.tx = clamp(camGoal.tx, 0, WX);
    camGoal.tz = clamp(camGoal.tz, 0, WZ);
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
  /* ── 지표 걷기 · 세로 움직임 ─────────────────────────
     카메라가 보는 방향(yaw) 기준으로 전·후·좌·우. 지형을 따라 걷고,
     손을 떼면 곧바로 서며(관성 없음), ▲ = 점프/비행, ▼ = 하강. */
  function walkSpeed() {
    /* 멀리서 볼수록(전체 조감) 조금 빠르게 — 체감 이동 속도를 맞춥니다 */
    return 3.15 + clamp((rig.dist - 8) * 0.05, 0, 1.5);
  }
  function orbitWalk(fwd, strafe) {
    if (!fwd && !strafe) return;
    var fx = -Math.sin(rig.yaw), fz = -Math.cos(rig.yaw);
    var rx = Math.cos(rig.yaw), rz = -Math.sin(rig.yaw);
    rig.x = clamp(rig.x + fx * fwd + rx * strafe, 0.45, WX - 0.45);
    rig.z = clamp(rig.z + fz * fwd + rz * strafe, 0.45, WZ - 0.45);
    follow = null;
  }
  /* 지표면(물이 있으면 물 위) + 눈 높이 */
  function rigFloor(x, z) {
    return surfaceAt(x, z) + EYE_H;
  }
  /* ▲ 짧게 = 점프 */
  function rigJump() {
    if (fp.on || craftOn()) return false;
    var gy = rigFloor(rig.x, rig.z);
    if (rig.y <= gy + 0.08) { rig.vy = 3.15; rig.y += 0.012; rig.grounded = false; return true; }
    return false;
  }
  /* 매 프레임 세로 — 중력 · 비행 상승 · 하강 */
  function rigVertical(dt) {
    var gy = rigFloor(rig.x, rig.z);
    var lift = rigLift;
    if (keys[' '] || keys['pageup']) lift += 1;
    if (keys['shift'] || keys['c'] || keys['pagedown']) lift -= 1;
    lift = clamp(lift, -1, 1);
    if (lift > 0) liftHold += dt; else liftHold = 0;
    if (lift < 0) diveHold += dt; else diveHold = 0;

    if (lift > 0 && liftHold > 0.26) {
      /* 길게 누르면 비행 — 부드럽게 떠오릅니다 */
      rig.y = Math.min(WY - 0.30, rig.y + 3.4 * dt);
      rig.vy = 0;
    } else if (rig.vy > 0.001 || rig.y > gy + 0.02) {
      /* 점프했거나 공중 — 중력 */
      if (lift < 0) { rig.y = Math.max(gy, rig.y - 3.2 * dt); rig.vy = 0; }
      else { rig.vy -= 9.2 * dt; rig.y += rig.vy * dt; }
      if (rig.y <= gy) { rig.y = gy; rig.vy = 0; }
    } else if (lift < 0) {
      /* 지표에서 ▼ 를 길게 — 그 자리에서 흙속으로 (굴착기와 함께 들어갑니다) */
      if (diveHold > 0.55 && fpCool <= 0 && !craftOn()) { diveHold = 0; diveHere(); return; }
      rig.y = gy;
    } else {
      /* 오르내리는 경사는 부드럽게 따라갑니다 */
      rig.y += (gy - rig.y) * Math.min(1, dt * 18);
      if (Math.abs(gy - rig.y) < 0.004) rig.y = gy;
      rig.vy = 0;
    }
    rig.grounded = rig.y <= gy + 0.04;
  }
  /* 눈·시선·거리로 카메라를 놓습니다. 흙에 막히면 그 앞까지 당깁니다. */
  var _look = { x: 0, y: 1, z: 0 };
  function lookDir(yaw, pitch, out) {
    var cp = Math.cos(pitch);
    out.x = -Math.sin(yaw) * cp;
    out.y = Math.sin(pitch);
    out.z = -Math.cos(yaw) * cp;
    return out;
  }
  /* 지표 카메라가 뒤로 물러설 자리를 풀어 봅니다.
     눈에서 뒤쪽으로 0.55 간격으로 지표 곡면을 훑으며, 막힌 지점마다
     ‘카메라를 얼마나 들어 올리면 그 지점을 넘는지’ 를 계산해 최댓값을 씁니다.
     (올린 높이는 직선상 비례하므로 lift ≥ (곡면 - 경로높이) × 거리/지점거리)
     방향이 조금씩 바뀌면 이 값도 조금씩 바뀌므로 카메라가 튀지 않습니다. */
  function groundCamLift(eye, back, want) {
    var n = Math.max(7, Math.min(26, Math.ceil(want / 0.55)));
    var need = 0;
    for (var i = 1; i <= n; i++) {
      var t = want * i / n;
      var x = eye.x + back.x * t, y = eye.y + back.y * t, z = eye.z + back.z * t;
      var g = surfaceAt(x, z) + CAM_R;
      if (y < g) {
        var lift = (g - y) * (want / Math.max(0.4, t));
        if (lift > need) need = lift;
      }
    }
    return need;
  }
  /* 눈·시선·거리로 카메라를 놓습니다.
     · 지표(ground): 거리는 사용자가 고른 값 그대로 두고, 막히면 들어 올립니다.
     · 그 밖(탐사정·굴): 흙·바위 속으로 들어가지 않게 그 앞까지만 — 부드럽게 따라갑니다.
     시선 방향은 언제나 사용자가 고른 방향 그대로라, 조준선이 가리키는 곳이 흔들리지 않습니다. */
  function placeRigCamera(eye, yaw, pitch, dist, ground, dt, floor) {
    dt = dt || 0.016;
    var minD = floor || CAM_NEAR;
    lookDir(yaw, pitch, _look);
    var back = { x: -_look.x, y: -_look.y, z: -_look.z };
    var d = dist, lift = 0;
    if (d > 0.03 && W && W.terrain) {
      if (ground) {
        /* 1인칭에 가까운 거리에서는 들어 올리지 않습니다(눈 위치가 기준). */
        var w = clamp((d - 1.6) / 1.4, 0, 1);
        if (w > 0) lift = Math.min(groundCamLift(eye, back, d), CAM_LIFT_MAX) * w;
      } else {
        if (camAct < 0) camAct = d;
        var tgt = d;
        try {
          var hit = W.terrain.raycast({ x: eye.x, y: eye.y, z: eye.z }, back, d + 0.30);
          if (hit) {
            var hd = Math.hypot(hit.x - eye.x, hit.y - eye.y, hit.z - eye.z);
            if (hd > 0.20 && hd < d + 0.30) tgt = clamp(hd - 0.22, minD, d);
          }
        } catch (e) {}
        /* 막히면 재빨리, 트이면 천천히 — 어느 쪽도 튀지 않게 */
        camAct += (tgt - camAct) * Math.min(1, dt * (tgt < camAct ? 18 : 4.5));
        d = Math.min(d, camAct);
      }
    }
    camera.position.set(eye.x - _look.x * d, eye.y - _look.y * d + lift, eye.z - _look.z * d);
    /* 카메라가 땅을 뚫고 내려가지 않게 — 지표 곡면 위로 살짝 띄웁니다 */
    if (W && W.terrain && (ground || underMix < 0.5)) {
      var minY = surfaceAt(camera.position.x, camera.position.z) + CAM_R * 0.8;
      if (camera.position.y < minY) camera.position.y = minY;
    }
    /* 시선은 사용자가 고른 방향 그대로 (카메라를 들어 올려도 조준이 흔들리지 않게) */
    camera.lookAt(
      camera.position.x + _look.x * 8,
      camera.position.y + _look.y * 8,
      camera.position.z + _look.z * 8
    );
    return d;
  }
  /* 땅속 카메라 — 눈 뒤로 물러서되 흙·기체에 박히지 않는 ‘빈 공기’ 자리를 고릅니다.
     단계적으로 물러서며, 지표 가까이(단면이 뚫려 하늘이 보이는 자리)는 피합니다.
     트인 방에서는 뒤로 넉넉히, 좁은 굴에서는 몸에 붙어 1인칭처럼. */
  function placeAir(eye, yaw, pitch, dist, dt) {
    lookDir(yaw, pitch, _look);
    var steps = [1, 0.85, 0.7, 0.58, 0.46, 0.36, 0.26, 0.16, 0.08];
    var clearD = 0;
    for (var i = 0; i < steps.length; i++) {
      var d = dist * steps[i];
      var x = eye.x - _look.x * d, y = eye.y - _look.y * d, z = eye.z - _look.z * d;
      if (!camFreeAt(x, y, z, 0.16)) continue;
      /* 카메라 주변 흙을 들어내므로, 지표가 가까우면 천장이 뚫려 하늘이 보입니다 */
      if (surfaceAt(x, z) - y < 2.05) continue;
      clearD = d;
      break;
    }
    /* 방에서 굴로 들어설 때 카메라가 툭 당겨지지 않게 — 막히면 바로, 트이면 천천히 */
    if (camAir < 0) camAir = clearD;
    var k = clearD < camAir ? 1 : Math.min(1, (dt || 0.016) * 8);
    camAir += (clearD - camAir) * k;
    var used = Math.min(clearD, camAir);
    if (used < 0.02) {
      camera.position.set(eye.x, eye.y, eye.z);
      camera.lookAt(eye.x + _look.x * 8, eye.y + _look.y * 8, eye.z + _look.z * 8);
      return 0;
    }
    camera.position.set(eye.x - _look.x * used, eye.y - _look.y * used, eye.z - _look.z * used);
    camera.lookAt(eye.x + _look.x * 1.2, eye.y + _look.y * 1.2, eye.z + _look.z * 1.2);
    return used;
  }
  /* 그 자리에서 흙속으로 — 지표에서 ▼ 를 길게 누르거나 API 로 부를 때 */
  function diveHere() {
    if (fp.on || zoomDive || fly || fpCool > 0) return false;
    var x = clamp(rig.x, 1.2, WX - 1.2), z = clamp(rig.z, 1.2, WZ - 1.2);
    var sy = surfaceAt(x, z);
    var ey = clamp(sy - 1.9, 0.9, WY - 0.8);
    ensureEntrySpace(x, ey, z);
    var yaw = rig.yaw, pitch = clamp(rig.pitch, -0.95, 0.25);
    fadeCut(function () { enterUnder(x, ey, z, yaw, pitch); });
    return true;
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
    var yaw = fpGoal.yaw;
    /* 전·후·좌·우는 늘 수평 — 오르내리기는 ▲▼(lift)로만 (표준 오픈월드와 같게) */
    var fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    var rx = Math.cos(yaw), rz = -Math.sin(yaw);
    var e = fpGoal.eye;
    e.x += fx * fwd + rx * strafe;
    e.z += fz * fwd + rz * strafe;
    if (lift) e.y += lift;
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
    fpGoal.pitch = clamp(fpGoal.pitch + dpitch, -PITCH_MAX, PITCH_MAX);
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
    if (fp.on) return { yaw: fp.yaw, pitch: fp.pitch };
    if (craftOn()) { var st = CRAFT.state(); return { yaw: st.yaw, pitch: st.pitch }; }
    return { yaw: rig.yaw, pitch: rig.pitch };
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
      /* 너무 얕은 자리(지표 바로 밑)보다 조금 깊은 굴을 먼저 — 들어가자마자 흙속이 느껴지게 */
      var depthBonus = Math.min(4, Math.max(0, surfaceAt(s.x, s.z) - s.y)) * 0.55;
      var score = bestLen + Math.min(s.air, 90) * 0.012 + depthBonus;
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
    camAir = -1;
    camAct = -1;
    underGoal = 1;
    lastCarve = 0;
    follow = null;
    sliceOff();
    camera.near = 0.05;
    zoomDive = null; fpOut = 0; fly = null;
    /* 땅속도 같은 리그 — 거리는 지표에서 보던 감각을 이어받되 굴에 맞춰 짧게.
       좁은 굴에서는 흙에 막혀 저절로 가까워집니다. */
    fpDistGoal = clamp(rig.dist * 0.32, 1.9, 3.4);
    fpDist = fpDistGoal;
    if (CRAFT) {
      var st = CRAFT.state();
      CRAFT.start(W, {
        x: x, y: y, z: z, yaw: yaw || 0,
        pitch: clamp(pitch || 0, -1.05, 1.05),
        view: st.view || 'tp'
      });
      CRAFT.obj().form = 'drill';
      CRAFT.obj().sig++;
      CRAFT.syncUnder(W, fp);
      craftCam.init = false;
    }
    camera.fov = 66;
    camera.updateProjectionMatrix();
    lantern(true);
    mode = 'view';
    syncUnderPad();
    return true;
  }

  /* 지상 뷰로 — 같은 자리·같은 방향으로 지표에 서고, 카메라가 미끄러져 나옵니다 */
  function exitUnder(instant) {
    if (!fp.on) return false;
    var e = { x: fp.eye.x, y: fp.eye.y, z: fp.eye.z };
    var yaw = fp.yaw, pitch = fp.pitch;
    fp.on = false;
    underGoal = 0;
    fpLift = 0;
    camAir = -1;
    camAct = -1;
    fpCool = 1.6;            /* 방금 나왔으니 곧바로 다시 빨려 들어가지 않게 */
    if (CRAFT) CRAFT.stop(W);
    craftCam.init = false;
    lantern(false);
    camera.near = 0.1;
    underFlip = true;
    /* 같은 자리, 같은 방향으로 지표에 섭니다 */
    var sx = clamp(e.x, 1.0, WX - 1.0), sz = clamp(e.z, 1.0, WZ - 1.0);
    rig.x = sx; rig.z = sz;
    rig.y = rigFloor(sx, sz);
    rig.yaw = yaw;
    rig.pitch = clamp(pitch, -PITCH_MAX, PITCH_MAX);
    rig.vy = 0; rig.grounded = true;
    cam.theta = camGoal.theta = rig.yaw;
    cam.phi = camGoal.phi = Math.PI / 2 + rig.pitch;
    cam.dist = camGoal.dist = rig.dist;
    cam.tx = camGoal.tx = rig.x; cam.ty = camGoal.ty = rig.y; cam.tz = camGoal.tz = rig.z;
    var wantFov = cssH > cssW * 1.15 ? 46 : 38;
    if (camera.fov !== wantFov) { camera.fov = wantFov; camera.updateProjectionMatrix(); }
    syncUnderPad();
    /* 한 번에 튀지 않게 — 지금 땅속 시점에서 새 지표 시점까지 부드럽게 */
    if (!instant && camera) {
      var cp = Math.cos(rig.pitch);
      var fx = -Math.sin(rig.yaw) * cp, fy = Math.sin(rig.pitch), fz = -Math.cos(rig.yaw) * cp;
      var d1 = rig.dist;
      var p1 = new THREE.Vector3(rig.x - fx * d1, rig.y - fy * d1, rig.z - fz * d1);
      var l1 = new THREE.Vector3(rig.x + fx * 1.4, rig.y + fy * 1.4, rig.z + fz * 1.4);
      var dv = new THREE.Vector3();
      camera.getWorldDirection(dv);
      var l0 = camera.position.clone().add(dv.multiplyScalar(3));
      fly = { t: 0, dur: 0.55, p0: camera.position.clone(), p1: p1, l0: l0, l1: l1 };
    }
    return true;
  }

  /* ── 줌으로 지하 진입 ────────────────────────────────
     지표 가까이까지 확대하면, 바라보던 바로 그 (x, z) 지점의 지하로
     카메라가 빨려 들어갑니다. 버튼을 누를 필요가 없습니다. */
  var ZOOM_NEAR = 6.6;         // 이보다 가까우면 줌이 느려지며 ‘들어갈 준비’
  var ZOOM_DIVE_DIST = 5.0;    // 이 거리를 넘어 확대하면 지하로
  var diveCharge = 0;          // 한 번 튕긴 휠로는 들어가지 않게, 쌓인 확대량

  function startZoomDive() {
    if (fp.on || zoomDive || fly) return false;
    if (fpCool > 0) return false;
    var x = clamp(rig.x, 1.2, WX - 1.2), z = clamp(rig.z, 1.2, WZ - 1.2);
    var sy = surfaceAt(x, z);
    zoomDive = {
      t: 0, dur: 0.85, x: x, z: z, sy: sy,
      yaw: rig.yaw, pitch: clamp(rig.pitch, -1.15, 0.35)
    };
    follow = null;
    if (hooks.onZoomDive) hooks.onZoomDive();
    return true;
  }

  /* 진입 지점의 지표 바로 아래 흙을 작은 방으로 파 줍니다 — 카메라가 막히지 않게 */
  function ensureEntrySpace(x, y, z) {
    if (!W || !W.terrain) return 0;
    var n = W.terrain.dig(x, y, z, 0.62);
    n += W.terrain.dig(x, y + 0.5, z, 0.5);
    n += W.terrain.dig(x, y - 0.55, z, 0.46);
    W.terrain.pendingDig = false;
    if (n) {
      W.terrain.rebuild(true);
      refreshWater();
      W.puff(x, y, z, 8, 0x8a6a48);
    }
    return n;
  }

  /* 땅속에서 줌아웃 — 천장 쪽으로 떠오르다 지표를 넘으면 지상 뷰로 */
  function zoomOutUnder() {
    if (!fp.on) return false;
    fpOut = 1.1;
    return true;
  }

  function climbToSurface() {
    if (!fp.on) return false;
    var s = Math.max(surfaceAt(fp.eye.x, fp.eye.z), W.terrain.heightAt(fp.eye.x, fp.eye.z));
    if (fp.eye.y >= s - 0.40) {
      fpOut = 0;
      exitUnder(false);
      return true;
    }
    return false;
  }

  /* 바라보는 지면 지점을 향해 — 그 자리에서 땅속으로 들어갑니다(모드 전환 없음) */
  function diveToTarget() {
    if (fp.on) return false;
    var v = viewAngle();
    var sx = clamp(camGoal.tx, 1, WX - 1), sz = clamp(camGoal.tz, 1, WZ - 1);
    var sy = surfaceAt(sx, sz);
    var ey = clamp(Math.min(camGoal.ty, sy - 2.0), 0.8, WY - 0.8);
    var yaw = v.yaw, pitch = clamp(v.pitch, -0.55, 0.3);
    ensureEntrySpace(sx, ey, sz);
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
  /* 카메라 자리와 바라보는 방향을 기준으로 땅속 탐사등을 배치합니다.
     - underSpot  : 바라보는 쪽을 비추는 전방 탐사등 (부드러운 감쇠)
     - underLamps : 가까운 벽을 살짝 더 밝히는 보조 점등 */
  function updateLantern() {
    if (!fp.on) return;
    var e = camera ? camera.position : fp.eye;
    var yaw = fp.yaw, pitch = fp.pitch;
    var cy = Math.cos(pitch), sy = Math.sin(pitch);
    var fx = -Math.sin(yaw) * cy, fy = sy, fz = -Math.cos(yaw) * cy;
    if (underSpot && underSpotTarget) {
      underSpot.position.set(e.x, e.y + 0.05, e.z);
      underSpotTarget.position.set(e.x + fx * 6, e.y + fy * 6, e.z + fz * 6);
      underSpot.intensity = 1.15;
      underSpot.distance = 16;
      underSpot.angle = 0.92;
      underSpot.penumbra = 0.86;
      underSpot.decay = 1.35;
    }
    if (underLamps && underLamps.length >= 3) {
      /* 카메라를 따라다니는 등불 세 개 — 사방 흙벽을 고르게, 위·아래로 입체감 */
      underLamps[0].position.set(e.x, e.y + 0.14, e.z);
      underLamps[0].intensity = 1.15;
      underLamps[0].distance = 10;
      underLamps[0].decay = 1.5;
      underLamps[1].position.set(e.x + fx * 0.7, e.y + 1.05, e.z + fz * 0.7);
      underLamps[1].intensity = 0.55;
      underLamps[1].distance = 8;
      underLamps[2].position.set(e.x - fx * 0.9, e.y - 0.70, e.z - fz * 0.9);
      underLamps[2].intensity = 0.28;
      underLamps[2].distance = 6;
    }
  }

  /* 땅속일 때의 하늘·안개·유리 — 흙 너머 하늘이 새어 보이지 않게 하되,
     칠흑이 아니라 따뜻한 흙빛 안개로 깊이감을 남깁니다. */
  function applyUnderLook(k) {
    var on = k > 0.002;
    if (skyMesh) skyMesh.visible = !on;
    clouds.forEach(function (c) { c.g.visible = !on; });
    if (on) {
      if (sunMesh) sunMesh.visible = false;
      if (moonMesh) moonMesh.visible = false;
      if (caseGroup) caseGroup.visible = false;
      glassGroup.visible = false;
      if (underShell) underShell.visible = true;
      var t = on ? clamp(k, 0, 1) : 0;
      scene3.fog.color.copy(skyFogBase).lerp(UNDER_FOG, t);
      scene3.fog.density = lerp(0.0035, 0.085, t);
      renderer.setClearColor(scene3.fog.color, 1);
      /* 지상 광원은 줄이고, 땅속 등불이 벽을 밝힙니다 */
      if (W.front) W.front.intensity = lerp(lightBase.front, 0.06, t);
      if (W.fill) W.fill.intensity = lerp(lightBase.fill, 0.10, t);
      sunLight.intensity = lerp(lightBase.sun, 0.02, t);
      /* 땅속에서는 해 그림자 지도가 필요 없습니다 — 그리지 않아 프레임을 아낍니다 */
      sunLight.castShadow = t < 0.5;
      moonLight.intensity = lerp(lightBase.moon, 0, t);
      hemi.intensity = lerp(lightBase.hemi, 0.40, t);
      if (!UNDER_HEMI) { UNDER_HEMI = new THREE.Color(0x9fb2cc); UNDER_GROUND = new THREE.Color(0x3d2714); }
      hemi.color.setHex(0xffd9b4).lerp(UNDER_HEMI, 1 - t);
      hemi.groundColor.setHex(0x6b4a2c).lerp(UNDER_GROUND, 1 - t);
      ambient.intensity = lerp(lightBase.ambient, 0.15, t);
      ambient.color.setHex(0xffe2c0);
    } else if (underFlip) {
      underFlip = false;
      if (sunMesh) sunMesh.visible = !isNightLook();
      if (moonMesh) moonMesh.visible = isNightLook();
      if (caseGroup) caseGroup.visible = true;
      if (underShell) underShell.visible = false;
      glassGroup.visible = !xray && !craftOn();
      if (W.terrain.setGhost) W.terrain.setGhost(!!xray);
      scene3.fog.density = 0.0035;
      sunLight.castShadow = true;
      ambient.color.setHex(0xffffff);
      applySkyColors(true);
    }
  }

  /* ── 탐사정 카메라 ─────────────────────────────────── */
  function craftOn() { return !!(CRAFT && CRAFT.state().on); }

  function craftInput() {
    var fwd = 0, str = 0, lift = 0;
    if (joy.on) {
      var mag = Math.hypot(joy.x, joy.y);
      if (mag > 0.10) {
        var kk = Math.min(1, (mag - 0.10) / 0.90);
        fwd = -joy.y * kk; str = joy.x * kk;
      }
    }
    if (keys['w'] || keys['arrowup']) fwd += 1;
    if (keys['s'] || keys['arrowdown']) fwd -= 1;
    if (keys['a'] || keys['arrowleft']) str -= 1;
    if (keys['d'] || keys['arrowright']) str += 1;
    if (keys['r'] || keys[' '] || keys['pageup']) lift += 1;
    if (keys['f'] || keys['pagedown'] || keys['x']) lift -= 1;
    if (fpLift) lift += fpLift;
    return { fwd: clamp(fwd, -1, 1), strafe: clamp(str, -1, 1), lift: clamp(lift, -1, 1) };
  }

  /* ── 탐사정 주변 생물 반응 ───────────────────────────
   * 가만히 서 있으면 호기심 많은 생물이 다가오고,
   * 빠르게 지나가면 놀라서 피합니다. */
  var craftCurT = 0;
  function craftCreatureReact(dt) {
    if (!CRAFT || !W || !CRAFT.state().on) return;
    craftCurT -= dt;
    if (craftCurT > 0) return;
    craftCurT = 0.5;
    var st = CRAFT.state();
    var moving = (st.speed || 0) > 1.1;
    for (var i = 0; i < W.creatures.length; i++) {
      var c = W.creatures[i];
      if (!c.sp || (c.sp.art.zone || '') === 'flora') continue;
      var d = Math.sqrt((c.wx - st.x) * (c.wx - st.x) + (c.wy - st.y) * (c.wy - st.y) + (c.wz - st.z) * (c.wz - st.z));
      if (d > 6.5 || d < 0.001) continue;
      if (moving && d < 1.8) {
        if (!(c.startle > 0)) {
          c.startle = 1.2;
          W.puff(c.wx, c.wy + 0.2, c.wz, 3, 0xcaa98a);
        }
        c.tx = clamp(c.wx + (c.wx - st.x) * 2.6, 1.2, WX - 1.2);
        c.tz = clamp(c.wz + (c.wz - st.z) * 2.6, 1.2, WZ - 1.2);
        c.state = 'walk'; c.stateT = 2.0;
      } else if (!moving && Math.random() < 0.8) {
        c.tx = clamp(st.x + rand(-0.5, 0.5), 1.2, WX - 1.2);
        c.tz = clamp(st.z + rand(-0.5, 0.5), 1.2, WZ - 1.2);
        c.state = 'walk'; c.stateT = 2.6;
        c.heart = Math.max(c.heart || 0, 0.5);
      }
    }
  }

  /* 지하 카메라가 흙에 파묻히면 가까운 빈 곳으로 밀어냅니다(오픈월드식 카메라 충돌).
     기체·시선 기준으로 가장 가까운 공기 자리를 찾아 시커먼 화면을 막습니다. */
  function camFreeAt(x, y, z, r) {
    if (!W || !W.terrain) return true;
    var T = W.terrain, rr = r || 0.16;
    var gx = Math.floor(x / CELL), gy = Math.floor(y / CELL), gz = Math.floor(z / CELL);
    if (T.solid(gx, gy, gz)) return false;
    if (T.solid(Math.floor((x + rr) / CELL), gy, gz)) return false;
    if (T.solid(Math.floor((x - rr) / CELL), gy, gz)) return false;
    if (T.solid(gx, Math.floor((y + rr) / CELL), gz)) return false;
    if (T.solid(gx, Math.floor((y - rr) / CELL), gz)) return false;
    if (T.solid(gx, gy, Math.floor((z + rr) / CELL))) return false;
    if (T.solid(gx, gy, Math.floor((z - rr) / CELL))) return false;
    return true;
  }
  /* eye 에서 dir 쪽으로 dist 만큼 떨어진 자리를 찾되, 흙에 막히면 가까운 자리를 씁니다 */
  function placeCamBehind(ex, ey, ez, dx, dy, dz, dist) {
    var steps = [1, 0.86, 0.72, 0.6, 0.5, 0.42, 0.34];
    for (var i = 0; i < steps.length; i++) {
      var d = dist * steps[i];
      var x = ex - dx * d, y = ey + 0.62 * steps[i] - dy * d, z = ez - dz * d;
      if (camFreeAt(x, y, z, 0.14)) return { x: x, y: y, z: z, d: d };
    }
    return null;
  }

  function updateCraftCamera(dt) {
    var pose = CRAFT.cameraPose(cssW < 700 ? 1.85 : 1);
    var st0 = CRAFT.state();
    craftDist += (craftDistGoal - craftDist) * Math.min(1, dt * 10);
    var fov = pose.fp ? 68 : (cssH > cssW * 1.15 ? 72 : 52);
    if (pose.fp) {
      /* 조종석 — 눈 위치 그대로 */
      camera.position.set(pose.pos.x, pose.pos.y, pose.pos.z);
      camera.lookAt(pose.look.x, pose.look.y, pose.look.z);
      var o0 = CRAFT.obj();
      if (o0) o0.forceHide = true;
    } else {
      /* 같은 리그 카메라 — 기체 뒤에서 돌아보되 흙·바위에 막히면 당겨집니다.
         핀치·휠로 1인칭(0) ↔ 숄더 ↔ 멀리 조감까지. */
      var eye = { x: st0.x, y: st0.y + 0.26, z: st0.z };
      var used = placeRigCamera(eye, st0.yaw, st0.pitch, Math.max(craftDist, 0.7), false, dt, 0.85);
      var obj = CRAFT.obj();
      /* 가까워지면 기체를 숨기되, 경계에서 깜박이지 않게 히스테리시스를 둡니다 */
      if (obj) { obj.forceHide = used < (obj.forceHide ? 1.15 : 0.98); obj.beamOff = false; }
    }
    if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
  }

  function updateCamera(dt) {
    if (fly) {
      /* 땅속에서 빠져나올 때 — 시점이 한 번에 튀지 않고 미끄러지듯 이어집니다 */
      fly.t += dt;
      var kf2 = Math.min(1, fly.t / fly.dur);
      var e2 = kf2 * kf2 * (3 - 2 * kf2);
      camera.position.set(
        fly.p0.x + (fly.p1.x - fly.p0.x) * e2,
        fly.p0.y + (fly.p1.y - fly.p0.y) * e2,
        fly.p0.z + (fly.p1.z - fly.p0.z) * e2
      );
      var look = fly.l0.clone().lerp(fly.l1, e2);
      camera.lookAt(look);
      if (kf2 >= 1) fly = null;
      return;
    }
    if (zoomDive) {
      /* 줌인으로 그 자리 지하로 — 리그가 바라보는 지점까지 미끄러져 들어갑니다 */
      zoomDive.t += dt;
      var kk = Math.min(1, dt * 5.5);
      rig.distGoal = lerp(rig.distGoal, 0.4, kk);
      rig.x = lerp(rig.x, zoomDive.x, kk);
      rig.z = lerp(rig.z, zoomDive.z, kk);
      rig.pitch = lerp(rig.pitch, -1.2, kk);
    }
    if (!fp.on && craftOn()) { updateCraftCamera(dt); return; }
    if (fp.on) {
      if (fpOut > 0) {
        fpOut = Math.max(0, fpOut - dt);
        fpGoal.eye.y = Math.min(WY - 0.32, fpGoal.eye.y + dt * 2.8);
        fp.eye.y = fpGoal.eye.y;
        if (climbToSurface()) return;
      }
      /* ▲/▼ 버튼·Space/Shift 만 눌러도 상승·하강 (조이스틱과 별개) */
      var vLift = fpLift;
      if (keys[' '] || keys['pageup']) vLift += 1;
      if (keys['shift'] || keys['c'] || keys['pagedown']) vLift -= 1;
      if (vLift && fpOut <= 0) {
        fpGoal.eye.y = clamp(fpGoal.eye.y + vLift * 1.9 * dt, 0.26, WY - 0.30);
        fp.eye.y = fpGoal.eye.y;
      }
      /* 땅속 — 눈과 고개 모두 손에 딱 붙게(지연 없음). 거리만 부드럽게. */
      fp.yaw = fpGoal.yaw;
      fp.pitch = fpGoal.pitch;
      fp.eye.x = fpGoal.eye.x; fp.eye.y = fpGoal.eye.y; fp.eye.z = fpGoal.eye.z;
      fpDist += (fpDistGoal - fpDist) * Math.min(1, dt * 12);
      /* 같은 리그 카메라 — 행에 막히면 저절로 가까워져 1인칭이 됩니다.
         기체(굴착기)에 바짝 붙었을 때는 몸체를 숨겨 화면을 가리지 않게. */
      var usedD = placeAir(fp.eye, fp.yaw, fp.pitch, fpDist, dt);
      if (craftOn() && CRAFT.obj) {
        var co = CRAFT.obj();
        co.forceHide = usedD < 2.4;
        /* 카메라가 빛기둥 속에 들어가면 화면이 노랗게 덮입니다 — 이때는 끕니다 */
        co.beamOff = usedD < 2.6;
      }
      /* 앱·테스트가 보는 카메라 상태 */
      cam.theta = camGoal.theta = fp.yaw;
      cam.phi = camGoal.phi = Math.PI / 2 + fp.pitch;
      cam.dist = camGoal.dist = fpDist;
      cam.tx = camGoal.tx = fp.eye.x; cam.ty = camGoal.ty = fp.eye.y; cam.tz = camGoal.tz = fp.eye.z;
      camera.fov = cssH > cssW * 1.15 ? 70 : 66;
      camera.updateProjectionMatrix();      updateLantern();
      /* 위로 올라와 지표를 뚫고 나오면 저절로 지상 뷰로.
         (굴을 파서 생긴 국소적인 구멍에 낚여 나오지 않도록 실제 지반 높이와 견줍니다) */
      if (fpCool > 0) fpCool = Math.max(0, fpCool - dt);
      else {
        var surfNow = Math.max(surfaceAt(fp.eye.x, fp.eye.z), W.terrain.heightAt(fp.eye.x, fp.eye.z));
        if (fp.eye.y > surfNow + 0.32) exitUnder(false);
      }
      return;
    }
    /* ── 지표 — 내 자리를 중심으로 도는 숄더 프리캠 ─────────── */
    if (follow) {
      rig.x = clamp(follow.wx, 0.5, WX - 0.5);
      rig.z = clamp(follow.wz, 0.5, WZ - 0.5);
    }
    if (sliceOn) {
      /* 돌려 보면 단면도 함께 돌아섭니다 — 45°를 넘으면 옆면으로 다시 자름 */
      var ax = camAxis();
      if (ax.axis !== sliceAxis || ax.sign !== sliceSign) sliceSetup(true);
      var k0 = Math.min(1, dt * 16);
      cam.theta += (camGoal.theta - cam.theta) * k0;
      cam.phi += (camGoal.phi - cam.phi) * k0;
      cam.dist += (camGoal.dist - cam.dist) * Math.min(1, dt * 14);
      cam.tx += (camGoal.tx - cam.tx) * k0;
      cam.ty += (camGoal.ty - cam.ty) * k0;
      cam.tz += (camGoal.tz - cam.tz) * k0;
      var sp0 = Math.sin(cam.phi), cp0 = Math.cos(cam.phi);
      camera.position.set(
        cam.tx + Math.sin(cam.theta) * sp0 * cam.dist,
        cam.ty + cp0 * cam.dist + 1.2,
        cam.tz + Math.cos(cam.theta) * sp0 * cam.dist
      );
      camera.position.x = clamp(camera.position.x, 0.35, WX - 0.35);
      camera.position.z = clamp(camera.position.z, 0.35, WZ - 0.35);
      camera.position.y = Math.min(camera.position.y, WY + 8);
      camera.lookAt(cam.tx, cam.ty, cam.tz);
      return;
    }
    /* 세로(점프·비행·하강)와 바닥 붙기 */
    rigVertical(dt);
    /* 줌인 다이브가 끝났으면 그 자리에서 지하로 */
    if (zoomDive && Math.min(1, zoomDive.t / zoomDive.dur) >= 1) {
      var zd = zoomDive;
      zoomDive = null;
      var eyD = clamp(zd.sy - 2.0, 0.8, WY - 0.8);
      ensureEntrySpace(zd.x, eyD, zd.z);
      enterUnder(zd.x, eyD, zd.z, zd.yaw, clamp(zd.pitch, -0.55, 0.15));
      return;
    }
    /* 거리만 부드럽게 — 시선·위치는 손에 딱 붙습니다 */
    rig.dist += (rig.distGoal - rig.dist) * Math.min(1, dt * 14);
    if (Math.abs(rig.distGoal - rig.dist) < 0.004) rig.dist = rig.distGoal;
    placeRigCamera(rig, rig.yaw, rig.pitch, rig.dist, true, dt);
    var wantFov = cssH > cssW * 1.15 ? 46 : 38;
    if (camera.fov !== wantFov) { camera.fov = wantFov; camera.updateProjectionMatrix(); }
    /* 앱·테스트가 보는 카메라 상태 — 리그를 그대로 비춥니다 */
    cam.theta = camGoal.theta = rig.yaw;
    cam.phi = camGoal.phi = Math.PI / 2 + rig.pitch;
    cam.dist = camGoal.dist = rig.dist;
    cam.tx = camGoal.tx = rig.x;
    cam.ty = camGoal.ty = rig.y;
    cam.tz = camGoal.tz = rig.z;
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
        /* 너무 얕은 굴(지표 바로 밑)이면 2.1m 깊이로 내려서 들어갑니다 —
           카메라가 흙 밖(지표 너머 하늘·풀)에 걸치지 않게. */
        var sy3 = surfaceAt(pose.x, pose.z);
        var ey3 = pose.y;
        if (sy3 - ey3 < 2.1) {
          ey3 = Math.max(0.9, sy3 - 2.1);
          ensureEntrySpace(pose.x, ey3, pose.z);
        }
        enterUnder(pose.x, ey3, pose.z, pose.yaw, pitch);
      });
      if (hooks.onLayer) hooks.onLayer('under');
      return true;
    }
    if (fp.on) exitUnder(false);
    if (craftOn()) stopCraft();
    if (name === 'all') { sliceOff(); fitAll(); return true; }
    sliceOff();
    /* 「지표」는 그 자리에서 일어서는 것 — 위치는 그대로, 시선과 거리만 지표 기본값으로 */
    if (rig.y < 0.5 || rig.y > WY) rig.y = rigFloor(rig.x, rig.z);
    var portrait1 = cssH > cssW * 1.15;
    rig.distGoal = portrait1 ? 15 : 16;
    rig.yaw = 0.72;
    rig.pitch = portrait1 ? -0.62 : -0.46;
    if (hooks.onLayer) hooks.onLayer(name);
    return true;
  }
  function fitAll() {
    follow = null;
    if (fp.on) exitUnder(true);
    if (craftOn()) stopCraft();
    sliceOff();
    rig.x = WX / 2; rig.z = WZ / 2;
    rig.y = rigFloor(rig.x, rig.z);
    var portrait = cssH > cssW * 1.15;
    rig.distGoal = portrait ? Math.max(WX, WZ) * 1.5 : Math.max(WX, WZ) * 1.12;
    rig.pitch = -0.62;
    rig.yaw = 0.72;
    if (hooks.onLayer) hooks.onLayer('all');
  }
  function layerOf() {
    if (fp.on) return 'under';
    if (follow) return 'follow';
    if (rig.dist > Math.max(WX, WZ) * 1.35) return 'all';
    if (rig.pitch > 0.42) return 'sky';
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
    /* 머리 위 4m 안에 흙이 덮여 있는지 — 굴방이라 바로 위가 빈 칸이어도 흙 천장이 있으면 땅속입니다 */
    var roof = 0;
    for (var k = 1; k <= 8; k++) { if (T.solid(cx, cy + k, cz)) roof++; }
    return {
      on: !!fp.on, eye: { x: e.x, y: e.y, z: e.z }, yaw: fp.yaw, pitch: fp.pitch,
      cell: { x: cx, y: cy, z: cz }, solid: T.solid(cx, cy, cz), free: fpFree(e.x, e.y, e.z),
      room: W.terrain.rooms ? W.terrain.rooms.length : 0,
      above: +(surfaceAt(e.x, e.z) - e.y).toFixed(2), roof: roof,
      surface: +surfaceAt(e.x, e.z).toFixed(2), mix: +underMix.toFixed(2),
      bounds: { x: [+(e.x).toFixed(2), 0.42, +(WX - 0.42).toFixed(2)], y: [+(e.y).toFixed(2), 0.26, +(WY - 0.30).toFixed(2)] }
    };
  }
  /* 옛 회전/이동 토글 API — 이제 토글 없이 늘 회전이라 자리만 남겨 둡니다 */
  function setGesture() { return 'rotate'; }
  function getGesture() { return 'rotate'; }
  function setFollow(c) { follow = c || null; if (c) { rig.distGoal = 6.5; } return !!follow; }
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
      [T.decorBlade, T.decorFern, T.decorPeb, T.decorFlower, T.decorMush]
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
    window.addEventListener('blur', function () { keys = {}; rigLift = 0; fpLift = 0; actRelease(); mouseToolPid = null; clearTouches(); });
    /* 화면 밖에서 손을 떼거나 앱이 백그라운드로 가면 캔버스가 업을 못 받습니다.
       남은 포인터가 다음 한 손가락과 묶여 ‘유령 핀치 줌’이 되던 원인이라 여기서 지웁니다. */
    var prunePtr = function (e) {
      if (!e || e.target === canvas) return;      /* 캔버스 손가락은 onUp 이 처리합니다 */
      if (e.pointerId != null) dropTouch(e.pointerId);
      if (!Object.keys(touches).length) { pinchState = null; multiTouch = false; }
    };
    window.addEventListener('pointerup', prunePtr, true);
    window.addEventListener('pointercancel', prunePtr, true);
    document.addEventListener('visibilitychange', function () { if (document.hidden) clearTouches(); });
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', function () { setTimeout(resize, 120); setTimeout(resize, 420); });
    bindJoystick();
    bindUnderPad();
    bindActPad();
  }

  /* ── 땅속 버튼 ───────────────────────────────────────
     언제든 한 번에 땅속으로 들어가고, 땅속에서는 한 번에 지표로 나오는 버튼.
     땅속에서는 상승·하강 버튼도 함께 보입니다. */
  function underLabel() {
    var en = (document.documentElement.lang || 'ko').indexOf('en') === 0;
    if (fp.on) return en ? 'Back to surface' : '지표로 나가기';
    return en ? 'Enter the soil' : '땅속 들어가기';
  }
  var padEl = null, padBtn = null, liftEl = null, craftBtn = null;
  function craftLabel() {
    var en = (document.documentElement.lang || 'ko').indexOf('en') === 0;
    var on = CRAFT && CRAFT.state().on;
    if (on) return en ? 'Land the craft' : '탐사정 내리기';
    return en ? 'Survey craft' : '탐사정';
  }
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
    lift.className = 'w3-lift-inner';
    [['1', '▲'], ['-1', '▼']].forEach(function (pair) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'w3-liftbtn';
      b.setAttribute('data-lift', pair[0]);
      b.setAttribute('aria-label', pair[0] === '1' ? '상승 / up' : '하강 / down');
      b.textContent = pair[1];
      var set = function (v) {
        return function (ev) {
          ev.preventDefault(); ev.stopPropagation();
          fpLift = v; rigLift = v;
          if (v > 0) { liftHold = 0; rigJump(); }
          if (v < 0) diveHold = 0;
        };
      };
      b.addEventListener('pointerdown', set(parseInt(pair[0], 10)), { passive: false });
      b.addEventListener('pointerup', set(0), { passive: false });
      b.addEventListener('pointercancel', set(0), { passive: false });
      b.addEventListener('pointerleave', set(0), { passive: false });
      lift.appendChild(b);
    });
    pad.appendChild(btn);
    /* 상승·하강은 따로 화면 오른쪽에 — 왼손 조이스틱과 손가락이 겹치지 않게 */
    var liftWrap = document.createElement('div');
    liftWrap.className = 'w3-lift';
    liftWrap.appendChild(lift);
    /* 탐사정 — 생태계 속으로 직접 들어가 보는 탐험 모드 */
    var cb = document.createElement('button');
    cb.type = 'button';
    cb.className = 'w3-craftbtn';
    cb.innerHTML = '<span class="w3-craftico" aria-hidden="true">🛩</span><span class="w3-craftlabel"></span>';
    cb.addEventListener('click', function (e) {
      e.preventDefault(); e.stopPropagation();
      if (hooks.onCraftToggle) hooks.onCraftToggle();
    });
    pad.appendChild(cb);
    craftBtn = cb;
    host.appendChild(pad);
    host.appendChild(liftWrap);
    padEl = pad; padBtn = btn; liftEl = liftWrap;
    syncUnderPad();
  }
  function syncUnderPad() {
    if (!padEl) return;
    padEl.classList.toggle('is-under', !!fp.on);
    var onCraft = !!(CRAFT && CRAFT.state().on);
    if (document.body) {
      document.body.classList.toggle('is-craft', onCraft);
      document.body.classList.toggle('is-under', !!fp.on);
    }
    var lb = padBtn.querySelector('.w3-underlabel');
    if (lb) lb.textContent = underLabel();
    padBtn.setAttribute('aria-pressed', fp.on ? 'true' : 'false');
    /* ▲▼ 는 지표에서도 늘 보입니다 — 지표는 점프, 공중·수중·지하에서는 상승·하강 */
    if (liftEl) liftEl.style.display = '';
    if (craftBtn) {
      var cl = craftBtn.querySelector('.w3-craftlabel');
      if (cl) cl.textContent = craftLabel();
      craftBtn.classList.toggle('is-on', !!(CRAFT && CRAFT.state().on));
    }
    syncAct();
  }

  /* ── 오른쪽 엄지 — [사용/파기] 큰 버튼 + ▲▼ ───────────
     짧게 탭 = 한 번, 꾹 누르면 연속(파기·메우기·물 뿌리기).
     버튼의 그림과 이름은 지금 고른 도구를 그대로 따라갑니다. */
  var actPad = null, actMain = null, actDown = false, actHoldT = null, actRepT = null;
  var REPEAT_TOOLS = { dig: 1, fill: 1, water: 1, spray: 1, light: 1 };
  function actOnce() {
    if (!W || !W.terrain) return;
    if (CRAFT && CRAFT.state().on) return;     /* 탐사정 조종 중에는 도구가 없습니다 */
    /* 조준 보정으로 잡힌 대상이 있으면 그 대상에 정확히 — [사용] 한 번에 들어갑니다 */
    if (tool === 'pet' && aimTarget && interactObject(aimObject())) return;
    applyTool(cssW * 0.5, cssH * 0.5, false, true);
  }
  function actPress() {
    if (actDown) return;
    actDown = true;
    actOnce();
    if (!REPEAT_TOOLS[tool]) return;
    actHoldT = setTimeout(function () {
      actRepT = setInterval(actOnce, 140);
    }, 300);
  }
  function actRelease() {
    actDown = false;
    if (actHoldT) clearTimeout(actHoldT);
    if (actRepT) clearInterval(actRepT);
    actHoldT = null; actRepT = null;
  }
  function bindActPad() {
    if (actPad) return;
    var host = canvas.parentNode || document.body;
    var wrap = document.createElement('div');
    wrap.className = 'w3-actpad';
    if (liftEl && liftEl.parentNode) liftEl.parentNode.removeChild(liftEl);
    if (liftEl) wrap.appendChild(liftEl);
    var main = document.createElement('button');
    main.type = 'button';
    main.className = 'w3-actmain';
    main.innerHTML = '<span class="w3-actico" aria-hidden="true"><svg viewBox="0 0 24 24"><use href="#i-shovel"/></svg></span>' +
      '<b class="w3-actlbl">사용</b>';
    main.addEventListener('pointerdown', function (e) {
      e.preventDefault(); e.stopPropagation();
      main.classList.add('is-down');
      try { main.setPointerCapture && main.setPointerCapture(e.pointerId); } catch (err) {}
      actPress();
    }, { passive: false });
    var end = function (e) {
      e.preventDefault(); e.stopPropagation();
      main.classList.remove('is-down');
      actRelease();
    };
    main.addEventListener('pointerup', end, { passive: false });
    main.addEventListener('pointercancel', end, { passive: false });
    main.addEventListener('lostpointercapture', function () { main.classList.remove('is-down'); actRelease(); });
    wrap.appendChild(main);
    host.appendChild(wrap);
    actPad = wrap; actMain = main;
    /* 조준선 — 화면 한가운데 ＋ */
    if (!document.querySelector('.w3-xhair')) {
      var xh = document.createElement('div');
      xh.className = 'w3-xhair';
      xh.setAttribute('aria-hidden', 'true');
      xh.innerHTML = '<i></i><i></i><i></i><i></i>';
      host.appendChild(xh);
    }
    xhairEl = document.querySelector('.w3-xhair');
    syncAct();
  }
  /* 지금 고른 도구를 버튼에 그대로 반영합니다(언어가 바뀌어도 자동) */
  function syncAct() {
    if (!actMain) return;
    var on = !!(CRAFT && CRAFT.state().on);
    actMain.style.display = on ? 'none' : '';
    var btn = document.querySelector('#toolbar .tool.is-on');
    if (!btn) return;
    var src = btn.querySelector('svg use');
    var dst = actMain.querySelector('svg use');
    if (src && dst) dst.setAttribute('href', src.getAttribute('href'));
    var sp = btn.querySelector('span');
    var lbl = actMain.querySelector('.w3-actlbl');
    if (sp && lbl) lbl.textContent = sp.textContent;
    actMain.setAttribute('aria-label', actLabel());
  }
  function actLabel() {
    var en = (document.documentElement.lang || 'ko').indexOf('en') === 0;
    var map = { dig: ['파기', 'Dig'], fill: ['메우기', 'Fill'], water: ['물', 'Water'],
      plant: ['심기', 'Plant'], food: ['먹이', 'Feed'], light: ['손전등', 'Light'],
      pet: ['쓰다듬기', 'Pet'], spray: ['뿌리기', 'Spray'] };
    var m = map[tool] || map.pet;
    return en ? m[1] : m[0];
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
      lookVel.x = 0; lookVel.y = 0;      /* 조이스틱을 잡으면 남아 있던 시점 관성은 멈춥니다 */
      joy.id = e.pointerId;
      joy.on = true;
      el.classList.add('is-on');
      try { el.setPointerCapture && el.setPointerCapture(e.pointerId); } catch (err) {}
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
    if (craftOn() && !fp.on) return;      /* 탐사정은 직접 조종합니다 */
    var mag = Math.hypot(joy.x, joy.y);
    if (mag < 0.08) return;               /* 데드존은 작게 — 살짝만 밀어도 바로 걷습니다 */
    var k = Math.min(1, (mag - 0.08) / 0.92);
    var fwd = -joy.y, strafe = joy.x;
    if (fp.on) {
      var sp = 2.9 * k * dt;
      fpWalk(fwd * sp, strafe * sp, fpLift * 2.4 * k * dt);
    } else {
      var sp2 = walkSpeed() * k * dt;
      orbitWalk(fwd * sp2, strafe * sp2);
    }
    follow = null;
  }

  function localPos(e) {
    var r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  /* ── 시점 조작 (오픈월드 표준) ─────────────────────────
     · 왼손 조이스틱  = 카메라 기준 이동 (지상 평행 / 굴·굴착기는 바라보는 방향)
     · 오른손 드래그  = 시점 회전 (좌우 요 + 상하 피치), 놓으면 관성으로 부드럽게 마무리
     · 두 손가락 핀치 = 거리 비례 줌 (계속 당기면 지하 진입, 밀면 지표 복귀)
     포인터는 pointerId 별로 나누어 조이스틱·시점·핀치가 서로 겹치지 않습니다. */
  var lookVel = { x: 0, y: 0 };          // 놓은 뒤 남는 회전 관성 (rad/s)
  var lookHold = 0;                      // 이번 프레임에도 손가락이 시점을 잡고 있는지
  var lookSpd = 0;                       // 스무딩된 손가락 속도(px/s) — 감도 곡선의 입력
  var lookK = 1;                          // 지금 적용된 감도 배율 (0.44 미세 ~ 1.0 기본)
  var lookPeakK = 0;                      // 이번 드래그에서 가장 높았던 배율 (계측용)
  var lookFresh = false;                  // 이번 드래그의 첫 이동인지
  var lastLookT = 0;
  var pinchClose = 0;                    // 이번 핀치에서 오므린 누적량(지하에서 떠오르기)
  var fpDist = 0, fpDistGoal = 0;        // 땅속 카메라 거리 (0 = 1인칭)
  var craftDist = 2.0, craftDistGoal = 2.0; // 탐사정 카메라 거리

  /* ── 카메라 거리 — 핀치·휠이 같은 함수를 부릅니다 ─────────────
     지표·지하·공중·물속·탐사정 모두 1인칭(0) ↔ 숄더 ↔ 전체 조감.
     이벤트 빈도에 상관없이 ‘초당 400%’ 를 넘지 않게 속도를 제한합니다 —
     손가락이 빠르게 움직여도 화면이 갑자기 빨려 들어가지 않습니다. */
  var lastZoomT = 0;
  function applyZoom(k) {
    var znow = performance.now();
    var zdt = lastZoomT ? clamp((znow - lastZoomT) / 1000, 0.004, 0.25) : 0.05;
    var maxStep = clamp(1 + 4.0 * zdt, 1.02, 1.7);
    lastZoomT = znow;
    k = clamp(k, 1 / maxStep, maxStep);
    if (fp.on) {
      /* 땅속 — 굴에 막히면 저절로 가까워지고, 트인 방에서는 뒤로 물러섭니다 */
      var n0 = Math.max(fpDistGoal, 0.62) * k;
      if (n0 < 0.62) n0 = (k < 1 ? 0 : 0.62);   /* 한 번 더 당기면 1인칭 */
      fpDistGoal = clamp(n0, 0, DIST_MAX);
      return;
    }
    if (craftOn()) { craftDistGoal = clamp(craftDistGoal * k, 0, 7.5); return; }
    var d = rig.distGoal;
    /* 0.62 아래로는 배율만으로는 영영 0 에 닿지 않습니다(밑수 고정) —
       한 번 더 당기면 1인칭(0)으로 딱 붙습니다. */
    var base = Math.max(d, 0.62);
    var next = base * k;
    if (next < 0.62) next = (k < 1 ? 0 : 0.62);
    rig.distGoal = clamp(next, 0, DIST_MAX);
  }

  function zoomGoal() {
    return fp.on ? fpDistGoal : (craftOn() ? craftDistGoal : rig.distGoal);
  }
  /* 1인칭(0)으로 딱 붙이기 — 끝까지 오므렸을 때만 */
  function zoomSnap0() {
    if (fp.on) { fpDistGoal = 0; return; }
    if (craftOn()) { craftDistGoal = 0; return; }
    rig.distGoal = 0;
  }

  function lookSens() {
    /* 화면 한 땀당 각도 — 손끌에 딱 붙는 감도(관성 없음).
       보행·굴·탐사정이 같은 감도여야 모드를 오갈 때 손맛이 바뀌지 않습니다. */
    return { x: 0.0058, y: 0.0052 };
  }
  /* 손가락 속도에 따른 감도 곡선.
     · 천천히 밀 때(≤60px/s)  0.44배 — 1px 에 약 0.0026rad, 작은 생물에 미세 조준
     · 빠르게 스와이프(≥500px/s) 1.0배 — 한 번에 크게 돌아보기
     · 그 사이는 smoothstep 으로 부드럽게 이어져, 조금씩 밀다가 빨라져도 손맛이 튀지 않습니다. */
  function lookCurve(spd) {
    /* 60px/s 아래는 0.44배(1px≈0.0026rad) — 1px 씩 밀어 미세 조준.
       500px/s 위는 1.0배 — 손끝을 따라 크게 돕니다. 그 사이는 smoothstep. */
    var t = clamp((spd - 60) / 440, 0, 1);
    return 0.44 + 0.56 * (t * t * (3 - 2 * t));
  }
  function applyLook(dx, dy, dt) {
    var s = lookSens();
    /* 손가락 이동 속도로 감도를 정합니다 — 속도는 빨리 올라가고 천천히 내려갑니다.
       (미세 조정 중 손이 살짝 튀어도 감도가 널뛰지 않게) */
    /* 속도는 최대 50ms 간격으로 봅니다 — 프레임이 밀려 이벤트가 0.2초씩 띄엄띄엄 와도
       손끌을 '느린 미세 조정'으로 오해해 감도를 떨어뜨리지 않게. */
    var spd = Math.hypot(dx, dy) / clamp(dt, 0.004, 0.05);
    /* 드래그 첫 땀은 속도를 그대로 받습니다 — 0 에서 올라오느라 첫 스와이프가 무뎌지지 않게 */
    if (lookFresh) { lookSpd = spd; lookFresh = false; }
    else if (spd > lookSpd) lookSpd += (spd - lookSpd) * 0.65;
    else lookSpd += (spd - lookSpd) * Math.min(1, dt * 9);
    lookK = lookCurve(lookSpd);
    if (lookK > lookPeakK) lookPeakK = lookK;
    /* 마우스는 화면이 넓어 같은 감도가 더 빠르게 느껴집니다 — 살짝 줄입니다 */
    var mul = (pointer.type === 'mouse' ? 0.62 : 1) * lookK;
    var ax = -dx * s.x * mul, ay = -dy * s.y * mul;
    if (fp.on) { fpGoal.yaw += ax; fpGoal.pitch = clamp(fpGoal.pitch + ay, -PITCH_MAX, PITCH_MAX); }
    else if (craftOn()) CRAFT.turn(ax, ay);
    else if (sliceOn) {
      camGoal.theta += ax;
      camGoal.phi = clamp(camGoal.phi + ay, 0.12, 3.02);
      clampCam();
    } else {
      rig.yaw += ax;
      rig.pitch = clamp(rig.pitch + ay, -PITCH_MAX, PITCH_MAX);
    }
    follow = null;
    lookHold = 1;
    lastLookT = performance.now();
  }
  /* 놓은 뒤 관성 없음 — 손을 떼면 그 자리에 바로 섭니다 */
  function lookInertia(dt) {
    if (!lookHold) lookSpd *= Math.max(0, 1 - dt * 7);
    lookHold = 0;
    lookVel.x = 0; lookVel.y = 0;
  }

  function startPinch(a, b) {
    var ta = touches[a], tb = touches[b];
    if (!ta || !tb) return false;
    var d0 = Math.hypot(ta.x - tb.x, ta.y - tb.y);
    /* 두 손가락이 붙어 있으면 핀치가 아닙니다 — 손가락 하나가 살짝 스친 것으로 봅니다. */
    if (d0 < 36) return false;
    pinchState = {
      a: a, b: b,
      d0: d0, armD: d0, base: d0, d: d0, z0: 0,
      armed: false,
      theta: Math.atan2(tb.y - ta.y, tb.x - ta.x),
      cx: (ta.x + tb.x) / 2, cy: (ta.y + tb.y) / 2
    };
    pinchClose = 0;
    lookVel.x = 0; lookVel.y = 0;
    pointer.dragging = false;
    multiTouch = true;
    return true;
  }

  /* 손가락 하나가 남지 않도록 — 업 이벤트를 못 받은 포인터를 지웁니다.
     (남은 포인터가 다음 한 손가락과 묶이면 ‘갑자기 핀치 줌’이 됩니다) */
  var TOUCH_STALE_MS = 4000;
  function dropTouch(pid) {
    if (!touches[pid]) return false;
    delete touches[pid];
    return true;
  }
  function clearTouches() {
    touches = {};
    pinchState = null;
    multiTouch = false;
    pointer.down = false; pointer.dragging = false; pointer.moved = 0;
    mouseToolPid = null;
  }

  function onDown(e) {
    try { canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId); } catch (err) {}
    var p = localPos(e);
    pointer.type = e.pointerType || pointer.type;
    /* 오래 남아 있던 포인터(업을 못 받은 것)는 버립니다 */
    var now0 = performance.now();
    Object.keys(touches).forEach(function (id) {
      if (now0 - (touches[id].t || 0) > TOUCH_STALE_MS) delete touches[id];
    });
    touches[e.pointerId] = { x: p.x, y: p.y, sx: p.x, sy: p.y, t: now0, type: e.pointerType, kind: null, applied: false };
    var ids = Object.keys(touches);
    if (ids.length === 2 && startPinch(ids[0], ids[1])) return;
    if (ids.length > 2) { pinchState = null; return; }
    pointer.down = true; pointer.moved = 0; pointer.x = p.x; pointer.y = p.y; pointer.last = performance.now();
    lookPeakK = 0; lookFresh = true;
    if (hooks.onGesture) hooks.onGesture();
    /* 컴퓨터 마우스 — 클릭은 그 자리에 도구, 끌면 시점 회전.
       누른 순간 바로 도구를 쓰면 시점을 돌릴 때마다 삽이 한 번씩 들어가므로,
       끌지 않고 잠시(0.26초) 가만히 있었을 때만 도구를 시작합니다(꾹 누르면 연속).
       판단은 매 프레임 한 번씩 합니다 — 타이머는 밀린 입력보다 먼저 터질 수 있습니다. */
    if (e.pointerType === 'mouse' && e.button === 0 && !(CRAFT && CRAFT.state().on)) {
      touches[e.pointerId].kind = 'tool';
      touches[e.pointerId].applied = false;
      mouseToolPid = e.pointerId;
      mouseToolT0 = performance.now();
    }
  }

  /* 마우스 클릭-도구 판별 — 프레임마다 한 번, 끌지 않았을 때만 도구를 시작합니다 */
  function mouseToolStep() {
    if (mouseToolPid == null) return;
    var t = touches[mouseToolPid];
    if (!t || t.kind !== 'tool' || t.applied) { mouseToolPid = null; return; }
    if (pointer.moved >= 8) { mouseToolPid = null; return; }
    if (performance.now() - mouseToolT0 < 260) return;
    mouseToolPid = null;
    t.applied = true;
    actPress();
  }

  function onMove(e) {
    pointer.inited = true;
    var p = localPos(e);
    var t = touches[e.pointerId];
    if (!t) { pointer.x = p.x; pointer.y = p.y; return; }
    var dx = p.x - t.x, dy = p.y - t.y;
    var now = performance.now();
    var dts = Math.max(0.001, (now - (t.lastT || (now - 16))) / 1000);
    t.lastT = now;
    t.x = p.x; t.y = p.y; t.t = now;
    pointer.moved += Math.abs(dx) + Math.abs(dy);

    var pid = String(e.pointerId);
    if (pinchState && (pid === pinchState.a || pid === pinchState.b)) {
      /* 두 손가락 — 벌리면 확대, 오므리면 축소. 비틀기는 쓰지 않습니다(시점은 한 손가락만). */
      var ta = touches[pinchState.a], tb = touches[pinchState.b];
      if (!ta || !tb) { pinchState = null; return; }
      var nd = Math.hypot(ta.x - tb.x, ta.y - tb.y);
      if (!pinchState.armed) {
        /* 데드존 — 두 손가락 사이가 24px 넘게 벌어지거나 좁혀져야 비로소 줌이 시작됩니다.
           (한 손가락으로 돌리다 두 번째 손가락이 살짝 닿아도 줌이 튀지 않게) */
        if (Math.abs(nd - pinchState.d0) > 24 && nd > 8) {
          pinchState.armed = true;
          pinchState.armD = Math.max(24, nd);
          pinchState.z0 = zoomGoal();
        }
        pinchState.d = nd;
        return;
      }
      if (nd > 12) {
        /* 손가락 사이 거리에 ‘비례’해서 — 손을 멈추면 줌도 멈춥니다(누적·폭주 없음) */
        /* 두 손가락이 거의 붙어도 비율이 폭주하지 않게 24px 을 바닥으로 */
        var f = Math.max(24, pinchState.armD) / Math.max(24, nd);
        /* 1인칭에서 시작해도 벌리면 다시 멀어질 수 있게 — 0 은 0.62 로 봅니다 */
        var want = clamp(Math.max(0.62, pinchState.z0) * f, 0, DIST_MAX);
        var cur = zoomGoal();
        if (f < 0.98 && want <= 0.35 && cur <= 2.2) zoomSnap0();
        else if (Math.abs(want - cur) > 0.015) applyZoom(want / Math.max(0.35, cur));
      }
      pinchState.d = nd;
      return;
    }

    var kind = t.kind;
    if (kind === 'tool') {
      /* 8px 를 넘게 끌면 도구를 멈추고 시점 회전 — 오픈월드 표준.
         (마우스로 끌어 시점을 돌릴 때마다 도구가 한 번씩 눌리지 않게
           누른 뒤 140ms 동안 움직이지 않았을 때만 도구가 시작됩니다) */
      if (pointer.moved > 8) {
        if (mouseToolPid != null) mouseToolPid = null;
        if (kind !== 'look') { actRelease(); t.kind = 'look'; }
        applyLook(dx, dy, dts);
      }
    } else {
      applyLook(dx, dy, dts);
    }
    if (pointer.down) pointer.dragging = pointer.dragging || pointer.moved > 8;
  }

  function onUp(e) {
    var t = touches[e.pointerId];
    delete touches[e.pointerId];
    var ids = Object.keys(touches);
    if (pinchState) {
      if (ids.length < 2) pinchState = null;
      /* 핀치가 풀려도 남은 손가락이 새 기준에서 이어지도록 좌표를 다시 잡습니다 */
      ids.forEach(function (id) { var q = touches[id]; if (q) { q.sx = q.x; q.sy = q.y; } });
    }
    if (ids.length === 0) multiTouch = false;
    if (!t) return;
    mouseToolPid = null;
    if (t.kind === 'tool') actRelease();
    var p = localPos(e);
    /* 8px 미만의 짧은 탭 = 그 자리에 도구 사용 (끌었으면 시점 회전이었음).
       취소(pointercancel)는 탭이 아닙니다 — 엉뚝한 자리에 도구를 쓰지 않게. */
    var quick = !multiTouch && pointer.moved < 8 && e.type !== 'pointercancel';
    if (quick && !t.applied && e.button !== 2) useAt(p.x, p.y);
    pointer.down = false; pointer.dragging = false; pointer.moved = 0;
  }

  /* 탭 지점에 도구 — 생물·알·수확 버블은 도구와 상관없이 그 자리에서 바로 상호작용
     (작은 생물을 겨냥한 톡 탭이 땅파기로 새지 않게, 그리고 [사용]까지 누를 필요 없이).
     그 밖에는 그 자리에 지금 도구를 쓰고, 아무것도 없으면 조준선(＋) 자리에 씁니다. */
  function useAt(x, y) {
    if (CRAFT && CRAFT.state().on && CRAFT.state().view === 'fp') return;
    var o = null;
    try { o = pickObject(x, y); } catch (e) { o = null; }
    if (o && (o.type === 'creature' || o.type === 'egg' || o.type === 'orb')) {
      if (interactObject(o)) return;
    }
    if (o && o.type === 'plant' && tool === 'pet' && interactObject(o)) return;
    if (o) applyTool(x, y, false, true);
    else applyTool(cssW * 0.5, cssH * 0.5, false, true);
  }

  function onWheel(e) {
    e.preventDefault();
    if (zoomDive || fly) return;
    var dy = e.deltaY;
    if (e.deltaMode === 1) dy *= 16;
    else if (e.deltaMode === 2) dy *= 90;
    dy = clamp(dy, -240, 240);
    if (!dy) return;
    /* 휠 = 카메라 거리 (지표·지하·공중 모두). 위로 굴리면 가까이 붙습니다. */
    applyZoom(Math.exp(dy * 0.0009));
    follow = null;
  }

  function onKey(e) {
    if (e.target && /input|textarea/i.test(e.target.tagName)) return;
    var k = e.key.toLowerCase();
    keys[k] = e.type === 'keydown';
    if (k === ' ') {
      /* Space — 지표에서는 점프, 누르고 있으면 비행 상승(rigVertical 이 처리) */
      e.preventDefault();
      if (e.type === 'keydown' && !fp.on && !craftOn()) rigJump();
      return;
    }
    if (e.type === 'keydown' && k === 'e') {
      /* E — 조준선 지점에 도구 한 번 */
      actOnce();
      return;
    }
    if (e.type === 'keydown' && k === 'v') {
      if (CRAFT && CRAFT.state().on) {
        CRAFT.setView(null, W);
        craftCam.init = false;
        if (hooks.onCraft) hooks.onCraft(CRAFT.state());
      }
    }
    if (e.type === 'keydown' && k === 'g') {
      if (hooks.onCraftToggle) hooks.onCraftToggle();
    }
  }

  /* WASD·방향키 — 누르고 있는 동안 매 프레임 (같은 걷기 속도) */
  function keyPan(dt) {
    if (craftOn() && !fp.on) return;      /* 탐사정은 직접 조종합니다 */
    var f = 0, s2 = 0;
    if (keys['w'] || keys['arrowup']) f += 1;
    if (keys['s'] || keys['arrowdown']) f -= 1;
    if (keys['a'] || keys['arrowleft']) s2 -= 1;
    if (keys['d'] || keys['arrowright']) s2 += 1;
    if (!f && !s2) return;
    var k = f && s2 ? 0.7071 : 1;
    if (fp.on) {
      var sp = 2.9 * dt;
      fpWalk(f * sp * k, s2 * sp * k, 0);
    } else {
      var sp2 = walkSpeed() * dt;
      orbitWalk(f * sp2 * k, s2 * sp2 * k);
    }
    follow = null;
  }

  /* ── 도구 ───────────────────────────────────────────── */
  function setTool(t) { tool = t; if (t !== 'pet') mode = 'tool'; syncAct(); }
  function setMode(m) { mode = m; if (m === 'view') follow = null; return mode; }
  function getMode() { return mode; }

  function rayFrom(x, y) {
    var ndc = new THREE.Vector2((x / cssW) * 2 - 1, -(y / cssH) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    return raycaster.ray;
  }

  function terrainHit(x, y) {
    var ray = rayFrom(x, y);
    var o = ray.origin, d = ray.direction;
    if (!W || !W.terrain) return null;
    /* 1인칭은 눈이 표면 바로 위(흙 한 칸의 위쪽)에 있어 광선이 출발점에서 바로 흙을
       맞힙니다 — 그러면 링이 발밑(카메라 위치)에 붙어 버립니다. 출발 칸이 흙이면
       광선을 따라 공기층까지 살짝 빼서 그 너머의 표면을 겨냥합니다. */
    var T = W.terrain;
    var cx = Math.floor(o.x / CELL), cy = Math.floor(o.y / CELL), cz = Math.floor(o.z / CELL);
    if (T.solid(cx, cy, cz)) {
      for (var t = 0.12; t <= 1.25; t += 0.12) {
        var px = o.x + d.x * t, py = o.y + d.y * t, pz = o.z + d.z * t;
        if (!T.solid(Math.floor(px / CELL), Math.floor(py / CELL), Math.floor(pz / CELL))) {
          return T.raycast({ x: px, y: py, z: pz }, d, 90 - t);
        }
      }
    }
    return T.raycast(o, d, 90);
  }

  function pickObject(x, y) {
    var ndc = new THREE.Vector2((x / cssW) * 2 - 1, -(y / cssH) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    /* 생물 먼저 (단면 밖으로 잘려 나간 것은 빼고) */
    var objs = [];
    W.creatures.forEach(function (c) { if (c.group.visible !== false) objs.push(c.group); });
    W.plants.forEach(function (p) { if (p.group.visible !== false) objs.push(p.group); });
    var eggList = BREED ? BREED.eggs() : [];
    eggList.forEach(function (e) { if (e.mesh) objs.push(e.mesh); });
    var hits = raycaster.intersectObjects(objs, true);
    if (hits.length) {
      var o = hits[0].object;
      while (o && !o.userData._creature && !o.userData._plant && !o.userData._egg && o.parent) o = o.parent;
      if (o && o.userData._creature) return { type: 'creature', c: o.userData._creature };
      if (o && o.userData._plant) return { type: 'plant', p: o.userData._plant };
      if (o && o.userData._egg) return { type: 'egg', egg: o.userData._egg };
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
    /* 알 — 생물처럼 콕 집어 따뜻하게 할 수 있게 */
    for (var e2 = 0; e2 < eggList.length; e2++) {
      var eg = eggList[e2];
      if (!eg.mesh || eg.mesh.visible === false) continue;
      var ev = new THREE.Vector3(eg.x, (eg.body ? eg.body.y : eg.y) + 0.2, eg.z).project(camera);
      if (ev.z > 1) continue;
      var ex = (ev.x * 0.5 + 0.5) * cssW, ey2 = (-ev.y * 0.5 + 0.5) * cssH;
      if (Math.hypot(ex - x, ey2 - y) < 42) return { type: 'egg', egg: eg };
    }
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

  /* ── 도구 손맛 ───────────────────────────────────────── */
  function burstDirt(x, y, z, n, cols) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, sp = rand(0.25, 1.15);
      W.splash.spawn(x + rand(-0.09, 0.09), y + rand(-0.02, 0.12), z + rand(-0.09, 0.09),
        Math.cos(a) * sp, rand(0.7, 2.2), Math.sin(a) * sp,
        rand(0.35, 0.8), cols[i % cols.length], -9.8);
    }
  }
  function fallingSoil(x, y, z, n) {
    for (var i = 0; i < n; i++) {
      W.splash.spawn(x + rand(-0.28, 0.28), y + rand(0.5, 1.4), z + rand(-0.28, 0.28),
        rand(-0.12, 0.12), rand(-0.4, 0.2), rand(-0.12, 0.12),
        rand(0.4, 0.7), i % 3 ? 0x6b4c30 : 0x8a6a48, -7);
    }
  }
  function waterArc(tx, ty, tz) {
    var cp = camera.position;
    var dx = cp.x - tx, dz = cp.z - tz;
    var dl = Math.hypot(dx, dz) || 1;
    var ax = tx + dx / dl * 0.55, az = tz + dz / dl * 0.55, ay = ty + 1.05;
    for (var i = 0; i < 16; i++) {
      var t = i / 16;
      var x = ax + (tx - ax) * t, z = az + (tz - az) * t;
      var yy = ay + (ty - ay) * t + Math.sin(t * Math.PI) * 0.42;
      W.splash.spawn(x, yy, z, (tx - ax) * 0.25, -0.9, (tz - az) * 0.25, 0.3 + t * 0.22, i % 4 ? 0xcdeef7 : 0xeafaff, -5);
    }
    for (var k = 0; k < 10; k++) {
      var a = Math.random() * Math.PI * 2, sp = rand(0.2, 0.9);
      W.splash.spawn(tx + rand(-0.16, 0.16), ty + 0.05, tz + rand(-0.16, 0.16),
        Math.cos(a) * sp, rand(0.6, 1.5), Math.sin(a) * sp, rand(0.2, 0.45), 0xd8f4ff, -8);
    }
    W.ripple(tx, ty, tz);
  }
  function heartBurst(c) {
    var col = 0xffc4d4;
    for (var i = 0; i < 7; i++) {
      W.splash.spawn(c.wx + rand(-0.15, 0.15), c.wy + 0.35 + rand(0, 0.2), c.wz + rand(-0.12, 0.12),
        rand(-0.25, 0.25), rand(0.5, 1.1), rand(-0.25, 0.25), rand(0.5, 0.9), i % 3 ? col : 0xfff0b8, -1.2);
    }
  }

  /* 대상 하나에 ‘상호작용’ 한 번 — 쓰다듬기 · 알 데우기 · 이슬 줍기 · 식물 쓰기.
     [사용]·모바일 탭·조준 보정이 모두 이 한 곳을 거칩니다. */
  function interactObject(obj) {
    if (!obj) return false;
    if (obj.type === 'creature') {
      if (obj.c.hidden) { revealCreature(obj.c); return true; }
      heartBurst(obj.c);
      W.spark(obj.c.wx, obj.c.wy + 0.4, obj.c.wz, 4, 0xfff0c0);
      if (hooks.onCreature) hooks.onCreature(obj.c);
      return true;
    }
    if (obj.type === 'egg') {
      if (BREED) {
        var pr = BREED.warm(W, obj.egg);
        W.spark(obj.egg.x, (obj.egg.body ? obj.egg.body.y : obj.egg.y) + 0.24, obj.egg.z, 5, 0xfff0c0);
        if (hooks.onEggWarm) hooks.onEggWarm(obj.egg, pr);
      }
      return true;
    }
    if (obj.type === 'orb') { harvestOrb(obj.orb); return true; }
    if (obj.type === 'plant') { if (hooks.onPlantTap) hooks.onPlantTap(obj.p); return true; }
    return false;
  }

  function applyTool(x, y, down, tap) {
    if (tool === 'pet') {
      if (!tap) return;
      /* 십자선 한가운데를 누를 때는 조준 보정으로 잡힌 대상을 먼저 — 작은 생물도 정확히 */
      var obj = null;
      if (Math.abs(x - cssW * 0.5) < 2 && Math.abs(y - cssH * 0.5) < 2) obj = aimObject();
      if (!obj) obj = pickObject(x, y);
      if (interactObject(obj)) return;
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
        /* 파낸 절벽 — 위쪽 흙이 무너져 내릴 수 있게 표시 */
        PHYS.markLoose(W.terrain, h1.x, h1.z, 0.9);
        spawnDust(h1.x, h1.y, h1.z, 6, 0x8a6a48);
        burstDirt(h1.x, h1.y, h1.z, 16, [0x6b4c30, 0x8a6a48, 0x9a8360, 0x5a4028]);
        addRing(h1.x, h1.y + 0.02, h1.z);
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
      PHYS.markLoose(W.terrain, h2.x, h2.z, 0.8);
      spawnDust(h2.x, h2.y, h2.z, 5, 0x6d4f33);
      fallingSoil(h2.x, h2.y, h2.z, 12);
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
      waterArc(h3.x, h3.y, h3.z);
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
    var v = new THREE.Vector3(c.wx, c.wy + (c.group.userData.h || 0.55), c.wz).project(camera);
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
          /* heightAt 은 물높이까지 포함하므로, 물속은 거기서 깊이의 절반만큼 내려갑니다 */
          var y = W.terrain.heightAt(x, z) - d * 0.5;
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
  /* 지형이 바뀌면 등록된 장식·소품을 새 표면에 바로 다시 앉힙니다.
     발밑 흙이 파여 표면이 크게 낮아졌으면 좌표에 붙여 두지 않고
     실제로 중력을 받아 떨어뜨립니다(구덩이 바닥으로 뚝 떨어지거나
     경사를 굴러 내려갔다 안정). */
  function settleAll() {
    if (!W || !W.terrain) return;
    var dropped = 0;
    for (var i = 0; i < groundItems.length; i++) {
      var it = groundItems[i];
      if (!it || !it.obj) continue;
      if (it.body && !it.body.done) continue;        // 떨어지는 중 — 물리가 맡습니다
      var fit = it.fit || groundFit(it.obj);
      it.fit = fit;
      var foot = it.foot != null ? it.foot : Math.max(0.08, Math.min(0.62, Math.max(fit.w, fit.d) * 0.42));
      it.foot = foot;
      var bottom = it.obj.position.y + fit.bottom;
      var baseC = W.terrain.surfaceY(it.obj.position.x, it.obj.position.z);
      if (it.base == null) it.base = baseC;
      /* 발밀 지형이 실제로 크게 낮아졌을 때만 떨어뜨립니다(비탈에서 잘못 떨어지지 않게) */
      if (baseC < it.base - 0.30 && dropped < 6) {
        dropped++;
        beginDrop(it);
        continue;
      }
      placeOnGround(it.obj, it.obj.position.x, it.obj.position.z,
        { yaw: it.obj.rotation.y, foot: foot, sink: it.sink, n: 5, fit: fit });
      it.base = W.terrain.surfaceY(it.obj.position.x, it.obj.position.z);
      if (it.light) {
        it.light.position.set(it.obj.position.x, it.obj.position.y + 1.3, it.obj.position.z);
      }
      if (it.moss) it.moss.position.y = it.obj.position.y + it.mossLift;
    }
    refreshPerchSpots();
  }

  /* 소품이 발밑을 잃었을 때 — 아래로 떨어지는 몸체를 붙입니다 */
  function beginDrop(it) {
    if (!it || !it.obj || (it.body && !it.body.done)) return;
    var fit = it.fit || groundFit(it.obj);
    it.fit = fit;
    var x = it.obj.position.x, z = it.obj.position.z;
    var bottom = it.obj.position.y + fit.bottom;
    var body = PHYS.add(W, {
      kind: 'prop', mesh: it.obj, x: x, y: bottom, z: z, yOff: -fit.bottom,
      r: 0.02, rest: 0.10, density: 4, noRoll: true,
      footprint: it.foot || 0.16, friction: 0.9, sink: it.sink || 0.04,
      data: { prop: it, transient: false },
      onImpact: function (b, w2, force) {
        if (force > 0.9) w2.puff(b.x, b.y + 0.05, b.z, 4, 0x7a5f42);
      },
      onSettle: function (b) {
        var it2 = b.data.prop;
        if (!it2) return;
        b.mesh = null;
        it2.body = null;
        placeOnGround(it2.obj, b.x, b.z,
          { yaw: it2.obj.rotation.y, foot: it2.foot, sink: it2.sink, n: 6, fit: it2.fit });
        it2.base = W.terrain.surfaceY(it2.obj.position.x, it2.obj.position.z);
        if (it2.light) it2.light.position.set(it2.obj.position.x, it2.obj.position.y + 1.3, it2.obj.position.z);
        if (it2.moss) it2.moss.position.y = it2.obj.position.y + it2.mossLift;
        if (W.puff) W.puff(b.x, b.y + 0.06, b.z, 5, 0x8a6a48);
      }
    });
    if (body) { body.item = it; it.body = body; }
  }

  /* ── 지하 세계 — 동굴 안의 발광 수정・고대 뿌리・지하 샘 ──
     굴을 파고 들어가야만 보이는 자리에 놓습니다. 땅 위에서는 흙에
     가려 하나도 보이지 않고, 굴 안 불빛에만 모습을 드러냅니다. */
  var caveGroup = null, caveLights = [];
  function buildCaveDecor() {
    if (caveGroup) { scene3.remove(caveGroup); }
    caveGroup = new THREE.Group();
    scene3.add(caveGroup);
    caveLights = [];
    var T = W.terrain;
    var rooms = (T.rooms && T.rooms.length) ? T.rooms : [];
    if (!rooms.length) return;
    var CELLW = CELL;
    function floorAt(cx, cy, cz) {
      for (var y = Math.floor(cy); y > 0; y--) {
        if (T.solid(Math.floor(cx / CELLW), y, Math.floor(cz / CELLW))) return (y + 1) * CELLW;
      }
      return 0.2;
    }
    function ceilAt(cx, cy, cz) {
      for (var y = Math.ceil(cy); y < TL.NY; y++) {
        if (T.solid(Math.floor(cx / CELLW), y, Math.floor(cz / CELLW))) return y * CELLW;
      }
      return cy + 1;
    }
    var rnd = (function (a) { return function () { a = (a * 1664525 + 1013904223) % 4294967296; return a / 4294967296; }; })(7771);

    /* 1) 발광 수정 군락 — 첫 방 */
    var r0 = rooms[0];
    if (r0) {
      var bx = r0.x * CELLW, bz = r0.z * CELLW, fy = floorAt(bx, r0.y * CELLW, bz);
      var cCols = [0x7fe6ff, 0x9fd0ff, 0x8affd8, 0xb79cff];
      var nCr = 5 + Math.floor(rnd() * 3);
      for (var i = 0; i < nCr; i++) {
        var a = i / nCr * Math.PI * 2 + rnd() * 0.6;
        var rad = 0.35 + rnd() * 0.55;
        var hgt = 0.35 + rnd() * 0.75;
        var cCol = cCols[Math.floor(rnd() * cCols.length)];
        var geo = new THREE.ConeGeometry(0.075 + rnd() * 0.05, hgt, 5);
        var m = new THREE.MeshStandardMaterial({
          color: cCol, emissive: new THREE.Color(cCol), emissiveIntensity: 0.75,
          roughness: 0.22, metalness: 0.1, flatShading: true, transparent: true, opacity: 0.94
        });
        var cr = new THREE.Mesh(geo, m);
        cr.position.set(bx + Math.cos(a) * rad, fy + hgt * 0.42, bz + Math.sin(a) * rad);
        cr.rotation.z = (rnd() - 0.5) * 0.5;
        cr.rotation.x = (rnd() - 0.5) * 0.5;
        caveGroup.add(cr);
        /* 옆으로 누운 작은 결정 */
        if (rnd() < 0.6) {
          var g2 = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.24, 5), m);
          g2.position.set(bx + Math.cos(a + 1.4) * (rad + 0.2), fy + 0.06, bz + Math.sin(a + 1.4) * (rad + 0.2));
          g2.rotation.z = 1.25; g2.rotation.y = a;
          caveGroup.add(g2);
        }
      }
      var cl = new THREE.PointLight(0x8fe4ff, 1.6, 5.2, 1.8);
      cl.position.set(bx, fy + 0.7, bz);
      caveGroup.add(cl);
      caveLights.push(cl);
    }

    /* 2) 지하 샘 — 물이 고인 둥근 못과 물가 돌 */
    var r1 = rooms[rooms.length > 1 ? 1 : 0];
    if (r1) {
      var px = r1.x * CELLW, pz = r1.z * CELLW, py = floorAt(px, r1.y * CELLW, pz);
      var poolGeo = new THREE.CircleGeometry(1.15, 28);
      var pool = new THREE.Mesh(poolGeo, waterMat);
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(px, py + 0.10, pz);
      pool.renderOrder = 2;
      caveGroup.add(pool);
      for (var s2 = 0; s2 < 9; s2++) {
        var sa = s2 / 9 * Math.PI * 2;
        var st = new THREE.Mesh(new THREE.DodecahedronGeometry(0.11 + rnd() * 0.07, 0),
          new THREE.MeshStandardMaterial({ color: 0x6d6558, roughness: 0.95, flatShading: true }));
        st.position.set(px + Math.cos(sa) * 1.24, py + 0.07, pz + Math.sin(sa) * 1.24);
        st.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
        caveGroup.add(st);
      }
    }

    /* 3) 고대 나무뿌리 — 천장을 뚫고 내려온 굵은 뿌리 */
    var r2 = rooms[rooms.length > 1 ? 2 % rooms.length : 0];
    if (r2) {
      var rx = r2.x * CELLW, rz = r2.z * CELLW, ry = floorAt(rx, r2.y * CELLW, rz);
      var cyTop = ceilAt(rx, r2.y * CELLW, rz);
      for (var k = 0; k < 5; k++) {
        var ang = k / 5 * Math.PI * 2 + rnd();
        var off = 0.28 + rnd() * 0.5;
        var p0 = new THREE.Vector3(rx + Math.cos(ang) * off, cyTop + 0.05, rz + Math.sin(ang) * off);
        var p3 = new THREE.Vector3(p0.x + (rnd() - 0.5) * 0.35, ry + 0.02, p0.z + (rnd() - 0.5) * 0.35);
        var p1 = new THREE.Vector3(p0.x + (rnd() - 0.5) * 0.3, (p0.y + p3.y) * 0.62, p0.z + (rnd() - 0.5) * 0.3);
        var p2 = new THREE.Vector3(p3.x + (rnd() - 0.5) * 0.3, (p0.y + p3.y) * 0.32, p3.z + (rnd() - 0.5) * 0.3);
        var curve = new THREE.CatmullRomCurve3([p0, p1, p2, p3]);
        var tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.035 + rnd() * 0.03, 5, false),
          new THREE.MeshStandardMaterial({ color: 0x4a3320, roughness: 0.98 }));
        caveGroup.add(tube);
      }
    }

    /* 4) 종유석・석순 — 천장과 바닥의 뾰족한 돌 */
    for (var q = 0; q < 16; q++) {
      var rm = rooms[Math.floor(rnd() * rooms.length)];
      var qx = rm.x * CELLW + (rnd() - 0.5) * 2.0;
      var qz = rm.z * CELLW + (rnd() - 0.5) * 2.0;
      var up = rnd() < 0.5;
      var qy = up ? ceilAt(qx, rm.y * CELLW, qz) : floorAt(qx, rm.y * CELLW, qz);
      var hh = 0.12 + rnd() * 0.34;
      var cone = new THREE.Mesh(new THREE.ConeGeometry(0.05 + rnd() * 0.04, hh, 5),
        new THREE.MeshStandardMaterial({ color: 0x8a7a64, roughness: 0.9, flatShading: true }));
      cone.position.set(qx, up ? qy - hh * 0.5 : qy + hh * 0.5, qz);
      if (up) cone.rotation.z = Math.PI;
      caveGroup.add(cone);
    }
  }

  /* ── 디오라마 장식 (바위·유목·버섯·등불) ──────────────── */
  var decorGroup = null, lanternLight = null, glowMats = [], decorMeshes = [], decorLeafGeo = null, decorRockGeo = null;
  /* 접지 그림자 — 바위·나무·유목 밑에 까는 부드러운 그늘.
     물체가 땅에서 떠 보이지 않게 붙여 주는 가장 싼 방법입니다. */
  var contactTex = null;
  function contactShadowTexture() {
    if (contactTex) return contactTex;
    var S = 128, cv = document.createElement('canvas');
    cv.width = cv.height = S;
    var c = cv.getContext('2d');
    var grd = c.createRadialGradient(S / 2, S / 2, 2, S / 2, S / 2, S / 2 - 2);
    grd.addColorStop(0, 'rgba(0,0,0,0.62)');
    grd.addColorStop(0.45, 'rgba(0,0,0,0.30)');
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = grd;
    c.fillRect(0, 0, S, S);
    contactTex = new THREE.CanvasTexture(cv);
    return contactTex;
  }
  function addContactShadow(x, z, r, op) {
    var g = new THREE.PlaneGeometry(r * 2, r * 2);
    var m = new THREE.MeshBasicMaterial({
      map: contactShadowTexture(), transparent: true, depthWrite: false,
      opacity: op == null ? 0.55 : op, color: 0x1a1408, fog: true
    });
    var mesh = new THREE.Mesh(g, m);
    mesh.rotation.x = -Math.PI / 2;
    var y = W.terrain.surfaceY(x, z);
    mesh.position.set(x, y + 0.02, z);
    mesh.renderOrder = 1;
    scene3.add(mesh);
    decorMeshes.push(mesh);
    return mesh;
  }
  function scatterDecor() {
    decorMeshes.forEach(function (o) { scene3.remove(o); });
    decorMeshes.length = 0;
    glowMats = [];
    groundItems = [];
    /* 바위 — 정점을 밀어 만든 둥근 덩어리 네 가지를 돌려 씁니다 (각진 정다면체 티 제거) */
    if (!decorRockGeo) {
      decorRockGeo = [];
      for (var rg = 0; rg < 4; rg++) {
        var rg2 = new THREE.IcosahedronGeometry(1, 2);
        var rp = rg2.attributes.position;
        for (var rv = 0; rv < rp.count; rv++) {
          var rx2 = rp.getX(rv), ry2 = rp.getY(rv), rz3 = rp.getZ(rv);
          var nk = 1 + (Math.sin(rx2 * 4.7 + rg) * Math.cos(ry2 * 3.9 + rg * 2) * Math.sin(rz3 * 5.3 + rg)) * 0.20
            + (Math.sin(rx2 * 11 + rg) * Math.cos(rz3 * 9 + rg)) * 0.06;
          rp.setXYZ(rv, rx2 * nk, ry2 * nk, rz3 * nk);
        }
        rg2.computeVertexNormals();
        decorRockGeo.push(rg2);
      }
    }
    var rockM = new THREE.MeshStandardMaterial({ color: 0x8a8478, roughness: 0.95, flatShading: true });
    var rockM2 = new THREE.MeshStandardMaterial({ color: 0x6f6a60, roughness: 0.95, flatShading: true });
    var woodM = new THREE.MeshStandardMaterial({ color: 0x5f4327, roughness: 0.95 });
    var mossM = new THREE.MeshStandardMaterial({ color: 0x5d8a46, roughness: 1, flatShading: true });
    var rnd = (function (a) { return function () { a = (a * 1664525 + 1013904223) % 4294967296; return a / 4294967296; }; })(12345);
    /* 잎덩이 지오메트리 — 정점을 살짝 밀어 구체 티가 나지 않게 (세 가지 모양을 돌려 씀) */
    if (!decorLeafGeo) {
      decorLeafGeo = [];
      for (var lg = 0; lg < 3; lg++) {
        var gev = new THREE.IcosahedronGeometry(1, 1);
        var pa = gev.attributes.position;
        var sd = 100 + lg * 37;
        for (var vi = 0; vi < pa.count; vi++) {
          var vx = pa.getX(vi), vy = pa.getY(vi), vz = pa.getZ(vi);
          var kk = 1 + (Math.sin(vx * 7.1 + sd) * Math.cos(vy * 5.3 + sd) * Math.sin(vz * 6.7 + sd)) * 0.16;
          pa.setXYZ(vi, vx * kk, vy * kk * 0.9, vz * kk);
        }
        gev.computeVertexNormals();
        decorLeafGeo.push(gev);
      }
    }
    var leafGeo = decorLeafGeo;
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
          var rgeo = decorRockGeo[Math.floor(rnd() * decorRockGeo.length)];
          var rk = new THREE.Mesh(rgeo, rnd() < 0.5 ? rockM : rockM2);
          rk.userData.kind = 'rock';
          rk.position.set(x + (rnd() - 0.5) * 0.5, 0, z + (rnd() - 0.5) * 0.5);
          rk.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
          rk.scale.set(rr * (0.9 + rnd() * 0.3), rr * (0.62 + rnd() * 0.24), rr * (0.9 + rnd() * 0.3));
          rk.castShadow = true; rk.receiveShadow = true;
          scene3.add(rk); decorMeshes.push(rk);
          var info = placeOnGround(rk, rk.position.x, rk.position.z,
            { foot: rr * 0.62, sink: Math.min(0.15, rr * 0.34) + 0.04, n: 8 });
          var rockRec = { obj: rk, x: rk.position.x, z: rk.position.z, foot: info.foot, sink: info.sink, fit: info.fit };
          groundItems.push(rockRec);
          if (rnd() < 0.6) {
            var ms = new THREE.Mesh(decorLeafGeo[Math.floor(rnd() * 3)], mossM);
            ms.scale.set(rr * (0.62 + rnd() * 0.18), rr * 0.12, rr * (0.58 + rnd() * 0.2));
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
        /* 나무 한 그루 — 줄기・가시가지・여러 층의 수관 */
        var h = 2.0 + rnd() * 1.9;
        var crownR = 0.55;
        var trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.18, h, 9), woodM);
        trunk.position.set(0, h / 2, 0);
        trunk.castShadow = true;
        g.add(trunk);
        /* 밑동에 퍼진 뿌리 */
        for (var rt = 0; rt < 3; rt++) {
          var ra = rt / 3 * Math.PI * 2 + rnd() * 0.6;
          var root = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.065, 0.28, 5), woodM);
          root.position.set(Math.cos(ra) * 0.11, 0.06, Math.sin(ra) * 0.11);
          root.rotation.z = Math.cos(ra) * 0.55;
          root.rotation.x = -Math.sin(ra) * 0.55;
          g.add(root);
        }
        /* 위로 뻗은 가지 — 수관 사이로 보입니다 */
        for (var br = 0; br < 3; br++) {
          var ba = br / 3 * Math.PI * 2 + rnd();
          var bl = 0.42 + rnd() * 0.3;
          var branch = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.05, bl, 5), woodM);
          branch.position.set(Math.cos(ba) * bl * 0.32, h * 0.78 + rnd() * 0.2, Math.sin(ba) * bl * 0.32);
          branch.rotation.z = -Math.cos(ba) * 0.85;
          branch.rotation.x = Math.sin(ba) * 0.85;
          branch.castShadow = true;
          g.add(branch);
        }
        /* 수관 — 편평한 잎덩이 여섯에서 아홉 개를 층층이 */
        var leafPal = isSnow ? [0xd9e6ee, 0xe8f0f5, 0xc7d8e2]
          : (isDesert ? [0x8a8f52, 0x9a9c5e, 0x7a8148]
            : [0x3f7034, 0x4f803e, 0x356030, 0x5a8f45]);
        var nCl = 6 + Math.floor(rnd() * 4);
        for (var c2 = 0; c2 < nCl; c2++) {
          var cr = 0.34 + rnd() * 0.3;
          if (cr > crownR) crownR = cr;
          var lc = leafPal[Math.floor(rnd() * leafPal.length)];
          var crown = new THREE.Mesh(leafGeo[Math.floor(rnd() * leafGeo.length)],
            new THREE.MeshStandardMaterial({ color: lc, roughness: 0.92, flatShading: true }));
          var ca2 = c2 / nCl * Math.PI * 2 + rnd() * 0.5;
          var rad = c2 === 0 ? 0 : (0.18 + rnd() * 0.42);
          crown.position.set(Math.cos(ca2) * rad, h - 0.12 + (c2 === 0 ? 0.22 : (rnd() - 0.35) * 0.42), Math.sin(ca2) * rad);
          crown.scale.set(cr * (1 + rnd() * 0.15), cr * (0.72 + rnd() * 0.2), cr * (1 + rnd() * 0.15));
          crown.rotation.set(rnd() * 0.5, rnd() * 3, rnd() * 0.5);
          crown.castShadow = true;
          g.add(crown);
        }
        item.foot = 0.16; item.sink = 0.06;
        /* 새·곤충이 실제로 앉을 자리 — 가짜 높이(지면+2m)에 띄우지 않습니다 */
        item.tree = { h: h, crown: crownR };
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
      if (it.base == null) it.base = W.terrain.surfaceY(it.obj.position.x, it.obj.position.z);
      /* 바닥에 닿는 그늘 — 반기물이 허공에 뜨지 않게 */
      if (it.obj && it.obj.position && it.foot) {
        var rr2 = clamp(it.foot * 2.1, 0.22, 1.15);
        addContactShadow(it.obj.position.x, it.obj.position.z, rr2 * 0.85, 0.14 + Math.min(0.14, rr2 * 0.16));
      }
    });
    /* 놓아 둔 소품도 새 지형 기준으로 다시 잡습니다 */
    rebuildGroundList();
    refreshPerchSpots();
    Object.keys(propRecs).forEach(function (k) {
      var rec = propRecs[k];
      if (rec && rec.obj) {
        rec.base = W.terrain.surfaceY(rec.obj.position.x, rec.obj.position.z);
        if (groundItems.indexOf(rec) < 0) groundItems.push(rec);
      }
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
    var sig = '';
    for (var sk in st.slots) sig += sk + '=' + st.slots[sk] + ';';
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
        propRecs[slot] = { obj: g, x: x, z: z, foot: info.foot, sink: info.sink, fit: info.fit,
          base: W.terrain.surfaceY(x, z) };
      });
      rebuildGroundList();
    }
  }
  /* 새·곤충이 앉을 수 있는 나무 자리 — 실제로 서 있는 나무의 높이를 씁니다 */
  var perchSpots = [];
  function refreshPerchSpots() {
    perchSpots.length = 0;
    for (var i = 0; i < groundItems.length; i++) {
      var it = groundItems[i];
      if (!it || !it.tree || !it.obj) continue;
      perchSpots.push({ x: it.obj.position.x, z: it.obj.position.z, y0: it.obj.position.y,
        h: it.tree.h, crown: it.tree.crown || 0.7 });
    }
    if (W) W.perchSpots = perchSpots;
  }
  /* 가장 가까운 나무의 앉을 자리 — new: 수관 위, 곤충: 줄기 중턱 */
  function perchAt(x, z, range, high) {
    var best = null, bd = (range || 8) * (range || 8);
    for (var i = 0; i < perchSpots.length; i++) {
      var s = perchSpots[i];
      var d = (s.x - x) * (s.x - x) + (s.z - z) * (s.z - z);
      if (d < bd) { bd = d; best = s; }
    }
    if (!best) return null;
    if (high) return { x: best.x, z: best.z, y: best.y0 + best.h - 0.2 + best.crown * 0.72 };
    /* 곤충은 줄기 가까이 잎 아래에 붙어 앉습니다 */
    var ang = Math.atan2(x - best.x, z - best.z) || 0;
    return { x: best.x + Math.sin(ang) * 0.16, z: best.z + Math.cos(ang) * 0.16,
      y: best.y0 + best.h * 0.58 };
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
  /* ── 먹이 ─────────────────────────────────────────────
   * 먹이는 좌표에 고정되지 않습니다. 떨어뜨린 자리보다 조금 위에서
   * 중력을 받아 떨어지고, 바닥에 튀고, 경사를 굴러 내려가며,
   * 물에 뜨거나 가라앉습니다. */
  var FOOD_LOOK = {
    leaf: { c: 0x6f9a52, flat: true, light: true, r: 0.085 },
    nectar: { c: 0xe8c05a, flat: true, light: true, r: 0.075 },
    seeds: { c: 0xd0b980, flat: false, light: true, r: 0.075 },
    grain: { c: 0xd9c48a, flat: false, light: true, r: 0.07 },
    feather: { c: 0xe8e2d2, flat: true, light: true, r: 0.08 },
    acorn: { c: 0xa87a44, flat: false, light: false, r: 0.10 },
    mealworm: { c: 0xd9b06a, flat: false, light: false, r: 0.09 },
    apple: { c: 0xc94a3a, flat: false, light: false, r: 0.11 },
    anchovy: { c: 0xc9c2b0, flat: true, light: false, r: 0.10 },
    shrimp: { c: 0xe08a6a, flat: false, light: false, r: 0.09 },
    honey: { c: 0xe0a53a, flat: true, light: false, r: 0.085 },
    peach: { c: 0xe89a9a, flat: false, light: false, r: 0.11 },
    'mushroom-food': { c: 0xc9a07a, flat: false, light: true, r: 0.09 }
  };

  function feedAt(nx, ny, itemId, hit, dropId) {
    var x = (nx != null ? nx : 0.5) * WX, z = (ny != null ? ny : 0.55) * WZ;
    if (hit) { x = hit.x; z = hit.z; }
    var look = FOOD_LOOK[itemId] || { c: 0xcf9a52, flat: false, light: false, r: 0.1 };
    var geo = look.flat
      ? new THREE.SphereGeometry(look.r, 9, 6)
      : new THREE.SphereGeometry(look.r, 8, 6);
    var mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: look.c, roughness: 0.7 }));
    if (look.flat) mesh.scale.set(1.25, 0.42, 1.1);
    /* 떨어뜨린 자리 위에서 손을 놓은 것처럼 — 조금 위에서 떨어집니다 */
    var gy0 = W.terrain.groundAt(x, z);
    var top = W.terrain.waterAt(x, z) > 0.05 ? W.terrain.heightAt(x, z) : gy0;
    var y0 = Math.max(top + 1.5, (hit ? hit.y : top) + 1.5);
    mesh.position.set(x, y0, z);
    W.scene3.add(mesh);
    var drop = { id: dropId || ('d' + Math.random().toString(36).slice(2, 7)), x: x, y: y0, z: z, mesh: mesh, alive: true, item: itemId, t: 0, body: null };
    drop.body = PHYS.add(W, {
      kind: 'food', mesh: mesh, x: x, y: y0, z: z, r: look.r * 0.8, yOff: 0,
      rest: 0.46, density: look.light ? 0.42 : 1.5, friction: look.light ? 0.35 : 0.55,
      noRoll: false, spin: true, data: { drop: drop, transient: false },
      onImpact: function (b, w2, force) {
        if (force > 1.1) {
          for (var i = 0; i < 3; i++) {
            w2.dust.spawn(b.x + rand(-0.06, 0.06), b.y + 0.02, b.z + rand(-0.06, 0.06),
              rand(-0.5, 0.5), rand(0.4, 1.1), rand(-0.5, 0.5), rand(0.25, 0.5), 0x9a8264, -6);
          }
        }
      },
      tick: function (b, dt2) {
        var d2 = b.data && b.data.drop;
        if (!d2) return;
        d2.x = b.x; d2.y = b.y; d2.z = b.z;
        if (b.sleeping) {
          /* 안착한 먹이는 아주 살짝 숨쉬듯 */
          d2.restT = (d2.restT || 0) + dt2;
          b.mesh.position.y = b.y + Math.sin(d2.restT * 1.6) * 0.004;
        }
      }
    });
    foods.push(drop);
    W.creatures.forEach(function (c) {
      var z2 = c.sp.art.zone;
      if (z2 === 'ground' || z2 === 'water') {
        if (Math.hypot(c.wx - x, c.wz - z) < 8) { c.eatDrop = drop; c.state = 'walk'; c.tx = x; c.tz = z; }
      }
    });
    if (foods.length > 8) {
      var old = foods.shift();
      if (old) dropFood(old);
    }
    return drop;
  }

  function dropFood(d) {
    if (!d) return;
    d.alive = false;
    if (d.body) { PHYS.remove(d.body); d.body = null; }
    if (d.mesh) W.scene3.remove(d.mesh);
    var i = foods.indexOf(d);
    if (i >= 0) foods.splice(i, 1);
  }

  function updateFoods(dt) {
    for (var i = foods.length - 1; i >= 0; i--) {
      var f = foods[i];
      f.t += dt;
      if (f.t > 180) { dropFood(f); continue; }
      /* 몸체가 이미 위치를 옮겼습니다 — 여기서는 수명만 셉니다 */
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
    var prevEggs = (s[biomeId] && s[biomeId].eggs) || [];
    s[biomeId] = {
      terrain: W.terrain.serialize(),
      plants: W.plants.map(function (p) { return { s: p.sp.id, x: +p.wx.toFixed(2), z: +p.wz.toFixed(2), st: p.stage }; }),
      eggs: BREED ? BREED.snapshot(W) : prevEggs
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
    if (BREED) BREED.clear(W);
    PHYS.clear();
    foods.forEach(function (f) { if (f.mesh) scene3.remove(f.mesh); });
    foods.length = 0;
    saveBiome();
  }

  /* ── 꽃가루·비·눈 ──────────────────────────────────── */
  function updateWeatherFX(dt) {
    /* 비가 오면 흙이 젖어 어두워집니다 (그치면 천천히 마름) */
    var wetGoal = weather === 'rain' ? 1 : weather === 'fog' ? 0.35 : 0;
    var wv = W.terrain.uWet.value;
    if (Math.abs(wv - wetGoal) > 0.002) W.terrain.setWet(wv + (wetGoal - wv) * Math.min(1, dt * 0.35));
    if (weather === 'rain') {
      /* 초당 360개 — 60Hz에서 기존 6개/프레임과 같고, 120Hz에서 두 배로 늘지 않습니다 */
      rainAcc += dt * 360;
      for (var i = 0; rainAcc >= 1; i++, rainAcc -= 1) {
        W.rain.spawn(cam.tx + rand(-12, 12), cam.ty + rand(2, 9), cam.tz + rand(-10, 10),
          rand(-0.2, 0.2), -8, rand(-0.2, 0.2), 0.8, 0xa8cfe0, -12);
      }
      /* 빗방울이 지면에 물을 조금씩 */
      if (Math.random() < dt * 0.8) {
        var x = rand(1, WX - 1), z = rand(1, WZ - 1);
        W.terrain.pour(x, z, 0.01);
      }
    } else if (weather === 'snow') {
      snowAcc += dt * 180;
      for (var j = 0; snowAcc >= 1; j++, snowAcc -= 1) {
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
    if (document.hidden || !stageVisible) return;
    frames++; fpsT += dt;
    if (fpsT > 1) {
      fps = frames / fpsT; frames = 0; fpsT = 0;
      if (fps < 34 && !lowPerf) { lowPerf = 1; resize(); }
      else if (fps > 52 && lowPerf) { lowPerf = 0; resize(); }
    }
    var sdt = dt * timeScale;
    time += sdt;
    W.time = time;
    /* 시간 배속 — 2×·5×에서는 하루가 흐르며 낮→노을→밤→새벽이 이어집니다 */
    if (timeScale > 1) {
      hour = (hour + dt * (timeScale - 1) * 0.045) % 24;
      if (Math.abs(hour - skyHour) > 0.08) { skyHour = hour; applySkyColors(); }
    }
    if (timeScale > 0) {
      SIM.updateCreatures(W, sdt);
      SIM.updatePlants(W, sdt);
      updateFoods(sdt);
      updateOrbs(sdt);
      /* 물리 — 떨어지고 구르고 뜨고 가라앉습니다 */
      PHYS.step(W, sdt);
      /* 알 흔들림 · 부화 · 자동 산란 */
      if (BREED) BREED.update(W, sdt);
      /* 탐사정 — 환경에 따라 비행정·잠수정·굴착기로 변신해 다닙니다.
         시간 배속과 무관하게 ‘실제 시간(dt)’으로 조종합니다 — ⏸ 정지나 5×에서도
         키·조이스틱이 그대로 먹고, 기체 속도가 배속에 끌려가지 않습니다. */
      if (Math.random() < sdt * 0.5) W.terrain.stepWater(sdt);
      /* 파낸 절벽의 흙이 조금씩 무너져 내립니다(안식각) */
      if (W.terrain.loose) PHYS.slump(W.terrain, W, 2);
    }
    if (CRAFT) {
      if (CRAFT.state().on) {
        if (fp.on) CRAFT.syncUnder(W, fp);
        else CRAFT.update(W, dt, craftInput());
      }
    }
    /* 생물이 판 굴은 한 프레임에 한 번만 지형에 반영합니다(90ms 제한)
       — 여러 마리가 동시에 파도 메시를 거듭 만들지 않게.
       탐사정 드릴·땅속 몸통도 같은 길로 들어오므로 시간 배속 밖에서 처리합니다. */
    if (W.terrain.pendingDig) {
      W.terrain.pendingDig = false;
      W.terrain.rebuild(false);
      if (W.terrain.waterDirty) refreshWater();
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
    underCut = 0.55;
    underCutB = 1.9;
    /* 지표에 머무는 동안은 같은 유니폼을 매 프레임 다시 보내지 않습니다
       (땅속에서는 카메라 위치가 필요해 계속 보냅니다) */
    if (underMix > 0.002 || underSent !== underMix) {
      W.terrain.setUnder(underMix > 0.002, underMix, camera.position, underCut, underCutB);
      underSent = underMix;
    }
    /* 땅속에서는 지나가는 자리의 흙을 실제로 파냅니다 — 몸이 흙에 갇히지 않고,
       남은 굴벽은 진짜 지층 그대로 보입니다. (시간을 멈춰 두어도 몸 주변은 열어 둡니다) */
    if (fp.on && W.terrain) carveUnder(dt);
    if (underMix > 0.002 || underLookSent > 0.002 || underLookSent < 0) {
      applyUnderLook(underMix);
      underLookSent = underMix;
    }
    if (sliceOn) syncSliceVisibility();
    updateWeatherFX(dt);
    keyPan(dt);
    joyStep(dt);
    mouseToolStep();
    lookInertia(dt);
    craftCreatureReact(dt);
    /* 카메라를 먼저 옮긴 뒤 조준 링을 붙입니다 — 링이 십자선보다 한 프레임 늦게
       따라오면 빠르게 돌릴 때 손끝과 어긋나 보입니다. */
    updateCamera(dt);
    updateAim(dt);
    skyMesh.position.copy(camera.position);
    clouds.forEach(function (c) {
      c.g.position.x += c.sp * dt;
      if (c.g.position.x > 60) c.g.position.x = -60;
    });
    waterMat.uniforms.uTime.value = time;
    /* 바람 — 풀잎·고사리가 같은 바람에 흔들립니다 */
    var windK = weather === 'rain' ? 1.85 : weather === 'snow' ? 0.55 : weather === 'fog' ? 0.4 : 1;
    W.terrain.setWind(time, windK * (0.85 + Math.sin(time * 0.23) * 0.35));
    /* 밤 빛은 상태가 바뀔 때만(새 재질 대비 2초 안전 재적용),
       물 메시는 바뀐 뒤 0.25초 안에 한 번만 다시 만듭니다(2초 안전망 포함).
       예전 확률 방식은 60fps 기준 물 메시를 초당 ~5회 통째로 재구축했습니다. */
    glowT += dt;
    var nightGlow = isNightLook();
    if (nightGlow !== glowNight || glowMats.length !== glowCount || glowT > 2) {
      glowNight = nightGlow; glowCount = glowMats.length; glowT = 0;
      applyNightGlow();
    }
    waterT += dt;
    if ((W.terrain.waterDirty && waterT > 0.25) || waterT > 2) { waterT = 0; refreshWater(); }
    if (Math.random() < dt * 0.35 && isNightLook()) {
      /* 밤 반딧불이 */
      W.splash.spawn(cam.tx + rand(-6, 6), cam.ty + rand(-1, 2), cam.tz + rand(-6, 6), rand(-0.2, 0.2), rand(0.1, 0.4), rand(-0.2, 0.2), 3, 0xfff0a0, 0.05);
    }
    renderer.render(scene3, camera);
    drewOnce = true;
    /* 생물·식물 상태를 app 쪽에 알립니다 */
    if (hooks.onTick) hooks.onTick(dt, hudOf());
    /* 지형 직렬화+localStorage는 프레임 히치의 원인이라 12초 주기로
       (숨김·종료 시에는 위 리스너가 즉시 저장합니다) */
    saveT += dt;
    if (saveT > 12) { saveT = 0; saveBiome(); }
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
  /* preserveDrawingBuffer가 꺼져 있어 합성 후에는 드로잉 버퍼가 비워집니다.
     캔버스를 복사(drawImage/toDataURL)하기 직전에 같은 작업 안에서 다시 그려야
     빈 화면이 저장되지 않습니다. 사진첩 캡처가 이 함수를 먼저 부릅니다. */
  function renderOnce() {
    if (!renderer || !scene3 || !camera) return false;
    renderer.render(scene3, camera);
    drewOnce = true;
    return true;
  }
  function snapshot() {
    if (!renderOnce()) return null;
    /* WebGL 버퍼는 합성 후 비워지므로, 같은 태스크 안에서 2D 캔버스로
       복사해 둡니다. 살아있는 캔버스나 dataURL을 넘기면 포토카드가 빕니다. */
    try {
      var copy = document.createElement('canvas');
      copy.width = canvas.width; copy.height = canvas.height;
      copy.getContext('2d').drawImage(canvas, 0, 0);
      return { canvas: copy, x: 0, y: 0, w: copy.width, h: copy.height, dpr: 1 };
    } catch (e) { return null; }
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

  /* ── 교배 · 알 ─────────────────────────────────────── */
  function findCreature(key) {
    if (key == null || !W) return null;
    var list = W.creatures, i;
    for (i = 0; i < list.length; i++) if (list[i].uid === key) return list[i];
    for (i = 0; i < list.length; i++) if (list[i].sp.id === key && (list[i].stage || 0) >= 2) return list[i];
    for (i = 0; i < list.length; i++) if (list[i].sp.id === key) return list[i];
    var n = parseInt(key, 10);
    if (!isNaN(n) && list[n]) return list[n];
    return null;
  }

  function adultList() {
    if (!W) return [];
    var st = getState();
    return W.creatures.filter(function (c) {
      return c.sp && !c.hidden && (c.sp.art.zone || '') !== 'flora';
    }).map(function (c) {
      var nm = (st && st.names && st.names[c.sp.id]) || null;
      var cb = BREED ? BREED.canBreed(c) : { ok: true, why: '' };
      return {
        uid: c.uid, id: c.sp.id, name: nm, stage: c.stage || 0, gen: c.gen || 1,
        variant: c.variant || null, colors: c.colors || null,
        canBreed: cb.ok, why: cb.why, hunger: +(c.hunger || 0).toFixed(2),
        zone: c.sp.art.zone
      };
    });
  }

  function breedPlan(keyA, keyB, opts) {
    if (!BREED) return { ok: false, why: 'none' };
    var a = findCreature(keyA), b = findCreature(keyB);
    var p = BREED.plan(W, a, b, opts || {});
    if (p.ok) {
      p.a = { uid: a.uid, id: a.sp.id, gen: a.gen || 1 };
      p.b = { uid: b.uid, id: b.sp.id, gen: b.gen || 1 };
    }
    return p;
  }

  function breedGo(keyA, keyB, force) {
    if (!BREED) return { ok: false, why: 'none' };
    var a = findCreature(keyA), b = findCreature(keyB);
    var p = BREED.plan(W, a, b, force && typeof force === 'object' ? force : { force: force });
    if (!p.ok) return p;
    /* 알은 두 부모 사이 바닥에 놓입니다 */
    p.at = {
      x: clamp((a.wx + b.wx) * 0.5 + rand(-0.35, 0.35), 1.3, WX - 1.3),
      z: clamp((a.wz + b.wz) * 0.5 + rand(-0.3, 0.3), 1.3, WZ - 1.3)
    };
    var egg = BREED.lay(W, p);
    a.breedCd = 150; b.breedCd = 150;
    a.hunger = Math.min(1, (a.hunger || 0) + 0.16);
    b.hunger = Math.min(1, (b.hunger || 0) + 0.16);
    a.heart = 1.6; b.heart = 1.6;
    for (var h = 0; h < 3; h++) {
      W.splash.spawn(a.wx + rand(-0.2, 0.2), a.wy + 0.7, a.wz + rand(-0.2, 0.2), rand(-0.4, 0.4), rand(0.8, 1.6), rand(-0.4, 0.4), rand(0.6, 1.1), 0xf3b7bf, 0.3);
      W.splash.spawn(b.wx + rand(-0.2, 0.2), b.wy + 0.7, b.wz + rand(-0.2, 0.2), rand(-0.4, 0.4), rand(0.8, 1.6), rand(-0.4, 0.4), rand(0.6, 1.1), 0xf3b7bf, 0.3);
    }
    if (hooks.onBreed) hooks.onBreed(a, b, egg, p);
    saveBiome();
    return {
      ok: true, eggId: egg && egg.id, species: p.species, hybrid: p.hybrid,
      variant: p.variant, gen: p.gen, colors: p.colors, chance: p.chance, time: p.time
    };
  }

  function eggList() {
    if (!BREED) return [];
    return BREED.eggs().map(function (e, i) {
      return {
        i: i, id: e.id, species: e.spId, gen: e.gen, hybrid: !!e.hybrid,
        variant: e.variant || null, colors: e.colors,
        progress: +BREED.progressOf(W, e).toFixed(3),
        warm: +e.warm.toFixed(1), need: e.need,
        x: +(e.body ? e.body.x : e.x).toFixed(2), y: +(e.body ? e.body.y : e.y).toFixed(2), z: +(e.body ? e.body.z : e.z).toFixed(2),
        onGround: e.body ? !!e.body.sleeping : true, underground: !!e.underground
      };
    });
  }

  /* ── 탐사정 (탐험 모드) ─────────────────────────────── */
  function startCraft(opts) {
    if (!CRAFT || !W) return null;
    opts = opts || {};
    if (fp.on) exitUnder(true);
    /* 지하에서 막 올라온 참이어도 하늘·안개가 확실히 돌아오게 */
    underGoal = 0; underMix = 0; underFlip = true;
    var x0 = clamp(opts.x != null ? opts.x : rig.x, 1.2, WX - 1.2);
    var z0 = clamp(opts.z != null ? opts.z : rig.z, 1.2, WZ - 1.2);
    /* 바위·나무가 붙은 자리에서 출발하면 기체가 소품에 파묻힙니다 — 트인 자리를 찾습니다 */
    var clear = null, bd = 1e9;
    for (var sdx = -4; sdx <= 4; sdx += 1.1) {
      for (var sdz = -4; sdz <= 4; sdz += 1.1) {
        var cx2 = clamp(x0 + sdx, 2, WX - 2), cz2 = clamp(z0 + sdz, 2, WZ - 2);
        var ok = true;
        for (var gi = 0; gi < groundItems.length; gi++) {
          var it = groundItems[gi];
          if (!it.obj || !it.obj.position) continue;
          if (Math.hypot(it.obj.position.x - cx2, it.obj.position.z - cz2) < (it.foot || 0.3) + 1.5) { ok = false; break; }
        }
        if (!ok) continue;
        var d2 = sdx * sdx + sdz * sdz;
        if (d2 < bd) { bd = d2; clear = { x: cx2, z: cz2 }; }
      }
    }
    var x = clear ? clear.x : x0;
    var z = clear ? clear.z : z0;
    var surf = surfaceAt(x, z);
    var wl = W.terrain.waterAt(x, z);
    var y = opts.y != null ? opts.y : (wl > 0.25 ? W.terrain.heightAt(x, z) - wl * 0.5 : surf + 3.4);
    var st = CRAFT.start(W, {
      x: x, z: z, y: y,
      yaw: opts.yaw != null ? opts.yaw : rig.yaw,
      pitch: opts.pitch != null ? opts.pitch : -0.1,
      view: opts.view || 'tp'
    });
    craftCam.init = false;
    camAct = -1;
    craftDistGoal = clamp(rig.dist * 0.5, 2.0, 4.5);
    craftDist = craftDistGoal;
    follow = null;
    /* 조종 중에는 유리 모서리 선이 하늘에 실선처럼 걸려 보여 숨깁니다 */
    if (glassGroup && !xray) glassGroup.visible = false;
    sliceOff();
    syncUnderPad();
    if (hooks.onCraft) hooks.onCraft(st);
    return st;
  }
  function stopCraft() {
    if (!CRAFT) return null;
    CRAFT.stop(W);
    craftCam.init = false;
    camAct = -1;
    if (glassGroup) glassGroup.visible = !xray;
    var wantFov = cssH > cssW * 1.15 ? 46 : 38;
    if (camera.fov !== wantFov) { camera.fov = wantFov; camera.updateProjectionMatrix(); }
    syncUnderPad();
    if (hooks.onCraft) hooks.onCraft(CRAFT.state());
    return CRAFT.state();
  }

  root.TScene = {
    init: init, resize: resize, setBiome: setBiome, setWeather: setWeather, setHour: setHour,
    setTool: setTool, setMode: setMode, getMode: getMode,
    getTool: function () { return tool; },
    /* 조준 계측 — 감도 곡선·보정 판정·링 위치 (검증·튜닝용) */
    aim: function () {
      return {
        radius: AIM_R,
        tool: tool,
        lock: aimTarget ? {
          kind: aimTarget.kind, uid: aimTarget.uid, sx: +aimTarget.sx.toFixed(1), sy: +aimTarget.sy.toFixed(1),
          d: +aimTarget.d.toFixed(1), dist: +aimTarget.dist.toFixed(2),
          x: +aimTarget.x.toFixed(2), y: +aimTarget.y.toFixed(2), z: +aimTarget.z.toFixed(2)
        } : null,
        xhair: !!(xhairEl && xhairEl.classList.contains('is-lock')),
        ring: aimRing && aimRing.visible ? {
          x: +aimRing.position.x.toFixed(3), y: +aimRing.position.y.toFixed(3), z: +aimRing.position.z.toFixed(3),
          qx: +aimRing.quaternion.x.toFixed(4), qy: +aimRing.quaternion.y.toFixed(4),
          qz: +aimRing.quaternion.z.toFixed(4), qw: +aimRing.quaternion.w.toFixed(4),
          hex: aimRing.material.uniforms.uC.value.getHex()
        } : null,
        hit: aimHit ? { x: +aimHit.x.toFixed(3), y: +aimHit.y.toFixed(3), z: +aimHit.z.toFixed(3) } : null,
        raw: aimRaw ? { x: +aimRaw.x.toFixed(3), y: +aimRaw.y.toFixed(3), z: +aimRaw.z.toFixed(3) } : null,
        look: { speed: Math.round(lookSpd), k: +lookK.toFixed(3), peakK: +lookPeakK.toFixed(3), sensX: lookSens().x }
      };
    },
    project: function (x, y, z) { return projectPx(x, y, z); },
    lightLevel: lightLevel, hour: function () { return +hour.toFixed(2); },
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
    removeFood: function (id) {
      for (var i = foods.length - 1; i >= 0; i--) if (foods[i].id === id) { dropFood(foods[i]); return true; }
      return false;
    },
    snapshot: snapshot, renderOnce: renderOnce, clear: clear, setLayer: setLayer, fitAll: fitAll, layerOf: layerOf,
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
    /* ── 교배 · 알 ── */
    breedPlan: breedPlan, breedGo: breedGo, adults: adultList,
    eggs: eggList,
    eggScreen: function (i) {
      if (!BREED) return null;
      var e = BREED.eggs()[i || 0];
      if (!e) return null;
      return projectPx(e.x, (e.body ? e.body.y : e.y) + 0.2, e.z);
    },
    warmEgg: function (i, boost) {
      if (!BREED) return null;
      var e = BREED.eggs()[i || 0];
      if (!e) return null;
      var pr = BREED.warm(W, e, boost);
      return { progress: +pr.toFixed(3) };
    },
    hatchEgg: function (i) {
      if (!BREED) return null;
      var e = BREED.eggs()[i || 0];
      if (!e) return null;
      var c = BREED.hatch(W, e);
      if (!c) return null;
      return { uid: c.uid, id: c.sp.id, stage: c.stage, gen: c.gen, colors: c.colors, variant: c.variant, lineage: c.lineage };
    },
    eggProgress: function () { return eggList(); },
    creatureInfo: function (key) {
      var c = findCreature(key);
      if (!c) return null;
      return {
        uid: c.uid, id: c.sp.id, stage: c.stage || 0, gen: c.gen || 1,
        growT: +(c.growT || 0).toFixed(1), colors: c.colors, variant: c.variant || null,
        lineage: c.lineage || null, hunger: +(c.hunger || 0).toFixed(2),
        breedCd: +(c.breedCd || 0).toFixed(1), zone: c.sp.art.zone,
        x: +c.wx.toFixed(2), y: +c.wy.toFixed(2), z: +c.wz.toFixed(2)
      };
    },
    growNow: function (key, sec) {
      var c = findCreature(key);
      if (!c) return null;
      c.growT = (c.growT || 0) + (sec || 0);
      return { stage: c.stage, growT: c.growT };
    },
    breed: {
      recipes: function () { return (BREED ? BREED.recipes() : []).map(function (r) { return { a: r.a, b: r.b, out: r.out, chance: r.chance }; }); },
      variants: function () { return BREED ? BREED.VARIANT_KEYS : []; }
    },
    zoom: function () { return { diving: !!zoomDive, threshold: ZOOM_DIVE_DIST, dist: +rig.dist.toFixed(2), goal: +rig.distGoal.toFixed(2), fp: +fpDist.toFixed(2), fpGoal: +fpDistGoal.toFixed(2), craft: +craftDist.toFixed(2), camAct: +camAct.toFixed(2) }; },
    /* 계측용 — 실제 카메라가 눈에서 얼마나 떨어져 있고 어디에 있는지 */
    camProbe: function () {
      var e = fp.on ? { x: fp.eye.x, y: fp.eye.y, z: fp.eye.z }
        : craftOn() ? { x: CRAFT.state().x, y: CRAFT.state().y + 0.26, z: CRAFT.state().z }
        : { x: rig.x, y: rig.y, z: rig.z };
      var dx = camera.position.x - e.x, dy = camera.position.y - e.y, dz = camera.position.z - e.z;
      return {
        pos: { x: +camera.position.x.toFixed(3), y: +camera.position.y.toFixed(3), z: +camera.position.z.toFixed(3) },
        eye: { x: +e.x.toFixed(3), y: +e.y.toFixed(3), z: +e.z.toFixed(3) },
        camDist: +Math.hypot(dx, dy, dz).toFixed(3),
        distGoal: +rig.distGoal.toFixed(3), dist: +rig.dist.toFixed(3), fpDist: +fpDist.toFixed(3),
        fp: !!fp.on, craft: craftOn(), fov: +camera.fov.toFixed(1),
        inSolid: !camFreeAt(camera.position.x, camera.position.y, camera.position.z, 0.05),
        belowSurface: +(surfaceAt(camera.position.x, camera.position.z) - camera.position.y).toFixed(3)
      };
    },
    diveAt: function (x, z) {
      if (x != null) rig.x = x;
      if (z != null) rig.z = z;
      return startZoomDive();
    },
    phys: function () {
      var list = PHYS.list();
      var out = [];
      for (var i = 0; i < list.length; i++) {
        var b = list[i];
        out.push({ kind: b.kind, x: +b.x.toFixed(3), y: +b.y.toFixed(3), z: +b.z.toFixed(3), vy: +b.vy.toFixed(2), onGround: b.onGround, sleeping: b.sleeping });
      }
      return out;
    },
    /* ── 탐사정 ── */
    craftStart: startCraft, craftStop: stopCraft,
    craftState: function () { return CRAFT ? CRAFT.state() : null; },
    craftView: function (v) {
      if (!CRAFT) return null;
      var r = CRAFT.setView(v, W);
      craftCam.init = false;
      if (hooks.onCraft) hooks.onCraft(CRAFT.state());
      return r;
    },
    craftTeleport: function (x, y, z, opts) {
      if (!CRAFT) return null;
      var o = CRAFT.obj();
      o.x = clamp(x, 0.6, WX - 0.6);
      o.y = clamp(y, 0.4, WY - 0.5);
      o.z = clamp(z, 0.6, WZ - 0.6);
      o.vx = o.vy = o.vz = 0;
      o.envT = 0;
      if (opts && opts.yaw != null) o.yaw = opts.yaw;
      craftCam.init = false;
      CRAFT.update(W, 0.016, {});
      return CRAFT.state();
    },
    craftInput: function (inp) {
      if (!CRAFT) return null;
      CRAFT.update(W, 1 / 30, inp || {});
      return CRAFT.state();
    },
    craftPush: function (d) { if (CRAFT) CRAFT.push(d); return CRAFT.state(); },
    craftTurn: function (a, b) { if (CRAFT) CRAFT.turn(a || 0, b || 0); return CRAFT.state(); },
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
      if (o.theta != null) { rig.yaw = o.theta; camGoal.theta = o.theta; cam.theta = o.theta; }
      if (o.phi != null) {
        rig.pitch = clamp(o.phi - Math.PI / 2, -PITCH_MAX, PITCH_MAX);
        camGoal.phi = o.phi; cam.phi = o.phi;
      }
      if (o.dist != null) { rig.dist = rig.distGoal = clamp(o.dist, DIST_MIN, DIST_MAX); }
      if (o.tx != null) rig.x = o.tx;
      if (o.ty != null) rig.y = o.ty;
      if (o.tz != null) rig.z = o.tz;
      if (o.instant) {
        cam.theta = camGoal.theta = rig.yaw;
        cam.phi = camGoal.phi = Math.PI / 2 + rig.pitch;
        cam.dist = camGoal.dist = rig.dist;
        cam.tx = camGoal.tx = rig.x; cam.ty = camGoal.ty = rig.y; cam.tz = camGoal.tz = rig.z;
      }
      clampCam();
    },
    saveNow: saveBiome,
    fps: function () { return Math.round(fps); },
    input: function () {
      return {
        ids: (function () { var a = []; for (var k in touches) a.push(k); return a; })(),
        pinch: !!pinchState, joy: { on: !!joy.on, x: joy.x, y: joy.y },
        lookVel: { x: +lookVel.x.toFixed(3), y: +lookVel.y.toFixed(3) },
        fpLift: fpLift, multi: multiTouch, dragging: pointer.dragging
      };
    },
    ver: 'v3-nx32',
    dbg: function () { return { scene3: scene3, camera: camera, caseGroup: caseGroup, glassGroup: glassGroup, sun: sunLight, hemi: hemi, ambient: ambient, sky: skyMesh, renderer: renderer }; }
  };
}(typeof window !== 'undefined' ? window : this));
