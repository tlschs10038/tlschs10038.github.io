/* 작은 생태계 — 화면과 상호작용 */
(function () {
  'use strict';
  var D = window.TData, E = window.TEngine, I = window.TI18N, A = window.TCArt, S = window.TScene;
  var Au = window.TERR_AUDIO, C = window.TCard;

  var SPEC = {}, ITEM = {};
  D.SPECIES.forEach(function (s) { SPEC[s.id] = s; });
  D.ITEMS.forEach(function (i) { ITEM[i.id] = i; });

  var state = null;
  var activeTab = 'env', shopTab = 'prop', dexFilter = 'all', dexUnseen = false;
  var selectedFood = null;
  var lastDewTap = 0, lastSprayAt = 0, saveTimer = null;
  var nextSpawnAt = 0, lastSpawned = [], hintTimer = null;
  var nextRareAt = 0, bannerTimer = null;
  /* 단일 알림 큐 — 화면에는 언제나 한 줄만 뜹니다 */
  var noteQ = [], noteCur = null, noteSeq = 0, noteTimer = null, notePin = null, notePinSig = '';
  var noteWrap = null, notePill = null;
  var counters = { meet: 0, win: 0, event: 0, move: 0, biome: 0, rare: 0 };
  /* 교감 콤보 — 20초 안에 서로 다른 손님 셋을 쓰다듬으면 작은 보너스 (세션 한정) */
  var petCombo = { ids: {}, n: 0, until: 0, coolUntil: 0 };
  var panelOpen = false, modalOpen = false, modalKind = null;
  var currentLayer = 'ground';
  var lastSnapAt = 0;
  var lastVisitAt = Date.now(), quietHintAt = 0;
  var todayStr = E.dateKey(Date.now());

  /* ── 저장 ─────────────────────────────────────────────── */
  function loadState() {
    var raw = null, txt = null;
    try { txt = localStorage.getItem(E.SAVE_KEY); } catch (e) {}
    if (txt) {
      try { raw = JSON.parse(txt); } catch (e) {}
      var st = E.normalize(raw, Date.now());
      if (st) return st;
      try { localStorage.setItem(E.SAVE_KEY + '.bak', txt); } catch (e) {}
    }
    return E.newState(Date.now());
  }
  function saveNow() {
    clearTimeout(saveTimer);
    if (window.__TERR_OFFLINE_SIM__) return;
    try {
      state.lastSeen = Date.now();
      localStorage.setItem(E.SAVE_KEY, JSON.stringify(state));
    } catch (e) {}
  }
  function persist() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveNow, 320);
  }

  /* ── i18n ─────────────────────────────────────────────── */
  function applyStatic() {
    I.apply(document);
    document.title = I.t('meta.title');
    var md = document.querySelector('meta[name="description"]');
    if (md) md.setAttribute('content', I.t('meta.desc'));
    var langBtn = document.getElementById('btnLang');
    if (langBtn) langBtn.textContent = I.t('ui.lang');
    document.getElementById('btnLang').setAttribute('title', I.t('ui.langTitle'));
    document.documentElement.lang = I.lang();
    updateSoundButton();
  }  function updateSoundButton() {
    var btn = document.getElementById('btnSound');
    if (!btn) return;
    var muted = Au.isMuted();
    btn.setAttribute('aria-pressed', muted ? 'true' : 'false');
    btn.setAttribute('aria-label', I.t(muted ? 'ui.soundOff' : 'ui.soundOn'));
    btn.setAttribute('title', I.t(muted ? 'ui.soundOff' : 'ui.soundOn'));
    var use = document.getElementById('soundIcon');
    if (use) use.setAttribute('href', muted ? '#i-mute' : '#i-sound');
  }

  /* ── 화면 ─────────────────────────────────────────────── */
  function init() {
    I.init();
    noteInit();
    state = loadState();
    E.ensureDay(state, Date.now());
    applyStatic();
    bindStatic();
    initScene();
    ensureFoodSelection();
    Au.setMuted(!!state.muted);
    updateHUD();
    renderAll();
    buildCockpit();
    updateCockpit(null);

    /* 손그림 그림이 늦게 도착하면 그려 둔 아이콘·도감을 한 번 다시 그립니다 */
    if (A && A.onReady) A.onReady(function () { try { if (state) renderAll(); } catch (e) {} });

    var offline = E.settleOffline(state, Date.now());
    if (offline) {
      offline.visitors.forEach(function (v) {
        E.addLog(state, { kind: 'offline', id: v.id }, Date.now());
      });
    }
    saveNow();
    setTimeout(function () {
      if (offline && (offline.dew > 0 || offline.visitors.length)) showOffline(offline);
      else if (state.tut.step < 3) showWelcomeIfNew();
      renderAll();
    }, 420);

    setInterval(function () {
      if (document.hidden) return;
      ensureDay();
      trySpawn();
      maybeRareGuest();
      ensureLayerLife();
      markLayerLife();
      updateClock();
      updateEnvLive();
      updateCockpit();
    }, 2400);
    setInterval(function () {
      if (document.hidden) return;
      saveNow();
    }, 12000);
    updateClock();
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) saveNow();
    });
    window.addEventListener('pagehide', saveNow);
  }

  /* ── 전체 화면(몰입) ──────────────────────────────────────
   * 무대는 언제나 화면을 꽉 채우고 있습니다. 이 버튼은 HUD를 걷어내
   * 한 폭의 그림만 남기고, 브라우저 전체 화면까지 함께 요청합니다.
   */
  function setImmersive(on) {
    document.body.classList.toggle('is-immersive', !!on);
    var b = document.getElementById('btnFull');
    if (b) {
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      var ic = document.getElementById('fullIcon');
      if (ic) ic.setAttribute('href', on ? '#i-shrink' : '#i-expand');
    }
    var x = document.getElementById('btnExitImm');
    if (x) x.hidden = !on;
    try {
      if (on && !document.fullscreenElement && document.documentElement.requestFullscreen) {
        document.documentElement.requestFullscreen();
      } else if (!on && document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen();
      }
    } catch (e) {}
    if (window.TScene && window.TScene.resizeNow) setTimeout(function () { window.TScene.resizeNow(); }, 60);
  }
  function toggleImmersive() { setImmersive(!document.body.classList.contains('is-immersive')); }

  function bindStatic() {
    document.getElementById('btnLang').addEventListener('click', function () {
      switchLang(I.lang() === 'ko' ? 'en' : 'ko');
    });
    document.getElementById('btnSound').addEventListener('click', function () {
      var m = !Au.isMuted();
      Au.setMuted(m);
      state.muted = m;
      updateSoundButton();
      if (!m) { Au.start(state.weather); Au.softChime(); }
      persist();
    });
    document.getElementById('btnCard').addEventListener('click', openCard);
    var fullBtn = document.getElementById('btnFull');
    if (fullBtn) fullBtn.addEventListener('click', toggleImmersive);
    var exitBtn = document.getElementById('btnExitImm');
    if (exitBtn) exitBtn.addEventListener('click', function () { setImmersive(false); });
    document.getElementById('btnGuide').addEventListener('click', openGuide);
    document.getElementById('btnHelp').addEventListener('click', openHelp);
    bindMenu();
    document.getElementById('panelClose').addEventListener('click', closePanel);
    document.getElementById('weatherChip').addEventListener('click', function () {
      setTab('env', { open: true });
    });
    document.querySelectorAll('#panelTabs button').forEach(function (b) {
      b.addEventListener('click', function () { setTab(b.getAttribute('data-tab')); });
    });
    document.querySelectorAll('#mobileBar button').forEach(function (b) {
      b.addEventListener('click', function () {
        var t = b.getAttribute('data-mtab');
        if (panelOpen && activeTab === t) { closePanel(); return; }
        setTab(t, { open: true });
      });
    });
    document.querySelectorAll('#toolbar .tool').forEach(function (b) {
      b.addEventListener('click', function () {
        if (b.getAttribute('data-mode') === 'view') { setCamMode(true); return; }
        setTool(b.getAttribute('data-tool'));
      });
    });
    var strip = document.getElementById('biomeStrip');
    if (strip) {
      strip.addEventListener('click', function (e) {
        var b = e.target.closest('[data-biome]');
        if (b) onBiomeTap(b.getAttribute('data-biome'));
      });
    }
    var rail = document.getElementById('layerRail');
    if (rail) {
      rail.addEventListener('click', function (e) {
        var v = e.target.closest('[data-view]');
        if (v) { pickView(v.getAttribute('data-view')); return; }
        var sp = e.target.closest('[data-speed]');
        if (sp) { setSpeed(parseFloat(sp.getAttribute('data-speed'))); return; }
        if (e.target.closest('#btnXray')) { toggleXray(); return; }
        if (e.target.closest('#btnFollow')) { toggleFollow(); return; }
        if (e.target.closest('#btnResetBiome')) { resetBiomeAsk(); return; }
      });
    }
    document.getElementById('modal').addEventListener('click', function (e) {
      if (e.target.closest('[data-close]')) closeModal();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { if (modalOpen) closeModal(); else closePanel(); }
    });
    document.addEventListener('pointerdown', function () {
      Au.start(state.weather);
    }, { once: true });
    initAds();
    var ro = new ResizeObserver(function () { S.resize(); });
    ro.observe(document.getElementById('jarPanel'));
    window.addEventListener('resize', function () { S.resize(); placeToasts(); });
    window.addEventListener('orientationchange', function () { placeToasts(); });

    document.getElementById('panelBody').addEventListener('click', onPanelClick);
    document.getElementById('modalBody').addEventListener('click', onModalClick);
  }

  /* ── 접이식 메뉴 (모바일) ──────────────────────────────── */
  function openMenu(on) {
    var s = document.getElementById('menuSheet');
    var b = document.getElementById('btnMenu');
    if (!s) return;
    s.hidden = !on;
    if (b) b.setAttribute('aria-expanded', on ? 'true' : 'false');
    document.body.classList.toggle('menu-open', !!on);
  }
  function bindMenu() {
    var b = document.getElementById('btnMenu');
    var s = document.getElementById('menuSheet');
    if (!b || !s) return;
    b.addEventListener('click', function () { openMenu(s.hidden); });
    document.getElementById('menuClose').addEventListener('click', function () { openMenu(false); });
    s.addEventListener('click', function (e) { if (e.target === s) openMenu(false); });
    s.addEventListener('click', function (e) {
      var t = e.target.closest('[data-mtab]');
      if (t) { openMenu(false); setTab(t.getAttribute('data-mtab'), { open: true }); return; }
      /* 시간 배속·리셋은 ☰ 메뉴 안으로 옮겼습니다 — 무대 위 버튼을 줄이기 위해 */
      var sp = e.target.closest('[data-speed]');
      if (sp) { setSpeed(parseFloat(sp.getAttribute('data-speed'))); return; }
      if (e.target.closest('#btnResetBiome')) { openMenu(false); resetBiomeAsk(); return; }
      var a = e.target.closest('[data-mact]');
      if (!a) return;
      openMenu(false);
      var act = a.getAttribute('data-mact');
      if (act === 'guide') openGuide();
      else if (act === 'card') openCard();
      else if (act === 'help') openHelp();
      else if (act === 'lang') switchLang(I.lang() === 'ko' ? 'en' : 'ko');
      else if (act === 'imm') toggleImmersive();
    });
  }

  function initScene() {
    S.init(document.getElementById('scene'), {
      getState: function () { return state; },
      onGesture: function () { Au.start(state.weather); },
      onCreature: petCreature,
      onEmpty: emptyTap,
      onDew: dewTap,
      onGift: giftTap,
      onSlot: function (slot) { openSlotPicker(slot); },
      onSpray: doSpray,
      onDrop: doDrop,
      onBite: doBite,
      onLeave: onLeave,
      onReveal: onReveal,
      onAutoGift: function (gift) { collectGift(gift, true); },
      onMeet: onMeet,
      onWin: onScrambleWin,
      onEvent: onNaturalEvent,
      onMoveProp: onMoveProp,
      onBiome: function () { renderEnvIfOpen(); },
      onLayer: function (name) { syncLayerRail(name); },
      spend: function (n) {
        if (!E.spend(state, n)) { showToast(I.t('ui.noDew')); return false; }
        updateHUD(); persist(); return true;
      },
      onNoDew: function () { showToast(I.t('ui.noDew')); },
      onEdit: function (kind, n, hit) {
        if (kind === 'dig') { Au.dig && Au.dig(); }
        else if (kind === 'water') { Au.pour && Au.pour(); }
        else if (kind === 'fill') { Au.blip && Au.blip(); }
        checkMissions(); updateHUD(); persist();
      },
      onPlantRequest: function (x, z, hit) { openSeedPicker(x, z); },
      onPlantTap: function (p) { showToast(I.sp(p.sp.id).name + ' · ' + I.t('ui.plantStage' + p.stage)); },
      onBloom: function (p) { counters.meet = (counters.meet || 0); },
      onDig: function () {}, onMound: function () {},
      onMoment: onMoment,
      onBreed: onBreed,
      onHatch: onHatch,
      onLay: onLay,
      onStage: onStage,
      onEggWarm: onEggWarmHook,
      onZoomDive: function () { showHint(I.t('ui.zoomDiveHint'), null, 3200); },
      onCraft: onCraftChange,
      onCraftToggle: toggleCraft,
      onArrive: function (c) { if (c && !state.discovered[c.sp.id]) registerVisit(c, false); }
    });
    S.setWeather(state.weather, false);
    S.setBiome(state.biome || 'forest', true);
    S.setTool('pet');
    S.setHour(hourNow());
    ensureLayerLife(true);
  }

  /* ── 시점 · 모드 · 배속 ───────────────────────────────── */
  var speedNow = 1, xrayOn = false, followOn = false;

  function pickView(name) {
    followOn = false;
    var ok = true;
    if (name === 'all') { S.fitAll(); }
    else { ok = S.setLayer(name) !== false; }
    if (name === 'under' && ok) {
      /* 굴 속 1인칭 — 왼쪽 조이스틱으로 걷고, 끌어서 고개를 돌립니다 */
      setCamMode(true, true);
      showHint(I.t('ui.viewHintUnder'), null, 5200);
    }
    syncLayerRail(name);
    currentLayer = name;
    var hint = { all: 'ui.viewHintAll', ground: 'ui.viewHintGround' }[name];
    if (hint) showHint(I.t(hint), null, 4600);
    markLayerLife();
  }
  function inBurrow() {
    try { return !!(S.burrow && S.burrow().on); } catch (e) { return false; }
  }
  function pickLayer(name) { pickView(name); }



  function setCamMode(on, quiet) {
    var cam = document.querySelector('#toolbar [data-mode="view"]');
    S.setMode(on ? 'view' : 'tool');
    if (cam) {
      cam.classList.toggle('is-on', !!on);
      cam.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    document.querySelectorAll('#toolbar .tool[data-tool]').forEach(function (b) { b.classList.remove('is-on'); });
    if (!quiet) showHint(I.t(on ? 'ui.camModeHint' : 'ui.toolHintPet'), null, 4200);
  }
  function setSpeed(v) {
    speedNow = v;
    S.setTimeScale(v);
    document.querySelectorAll('[data-speed]').forEach(function (b) {
      b.classList.toggle('is-on', parseFloat(b.getAttribute('data-speed')) === v);
    });
    if (v === 0) showHint(I.t('ui.speedPaused'), null, 2600);
  }
  function toggleXray() {
    xrayOn = !!S.toggleXray();
    var b = document.getElementById('btnXray');
    if (b) { b.classList.toggle('is-on', xrayOn); b.setAttribute('aria-pressed', xrayOn ? 'true' : 'false'); }
    showHint(I.t(xrayOn ? 'ui.xrayOn' : 'ui.xrayOff'), null, 3600);
  }
  function toggleFollow() {
    followOn = !followOn;
    var c = followOn ? (S.creatures().filter(function (x) { return !x.hidden; })[0] || S.creatures()[0]) : null;
    S.setFollow(c);
    var b = document.getElementById('btnFollow');
    if (b) { b.classList.toggle('is-on', !!c); b.setAttribute('aria-pressed', c ? 'true' : 'false'); }
    showHint(I.t(c ? 'ui.followOn' : 'ui.followOff'), null, 3400);
    if (!c) followOn = false;
  }
  function resetBiomeAsk() {
    openModal('<h2>' + I.t('ui.resetBiomeTitle') + '</h2><p class="muted">' + I.t('ui.resetBiomeBody') + '</p>' +
      '<div class="modal-actions"><button class="btn btn-ghost" data-close>' + I.t('ui.close') + '</button>' +
      '<button class="btn btn-primary" id="doResetBiome">' + I.t('ui.resetBiome') + '</button></div>', function (body) {
      body.querySelector('#doResetBiome').addEventListener('click', function () {
        S.resetBiome();
        S.clear();
        closeModal();
        showToast(I.t('ui.resetBiomeDone'));
        renderAll();
      });
    });
  }

  function syncLayerRail(which) {
    var rail = document.getElementById('layerRail');
    if (!rail) return;
    rail.querySelectorAll('[data-view]').forEach(function (b) {
      var on = b.getAttribute('data-view') === which;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    markLayerLife();
  }

  /* 다른 층에 손님이 있으면 칩에 작은 점을 띄웁니다 — 구경하러 가고 싶어지도록 */
  function markLayerLife() {
    var rail = document.getElementById('layerRail');
    if (!rail) return;
    var count = { sky: 0, ground: 0, under: 0 };
    S.creatures().forEach(function (c) {
      var z = c.sp.art.zone;
      if (z === 'sky' || z === 'air' || z === 'canopy') count.sky += 1;
      else if (z === 'under' || z === 'deepwater') count.under += 1;
      else if (z !== 'flora') count.ground += 1;
    });
    rail.querySelectorAll('[data-view]').forEach(function (b) {
      var id = b.getAttribute('data-view');
      if (id === 'all') return;
      var dot = b.querySelector('.ldot');
      if (!dot) { dot = document.createElement('i'); dot.className = 'ldot'; b.appendChild(dot); }
      var n = count[id] || 0;
      dot.hidden = !(n > 0);
      dot.className = 'ldot' + (n > 1 ? ' ldot-2' : '');
    });
  }

  /* 층마다 늘 지나다니는 작은 손님 — 어느 층을 봐도 움직임이 있습니다 */
  function ensureLayerLife(force) {
    if (!state) return;
    var list = (D.AMBIENT && D.AMBIENT[E.biomeOf(state).id]) || [];
    if (!list.length) return;
    var live = S.creatures();
    var sky = 0, under = 0;
    live.forEach(function (c) {
      var z = c.sp.art.zone;
      if (z === 'sky' || z === 'air' || z === 'canopy') sky++;
      else if (z === 'under' || z === 'deepwater') under++;
    });
    var cap = force ? 2 : 1;
    list.forEach(function (id) {
      var sp = SPEC[id]; if (!sp) return;
      var z = sp.art.zone;
      var want = (z === 'sky' || z === 'air' || z === 'canopy') ? 'sky' : ((z === 'under' || z === 'deepwater') ? 'under' : null);
      if (!want) return;
      if (want === 'sky' && sky >= cap) return;
      if (want === 'under' && under >= cap) return;
      if (live.some(function (c) { return c.sp.id === id; })) return;
      var c = S.addCreature(id, { ambient: true, variant: rollVariant(SPEC[id], true) });
      if (c) c.ambient = true;
      if (c) { if (want === 'sky') sky++; else under++; }
    });
  }

  /* ── 찰나 · 사진첩 ─────────────────────────────────────── */
  function momentOf(c) {
    var z = c.sp.art.zone;
    if (c.hidden) return 'secret';
    if (c.eatDrop) return 'eat';
    if (c.anim === 'nap') return 'nap';
    if (c.anim === 'perch') return 'perch';
    if (c.anim === 'eat') return 'eat';
    if (c.anim === 'stretch') return 'stretch';
    if (z === 'water' || z === 'deepwater') return 'swim';
    if (z === 'sky' || z === 'air' || z === 'canopy') return 'fly';
    return 'pet';
  }
  function momentKey(m) {
    return 'moment' + ({ pet: 'Pet', nap: 'Nap', hop: 'Hop', eat: 'Eat', meet: 'Meet', perch: 'Perch',
      stretch: 'Stretch', swim: 'Swim', fly: 'Fly', 'new': 'New', grow: 'Grow', secret: 'Secret' }[m] || 'Pet');
  }
  function onMoment(c, kind) {
    var key = { nap: 'ui.onomaNap', stretch: 'ui.onomaStretch', hop: 'ui.onomaHop',
      swim: 'ui.onomaSwim', fly: 'ui.onomaFly', meet: 'ui.onomaMeet' }[kind];
    if (key) S.onoma(c, I.t(key));
    if (kind === 'nap') Au.snore();
    if (kind === 'swim') Au.splash();
  }

  function captureSnapshot(c, moment, silent) {
    if (!c) return null;
    var src = document.getElementById('scene');
    if (!src || !src.clientWidth || !src.clientHeight) return null;
    /* screenOf는 뷰포트 좌표(rect.left/top 포함)를 돌려주므로 캔버스 안쪽
       좌표로 바꿔야 크롭이 생물 위치와 맞습니다. */
    var rect = src.getBoundingClientRect();
    var sc = S.screenOf(c);
    var lx = sc ? sc.x - rect.left : src.clientWidth / 2;
    var ly = sc ? sc.y - rect.top : src.clientHeight / 2;
    /* 실제 백킹 스토어 배율 — 렌더러가 DPR을 1.6 등으로 캡하므로
       devicePixelRatio를 그대로 쓰면 크롭이 어긋나고 빈 띠가 생깁니다. */
    var scaleX = src.width / src.clientWidth;
    var scaleY = src.height / src.clientHeight;
    var W2 = 300, H2 = 375;
    var out = document.createElement('canvas');
    out.width = W2; out.height = H2;
    var g = out.getContext('2d');
    var cropW = Math.min(src.clientWidth, src.clientHeight * (W2 / H2)) / 1.35;
    var cropH = cropW * H2 / W2;
    var sx = Math.max(0, Math.min(src.clientWidth - cropW, lx - cropW / 2));
    var sy = Math.max(0, Math.min(src.clientHeight - cropH, ly - cropH * 0.58));
    g.fillStyle = '#e9eedd'; g.fillRect(0, 0, W2, H2);
    /* WebGL 버퍼는 합성 후 비워지므로 복사 직전에 다시 그립니다.
       이걸 빼면 배경색+글자만 있는 빈 사진이 사진첩에 저장됩니다. */
    if (S.renderOnce && !S.renderOnce()) return null;
    try { g.drawImage(src, sx * scaleX, sy * scaleY, cropW * scaleX, cropH * scaleY, 0, 0, W2, H2); } catch (e) { return null; }
    // 아래쪽 글자 띠
    var grad = g.createLinearGradient(0, H2 * 0.58, 0, H2);
    grad.addColorStop(0, 'rgba(18,26,18,0)');
    grad.addColorStop(0.45, 'rgba(18,26,18,.42)');
    grad.addColorStop(1, 'rgba(14,22,16,.88)');
    g.fillStyle = grad; g.fillRect(0, H2 * 0.58, W2, H2 * 0.42);
    var nm = state.names[c.sp.id] || I.sp(c.sp.id).name;
    g.textAlign = 'left';
    g.fillStyle = '#f8f4e6';
    g.font = '600 17px "T Serif", Georgia, serif';
    g.fillText(nm, 14, H2 - 44);
    g.font = '12px system-ui, -apple-system, sans-serif';
    g.fillStyle = 'rgba(238,240,224,.86)';
    g.fillText(I.t('ui.' + momentKey(moment)), 14, H2 - 24);
    if (c.variant) {
      var vt = I.t('ui.variant' + (c.variant.charAt(0).toUpperCase() + c.variant.slice(1)));
      g.font = '600 10px system-ui, sans-serif';
      var tw = g.measureText(vt).width + 12;
      g.fillStyle = 'rgba(246,226,168,.9)';
      var px2 = W2 - 14 - tw, py2 = 12;
      g.beginPath();
      if (g.roundRect) g.roundRect(px2, py2, tw, 18, 9); else g.rect(px2, py2, tw, 18);
      g.fill();
      g.fillStyle = '#5a4016'; g.textAlign = 'center';
      g.fillText(vt, px2 + tw / 2, py2 + 12.5);
    }
    g.textAlign = 'right';
    g.fillStyle = 'rgba(238,240,224,.6)';
    g.font = '10px system-ui, sans-serif';
    g.fillText(I.clock(Date.now()), W2 - 14, H2 - 24);
    var thumb;
    try {
      thumb = out.toDataURL('image/jpeg', 0.72);
      if (thumb.length > 88000) thumb = out.toDataURL('image/jpeg', 0.55);
      if (thumb.length > 88000) thumb = out.toDataURL('image/jpeg', 0.4);
    } catch (e) { return null; }
    var before = (state.album || []).length;
    E.addPhoto(state, { t: Date.now(), id: c.sp.id, moment: moment, variant: c.variant || '', thumb: thumb });
    lastSnapAt = Date.now();
    if (state.day) state.day.photos = (state.day.photos || 0) + 1;
    var dup = before >= 12;
    if (!silent) {
      showToast(I.t('ui.albumSaved') + (dup ? ' · ' + I.t('ui.albumFull') : ''));
      Au.shutter ? Au.shutter() : Au.blip();
    }
    checkMissions();
    persist();
    if (modalOpen && modalKind === 'camera') renderCamTab('album');
    return thumb;
  }

  function captureNow() {
    var list = (S.creatures() || []).filter(function (c) {
      if (!c || c.hidden || c.ambient || !c.sp) return false;
      var sc = S.screenOf(c);
      return sc && sc.x >= 0 && sc.x <= window.innerWidth && sc.y >= 0 && sc.y <= window.innerHeight;
    });
    if (!list.length) { showToast(I.t('ui.albumEmpty')); return null; }
    var best = list[0], bd = 1e9;
    list.forEach(function (c) {
      var sc = S.screenOf(c);
      var d = Math.abs(sc.x - window.innerWidth / 2) + Math.abs(sc.y - window.innerHeight / 2);
      if (d < bd) { bd = d; best = c; }
    });
    return captureSnapshot(best, momentOf(best));
  }


  /* ── 테라리움(병) 4종 ─────────────────────────────────── */
  function renderBiomeStrip() {
    var strip = document.getElementById('biomeStrip');
    if (!strip || !state) return;
    var cur = E.biomeOf(state).id;
    var html = '';
    D.BIOMES.forEach(function (b) {
      var info = I.t('biomes.' + b.id);
      var unlocked = E.isUnlocked(state, b.id);
      var title = (unlocked ? info.name : info.name + ' · ' + I.t('ui.biomeNeed', { n: b.cost }));
      html += '<button class="biome-btn' + (unlocked ? '' : ' is-locked') + '" data-biome="' + b.id + '"' +
        ' aria-pressed="' + (b.id === cur ? 'true' : 'false') + '" title="' + title + '">' +
        '<span class="em" aria-hidden="true">' + b.emoji + '</span>' +
        '<span class="full">' + info.short + '</span><span class="short">' + info.short + '</span>' +
        (unlocked ? '' : '<span class="lock">' + b.cost + '</span>') + '</button>';
    });
    strip.innerHTML = html;
    var panel = document.getElementById('jarPanel');
    if (panel) panel.setAttribute('data-biome', cur);
  }

  function renderEnvIfOpen() {
    if (activeTab === 'env') renderEnv();
  }

  function onBiomeTap(id) {
    if (E.isUnlocked(state, id)) {
      if (E.biomeOf(state).id === id) { showHint(I.t('biomes.' + id).desc, null, 3200); return; }
      switchBiome(id);
      return;
    }
    openBiomeUnlock(id);
  }

  function openBiomeUnlock(id) {
    var b = D.BIOMES.filter(function (x) { return x.id === id; })[0];
    if (!b) return;
    var info = I.t('biomes.' + id);
    var html = '<h2>' + I.t('ui.biomeUnlockTitle', { name: info.name }) + '</h2>';
    html += '<p class="sub">' + info.desc + '</p>';
    html += '<div class="card-soft"><div class="stat-line"><span>' + I.t('ui.dew') + '</span><b>' + state.dew + ' / ' + b.cost + '</b></div>';
    html += '<div class="stat-line"><span>' + I.t('ui.biomeTitle') + '</span><b>' + info.name + '</b></div></div>';
    html += '<p class="tiny muted" style="line-height:1.6">' + I.t('ui.biomeUnlockBody', { name: info.name, n: b.cost }) + '</p>';
    html += '<div class="modal-actions"><button class="btn btn-ghost" data-close>' + I.t('ui.cancel') + '</button>';
    html += '<button class="btn" id="doUnlock"' + (state.dew < b.cost ? ' disabled' : '') + '>' + I.t('ui.biomeUnlockGo', { n: b.cost }) + '</button></div>';
    openModal(html, function (body) {
      var btn = body.querySelector('#doUnlock');
      if (btn) btn.addEventListener('click', function () { doUnlockBiome(id); });
    });
  }

  function doUnlockBiome(id) {
    var r = E.unlockBiome(state, id);
    if (!r.ok) {
      showToast(I.t('ui.biomeNoDew', { n: r.cost || 0 }));
      return;
    }
    closeModal();
    Au.level();
    showToast(I.t('ui.biomeUnlockedToast', { name: I.t('biomes.' + id).name }), 'new');
    switchBiome(id, true);
    updateHUD();
    renderEnvIfOpen();
    saveNow();
  }

  function switchBiome(id, quiet) {
    var r = E.setBiome(state, id);
    if (!r.ok) return;
    counters.biome += 1;
    S.setBiome(id);
    S.clear();
    nextSpawnAt = Date.now() + 1200;
    E.addLog(state, { kind: 'biome', id: id }, Date.now());
    renderBiomeStrip();
    renderAll();
    updateHUD();
    if (!quiet) showToast(I.t('ui.biomeSwitchedToast', { name: I.t('biomes.' + id).name }));
    showHint(I.t('biomes.' + id).desc, null, 5000);
    persist();
    setTimeout(function () { if (state) trySpawn(true); }, 1300);
  }

  /* ── 생물 사이의 만남 · 먹이 쟁탈전 · 자연 이벤트 ──────── */
  function onMeet(a, b, kind) {
    counters.meet += 1;
    var lines = { heart: 'ui.meetHeart', note: 'ui.meetNote', greet: 'ui.meetGreet', wary: 'ui.meetWary' };
    var nmA = I.sp(a.sp.id).name, nmB = I.sp(b.sp.id).name;
    var bonus = kind === 'heart' ? 4 : 2;
    E.gain(state, bonus);
    showBubble(a, I.t(lines[kind] || 'ui.meetGreet', { a: nmA, b: nmB }), 'is-meet');
    updateHUD();
    persist();
  }

  function onScrambleWin(c) {
    counters.win += 1;
    var bonus = 6 + E.affinityLevel(state.counts[c.sp.id] || 0);
    E.gain(state, bonus);
    var sc = S.screenOf(c);
    if (sc) S.showFloat(sc.x, sc.y - 4, '+' + bonus, '#f2ddae');
    showToast(I.t('ui.scrambleWin', { name: I.sp(c.sp.id).name, n: bonus }));
    E.addLog(state, { kind: 'scramble', id: c.sp.id }, Date.now());
    updateHUD();
    persist();
  }

  function onNaturalEvent(kind) {
    var map = { rainbow: 'ui.evRainbow', swarm: 'ui.evSwarm', aurora: 'ui.evAurora' };
    if (!map[kind]) return;
    counters.event += 1;
    showBanner(I.t(map[kind]));
  }

  function onMoveProp(slotId, x, y) {
    var r = E.moveProp(state, slotId, x, y);
    if (!r.ok) return;
    counters.move += 1;
    var id = state.slots[slotId];
    Au.blip();
    if (id) showToast(I.t('ui.biomeMoved', { name: I.item(id).name }));
    renderBuildIfOpen();
    persist();
  }

  function renderBuildIfOpen() {
    if (activeTab === 'build') renderBuild();
  }

  function showBanner(html, sub) {
    notePush({ html: html, sub: sub, kind: 'card', ms: 3600, icon: '✦' });
  }

  /* 도감 마일스톤 — 새 종을 처음 기록한 순간에만, 정확히 그 수에 닿았을 때 한 번.
     기존 저장분이 이미 지나친 수는 소급해 울리지 않습니다. */
  var DEX_MILESTONES = { 10: 20, 25: 40, 50: 80, 75: 120 };
  function checkDexMilestone() {
    var col = E.collection(state);
    var reward = DEX_MILESTONES[col.got] || (col.got === col.total ? 200 : 0);
    if (!reward) return;
    E.gain(state, reward);
    showBanner(I.t('ui.dexMilestone', { n: col.got, total: col.total }),
      I.t('ui.dexMilestoneSub', { n: reward }));
    Au.level();
    updateHUD();
    persist();
  }

  /* 일정 주기로 드문·전설 손님이 깜짝 방문합니다 */
  function maybeRareGuest() {
    var now = Date.now();
    if (!nextRareAt) { nextRareAt = now + (3 + Math.random() * 2) * 60000; return; }
    if (now < nextRareAt) return;
    nextRareAt = now + (4 + Math.random() * 4) * 60000;
    var live = S.creatures().filter(function (c) { return !c.ambient; });
    if (live.length >= jarCap()) return;
    var exclude = live.map(function (c) { return c.sp.id; });
    var list = E.eligible(state, now, { exclude: exclude }).filter(function (e) {
      var sp = SPEC[e.id];
      return sp && (sp.grade === 'rare' || sp.grade === 'legend');
    });
    if (!list.length) return;
    var pickOne = list[Math.floor(Math.random() * list.length)];
    var c = S.addCreature(pickOne.id, { affinity: E.affinityLevel(state.counts[pickOne.id] || 0) });
    if (!c) return;
    counters.rare += 1;
    showBanner(I.t('ui.evGuest', { name: I.sp(pickOne.id).name }), I.t('ui.evGuestSub'));
    Au.chime();
    registerVisit(c, false);
  }

  function hourNow() { var d = new Date(); return d.getHours() + d.getMinutes() / 60; }

  function ensureDay() {
    if (E.ensureDay(state, Date.now())) {
      todayStr = E.dateKey(Date.now());
      updateHUD();
      renderAll();
      persist();
    }
  }

  function jarCap() {
    var l = D.JAR_LEVELS.filter(function (x) { return x.level === state.jarLevel; })[0] || D.JAR_LEVELS[0];
    return l.cap;
  }
  function jarRate() {
    var l = D.JAR_LEVELS.filter(function (x) { return x.level === state.jarLevel; })[0] || D.JAR_LEVELS[0];
    return l.rate;
  }

  /* ── 출현 ─────────────────────────────────────────────── */
  function trySpawn(force) {
    if (!state) return;
    if (window.__TERR_NO_SPAWN__) return;
    if (!force && Date.now() < nextSpawnAt) return;
    // 깜짝 손님(층마다 늘 있는 작은 생물)은 병의 자리를 차지하지 않습니다
    var live = S.creatures().filter(function (c) { return !c.ambient; });
    if (live.length >= jarCap()) return;
    ensureDay();
    var exclude = live.map(function (c) { return c.sp.id; });
    var res = E.pickVisitor(state, Date.now(), Math.random, { exclude: exclude, excludeRecent: lastSpawned.slice(-2) });
    nextSpawnAt = Date.now() + 3400 + Math.random() * 3600;
    if (!res) return;
    spawn(res);
  }

  /* 희귀 변종 — 낮은 확률로 빛깔이 다른 손님이 찾아옵니다 */
  function rollVariant(sp, quiet) {
    if (!sp || sp.art.zone === 'flora') return '';
    var r = Math.random();
    if (quiet) {
      if (r < 0.02) return 'golden';
      if (r < 0.035) return 'albino';
      return '';
    }
    if (r < 0.035) return 'golden';
    if (r < 0.065) return 'albino';
    var b = E.biomeOf(state).id;
    if ((b === 'forest' || b === 'pond') && r < 0.12) return 'autumn';
    if ((b === 'snow' || b === 'desert') && r < 0.12) return 'frost';
    return '';
  }
  function variantName(v) { return I.t('ui.variant' + (v.charAt(0).toUpperCase() + v.slice(1))); }

  function spawn(res) {
    var sp = SPEC[res.id]; if (!sp) return;
    if (sp.art.zone === 'flora') {
      // 식물은 손님이 아니라 포자로 와서 뿌리내린다.
      var fr = E.discover(state, sp.id, Date.now());
      if (fr.isNew) {
        Au.chime();
        showDiscovery(sp.id);
        showToast(I.t('ui.newTitle') + ' · <b>' + I.sp(sp.id).name + '</b>');
        checkDexMilestone();
        checkGoal(sp.id);
        checkMissions();
        updateHUD();
        renderIfOpen('dex'); renderIfOpen('log'); renderIfOpen('env');
        persist();
      }
      return;
    }
    var aff = E.affinityLevel(state.counts[res.id] || 0);
    var variant = rollVariant(sp);
    var c = S.addCreature(res.id, { hidden: res.hidden, affinity: aff, stayLong: aff >= 2, variant: variant });
    if (!c) return;
    if (variant) {
      c.variant = variant;
      if (E.noteVariant(state, res.id, variant)) {
        showToast(I.t('ui.variantFound', { name: I.sp(res.id).name }) + ' · ' + variantName(variant), 'new');
        Au.chime();
      }
    }
    if (sp.secret) {
      showToast(I.t('ui.secretFound', { name: I.sp(sp.id).name }), 'new');
      Au.level();
    }
    lastVisitAt = Date.now();
    lastSpawned.push(res.id);
    if (lastSpawned.length > 6) lastSpawned.shift();
    if (res.hidden) {
      Au.shock();
      showHint(I.t('ui.hiddenHint'), null, 9000);
      var btn = document.querySelector('.tool[data-tool="light"]');
      if (btn) { btn.classList.add('is-pulse'); setTimeout(function () { btn.classList.remove('is-pulse'); }, 10000); }
    }
  }

  function onReveal(c) {
    state.day.hiddenFound = (state.day.hiddenFound || 0) + 1;
    registerVisit(c, true);
    showToast(I.t('ui.hiddenFound') + ' — <b>' + I.sp(c.sp.id).name + '</b>', 'new');
    Au.chime();
    persist();
  }

  function registerVisit(c, revealed) {
    var sp = c.sp;
    if (state.tut.step === 2) { state.tut.step = 3; renderJarHint(); }
    var gBefore = E.growthStage(state, sp.id);
    var res = E.discover(state, sp.id, Date.now());
    if (res.isNew) {
      Au.chime();
      showDiscovery(sp.id);
      showToast(I.t('ui.newTitle') + ' · <b>' + I.sp(sp.id).name + '</b>');
      checkDexMilestone();
      if (!state.nameTip) {
        state.nameTip = true;
        setTimeout(function () { showToast(I.t('ui.nameTip')); }, 2600);
      }
    } else {
      Au.softChime();
    }
    var sc = S.screenOf ? S.screenOf(c) : null;
    if (sc) S.showFloat(sc.x, sc.y, '+' + res.reward, '#f2ddae');
    noteGrowth(sp.id, gBefore);
    checkGoal(sp.id);
    checkMissions();
    updateHUD();
    renderIfOpen('dex');
    renderIfOpen('log');
    renderIfOpen('env');
    persist();
  }

  function petCreature(c) {
    var now = Date.now();
    var sp = c.sp, info = I.sp(sp.id);
    var aff = E.affinityLevel(state.counts[sp.id] || 0);
    c.pet = 1.2; c.heart = 1.4; c.startle = 0;
    c.nextBlink = 3;
    S.showHeart(c.x, c.y - 0.07);
    if (!state.discovered[sp.id]) registerVisit(c, false);
    var says = info.say || [];
    var line = says[Math.min(says.length - 1, aff >= 2 ? 1 : 0)] || says[0] || '';
    var nm = state.names[sp.id];
    if (line) showBubble(c, (nm ? nm + ' · ' : '') + line, null, {
      label: '📷 ' + I.t('ui.momentCapture'),
      onClick: function () { captureSnapshot(c, momentOf(c)); }
    });
    S.onoma(c, I.t('ui.onomaPet'));
    Au.blip();
    if (now - (c.lastPet || 0) > 2400) {
      c.lastPet = now;
      var gain = 2 + aff;
      E.gain(state, gain);
      state.day.taps = (state.day.taps || 0) + 1;
      var sc = S.screenOf(c);
      S.showFloat(sc.x, sc.y - 10, '+' + gain, '#eafaff', true);
      checkMissions();
      updateHUD();
      persist();
    }
    /* 서로 다른 손님 셋과 연달아 인사하면 교감 콤보 — 한 마리만 반복해
       쓰다듬는 것으로는 채워지지 않고, 달성 후 1분은 쉽니다. */
    if (now > petCombo.coolUntil) {
      if (now > petCombo.until) { petCombo.ids = {}; petCombo.n = 0; petCombo.until = now + 20000; }
      if (!petCombo.ids[sp.id]) {
        petCombo.ids[sp.id] = 1;
        petCombo.n += 1;
        if (petCombo.n >= 3) {
          petCombo.ids = {}; petCombo.n = 0; petCombo.until = 0;
          petCombo.coolUntil = now + 60000;
          E.gain(state, 6);
          showToast(I.t('ui.petCombo', { n: 6 }), 'new');
          Au.softChime();
          updateHUD();
          persist();
        }
      }
    }
  }

  function emptyTap(nx, ny, x, y) {
    var now = Date.now();
    if (now - lastDewTap < 850) return;
    lastDewTap = now;
    E.gain(state, 1);
    state.day.taps = (state.day.taps || 0) + 1;
    S.showFloat(x, y, '+1');
    Au.drop();
    updateHUD();
    checkMissions();
    persist();
  }

  function dewTap(x, y) {
    var gain = 4 + Math.floor(Math.random() * 4);
    E.gain(state, gain);
    S.showFloat(x, y, '+' + gain, '#cfeaf0', true);
    S.dewBurst(x, y);
    Au.drop();
    updateHUD();
    checkMissions();
    persist();
  }

  function giftTap(gift, x, y) {
    collectGift(gift, false);
    S.showFloat(x, y - 8, '+' + I.souvenir(gift).name);
  }

  function collectGift(gift, silent) {
    var r = E.collectGift(state, gift, Date.now());
    if (!r) return;
    var nm = I.souvenir(gift).name;
    if (r.isNew) {
      Au.gift();
      showToast(I.t('ui.giftNew') + ' — <b>' + nm + '</b>');
    } else if (!silent) {
      Au.softChime();
      showToast(I.t('ui.giftToast', { name: nm }));
    }
    checkMissions();
    renderIfOpen('log');
    persist();
  }

  function onLeave(c) {
    setTimeout(markLayerLife, 400);
    if (!c || !c.sp) return;
    var sp = c.sp;
    if (sp.art.zone === 'flora') return;
    var aff = E.affinityLevel(state.counts[sp.id] || 0);
    var chance = 0.26 + (sp.grade === 'rare' ? 0.18 : 0) + (sp.grade === 'legend' ? 0.4 : 0) + aff * 0.14;
    if (aff >= 2) chance = 1;
    if (Math.random() < chance) {
      S.addGift(sp.gift, c.x, c.y);
      Au.softChime();
    }
  }

  function doSpray(nx, ny) {
    var now = Date.now();
    if (now - lastSprayAt < 200) return;
    lastSprayAt = now;
    E.spray(state, now);
    Au.spray();
    updateHUD();
    if (activeTab === 'env') renderEnv();
    checkMissions();
    persist();
  }

  function doDrop(nx, ny, hit) {
    if (!selectedFood) { openFoodPicker(); return; }
    // 먹이는 병 바닥까지 떨어집니다. 허공을 누르면 앞쪽 흙 위에, 연못을 누르면 물속에 내려앉습니다.
    var landY = Math.max(ny, 0.79);
    if (!(nx > 0.62 && ny > 0.83)) landY = Math.min(landY, 0.930);
    var res = E.feed(state, selectedFood, nx, landY, Date.now());
    if (!res.ok) {
      showToast(I.t('ui.feedEmpty'));
      openShop('food');
      return;
    }
    S.feedAt(nx, landY, selectedFood, hit, res.id);
    Au.drop();
    if (!state.inventory[selectedFood]) ensureFoodSelection();
    if (state.tut.step === 1) { state.tut.step = 2; }
    updateHUD();
    renderIfOpen('shop');
    renderJarHint();
    persist();
  }

  function doBite(dropId, c) {
    var eaten = E.bite(state, dropId, Date.now());
    if (!eaten) return;
    c.hunger = Math.max(0, (c.hunger || 0) - 0.34);
    var gBefore = E.growthStage(state, c.sp.id);
    E.feedCount(state, c.sp.id);
    S.onoma(c, I.t('ui.onomaEat'));
    Au.crunch();
    // 먹이 한 입마다 이슬이 맺히고, 단골일수록 조금 더 줍니다.
    var aff = E.affinityLevel(state.counts[c.sp.id] || 0);
    var gain = 2 + aff;
    E.gain(state, gain);
    c.heart = Math.max(c.heart, 1.2);
    c.pet = Math.max(c.pet, 0.5);
    var sc = S.screenOf(c);
    if (sc) S.showFloat(sc.x, sc.y - 12, I.t('ui.eat') + ' +' + gain, '#efddaa');
    S.showHeart(c.x, c.y - 0.06);
    Au.blip();
    if (eaten.bites <= 0) { if (S.removeFood) S.removeFood(dropId); }
    if (eaten.bites <= 0 && aff >= 2) c.life += 12; // 단골은 먹고 나서 조금 더 머뭅니다
    noteGrowth(c.sp.id, gBefore);
    updateHUD();
    persist();
  }

  /* ── 목표/미션 ─────────────────────────────────────────── */
  /* 아기 → 어린이 → 어른: 자라는 순간을 일지와 알림으로 남깁니다 */
  function noteGrowth(id, before) {
    var after = E.growthStage(state, id);
    if (after <= before) return;
    var nm = state.names[id] || I.sp(id).name;
    showToast(I.t('ui.growthUp', { name: nm, stage: I.t('ui.growth' + after) }), 'new');
    E.addLog(state, { kind: 'grow', id: id }, Date.now());
    var c = S.creatures().filter(function (x) { return x.sp.id === id; })[0];
    if (c) S.onoma(c, I.t('ui.onomaGrow'));
    var sc = c ? S.screenOf(c) : null;
    if (sc) S.heartBurst ? S.heartBurst(sc.x, sc.y) : null;
    renderIfOpen('log');
    renderIfOpen('dex');
  }

  function checkGoal(id) {
    if (state.goal !== id || state.day.goalDone) return;
    state.day.goalDone = true;
    E.gain(state, 80);
    E.addLog(state, { kind: 'goal', id: id }, Date.now());
    showToast(I.t('ui.goalDone') + ' — <b>' + I.sp(id).name + '</b> +80');
    Au.softChime();
  }

  function checkMissions() {
    var done = E.checkMissions(state, Date.now());
    if (!done.length) return;
    done.forEach(function (id) {
      if (id === 'all') {
        showToast(I.t('ui.missionAll'), 'new');
        E.addLog(state, { kind: 'mission', id: 'all' }, Date.now());
      } else {
        var m = E.MISSIONS[id];
        showToast(I.t('ui.missionDone', { name: I.t('missions.' + id + '.name'), n: m.reward }));
        E.addLog(state, { kind: 'mission', id: id }, Date.now());
      }
    });
    Au.softChime();
    updateHUD();
    renderIfOpen('env');
    renderIfOpen('log');
  }

  /* ── 패널 ─────────────────────────────────────────────── */
  function setTab(tab, opts) {
    opts = opts || {};
    activeTab = tab;
    if (window.TScene) window.TScene.buildMode(tab === 'build');
    updatePanelChrome();
    if (opts.open || window.innerWidth < 900) openPanel();
    var pb = document.getElementById('panelBody');
    if (pb) pb.scrollTop = 0;
    renderTab(tab);
  }

  function updatePanelChrome() {
    var tab = activeTab;
    document.querySelectorAll('#panelTabs button').forEach(function (b) {
      b.setAttribute('aria-selected', b.getAttribute('data-tab') === tab ? 'true' : 'false');
    });
    document.querySelectorAll('.pane').forEach(function (p) {
      p.hidden = p.getAttribute('data-pane') !== tab;
    });
    var titles = { env: 'ui.tabEnv', shop: 'ui.tabShop', build: 'ui.tabBuild', dex: 'ui.tabDex', log: 'ui.tabLog' };
    document.getElementById('panelTitle').textContent = I.t(titles[tab]);
    document.querySelectorAll('#mobileBar button').forEach(function (b) {
      b.classList.toggle('is-on', b.getAttribute('data-mtab') === tab);
    });
  }
  function openPanel() {
    panelOpen = true;
    document.getElementById('panel').classList.add('open');
  }
  function closePanel() {
    panelOpen = false;
    if (window.TScene) window.TScene.buildMode(false);
    document.getElementById('panel').classList.remove('open');
    document.querySelectorAll('#mobileBar button').forEach(function (b) { b.classList.remove('is-on'); });
  }
  /* 받침에 맞춰 조사를 고릅니다: 이끼 바위를 / 나뭇가지를 */
  function josa(word, withFinal, noFinal) {
    if (!word) return noFinal;
    var ch = word.charCodeAt(word.length - 1);
    if (ch < 0xAC00 || ch > 0xD7A3) return withFinal + '(' + noFinal + ')';
    return ((ch - 0xAC00) % 28) ? withFinal : noFinal;
  }

  function renderTab(tab) {
    if (tab === 'env') renderEnv();
    else if (tab === 'shop') renderShop();
    else if (tab === 'build') renderBuild();
    else if (tab === 'dex') renderDex();
    else if (tab === 'log') renderLog();
  }
  function renderIfOpen(tab) {
    if (activeTab === tab && !document.querySelector('.pane[data-pane="' + tab + '"]').hidden) renderTab(tab);
  }
  function renderAll() {
    updateHUD();
    renderBiomeStrip();
    renderTab(activeTab);
    renderJarHint();
  }


  function weatherIconId(w) {
    return { sun: '#i-sun', rain: '#i-rain', night: '#i-moon', fog: '#i-fog', snow: '#i-snow' }[w] || '#i-sun';
  }
  function timeLabel() {
    var ph = S.timePhase();
    return I.t({ dawn: 'ui.timeDawn', morning: 'ui.timeMorning', noon: 'ui.timeNoon', sunset: 'ui.timeSunset', evening: 'ui.timeEvening', night: 'ui.timeNight' }[ph]);
  }

  function updateHUD() {
    if (!state) return;
    var dv = document.getElementById('dewVal');
    if (dv.textContent !== String(state.dew)) {
      dv.textContent = state.dew;
      var pill = dv.closest('.dew-pill');
      pill.classList.remove('is-gain');
      void pill.offsetWidth;
      pill.classList.add('is-gain');
    }
    var wn = document.getElementById('weatherName');
    if (wn) wn.textContent = I.weather(state.weather);
    var wi = document.getElementById('weatherIcon');
    if (wi) wi.setAttribute('href', weatherIconId(state.weather));
    updateFoodBadge();
    renderJarHint();
  }
  function updateFoodBadge() {
    var badge = document.getElementById('foodBadge');
    var count = selectedFood ? (state.inventory[selectedFood] || 0) : 0;
    if (count > 0) { badge.hidden = false; badge.textContent = count; }
    else badge.hidden = true;
  }
  function updateClock() {
    var el = document.getElementById('clock');
    if (!el) return;
    var tone = timeLabel();
    el.textContent = (I.lang() === 'ko' ? '관측 ' : 'Local ') + I.clock(Date.now()) + ' · ' + tone;
    S.setHour(hourNow());
  }
  function updateEnvLive() {
    var hum = document.getElementById('humVal');
    if (hum && !document.querySelector('.pane[data-pane="env"]').hidden) {
      hum.textContent = Math.round(E.humidityNow(state, Date.now())) + '%';
      var pos = document.getElementById('posVal');
      if (pos) pos.textContent = E.eligible(state, Date.now()).length + I.t('ui.possibleUnit');
    }
    updateClock();
  }

  function setTool(tool) {
    if (inBurrow()) {
      S.exitBurrow(false);
      syncLayerRail('ground');
      currentLayer = 'ground';
    }
    document.querySelectorAll('#toolbar .tool').forEach(function (b) {
      var on = b.getAttribute('data-tool') === tool;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      if (b.getAttribute('data-mode') === 'view') {
        b.classList.remove('is-on'); b.setAttribute('aria-pressed', 'false');
      }
    });
    document.getElementById('jarPanel').setAttribute('data-tool', tool);
    S.setMode('tool');
    S.setTool(tool);
    if (tool === 'food') {
      if (!selectedFood) { openFoodPicker(); return; }
    }
    var hintKey = { pet: 'ui.toolHintPet', spray: 'ui.toolHintSpray', food: 'ui.toolHintFood', light: 'ui.toolHintLight',
                    dig: 'ui.toolHintDig', fill: 'ui.toolHintFill', plant: 'ui.toolHintPlant', water: 'ui.toolHintWater' }[tool];
    if (tool === 'light' && !(state.weather === 'night' || state.weather === 'fog' || S.isNightLook())) {
      showHint(I.t('ui.toolHintLight'), null, 4500);
    } else if (hintKey) {
      showHint(I.t(hintKey), null, 4200);
    }
  }

  /* ── 힌트 — 알림 큐 하나로 ─────────────────────────────── */
  function showHint(text, action, ms) {
    if (ms) notePush({ html: text, kind: 'hint', ms: Math.max(1800, ms) });
    else noteSetPin({ html: text, action: action, kind: 'task' });
  }
  function renderJarHint() {
    if (!state) return;
    if (!noteWrap) return;
    /* 탐사정·지하 탐험 중에는 지표용 안내를 띄우지 않습니다 (조종석을 가리지 않게) */
    try {
      if (S.craftState && S.craftState().on) { noteSetPin(null); return; }
      if (S.burrow && S.burrow().on) { noteSetPin(null); return; }
    } catch (e) {}
    // 튜토리얼 우선
    if (state.tut.step === 0) {
      showHint(I.t('ui.tutPlace'), { label: I.t('ui.tabBuild'), onClick: function () { setTab('build', { open: true }); } });
      return;
    }
    if (state.tut.step === 1) {
      showHint(I.t('ui.tutFeed'), { label: I.t('ui.toolFood'), onClick: function () { setTool('food'); openFoodPicker(); } });
      return;
    }
    if (state.tut.step === 2) {
      showHint(I.t('ui.tutWait'));
      return;
    }
    var hidden = S.creatures().some(function (c) { return c.hidden; });
    if (hidden) {
      showHint(I.t('ui.hiddenHint'), { label: I.t('ui.toolLight'), onClick: function () { setTool('light'); } });
      return;
    }
    // 층 구경 안내 (한 번만)
    if (state.tut.step >= 3 && !state.layerIntro) {
      state.layerIntro = true;
      persist();
      showHint(I.t('ui.layerIntro'), { label: I.t('ui.layerSky'), onClick: function () { pickLayer('sky'); } });
      return;
    }
    /* 도구 안내는 도구를 고를 때 한 번만 짧게 보여 줍니다 (늘 떠 있지 않게) */
    noteSetPin(null);
  }

  /* ── 환경 패널 ────────────────────────────────────────── */
  function renderEnv() {
    var el = document.getElementById('paneEnv');
    if (!el) return;
    var now = Date.now();
    var hum = Math.round(E.humidityNow(state, now));
    var w = D.WEATHERS.filter(function (x) { return x.id === state.weather; })[0] || D.WEATHERS[0];
    var poss = E.eligible(state, now).length;
    var col = E.collection(state);
    var nx = E.nextJar(state);
    var goalSp = SPEC[state.goal] || D.SPECIES[0];
    var goalInfo = I.sp(goalSp.id);
    var goalDone = state.day.goalDone;

    var html = '';
    html += '<div class="card-soft biome-card-wrap"><div class="sec-title" style="margin-top:0"><h3>' + I.t('ui.biomeTitle') + '</h3><small>' + I.t('ui.biomeSub') + '</small></div>';
    html += '<div class="biome-grid">';
    var curB = E.biomeOf(state).id;
    D.BIOMES.forEach(function (b) {
      var info = I.t('biomes.' + b.id);
      var un = E.isUnlocked(state, b.id);
      var isCur = b.id === curB;
      html += '<button class="biome-card' + (isCur ? ' is-on' : '') + (un ? '' : ' is-locked') + '" data-biome="' + b.id + '" aria-pressed="' + isCur + '">';
      html += '<span class="bc-em" aria-hidden="true">' + b.emoji + '</span><b>' + info.short + '</b>';
      html += '<small>' + (isCur ? I.t('ui.biomeCurrent') : (un ? I.t('ui.biomeChange') : I.t('ui.biomeNeed', { n: b.cost }))) + '</small></button>';
    });
    html += '</div></div>';
    html += '<div class="sec-title"><h3>' + I.t('ui.weatherTitle') + '</h3><small>' + I.t('ui.weatherSub') + '</small></div>';
    html += '<div class="card-soft"><div class="weather-grid">';
    D.WEATHERS.forEach(function (x) {
      html += '<button class="weather-btn" data-w="' + x.id + '" aria-pressed="' + (x.id === state.weather) + '">' +
        '<svg aria-hidden="true"><use href="' + weatherIconId(x.id) + '"/></svg><span>' + I.weather(x.id) + '</span></button>';
    });
    html += '</div><p class="weather-note">' + I.t('weather.' + state.weather + '.desc') + '</p></div>';

    html += '<div class="card-soft"><div class="sec-title" style="margin-top:0"><h3>' + I.t('ui.nowTitle') + '</h3><small>' + timeLabel() + '</small></div>';
    html += '<div class="stat-line"><span>' + I.t('ui.humidity') + '</span><b id="humVal">' + hum + '%</b></div>';
    html += '<div class="stat-line"><span>' + I.t('ui.light') + '</span><b>' + Math.round(w.light * (S.timePhase() === 'night' ? 0.15 : 1)) + '%</b></div>';
    html += '<div class="stat-line"><span>' + I.t('ui.possible') + '</span><b id="posVal">' + poss + I.t('ui.possibleUnit') + '</b></div>';
    html += '<div class="meter"><i style="width:' + col.pct + '%"></i></div>';
    html += '<div class="stat-line" style="padding-top:8px"><span>' + I.t('ui.collection') + '</span><b>' + col.got + ' / ' + col.total + ' · ' + col.pct + '%</b></div>';
    html += '</div>';

    html += '<p class="tab-disclaimer">' + I.t('guide.disclaimer') + '</p>';
    html += '<div class="card-soft"><div class="jar-line"><b>' + I.t('jarLevels.' + state.jarLevel) + ' · ' + I.t('ui.jarLevel') + ' ' + state.jarLevel + '</b>';
    if (nx) html += '<button class="btn" id="btnUpgrade"' + (state.dew < nx.cost ? ' disabled' : '') + '>' + I.t('ui.upgrade') + '</button>';
    html += '</div>';
    if (nx) {
      html += '<p class="tiny muted" style="margin:6px 0 0">' + I.t('ui.upgradeBenefit', { cap: nx.cap, rate: Math.round((nx.rate - 1) * 100) }) + '</p>';
      html += '<div class="stat-line"><span>' + I.t('ui.dew') + '</span><b class="' + (state.dew < nx.cost ? 'muted' : '') + '">' + I.t('ui.upgradeNeed', { n: nx.cost }) + '</b></div>';
    } else {
      html += '<p class="tiny muted" style="margin:6px 0 0">' + I.t('ui.upgradeMax') + '</p>';
    }
    html += '</div>';

    html += '<div class="card-soft goal' + (goalDone ? ' is-done' : '') + '"><div class="goal-art"><canvas id="goalArt" width="108" height="108"></canvas></div>';
    html += '<div class="goal-txt"><b>' + (goalDone ? '✓ ' : '') + goalInfo.name + '</b><small>' + I.t('ui.goalTitle') + ' · ' + I.t('ui.goalReward', { n: 80 }) + '</small>';
    html += '<p class="tiny muted" style="margin:4px 0 0;line-height:1.5">' + goalInfo.hint + '</p></div></div>';

    html += '<div class="card-soft"><div class="sec-title" style="margin-top:0"><h3>' + I.t('ui.missionTitle') + '</h3><small>' + I.t('ui.missionBonus') + '</small></div>';
    state.missions.forEach(function (mid) {
      var ms = E.missionState(state, mid);
      if (!ms) return;
      var m = I.t('missions.' + mid);
      var icon = { visit: '#i-leaf', spray: '#i-spray', dew: '#i-drop', gift: '#i-jar', 'new': '#i-book', photo: '#i-camera' }[mid] || '#i-leaf';
      html += '<div class="mission' + (ms.done ? ' is-done' : '') + '"><span class="mission-ico"><svg><use href="' + icon + '"/></svg></span>';
      html += '<span class="mission-txt"><b>' + m.name + '</b><small>' + m.desc + '</small></span>';
      html += '<span class="mission-bar"><span class="meter"><i style="width:' + Math.round(ms.cur / ms.goal * 100) + '%"></i></span><em>' + ms.cur + '/' + ms.goal + '</em></span></div>';
    });
    html += '</div>';

    el.innerHTML = html;

    el.querySelectorAll('.weather-btn').forEach(function (b) {
      b.addEventListener('click', function () { setWeather(b.getAttribute('data-w')); });
    });
    el.querySelectorAll('.biome-card').forEach(function (b) {
      b.addEventListener('click', function () { onBiomeTap(b.getAttribute('data-biome')); });
    });
    var up = document.getElementById('btnUpgrade');
    if (up) up.addEventListener('click', upgradeJar);
    drawGoalArt();
  }

  function drawGoalArt() {
    var cv = document.getElementById('goalArt');
    if (!cv) return;
    var sp = SPEC[state.goal]; if (!sp) return;
    cv.width = 108; cv.height = 108;
    var c = cv.getContext('2d');
    c.setTransform(2, 0, 0, 2, 0, 0);
    A.drawPortrait(c, sp, 54, 54, 0.6);
    if (!state.day.goalDone) {
      c.globalCompositeOperation = 'source-atop';
      c.fillStyle = 'rgba(66,70,58,.86)';
      c.fillRect(0, 0, 54, 54);
      c.globalCompositeOperation = 'source-over';
      c.fillStyle = 'rgba(250,246,230,.8)';
      c.font = '600 22px Georgia, serif';
      c.textAlign = 'center';
      c.fillText('?', 27, 34);
    } else {
      c.fillStyle = 'rgba(250,248,235,.45)';
      c.fillRect(0, 0, 54, 54);
    }
  }

  function setWeather(w) {
    if (state.weather === w) return;
    state.weather = w;
    S.setWeather(w, true);
    Au.setWeather(w);
    Au.weather();
    updateHUD();
    renderEnv();
    renderJarHint();
    saveNow();
  }

  function upgradeJar() {
    var r = E.upgrade(state);
    if (!r.ok) {
      showToast(r.reason === 'max' ? I.t('ui.upgradeMax') : I.t('ui.noDew'));
      return;
    }
    Au.level();
    showToast(I.t('ui.levelToast', { level: r.level }));
    E.addLog(state, { kind: 'level', level: r.level }, Date.now());
    updateHUD();
    renderEnv();
    renderLog();
    saveNow();
  }

  /* ── 상점 ─────────────────────────────────────────────── */
  function openShop(seg) {
    if (seg) shopTab = seg;
    setTab('shop', { open: true });
  }
  function renderShop() {
    var el = document.getElementById('paneShop');
    if (!el) return;
    var html = '';
    html += '<div class="shop-seg"><button data-seg="prop" aria-selected="' + (shopTab === 'prop') + '">' + I.t('ui.shopProps') + '</button>';
    html += '<button data-seg="food" aria-selected="' + (shopTab === 'food') + '">' + I.t('ui.shopFoods') + '</button></div>';
    html += '<div class="shop-list">';
    D.ITEMS.filter(function (it) { return it.type === shopTab; }).forEach(function (it) {
      var info = I.item(it.id);
      var placed = Object.keys(state.slots).some(function (k) { return state.slots[k] === it.id; });
      var ownedProp = it.type === 'prop' && ((state.inventory[it.id] || 0) > 0 || placed
        || (E.isPlaced && E.isPlaced(state, it.id)));
      var count = state.inventory[it.id] || 0;
      var tags = it.tags.map(function (t) {
        return '<span class="tag ' + (it.type === 'food' ? 'food' : '') + '">' + (it.type === 'food' ? I.foodTag(t) : I.propTag(t)) + '</span>';
      }).join('');
      html += '<div class="shop-item' + (ownedProp ? ' is-owned' : '') + '">';
      html += '<span class="item-art"><canvas data-icon="' + it.id + '" width="92" height="92"></canvas></span>';
      html += '<div class="item-info"><b>' + info.name + (it.type === 'food' && count ? ' · ' + I.t('ui.foodLeft', { n: count }) : '') + '</b><p>' + info.blurb + '</p><div class="tags">' + tags + '</div></div>';
      html += '<div class="item-act"><span class="price' + (state.dew < it.price ? ' is-short' : '') + '"><svg><use href="#i-drop"/></svg>' + it.price + '</span>';
      if (it.type === 'prop') {
        if (placed) html += '<button class="buy owned" disabled>' + I.t('ui.placed') + '</button>';
        else if (ownedProp) html += '<button class="buy" data-act="arrange" data-id="' + it.id + '">' + I.t('ui.use') + '</button>';
        else html += '<button class="buy" data-act="buy" data-id="' + it.id + '">' + I.t('ui.buy') + '</button>';
      } else {
        html += '<button class="buy" data-act="buy" data-id="' + it.id + '">' + I.t('ui.buy') + '</button>';
      }
      html += '</div></div>';
    });
    html += '</div>';
    el.innerHTML = html;
    el.querySelectorAll('.shop-seg button').forEach(function (b) {
      b.addEventListener('click', function () { shopTab = b.getAttribute('data-seg'); renderShop(); });
    });
    el.querySelectorAll('canvas[data-icon]').forEach(function (cv) {
      var item = ITEM[cv.getAttribute('data-icon')];
      var c = cv.getContext('2d');
      c.setTransform(2, 0, 0, 2, 0, 0);
      A.drawIcon(c, item, 23, 25, 46);
    });
  }

  function buyItem(id) {
    var it = ITEM[id];
    if (!it) return;
    var r = E.buy(state, id);
    if (!r.ok) {
      showToast(r.reason === 'owned' ? I.t('ui.alreadyOwn') : I.t('ui.noDew'));
      return;
    }
    Au.buy();
    state.tut.step = Math.max(state.tut.step, 0);
    showToast(it.type === 'prop' ? I.t('ui.boughtToast', { name: I.item(id).name }) : I.t('ui.boughtFoodToast', { name: I.item(id).name }));
    if (it.type === 'food') ensureFoodSelection();
    updateHUD();
    renderShop();
    renderBuild();
    saveNow();
  }

  /* ── 배치 ─────────────────────────────────────────────── */
  function renderBuild() {
    var el = document.getElementById('paneBuild');
    if (!el) return;
    var html = '<div class="sec-title"><small>' + I.t('ui.buildSub') + '</small></div><div class="slot-list">';
    D.SLOTS.forEach(function (slot) {
      var id = state.slots[slot.id];
      var it = id ? ITEM[id] : null;
      html += '<div class="slot-row"><span class="slot-art">';
      if (it) html += '<canvas data-slot-icon="' + slot.id + '" width="80" height="80"></canvas>';
      else html += '<svg style="color:#a3a392"><use href="#i-leaf"/></svg>';
      html += '</span><span class="slot-name"><b>' + I.t('slot.' + slot.id) + '</b><small>' + (it ? I.item(id).name : I.t('ui.slotEmpty')) + '</small></span>';
      html += '<button class="btn btn-ghost btn-sm" data-slot="' + slot.id + '">' + (it ? I.t('ui.change') : I.t('ui.use')) + '</button></div>';
    });
    html += '</div>';
    html += '<p class="tiny muted" style="margin:6px 0 0;line-height:1.6">' + I.t('ui.biomeDragHint') + '</p>';
    var foodCount = 0;
    Object.keys(state.inventory).forEach(function (id) { if (ITEM[id] && ITEM[id].type === 'food') foodCount += state.inventory[id]; });
    html += '<div class="feed-row"><div class="jar-line"><b>' + I.t('ui.feedTitle') + '</b><span class="tiny muted">' + I.t('ui.feedSub') + '</span></div>';
    html += '<div class="jar-line" style="margin-top:8px"><span class="tiny">' + I.t('ui.feedLeft', { n: foodCount }) + '</span>';
    html += '<button class="btn btn-sm" data-act="feedpick">' + I.t('ui.toolFood') + '</button></div></div>';
    el.innerHTML = html;
    el.querySelectorAll('canvas[data-slot-icon]').forEach(function (cv) {
      var id = state.slots[cv.getAttribute('data-slot-icon')];
      var c = cv.getContext('2d');
      c.setTransform(2, 0, 0, 2, 0, 0);
      A.drawIcon(c, ITEM[id], 20, 24, 40);
    });
    el.querySelectorAll('[data-slot]').forEach(function (b) {
      b.addEventListener('click', function () { openSlotPicker(b.getAttribute('data-slot')); });
    });
    var fp = el.querySelector('[data-act="feedpick"]');
    if (fp) fp.addEventListener('click', openFoodPicker);
  }

  function openSlotPicker(slotId) {
    var slot = D.SLOTS.filter(function (s) { return s.id === slotId; })[0];
    if (!slot) return;
    var current = state.slots[slotId];
    var owned = D.ITEMS.filter(function (it) {
      if (it.type !== 'prop') return false;
      var have = (state.inventory[it.id] || 0) > 0 || current === it.id;
      if (!have) return false;
      return it.slots.some(function (t) { return slot.tags.indexOf(t) >= 0; });
    });
    var html = '<h2>' + I.t('ui.pickTitle') + '</h2><p class="sub">' + I.t('slot.' + slotId) + '</p>';
    if (!owned.length && !current) {
      html += '<p class="muted" style="font-size:13px">' + I.t('ui.pickEmpty') + '</p>';
    } else {
      html += '<div class="shop-list">';
      if (current) {
        html += '<div class="shop-item"><span class="item-art"><canvas data-pick-icon="' + current + '" width="92" height="92"></canvas></span><div class="item-info"><b>' + I.item(current).name + '</b><p>' + I.item(current).blurb + '</p></div><div class="item-act"><button class="buy owned" data-act="clear">' + I.t('ui.remove') + '</button></div></div>';
      }
      owned.forEach(function (it) {
        if (it.id === current) return;
        html += '<div class="shop-item"><span class="item-art"><canvas data-pick-icon="' + it.id + '" width="92" height="92"></canvas></span><div class="item-info"><b>' + I.item(it.id).name + '</b><p>' + I.item(it.id).blurb + '</p></div><div class="item-act"><button class="buy" data-act="place" data-id="' + it.id + '">' + I.t('ui.use') + '</button></div></div>';
      });
      html += '</div>';
    }
    html += '<div class="modal-actions"><button class="btn btn-ghost" data-close>' + I.t('ui.close') + '</button></div>';
    openModal(html, function (body) {
      body.querySelectorAll('canvas[data-pick-icon]').forEach(function (cv) {
        var id = cv.getAttribute('data-pick-icon');
        var c = cv.getContext('2d');
        c.setTransform(2, 0, 0, 2, 0, 0);
        A.drawIcon(c, ITEM[id], 23, 26, 46);
      });
      body.querySelectorAll('[data-act="place"]').forEach(function (b) {
        b.addEventListener('click', function () { doPlace(slotId, b.getAttribute('data-id')); });
      });
      var cl = body.querySelector('[data-act="clear"]');
      if (cl) cl.addEventListener('click', function () { doRemove(slotId); });
    });
  }

  function doPlace(slotId, itemId) {
    var r = E.place(state, slotId, itemId);
    if (!r.ok) {
      showToast(I.t('ui.incompatible'));
      return;
    }
    Au.buy();
    var placedName = I.item(itemId).name;
    showToast(I.t('ui.placedToast', { name: placedName }).replace('을(를)', josa(placedName, '을', '를')));
    if (state.tut.step === 0) state.tut.step = 1;
    closeModal();
    updateHUD();
    renderBuild();
    renderShop();
    renderJarHint();
    saveNow();
  }
  function doRemove(slotId) {
    var id = state.slots[slotId];
    var r = E.removeProp(state, slotId);
    if (r.ok) showToast(I.t('ui.removedToast', { name: I.item(id).name }));
    closeModal();
    renderBuild();
    renderShop();
    saveNow();
  }

  function ensureFoodSelection() {
    var foods = Object.keys(state.inventory).filter(function (id) { return ITEM[id] && ITEM[id].type === 'food' && state.inventory[id] > 0; });
    if (selectedFood && (state.inventory[selectedFood] || 0) > 0) return;
    selectedFood = foods[0] || null;
    updateFoodBadge();
  }
  function openFoodPicker() {
    ensureFoodSelection();
    var foods = Object.keys(state.inventory).filter(function (id) { return ITEM[id] && ITEM[id].type === 'food' && state.inventory[id] > 0; });
    var html = '<h2>' + I.t('ui.feedPickTitle') + '</h2><p class="sub">' + I.t('ui.feedSub') + '</p>';
    if (!foods.length) {
      html += '<p class="muted" style="font-size:13px">' + I.t('ui.feedEmpty') + '</p>';
      html += '<div class="modal-actions"><button class="btn btn-ghost" data-close>' + I.t('ui.close') + '</button><button class="btn" id="goShop">' + I.t('ui.tabShop') + '</button></div>';
    } else {
      html += '<div class="shop-list">';
      foods.forEach(function (id) {
        html += '<div class="shop-item"><span class="item-art"><canvas data-food-icon="' + id + '" width="92" height="92"></canvas></span><div class="item-info"><b>' + I.item(id).name + '</b><p>' + I.item(id).blurb + '</p></div><div class="item-act"><button class="buy" data-food="' + id + '">' + I.t('ui.foodLeft', { n: state.inventory[id] }) + '</button></div></div>';
      });
      html += '</div><div class="modal-actions"><button class="btn btn-ghost" data-close>' + I.t('ui.close') + '</button></div>';
    }
    openModal(html, function (body) {
      body.querySelectorAll('canvas[data-food-icon]').forEach(function (cv) {
        var id = cv.getAttribute('data-food-icon');
        var c = cv.getContext('2d');
        c.setTransform(2, 0, 0, 2, 0, 0);
        A.drawFood(c, id, 23, 26, 2.1);
      });
      body.querySelectorAll('[data-food]').forEach(function (b) {
        b.addEventListener('click', function () {
          selectedFood = b.getAttribute('data-food');
          closeModal();
          setTool('food');
          showHint(I.t('ui.toolHintFood'), null, 4500);
          updateFoodBadge();
          if (state.tut.step === 1) { /* 안내 유지 */ }
        });
      });
      var gs = body.querySelector('#goShop');
      if (gs) gs.addEventListener('click', function () { closeModal(); setTab('shop', { open: true }); shopTab = 'food'; renderShop(); });
    });
  }

  /* ── 도감 ─────────────────────────────────────────────── */
  function renderDex() {
    var el = document.getElementById('paneDex');
    if (!el) return;
    var col = E.collection(state);
    var html = '<div class="dex-head"><div><div class="big">' + col.got + ' / ' + col.total + '</div><div class="pct">' + I.t('ui.collection') + ' · ' + col.pct + '%</div></div>';
    var secretAll = D.SPECIES.filter(function (s) { return s.secret; });
    var secretGot = secretAll.filter(function (s) { return state.discovered[s.id]; }).length;
    html += '<div class="tiny muted" style="text-align:right">' + I.t('grade.common') + ' ' + col.byGrade.common + ' · ' + I.t('grade.rare') + ' ' + col.byGrade.rare + ' · ' + I.t('grade.legend') + ' ' + col.byGrade.legend;
    html += '<br><span class="secret-count">🔍 ' + I.t('ui.secretTitle') + ' ' + secretGot + '/' + secretAll.length + '</span></div></div>';
    html += '<div class="meter" style="margin:0 0 12px"><i style="width:' + col.pct + '%"></i></div>';
    /* 교배 · 변종 수집 진행도 */
    var bs = E.breedStats(state);
    html += '<div class="breed-bar"><div><b>🧬 ' + I.t('ui.breedTitle') + '</b><small>' +
      I.t('ui.breedProgressShort', { hybrids: bs.hybrids, total: bs.hybridTotal, eggs: bs.eggs }) + '</small></div>' +
      '<button class="btn btn-sm" id="dexBreed">' + I.t('ui.breedOpen') + '</button></div>';
    html += '<div class="dex-filters">';
    [['all', I.t('ui.filterAll')], ['common', I.t('ui.filterCommon')], ['rare', I.t('ui.filterRare')], ['legend', I.t('ui.filterLegend')]].forEach(function (f) {
      html += '<button data-f="' + f[0] + '" aria-pressed="' + (dexFilter === f[0]) + '">' + f[1] + '</button>';
    });
    html += '<button data-f="unseen" aria-pressed="' + dexUnseen + '">' + I.t('ui.undiscoveredOnly') + '</button></div>';
    html += '<div class="dex-grid">';
    var list = D.SPECIES.filter(function (s) {
      if (dexUnseen && state.discovered[s.id]) return false;
      if (dexFilter !== 'all' && s.grade !== dexFilter) return false;
      return true;
    });
    if (!list.length) html += '<div class="dex-empty">' + I.t('ui.dexSub') + '</div>';
    list.forEach(function (s) {
      var got = !!state.discovered[s.id];
      var info = I.sp(s.id);
      html += '<button class="dex-cell' + (got ? '' : ' is-locked') + '" data-id="' + s.id + '" data-g="' + s.grade + '">';
      html += '<span class="dot"></span>';
      html += '<canvas data-portrait="' + s.id + '" width="144" height="144"></canvas>';
      var vs = Object.keys((state.variants && state.variants[s.id]) || {});
      html += '<span class="nm">' + (got ? (state.names[s.id] || info.name) : '???') +
        (vs.length ? ' <i class="vmark" aria-hidden="true"></i>' : '') +
        (!got && s.secret ? ' <i class="smark" aria-hidden="true">?</i>' : '') + '</span></button>';
    });
    html += '</div>';
    el.innerHTML = html;
    el.querySelectorAll('.dex-filters button').forEach(function (b) {
      b.addEventListener('click', function () {
        var f = b.getAttribute('data-f');
        if (f === 'unseen') dexUnseen = !dexUnseen;
        else dexFilter = f;
        renderDex();
      });
    });
    var bbtn = el.querySelector('#dexBreed');
    if (bbtn) bbtn.addEventListener('click', openBreed);
    el.querySelectorAll('.dex-cell').forEach(function (b) {
      b.addEventListener('click', function () { openDetail(b.getAttribute('data-id')); });
      var cv = b.querySelector('canvas');
      if (!cv) return;
      var id = b.getAttribute('data-id');
      drawPortraitCanvas(cv, SPEC[id], !!state.discovered[id]);
    });
  }

  function drawPortraitCanvas(cv, sp, got) {
    var size = 72;
    cv.width = size * 2; cv.height = size * 2;
    var c = cv.getContext('2d');
    c.setTransform(2, 0, 0, 2, 0, 0);
    c.clearRect(0, 0, size, size);
    c.save();
    c.fillStyle = got ? 'rgba(255,255,255,.5)' : 'rgba(200,200,180,.25)';
    c.beginPath(); c.arc(size / 2, size / 2, size / 2 - 2, 0, Math.PI * 2); c.fill();
    c.restore();
    A.drawPortrait(c, sp, size, size, 0.5);
    if (!got) {
      c.globalCompositeOperation = 'source-atop';
      c.fillStyle = 'rgba(66,70,58,.82)';
      c.fillRect(0, 0, size, size);
      c.globalCompositeOperation = 'source-over';
      c.fillStyle = 'rgba(250,246,230,.7)';
      c.font = '600 22px Georgia, serif';
      c.textAlign = 'center';
      c.fillText('?', size / 2, size / 2 + 8);
    }
  }

  function openDetail(id) {
    var sp = SPEC[id]; if (!sp) return;
    var got = !!state.discovered[id];
    var info = I.sp(id);
    var count = state.counts[id] || 0;
    var aff = E.affinityLevel(count);
    var needs = E.needsDesc(sp);
    var html = '<div class="detail-head"><span class="detail-art"><canvas id="detailArt" width="184" height="184"></canvas></span><div>';
    html += '<h2 class="nm">' + (got ? info.name : I.t('ui.undiscovered')) + '</h2><div class="gd">' + I.grade(sp.grade) + ' · ' + (got ? I.t('ui.newTitle') : I.t('ui.hintLabel')) + '</div>';
    html += '<div class="mini-stats">' + (got ? '<span><b>' + count + '</b>' + I.t('ui.visits') + '</span><span><b>' + I.t('ui.aff' + aff) + '</b>' + I.t('ui.affinity') + '</span>' : '') + '</div>';
    html += '</div></div>';
    if (got) {
      var stage = E.growthStage(state, id);
      html += '<div class="growth-box"><span class="gdot">' +
        [0, 1, 2].map(function (k) { return '<i class="' + (k <= stage ? 'on' : '') + '"></i>'; }).join('') +
        '</span><span><b>' + I.t('ui.growthTitle') + ' · ' + I.t('ui.growth' + stage) + '</b>' +
        '<small>' + I.t('ui.growthLine' + stage) + '</small></span></div>';
      var vs = Object.keys(state.variants[id] || {});
      if (vs.length) {
        html += '<div class="variant-row">' + vs.map(function (v) {
          return '<span>' + I.t('ui.variantBadge') + ' · ' + variantName(v) + '</span>';
        }).join('') + '</div>';
      }
      /* 교배 · 세대 · 혈통 */
      var myLogs = ((state.breed && state.breed.log) || []).filter(function (l) { return l.out === id; });
      if (myLogs.length) {
        var lastB = myLogs[myLogs.length - 1];
        html += '<div class="detail-sub">' + I.t('ui.breedTitle') + '</div>';
        html += '<div class="gen-line"><b>' + I.t('ui.genLine', { gen: lastB.gen }) + '</b></div>';
        html += '<div class="gen-line">' + I.t('ui.lineageLine', { a: I.sp(lastB.a).name, b: I.sp(lastB.b).name }) + '</div>';
        html += '<div class="tiny muted">' + I.t('ui.eggTitle') + ' × ' + myLogs.length + '</div>';
      } else if (sp.hybrid) {
        html += '<div class="detail-sub">' + I.t('ui.breedTitle') + '</div><div class="gen-line">' + I.t('ui.recipeTitle') + '</div>';
      }
      html += '<div class="name-row"><input id="nameInput" maxlength="12" placeholder="' + I.t('ui.namePlaceholder') + '" value="' +
        (state.names[id] || '').replace(/"/g, '&quot;') + '"><button class="btn btn-sm" id="nameSave">' + I.t('ui.nameSave') + '</button></div>';
      var myPhotos = (state.album || []).filter(function (ph) { return ph.id === id; }).slice(-4);
      if (myPhotos.length) {
        html += '<div class="detail-sub">' + I.t('ui.album') + '</div><div class="detail-photos">' +
          myPhotos.map(function (ph) { return '<img src="' + ph.thumb + '" alt="">'; }).join('') + '</div>';
      }
    }
    if (got) {
      html += '<p class="detail-note">' + info.note + '</p>';
      if (aff >= 1) {
        html += '<div class="detail-sub">' + I.t('ui.backstory') + '</div><p class="detail-note after">' + info.after + '</p>';
      } else {
        html += '<div class="hint-box">' + I.t('ui.backstoryLocked') + '</div>';
      }
      html += '<div class="detail-sub">' + I.t('ui.observed') + '</div><div class="cond-chips">';
      var conds = [];
      if (needs.weather.indexOf('any') >= 0) conds.push({ t: I.t('ui.conditionAlways'), req: false });
      else needs.weather.forEach(function (w) { conds.push({ t: I.weather(w), req: true }); });
      needs.food.forEach(function (t) { conds.push({ t: I.foodTag(t), req: needs.foodReq }); });
      needs.prop.forEach(function (t) { conds.push({ t: I.propTag(t), req: needs.propReq }); });
      conds.forEach(function (c) { html += '<span class="' + (c.req ? 'req' : '') + '">' + c.t + (c.req ? ' · ' + I.t('ui.conditionNeeded') : '') + '</span>'; });
      html += '</div>';
      if (sp.gift) {
        html += '<div class="detail-sub">' + I.t('ui.souvenirTitle') + '</div><div class="tiny muted">' + I.souvenir(sp.gift).name + ' — ' + I.souvenir(sp.gift).desc + '</div>';
      }
    } else {
      if (sp.secret) {
        html += '<div class="hint-box">🔍 ' + I.t('ui.secretTitle') + ' — ' + info.hint + '</div>';
      } else {
        html += '<div class="hint-box">' + I.t('ui.hintLabel') + ' — ' + info.hint + '</div>';
      }
      html += '<div class="detail-sub">' + I.t('ui.hintLabel') + '</div><div class="cond-chips">';
      if (needs.weather.indexOf('any') < 0) needs.weather.forEach(function (w) { html += '<span>' + I.weather(w) + '</span>'; });
      var partial = needs.prop.length ? needs.prop : needs.food;
      if (partial.length) html += '<span>' + (needs.prop.length ? I.propTag(partial[0]) : I.foodTag(partial[0])) + '</span>';
      html += '</div>';
    }
    html += '<div class="modal-actions"><button class="btn btn-ghost" data-close>' + I.t('ui.close') + '</button>' +
      (got ? '<button class="btn" id="detailBreed">🧬 ' + I.t('ui.breedOpen') + '</button>' : '') + '</div>';
    openModal(html, function (body) {
      var cv = body.querySelector('#detailArt');
      if (cv) {
        var c = cv.getContext('2d');
        c.setTransform(2, 0, 0, 2, 0, 0);
        A.drawPortrait(c, sp, 92, 92, 0.5);
      }
      var inp = body.querySelector('#nameInput');
      var save = body.querySelector('#nameSave');
      function doSave() {
        if (!inp) return;
        var r = E.setName(state, id, inp.value);
        if (!r.ok) return;
        showToast(r.name ? I.t('ui.nameSaved', { name: r.name }) : I.t('ui.nameCleared'));
        persist();
        renderIfOpen('dex');
        renderIfOpen('log');
      }
      if (save) save.addEventListener('click', doSave);
      if (inp) inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); doSave(); } });
      var db = body.querySelector('#detailBreed');
      if (db) db.addEventListener('click', function () { openBreed(); });
    });
  }

  /* ── 교배 · 알 · 부화 ─────────────────────────────────── */
  var breedPickA = null, breedPickB = null, breedSide = 'a';

  function whyText(why) {
    var k = {
      young: 'breedWhyYoung', hungry: 'breedWhyHungry', cooldown: 'breedWhyCooldown',
      hidden: 'breedWhyHidden', kind: 'breedWhyKind', same: 'breedWhySame',
      need2: 'breedNeedAdult', none: 'breedWhyNone'
    }[why] || 'breedWhyNone';
    return I.t('ui.' + k);
  }

  function onBreed(a, b, egg, p) {
    if (!p) return;
    E.noteBreed(state, {
      a: p.parentA, b: p.parentB, out: p.species, gen: p.gen,
      hybrid: !!p.hybrid, v: p.variant || ''
    });
    E.addLog(state, { kind: 'breed', a: p.parentA, b: p.parentB, id: p.species }, Date.now());
    showToast(I.t('ui.breedDone', { name: I.sp(p.species).name }), 'new');
    Au.softChime();
    updateHUD();
    persist();
    if (modalOpen && modalKind === 'breed') renderBreed();
    renderIfOpen('dex');
    renderIfOpen('log');
  }

  function onHatch(c, egg) {
    if (!c) return;
    var sp = c.sp, info = I.sp(sp.id);
    var res = E.discover(state, sp.id, Date.now());
    if (sp.hybrid) {
      E.noteBreed(state, {
        a: (egg && egg.parents && egg.parents[0]) || sp.id,
        b: (egg && egg.parents && egg.parents[1]) || sp.id,
        out: sp.id, gen: c.gen, hybrid: true, v: c.variant || ''
      });
    }
    if (c.variant && E.noteVariant(state, sp.id, c.variant)) {
      showToast(I.t('ui.variantFound', { name: info.name }) + ' · ' + variantName(c.variant), 'new');
    }
    E.addLog(state, { kind: 'hatch', id: sp.id }, Date.now());
    if (res.isNew) {
      showDiscovery(sp.id);
      showToast(I.t('ui.hatchNew') + ' — <b>' + info.name + '</b>', 'new');
      checkDexMilestone();
      Au.chime();
    } else {
      showToast(I.t('ui.hatch') + ' — <b>' + info.name + '</b>');
      Au.softChime();
    }
    checkGoal(sp.id); checkMissions(); updateHUD(); persist();
    if (modalOpen && modalKind === 'breed') renderBreed();
    renderIfOpen('dex');
    renderIfOpen('log');
  }

  function onLay(c, egg) {
    if (!c) return;
    var out = (egg && egg.spId) || c.sp.id;
    E.noteBreed(state, { a: c.sp.id, b: c.sp.id, out: out, gen: (c.gen || 1) + 1, hybrid: false });
    E.addLog(state, { kind: 'breed', a: c.sp.id, b: c.sp.id, id: out }, Date.now());
    S.onoma(c, '🥚');
    showToast(I.t('ui.breedHintBubble') + ' — ' + I.sp(c.sp.id).name);
    updateHUD(); persist();
    if (modalOpen && modalKind === 'breed') renderBreed();
    renderIfOpen('log');
  }

  function onStage(c) {
    if (!c || !c.sp) return;
    var st = c.stage | 0;
    E.addLog(state, { kind: 'grow', id: c.sp.id }, Date.now());
    showToast(I.t('ui.growthUp', { name: state.names[c.sp.id] || I.sp(c.sp.id).name, stage: I.t('ui.stageName' + st) }));
    S.onoma(c, I.t('ui.onomaGrow'));
    persist();
    renderIfOpen('dex');
    renderIfOpen('log');
  }

  function onEggWarmHook(egg, pr) {
    if (pr == null) return;
    showHint(I.t('ui.eggWarm', { p: Math.round(pr * 100) }), null, 1600);
    if (modalOpen && modalKind === 'breed') renderBreed();
  }

  function breedTimeText(sec) {
    var m = Math.max(1, Math.round(sec / 60));
    return I.t('ui.breedTimeMin', { m: m });
  }

  function breedSlotHTML(side, uid, adults) {
    var a = adults.filter(function (x) { return x.uid === uid; })[0];
    if (!a) {
      return '<button class="breed-slot" data-breed="' + side + '"><span class="plus">＋</span>' +
        '<small>' + I.t(side === 'a' ? 'ui.breedPickA' : 'ui.breedPickB') + '</small></button>';
    }
    return '<button class="breed-slot is-on" data-breed="' + side + '">' +
      '<canvas data-portrait2="' + a.id + '" width="96" height="96"></canvas>' +
      '<b>' + (a.name || I.sp(a.id).name) + '</b>' +
      '<small>' + I.t('ui.stageName' + (a.stage | 0)) + ' · G' + a.gen + '</small></button>';
  }

  function openBreed() { breedPickA = null; breedPickB = null; renderBreed(); }

  function renderBreed() {
    var adults = S.adults ? S.adults() : [];
    var html = '<h2 class="breed-h">🧬 ' + I.t('ui.breedTitle') + '</h2>';
    html += '<p class="sub">' + I.t('ui.breedSub') + '</p>';
    html += '<div class="breed-row">' + breedSlotHTML('a', breedPickA, adults) +
      '<span class="breed-x">×</span>' + breedSlotHTML('b', breedPickB, adults) + '</div>';

    var plan = (breedPickA && breedPickB && S.breedPlan) ? S.breedPlan(breedPickA, breedPickB, { preview: true }) : null;
    html += '<div class="breed-plan">';
    if (!breedPickA || !breedPickB) {
      html += '<span class="muted">' + I.t('ui.breedNeedAdult') + '</span>';
    } else if (plan && plan.ok) {
      var either = plan.either ? I.t('ui.breedEither', { a: I.sp(plan.either[0]).name, b: I.sp(plan.either[1]).name }) : null;
      html += '<div class="plan-line"><b>' + I.t('ui.breedExpected') + '</b> <strong>' +
        (either || I.sp(plan.species).name) + '</strong>';
      if (plan.hybrid) html += ' <i class="plan-chip">' + I.t('ui.breedChance', { p: Math.round((plan.chance || 0) * 100) }) + '</i>';
      html += '</div><div class="plan-sub">' + I.t('ui.breedTime', { t: breedTimeText(plan.time) }) +
        ' · ' + I.t('ui.breedGen', { n: plan.gen }) +
        ' · ' + I.t('ui.breedVariantHint', { p: Math.round((plan.variantChance || 0.13) * 100) }) + '</div>';
    } else if (plan) {
      html += '<span class="plan-bad">' + whyText(plan.why) + '</span>';
    }
    html += '</div>';
    html += '<div class="breed-actions"><button class="btn" id="breedGo"' +
      (plan && plan.ok ? '' : ' disabled') + '>' + I.t('ui.breedGo') + '</button></div>';

    var eggs = S.eggs ? S.eggs() : [];
    html += '<div class="detail-sub">' + I.t('ui.eggTitle') + '</div>';
    if (!eggs.length) html += '<p class="tiny muted">' + I.t('ui.eggEmpty') + '</p>';
    else {
      html += '<div class="egg-list">';
      eggs.forEach(function (e) {
        html += '<div class="egg-row"><span class="egg-ic" aria-hidden="true">🥚</span>' +
          '<div class="egg-n"><b>' + I.sp(e.species).name + '</b><small>' +
          'G' + e.gen + ' · ' + Math.round(e.progress * 100) + '%</small></div>' +
          '<button class="btn btn-sm" data-warm="' + e.i + '">✋ ' + I.t('ui.breedPick') + '</button></div>';
      });
      html += '</div><p class="tiny muted">' + I.t('ui.eggTapHint') + '</p>';
    }

    html += '<div class="detail-sub">' + I.t('ui.recipeTitle') + '</div><div class="breed-recipes">';
    (S.breed && S.breed.recipes ? S.breed.recipes() : []).forEach(function (r) {
      var got = !!state.discovered[r.out];
      html += '<div class="breed-recipe' + (got ? ' is-got' : '') + '">' +
        '<b>' + (got ? I.sp(r.out).name : '???') + '</b>' +
        '<small>' + I.sp(r.a).name + ' × ' + I.sp(r.b).name +
        (got ? ' · ' + I.t('ui.recipeGot') : ' · ' + Math.round((r.chance || 0) * 100) + '%') + '</small></div>';
    });
    html += '</div>';

    html += '<div class="detail-sub">' + I.t('ui.variantBadge') + '</div><div class="variant-row">';
    ['albino', 'golden', 'emerald', 'onyx'].forEach(function (v) {
      var any = Object.keys(state.variants || {}).some(function (id) { return state.variants[id] && state.variants[id][v]; });
      html += '<span class="' + (any ? '' : 'is-locked') + '">' + variantName(v) + '</span>';
    });
    html += '</div>';
    html += '<div class="modal-actions"><button class="btn btn-ghost" data-close>' + I.t('ui.close') + '</button></div>';

    openModal(html, function (body) {
      body.querySelectorAll('canvas[data-portrait2]').forEach(function (cv) {
        drawPortraitCanvas(cv, SPEC[cv.getAttribute('data-portrait2')], true);
      });
      body.querySelectorAll('[data-breed]').forEach(function (b) {
        b.addEventListener('click', function () {
          breedSide = b.getAttribute('data-breed');
          renderBreedPicker();
        });
      });
      var go = body.querySelector('#breedGo');
      if (go) go.addEventListener('click', doBreed);
      body.querySelectorAll('[data-warm]').forEach(function (b) {
        b.addEventListener('click', function () {
          var i = parseInt(b.getAttribute('data-warm'), 10) || 0;
          var r = S.warmEgg ? S.warmEgg(i) : null;
          Au.blip();
          if (r) showHint(I.t('ui.eggWarm', { p: Math.round(r.progress * 100) }), null, 1600);
          renderBreed();
        });
      });
    }, 'breed');
  }

  function renderBreedPicker() {
    var adults = S.adults ? S.adults() : [];
    var cur = breedSide === 'a' ? breedPickA : breedPickB;
    var html = '<h2 class="breed-h">' + I.t('ui.breedPick' + (breedSide === 'a' ? 'A' : 'B')) + '</h2>';
    html += '<p class="sub">' + I.t('ui.breedSub') + '</p><div class="breed-grid">';
    adults.forEach(function (a) {
      html += '<button class="breed-chip' + (a.canBreed ? '' : ' is-dim') + (cur === a.uid ? ' is-sel' : '') + '" data-uid="' + a.uid + '">';
      html += '<canvas data-portrait2="' + a.id + '" width="96" height="96"></canvas>';
      html += '<b>' + (a.name || I.sp(a.id).name) + '</b><small>' + I.t('ui.stageName' + (a.stage | 0)) + ' · G' + a.gen + '</small>';
      if (!a.canBreed) html += '<em>' + whyText(a.why) + '</em>';
      html += '</button>';
    });
    if (!adults.length) html += '<p class="tiny muted">' + I.t('ui.breedWhyNone') + '</p>';
    html += '</div><div class="modal-actions"><button class="btn btn-ghost" id="breedBack">' + I.t('ui.close') + '</button></div>';
    openModal(html, function (body) {
      body.querySelectorAll('canvas[data-portrait2]').forEach(function (cv) {
        drawPortraitCanvas(cv, SPEC[cv.getAttribute('data-portrait2')], true);
      });
      body.querySelectorAll('.breed-chip').forEach(function (b) {
        b.addEventListener('click', function () {
          var uid = b.getAttribute('data-uid');
          if (breedSide === 'a') { breedPickA = uid; if (breedPickB === uid) breedPickB = null; }
          else { breedPickB = uid; if (breedPickA === uid) breedPickA = null; }
          renderBreed();
        });
      });
      var back = body.querySelector('#breedBack');
      if (back) back.addEventListener('click', renderBreed);
    }, 'breed');
  }

  function doBreed() {
    if (!breedPickA || !breedPickB || !S.breedGo) return;
    var r = S.breedGo(breedPickA, breedPickB);
    if (!r || !r.ok) {
      showToast(whyText(r && r.why));
      renderBreed();
      return;
    }
    breedPickA = null; breedPickB = null;
    renderBreed();
  }

  /* ── 탐사정 (생태계 속으로 들어가 보기) ─────────────── */
  var cockpitEl = null;

  function buildCockpit() {
    if (cockpitEl) return cockpitEl;
    var host = document.getElementById('jarPanel');
    if (!host) return null;
    var el = document.createElement('div');
    el.className = 'w3-cockpit';
    el.hidden = true;
    el.innerHTML =
      '<div class="ck-glass" aria-hidden="true"></div>' +
      '<div class="ck-top">' +
      '  <span class="ck-form"><i class="ck-dot" aria-hidden="true"></i><b></b></span>' +
      '  <span class="ck-gauge"></span>' +
      '</div>' +
      '<div class="ck-compass" aria-hidden="true">' +
      '  <span class="ck-strip"><i class="ck-needle"></i><b class="ck-deg">N 000</b></span>' +
      '</div>' +
      '<div class="ck-spdbar" aria-hidden="true"><i></i></div>' +
      '<div class="ck-reticle" aria-hidden="true"></div>' +
      '<div class="ck-dash" aria-hidden="true">' +
      '  <span class="ck-cell"><i></i><b class="ck-form2">-</b></span>' +
      '  <span class="ck-cell"><i></i><b class="ck-alt">-</b></span>' +
      '  <span class="ck-cell"><i></i><b class="ck-spd">-</b></span>' +
      '</div>' +
      '<div class="ck-stick" aria-hidden="true"><i></i></div>' +
      '<div class="ck-bottom">' +
      '  <button type="button" class="ck-btn" data-ck="view"></button>' +
      '  <button type="button" class="ck-btn" data-ck="exit"></button>' +
      '</div>';
    host.appendChild(el);
    el.querySelector('[data-ck="view"]').addEventListener('click', function (e) {
      e.preventDefault(); e.stopPropagation();
      toggleCraftView();
    });
    el.querySelector('[data-ck="exit"]').addEventListener('click', function (e) {
      e.preventDefault(); e.stopPropagation();
      toggleCraft(true);
    });
    cockpitEl = el;
    return el;
  }

  function craftFormName(form) {
    return I.t(form === 'sub' ? 'ui.craftSub' : form === 'drill' ? 'ui.craftDrill' : 'ui.craftDrone');
  }

  function updateCockpit(st) {
    if (!st) st = (S.craftState ? S.craftState() : null);
    var el = buildCockpit();
    if (!el) return;
    var on = !!(st && st.on);
    el.hidden = !on;
    document.body.classList.toggle('is-craft', on);
    if (!on) { if (Au.engine) Au.engine(false); return; }
    if (noteCur && noteCur.kind === 'task') noteClearTask();
    el.classList.toggle('is-fp', st.view === 'fp');
    el.classList.toggle('is-tp', st.view !== 'fp');
    el.classList.toggle('is-sub', st.form === 'sub');
    el.classList.toggle('is-drill', st.form === 'drill');
    var f = el.querySelector('.ck-form b');
    if (f) f.textContent = craftFormName(st.form);
    var g = el.querySelector('.ck-gauge');
    if (g) {
      var line = st.form === 'sub'
        ? I.t('ui.craftDepthShort', { n: Math.max(0, st.depth || 0).toFixed(1) })
        : st.form === 'drill'
          ? I.t('ui.craftDigShort', { n: Math.round(st.dug || 0) })
          : I.t('ui.craftAltShort', { n: Math.max(0, st.alt || 0).toFixed(1) });
      g.textContent = line + ' · ' + (st.speed || 0).toFixed(1) + ' m/s';
    }
    var f2 = el.querySelector('.ck-form2');
    if (f2) f2.textContent = craftFormName(st.form);
    var alt2 = el.querySelector('.ck-alt');
    if (alt2) {
      alt2.textContent = st.form === 'sub'
        ? I.t('ui.craftDepthShort', { n: Math.max(0, st.depth || 0).toFixed(1) })
        : st.form === 'drill' ? I.t('ui.craftDigShort', { n: Math.round(st.dug || 0) })
          : I.t('ui.craftAltShort', { n: Math.max(0, st.alt || 0).toFixed(1) });
    }
    var spd2 = el.querySelector('.ck-spd');
    if (spd2) spd2.textContent = (st.speed || 0).toFixed(1) + ' m/s';
    /* 엔진 소리 — 조종석에 있는 동안만, 속도에 맞춰 */
    if (Au.engine) Au.engine(true, st.form, st.speed || 0);
    /* 나침반 — 기수 방향과 속도 게이지 */
    var deg = ((st.yaw || 0) * 180 / Math.PI + 180) % 360;
    if (deg < 0) deg += 360;
    var names = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    var ni = Math.round(deg / 45) % 8;
    var dg = el.querySelector('.ck-deg');
    if (dg) dg.textContent = names[ni] + ' ' + String(Math.round(deg)).padStart(3, '0');
    var nd = el.querySelector('.ck-needle');
    if (nd) nd.style.transform = 'rotate(' + deg.toFixed(1) + 'deg)';
    var sb = el.querySelector('.ck-spdbar i');
    if (sb) sb.style.width = Math.max(3, Math.min(100, (st.speed || 0) / 3.4 * 100)) + '%';
    var vb = el.querySelector('[data-ck="view"]');
    if (vb) vb.textContent = st.view === 'fp' ? I.t('ui.craftViewTp') : I.t('ui.craftViewFp');
    var xb = el.querySelector('[data-ck="exit"]');
    if (xb) xb.textContent = I.t('ui.craftExit');
  }

  function onCraftChange(st) {
    updateCockpit(st);
    if (!st) return;
    if (st.on) {
      noteSetPin(null);
      showHint(I.t('ui.craftHint'), null, 4200);
    }
    renderJarHint();
  }

  function toggleCraft(forceOff) {
    if (!S.craftStart) return;
    var st = S.craftState ? S.craftState() : null;
    if ((st && st.on) || forceOff) {
      /* 땅속에 있으면 '나가기'는 지표로 올라오는 것까지 — 한 번에 돌아옵니다 */
      try { if (S.burrow && S.burrow().on) S.exitBurrow(false); } catch (e) {}
      S.craftStop();
      showToast(I.t('ui.craftOff'));
    } else {
      S.craftStart();
      showToast(I.t('ui.craftOn'));
    }
    updateCockpit(S.craftState ? S.craftState() : null);
  }

  function toggleCraftView() {
    if (!S.craftView) return;
    var v = S.craftView();
    showHint(I.t(v === 'fp' ? 'ui.craftFpHint' : 'ui.craftTpHint'), null, 2600);
    updateCockpit(S.craftState ? S.craftState() : null);
  }

  /* ── 일지 ─────────────────────────────────────────────── */
  function renderLog() {
    var el = document.getElementById('paneLog');
    if (!el) return;
    var wTags = [I.weather(state.weather)];
    var fTags = E.foodTags(state, Date.now()).map(I.foodTag);
    var pTags = E.propTags(state).filter(function (t) { return D.DEFAULT_PROP_TAGS.indexOf(t) < 0; }).map(I.propTag);
    var html = '<div class="sec-title"><small>' + I.t('ui.logSub') + '</small></div>';
    html += '<div class="log-cond"><span class="w">' + wTags.join(' · ') + '</span>';
    fTags.forEach(function (t) { html += '<span class="f">' + t + '</span>'; });
    pTags.forEach(function (t) { html += '<span>' + t + '</span>'; });
    html += '</div>';

    var gotSv = Object.keys(state.souvenirs || {}).length;
    html += '<div class="sec-title" style="margin-top:6px"><h3>' + I.t('ui.souvenirTitle') + '</h3><small>' + I.t('ui.souvenirCount', { got: gotSv }) + '</small></div>';
    html += '<div class="souvenir-grid">';
    D.SOUVENIRS.forEach(function (g) {
      var has = (state.souvenirs[g] || 0) > 0;
      html += '<div class="sv' + (has ? '' : ' is-locked') + '"><canvas data-sv="' + g + '" width="80" height="80"></canvas>' + (has ? '<b>' + state.souvenirs[g] + '</b>' : '') + '</div>';
    });
    html += '</div>';

    var logs = (state.logs || []).slice().reverse();
    html += '<div class="log-list">';
    if (!logs.length) html += '<div class="log-empty">' + I.t('ui.logEmpty') + '</div>';
    var lastDay = '';
    logs.slice(0, 40).forEach(function (l) {
      var d = E.dateKey(l.t);
      if (d !== lastDay) {
        lastDay = d;
        var label = d === E.dateKey(Date.now()) ? I.t('ui.dayToday') : d;
        html += '<div class="log-day">' + label + '</div>';
      }
      var text = logText(l);
      if (!text) return;
      html += '<div class="log-item"><time>' + I.clock(l.t) + '</time>' + text + '</div>';
    });
    html += '</div>';
    el.innerHTML = html;
    el.querySelectorAll('canvas[data-sv]').forEach(function (cv) {
      var g = cv.getAttribute('data-sv');
      var c = cv.getContext('2d');
      c.setTransform(2, 0, 0, 2, 0, 0);
      if ((state.souvenirs[g] || 0) > 0) A.drawSouvenir(c, g, 20, 26, 1.35, 0.4);
      else {
        c.strokeStyle = 'rgba(120,120,100,.35)'; c.lineWidth = 1;
        c.beginPath(); c.arc(20, 20, 12, 0, Math.PI * 2); c.stroke();
      }
    });
  }

  function logText(l) {
    var tn = function (id) { return SPEC[id] ? I.sp(id).name : ''; };
    var weather = I.weather(state.weather);
    switch (l.kind) {
      case 'welcome': return I.t('templates.welcome');
      case 'visit': return I.t('templates.visit', { name: tn(l.id), weather: weather });
      case 'new': return I.t('templates.new', { name: tn(l.id || '') });
      case 'offline': return I.t('templates.offline', { name: tn(l.id) });
      case 'gift': return I.t('templates.gift', { name: '', gift: I.souvenir(l.gift).name });
      case 'level': return I.t('templates.level', { level: l.level });
      case 'spray': return I.t('templates.spray');
      case 'feed': return I.t('templates.feed', { food: l.item ? I.item(l.item).name : '' });
      case 'hidden': return I.t('templates.hidden', { name: tn(l.id) });
      case 'mission': return I.t('templates.mission', { mission: l.id === 'all' ? I.t('missions.all.name') : I.t('missions.' + l.id + '.name') });
      case 'goal': return I.t('ui.goalDone') + ' — ' + tn(l.id);
      case 'biome': return I.t('templates.biome', { name: I.t('biomes.' + l.id).name });
      case 'scramble': return I.t('templates.scramble', { name: tn(l.id) });
      case 'guest': return I.t('templates.guest', { name: tn(l.id) });
      case 'grow': return I.t('ui.growthUp', { name: state.names[l.id] || tn(l.id), stage: I.t('ui.growth' + E.growthStage(state, l.id)) });
      case 'hatch': return I.t('templates.hatch', { name: tn(l.id) });
      case 'breed': return I.t('templates.breed', { a: tn(l.a), b: tn(l.b), name: tn(l.id) });
      case 'event': return I.t('ui.ev' + (l.id === 'rainbow' ? 'Rainbow' : l.id === 'swarm' ? 'Swarm' : 'Aurora'));
      case 'place': return null;
      default: return null;
    }
  }

  /* ── 가이드북 ─────────────────────────────────────────── */
  function switchLang(next) {
    I.setLang(next);
    applyStatic();
    if (modalOpen && modalKind === 'guide') renderGuide();
    else closeModal();
    updatePanelChrome();
    renderAll();
    renderJarHint();
    showToast(I.lang() === 'ko' ? '한국어로 바꿨습니다' : 'Switched to English');
  }

  function openGuide() { renderGuide(); }

  function renderGuide() {
    var quick = I.t('guide.quickSteps');
    var steps = I.t('guide.s1Steps');
    var tools = I.t('guide.s2Tools');
    var cols = I.t('guide.s3Cols');
    var rows = I.t('guide.s3Rows');
    var tips = I.t('guide.s3Tips');
    var body = I.t('guide.s4Body');
    var arr = function (v) { return Array.isArray(v) ? v : []; };

    var html = '<div class="guide-banner" aria-hidden="true"><img src="assets/sprites/pano-forest-day.jpg" alt=""></div>';
    html += '<div class="guide-hero"><span class="gi"><svg aria-hidden="true"><use href="#i-guide"/></svg></span>';
    html += '<div style="flex:1 1 auto;min-width:0"><h2>' + I.t('guide.title') + '</h2><p class="sub" style="margin:2px 0 0">' + I.t('guide.sub') + '</p></div>';
    html += '<span class="guide-lang">';
    html += '<button data-gl="ko" aria-pressed="' + (I.lang() === 'ko') + '">한국어</button>';
    html += '<button data-gl="en" aria-pressed="' + (I.lang() === 'en') + '">EN</button>';
    html += '</span></div>';
    html += '<p class="guide-intro">' + I.t('guide.intro') + '</p>';

    html += '<div class="guide-quick"><h3>' + I.t('guide.quickTitle') + '</h3><ol class="guide-steps">';
    arr(quick).forEach(function (s) { html += '<li>' + s + '</li>'; });
    html += '</ol></div>';

    html += '<section class="guide-sec"><h3>① ' + I.t('guide.s1Title') + '</h3>';
    html += '<p class="lead">' + I.t('guide.s1Lead') + '</p><ol class="guide-steps">';
    arr(steps).forEach(function (s) { html += '<li>' + s + '</li>'; });
    html += '</ol><p class="guide-note">' + I.t('guide.s1Note') + '</p></section>';

    html += '<section class="guide-sec"><h3>② ' + I.t('guide.s2Title') + '</h3><div class="guide-tools">';
    arr(tools).forEach(function (t) {
      html += '<div class="guide-tool"><b>' + (t.name || '') + '</b><p>' + (t.desc || '') + '</p></div>';
    });
    html += '</div></section>';

    html += '<section class="guide-sec"><h3>③ ' + I.t('guide.s3Title') + '</h3>';
    html += '<p class="lead">' + I.t('guide.s3Lead') + '</p>';
    html += '<table class="guide-table"><thead><tr>';
    arr(cols).forEach(function (c) { html += '<th>' + c + '</th>'; });
    html += '</tr></thead><tbody>';
    arr(rows).forEach(function (r) {
      html += '<tr>';
      arr(r).forEach(function (cell) { html += '<td>' + cell + '</td>'; });
      html += '</tr>';
    });
    html += '</tbody></table>';
    if (arr(tips).length) {
      html += '<ul class="guide-tips">';
      arr(tips).forEach(function (t) { html += '<li>' + t + '</li>'; });
      html += '</ul>';
    }
    html += '</section>';

    html += '<section class="guide-sec"><h3>④ ' + I.t('guide.s4Title') + '</h3>';
    html += '<ul class="guide-body">';
    arr(body).forEach(function (b) { html += '<li>' + b + '</li>'; });
    html += '</ul><p class="guide-note">' + I.t('guide.s4Note') + '</p></section>';

    html += '<p class="guide-disclaimer">' + I.t('guide.disclaimer') + '</p>';
    html += '<div class="modal-actions"><button class="btn" data-close>' + I.t('ui.close') + '</button></div>';
    openModal(html, function (body) {
      body.querySelectorAll('[data-gl]').forEach(function (b) {
        b.addEventListener('click', function () {
          var next = b.getAttribute('data-gl');
          if (next !== I.lang()) switchLang(next);
        });
      });
    }, 'guide');
  }

  /* ── 씨앗 고르기 ──────────────────────────────────────── */
  var SEED_COST = { common: 10, rare: 18, legend: 28 };
  function seedCost(sp) { return SEED_COST[sp.grade] || 12; }
  function openSeedPicker(x, z) {
    var list = S.plantable ? S.plantable() : [];
    if (!list.length) { showToast(I.t('ui.noSeed')); return; }
    var html = '<h2>' + I.t('ui.seedTitle') + '</h2><p class="muted tiny">' + I.t('ui.seedSub') + '</p><div class="seed-grid">';
    list.slice(0, 12).forEach(function (sp) {
      var c = seedCost(sp);
      var can = state.dew >= c;
      html += '<button class="seed-card' + (can ? '' : ' is-locked') + '" data-seed="' + sp.id + '"' + (can ? '' : ' disabled') + '>' +
        '<b>' + I.sp(sp.id).name + '</b><small>' + I.grade(sp.grade) + '</small><em>' + c + ' 💧</em></button>';
    });
    html += '</div><div class="modal-actions"><button class="btn btn-ghost" data-close>' + I.t('ui.close') + '</button></div>';
    openModal(html, function (body) {
      body.querySelectorAll('[data-seed]').forEach(function (b) {
        b.addEventListener('click', function () {
          var id = b.getAttribute('data-seed');
          var sp = (D.SPECIES || []).filter(function (x2) { return x2.id === id; })[0];
          var cost = seedCost(sp);
          if (!E.spend(state, cost)) { showToast(I.t('ui.noDew')); return; }
          var p = S.spawnPlantSeed(x, z, id);
          if (!p) { E.gain(state, cost); showToast(I.t('ui.seedFail')); return; }
          updateHUD(); persist(); closeModal();
          showToast(I.t('ui.seedPlanted', { name: I.sp(id).name }));
          Au.blip && Au.blip();
        });
      });
    });
  }

  /* ── 포토카드 ─────────────────────────────────────────── */
  function openCard() {
    var snap = S.snapshot();
    var ready = (document.fonts && document.fonts.ready) ? document.fonts.ready : Promise.resolve();
    ready.then(function () { openCamera(C.build(state, snap, I.lang())); });
  }

  /* 카메라 — 포토카드와 찰나 사진첩을 한 창에서 */
  function openCamera(cv, tab) {
    var html = '<h2>' + I.t('ui.cardTitle') + '</h2>';
    html += '<div class="cam-tabs" role="tablist">';
    html += '<button data-cam="card" aria-selected="true">' + I.t('ui.card') + '</button>';
    html += '<button data-cam="album" aria-selected="false">' + I.t('ui.album') + '</button>';
    html += '</div><div id="camBody"></div>';
    html += '<div class="modal-actions"><button class="btn btn-ghost" data-close>' + I.t('ui.close') + '</button></div>';
    openModal(html, function (body) {
      body.querySelectorAll('[data-cam]').forEach(function (b) {
        b.addEventListener('click', function () { renderCamTab(b.getAttribute('data-cam'), cv); });
      });
      renderCamTab(tab === 'album' ? 'album' : 'card', cv);
    }, 'camera');
  }

  function renderCamTab(tab, cv) {
    var box = document.getElementById('camBody');
    if (!box) return;
    document.querySelectorAll('.cam-tabs [data-cam]').forEach(function (b) {
      b.setAttribute('aria-selected', b.getAttribute('data-cam') === tab ? 'true' : 'false');
    });
    if (tab === 'album') { renderAlbum(box); return; }
    box.innerHTML = '';
    var wrap = document.createElement('div');
    wrap.className = 'card-preview';
    wrap.appendChild(cv);
    box.appendChild(wrap);
    var actions = document.createElement('div');
    actions.className = 'card-actions';
    var saveB = document.createElement('button');
    saveB.className = 'btn';
    saveB.textContent = I.t('ui.cardSave');
    var shareB = document.createElement('button');
    shareB.className = 'btn btn-ghost';
    shareB.textContent = I.t('ui.cardShare');
    actions.appendChild(saveB); actions.appendChild(shareB);
    box.appendChild(actions);
    saveB.addEventListener('click', function () {
      C.download(cv).then(function (ok) {
        if (!ok) return;
        state.day.photos = (state.day.photos || 0) + 1;
        checkMissions();
        showToast(I.t('ui.cardSaved'));
        saveNow();
      });
    });
    shareB.addEventListener('click', function () {
      C.share(cv, state).then(function (ok) {
        if (!ok) { showToast(I.t('ui.cardShareFail')); return; }
        state.day.photos = (state.day.photos || 0) + 1;
        checkMissions();
        saveNow();
        /* 파일 공유 없이 문구만 복사된 경우: 알림판이 다른 안내로 막혀 있을 수 있어
           방금 누른 버튼에 바로 알려 줍니다. */
        if (C.lastShare === 'copy') {
          shareB.textContent = I.t('ui.cardShareCopied');
          setTimeout(function () { shareB.textContent = I.t('ui.cardShare'); }, 2200);
        }
      });
    });
  }

  function renderAlbum(box) {
    var list = state.album || [];
    var html = '<p class="sub" style="margin-top:0">' + I.t('ui.albumSub') + '</p>';
    html += '<div class="album-tools"><button class="btn btn-sm" data-album="now">📷 ' + I.t('ui.albumCapture') + '</button>';
    html += '<span class="tiny muted">' + I.t('ui.albumCount', { n: list.length }) + ' / 12</span></div>';
    if (!list.length) {
      html += '<p class="muted" style="font-size:13px;line-height:1.6">' + I.t('ui.albumEmpty') + '</p>';
      box.innerHTML = html;
      var bw = box.querySelector('[data-album="now"]');
      if (bw) bw.addEventListener('click', function () { captureNow(); });
      return;
    }
    html += '<div class="album-grid">';
    list.slice().reverse().forEach(function (ph, i) {
      var idx = list.length - 1 - i;
      var nm = state.names[ph.id] || I.sp(ph.id).name;
      html += '<figure class="album-cell" tabindex="0" role="button" aria-label="' + nm + '" data-album-open="' + idx + '"><img src="' + ph.thumb + '" alt="' + nm + '">';
      html += '<figcaption><b>' + nm + '</b><em>' + I.t('ui.' + momentKey(ph.moment)) + '</em>';
      if (ph.variant) html += '<span class="vb v-' + ph.variant + '">' + variantName(ph.variant) + '</span>';
      html += '</figcaption></figure>';
    });
    html += '</div>';
    box.innerHTML = html;
    var bw2 = box.querySelector('[data-album="now"]');
    if (bw2) bw2.addEventListener('click', function () { captureNow(); });
    box.querySelectorAll('[data-album-open]').forEach(function (el) {
      el.addEventListener('click', function () { openAlbumShot(Number(el.getAttribute('data-album-open'))); });
      el.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openAlbumShot(Number(el.getAttribute('data-album-open'))); }
      });
    });
  }

  function openAlbumShot(idx) {
    var ph = (state.album || [])[idx];
    if (!ph) return;
    var nm = state.names[ph.id] || I.sp(ph.id).name;
    var html = '<h2>' + I.t('ui.albumMoment', { name: nm, moment: I.t('ui.' + momentKey(ph.moment)) }) + '</h2>';
    html += '<img class="album-shot" src="' + ph.thumb + '" alt="' + nm + '">';
    html += '<div class="modal-actions"><button class="btn btn-ghost" id="albumBack">' + I.t('ui.album') + '</button>';
    html += '<button class="btn btn-ghost" id="albumDel">' + I.t('ui.albumDelete') + '</button></div>';
    openModal(html, function () {
      var back = document.getElementById('albumBack');
      if (back) back.addEventListener('click', function () { openCamera(C.build(state, S.snapshot(), I.lang()), 'album'); });
      var del = document.getElementById('albumDel');
      if (del) del.addEventListener('click', function () {
        state.album.splice(idx, 1);
        persist();
        showToast(I.t('ui.albumDelete'));
        openCamera(C.build(state, S.snapshot(), I.lang()), 'album');
      });
    }, 'camera');
  }

  /* ── 오프라인 ─────────────────────────────────────────── */
  function showOffline(res) {
    var h = Math.floor(res.away / 3600000);
    var m = Math.floor((res.away % 3600000) / 60000);
    var awayTxt = h > 0 ? I.t('ui.offlineAway', { h: h, m: m }) : I.t('ui.offlineAwayMin', { m: Math.max(1, m) });
    var html = '<div class="offline-hero"><span class="offline-orb"><svg><use href="#i-drop"/></svg></span>';
    html += '<div><h2>' + I.t('ui.offlineTitle') + '</h2><p class="sub" style="margin:2px 0 0">' + awayTxt + '</p>';
    html += '<div class="offline-dew">+' + res.dew + '</div><div class="tiny muted">' + I.t('ui.offlineEarned', { n: res.dew }) + '</div></div></div>';
    html += '<div class="detail-sub">' + I.t('ui.offlineVisitors') + '</div>';
    if (!res.visitors.length) {
      html += '<p class="muted" style="font-size:12.5px">' + I.t('ui.offlineNone') + '</p>';
    } else {
      res.visitors.forEach(function (v) {
        var sp = SPEC[v.id]; if (!sp) return;
        html += '<div class="offline-row"><canvas data-off="' + v.id + '" width="76" height="76"></canvas><span>' + I.sp(v.id).name + '</span>' + (v.count > 1 ? ' <span class="tiny muted">×' + v.count + '</span>' : '') + '</div>';
      });
    }
    html += '<p class="offline-note">' + I.t('ui.offlineNote') + '</p>';
    html += '<div class="modal-actions"><button class="btn" data-close>' + I.t('ui.accept') + '</button></div>';
    openModal(html, function (body) {
      body.querySelectorAll('canvas[data-off]').forEach(function (cv) {
        var sp = SPEC[cv.getAttribute('data-off')];
        var c = cv.getContext('2d');
        c.setTransform(2, 0, 0, 2, 0, 0);
        A.drawPortrait(c, sp, 38, 38, 0.4);
      });
    });
    Au.softChime();
  }

  function showWelcomeIfNew() {
    if (state.tut.step !== 0 || state.tut.welcomed) return;
    state.tut.welcomed = true;
    persist();
    var html = '<div class="guide-banner modal-banner" aria-hidden="true"><img src="assets/sprites/pano-forest-day.jpg" alt=""></div>';
    html += '<div class="offline-hero"><span class="offline-orb"><svg><use href="#i-jar"/></svg></span>';
    html += '<div><h2>' + I.t('ui.welcomeTitle') + '</h2><p class="sub" style="margin:2px 0 0">' + I.t('ui.welcomeBody') + '</p></div></div>';
    html += '<div class="modal-actions"><button class="btn" id="welcomeGo">' + I.t('ui.welcomeStart') + '</button></div>';
    openModal(html, function (body) {
      var b = body.querySelector('#welcomeGo');
      if (b) b.addEventListener('click', function () {
        closeModal();
        setTab('build', { open: true });
        state.tut.step = 0;
        persist();
      });
    });
  }

  /* ── 안내 ─────────────────────────────────────────────── */
  function openHelp() {
    var html = '<h2>' + I.t('ui.helpTitle') + '</h2><p class="sub">' + I.t('ui.helpIntro') + '</p><ol style="padding-left:18px;margin:0">';
    var rules = I.t('ui.helpRules');
    (Array.isArray(rules) ? rules : []).forEach(function (r) {
      html += '<li style="font-size:12.8px;line-height:1.7;margin-bottom:8px">' + r + '</li>';
    });
    html += '</ol><p class="tiny muted" style="margin-top:14px">' + I.t('ui.helpPrivacy') + '</p>';
    html += '<p class="tiny muted" style="margin-top:8px">' + I.t('ui.helpLegal') + '</p>';
    html += '<p class="tiny" style="margin-top:8px"><a href="../privacy.html" style="color:var(--moss-deep);text-decoration:underline;text-underline-offset:3px">' + I.t('ui.privacy') + '</a></p>';
    html += '<div class="modal-actions"><button class="btn btn-ghost" data-close>' + I.t('ui.close') + '</button></div>';
    openModal(html);
  }

  /* ── 모달/토스트/말풍선 ───────────────────────────────── */
  function openModal(inner, after, kind) {
    var m = document.getElementById('modal');
    modalKind = kind || null;
    document.getElementById('modalBody').innerHTML = inner;
    m.hidden = false;
    modalOpen = true;
    if (after) after(document.getElementById('modalBody'));
    var focusable = m.querySelector('button, [href], input');
    if (focusable) focusable.focus({ preventScroll: true });
  }
  function closeModal() {
    document.getElementById('modal').hidden = true;
    modalOpen = false;
    modalKind = null;
    document.getElementById('modalBody').innerHTML = '';
  }

  function showToast(html, kind) {
    notePush({ html: html, kind: kind === 'new' ? 'card' : 'badge', ms: kind === 'new' ? 3000 : 2450 });
  }

  /* ── 단일 알림판 ──────────────────────────────────────────
   * 소식·카드·안내가 모두 이 한 곳을 거칩니다. 앞의 것이 사라진 뒤에야
   * 다음 것이 떠오르므로 화면에 두 줄 이상이 겹치는 일이 없습니다. */
  function noteInit() {
    noteWrap = document.getElementById('notify');
    notePill = document.getElementById('notifyPill');
  }
  function notePush(item) {
    item.id = ++noteSeq;
    noteQ.push(item);
    if (noteQ.length > 4) noteQ.splice(0, noteQ.length - 4);
    if (!noteCur) noteAdvance();
  }
  function noteClearTask() {
    noteSetPin(null);
    if (noteCur && noteCur.kind === 'task') { noteCur = null; noteDismiss(); }
  }
  function noteSetPin(item) {
    var sig = item ? (item.html + '|' + (item.action ? item.action.label : '')) : '';
    if (sig === notePinSig) return;
    notePinSig = sig;
    notePin = item;
    if (!noteCur && !noteQ.length) {
      if (item) noteRender(item);
      else noteDismiss();
    }
  }
  function noteAdvance() {
    var it = noteQ.shift();
    if (it) {
      noteCur = it;
      noteRender(it);
      clearTimeout(noteTimer);
      noteTimer = setTimeout(noteDone, it.ms || 2400);
    } else if (notePin) {
      noteCur = notePin;
      noteRender(notePin);
    } else {
      noteDismiss();
    }
  }
  function noteDone() {
    noteCur = null;
    clearTimeout(noteTimer);
    if (noteQ.length) { noteAdvance(); return; }
    if (notePin) { noteCur = notePin; noteRender(notePin); return; }
    noteDismiss();
  }
  function noteDismiss() {
    if (!noteWrap) return;
    noteWrap.classList.remove('is-on');
    clearTimeout(noteTimer);
    noteTimer = setTimeout(function () { if (!noteCur) notePill.hidden = true; }, 260);
  }
  function noteRender(item) {
    if (!notePill) noteInit();
    if (!notePill) return;
    /* 탐사정·지하 조종 중에는 지표용 안내 카드를 띄우지 않습니다 */
    if (item && item.kind === 'task' && document.body.classList.contains('is-craft')) return;
    notePill.hidden = false;
    notePill.className = 'notify-pill is-' + (item.kind || 'badge');
    notePill.innerHTML = '';
    if (item.icon) {
      var ic = document.createElement('span');
      ic.className = 'nt-ico';
      ic.textContent = item.icon;
      notePill.appendChild(ic);
    }
    var tx = document.createElement('div');
    tx.className = 'nt-tx';
    var main = document.createElement('b');
    main.className = 'nt-main';
    main.innerHTML = item.html;
    tx.appendChild(main);
    if (item.sub) {
      var sub = document.createElement('em');
      sub.className = 'nt-sub';
      sub.textContent = item.sub;
      tx.appendChild(sub);
    }
    notePill.appendChild(tx);
    if (item.action) {
      var b = document.createElement('button');
      b.className = 'nt-act';
      b.textContent = item.action.label;
      b.addEventListener('click', function (e) {
        e.stopPropagation();
        item.action.onClick();
      });
      notePill.appendChild(b);
    }
    /* 다시 그릴 때 애니메이션이 처음부터 */
    noteWrap.classList.remove('is-on');
    void notePill.offsetWidth;
    noteWrap.classList.add('is-on');
  }
  function placeToasts() { if (!noteWrap) noteInit(); }

  function showBubble(c, text, extraClass, action) {
    var sc = S.screenOf(c);
    if (!sc) return;
    var layer = document.getElementById('bubbles');
    // 말풍선이 겹겹이 쌓여 병을 가리지 않도록 최근 세 개만 남깁니다
    while (layer.children.length >= 3) layer.removeChild(layer.firstChild);
    var b = document.createElement('div');
    b.className = 'bubble' + (extraClass ? ' ' + extraClass : '');
    var span = document.createElement('span');
    span.textContent = text;
    b.appendChild(span);
    if (action) {
      var btn = document.createElement('button');
      btn.className = 'bubble-act';
      btn.textContent = action.label;
      btn.addEventListener('click', function (e) { e.stopPropagation(); action.onClick(); });
      b.appendChild(btn);
    }
    var panelEl = document.getElementById('panel');
    // 실제로 그려 본 뒤 폭을 재서, 병 안쪽·데스크톱 우측 패널 왼쪽으로 확실히 밀어 넣습니다
    b.style.visibility = 'hidden';
    b.style.left = Math.max(118, sc.x) + 'px';
    b.style.top = (sc.y - 18) + 'px';
    layer.appendChild(b);
    var layerRect = layer.getBoundingClientRect();
    var leftLimit = 10;
    var rightLimit = (layer.clientWidth || window.innerWidth) - 10;
    if (panelEl && window.matchMedia('(min-width: 900px)').matches) {
      var pr = panelEl.getBoundingClientRect();
      rightLimit = Math.min(rightLimit, pr.left - layerRect.left - 16);
    }
    var bw = b.offsetWidth;
    var minC = leftLimit + bw / 2, maxC = rightLimit - bw / 2;
    if (maxC < minC) {
      // 자리가 모자라면 말풍선을 두 줄로 접습니다
      b.style.whiteSpace = 'normal';
      b.style.maxWidth = Math.max(96, rightLimit - leftLimit) + 'px';
      bw = b.offsetWidth;
      minC = leftLimit + bw / 2; maxC = rightLimit - bw / 2;
      if (maxC < minC) { minC = maxC = (leftLimit + rightLimit) / 2; }
    }
    b.style.left = Math.round(Math.max(minC, Math.min(maxC, sc.x))) + 'px';
    b.style.visibility = '';
    setTimeout(function () { b.remove(); }, action ? 6000 : 3700);
  }

  function showDiscovery(id) {
    var sp = SPEC[id]; if (!sp) return;
    var d = document.createElement('div');
    d.className = 'discovery';
    d.innerHTML = '<canvas width="92" height="92"></canvas><div><small>' + I.t('ui.newTitle') + ' · ' + I.grade(sp.grade) + '</small><b>' + I.sp(id).name + '</b></div>';
    document.body.appendChild(d);
    var cv = d.querySelector('canvas');
    var c = cv.getContext('2d');
    c.setTransform(2, 0, 0, 2, 0, 0);
    A.drawPortrait(c, sp, 46, 46, 0.4);
    d.addEventListener('click', function () { d.remove(); openDetail(id); });
    setTimeout(function () { d.remove(); }, 4600);
  }

  /* ── 패널 클릭 위임 ───────────────────────────────────── */
  function onPanelClick(e) {
    var b = e.target.closest('button');
    if (!b) return;
    if (b.hasAttribute('data-act')) {
      var act = b.getAttribute('data-act');
      var id = b.getAttribute('data-id');
      if (act === 'buy') buyItem(id);
      else if (act === 'arrange') { setTab('build', { open: true }); }
    }
  }
  function onModalClick(e) {
    var b = e.target.closest('button');
    if (!b) return;
    if (b.hasAttribute('data-food')) return; // openFoodPicker에서 직접 처리
    if (b.hasAttribute('data-act')) {
      var act = b.getAttribute('data-act');
      if (act === 'place') doPlace(b.getAttribute('data-slot') || '', b.getAttribute('data-id'));
    }
  }

  function initAds() { /* 2026-12-15: 얇은 페이지 광고 코드 정리로 비활성 */ }

  /* ── 공개(테스트) ─────────────────────────────────────── */
  window.TERR = {
    get state() { return state; },
    engine: E, data: D, scene: S, i18n: I,
    save: saveNow,
    gain: function (n) { E.gain(state, n); updateHUD(); persist(); },
    setWeather: setWeather,
    setTab: function (t) { setTab(t, { open: true }); },
    biome: function () { return E.biomeOf(state).id; },
    setBiome: function (id) { switchBiome(id, true); return E.biomeOf(state).id; },
    unlockBiome: function (id) { return E.unlockBiome(state, id); },
    moveProp: function (slot, x, y) { return E.moveProp(state, slot, x, y); },
    propPos: function (slot) { return E.propPos(state, slot); },
    eventState: function () { return S.eventState ? S.eventState() : null; },
    triggerEvent: function (kind) { if (S.triggerEvent) S.triggerEvent(kind, true); },
    counters: function () { return counters; },
    resetCounters: function () { Object.keys(counters).forEach(function (k) { counters[k] = 0; }); return counters; },
    closePanel: closePanel,
    place: doPlace,
    remove: doRemove,
    feed: function (id) { selectedFood = id; setTool('food'); },
    dropAt: doDrop,
    spawn: function (id, hidden) {
      var c = S.addCreature(id, { hidden: !!hidden });
      if (c) { lastSpawned.push(id); if (!hidden) registerVisit(c, false); }
      return c;
    },
    spawnNow: function () { trySpawn(true); return S.creatures().map(function (c) { return c.sp.id; }); },
    creatures: function () { return S.creatures().map(function (c) { return { id: c.sp.id, hidden: c.hidden, x: c.x, y: c.y, dir: c.dir, anim: c.anim, eating: !!c.eatDrop, mood: c.mood, meet: c.meet > 0 }; }); },
    placeCreature: function (id, x, y) {
      var c = S.creatures().filter(function (c) { return c.sp.id === id; })[0];
      if (!c) return false;
      c.x = x; c.y = y; c.tx = x; c.ty = y; c.anim = 'idle';
      return true;
    },
    pet: function (id) {
      var c = S.creatures().filter(function (c) { return c.sp.id === id; })[0];
      if (!c) return false;
      petCreature(c);
      return true;
    },
    say: function (id, text) {
      var c = S.creatures().filter(function (x) { return x.sp.id === id; })[0];
      if (!c) return false;
      showBubble(c, text || '안녕');
      return true;
    },
    creatureScreen: function (id) {
      var c = S.creatures().filter(function (c) { return c.sp.id === id; })[0];
      return c ? S.screenOf(c) : null;
    },
    hud: function () {
      return {
        dew: state.dew, weather: state.weather, humidity: E.humidityNow(state, Date.now()),
        discovered: Object.keys(state.discovered), entities: S.creatures().map(function (c) { return c.sp.id; }),
        canvas: document.getElementById('scene').getBoundingClientRect().toJSON()
      };
    },
    reveal: function (id) {
      var c = S.creatures().filter(function (c) { return c.sp.id === id; })[0];
      if (c) { c.hidden = false; c.reveal = 1; onReveal(c); }
    },
    simulateOffline: function (hours) {
      try {
        window.__TERR_OFFLINE_SIM__ = true;
        var raw = JSON.parse(localStorage.getItem(E.SAVE_KEY) || '{}');
        raw.lastSeen = Date.now() - hours * 3600000;
        localStorage.setItem(E.SAVE_KEY, JSON.stringify(raw));
      } catch (e) {}
      location.reload();
    },
    reset: function () {
      try { localStorage.removeItem(E.SAVE_KEY); } catch (e) {}
      location.reload();
    },
    openDetail: openDetail,
    openBreed: openBreed,
    breed: function (a, b, force) { return S.breedGo ? S.breedGo(a, b, force) : null; },
    breedPlan: function (a, b) { return S.breedPlan ? S.breedPlan(a, b, { preview: true }) : null; },
    adults: function () { return S.adults ? S.adults() : []; },
    eggs: function () { return S.eggs ? S.eggs() : []; },
    warmEgg: function (i, boost) { return S.warmEgg ? S.warmEgg(i, boost) : null; },
    hatchEgg: function (i) { return S.hatchEgg ? S.hatchEgg(i) : null; },
    creatureInfo: function (k) { return S.creatureInfo ? S.creatureInfo(k) : null; },
    growNow: function (k, s) { return S.growNow ? S.growNow(k, s) : null; },
    breedStats: function () { return E.breedStats(state); },
    phys: function () { return S.phys ? S.phys() : []; },
    zoom: function () { return S.zoom ? S.zoom() : null; },
    diveAt: function (x, z) { return S.diveAt ? S.diveAt(x, z) : false; },
    openCard: openCard,
    openGuide: openGuide,
    layer: function (name) { if (name) pickLayer(name); return { layer: S.layerOf(), cam: S.camera() }; },
    layerLife: function () { ensureLayerLife(true); return S.creatures().map(function (c) { return c.sp.id + ':' + c.sp.art.zone; }); },
    capture: function (id) {
      var c = S.creatures().filter(function (x) { return x.sp.id === id; })[0] || S.creatures()[0];
      return captureSnapshot(c, c ? momentOf(c) : 'pet');
    },
    album: function () { return (state.album || []).map(function (ph) { return { id: ph.id, moment: ph.moment, variant: ph.variant, t: ph.t }; }); },
    nameSpecies: function (id, nm) { var r = E.setName(state, id, nm); persist(); return r; },
    growthOf: function (id) { return { stage: E.growthStage(state, id), score: E.growthScore(state, id) }; },
    tab: function () { return activeTab; },
    setSpeed: setSpeed,
    xray: toggleXray,
    follow: toggleFollow,
    resetBiome: function () { S.resetBiome(); S.clear(); renderAll(); return true; },
    plantSeed: function (x, z, id) { return S.spawnPlantSeed(x, z, id); },
    /* ── 탐사정 ── */
    craft: function () { return S.craftState ? S.craftState() : null; },
    craftStart: function (o) { var r = S.craftStart ? S.craftStart(o) : null; updateCockpit(r); return r; },
    craftStop: function () { var r = S.craftStop ? S.craftStop() : null; updateCockpit(r); return r; },
    craftView: function (v) {
      var r = S.craftView ? S.craftView(v) : null;
      updateCockpit(S.craftState ? S.craftState() : null);
      return r;
    },
    craftTeleport: function (x, y, z, o) { return S.craftTeleport ? S.craftTeleport(x, y, z, o) : null; },
    craftInput: function (inp) { return S.craftInput ? S.craftInput(inp) : null; },
    cockpit: function () {
      var el = buildCockpit();
      if (!el) return null;
      var b = el.querySelector('.ck-form b');
      return { hidden: el.hidden, fp: el.classList.contains('is-fp'), form: b ? b.textContent : '' };
    },    plantable: function () { return (S.plantable ? S.plantable() : []).map(function (s2) { return s2.id; }); },
    scene: S,
    water: function (x, z, amt) { return S.waterTest(x, z, amt); },
    dig: function (x, y, z, r) { return S.digTest(x, y, z, r); },
    view: function (name) { pickView(name); return S.layerOf(); },
    speed: function () { return S.getTimeScale(); },
    world: function () { return S.world(); },
    cells: function () { return S.countCells(); },
    tunnels: function () { return S.tunnels(); },
    planting: function () { return S.plantable(); },
    plantInfo: function () { return S.plantInfo(); }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
}());
