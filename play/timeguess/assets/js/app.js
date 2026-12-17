/* 지금 여긴 몇 년도? — 게임 진행 */
(function () {
  'use strict';

  var D = window.TGData;
  var S = window.TGScore;
  var SCENES = D.SCENES;
  var REGIONS = D.REGIONS;
  var STORE_KEY = 'timeguess.store.v1';
  var URL_TEXT = 'tlschs10038.github.io/play/timeguess/';

  var $ = function (sel, el) { return (el || document).querySelector(sel); };
  var $$ = function (sel, el) { return Array.prototype.slice.call((el || document).querySelectorAll(sel)); };

  var el = {
    home: $('#screenHome'), game: $('#screenGame'), end: $('#screenEnd'),
    todayLabel: $('#todayLabel'),
    startDaily: $('#startDaily'), startDailyLabel: $('#startDailyLabel'),
    dailySub: $('#dailySub'), dailyFoot: $('#dailyFoot'),
    startArchive: $('#startArchive'), lastArchive: $('#lastArchive'),
    statsStrip: $('#statsStrip'),
    statPlays: $('#statPlays'), statBest: $('#statBest'), statStreak: $('#statStreak'), statAvg: $('#statAvg'),
    quitGame: $('#quitGame'), roundTrack: $('#roundTrack'), liveScore: $('#liveScore'), comboChip: $('#comboChip'),
    sceneImg: $('#sceneImg'), sceneFrame: $('#sceneFrame'), sceneLoading: $('#sceneLoading'),
    hintA: $('#hintA'), hintB: $('#hintB'), zoomReset: $('#zoomReset'), hintCaption: $('#hintCaption'),
    sheetStamp: $('#sheetStamp'),
    yearOut: $('#yearOut'), yearRange: $('#yearRange'), yearState: $('#yearState'),
    regionState: $('#regionState'), koreaMap: $('#koreaMap'), regionGrid: $('#regionGrid'),
    submit: $('#submitGuess'),
    soundBtn: $('#soundBtn'),
    sheet: $('#roundSheet'), sheetKicker: $('#sheetKicker'), sheetTitle: $('#sheetTitle'),
    answerYear: $('#answerYear'), answerPlace: $('#answerPlace'), sheetGuess: $('#sheetGuess'),
    yearDiff: $('#yearDiff'), placeDiff: $('#placeDiff'), yearBar: $('#yearBar'), placeBar: $('#placeBar'),
    yearPts: $('#yearPts'), placePts: $('#placePts'), sheetNote: $('#sheetNote'), sheetHints: $('#sheetHints'), sheetVerdict: $('#sheetVerdict'),
    nextRound: $('#nextRound'),
    endKicker: $('#endKicker'), endTotal: $('#endTotal'), endGrade: $('#endGrade'), endLine: $('#endLine'),
    endRounds: $('#endRounds'), shareBtn: $('#shareBtn'), saveBtn: $('#saveBtn'),
    endHome: $('#endHome'), endAgain: $('#endAgain'), saveNote: $('#saveNote'),
    toast: $('#toast')
  };

  var state = {
    mode: 'daily',
    scenes: [],
    index: 0,
    guessYear: null,
    yearTouched: false,
    guessRegion: null,
    hints: [],
    results: [],
    total: 0,
    viewingSaved: false,
    runMeta: null
  };

  var mapEls = { paths: {}, pins: {}, pinTexts: {} };
  var toastTimer = null;
  var lens = null;
  var regionBtns = [];
  var jejuInset = null;
  var imgToken = 0;
  var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ───────── 돋보기 렌즈 (PC) ───────── */
  function setupLens() {
    if (window.matchMedia('(hover: none)').matches) return;
    var wrap = $('.scene-img-wrap');
    if (!wrap) return;
    lens = document.createElement('div');
    lens.className = 'lens';
    lens.setAttribute('aria-hidden', 'true');
    wrap.appendChild(lens);

    var Z = 2.35;
    var size = 132; // .lens 고정 크기 — pointermove마다 offsetWidth(레이아웃 읽기) 방지
    var bgSrc = '';
    var pending = null;
    function draw() {
      var e = pending; pending = null;
      if (!e || el.sceneImg.classList.contains('zoomed')) { lens.classList.remove('on'); return; }
      var r = wrap.getBoundingClientRect();
      var x = e.clientX - r.left;
      var y = e.clientY - r.top;
      if (x < 0 || y < 0 || x > r.width || y > r.height) { lens.classList.remove('on'); return; }
      if (bgSrc !== el.sceneImg.currentSrc) {
        bgSrc = el.sceneImg.currentSrc;
        lens.style.backgroundImage = 'url("' + bgSrc + '")';
      }
      lens.style.transform = 'translate(' + (x - size / 2) + 'px,' + (y - size / 2) + 'px)';
      lens.style.backgroundSize = (r.width * Z) + 'px ' + (r.height * Z) + 'px';
      lens.style.backgroundPosition = (size / 2 - x * Z) + 'px ' + (size / 2 - y * Z) + 'px';
      lens.classList.add('on');
    }
    wrap.addEventListener('pointermove', function (e) {
      if (!pending) requestAnimationFrame(draw);
      pending = e;
    });
    wrap.addEventListener('pointerleave', function () { lens.classList.remove('on'); });
  }

  /* ───────── 저장소 ───────── */
  function loadStore() {
    var empty = { v: 1, daily: {}, history: [], stats: { plays: 0, best: 0 } };
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (!raw) return empty;
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return empty;
      if (!parsed.daily || typeof parsed.daily !== 'object' || Array.isArray(parsed.daily)) parsed.daily = {};
      if (!Array.isArray(parsed.history)) parsed.history = [];
      parsed.history = parsed.history.filter(function (h) { return h && typeof h === 'object' && typeof h.total === 'number'; });
      if (!parsed.stats || typeof parsed.stats !== 'object') parsed.stats = { plays: 0, best: 0 };
      if (!parsed.progress || typeof parsed.progress !== 'object') parsed.progress = null;
      return parsed;
    } catch (e) { return empty; }
  }
  function saveStore(store) {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); } catch (e) { /* 저장 불가 환경 */ }
  }

  var store = loadStore();

  function todayKey() { return S.dateKeyKST(new Date()); }
  function todayLabel() { return S.labelKST(new Date()); }
  function prevDayKey(key) {
    var p = key.split('-').map(Number);
    var d = new Date(Date.UTC(p[0], p[1] - 1, p[2]));
    d.setUTCDate(d.getUTCDate() - 1);
    return d.toISOString().slice(0, 10);
  }

  function streakNow() {
    var key = todayKey();
    if (!store.daily[key]) key = prevDayKey(key);
    var n = 0;
    while (store.daily[key]) { n++; key = prevDayKey(key); }
    return n;
  }

  /* ───────── 지도 ───────── */
  function buildMap() {
    var M = window.TGMap;
    var svg = el.koreaMap;
    svg.setAttribute('viewBox', M.viewBox.join(' '));
    var ns = 'http://www.w3.org/2000/svg';

    var order = ['gyeonggi', 'gangwon', 'chungbuk', 'chungnam', 'gyeongbuk', 'gyeongnam', 'jeonbuk', 'jeonnam', 'seoul'];
    order.forEach(function (id) {
      if (!M.paths[id]) return;
      var p = document.createElementNS(ns, 'path');
      p.setAttribute('d', M.paths[id]);
      p.setAttribute('class', 'rg');
      p.setAttribute('data-region', id);
      p.setAttribute('role', 'button');
      p.setAttribute('tabindex', '0');
      var region = REGIONS.filter(function (r) { return r.id === id; })[0];
      p.setAttribute('aria-label', region ? region.name : id);
      p.addEventListener('click', function () { selectRegion(id, true); });
      p.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); selectRegion(id, true); }
      });
      svg.appendChild(p);
      mapEls.paths[id] = p;
    });

    // 작은 점으로 권역 위치를 표시합니다. (누르기 쉬운 선택은 아래 버튼이 담당)
    REGIONS.forEach(function (r) {
      if (r.id === 'jeju') return;
      var pin = M.pins[r.id];
      if (!pin) return;
      var c = document.createElementNS(ns, 'circle');
      c.setAttribute('cx', pin.x);
      c.setAttribute('cy', pin.y);
      c.setAttribute('r', 4);
      c.setAttribute('class', 'pin');
      c.addEventListener('click', function () { selectRegion(r.id, true); });
      svg.appendChild(c);
      mapEls.pins[r.id] = c;
    });

    // 선택 표시(점 + 이름표)
    var g = document.createElementNS(ns, 'g');
    g.setAttribute('class', 'map-sel');
    g.setAttribute('hidden', '');
    var rect = document.createElementNS(ns, 'rect');
    rect.setAttribute('rx', 6);
    rect.setAttribute('height', 21);
    rect.setAttribute('class', 'sel-box');
    var txt = document.createElementNS(ns, 'text');
    txt.setAttribute('class', 'sel-txt');
    txt.setAttribute('text-anchor', 'middle');
    var dot = document.createElementNS(ns, 'circle');
    dot.setAttribute('r', 7.5);
    dot.setAttribute('class', 'sel-dot');
    g.appendChild(rect); g.appendChild(txt); g.appendChild(dot);
    svg.appendChild(g);
    mapEls.sel = { g: g, rect: rect, txt: txt, dot: dot };

    // 제주 삽도
    buildJejuInset();
  }

  function buildJejuInset() {
    var M = window.TGMap;
    var ns = 'http://www.w3.org/2000/svg';
    var wrap = document.createElement('button');
    wrap.type = 'button';
    wrap.className = 'jeju-inset';
    wrap.setAttribute('aria-label', '제주');
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', M.jeju.viewBox.join(' '));
    svg.setAttribute('aria-hidden', 'true');
    var p = document.createElementNS(ns, 'path');
    p.setAttribute('d', M.jeju.path);
    p.setAttribute('class', 'rg jeju-path');
    var t = document.createElementNS(ns, 'text');
    t.setAttribute('x', M.jeju.viewBox[2] / 2);
    t.setAttribute('y', M.jeju.viewBox[3] - 2);
    t.setAttribute('class', 'jeju-lbl');
    t.setAttribute('text-anchor', 'middle');
    t.textContent = '제주';
    svg.appendChild(p);
    svg.appendChild(t);
    wrap.appendChild(svg);
    wrap.addEventListener('click', function () { selectRegion('jeju', true); });
    el.koreaMap.parentNode.appendChild(wrap);
    jejuInset = wrap;
    mapEls.paths.jeju = p;
  }

  function placeSelection(id) {
    var M = window.TGMap;
    var sel = mapEls.sel;
    var region = REGIONS.filter(function (r) { return r.id === id; })[0];
    if (!region) { sel.g.setAttribute('hidden', ''); return; }
    if (id === 'jeju') { sel.g.setAttribute('hidden', ''); return; }
    var pin = M.pins[id];
    if (!pin) { sel.g.setAttribute('hidden', ''); return; }
    var label = region.name;
    var w = label.length * 11 + 16;
    var W = M.viewBox[2], H = M.viewBox[3];
    var cx = Math.max(w / 2 + 4, Math.min(W - w / 2 - 4, pin.x));
    var top = pin.y - 34;
    if (top < 6) top = pin.y + 16;
    sel.rect.setAttribute('x', cx - w / 2);
    sel.rect.setAttribute('y', top);
    sel.rect.setAttribute('width', w);
    sel.txt.setAttribute('x', cx);
    sel.txt.setAttribute('y', top + 14.6);
    sel.txt.textContent = label;
    sel.dot.setAttribute('cx', pin.x);
    sel.dot.setAttribute('cy', pin.y);
    sel.g.removeAttribute('hidden');
  }

  function buildRegionButtons() {    el.regionGrid.innerHTML = '';
    regionBtns = [];
    REGIONS.forEach(function (r) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'region-btn';
      b.dataset.region = r.id;
      b.setAttribute('aria-pressed', 'false');
      b.innerHTML = '<span class="rb-main">' + r.short + '</span>' +
        '<span class="rb-sub">' + r.name + '</span>';
      b.title = r.name;
      b.addEventListener('click', function () { selectRegion(r.id, true); });
      el.regionGrid.appendChild(b);
      regionBtns.push(b);
    });
  }

  function selectRegion(id, fromUser) {
    state.guessRegion = id;    Object.keys(mapEls.paths).forEach(function (k) {
      mapEls.paths[k].classList.toggle('on', k === id);
    });
    Object.keys(mapEls.pins).forEach(function (k) {
      mapEls.pins[k].classList.toggle('on', k === id);
    });
    if (mapEls.paths.jeju) mapEls.paths.jeju.classList.toggle('on', id === 'jeju');
    if (jejuInset) jejuInset.classList.toggle('on', id === 'jeju');
    if (id) placeSelection(id); else mapEls.sel.g.setAttribute('hidden', '');
    if (fromUser && id) ripplePin(id);
    regionBtns.forEach(function (b) {
      var on = b.dataset.region === id;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    var region = REGIONS.filter(function (r) { return r.id === id; })[0];
    if (region) {
      el.regionState.textContent = '선택 · ' + region.name;
      el.regionState.classList.add('on');
    }
    if (fromUser) {
      updateSubmit();
      window.TGAudio && window.TGAudio.tick();
    }
  }

  function ripplePin(id) {
    var M = window.TGMap;
    var pin = M.pins[id];
    if (!pin) return;
    var ns = 'http://www.w3.org/2000/svg';
    for (var i = 0; i < 2; i++) {
      var c = document.createElementNS(ns, 'circle');
      c.setAttribute('cx', pin.x);
      c.setAttribute('cy', pin.y);
      c.setAttribute('r', 4);
      c.setAttribute('class', 'ripple');
      c.style.animationDelay = (i * 150) + 'ms';
      el.koreaMap.appendChild(c);
      (function (node) {
        setTimeout(function () { node.remove(); }, 1500);
        requestAnimationFrame(function () { node.classList.add('go'); });
      })(c);
    }
  }

  /* ───────── 홈 ───────── */
  function renderHome() {
    el.todayLabel.textContent = todayLabel();
    var key = todayKey();
    var saved = store.daily[key];

    if (saved) {
      el.startDailyLabel.textContent = '오늘 기록 보기';
      el.dailySub.textContent = '오늘 기록 · ' + S.fmt(saved.total) + ' / ' + S.fmt(saved.max) + '점';
      el.dailyFoot.innerHTML = '내일 자정에 새 장면이 나옵니다 · 연속 <b>' + streakNow() + '일</b>';
    } else {
      el.startDailyLabel.textContent = '오늘의 5장면 시작';
      el.dailySub.textContent = '5라운드 · 최대 50,000점';
      var last = store.history.filter(function (h) { return h.mode === 'daily'; }).pop();
      el.dailyFoot.innerHTML = last
        ? '최근 기록 ' + last.date.slice(5).replace('-', '/') + ' · <b>' + S.fmt(last.total) + '점</b>'
        : '어제 기록 · 첫 도전';
    }

    var archive = store.history.filter(function (h) { return h.mode === 'archive'; }).pop();
    el.lastArchive.textContent = archive ? S.fmt(archive.total) + '점' : '아직 없음';

    var stats = store.stats;
    var recent = store.history.slice(-5);
    if (recent.length) {
      el.statsStrip.hidden = false;
      el.statPlays.textContent = S.fmt(stats.plays || 0) + '회';
      el.statBest.textContent = S.fmt(stats.best || 0) + '점';
      el.statStreak.textContent = streakNow() + '일';
      var avg = Math.round(recent.reduce(function (a, h) { return a + h.total; }, 0) / recent.length);
      el.statAvg.textContent = S.fmt(avg) + '점';
    } else {
      el.statsStrip.hidden = true;
    }
  }

  function show(screen) {
    [el.home, el.game, el.end].forEach(function (s) { s.hidden = s !== screen; });
    if (screen !== el.game) el.sheet.hidden = true;
    document.body.classList.toggle('in-game', screen === el.game);
    document.body.style.overflow = '';
  }

  /* ───────── 라운드 ───────── */
  function startRun(mode) {
    state.dateKey = todayKey();
    state.dateLabel = todayLabel();
    if (mode === 'daily') {
      var key = state.dateKey;
      if (store.daily[key]) { showSavedDaily(store.daily[key]); return; }
      state.scenes = S.pickDaily(SCENES, key, 5);
      state.mode = 'daily';
    } else {
      state.scenes = S.pickRandom(SCENES, 5);
      state.mode = 'archive';
    }
    state.index = 0;
    state.results = [];
    state.total = 0;
    /* 데일리 진행 복원: 제출한 라운드는 나가거나 새로고침해도 고정됩니다. */
    if (mode === 'daily' && store.progress && store.progress.dateKey === state.dateKey &&
        Array.isArray(store.progress.rounds)) {
      var restored = store.progress.rounds.map(function (r) {
        var scene = SCENES.filter(function (x) { return x.id === r.sceneId; })[0];
        return scene ? Object.assign({}, r, { scene: scene }) : null;
      }).filter(Boolean);
      /* 장면 순서가 오늘 선정과 일치할 때만 복원 */
      var orderOk = restored.every(function (r, i) { return state.scenes[i] && state.scenes[i].id === r.sceneId; });
      if (orderOk && restored.length) {
        state.results = restored;
        state.total = restored.reduce(function (a, r) { return a + r.total; }, 0);
        state.index = restored.length;
      }
    }
    state.viewingSaved = false;
    show(el.game);
    if (state.index >= state.scenes.length) { finishRun(); return; }
    renderRound();
    window.scrollTo(0, 0);
  }

  function renderRound() {
    var scene = state.scenes[state.index];
    state.guessYear = null;
    state.yearTouched = false;
    state.guessRegion = null;
    state.hints = [];

    el.sceneImg.classList.add('loading');
    el.sceneLoading.hidden = false;
    el.sceneImg.alt = '한국 어딘가의 옛 거리 장면. 연도와 지역을 맞혀 보세요.';
    el.sceneImg.style.transform = 'scale(1)';
    el.sceneImg.classList.remove('zoomed');
    // 핸들러를 src보다 먼저 걸고, 캐시됐거나 같은 src라 load가 안 오는 경우도 직접 처리합니다.
    // (이전 코드는 src 뒤에 핸들러를 걸고 complete 검사가 loading 클래스 때문에 항상 거짓이라
    //  같은 이미지가 다시 나오면 스피너에 갇힐 수 있었습니다.)
    var token = ++imgToken;
    var settled = false;
    function settle() {
      if (settled || token !== imgToken) return;
      settled = true;
      el.sceneImg.classList.remove('loading');
      el.sceneLoading.hidden = true;
      startDevelop();
      preloadNext();
    }
    el.sceneImg.onload = settle;
    el.sceneImg.onerror = settle;
    if (el.sceneImg.getAttribute('src') !== scene.img) el.sceneImg.src = scene.img;
    if (el.sceneImg.complete) settle(); // 캐시 완료·깨진 캐시 모두 스피너 해제

    // 단서 초기화
    [el.hintA, el.hintB].forEach(function (b) { b.disabled = false; });
    el.zoomReset.hidden = true;
    el.hintCaption.hidden = true;
    el.hintCaption.textContent = '';
    var c2 = document.createElement('span');
    el.hintCaption.appendChild(c2);

    // 연도 초기화
    el.yearRange.value = '2000';
    el.yearOut.innerHTML = '2000<span>년</span>';
    el.yearOut.classList.add('untouched');
    el.yearState.textContent = '슬라이더를 움직이세요';
    el.yearState.classList.remove('on');

    // 지역 초기화
    selectRegion(null, false);
    el.regionState.textContent = '지도나 버튼에서 고르세요';
    el.regionState.classList.remove('on');

    // 진행 표시
    el.roundTrack.innerHTML = '';
    state.scenes.forEach(function (_, i) {
      var d = document.createElement('span');
      d.className = 'round-dot' + (i < state.index ? ' done' : (i === state.index ? ' now' : ''));
      el.roundTrack.appendChild(d);
    });
    el.liveScore.textContent = S.fmt(state.total);
    el.submit.disabled = true;

    // 장면 전환 연출 — 인화지가 현상되듯 (이미지 로드 완료 시 settle이 시작)
    el.sceneFrame.classList.remove('enter');
    el.sceneFrame.dataset.frame = 'TG 35mm · ' + (state.index + 1) + ' / ' + state.scenes.length;
    renderComboChip();
    window.TGAudio && window.TGAudio.start();
  }

  // 다음 장면은 현재 이미지가 다 뜬 뒤에 미리 받아 대역폭 경합을 피합니다.
  function preloadNext() {
    var next = state.scenes[state.index + 1];
    if (!next) return;
    var im = new Image();
    im.decoding = 'async';
    im.fetchPriority = 'low';
    im.src = next.img;
  }

  function startDevelop() {
    el.sceneFrame.classList.remove('enter');
    void el.sceneFrame.offsetWidth;
    el.sceneFrame.classList.add('enter');
  }

  function updateSubmit() {
    el.submit.disabled = !(state.yearTouched && state.guessRegion);
  }

  function setYear(v) {
    var y = Math.max(D.YEAR_MIN, Math.min(D.YEAR_MAX, Math.round(v)));
    // 슬라이더 드래그 중 같은 값·DOM 재작성·강제 리플로우(void offsetWidth)를 피합니다.
    if (state.yearTouched && state.guessYear === y) return y;
    if (el.yearRange.value !== String(y)) el.yearRange.value = String(y);
    state.guessYear = y;
    state.yearTouched = true;
    var first = el.yearOut.firstChild;
    if (first && first.nodeType === 3) first.nodeValue = String(y);
    else el.yearOut.innerHTML = y + '<span>년</span>';
    el.yearOut.classList.remove('untouched');
    if (!el.yearState.classList.contains('on')) {
      el.yearState.textContent = '1년 단위로 조정할 수 있어요';
      el.yearState.classList.add('on');
    }
    updateSubmit();
    return y;
  }

  function showHint(which) {
    var scene = state.scenes[state.index];
    var h = scene.hints[which];
    if (!h || state.hints.indexOf(which) >= 0) return;
    el.sceneFrame.classList.remove('enter');
    if (window.TGAudio && window.TGAudio.hint) window.TGAudio.hint();
    state.hints.push(which);
    el.sceneImg.style.transformOrigin = h.x + '% ' + h.y + '%';
    el.sceneImg.style.transform = 'scale(' + h.z + ')';
    el.sceneImg.classList.add('zoomed');
    el.zoomReset.hidden = false;
    el.hintCaption.hidden = false;
    el.hintCaption.lastChild.textContent = h.text;
    (which === 0 ? el.hintA : el.hintB).disabled = true;
  }

  function resetZoom() {
    el.sceneImg.style.transform = 'scale(1)';
    el.sceneImg.style.transformOrigin = '50% 50%';
    el.sceneImg.classList.remove('zoomed');
    el.zoomReset.hidden = true;
  }

  /* ───────── 채점 ───────── */
  function submitGuess() {
    // 이미 이 라운드를 제출했다면 다시 채점하지 않고 결과만 다시 보여 줍니다.
    if (state.results.length > state.index) {
      openSheet(state.results[state.index]);
      return;
    }
    if (!state.yearTouched) { toast('연도를 먼저 골라 주세요'); el.yearRange.focus(); return; }
    if (!state.guessRegion) { toast('지역을 골라 주세요'); return; }
    var scene = state.scenes[state.index];
    var r = S.scoreRound(state.guessYear, state.guessRegion, scene, REGIONS);
    var result = {
      sceneId: scene.id,
      scene: scene,
      guessYear: state.guessYear,
      guessRegion: state.guessRegion,
      yearError: r.yearError,
      km: Math.round(r.km),
      yearPts: r.yearPts,
      placePts: r.placePts,
      total: r.total,
      hints: state.hints.length
    };
    state.results.push(result);
    state.total += result.total;
    if (state.mode === 'daily') {
      store.progress = { dateKey: state.dateKey, rounds: runPayload(state.results).rounds };
      saveStore(store);
    }
    el.submit.disabled = true;
    countUp(el.liveScore, state.total);
    openSheet(result);
  }

  function countUp(node, to) {
    if (reducedMotion) { node.textContent = S.fmt(to); return; }
    var from = Number(String(node.textContent).replace(/[^0-9]/g, '')) || 0;
    if (from === to) { node.textContent = S.fmt(to); return; }
    var start = performance.now();
    var dur = 620;
    function step(now) {
      var t = Math.min(1, (now - start) / dur);
      var eased = 1 - Math.pow(1 - t, 3);
      node.textContent = S.fmt(Math.round(from + (to - from) * eased));
      if (t < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  function rollYear(node, target, from) {
    /* 화면 낭독기·검사기에는 최종 연도를 바로 보여 주고,
       눈에는 그 위를 굴러가는 숫자를 보여 준 뒤 도장을 찍습니다. */
    node.textContent = target + '년';
    node.classList.remove('rolling', 'revealed');
    if (reducedMotion) { node.classList.add('revealed'); return; }
    var start = from || 1980;
    if (Math.abs(target - start) < 2) start = target - 6;
    var roll = document.createElement('span');
    roll.className = 'roll';
    roll.setAttribute('aria-hidden', 'true');
    node.appendChild(roll);
    node.classList.add('rolling');
    var t0 = performance.now(), dur = 720;
    function step(now) {
      var k = Math.min(1, (now - t0) / dur);
      var e = 1 - Math.pow(1 - k, 3);
      var wob = Math.sin(k * Math.PI * 3.2) * (1 - k) * Math.min(10, Math.abs(target - start) * .5);
      var v = Math.round(start + (target - start) * e + wob);
      roll.textContent = v + '년';
      if (k < 1) requestAnimationFrame(step);
      else {
        roll.remove();
        node.classList.remove('rolling');
        node.classList.add('revealed');
      }
    }
    requestAnimationFrame(step);
    /* 도장은 연도가 멈춘 뒤에 찍힙니다. */
    el.sheetStamp.style.animation = 'none';
    void el.sheetStamp.offsetWidth;
    el.sheetStamp.style.animation = '';
  }

  function regionName(id) {
    var r = REGIONS.filter(function (x) { return x.id === id; })[0];
    return r ? r.name : '';
  }

  /* ───────── 근접 판정·콤보 (표시 전용 — 점수 규칙은 바꾸지 않음) ───────── */
  var COMBO_MIN = 8000; // 한 라운드 10,000점 중 8,000점 이상이면 '고득점'
  function goodStreak(upto) {
    var n = 0;
    for (var i = Math.min(upto, state.results.length - 1); i >= 0; i--) {
      if (state.results[i].total >= COMBO_MIN) n++; else break;
    }
    return n;
  }
  function renderComboChip() {
    var n = goodStreak(state.index - 1);
    if (n >= 2) {
      el.comboChip.textContent = '콤보 ' + n + '연속';
      el.comboChip.hidden = false;
    } else {
      el.comboChip.hidden = true;
    }
  }
  function verdictFor(result) {
    var ratio = result.total / S.ROUND_MAX;
    if (result.yearError === 0 && result.km === 0)
      return { cls: 'perfect', stamp: '정답', stampCls: '', text: '완벽 추리! 연도도 지역도 정확히 맞혔어요' };
    if (ratio >= 0.9)
      return { cls: 'perfect', stamp: '정답', stampCls: '', text: '거의 완벽해요 — 단서를 정확히 읽었네요' };
    if (ratio >= 0.8)
      return { cls: 'near', stamp: '근접', stampCls: 'near', text: '근접! 조금만 더 좁히면 정답이었어요' };
    if (result.yearError <= 2)
      return { cls: 'near', stamp: '근접', stampCls: 'near', text: '연도는 거의 맞혔어요 — 지역이 아쉬웠네요' };
    if (result.km === 0)
      return { cls: 'near', stamp: '근접', stampCls: 'near', text: '지역은 정확해요 — 연도를 더 좁혀 보세요' };
    if (ratio >= 0.55)
      return { cls: '', stamp: '아쉬움', stampCls: 'miss', text: '방향은 맞았어요. 간판·기기 단서를 더 보세요' };
    if (ratio >= 0.3)
      return { cls: '', stamp: '아쉬움', stampCls: 'miss', text: '아쉬워요 — 다음 장면에서 만회해 보세요' };
    return { cls: '', stamp: '빗나감', stampCls: 'miss', text: '많이 빗나갔어요. 단서 확대부터 써 보세요' };
  }

  function openSheet(result) {
    var scene = result.scene;
    el.sheetKicker.textContent = (state.index + 1) + '번째 장면 · ' + (state.mode === 'archive' ? '무작위' : '오늘의 장면');
    rollYear(el.answerYear, scene.year, result.guessYear);
    el.answerPlace.textContent = scene.place;
    el.sheetGuess.textContent = '내 답 · ' + result.guessYear + '년 · ' + regionName(result.guessRegion);

    el.yearDiff.textContent = result.yearError === 0 ? '정확히 맞혔습니다'
      : '오차 ' + result.yearError + '년 · 정답은 내 답보다 ' + result.yearError + '년 ' +
        (scene.year > result.guessYear ? '뒤' : '앞');
    el.placeDiff.textContent = result.km === 0 ? '같은 권역 · 0km' : '약 ' + S.fmt(result.km) + 'km 떨어짐';
    el.yearPts.textContent = '+' + S.fmt(result.yearPts);
    el.placePts.textContent = '+' + S.fmt(result.placePts);
    el.yearBar.style.width = '0%';
    el.placeBar.style.width = '0%';
    el.sheetNote.textContent = scene.note;
    el.sheetHints.textContent = result.hints
      ? '단서 ' + result.hints + '개를 사용했습니다. (점수에 영향 없음)'
      : '단서 없이 맞혔습니다.';

    var verdict = verdictFor(result);
    var streak = goodStreak(state.index);
    var verdictText = verdict.text;
    if (streak >= 2) verdictText += ' · 연속 ' + streak + '라운드 고득점 콤보!';
    else if (streak === 1 && state.index + 1 < state.scenes.length)
      verdictText += ' · 다음도 8,000점 이상이면 콤보 시작';
    el.sheetVerdict.textContent = verdictText;
    el.sheetVerdict.className = 'sheet-verdict' + (verdict.cls ? ' ' + verdict.cls : '');
    el.sheetVerdict.hidden = false;
    var stampText = el.sheetStamp.querySelector('b');
    if (stampText) stampText.textContent = verdict.stamp;
    el.sheetStamp.classList.remove('near', 'miss');
    if (verdict.stampCls) el.sheetStamp.classList.add(verdict.stampCls);

    el.nextRound.innerHTML = (state.index + 1 >= state.scenes.length ? '결과 보기' : '다음 장면') +
      ' <svg aria-hidden="true"><use href="#i-arrow"/></svg>';

    el.sheet.hidden = false;
    document.body.style.overflow = 'hidden';
    if (window.TGAudio) {
      var ratio = result.total / S.ROUND_MAX;
      window.TGAudio.reveal(ratio);
      if (streak >= 2 && window.TGAudio.combo) window.TGAudio.combo(streak);
    }
    if (navigator.vibrate && !(window.TGAudio && window.TGAudio.isMuted())) {
      try {
        if (verdict.cls === 'perfect' || streak >= 2) navigator.vibrate([25, 40, 25]);
        else if (verdict.cls === 'near') navigator.vibrate(20);
      } catch (e) { /* 진동 미지원 */ }
    }
    requestAnimationFrame(function () {
      el.yearBar.style.width = (result.yearPts / S.PLACE_MAX_POINTS * 100) + '%';
      el.placeBar.style.width = (result.placePts / S.PLACE_MAX_POINTS * 100) + '%';
    });
    el.nextRound.focus();
  }

  function closeSheet() {    el.sheet.hidden = true;
    document.body.style.overflow = '';
  }

  function nextRound() {
    if (el.sheet.hidden) return;
    closeSheet();
    state.index += 1;
    if (state.index >= state.scenes.length) { finishRun(); return; }
    renderRound();
    window.scrollTo(0, 0);
  }

  /* ───────── 결과 ───────── */
  function runPayload(rounds) {
    return {
      dateKey: state.dateKey || todayKey(),
      dateLabel: state.dateLabel || todayLabel(),
      mode: state.mode,
      rounds: rounds.map(function (r) {
        return {
          sceneId: r.sceneId,
          guessYear: r.guessYear,
          guessRegion: r.guessRegion,
          yearError: r.yearError,
          km: r.km,
          yearPts: r.yearPts,
          placePts: r.placePts,
          total: r.total,
          hints: r.hints || 0
        };
      }),
      total: rounds.reduce(function (a, r) { return a + r.total; }, 0),
      max: rounds.length * S.ROUND_MAX
    };
  }

  function viewFromRecord(payload) {
    var rs = payload.rounds.map(function (r) {
      var scene = SCENES.filter(function (s) { return s.id === r.sceneId; })[0];
      if (!scene) return null;
      return Object.assign({}, r, { scene: scene });
    }).filter(Boolean);
    state.mode = payload.mode;
    state.results = rs;
    state.total = payload.total;
    state.viewingSaved = true;
    renderEnd(payload);
    show(el.end);
    window.scrollTo(0, 0);
  }

  function showSavedDaily(payload) {
    viewFromRecord(payload);
  }

  function finishRun() {
    if (state.results.length < state.scenes.length) return;
    var payload = runPayload(state.results);
    var g = S.grade(payload.total, payload.max);

    var key = payload.dateKey;
    if (state.mode === 'daily' && !store.daily[key]) store.daily[key] = payload;
    if (state.mode === 'daily') store.progress = null;
    store.history.push({
      date: key, mode: state.mode, total: payload.total, max: payload.max
    });
    if (store.history.length > 40) store.history = store.history.slice(-40);
    store.stats.plays = (store.stats.plays || 0) + 1;
    store.stats.best = Math.max(store.stats.best || 0, payload.total);
    saveStore(store);

    renderEnd(payload);
    show(el.end);
    window.scrollTo(0, 0);
    if (window.TGAudio) window.TGAudio.finish(payload.total / payload.max);
  }

  function renderEnd(payload) {
    var g = S.grade(payload.total, payload.max);
    el.endKicker.textContent = payload.mode === 'archive' ? '무작위 5장면 기록' : '오늘의 기록 · ' + payload.dateLabel;
    el.endTotal.textContent = S.fmt(payload.total);
    var em = document.getElementById('endMax'); if (em) em.textContent = '/ ' + S.fmt(payload.max);
    el.endGrade.textContent = g.title;
    el.endLine.textContent = g.line;
    el.endAgain.textContent = payload.mode === 'daily' ? '한 번 더 (무작위)' : '한 번 더';

    el.endRounds.innerHTML = '';
    payload.rounds.forEach(function (r, i) {
      var scene = r.scene || SCENES.filter(function (s) { return s.id === r.sceneId; })[0];
      if (!scene) return;
      var li = document.createElement('li');
      var cls = function (v) { return v >= .8 ? 'green' : v >= .55 ? 'yellow' : v >= .3 ? 'orange' : 'red'; };
      li.innerHTML =
        '<img src="' + scene.img + '" alt="" width="64" height="43" loading="lazy" decoding="async">' +
        '<div class="er-main"><div class="er-place">' + scene.place + '</div>' +
        '<div class="er-sub">정답 ' + scene.year + '년 · 내 답 ' + r.guessYear + '년 · ' +
        (r.km ? S.fmt(r.km) + 'km' : '같은 권역') + '</div></div>' +
        '<div class="er-right"><span class="marks" aria-hidden="true">' +
        '<i class="m ' + cls(r.yearPts / S.PLACE_MAX_POINTS) + '"></i>' +
        '<i class="m ' + cls(r.placePts / S.PLACE_MAX_POINTS) + '"></i></span>' +
        '<b class="er-pts">' + S.fmt(r.total) + '</b></div>' +
        (scene.note ? '<details class="er-note"><summary>그해에는 <span aria-hidden="true">▾</span></summary><p>' + scene.note + '</p></details>' : '');
      el.endRounds.appendChild(li);
    });

    el.saveNote.hidden = true;

    // 공유 카드가 장면 그림을 쓸 수 있도록 장면 객체를 붙여 둡니다. (저장소에는 저장하지 않음)
    state.lastPayload = Object.assign({}, payload, {
      rounds: payload.rounds.map(function (r) {
        return Object.assign({}, r, {
          scene: r.scene || SCENES.filter(function (s) { return s.id === r.sceneId; })[0]
        });
      })
    });
  }

  function payloadForActions() {
    return state.lastPayload;
  }

  /* ───────── 공유/저장 ───────── */
  function toast(msg) {
    el.toast.textContent = msg;
    el.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.toast.hidden = true; }, 2400);
  }

  async function doShare() {
    var payload = payloadForActions();
    if (!payload) return;
    var res;
    try { res = await window.TGShare.share(payload); }
    catch (e) { toast('공유 카드를 만들지 못했습니다. 카드 저장을 이용해 주세요.'); return; }
    if (res === 'copied') toast('결과를 복사했습니다. 붙여넣기 해 보세요.');
    else if (res === 'failed') toast('공유를 지원하지 않는 브라우저입니다. 카드 저장을 이용해 주세요.');
  }

  async function doSave() {
    var payload = payloadForActions();
    if (!payload) return;
    try {
      var cv = await window.TGShare.build(payload);
      window.TGShare.download(cv, payload);
      el.saveNote.hidden = false;
    } catch (e) {
      toast('카드를 만들지 못했습니다. 잠시 뒤 다시 시도해 주세요.');
    }
  }

  /* ───────── 이벤트 ───────── */
  function bind() {
    el.startDaily.addEventListener('click', function () { startRun('daily'); });
    el.startArchive.addEventListener('click', function () { startRun('archive'); });

    el.yearRange.addEventListener('input', function () { setYear(Number(el.yearRange.value)); });
    $$('.year-nudge button').forEach(function (b) {
      b.addEventListener('click', function () {
        var base = state.yearTouched ? state.guessYear : 2000;
        setYear(base + Number(b.dataset.step));
        window.TGAudio && window.TGAudio.tick();
      });
    });

    // 소리 토글
    function renderSound() {
      var muted = window.TGAudio ? window.TGAudio.isMuted() : false;
      el.soundBtn.setAttribute('aria-pressed', muted ? 'false' : 'true');
      el.soundBtn.setAttribute('aria-label', muted ? '소리 켜기' : '소리 끄기');
      el.soundBtn.innerHTML = '<svg><use href="#i-sound-' + (muted ? 'off' : 'on') + '"/></svg>';
    }
    el.soundBtn.addEventListener('click', function () {
      if (!window.TGAudio) return;
      window.TGAudio.setMuted(!window.TGAudio.isMuted());
      renderSound();
      if (!window.TGAudio.isMuted()) window.TGAudio.tick();
    });
    renderSound();

    el.hintA.addEventListener('click', function () { showHint(0); });
    el.hintB.addEventListener('click', function () { showHint(1); });
    el.zoomReset.addEventListener('click', resetZoom);
    el.sceneImg.addEventListener('click', function () {
      if (el.sceneImg.classList.contains('zoomed')) resetZoom();
    });

    el.submit.addEventListener('click', submitGuess);
    el.nextRound.addEventListener('click', nextRound);
    el.quitGame.addEventListener('click', function () {
      closeSheet();
      show(el.home);
      renderHome();
    });

    el.shareBtn.addEventListener('click', doShare);
    el.saveBtn.addEventListener('click', doSave);
    el.endHome.addEventListener('click', function () {
      el.saveNote.hidden = true;
      show(el.home);
      renderHome();
    });
    el.endAgain.addEventListener('click', function () { startRun('archive'); });

    $('#navHow').addEventListener('click', function () {
      show(el.home);
      renderHome();
      document.getElementById('how').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    $('#navStats').addEventListener('click', function () {
      show(el.home);
      renderHome();
      if (!el.statsStrip.hidden) {
        el.statsStrip.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } else {
        toast('아직 기록이 없습니다. 한 판 해 볼까요?');
      }
    });

    document.addEventListener('keydown', function (e) {
      // 시트는 '닫기'가 아니라 '다음'입니다. Esc는 다음 장면으로 넘깁니다.
      if (e.key === 'Escape' && !e.repeat && !el.sheet.hidden) { nextRound(); }
    });
  }

  /* ───────── 시작 ───────── */
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && !el.home.hidden) renderHome();
  });
  buildMap();
  buildRegionButtons();
  bind();
  setupLens();
  renderHome();

  // 테스트·디버깅용 (읽기 전용 접근)
  window.TGApp = {
    state: state,
    startRun: startRun,
    getStore: function () { return store; }
  };
})();
