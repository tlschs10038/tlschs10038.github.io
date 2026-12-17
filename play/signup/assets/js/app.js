/* app.js — 엔진, 위젯, 결과 화면. */
(function () {
  'use strict';

  var R = G1.RULES, M = G1.MODES, A = G1.Audio, H = G1.helpers;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var el = {
    card: $('#card'), done: $('#doneList'), stepPill: $('#stepPill'), clock: $('#clock'),
    mute: $('#muteBtn'), pw: $('#pw'), pw2: $('#pw2'), uid: $('#uid'), dup: $('#dupBtn'),
    len: $('#lenBadge'), form: $('#form'), agree: $('#agreeBox'), agreeAll: $('#agreeAll'),
    allChk: $('#allChk'), allCb: $('#allCb'), say: $('#agreeSay'),
    actions: $('#actions'), submit: $('#submitBtn'), give: $('#giveBtn'),
    ov: $('#ov'), ovTitle: $('#ovTitle'), ovKicker: $('#ovKicker'), ovLine: $('#ovLine'),
    ovCanvas: $('#ovCanvas'), share: $('#shareBtn'), save: $('#saveBtn'), ovModes: $('#ovModes'),
    ovClose: $('#ovClose'), sheet: $('#sheet'), sheetClose: $('#sheetClose'), modeList: $('#modeList'),
    toast: $('#toast'), dots: $('#dots'), progLine: $('#progLine'), dateLine: $('#dateLine'), sideDate: $('#sideDate'),
    bestLine: $('#bestLine'), modeLine: $('#modeLine'), modeOpen: $('#modeOpen'), modeOpen2: $('#modeOpen2'),
    flash: $('#flash'), gateBar: $('#gateBar'), streak: $('#streak'), ovGrade: $('#ovGrade')
  };

  var state = {
    mode: 'normal', seq: [], revealed: 1, active: -1,
    w: {}, pw: '', retired: {},
    hints: 0, t0: 0, tick: null, started: false,
    ended: false, result: null, seconds: 0, steps: 0,
    revealTimer: null, giveArm: 0, dodge: 0,
    lastPassed: 1, denyAt: 0, stampAt: 0, lastStamped: -1, hintSeen: {},
    streak: 0, maxStreak: 0, streakClean: true, gen: 0, newBest: false,
    liveEl: null, statusEl: null, dotNodes: [], gateNodes: [], hudPassed: -1, clockShown: ''
  };
  var resetAgree = null;

  var T = H.kst();

  /* ── 날짜 표기 ─────────────────────────────── */
  function dateLabel() {
    return T.y + '. ' + T.m + '. ' + T.d + '. (' + T.dow.charAt(0) + ')';
  }
  el.dateLine.textContent = '오늘 ' + dateLabel();
  el.sideDate.textContent = dateLabel();

  /* ── 토스트 ───────────────────────────────── */
  var toastTimer = null;
  function toast(msg, ms) {
    el.toast.textContent = msg;
    el.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.toast.classList.remove('show'); }, ms || 2200);
  }

  /* ── 시간 ─────────────────────────────────── */
  function fmt(sec) {
    sec = Math.max(0, Math.round(sec));
    var m = Math.floor(sec / 60), s = sec % 60;
    return m + '분 ' + String(s).padStart(2, '0') + '초';
  }
  function clockText(sec) {
    sec = Math.max(0, Math.floor(sec));
    var m = Math.floor(sec / 60), s = sec % 60;
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }
  function elapsed() { return state.t0 ? (Date.now() - state.t0) / 1000 : 0; }

  function startClock() {
    if (state.started) return;
    state.started = true;
    state.t0 = Date.now();
    state.tick = setInterval(tickClock, 250);
    tickClock();
  }
  function tickClock() {
    if (state.ended) return;
    var lim = M[state.mode].timeLimit;
    var text;
    if (lim) {
      var left = lim - elapsed();
      text = clockText(left);
      el.clock.classList.toggle('hot', left <= 60);
      if (text !== state.clockShown) { state.clockShown = text; el.clock.textContent = text; }
      if (left <= 0) { endGame('timeout'); }
    } else {
      text = clockText(elapsed());
      if (text !== state.clockShown) { state.clockShown = text; el.clock.textContent = text; }
    }
  }

  /* ── 게임 시작 ─────────────────────────────── */
  function newGame(mode) {
    mode = M[mode] ? mode : 'normal';
    clearTimeout(state.revealTimer);
    clearInterval(state.tick);

    state.mode = mode;
    state.seq = G1.buildSequence(mode);
    state.revealed = 1;
    state.active = -1;
    state.w = {};
    state.pw = '';
    state.retired = {};
    state.hints = 0;
    state.hintSeen = {};
    state.t0 = 0;
    state.started = false;
    state.ended = false;
    state.result = null;
    state.seconds = 0;
    state.steps = 0;
    state.giveArm = 0;
    state.dodge = 0;
    state.lastPassed = 1;
    state.denyAt = 0;
    state.stampAt = 0;
    state.lastStamped = -1;
    state.streak = 0;
    state.maxStreak = 0;
    state.streakClean = true;
    state.newBest = false;
    state.hudPassed = -1;
    state.clockShown = '';
    state.gen++; /* 이전 판의 지연 타이머(중복확인 등) 무효화 */
    paintStreak();

    el.pw.value = '';
    el.pw2.value = '';
    el.len.textContent = '0자';
    el.clock.textContent = M[mode].timeLimit ? clockText(M[mode].timeLimit) : '00:00';
    el.clock.classList.remove('hot');
    el.submit.textContent = '가입하기';
    el.submit.classList.remove('ready');
    el.give.textContent = '포기하기';
    el.actions.classList.remove('dodging');
    el.submit.style.transform = '';
    el.agree.classList.remove('spot');
    el.allCb.checked = false;
    $$('.chk.sub input', el.agree).forEach(function (cb) { cb.checked = false; });
    delete el.dup.dataset.done;
    if (resetAgree) resetAgree();
    $$('.ov-stamp').forEach(function (n) { n.remove(); });
    el.allChk.classList.remove('set');
    el.allChk.style.transform = '';
    el.say.textContent = '';
    el.say.classList.remove('show');
    el.dup.classList.remove('ok');
    el.dup.textContent = '중복확인';
    el.ov.hidden = true;
    el.sheet.hidden = true;

    el.modeLine.textContent = M[mode].name + ' ' + M[mode].count + '단계';
    state.painted = false;
    state.historyKey = '';
    buildDots(M[mode].count);
    renderBest();
    paint();
  }

  function buildDots(n) {
    var fill = function (wrap) {
      if (!wrap) return [];
      wrap.innerHTML = '';
      var nodes = [];
      for (var i = 0; i < n; i++) { var d = document.createElement('i'); wrap.appendChild(d); nodes.push(d); }
      return nodes;
    };
    state.dotNodes = fill(el.dots);
    state.gateNodes = fill(el.gateBar);
  }

  /* ── 연속 통과 스트릭 ─────────────────────── */
  function paintStreak() {
    if (!el.streak) return;
    if (state.streak < 2) { el.streak.hidden = true; return; }
    el.streak.hidden = false;
    el.streak.textContent = '🔥 ' + state.streak + '연속 통과';
    el.streak.classList.remove('pop');
    void el.streak.offsetWidth;
    el.streak.classList.add('pop');
  }
  function bumpStreak() {
    state.streak = state.streakClean ? state.streak + 1 : 1;
    state.streakClean = true;
    if (state.streak > state.maxStreak) state.maxStreak = state.streak;
    paintStreak();
    if (state.streak === 3 || state.streak === 5 || state.streak === 8 || state.streak === 12) {
      A.combo(state.streak);
      toast(state.streak + '연속 통과! 심사관이 고개를 끄덕입니다.', 1600);
    }
  }

  /* ── 도장·경고 연출 ───────────────────────── */
  function stampPass(idx) {
    if (!el.card || idx == null || idx < 0) return;
    var now = Date.now();
    if (now - state.stampAt < 260) return;
    state.stampAt = now;
    var host = el.card.parentNode;
    var old = $('.stamp-hit', host);
    if (old) old.remove();
    var s = document.createElement('div');
    s.className = 'stamp-hit';
    s.innerHTML = '<b>통과</b><i>GATE ' + String(idx + 1).padStart(2, '0') + ' · OK</i>';
    host.appendChild(s);
    document.body.classList.remove('slam');
    void document.body.offsetWidth;
    document.body.classList.add('slam');
    setTimeout(function () { document.body.classList.remove('slam'); }, 320);
    A.stamp();
  }

  function denyFlash(soft) {
    var now = Date.now();
    if (now - state.denyAt < 700) return;
    state.denyAt = now;
    if (!soft && el.flash) {
      el.flash.classList.remove('on');
      void el.flash.offsetWidth;
      el.flash.classList.add('on');
      setTimeout(function () { el.flash.classList.remove('on'); }, 540);
    }
    var form = el.form;
    form.classList.remove('deny');
    void form.offsetWidth;
    form.classList.add('deny');
    setTimeout(function () { form.classList.remove('deny'); }, 420);
    el.pw.classList.remove('violate');
    void el.pw.offsetWidth;
    el.pw.classList.add('violate');
    setTimeout(function () { el.pw.classList.remove('violate'); }, 560);
  }

  /* ── 규칙 평가 ─────────────────────────────── */
  function ctx() { return { pw: state.pw, w: state.w }; }

  function failsList() {
    var out = [];
    for (var i = 0; i < state.revealed; i++) {
      var id = state.seq[i];
      if (state.retired[id]) continue;
      var ok = false;
      try { ok = !!R[id].check(ctx()); } catch (e) { ok = false; }
      if (!ok) out.push(i);
    }
    return out;
  }

  function evaluate() {
    if (state.ended) return;
    var fails = failsList();

    if (!fails.length) {
      if (state.revealed < state.seq.length) {
        var idx = state.revealed - 1;
        if (idx > state.lastStamped) {
          state.lastStamped = idx;
          stampPass(idx);
          bumpStreak();
        }
        scheduleReveal();
        paint(fails);
        return;
      }
      paint(fails);
      endGame('win');
      return;
    }
    paint(fails);
  }

  function scheduleReveal() {
    if (state.revealTimer) return;
    var delay = state.slowReveal ? 900 : 640;
    state.slowReveal = false;
    state.revealTimer = setTimeout(function () {
      state.revealTimer = null;
      if (state.ended) return;
      if (failsList().length) { evaluate(); return; }
      state.revealed = Math.min(state.revealed + 1, state.seq.length);
      var r = R[state.seq[state.revealed - 1]];
      if (r.retires) r.retires.forEach(function (id) { state.retired[id] = true; });
      state.active = -1;
      A.reveal();
      A.hv(12);
      evaluate();
    }, delay);
  }

  /* ── 그리기 ───────────────────────────────── */
  function paint(fails) {
    fails = fails || failsList();
    var active = fails.length ? fails[0] : Math.max(0, state.revealed - 1);

    if (active !== state.active) {
      state.active = active;
      renderCard(active);
    }
    updateLive();
    updateHistory(active, fails);
    updateHud(fails);
  }

  function updateHud(fails) {
    var total = state.seq.length;
    var passed = Math.max(0, state.revealed - fails.length);
    if (passed === state.hudPassed) return; /* 키 입력마다 HUD 전체를 다시 칠하지 않음 */
    state.hudPassed = passed;
    el.stepPill.textContent = passed + ' / ' + total;
    if (el.progLine) el.progLine.textContent = passed + ' / ' + total + '단계';
    var paintBar = function (nodes) {
      for (var i = 0; i < nodes.length; i++) {
        nodes[i].className = i < passed ? 'on' : (i === passed ? 'cur' : '');
      }
    };
    paintBar(state.dotNodes);
    paintBar(state.gateNodes);

    if (state.lastPassed !== passed) {
      if (passed < state.lastPassed && state.started) {
        denyFlash(true);
        if (state.streak > 0) { state.streak = 0; paintStreak(); }
        state.streakClean = false; /* 이미 통과한 규칙을 깨면 연속 기록이 끊김 */
      }
      state.lastPassed = passed;
    }
  }

  function updateHistory(active, fails) {
    fails = fails || [];
    var key = state.revealed + '|' + active + '|' + fails.join(',') + '|' + Object.keys(state.retired).join(',');
    if (key === state.historyKey) return;
    state.historyKey = key;

    var html = '';
    for (var i = 0; i < state.revealed; i++) {
      if (i === active) continue;
      var id = state.seq[i], r = R[id];
      var retired = !!state.retired[id];
      var failing = fails.indexOf(i) >= 0;
      html += '<li class="' + (retired ? 'retired' : (failing ? 'failing' : '')) + '">' +
        '<span class="tick">' + (retired ? '–' : (failing ? '✕' : '✓')) + '</span>' +
        '<span class="num">' + (i + 1) + '</span>' +
        '<span class="t">' + H.esc(r.title) + '</span>' +
        (retired ? '<span class="flag">폐지</span>' : '') +
        '</li>';
    }
    el.done.innerHTML = html;
  }

  function renderCard(idx) {
    var id = state.seq[idx], r = R[id];
    var prevStamp = $('.stamp-hit', el.card.parentNode);
    if (prevStamp) prevStamp.remove();
    var body = typeof r.body === 'function' ? r.body(ctx()) : r.body;

    if (state.cleanup) { try { state.cleanup(); } catch (e) {} state.cleanup = null; }

    var html = '' +
      '<div class="rc-top">' +
        '<span class="rc-num">규칙 ' + String(idx + 1).padStart(2, '0') + '</span>' +
        '<span class="rc-live" id="rcLive"></span>' +
      '</div>' +
      '<h2 class="rc-title">' + H.esc(r.title) + '</h2>' +
      '<p class="rc-body">' + body + '</p>' +
      '<div class="widget" id="rcWidget"></div>' +
      '<div class="rc-foot">' +
        '<button class="hint-btn" type="button" id="hintBtn" aria-expanded="false">힌트 보기</button>' +
        '<span class="rc-status" id="rcStatus"></span>' +
      '</div>' +
      '<div id="rcHint"></div>';

    el.card.innerHTML = html;
    if (state.painted) {
      el.card.classList.remove('flip');
      void el.card.offsetWidth;
      el.card.classList.add('flip');
    }
    state.painted = true;

    state.liveEl = $('#rcLive', el.card);
    state.statusEl = $('#rcStatus', el.card);
    var wEl = $('#rcWidget', el.card);
    if (r.sms) wEl.appendChild(smsBox(r));
    if (r.kind === 'widget' && WIDGETS[id]) {
      var api = apiFor(id);
      WIDGETS[id](wEl, api);
      state.cleanup = api.cleanup || null;
    }

    $('#hintBtn', el.card).addEventListener('click', function () { showHint(idx); });

    /* 이 규칙에 시선이 필요한 곳 */
    el.agree.classList.toggle('spot', id === 'agree_chase');
    if (id === 'agree_chase') {
      setTimeout(function () {
        try { el.agree.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (e) {}
      }, 260);
    }
    if (id === 'run_button') {
      el.actions.classList.add('dodging');
      el.submit.classList.add('dodge');
      el.submit.classList.add('ready');
      setTimeout(function () {
        try { el.submit.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) {}
        el.pw.blur();
      }, 240);
    } else {
      el.actions.classList.remove('dodging');
      el.submit.classList.remove('dodge');
      el.submit.classList.remove('ready');
      el.submit.style.transform = '';
    }
    if (id !== 'agree_chase') el.agree.classList.remove('spot');
  }

  function smsBox(r) {
    var d = document.createElement('div');
    d.className = 'wpad';
    var code = state.w.otp || (state.w.otp = (G1.newOtp ? G1.newOtp() : '1234'));
    d.innerHTML = '<div class="otp-bubble">[가입닷컴] 인증번호 <b>' + code + '</b>를 입력해 주세요.' +
      '<span>이 번호는 이 화면에서만 보입니다.</span></div>';
    return d;
  }

  function updateLive() {
    var liveEl = state.liveEl, statusEl = state.statusEl;
    if (!liveEl) return;
    var idx = state.active;
    var r = R[state.seq[idx]];
    var live = null;
    try { live = r.live ? r.live(ctx()) : null; } catch (e) {}
    live = live || '';
    if (liveEl.textContent !== live) liveEl.textContent = live;

    var ok = false;
    try { ok = !!r.check(ctx()); } catch (e) {}
    liveEl.classList.toggle('hit', !!live && ok);
    if (statusEl) {
      var st = ok ? '통과했습니다' : '아직 통과하지 못했습니다';
      if (statusEl.textContent !== st) statusEl.textContent = st;
      statusEl.classList.toggle('good', ok);
    }
  }

  function showHint(idx) {
    var box = $('#rcHint', el.card);
    var btn = $('#hintBtn', el.card);
    if (box.dataset.open === '1') {
      box.innerHTML = ''; box.dataset.open = '0';
      if (btn) { btn.setAttribute('aria-expanded', 'false'); btn.textContent = '힌트 보기'; }
      return;
    }
    var id = state.seq[idx];
    var lim = M[state.mode].hints;
    var seen = !!state.hintSeen[id];
    if (!seen && lim && state.hints >= lim) {
      toast('이 모드에서는 힌트를 ' + lim + '번까지만 쓸 수 있습니다.');
      return;
    }
    var r = R[id];
    var text = typeof r.hint === 'function' ? r.hint(ctx()) : r.hint;
    box.dataset.open = '1';
    box.innerHTML = '<div class="hint">' + H.esc(text) + '</div>';
    if (btn) { btn.setAttribute('aria-expanded', 'true'); btn.textContent = '힌트 닫기'; }
    if (!seen) { state.hintSeen[id] = true; state.hints++; }
    A.pop(true);
    if (lim) toast('힌트 ' + state.hints + ' / ' + lim);
  }

  /* ── 위젯들 ───────────────────────────────── */
  function apiFor(id) {
    return {
      w: state.w,
      update: evaluate,
      toast: toast,
      ok: function () { startClock(); state.slowReveal = true; A.ding(); A.hv(24); evaluate(); },
      no: function () { startClock(); A.buzz(); A.hv([20, 40, 20]); denyFlash(false); }
    };
  }

  var WIDGETS = {};

  WIDGETS.rps = function (host, api) {
    host.innerHTML = '' +
      '<div class="wpad rps">' +
        '<div class="rps-line">' +
          '<span class="hand-col"><span class="hand" data-robot>🤖</span><i>로봇</i></span>' +
          '<span class="rps-vs">VS</span>' +
          '<span class="hand-col"><span class="hand" data-me>✋</span><i>나</i></span>' +
        '</div>' +
        '<p class="rps-say" data-say>가위바위보 한 판. 이기면 통과입니다.</p>' +
        '<div class="rps-btns">' +
          '<button type="button" data-m="scissors"><span>✌️</span>가위</button>' +
          '<button type="button" data-m="rock"><span>✊</span>바위</button>' +
          '<button type="button" data-m="paper"><span>🖐️</span>보</button>' +
        '</div>' +
      '</div>';

    var robotHand = $('[data-robot]', host), meHand = $('[data-me]', host), say = $('[data-say]', host);
    var ICON = { rock: '✊', scissors: '✌️', paper: '🖐️' };
    var MOVE = ['rock', 'scissors', 'paper'];
    var BEATS = { rock: 'scissors', scissors: 'paper', paper: 'rock' };
    var tries = 0;

    $$('button', host).forEach(function (b) {
      b.addEventListener('click', function () {
        if (api.w.rps === 'win') { say.textContent = '이미 통과했습니다. 로봇은 패배를 인정했습니다.'; A.pop(true); return; }
        var me = b.dataset.m;
        var robot = MOVE[Math.floor(Math.random() * 3)];
        robotHand.textContent = ICON[robot];
        meHand.textContent = ICON[me];
        tries++;
        if (me === robot) {
          say.textContent = '비겼습니다. 다시.';
          A.pop(false);
        } else if (BEATS[me] === robot) {
          api.w.rps = 'win';
          say.textContent = '제가 졌습니다. 통과입니다.';
          api.ok();
        } else {
          say.textContent = tries > 4 ? '제가 이겼습니다. 저는 지치지 않습니다.' : '제가 이겼습니다. 다시.';
          A.buzz();
        }
      });
    });

    if (api.w.rps === 'win') { say.textContent = '제가 졌습니다. 통과입니다.'; }
  };

  WIDGETS.temp_fix = function (host, api) {
    host.innerHTML = '' +
      '<div class="wpad temp">' +
        '<div class="temp-read" data-read>21<small>°C</small></div>' +
        '<input class="temp-bar" type="range" min="16" max="28" step="1" value="21" aria-label="실내 온도">' +
        '<div class="temp-scale"><span>16°</span><span>22°</span><span>28°</span></div>' +
        '<div class="temp-row">' +
          '<span class="temp-say" data-say>손을 떼면 내려갑니다.</span>' +
          '<button class="temp-fix" type="button" data-fix>고정</button>' +
        '</div>' +
      '</div>';

    var box = $('.temp', host), read = $('[data-read]', host), bar = $('.temp-bar', host),
        say = $('[data-say]', host);
    var val = api.w.tempVal != null ? api.w.tempVal : 21;
    var lastTouch = Date.now();
    var done = api.w.temp === true;

    function draw() {
      read.innerHTML = val + '<small>°C</small>';
      read.classList.toggle('on', val === 22);
      bar.value = val;
      if (val === 22) say.textContent = '지금 고정을 누르세요.';
      else if (val < 22) say.textContent = Math.abs(22 - val) + '도 낮습니다.';
      else say.textContent = (val - 22) + '도 높습니다.';
      api.w.tempVal = val;
    }
    draw();

    if (done) { say.textContent = '22도로 고정되었습니다.'; read.classList.add('on'); }

    var iv = setInterval(function () {
      if (done || document.hidden) return;
      if (Date.now() - lastTouch < 1700) return;
      if (val > 16) { val--; draw(); }
    }, 2200);

    bar.addEventListener('input', function () {
      val = +bar.value; lastTouch = Date.now(); draw(); A.tick();
    });
    bar.addEventListener('pointerdown', function () { lastTouch = Date.now(); });
    bar.addEventListener('keydown', function () { lastTouch = Date.now(); });

    $('[data-fix]', host).addEventListener('click', function () {
      if (val === 22) {
        done = true; api.w.temp = true;
        say.textContent = '22도. 통과입니다.';
        api.ok();
      } else {
        box.classList.add('wrong');
        setTimeout(function () { box.classList.remove('wrong'); }, 320);
        say.textContent = '22도가 아닙니다. 지금 ' + val + '도입니다.';
        api.no();
        lastTouch = Date.now();
      }
    });

    /* 카드가 바뀌면 타이머 정리 */
    api.cleanup = function () { clearInterval(iv); };
  };

  WIDGETS.robot_check = function (host, api) {
    host.innerHTML = '' +
      '<div class="wpad robot">' +
        '<p>아래에 체크해 주세요. 거짓말은 하지 않으셔도 됩니다.</p>' +
        '<label class="chk"><input type="checkbox" data-r><span class="box"></span>' +
        '<span class="txt">나는 로봇입니다</span></label>' +
      '</div>';
    var cb = $('[data-r]', host);
    if (api.w.robot) cb.checked = true;
    cb.addEventListener('change', function () {
      if (cb.checked) { api.w.robot = true; A.pop(true); api.ok(); }
      else { api.w.robot = false; api.update(); }
    });
  };

  WIDGETS.traffic_light = function (host, api) {
    host.innerHTML = '' +
      '<div class="wpad">' +
        '<div class="light">' +
          '<span class="lamp" data-lamp></span>' +
          '<button class="light-btn" type="button" data-go>누르기</button>' +
        '</div>' +
        '<p class="light-say" data-say>초록불을 기다리세요.</p>' +
      '</div>';
    var lamp = $('[data-lamp]', host), say = $('[data-say]', host);
    var cur = 'r', done = !!api.w.traffic;
    function roll() {
      if (document.hidden) return;
      var p = Math.random();
      cur = p < 0.38 ? 'g' : (p < 0.7 ? 'y' : 'r');
      lamp.className = 'lamp ' + cur;
    }
    if (done) { cur = 'g'; lamp.className = 'lamp g'; say.textContent = '초록불에서 눌렀습니다. 통과.'; }
    else roll();
    var iv = done ? null : setInterval(roll, 950);
    $('[data-go]', host).addEventListener('click', function () {
      if (done) return;
      if (cur === 'g') {
        done = true; api.w.traffic = true; clearInterval(iv);
        say.textContent = '초록불에서 눌렀습니다. 통과.';
        api.ok();
      } else {
        say.textContent = cur === 'y' ? '노란불입니다. 초록불에만 눌러 주세요.' : '빨간불에 누르셨습니다. 다시.';
        api.no();
      }
    });
    api.cleanup = function () { clearInterval(iv); };
  };

  WIDGETS.tap_order = function (host, api) {
    var nums = [1, 2, 3, 4, 5, 6, 7, 8, 9].sort(function () { return Math.random() - .5; }).slice(0, 3);
    host.innerHTML = '<div class="wpad"><div class="tap" data-tap></div>' +
      '<p class="light-say" data-say>작은 수부터 누르세요.</p></div>';
    var box = $('[data-tap]', host), say = $('[data-say]', host);
    var next = 0, done = !!api.w.tap;
    var order = nums.slice().sort(function (a, b) { return a - b; });
    nums.sort(function () { return Math.random() - .5; }).forEach(function (n) {
      var b = document.createElement('button');
      b.type = 'button'; b.textContent = n;
      b.addEventListener('click', function () {
        if (done) return;
        if (n === order[next]) {
          b.classList.add('hit'); next++;
          A.pop(true);
          if (next === order.length) {
            done = true; api.w.tap = true;
            say.textContent = '순서가 맞습니다. 통과.';
            api.ok();
          }
        } else {
          next = 0;
          $$('button', box).forEach(function (x) { x.classList.remove('hit'); });
          say.textContent = '순서가 틀렸습니다. 처음부터.';
          api.no();
        }
      });
      box.appendChild(b);
    });
    if (api.w.tap) say.textContent = '순서가 맞습니다. 통과.';
  };

  /* ── 동의 체크박스 도망 ───────────────────── */
  (function setupAgree() {
    var target = el.allChk;
    var tries = 0, MAX = 3, last = 0, tired = false;

    function dodge() {
      var boxRect = el.agreeAll.getBoundingClientRect();
      var r = target.getBoundingClientRect();
      var maxX = Math.min(46, Math.max(0, (boxRect.width - r.width) / 2));
      var maxY = Math.min(14, Math.max(0, (boxRect.height - r.height) / 2));
      var dx = (Math.random() * 2 - 1) * maxX;
      var dy = (Math.random() * 2 - 1) * maxY;
      target.style.transform = 'translate(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px)';
      el.say.textContent = tries < 2 ? '잡아보세요.' : (tries === 2 ? '한 번 더.' : '지쳤습니다.');
      el.say.classList.add('show');
      A.tick();
      if (tries >= MAX) {
        tired = true;
        setTimeout(function () {
          if (!state.w.agree) el.say.textContent = '지쳤습니다. 이제 잡힙니다.';
        }, 420);
      }
    }

    function tryDodge() {
      if (tired) return false;
      var now = Date.now();
      if (now - last < 380) return !tired;
      last = now;
      if (tries >= MAX) { tired = true; return false; }
      tries++;
      dodge();
      return true;
    }

    target.addEventListener('pointerenter', function (e) {
      if (e.pointerType === 'touch') return;
      if (tries >= MAX) return;
      if (Date.now() - last < 380) return;
      tryDodge();
    });
    target.addEventListener('pointerdown', function (e) {
      if (tryDodge()) e.preventDefault();
    });
    target.addEventListener('click', function (e) {
      /* 키보드로 누른 경우(e.detail===0)는 도망가지 않습니다 */
      if (e.detail === 0) return;
      if (!tired && tries >= MAX) { /* 통과 */ return; }
      if (!tired) e.preventDefault();
    });
    resetAgree = function () { tries = 0; last = 0; tired = false; };
    el.allCb.addEventListener('change', function () {
      $$('.chk.sub input', el.agree).forEach(function (cb, i) { if (i < 3) cb.checked = el.allCb.checked; });
      if (el.allCb.checked) {
        state.w.agree = true;
        el.allChk.classList.add('set');
        el.allChk.style.transform = 'translate(0,0)';
        el.say.textContent = '동의했습니다.';
        el.say.classList.add('show');
        state.slowReveal = true;
        A.pop(true);
        startClock();
        evaluate();
      } else {
        state.w.agree = false;
        el.allChk.classList.remove('set');
        evaluate();
      }
    });
  })();

  /* ── 가입하기 버튼 도망 ────────────────────── */
  (function setupSubmit() {
    var MAX = 4;

    function move() {
      var boxRect = el.actions.getBoundingClientRect();
      var r = el.submit.getBoundingClientRect();
      var maxX = Math.max(0, (boxRect.width - r.width) / 2) + 26;
      var maxY = Math.max(0, (boxRect.height - r.height) / 2) + 10;
      var dx = (Math.random() * 2 - 1) * Math.min(46, maxX);
      var dy = (Math.random() * 2 - 1) * Math.min(30, maxY);
      el.submit.style.transform = 'translate(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px)';
    }

    el.submit.addEventListener('click', function (e) {
      e.preventDefault();
      startClock();

      if (state.ended) { newGame(state.mode); return; }

      var runIdx = state.seq.indexOf('run_button');
      var activeIsRun = state.active === runIdx && runIdx >= 0 && runIdx < state.revealed;

      if (activeIsRun) {
        if (state.dodge < MAX) {
          state.dodge++;
          move();
          toast(state.dodge < 3 ? '잡아보세요.' : '거의 다 됐습니다.', 1200);
          A.tick(); A.hv(10);
          return;
        }
        state.w.run = true;
        el.submit.style.transform = '';
        A.ding(); A.hv([20, 40, 20]);
        evaluate();
        return;
      }

      var left = failsList().length;
      if (left > 0) {
        toast('아직 ' + left + '단계를 통과하지 못했습니다.');
        A.buzz();
        denyFlash(false);
      }
    });
  })();

  /* ── 입력 ─────────────────────────────────── */
  el.pw.addEventListener('input', function () {
    state.pw = el.pw.value;
    var n = H.len(state.pw);
    el.len.textContent = n + '자';
    /* 확인란은 한 박자 늦게 따라옵니다 */
    el.pw2.value = H.chars(state.pw).slice(0, -1).join('');
    startClock();
    A.key(n);
    evaluate();
  });

  el.pw.addEventListener('focus', function () {
    if (!window.matchMedia('(max-width: 999px)').matches) return;
    setTimeout(function () {
      var headerEl = document.querySelector('.top');
      var header = headerEl ? headerEl.offsetHeight : 56;
      var vh = window.innerHeight;
      var roomy = header + el.card.offsetHeight + 132 < vh;
      if (roomy) {
        /* 규칙 카드와 비밀번호 칸이 함께 보이는 높이 — 카드를 헤더 바로 아래에 둡니다 */
        var target = window.scrollY + el.card.getBoundingClientRect().top - header - 10;
        window.scrollTo({ top: Math.max(0, target), behavior: 'smooth' });
        return;
      }
      try { el.card.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch (e) {}
      /* 그래도 입력칸이 화면 밖이면 그만큼만 더 올립니다 */
      setTimeout(function () {
        var r = el.pw.getBoundingClientRect();
        if (r.bottom > window.innerHeight - 10) {
          window.scrollBy({ top: r.bottom - window.innerHeight + 18, behavior: 'smooth' });
        }
      }, 160);
    }, 280);
  });

  el.pw.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { e.preventDefault(); el.pw.blur(); }
  });

  /* 아이디 중복확인 (농담) */
  el.dup.addEventListener('click', function () {
    if (el.dup.dataset.done === '1') { toast('사용 가능한 아이디입니다.'); return; }
    var gen = state.gen;
    el.dup.textContent = '확인 중…';
    A.tick();
    setTimeout(function () {
      if (gen !== state.gen) return;
      el.dup.textContent = '이미 사용 중';
      A.buzz();
      toast('이미 사용 중인 아이디입니다.');
      setTimeout(function () {
        if (gen !== state.gen) return;
        el.dup.textContent = '사용 가능';
        el.dup.classList.add('ok');
        el.dup.dataset.done = '1';
        A.ding();
        toast('…농담입니다. 사용 가능합니다.');
      }, 1100);
    }, 700);
  });

  /* 포기하기: 두 번 눌러야 */
  el.give.addEventListener('click', function () {
    if (state.ended) { showOverlay(); return; }
    var now = Date.now();
    if (now - state.giveArm < 3200) { endGame('giveup'); return; }
    state.giveArm = now;
    el.give.textContent = '정말 포기';
    toast('한 번 더 누르면 포기하고 결과가 나옵니다.');
    setTimeout(function () { if (!state.ended) el.give.textContent = '포기하기'; }, 3200);
  });

  /* ── 종료 ─────────────────────────────────── */
  function endGame(kind) {
    if (state.ended) return;
    state.ended = true;
    state.result = kind;
    if (state.cleanup) { try { state.cleanup(); } catch (e) {} state.cleanup = null; }
    clearTimeout(state.revealTimer);
    clearInterval(state.tick);

    state.seconds = Math.max(1, Math.round(elapsed()));
    var fails = failsList();
    state.steps = kind === 'win' ? state.seq.length : state.revealed - fails.length;
    if (state.steps < 0) state.steps = 0;

    saveBest();
    showOverlay();

    if (kind === 'win') { A.fanfare(); A.hv([30, 60, 30, 60, 140]); confetti(); }
    else { A.down(); A.hv([60, 60, 120]); }
  }

  function bestKey() { return 'g1.best.' + state.mode; }
  function readBest() {
    try { return JSON.parse(localStorage.getItem(bestKey()) || 'null'); } catch (e) { return null; }
  }
  function saveBest() {
    var cur = readBest();
    var better = !cur || state.steps > cur.steps || (state.steps === cur.steps && state.seconds < cur.seconds);
    state.newBest = !!(better && cur && state.steps > 0);
    if (better && state.steps > 0) {
      try {
        localStorage.setItem(bestKey(), JSON.stringify({ steps: state.steps, sec: state.seconds, at: Date.now() }));
      } catch (e) {}
    }
    renderBest();
  }
  function renderBest() {
    var b = readBest();
    if (!b) { el.bestLine.textContent = '아직 없음'; return; }
    el.bestLine.textContent = b.steps + '단계 · ' + fmt(b.sec);
  }

  /* ── 심사 등급 (도전 과제) ─────────────────── */
  function gradeText(win) {
    if (!win) {
      if (state.steps >= Math.ceil(state.seq.length * 0.75)) return '심사관 코멘트: 아깝습니다. 문턱에서 미끄러지셨네요.';
      if (state.steps >= 3) return '심사관 코멘트: 절반은 오셨습니다. 힌트는 부끄러운 게 아닙니다.';
      return '심사관 코멘트: 가입은 원래 어렵습니다. 다시 오세요.';
    }
    var score = 100 - state.hints * 12 - Math.max(0, Math.floor((state.seconds - 120) / 30)) * 4 +
      Math.min(state.maxStreak, 10);
    var g = score >= 100 ? 'S' : (score >= 85 ? 'A' : (score >= 65 ? 'B' : 'C'));
    var line = '심사 등급 ' + g + ' · ' +
      (state.hints === 0 ? '무힌트 통과' : '힌트 ' + state.hints + '회') + ' · ' + fmt(state.seconds);
    if (g === 'S') line += ' — 심사관이 도장을 두 번 찍었습니다.';
    else if (g === 'A') line += ' — 깔끔한 서류였습니다.';
    else if (g === 'B') line += ' — 통과는 통과입니다.';
    else line += ' — 우여곡절 끝에 승인됐습니다.';
    if (state.newBest) line += ' 신기록입니다!';
    return line;
  }

  /* ── 결과 화면 ─────────────────────────────── */
  function showOverlay() {
    var win = state.result === 'win';
    var timeout = state.result === 'timeout';

    el.ovKicker.textContent = win ? '가입 심사 결과 · 승인' : '가입 심사 결과';
    el.ovTitle.textContent = win ? '가입 성공' : (timeout ? '시간 초과' : '가입 포기');
    el.ovTitle.className = win ? 'win' : 'lose';
    el.ovLine.textContent = '가입 시도 ' + fmt(state.seconds) + ' · ' + state.steps + '단계 돌파' +
      (state.maxStreak >= 3 ? ' · 최고 ' + state.maxStreak + '연속 통과' : '');
    if (el.ovGrade) {
      el.ovGrade.textContent = gradeText(win);
      el.ovGrade.hidden = false;
    }

    drawCard();
    renderOvModes();
    el.ov.hidden = false;
    if (win) stampResult();

    el.submit.textContent = '다시 하기';
    el.give.textContent = '결과 보기';
    el.actions.classList.remove('dodging');
    el.submit.classList.remove('dodge');
    el.submit.style.transform = '';
  }

  function drawCard() {
    var win = state.result === 'win';
    var hintText = state.hints ? '힌트 ' + state.hints + '회 사용' : '힌트 없이 통과';
    G1.Card.render(el.ovCanvas, {
      win: win,
      timedout: state.result === 'timeout',
      timeText: fmt(state.seconds),
      steps: state.steps,
      total: state.seq.length,
      pw: state.pw,
      modeLabel: M[state.mode].name + ' · ' + state.seq.length + '단계',
      dateLabel: dateLabel(),
      hintText: hintText,
      kicker: win ? '12단계를 모두 통과했습니다' : (state.steps + '단계에서 멈췄습니다'),
      url: 'tlschs10038.github.io/play/signup',
      footnote: '이 카드는 브라우저에서 만들어졌습니다 · 실제 회원가입이 아닙니다'
    });
  }

  function stampResult() {
    var host = $('.ov-canvas');
    if (!host) return;
    $$('.ov-stamp', host).forEach(function (n) { n.remove(); });
    var s = document.createElement('div');
    s.className = 'stamp-hit ok ov-stamp';
    s.innerHTML = '<b>합격</b><i>가입 승인 · APPROVED</i>';
    host.appendChild(s);
  }

  function renderOvModes() {
    var html = '';
    ['normal', 'variants', 'hardcore'].forEach(function (m) {
      var on = m === state.mode;
      html += '<button type="button" class="mbtn' + (on ? ' is-on' : '') + '" data-mode="' + m + '"' +
        (on ? ' aria-current="true"' : '') + ' title="' + M[m].desc + '">' +
        '<b>' + M[m].name + '</b>' +
        '<span>' + M[m].count + '단계' + (on ? ' · 지금' : '') + '</span></button>';
    });
    el.ovModes.innerHTML = html;
    $$('.mbtn', el.ovModes).forEach(function (b) {
      b.addEventListener('click', function () {
        newGame(b.dataset.mode);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    });
  }

  el.ovClose.addEventListener('click', function () { el.ov.hidden = true; });

  var cardBlob = null, cardBlobFor = null;
  function currentBlob() {
    var key = [state.result, state.seconds, state.steps, state.mode, state.hints, state.pw].join('|');
    if (cardBlob && cardBlobFor === key) return Promise.resolve(cardBlob);
    return G1.Card.blob(el.ovCanvas).then(function (b) {
      cardBlob = b; cardBlobFor = key; return b;
    });
  }

  function download(b) {
    var url = URL.createObjectURL(b);
    var a = document.createElement('a');
    a.href = url;
    a.download = '절대가입못하는회원가입_' + dateLabel().replace(/[^0-9]/g, '') + '.png';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }

  el.save.addEventListener('click', function () {
    currentBlob().then(function (b) { download(b); toast('결과 카드를 저장했습니다.'); });
  });

  el.share.addEventListener('click', function () {
    var text = '『절대 가입 못 하는 회원가입』 ' + fmt(state.seconds) + ' · ' + state.steps + '단계 돌파. 너도 해봐: https://tlschs10038.github.io/play/signup/';
    currentBlob().then(function (b) {
      var file = null;
      try { file = new File([b], 'signup-result.png', { type: 'image/png' }); } catch (e) {}
      if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file], title: '절대 가입 못 하는 회원가입', text: text })
          .catch(function (err) { if (!err || err.name !== 'AbortError') fallback(); });
      } else if (navigator.share) {
        navigator.share({ title: '절대 가입 못 하는 회원가입', text: text })
          .catch(function (err) { if (!err || err.name !== 'AbortError') fallback(); });
      } else {
        fallback();
      }
      function fallback() {
        download(b);
        toast('카드를 저장했습니다. 공유할 곳에 붙여넣어 주세요.', 2800);
      }
    });
  });

  /* ── 모드 시트 ─────────────────────────────── */
  function openSheet() {
    var html = '';
    ['normal', 'variants', 'hardcore'].forEach(function (m) {
      html += '<li><div class="mt"><b>' + M[m].name + ' ' + M[m].count + '단계</b>' +
        (m === state.mode ? '<i>지금</i>' : '') + '</div>' +
        '<p>' + M[m].desc + '</p>' +
        '<button type="button" data-mode="' + m + '">이 코스로 시작</button></li>';
    });
    el.modeList.innerHTML = html;
    $$('button[data-mode]', el.modeList).forEach(function (b) {
      b.addEventListener('click', function () {
        el.sheet.hidden = true;
        if (!state.ended && state.started) {
          if (!window.confirm('지금 기록은 사라집니다. 새로 시작할까요?')) return;
        }
        newGame(b.dataset.mode);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    });
    el.sheet.hidden = false;
  }
  el.modeOpen.addEventListener('click', openSheet);
  el.modeOpen2.addEventListener('click', openSheet);
  el.sheetClose.addEventListener('click', function () { el.sheet.hidden = true; });
  el.sheet.addEventListener('click', function (e) { if (e.target === el.sheet) el.sheet.hidden = true; });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      if (!el.ov.hidden) el.ov.hidden = true;
      if (!el.sheet.hidden) el.sheet.hidden = true;
    }
  });

  /* ── 음소거 ───────────────────────────────── */
  function paintMute() {
    el.mute.textContent = A.isMuted() ? '🔇' : '🔊';
    el.mute.setAttribute('aria-pressed', A.isMuted() ? 'true' : 'false');
    el.mute.setAttribute('aria-label', A.isMuted() ? '소리 켜기' : '소리 끄기');
  }
  el.mute.addEventListener('click', function () {
    A.toggle(); paintMute(); A.pop(true);
  });
  paintMute();

  /* ── 축하 조각 ─────────────────────────────── */
  function confetti() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var wrap = document.createElement('div');
    wrap.className = 'confetti';
    var colors = ['#0b8a57', '#e5b53d', '#d9664f', '#3c6fd1', '#8a6fd1'];
    for (var i = 0; i < 34; i++) {
      var s = document.createElement('i');
      s.style.left = (Math.random() * 100) + 'vw';
      s.style.background = colors[i % colors.length];
      s.style.setProperty('--dx', (Math.random() * 120 - 60) + 'px');
      s.style.setProperty('--rot', (Math.random() * 720 - 360) + 'deg');
      s.style.animationDuration = (1.6 + Math.random() * 1.2) + 's';
      s.style.animationDelay = (Math.random() * .35) + 's';
      wrap.appendChild(s);
    }
    (el.ov.hidden ? document.body : el.ov).appendChild(wrap);
    setTimeout(function () { wrap.remove(); }, 3200);
  }

  /* ── 시작 ─────────────────────────────────── */
  var qs = new URLSearchParams(location.search);
  renderBest();
  newGame(qs.get('mode') || 'normal');

  /* 테스트용 최소 노출 (읽기 전용) */
  window.G1.debug = function () {
    return {
      mode: state.mode, seq: state.seq.slice(), revealed: state.revealed,
      active: state.active, pw: state.pw, w: JSON.parse(JSON.stringify(state.w)),
      steps: state.steps, ended: state.ended, result: state.result,
      retired: Object.keys(state.retired)
    };
  };
})();
