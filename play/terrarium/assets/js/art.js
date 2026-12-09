/* 작은 생태계 — 캔버스 그림 도구
 * 외부 이미지 없이 생물·식물·소품·기념품을 그립니다.
 * 모든 생물은 form(그림 종류)과 색/깃발(fl)로 구분됩니다.
 */
(function (root) {
  'use strict';

  var TAU = Math.PI * 2;

  function rr(ctx, x, y, w, h, r) {
    r = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function ell(ctx, x, y, rx, ry, rot) {
    ctx.beginPath();
    ctx.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot || 0, 0, TAU);
  }
  function lin(ctx, x0, y0, x1, y1, stops) {
    var g = ctx.createLinearGradient(x0, y0, x1, y1);
    stops.forEach(function (s) { g.addColorStop(s[0], s[1]); });
    return g;
  }
  function rad(ctx, x, y, r0, r1, stops) {
    var g = ctx.createRadialGradient(x, y, r0, x, y, r1);
    stops.forEach(function (s) { g.addColorStop(s[0], s[1]); });
    return g;
  }
  function hexToRgb(hex) {
    if (!hex) return [120, 120, 120];
    var h = hex.replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function shade(hex, k, a) {
    var c = hexToRgb(hex);
    var f = function (v) { return Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k)); };
    return 'rgba(' + f(c[0]) + ',' + f(c[1]) + ',' + f(c[2]) + ',' + (a == null ? 1 : a) + ')';
  }
  function mix(a, b, k, alpha) {
    var ca = hexToRgb(a), cb = hexToRgb(b);
    return 'rgba(' + Math.round(ca[0] + (cb[0] - ca[0]) * k) + ',' + Math.round(ca[1] + (cb[1] - ca[1]) * k) + ',' + Math.round(ca[2] + (cb[2] - ca[2]) * k) + ',' + (alpha == null ? 1 : alpha) + ')';
  }

  /* ── 일러스트 스프라이트 ─────────────────────────────────
   * assets/sprites/manifest.js의 손그림 수채화 PNG(투명)를 그립니다.
   * 그림이 아직 안 왔으면 아래 벡터 그림으로 그려 두고, 도착하면 0.3초에 걸쳐
   * 겹쳐 그려 부드럽게 바뀝니다.
   */
  var SPRSET = (root.TCSprites && root.TCSprites.items) || {};
  var SPRBASE = (root.TCSprites && root.TCSprites.base) || 'assets/sprites/';
  var SPRCACHE = {};
  var SPRFADE = 320;

  /* 그림 요청은 한 번에 몇 장씩만 보냅니다.
     도감처럼 여러 장을 한꺼번에 그리는 화면에서 모바일 브라우저가
     ERR_INSUFFICIENT_RESOURCES로 스크립트·그림 요청을 놓치는 것을 막습니다. */
  var QIMGS = [], QACTIVE = 0, QMAX = 2;
  function pumpImages() {
    while (QACTIVE < QMAX && QIMGS.length) {
      var job = QIMGS.shift();
      QACTIVE += 1;
      job.st.img.src = SPRBASE + job.it.f;
    }
  }
  function imageDone() {
    QACTIVE = Math.max(0, QACTIVE - 1);
    pumpImages();
  }

  function spriteState(key) {
    var it = SPRSET[key];
    if (!it) return null;
    var st = SPRCACHE[key];
    if (!st) {
      st = { img: new Image(), p: 0, t0: 0, queued: true };
      st.img.decoding = 'async';
      st.img.onload = function () { st.t0 = (root.performance ? performance.now() : Date.now()); imageDone(); };
      st.img.onerror = function () {
        // 한 번은 다시 시도합니다 — 모바일에서 요청이 몰려 놓치는 경우가 있습니다
        st.tries = (st.tries || 0) + 1;
        if (st.tries <= 1) {
          root.setTimeout(function () {
            st.img.src = SPRBASE + it.f + '?r=' + st.tries;
          }, 700);
          return;
        }
        st.bad = true; imageDone();
      };
      SPRCACHE[key] = st;
      QIMGS.push({ st: st, it: it });
      pumpImages();
    }
    if (st.bad) return null;
    if (!st.img.complete || !st.img.naturalWidth) return null;
    if (!st.t0) st.t0 = 1;
    var now = root.performance ? performance.now() : Date.now();
    st.p = Math.max(0, Math.min(1, (now - st.t0) / SPRFADE));
    return st;
  }

  function spriteAlpha(key) {
    var st = spriteState(key);
    return st ? st.p : 0;
  }

  /* h: 로컬 단위 높이, sy/sx: 숨쉬기, tilt: 기울기, dy: 들썩임, alpha: 투명도 */
  /* ── 환경 색조에 물든 스프라이트 ──────────────────────────
   * 수채화 배경 위에 생물만 쨍하게 오려 붙은 느낌을 없애려고, 생물 그림에
   * 그 장소의 빛(숲의 아침빛, 물빛, 흙빛, 저녁빛)을 한 번만 입혀 둡니다.
   * 매 프레임 필터를 거는 대신 처음 쓸 때 한 장 만들어 캐시합니다.
   */
  var TINT_DEF = {
    /* 생물 고유의 빛깔이 살아 있도록 환경 색조는 아주 옅게만 입힙니다 */
    forest: { f: 'saturate(.94) brightness(1.0) contrast(.99)', c: '255,246,216', a: .045 },
    pond:   { f: 'saturate(.93) brightness(.995) contrast(.99)', c: '198,228,214', a: .055 },
    sand:   { f: 'saturate(.95) brightness(1.01) contrast(.99)', c: '255,216,158', a: .065 },
    snow:   { f: 'saturate(.88) brightness(1.03) contrast(.98)', c: '226,240,255', a: .075 },
    dusk:   { f: 'saturate(.9) brightness(.94) contrast(.99)', c: '255,150,86', a: .085 },
    night:  { f: 'saturate(.84) brightness(.86) contrast(1.0)', c: '52,78,142', a: .12 },
    soil:   { f: 'saturate(.95) brightness(.97) contrast(1.0)', c: '126,88,52', a: .06 },
    aqua:   { f: 'saturate(.94) brightness(.97) contrast(1.0)', c: '44,116,120', a: .07 },
    /* 전경(생물 앞) 풀은 조금 어둡고 짙게 — 화면 가까이 있다는 느낌 */
    frontforest: { f: 'saturate(.9) brightness(.82) contrast(1.06)', c: '40,56,34', a: .14 },
    frontsand:   { f: 'saturate(.92) brightness(.86) contrast(1.05)', c: '96,70,36', a: .16 },
    frontsnow:   { f: 'saturate(.8) brightness(.95) contrast(1.02)', c: '120,146,170', a: .14 },
    frontpond:   { f: 'saturate(.88) brightness(.84) contrast(1.05)', c: '36,66,56', a: .15 },
    frontdusk:   { f: 'saturate(.86) brightness(.76) contrast(1.04)', c: '70,40,26', a: .2 },
    frontnight:  { f: 'saturate(.7) brightness(.62) contrast(1.05)', c: '28,44,80', a: .26 }
  };
  var TINTED = {}, TINT_Q = [], TINT_MAX = 72;
  function tintedSprite(key, name) {
    var def = TINT_DEF[name];
    if (!def) return null;
    var st = spriteState(key);
    if (!st) return null;
    var ck = key + '|' + name;
    var hit = TINTED[ck];
    if (hit) return hit;
    var cv = document.createElement('canvas');
    cv.width = st.img.naturalWidth; cv.height = st.img.naturalHeight;
    var c = cv.getContext('2d');
    try { c.filter = def.f; } catch (e) {}
    c.drawImage(st.img, 0, 0);
    try { c.filter = 'none'; } catch (e) {}
    c.globalCompositeOperation = 'source-atop';
    c.fillStyle = 'rgba(' + def.c + ',' + def.a + ')';
    c.fillRect(0, 0, cv.width, cv.height);
    c.globalCompositeOperation = 'source-over';
    TINTED[ck] = cv;
    TINT_Q.push(ck);
    while (TINT_Q.length > TINT_MAX) { delete TINTED[TINT_Q.shift()]; }
    return cv;
  }

  function drawSprite(ctx, key, o) {
    var it = SPRSET[key];
    var st = spriteState(key);
    if (!it || !st) return false;
    o = o || {};
    var src = st.img;
    if (o.tint) { var tc = tintedSprite(key, o.tint); if (tc) src = tc; }
    var h = (o.h || it.dh) * (o.sy || 1);
    var w = h * it.w / it.h * (o.sx || 1);
    ctx.save();
    if (o.alpha != null) ctx.globalAlpha *= o.alpha;
    if (o.tilt) ctx.rotate(o.tilt);
    ctx.drawImage(src, -w * it.ax, -h * it.ay + (o.dy || 0), w, h);
    ctx.restore();
    return true;
  }

  function preloadSprites() {
    /* 98장을 한꺼번에 요청하면 모바일 브라우저가 ERR_INSUFFICIENT_RESOURCES로
       몇 장을 놓치므로 조금씩 나눠 받습니다. */
    var keys = Object.keys(SPRSET);
    var i = 0;
    function step() {
      var n = 0;
      while (i < keys.length && n < 2) { spriteState(keys[i++]); n++; }
      if (i < keys.length) root.setTimeout(step, 190);
    }
    // 첫 화면이 뜬 뒤에 천천히 받습니다 — 모바일에서 요청이 몰리지 않도록
    root.setTimeout(step, 480);
    // 다 받으면 준비 콜백 (화면에 그려 둔 도감·상점 아이콘을 다시 그립니다)
    root.setTimeout(flushReady, 3200);
  }

  var READY_CBS = [], READY_DONE = false, READY_TIMER = null;
  function flushReady() {
    if (READY_DONE) return;
    READY_DONE = true;
    var cbs = READY_CBS.slice(); READY_CBS.length = 0;
    cbs.forEach(function (fn) { try { fn(); } catch (e) {} });
  }
  function onReady(fn) {
    if (READY_DONE) { fn(); return; }
    READY_CBS.push(fn);
    var keys = Object.keys(SPRSET);
    var all = keys.every(function (k) {
      var st = SPRCACHE[k];
      return st && st.img.complete && st.img.naturalWidth;
    });
    if (all) flushReady();
  }

  /* 큰 그림(배경·종이 질감)은 투명도 없이 그대로 씁니다 */
  var BIGIMG = {};
  function image(src) {
    var st = BIGIMG[src];
    if (!st) {
      st = { img: new Image() };
      st.img.decoding = 'async';
      st.img.src = src;
      BIGIMG[src] = st;
    }
    if (!st.img.complete || !st.img.naturalWidth) return null;
    return st.img;
  }

  /* 빛망울 스프라이트 (shadowBlur 대신 미리 그린 원) */
  var glowCache = {};
  function glowSprite(color) {
    if (glowCache[color]) return glowCache[color];
    var cv = document.createElement('canvas');
    cv.width = cv.height = 128;
    var c = cv.getContext('2d');
    var m = String(color).match(/[\d.]+/g) || [];
    var rgb = m.length >= 3 ? m.slice(0, 3).join(',') : '255,255,255';
    var g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(' + rgb + ',1)');
    g.addColorStop(0.35, 'rgba(' + rgb + ',0.45)');
    g.addColorStop(1, 'rgba(' + rgb + ',0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
    glowCache[color] = cv;
    return cv;
  }
  function glow(ctx, color, x, y, r, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha == null ? 0.8 : alpha;
    ctx.drawImage(glowSprite(color), x - r, y - r, r * 2, r * 2);
    ctx.restore();
  }

  /* ── 접지 그림자 ────────────────────────────────────────
   * 발밑에서 가장자리로 사라지는 부드러운 그림자. 미리 만들어 둔 한 장을
   * 늘리고 줄여 그리므로 프레임 비용이 거의 없습니다.
   */
  var SHADOW_TEX = {};
  function shadowTex(kind) {
    if (SHADOW_TEX[kind]) return SHADOW_TEX[kind];
    var n = 64, cv = document.createElement('canvas');
    cv.width = n; cv.height = n;
    var c = cv.getContext('2d');
    var col = kind === 'water' ? '32,66,74' : (kind === 'night' ? '16,24,44' : (kind === 'snow' ? '86,110,138' : '38,42,28'));
    var g = c.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    g.addColorStop(0, 'rgba(' + col + ',1)');
    g.addColorStop(0.42, 'rgba(' + col + ',.72)');
    g.addColorStop(0.72, 'rgba(' + col + ',.26)');
    g.addColorStop(0.9, 'rgba(' + col + ',.07)');
    g.addColorStop(1, 'rgba(' + col + ',0)');
    c.fillStyle = g;
    c.fillRect(0, 0, n, n);
    SHADOW_TEX[kind] = cv;
    return cv;
  }
  function softShadow(ctx, x, y, rx, ry, a, kind) {
    if (a <= 0.003 || rx < 0.6) return;
    var t = shadowTex(kind || 'soil');
    ctx.save();
    ctx.globalAlpha = Math.min(1, a);
    ctx.drawImage(t, x - rx, y - ry, rx * 2, ry * 2);
    ctx.restore();
  }

  function shadow(ctx, x, y, rx, ry, a) {
    ctx.save();
    ctx.fillStyle = 'rgba(28,34,24,' + (a == null ? 0.16 : a) + ')';
    ell(ctx, x, y, rx, ry); ctx.fill();
    ctx.restore();
  }

  function outline(ctx, color, lw) {
    ctx.strokeStyle = color; ctx.lineWidth = lw || 1.2; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  }

  /* 눈: blink면 감은 선, gaze로 동공 이동 */
  function eye(ctx, x, y, r, blink, gazeX, gazeY, dark) {
    if (blink) {
      ctx.strokeStyle = dark || '#2a2119'; ctx.lineWidth = Math.max(1, r * 0.4); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(x, y, r * 0.8, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
      return;
    }
    ctx.fillStyle = dark || '#241d16';
    ell(ctx, x, y, r, r * 1.06); ctx.fill();
    var gx = Math.max(-1, Math.min(1, gazeX || 0)) * r * 0.3;
    var gy = Math.max(-1, Math.min(1, gazeY || 0)) * r * 0.26;
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ell(ctx, x + r * 0.28 + gx, y - r * 0.3 + gy, r * 0.34, r * 0.34); ctx.fill();
  }

  function heart(ctx, x, y, s, color) {
    ctx.save();
    ctx.translate(x, y); ctx.scale(s, s);
    ctx.beginPath();
    ctx.moveTo(0, 3);
    ctx.bezierCurveTo(-7, -3, -4, -9, 0, -5);
    ctx.bezierCurveTo(4, -9, 7, -3, 0, 3);
    ctx.fillStyle = color || '#e5807f'; ctx.fill();
    ctx.restore();
  }
  function sparkle(ctx, x, y, r, color, alpha) {
    ctx.save(); ctx.globalAlpha = alpha == null ? 1 : alpha;
    ctx.strokeStyle = color || '#fff8dc'; ctx.lineWidth = 1.2; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y - r); ctx.lineTo(x, y + r);
    ctx.moveTo(x - r, y); ctx.lineTo(x + r, y);
    ctx.stroke();
    ctx.restore();
  }
  function zzz(ctx, x, y, t, color) {
    ctx.save();
    ctx.fillStyle = color || 'rgba(70,80,90,.55)';
    ctx.font = 'italic 11px Georgia, serif';
    for (var i = 0; i < 2; i++) {
      var k = (t * 0.25 + i * 0.5) % 1;
      ctx.globalAlpha = 0.65 * (1 - k);
      ctx.fillText('z', x + i * 7 + k * 3, y - k * 14);
    }
    ctx.restore();
  }

  /* ────────────────────────── 생물 ────────────────────────── */

  function drawCreature(ctx, sp, o) {
    if (!sp || !sp.art) return;
    var a = sp.art;
    var s = (o.s || 1) * (a.s || 1);
    var dir = o.dir == null ? 1 : (o.dir < 0 ? -1 : 1);
    ctx.save();
    if (o.alpha != null) ctx.globalAlpha = o.alpha;
    ctx.translate(o.x || 0, o.y || 0);
    if (o.rot) ctx.rotate(o.rot);
    ctx.scale(dir * s * (o.sx || 1), s * (o.sy || 1));
    // 희귀 변종 — 그림 전체에 옅은 빛깔을 입힙니다
    if (o.variant) {
      var vf = {
        golden: 'sepia(0.62) saturate(2.4) hue-rotate(-12deg) brightness(1.08)',
        albino: 'grayscale(0.82) brightness(1.2)',
        autumn: 'saturate(1.55) hue-rotate(-18deg)',
        frost: 'hue-rotate(165deg) saturate(1.15) brightness(1.05)'
      }[o.variant];
      if (vf) { try { ctx.filter = vf; } catch (e) {} }
    }
    var anim = o.anim || 'idle';
    var t = o.t || 0;
    var ph = o.phase || 0;

    var spKey = 'sp:' + sp.id;
    var spA = spriteAlpha(spKey);
    var spSy = 1, spTilt = 0, spDy = 0;
    if (spA > 0) {
      if (anim === 'walk') { spTilt = Math.sin(t * 8.4 + ph) * 0.028; spDy = -Math.abs(Math.sin(t * 8.4 + ph)) * 0.8; }
      else if (anim === 'eat') { spTilt = -0.03 + Math.sin(t * 9 + ph) * 0.055; }
      else if (anim === 'nap') { spSy = 0.965; spDy = 0.6; }
      else if (anim === 'startle') { spSy = 1.05; spDy = -1.2; }
      else if (anim === 'pet' || anim === 'happy') { spDy = -Math.abs(Math.sin(t * 7 + ph)) * 1.6; }
      else if (anim === 'drink') { spTilt = -0.10 + Math.sin(t * 6.2 + ph) * 0.06; spDy = 0.7; }
      else if (anim === 'bask') { spSy = 0.945; spDy = 0.9; spTilt = Math.sin(t * 1.6 + ph) * 0.012; }
      else if (anim === 'sniff') { spTilt = 0.07 * Math.sin(t * 8.2 + ph) - 0.02; spDy = 0.5; }
      else if (anim === 'climb') { spTilt = 0.16; spDy = -0.4; }
      else if (anim === 'preen') { spTilt = Math.sin(t * 3.2 + ph) * 0.045; }
      else if (anim === 'stretch') { spSy = 1.035; }
      else if (anim === 'fly' || anim === 'swim') { spDy = Math.sin(t * 3.2 + ph) * 0.9; }
      else { spSy = 1 + Math.sin(t * 2.0 + ph) * 0.012; }
    }

    if (spA < 0.999) switch (a.form) {
      case 'mammal': mammal(ctx, sp, t, ph, anim, o); break;
      case 'bird': bird(ctx, sp, t, ph, anim, o); break;
      case 'fish': fish(ctx, sp, t, ph, anim, o); break;
      case 'frog': frog(ctx, sp, t, ph, anim, o); break;
      case 'salamander': salamander(ctx, sp, t, ph, anim, o); break;
      case 'snail': snail(ctx, sp, t, ph, anim, o); break;
      case 'beetle':
      case 'waterbeetle': beetle(ctx, sp, t, ph, anim, o); break;
      case 'ladybug': ladybug(ctx, sp, t, ph, anim, o); break;
      case 'butterfly': butterfly(ctx, sp, t, ph, anim, o); break;
      case 'dragonfly': dragonfly(ctx, sp, t, ph, anim, o); break;
      case 'firefly': firefly(ctx, sp, t, ph, anim, o); break;
      case 'ant': ant(ctx, sp, t, ph, anim, o); break;
      case 'cricket': cricket(ctx, sp, t, ph, anim, o); break;
      case 'cicada': cicada(ctx, sp, t, ph, anim, o); break;
      case 'longhorn': longhorn(ctx, sp, t, ph, anim, o); break;
      default: break;
    }
    if (spA > 0) {
      drawSprite(ctx, spKey, { h: SPRSET[spKey].dh / (a.s || 1), sy: spSy, tilt: spTilt, dy: spDy, alpha: spA, tint: o.tint });
    }
    ctx.restore();
  }

  function eyeGaze(o) { return o.gaze || { x: 0, y: 0 }; }

  function mammal(ctx, sp, t, ph, anim, o) {
    var c = sp.art.c, fl = sp.art.fl;
    var body = c[0], belly = c[1], darkc = c[2];
    var walk = (anim === 'walk') ? Math.sin(t * 9 + ph) : 0;
    var nap = anim === 'nap';
    var stretch = anim === 'stretch';
    var startle = anim === 'startle';
    var eat = anim === 'eat';
    var pec = anim === 'pet' || anim === 'happy';
    var bob = Math.sin(t * 2.1 + ph) * 0.9;
    var jump = pec ? -Math.abs(Math.sin(t * 7 + ph)) * 2.2 : 0;
    var gz = eyeGaze(o);
    var blink = o.blink;

    // 꼬리
    ctx.save();
    if (fl.indexOf('bushyTail') >= 0) {
      ctx.fillStyle = body;
      var tw = Math.sin(t * 1.7 + ph) * 3;
      ell(ctx, -21, -19 + tw * 0.3, 8, 13, -0.55 - tw * 0.02); ctx.fill();
      ctx.strokeStyle = shade(body, -0.25); ctx.lineWidth = 1; ctx.stroke();
      if (fl.indexOf('whiteTip') >= 0) { ctx.fillStyle = '#f7f2e6'; ell(ctx, -27, -27 + tw * 0.4, 4.5, 5.5, -0.4); ctx.fill(); }
      if (fl.indexOf('mask') >= 0) {
        ctx.strokeStyle = shade(body, -0.4, 0.7); ctx.lineWidth = 2.2;
        for (var r = 0; r < 3; r++) { ctx.beginPath(); ctx.arc(-19, -18, 7 - r * 1.6, -1.9, 0.1); ctx.stroke(); }
      }
    } else if (fl.indexOf('curlTail') >= 0) {
      ctx.strokeStyle = body; ctx.lineWidth = 4.4; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-12, -12);
      ctx.bezierCurveTo(-28, -14, -26, -30, -14, -28);
      ctx.stroke();
      ctx.strokeStyle = shade(body, 0.15, 0.6); ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(-12, -12); ctx.bezierCurveTo(-21, -14, -20, -24, -13, -25); ctx.stroke();
    } else if (fl.indexOf('longTail') >= 0) {
      ctx.strokeStyle = body; ctx.lineWidth = 3.6; ctx.lineCap = 'round';
      var sw = Math.sin(t * 1.3 + ph) * 5;
      ctx.beginPath(); ctx.moveTo(-13, -14); ctx.quadraticCurveTo(-26, -18 + sw, -30, -10 + sw); ctx.stroke();
      if (fl.indexOf('stripes') >= 0) {
        ctx.strokeStyle = shade(body, -0.45); ctx.lineWidth = 2;
        for (var q = 0; q < 3; q++) { ctx.beginPath(); ctx.moveTo(-15 - q * 4, -20 + q * 2); ctx.lineTo(-17 - q * 4, -12 + q * 2); ctx.stroke(); }
      }
    } else if (fl.indexOf('stubTail') < 0) {
      ctx.strokeStyle = body; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-13, -13); ctx.quadraticCurveTo(-20, -10 + Math.sin(t * 2 + ph) * 2, -22, -16); ctx.stroke();
    }

    // 다리
    ctx.fillStyle = shade(body, -0.12);
    var legY = -4;
    var lift = nap ? 0 : Math.abs(walk) * 1.6;
    if (nap) {
      // 엎드린 다리
      ell(ctx, -9, -4, 5, 3); ctx.fill();
      ell(ctx, 8, -4, 5, 3); ctx.fill();
    } else {
      ell(ctx, -9, legY - (walk > 0 ? lift : 0), 3.4, 5.2); ctx.fill();
      ell(ctx, 7, legY - (walk < 0 ? lift : 0), 3.4, 5.2); ctx.fill();
      ell(ctx, -4, legY, 3, 4.6); ctx.fill();
      ell(ctx, 11, legY, 3, 4.6); ctx.fill();
    }

    var bodyY = -15 + bob + jump + (stretch ? 2 : 0) + (nap ? 4 : 0);
    var bodyRx = stretch ? 22 : 17;
    var bodyRy = nap ? 9 : (stretch ? 9 : 11.5);

    // 몸통
    var bg = lin(ctx, 0, bodyY - bodyRy, 0, bodyY + bodyRy, [[0, body], [1, shade(body, -0.12)]]);
    ctx.fillStyle = bg;
    ell(ctx, 0, bodyY, bodyRx, bodyRy, stretch ? -0.05 : 0); ctx.fill();
    outline(ctx, shade(body, -0.38, 0.85), 1.1); ctx.stroke();

    // 배
    ctx.fillStyle = fl.indexOf('band') >= 0 ? shade(belly, 0.02) : shade(belly, 0, 0.92);
    ell(ctx, 3, bodyY + 3.2, bodyRx * 0.58, bodyRy * 0.52); ctx.fill();

    // 반달/줄무늬/점
    ctx.save();
    ell(ctx, 0, bodyY, bodyRx - 1, bodyRy - 1); ctx.clip();
    if (fl.indexOf('band') >= 0) {
      ctx.strokeStyle = shade(belly, 0.1); ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(6, bodyY + 1, 8, -1.2, 1.2); ctx.stroke();
    }
    if (fl.indexOf('stripes') >= 0) {
      ctx.strokeStyle = shade(darkc, 0.02, 0.9); ctx.lineWidth = 2.6;
      for (var i = -1; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(-8 + i * 6, bodyY - 11);
        ctx.quadraticCurveTo(-10 + i * 6, bodyY, -8 + i * 6, bodyY + 10);
        ctx.stroke();
      }
    }
    if (fl.indexOf('spots') >= 0) {
      ctx.fillStyle = shade(darkc, 0.05, 0.55);
      for (var s2 = 0; s2 < 7; s2++) {
        var ang = s2 * 2.1 + ph;
        ell(ctx, Math.cos(ang) * 8, bodyY + Math.sin(ang) * 5, 1.6, 1.4); ctx.fill();
      }
    }
    if (fl.indexOf('calico') >= 0) {
      ctx.fillStyle = shade(c[1], 0, 0.95);
      ell(ctx, -7, bodyY - 4, 7, 5, 0.3); ctx.fill();
      ctx.fillStyle = shade(c[2], 0, 0.92);
      ell(ctx, 6, bodyY + 1, 6, 4, -0.4); ctx.fill();
    }
    ctx.restore();

    // 털 결
    ctx.strokeStyle = shade(body, 0.22, 0.5); ctx.lineWidth = 0.9;
    for (var f = 0; f < 4; f++) {
      ctx.beginPath(); ctx.moveTo(-10 + f * 5, bodyY - bodyRy + 1); ctx.lineTo(-11 + f * 5, bodyY - bodyRy + 3.6); ctx.stroke();
    }

    // 목 / 머리
    var headX = 13, headY = bodyY - 10 + (eat ? 5 : 0) + (nap ? 2 : 0);
    if (nap) { headX = 6; headY = bodyY - 1; }
    var headR = fl.indexOf('heavy') >= 0 ? 11 : 9.4;
    ctx.fillStyle = body;
    ell(ctx, headX, headY, headR, headR * 0.92); ctx.fill();
    outline(ctx, shade(body, -0.38, 0.85), 1); ctx.stroke();

    // 귀
    ctx.fillStyle = body;
    if (fl.indexOf('catEars') >= 0) {
      [-1, 1].forEach(function (k) {
        ctx.fillStyle = body;
        ctx.beginPath();
        ctx.moveTo(headX - 7 + k * 4.2, headY - 6.5);
        ctx.lineTo(headX - 9.5 + k * 5.4, headY - 14.2);
        ctx.lineTo(headX - 1.5 + k * 4.2, headY - 9.6);
        ctx.closePath(); ctx.fill();
        outline(ctx, shade(body, -0.35, 0.75), 0.9); ctx.stroke();
        ctx.fillStyle = 'rgba(226,150,140,.6)';
        ctx.beginPath();
        ctx.moveTo(headX - 6.4 + k * 4.2, headY - 8.1);
        ctx.lineTo(headX - 8.2 + k * 4.8, headY - 12.6);
        ctx.lineTo(headX - 3.4 + k * 4.2, headY - 10);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = body;
      });
    } else if (fl.indexOf('longEars') >= 0) {
      ell(ctx, headX - 4, headY - 13, 2.6, 8, -0.24); ctx.fill();
      ell(ctx, headX + 3, headY - 13, 2.6, 8, 0.2); ctx.fill();
      ctx.fillStyle = shade(belly, 0.1, 0.8);
      ell(ctx, headX - 4, headY - 13, 1.2, 5.6, -0.24); ctx.fill();
      ell(ctx, headX + 3, headY - 13, 1.2, 5.6, 0.2); ctx.fill();
      ctx.fillStyle = body;
    } else {
      ell(ctx, headX - 6, headY - 7, 3.8, 4); ctx.fill();
      ell(ctx, headX + 5, headY - 7, 3.8, 4); ctx.fill();
      ctx.fillStyle = shade(belly, 0.1, 0.75);
      ell(ctx, headX - 6, headY - 7, 2, 2.2); ctx.fill();
      ell(ctx, headX + 5, headY - 7, 2, 2.2); ctx.fill();
      ctx.fillStyle = body;
    }

    // 얼굴 무늬
    if (fl.indexOf('mask') >= 0 && sp.id !== 'raccoon') {
      ctx.fillStyle = shade(darkc, 0, 0.5);
      ell(ctx, headX + 2, headY - 1, 7, 3.4); ctx.fill();
    }
    if (sp.id === 'raccoon') {
      ctx.fillStyle = 'rgba(40,36,30,.88)';
      ell(ctx, headX - 1, headY - 1, 4.6, 3.2, -0.2); ctx.fill();
      ell(ctx, headX + 6, headY - 1, 4, 3, 0.2); ctx.fill();
    }
    if (fl.indexOf('calico') >= 0) {
      ctx.fillStyle = shade(c[1], 0, 0.9);
      ell(ctx, headX + 1, headY - 6, 4.5, 3, 0.4); ctx.fill();
    }

    // 눈
    var ey = headY - 1.5;
    if (nap) {
      ctx.strokeStyle = '#2a2119'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(headX + 1, ey, 2.2, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
      ctx.beginPath(); ctx.arc(headX + 7.4, ey, 2.2, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
    } else {
      eye(ctx, headX + 1.4, ey, 1.55, blink, gz.x, gz.y, '#2a2119');
      eye(ctx, headX + 7.2, ey, 1.55, blink, gz.x, gz.y, '#2a2119');
    }

    // 코 / 입
    ctx.fillStyle = fl.indexOf('longSnout') >= 0 ? shade(darkc, 0.1) : '#3a2b22';
    if (fl.indexOf('longSnout') >= 0) {
      ell(ctx, headX + 12, headY + 2, 5.4, 3.6); ctx.fill();
      ctx.fillStyle = shade(body, 0.1);
      ell(ctx, headX + 13, headY + 1, 3.4, 2.2); ctx.fill();
      ctx.fillStyle = '#2a2119'; ell(ctx, headX + 15.6, headY + 1.2, 1.2, 1.1); ctx.fill();
    } else {
      ell(ctx, headX + 8.6, headY + 2.4, 1.7, 1.3); ctx.fill();
    }
    if (fl && fl.indexOf('whiskers') >= 0 && !nap) {
      // 고양이/호랑이 콧등
      ctx.fillStyle = shade(belly, 0.12, 0.85);
      ell(ctx, headX + 5.2, headY + 3.4, 4.6, 3.2);
      ctx.fill();
      ctx.fillStyle = '#c98080';
      ctx.beginPath();
      ctx.moveTo(headX + 6.4, headY + 2.6);
      ctx.lineTo(headX + 8.6, headY + 2.6);
      ctx.lineTo(headX + 7.5, headY + 4);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(60,50,40,.55)'; ctx.lineWidth = 0.7;
      for (var w = 0; w < 3; w++) {
        ctx.beginPath();
        ctx.moveTo(headX + 9.5, headY + 3.2 + w * 0.6);
        ctx.lineTo(headX + 18.5, headY + 1.4 + w * 2.4);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(headX + 1.4, headY + 3.6 + w * 0.6);
        ctx.lineTo(headX - 6.6, headY + 2.2 + w * 2.2);
        ctx.stroke();
      }
    }

    // 먹기: 입 아래 부스러기
    if (eat) {
      ctx.fillStyle = 'rgba(120,96,64,.5)';
      ell(ctx, headX + 10, headY + 7, 3, 1.2); ctx.fill();
    }
    // 놀람 표시는 scene에서 그림
  }

  function bird(ctx, sp, t, ph, anim, o) {
    var c = sp.art.c, fl = sp.art.fl;
    var body = c[0], wing = c[1], accent = c[2];
    var bob = Math.sin(t * 3 + ph) * 0.7;
    var peck = anim === 'eat' ? Math.abs(Math.sin(t * 10 + ph)) : 0;
    var nap = anim === 'nap';
    var preen = anim === 'preen';
    var fly = anim === 'fly';
    var gz = eyeGaze(o);
    var legH = fly ? 0 : (fl.indexOf('longLegs') >= 0 ? 9 : 6);

    if (!fly) {
      ctx.strokeStyle = '#7a5a3a'; ctx.lineWidth = 1.4; ctx.lineCap = 'round';
      var bow = Math.sin(t * 4 + ph) * 0.7;
      ctx.beginPath(); ctx.moveTo(-2, -3); ctx.lineTo(-2 + bow, legH * 0.9 - 6); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(4, -3); ctx.lineTo(4 - bow, legH * 0.9 - 6); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-4, -0.6); ctx.lineTo(-1, 0.4); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(2, -0.6); ctx.lineTo(5, 0.4); ctx.stroke();
    }

    ctx.save();
    ctx.translate(0, bob - legH + (fly ? -4 : 0) + (nap ? 2 : 0));

    // 꼬리
    ctx.fillStyle = shade(wing, 0.05);
    if (fl.indexOf('forkTail') >= 0) {
      ctx.beginPath();
      ctx.moveTo(-9, -5); ctx.lineTo(-20, -1); ctx.lineTo(-16, -6); ctx.lineTo(-21, -9); ctx.lineTo(-9, -9);
      ctx.closePath(); ctx.fill();
    } else if (fl.indexOf('fanTail') >= 0) {
      ctx.beginPath(); ctx.moveTo(-8, -6); ctx.lineTo(-19, -11); ctx.lineTo(-19, -2); ctx.closePath(); ctx.fill();
    } else {
      ctx.beginPath(); ctx.moveTo(-8, -6); ctx.lineTo(-17, -2); ctx.lineTo(-9, -9); ctx.closePath(); ctx.fill();
    }

    // 몸
    ctx.fillStyle = lin(ctx, 0, -18, 0, -2, [[0, body], [1, shade(body, -0.16)]]);
    ell(ctx, 0, -9, 11, 8, -0.12); ctx.fill();
    outline(ctx, shade(body, -0.42, 0.8), 1); ctx.stroke();
    ctx.fillStyle = shade(accent, 0, 0.55);
    ell(ctx, 2, -5.4, 7, 4.2, -0.1); ctx.fill();

    // 머리
    var hx = 8, hy = -17 + peck * 5;
    if (nap) { hx = 5; hy = -11; }
    ctx.fillStyle = fly ? shade(body, 0.04) : body;
    ell(ctx, hx, hy, 6.2, 5.8); ctx.fill();
    outline(ctx, shade(body, -0.42, 0.7), 0.9); ctx.stroke();

    // 날개
    ctx.save();
    var flap = fly ? Math.sin(t * 18 + ph) * 0.9 : Math.sin(t * 1.8 + ph) * 0.06;
    ctx.translate(-1, -11);
    ctx.rotate(flap + (preen ? -0.7 : 0));
    ctx.fillStyle = shade(wing, 0.02);
    if (fly) { ell(ctx, -3, 0, 13, 5, -0.15); ctx.fill(); outline(ctx, shade(wing, -0.3, 0.6), 0.8); ctx.stroke(); }
    else { ell(ctx, -2, 1, 8.6, 5.4, 0.12); ctx.fill(); outline(ctx, shade(wing, -0.3, 0.7), 0.8); ctx.stroke(); }
    ctx.strokeStyle = shade(wing, -0.25, 0.45); ctx.lineWidth = 0.7;
    for (var f = 0; f < 3; f++) { ctx.beginPath(); ctx.moveTo(-7 + f * 2, -2); ctx.lineTo(-1 + f * 2, 4); ctx.stroke(); }
    ctx.restore();

    // 부리
    ctx.fillStyle = fl.indexOf('duckBill') >= 0 ? shade(accent, -0.05) : (fl.indexOf('hookedBill') >= 0 ? '#6b5a3a' : '#d9a244');
    if (fl.indexOf('duckBill') >= 0) {
      rr(ctx, hx + 4, hy + 0.4, 9, 4.4, 2.4); ctx.fill();
      ctx.strokeStyle = shade(accent, -0.35); ctx.lineWidth = 0.7; ctx.stroke();
    } else if (fl.indexOf('longBill') >= 0) {
      ctx.beginPath(); ctx.moveTo(hx + 4, hy - 0.4); ctx.lineTo(hx + 15, hy + 1); ctx.lineTo(hx + 4, hy + 2.6); ctx.closePath(); ctx.fill();
    } else if (fl.indexOf('hookedBill') >= 0) {
      ctx.beginPath(); ctx.moveTo(hx + 4, hy - 0.5); ctx.lineTo(hx + 9, hy + 1.4); ctx.lineTo(hx + 8, hy + 3.4); ctx.lineTo(hx + 4, hy + 2.4); ctx.closePath(); ctx.fill();
    } else {
      ctx.beginPath(); ctx.moveTo(hx + 4, hy - 1); ctx.lineTo(hx + 9.4, hy + 0.6); ctx.lineTo(hx + 4, hy + 2.2); ctx.closePath(); ctx.fill();
    }

    // 눈
    if (nap) {
      ctx.strokeStyle = '#2a2119'; ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.arc(hx + 1.5, hy - 0.5, 1.9, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
    } else {
      eye(ctx, hx + 1.8, hy - 0.8, 1.25, o.blink, gz.x, gz.y, '#241d16');
      ctx.fillStyle = 'rgba(255,255,255,.85)'; ell(ctx, hx + 2.3, hy - 1.3, 0.5, 0.5); ctx.fill();
    }

    // 볏 / 얼굴 무늬
    if (fl.indexOf('crest') >= 0) {
      ctx.strokeStyle = '#e8cfc0'; ctx.lineWidth = 1.2; ctx.lineCap = 'round';
      for (var k = 0; k < 3; k++) {
        ctx.beginPath(); ctx.moveTo(hx - 3 + k * 1.6, hy - 5); ctx.quadraticCurveTo(hx - 5 + k * 2, hy - 9, hx - 3 + k * 2, hy - 10.6); ctx.stroke();
      }
    }
    if (fl.indexOf('cheek') >= 0) {
      ctx.fillStyle = shade(accent, -0.25, 0.8);
      ell(ctx, hx + 1, hy + 2.6, 2.4, 1.7); ctx.fill();
    }
    if (fl.indexOf('waterline') >= 0) {
      ctx.strokeStyle = 'rgba(190,220,225,.55)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(-13, -2.4); ctx.quadraticCurveTo(0, -1, 13, -2.2); ctx.stroke();
    }
    ctx.restore();
  }

  function fish(ctx, sp, t, ph, anim, o) {
    var c = sp.art.c, fl = sp.art.fl;
    var body = c[0], accent = c[1], dark = c[2];
    var wag = Math.sin(t * (anim === 'dart' ? 16 : 7) + ph);
    var bob = Math.sin(t * 2.3 + ph) * 1.4;
    var gz = eyeGaze(o);
    var long = fl.indexOf('longBody') >= 0;
    var rx = long ? 20 : 15, ry = long ? 6.5 : 9;

    ctx.save();
    ctx.translate(0, bob);
    ctx.rotate(Math.sin(t * 1.7 + ph) * 0.03);

    // 꼬리
    ctx.fillStyle = shade(accent, -0.05);
    ctx.beginPath();
    var tw = wag * 2.6;
    if (fl.indexOf('fanTail') >= 0) {
      ctx.moveTo(-rx + 2, 0);
      ctx.bezierCurveTo(-rx - 8, -10 + tw, -rx - 14, -2 + tw, -rx - 4, 0);
      ctx.bezierCurveTo(-rx - 14, 2 + tw, -rx - 8, 10 + tw, -rx + 2, 0);
    } else {
      ctx.moveTo(-rx + 2, 0);
      ctx.quadraticCurveTo(-rx - 8, -8 + tw, -rx - 6, tw * 0.5);
      ctx.quadraticCurveTo(-rx - 8, 8 + tw, -rx + 2, 0);
    }
    ctx.fill(); ctx.strokeStyle = shade(accent, -0.35, 0.6); ctx.lineWidth = 0.8; ctx.stroke();

    // 등지느러미
    ctx.fillStyle = shade(accent, -0.1, 0.92);
    ctx.beginPath();
    if (fl.indexOf('spinyFin') >= 0) {
      ctx.moveTo(-6, -ry + 1);
      for (var q = 0; q < 5; q++) { ctx.lineTo(-6 + q * 3.2, -ry - 7 - (q % 2) * 2.4); }
      ctx.lineTo(8, -ry + 1); ctx.closePath();
    } else {
      ctx.moveTo(-4, -ry + 1);
      ctx.quadraticCurveTo(2, -ry - 7, 9, -ry + 1);
      ctx.closePath();
    }
    ctx.fill();

    // 몸통
    ctx.fillStyle = lin(ctx, 0, -ry, 0, ry, [[0, body], [0.7, mix(body, accent, 0.25)], [1, shade(body, -0.18)]]);
    ell(ctx, 0, 0, rx, ry); ctx.fill();
    outline(ctx, shade(dark, 0, 0.7), 0.9); ctx.stroke();

    // 배
    ctx.fillStyle = shade(accent, 0.25, 0.35);
    ell(ctx, 1, ry * 0.25, rx * 0.72, ry * 0.55); ctx.fill();

    // 비늘
    ctx.save();
    ell(ctx, 0, 0, rx - 1, ry - 1); ctx.clip();
    ctx.strokeStyle = shade(dark, 0.1, 0.22); ctx.lineWidth = 0.8;
    for (var row = 0; row < 3; row++) {
      for (var i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.arc(-rx * 0.55 + i * rx * 0.28, -ry * 0.4 + row * ry * 0.42, 3.4, -0.5, 0.5);
        ctx.stroke();
      }
    }
    if (fl.indexOf('bars') >= 0 || fl.indexOf('golden') >= 0) {
      ctx.strokeStyle = shade(dark, 0.05, 0.45); ctx.lineWidth = 2.2;
      for (var b = 0; b < 4; b++) { ctx.beginPath(); ctx.moveTo(-rx * 0.5 + b * 5, -ry); ctx.lineTo(-rx * 0.5 + b * 5 - 1.5, ry); ctx.stroke(); }
    }
    ctx.restore();

    // 가슴지느러미
    ctx.fillStyle = shade(accent, -0.15, 0.8);
    ell(ctx, 4, 2, 4, 2.2, 0.5 + wag * 0.1); ctx.fill();

    // 아가미
    ctx.strokeStyle = shade(dark, 0, 0.4); ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.arc(rx * 0.35, 0, 3.6, -1, 1); ctx.stroke();

    // 눈
    eye(ctx, rx * 0.62, -1.6, 1.7, o.blink, gz.x, gz.y, '#20201a');
    ctx.fillStyle = 'rgba(255,255,255,.7)'; ell(ctx, rx * 0.66, -2.3, 0.55, 0.55); ctx.fill();

    // 입
    ctx.strokeStyle = shade(dark, 0, 0.6); ctx.lineWidth = 0.9;
    ctx.beginPath(); ctx.moveTo(rx - 1, 1.4); ctx.lineTo(rx - 4, 2.2); ctx.stroke();
    if (fl.indexOf('whisker') >= 0) {
      ctx.strokeStyle = 'rgba(80,66,48,.6)'; ctx.lineWidth = 0.7;
      ctx.beginPath(); ctx.moveTo(rx - 2, 2); ctx.quadraticCurveTo(rx + 3, 5, rx + 1, 8); ctx.stroke();
    }
    ctx.restore();
  }

  function frog(ctx, sp, t, ph, anim, o) {
    var c = sp.art.c, fl = sp.art.fl;
    var body = c[0], belly = c[1], dark = c[2];
    var hop = anim === 'hop' ? Math.abs(Math.sin(t * 7 + ph)) : 0;
    var breathe = 1 + Math.sin(t * 2.6 + ph) * 0.04;
    var nap = anim === 'nap';
    var gz = eyeGaze(o);
    var toad = fl.indexOf('toad') >= 0;

    ctx.save();
    ctx.translate(0, -hop * 9);
    // 뒷다리
    ctx.fillStyle = shade(body, -0.14);
    ell(ctx, -11, -4, 6.2, 4.2, -0.35); ctx.fill();
    ell(ctx, 10, -4, 6.2, 4.2, 0.35); ctx.fill();
    ctx.strokeStyle = shade(body, -0.3); ctx.lineWidth = 1;
    ell(ctx, -11, -4, 6.2, 4.2, -0.35); ctx.stroke();
    ell(ctx, 10, -4, 6.2, 4.2, 0.35); ctx.stroke();

    // 몸
    var bw = toad ? 16 : 13.5, bh = toad ? 12 : 10.5;
    ctx.fillStyle = lin(ctx, 0, -bh * 2, 0, 0, [[0, body], [1, shade(body, -0.2)]]);
    ell(ctx, 0, -bh * 0.85, bw, bh * breathe); ctx.fill();
    outline(ctx, shade(dark, 0, 0.75), 1); ctx.stroke();
    ctx.fillStyle = shade(belly, 0.08, 0.55);
    ell(ctx, 0, -bh * 0.45, bw * 0.72, bh * 0.5); ctx.fill();

    if (fl.indexOf('stripes') >= 0) {
      ctx.strokeStyle = shade(dark, 0, 0.5); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-7, -bh * 1.7); ctx.quadraticCurveTo(0, -bh * 2, 7, -bh * 1.7); ctx.stroke();
    }
    if (fl.indexOf('spots') >= 0) {
      ctx.fillStyle = shade(dark, 0.1, 0.45);
      for (var i = 0; i < 6; i++) {
        var ang = i * 2.3 + ph;
        ell(ctx, Math.cos(ang) * bw * 0.55, -bh * 0.9 + Math.sin(ang) * bh * 0.4, 1.6, 1.4); ctx.fill();
      }
    }

    // 눈 (위로 솟은 두 눈)
    var ey = -bh * 1.72;
    [-1, 1].forEach(function (k) {
      ctx.fillStyle = body;
      ell(ctx, k * 7.4, ey, 4.4, 4.2); ctx.fill();
      outline(ctx, shade(dark, 0, 0.6), 0.8); ctx.stroke();
      if (nap) {
        ctx.strokeStyle = '#2a2119'; ctx.lineWidth = 1.1;
        ctx.beginPath(); ctx.arc(k * 7.4, ey, 2, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
      } else {
        ctx.fillStyle = '#e8c84a';
        ell(ctx, k * 7.4, ey, 2.5, 2.5); ctx.fill();
        ctx.fillStyle = '#241d16';
        ell(ctx, k * 7.4 + gz.x * 0.8, ey + gz.y * 0.8, 1.5, 2.2); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.85)'; ell(ctx, k * 7.4 + 0.7, ey - 0.9, 0.55, 0.55); ctx.fill();
      }
    });

    // 입
    ctx.strokeStyle = shade(dark, 0, 0.8); ctx.lineWidth = 1.1; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(0, -bh * 1.15, 8.4, 0.25, Math.PI - 0.25); ctx.stroke();

    // 목 울대
    if (!nap) {
      var throat = 1 + Math.sin(t * 3.4 + ph) * 0.18;
      ctx.fillStyle = shade(belly, 0.06, 0.6);
      ell(ctx, 0, -bh * 0.72, 3.6 * throat, 2.6 * throat); ctx.fill();
    }
    ctx.restore();
  }

  function salamander(ctx, sp, t, ph, anim, o) {
    var c = sp.art.c, fl = sp.art.fl;
    var body = c[0], accent = c[1], dark = c[2];
    var wave = Math.sin(t * 4 + ph);
    var gz = eyeGaze(o);
    ctx.save();
    ctx.translate(0, -3);
    // 꼬리
    ctx.strokeStyle = body; ctx.lineWidth = 5.2; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-9, -3);
    ctx.quadraticCurveTo(-22, -2 + wave * 3.4, -30 - (fl.indexOf('longTail') >= 0 ? 6 : 0), -7 + wave * 5);
    ctx.stroke();
    // 몸
    ctx.fillStyle = body;
    ell(ctx, 0, -4, 12.5, 4.4, -0.06); ctx.fill();
    outline(ctx, shade(dark, 0, 0.7), 0.8); ctx.stroke();
    // 머리
    var hx = 12, hy = -6;
    ctx.fillStyle = body;
    ell(ctx, hx, hy, 6, 4.4); ctx.fill();
    outline(ctx, shade(dark, 0, 0.7), 0.8); ctx.stroke();
    // 다리
    ctx.strokeStyle = shade(body, -0.18); ctx.lineWidth = 2; ctx.lineCap = 'round';
    [[-6, -2], [5, -2]].forEach(function (p, i) {
      var k = Math.sin(t * 5 + ph + i) * 1.4;
      ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(p[0] - 2 + k, 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(p[0] + 2 - k, 2); ctx.stroke();
    });
    // 점
    ctx.fillStyle = shade(accent, 0, 0.75);
    for (var i = 0; i < 4; i++) { ell(ctx, -7 + i * 5, -5 + (i % 2) * 1.4, 1.3, 1.1); ctx.fill(); }
    // 눈
    eye(ctx, hx + 2.6, hy - 1.2, 1.3, o.blink, gz.x, gz.y, '#241d16');
    // 입
    ctx.strokeStyle = shade(dark, 0, 0.7); ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.moveTo(hx + 4.4, hy + 1); ctx.lineTo(hx + 1.6, hy + 2.2); ctx.stroke();
    ctx.restore();
  }

  function snail(ctx, sp, t, ph, anim, o) {
    var c = sp.art.c;
    var crawl = Math.sin(t * 2.4 + ph) * 0.8;
    var gz = eyeGaze(o);
    ctx.save();
    ctx.translate(crawl * 0.6, 0);
    // 발
    ctx.fillStyle = shade(c[1], 0.1, 0.95);
    ctx.beginPath();
    ctx.moveTo(-12, 0);
    ctx.quadraticCurveTo(4, 2.4, 13, 0.4);
    ctx.quadraticCurveTo(12, -3.2, 8, -3.6);
    ctx.lineTo(-10, -3.6);
    ctx.quadraticCurveTo(-13, -2, -12, 0);
    ctx.closePath(); ctx.fill();
    outline(ctx, shade(c[2], 0, 0.6), 0.8); ctx.stroke();
    // 껍질
    ctx.fillStyle = lin(ctx, -3, -20, 4, -6, [[0, c[1]], [1, c[0]]]);
    ell(ctx, -2, -10.5, 8.6, 8.6); ctx.fill();
    outline(ctx, shade(c[2], 0, 0.65), 1); ctx.stroke();
    ctx.strokeStyle = shade(c[2], 0.05, 0.75); ctx.lineWidth = 1.1;
    ctx.beginPath();
    for (var a = 0; a < 6.2 * Math.PI; a += 0.2) {
      var r = 1.2 + a * 0.42;
      var px = -2 + Math.cos(a) * r, py = -10.5 + Math.sin(a) * r;
      if (a === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
    // 머리
    ctx.fillStyle = shade(c[1], 0.02);
    ell(ctx, 9, -6, 4.6, 4.2); ctx.fill();
    outline(ctx, shade(c[2], 0, 0.55), 0.8); ctx.stroke();
    // 더듬이
    ctx.strokeStyle = shade(c[1], -0.1); ctx.lineWidth = 1.2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(11, -8.5); ctx.quadraticCurveTo(15, -15, 13, -16); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(9, -9); ctx.quadraticCurveTo(10, -16, 7.6, -17); ctx.stroke();
    ctx.fillStyle = '#3a2b22';
    ell(ctx, 13, -16, 1.1, 1.1); ctx.fill();
    ell(ctx, 7.6, -17, 1.1, 1.1); ctx.fill();
    // 눈
    eye(ctx, 11.4, -6.8, 1.1, o.blink, gz.x, gz.y, '#241d16');
    ctx.restore();
  }

  function beetle(ctx, sp, t, ph, anim, o) {
    var c = sp.art.c, fl = sp.art.fl;
    var body = c[0], accent = c[1], dark = c[2];
    var walk = Math.sin(t * 8 + ph);
    ctx.save();
    // 다리
    ctx.strokeStyle = shade(dark, 0.05); ctx.lineWidth = 1.2; ctx.lineCap = 'round';
    for (var i = 0; i < 3; i++) {
      var k = Math.sin(t * 8 + ph + i * 1.4) * 1.4;
      ctx.beginPath(); ctx.moveTo(-6 + i * 5, -3); ctx.lineTo(-8 + i * 5 + k, 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-6 + i * 5, -3); ctx.lineTo(-4 + i * 5 - k, 2); ctx.stroke();
    }
    // 몸
    ctx.fillStyle = fl.indexOf('iridescent') >= 0
      ? lin(ctx, -10, -14, 10, -2, [[0, accent], [0.45, body], [0.7, '#4a7ac9'], [1, body]])
      : lin(ctx, 0, -16, 0, 0, [[0, body], [1, shade(body, -0.2)]]);
    ell(ctx, 0, -7, 11, 7.4); ctx.fill();
    outline(ctx, shade(dark, 0, 0.8), 1); ctx.stroke();
    // 날개선
    ctx.strokeStyle = shade(dark, 0.1, 0.55); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, -13.6); ctx.lineTo(0, -1.4); ctx.stroke();
    if (fl.indexOf('spots') >= 0) {
      ctx.fillStyle = shade(accent, 0.1, 0.9);
      for (var s = 0; s < 4; s++) { ell(ctx, -5 + (s % 2) * 9, -10 + Math.floor(s / 2) * 4, 1.5, 1.2); ctx.fill(); }
    }
    // 앞가슴
    ctx.fillStyle = shade(body, -0.08);
    ell(ctx, 7, -11.5, 5.4, 4.4); ctx.fill();
    outline(ctx, shade(dark, 0, 0.7), 0.8); ctx.stroke();
    // 머리
    ctx.fillStyle = shade(dark, 0.12);
    ell(ctx, 12, -11, 3.4, 3); ctx.fill();
    // 더듬이
    ctx.strokeStyle = shade(dark, 0.1); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(14, -12); ctx.quadraticCurveTo(19, -14, 20, -17); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(13, -13); ctx.quadraticCurveTo(17, -16, 16, -19); ctx.stroke();
    // 다리 흔들림에 맞춰 살짝
    ctx.translate(0, -Math.abs(walk) * 0.4);
    ctx.restore();
  }

  function ladybug(ctx, sp, t, ph, anim, o) {
    var c = sp.art.c;
    ctx.save();
    ctx.strokeStyle = '#241d16'; ctx.lineWidth = 1.1; ctx.lineCap = 'round';
    for (var i = 0; i < 3; i++) {
      var k = Math.sin(t * 7 + ph + i) * 1.2;
      ctx.beginPath(); ctx.moveTo(-5 + i * 4, -3); ctx.lineTo(-7 + i * 4 + k, 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-5 + i * 4, -3); ctx.lineTo(-3 + i * 4 - k, 2); ctx.stroke();
    }
    // 몸
    ctx.fillStyle = lin(ctx, 0, -14, 0, 0, [[0, c[0]], [1, shade(c[0], -0.2)]]);
    ell(ctx, 0, -6.4, 10, 7.2); ctx.fill();
    outline(ctx, '#4a1a14', 0.9); ctx.stroke();
    ctx.strokeStyle = '#2a1a16'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, -13.4); ctx.lineTo(0, -0.6); ctx.stroke();
    ctx.fillStyle = c[1];
    ell(ctx, 8.6, -8, 4, 4.4); ctx.fill();
    // 점
    ctx.fillStyle = '#221a16';
    [[-4, -9], [-5, -5], [3, -10], [4, -5], [-1, -3], [1, -7]].forEach(function (p) {
      ell(ctx, p[0], p[1], 1.55, 1.45); ctx.fill();
    });
    // 더듬이
    ctx.strokeStyle = '#241d16'; ctx.lineWidth = 0.9;
    ctx.beginPath(); ctx.moveTo(10, -11); ctx.quadraticCurveTo(14, -14, 14, -16); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(9, -12); ctx.quadraticCurveTo(12, -16, 10.5, -17); ctx.stroke();
    ctx.restore();
  }

  function butterfly(ctx, sp, t, ph, anim, o) {
    var c = sp.art.c;
    var flap = Math.sin(t * (anim === 'fly' ? 22 : 11) + ph);
    ctx.save();
    ctx.translate(0, -10 + Math.sin(t * 2 + ph) * 1.2);
    // 날개 (좌우)
    [-1, 1].forEach(function (k) {
      ctx.save();
      ctx.scale(k, 1);
      ctx.rotate(flap * 0.16);
      ctx.fillStyle = k < 0 ? shade(c[0], -0.06, 0.94) : c[0];
      ctx.beginPath();
      ctx.moveTo(1, -2);
      ctx.bezierCurveTo(8, -14, 18, -14, 15, -4);
      ctx.bezierCurveTo(13, 1, 5, 1, 1, -1);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = shade(c[1], 0, 0.55); ctx.lineWidth = 0.7; ctx.stroke();
      // 아래날개
      ctx.fillStyle = shade(c[0], -0.03, 0.94);
      ctx.beginPath();
      ctx.moveTo(1, 0);
      ctx.bezierCurveTo(10, 2, 12, 10, 6, 10);
      ctx.bezierCurveTo(3, 10, 1, 5, 1, 1);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = shade(c[1], 0, 0.45); ctx.stroke();
      // 검은 날개 끝
      if (sp.id === 'butterfly') {
        ctx.fillStyle = shade(c[1], 0, 0.8);
        ctx.beginPath(); ctx.moveTo(12, -12); ctx.quadraticCurveTo(18, -12, 15, -5); ctx.quadraticCurveTo(13, -8, 12, -12); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.8)'; ell(ctx, 11.4, -8.6, 1, 0.8); ctx.fill();
      }
      ctx.restore();
    });
    // 몸
    ctx.fillStyle = shade(c[1], 0.1);
    ell(ctx, 0, -2, 1.8, 9); ctx.fill();
    ctx.fillStyle = shade(c[1], 0.2);
    ell(ctx, 0, -10.4, 2.4, 2.4); ctx.fill();
    // 더듬이
    ctx.strokeStyle = shade(c[1], 0, 0.7); ctx.lineWidth = 0.8; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, -12); ctx.quadraticCurveTo(-4, -17, -5.6, -17.6); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0.6, -12); ctx.quadraticCurveTo(4.6, -17, 6.2, -17.6); ctx.stroke();
    // 눈
    ctx.fillStyle = '#241d16'; ell(ctx, -1.2, -11.6, 0.7, 0.7); ctx.fill();
    ell(ctx, 1.2, -11.6, 0.7, 0.7); ctx.fill();
    ctx.restore();
  }

  function dragonfly(ctx, sp, t, ph, anim, o) {
    var c = sp.art.c;
    var flap = Math.sin(t * 30 + ph);
    var bob = Math.sin(t * 2.4 + ph) * 1.2;
    ctx.save();
    ctx.translate(0, bob);
    // 배 (길고 가는 꼬리)
    ctx.strokeStyle = shade(c[0], -0.08); ctx.lineWidth = 3.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(2, -4); ctx.quadraticCurveTo(-10, -4.4 + Math.sin(t * 2) * 1.2, -22, -5.6); ctx.stroke();
    ctx.strokeStyle = shade(c[2], 0.15, 0.55); ctx.lineWidth = 0.8;
    for (var i = 0; i < 6; i++) {
      ctx.beginPath(); ctx.moveTo(-2 - i * 3.2, -3.4); ctx.lineTo(-2 - i * 3.2, -6); ctx.stroke();
    }
    // 가슴
    ctx.fillStyle = c[0];
    ell(ctx, 4, -6, 5.4, 4.6); ctx.fill();
    outline(ctx, shade(c[2], 0, 0.6), 0.8); ctx.stroke();
    // 머리 + 겹눈
    ctx.fillStyle = shade(c[0], 0.06);
    ell(ctx, 10, -7.6, 3.8, 3.2); ctx.fill();
    ctx.fillStyle = c[1];
    ell(ctx, 11.4, -8.6, 2.6, 2.8); ctx.fill();
    ell(ctx, 8.2, -9, 1.8, 2.2); ctx.fill();
    ctx.fillStyle = 'rgba(20,30,36,.8)';
    ell(ctx, 11.6, -8.8, 1.1, 1.4); ctx.fill();
    ell(ctx, 8.3, -9.1, 0.9, 1.2); ctx.fill();
    // 날개 4장 (가늘고 긴)
    ctx.save();
    ctx.globalAlpha = 0.4;
    [[-1.5, -8.4, 0.34], [1.5, -8.4, 0.18]].forEach(function (w0, wi) {
      [-1, 1].forEach(function (k) {
        ctx.save();
        ctx.translate(w0[0], w0[1]);
        ctx.rotate(k * (w0[2] + flap * 0.05) + (wi ? 0.12 : -0.08));
        ctx.fillStyle = wi ? 'rgba(225,244,248,.9)' : 'rgba(242,252,250,.95)';
        ell(ctx, 9, 0, 12.5, 2.4); ctx.fill();
        ctx.strokeStyle = 'rgba(120,160,170,.5)'; ctx.lineWidth = 0.6; ctx.stroke();
        for (var v = 1; v < 4; v++) {
          ctx.beginPath(); ctx.moveTo(1 + v * 5, -2); ctx.lineTo(1 + v * 5, 2); ctx.stroke();
        }
        ctx.restore();
      });
    });
    ctx.restore();
    ctx.restore();
  }

  function firefly(ctx, sp, t, ph, anim, o) {
    var c = sp.art.c;
    var pulse = 0.55 + Math.sin(t * (sp.id === 'late-firefly' ? 1.4 : 3) + ph) * 0.45;
    ctx.save();
    ctx.translate(0, Math.sin(t * 1.6 + ph) * 1.4);
    // 빛
    glow(ctx, 'rgba(220,240,150,1)', 0, -2, 20 + pulse * 10, 0.35 + pulse * 0.45);
    // 몸
    ctx.fillStyle = shade(c[0], -0.05);
    ell(ctx, 0, -6, 4.2, 5.4, 0.2); ctx.fill();
    ctx.fillStyle = shade(c[2], 0.1);
    ell(ctx, 0, -10, 2.6, 2.2); ctx.fill();
    // 날개
    ctx.globalAlpha = 0.35; ctx.fillStyle = c[1];
    ell(ctx, -3, -13, 3.4, 6, -0.5); ctx.fill();
    ell(ctx, 3, -13, 3.4, 6, 0.5); ctx.fill();
    ctx.globalAlpha = 1;
    // 불빛 배
    ctx.fillStyle = 'rgba(235,250,170,' + (0.55 + pulse * 0.45) + ')';
    ell(ctx, 0, -1.4, 2.6, 2.8); ctx.fill();
    ctx.strokeStyle = shade(c[0], 0.2, 0.6); ctx.lineWidth = 0.7; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-1, -11); ctx.lineTo(-2.4, -14); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(1, -11); ctx.lineTo(2.4, -14); ctx.stroke();
    ctx.restore();
  }

  function ant(ctx, sp, t, ph, anim, o) {
    var c = sp.art.c;
    ctx.save();
    ctx.strokeStyle = shade(c[0], 0.15); ctx.lineWidth = 0.9; ctx.lineCap = 'round';
    for (var i = 0; i < 3; i++) {
      var k = Math.sin(t * 10 + ph + i * 1.5) * 1.2;
      ctx.beginPath(); ctx.moveTo(-3 + i * 3, -3); ctx.lineTo(-5 + i * 3 + k, 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-3 + i * 3, -3); ctx.lineTo(-1 + i * 3 - k, 2); ctx.stroke();
    }
    ctx.fillStyle = c[0];
    ell(ctx, -6, -6, 3.2, 2.8); ctx.fill();
    ell(ctx, -1.4, -5, 2.2, 2); ctx.fill();
    ell(ctx, 3.4, -6, 2.8, 2.6); ctx.fill();
    ctx.strokeStyle = shade(c[1], 0, 0.6); ctx.lineWidth = 0.7;
    ctx.beginPath(); ctx.moveTo(5.6, -7); ctx.quadraticCurveTo(8, -10, 9.4, -11); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(5.2, -5.4); ctx.quadraticCurveTo(8.4, -7.6, 10, -8); ctx.stroke();
    ctx.fillStyle = '#f6efe0'; ell(ctx, 4.6, -6.6, 0.7, 0.7); ctx.fill();
    ctx.restore();
  }

  function cricket(ctx, sp, t, ph, anim, o) {
    var c = sp.art.c;
    var strid = Math.sin(t * 14 + ph);
    ctx.save();
    // 긴 뒷다리
    ctx.strokeStyle = shade(c[0], 0.2); ctx.lineWidth = 1.3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-4, -5); ctx.quadraticCurveTo(-12, -10, -10, 1); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-3, -4); ctx.quadraticCurveTo(-9, -8, -6, 1); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(3, -4); ctx.lineTo(6, 1); ctx.stroke();
    // 몸
    ctx.fillStyle = c[0];
    ell(ctx, 0, -6, 6.4, 4); ctx.fill();
    ctx.fillStyle = shade(c[1], 0, 0.5);
    ell(ctx, -1, -9, 4.4, 1.6, -0.15); ctx.fill();
    // 머리
    ctx.fillStyle = shade(c[0], 0.12);
    ell(ctx, 6.4, -7, 3, 2.8); ctx.fill();
    // 더듬이
    ctx.strokeStyle = shade(c[0], 0.25); ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.moveTo(8, -8); ctx.quadraticCurveTo(14, -14 + strid, 19, -12); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(7.6, -7); ctx.quadraticCurveTo(13, -11 - strid, 17, -9); ctx.stroke();
    ctx.fillStyle = '#241d16'; ell(ctx, 7.6, -7.6, 0.9, 0.9); ctx.fill();
    ctx.restore();
  }

  function cicada(ctx, sp, t, ph, anim, o) {
    var c = sp.art.c;
    var bob = Math.sin(t * 1.4 + ph) * 0.6;
    ctx.save();
    ctx.translate(0, bob);
    // 접힌 날개 (반투명, 몸 양옆으로 길게)
    ctx.globalAlpha = 0.38;
    [-1, 1].forEach(function (k) {
      ctx.fillStyle = c[1];
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.quadraticCurveTo(k * 11, -9, k * 13, -1);
      ctx.quadraticCurveTo(k * 10, 4, 0, 1);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = shade(c[1], -0.4, 0.5); ctx.lineWidth = 0.6; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(k * 12, -2); ctx.stroke();
    });
    ctx.globalAlpha = 1;
    // 몸
    ctx.fillStyle = c[0];
    ell(ctx, 0, -5.4, 5.4, 4.2); ctx.fill();
    outline(ctx, shade(c[0], -0.3, 0.6), 0.8); ctx.stroke();
    // 가슴/머리
    ctx.fillStyle = shade(c[0], 0.1);
    ell(ctx, 0, -9.4, 4.4, 4.6); ctx.fill();
    ctx.fillStyle = shade(c[0], 0.2);
    ell(ctx, 0, -12.6, 3.4, 2.4); ctx.fill();
    // 붉은 겹눈
    ctx.fillStyle = '#b5483a';
    ell(ctx, -3.6, -13.2, 1.7, 1.7); ctx.fill();
    ell(ctx, 3.6, -13.2, 1.7, 1.7); ctx.fill();
    ctx.fillStyle = 'rgba(255,220,200,.7)';
    ell(ctx, -3.1, -13.8, 0.6, 0.6); ctx.fill();
    ell(ctx, 4.1, -13.8, 0.6, 0.6); ctx.fill();
    // 다리
    ctx.strokeStyle = shade(c[0], 0.15); ctx.lineWidth = 0.8;
    for (var i = 0; i < 2; i++) {
      ctx.beginPath(); ctx.moveTo(-2 + i * 4, -3); ctx.lineTo(-5 + i * 5, 1.4); ctx.stroke();
    }
    ctx.restore();
  }

  function longhorn(ctx, sp, t, ph, anim, o) {
    var c = sp.art.c;
    ctx.save();
    // 더듬이 (몸보다 길게)
    ctx.strokeStyle = shade(c[0], -0.1); ctx.lineWidth = 1.1; ctx.lineCap = 'round';
    var sway = Math.sin(t * 1.4 + ph) * 2.4;
    ctx.beginPath(); ctx.moveTo(7, -10); ctx.quadraticCurveTo(20, -22, 26, -30 + sway); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(6, -11); ctx.quadraticCurveTo(16, -24, 18, -33 - sway); ctx.stroke();
    // 몸
    ctx.fillStyle = c[0];
    ell(ctx, 0, -7, 10, 5.4); ctx.fill();
    ctx.fillStyle = shade(c[1], 0, 0.55);
    for (var s = 0; s < 5; s++) { ell(ctx, -6 + s * 3.2, -8 + (s % 2) * 1.8, 1, 0.8); ctx.fill(); }
    ctx.fillStyle = shade(c[0], 0.08);
    ell(ctx, 8, -8, 3.4, 3); ctx.fill();
    ctx.fillStyle = '#241d16'; ell(ctx, 9.4, -9, 0.8, 0.8); ctx.fill();
    // 다리
    ctx.strokeStyle = shade(c[0], 0.1); ctx.lineWidth = 1;
    for (var i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-5 + i * 5, -3); ctx.lineTo(-7 + i * 5, 1.6); ctx.stroke(); }
    ctx.restore();
  }

  /* ────────────────────────── 식물 ────────────────────────── */

  function drawFlora(ctx, sp, o) {
    var a = sp.art, c = a.c;
    var s = (o.s || 1) * (a.s || 1);
    ctx.save();
    ctx.translate(o.x, o.y);
    ctx.scale(s, s);
    var t = o.t || 0, ph = o.phase || 0;
    var sway = Math.sin(t * 1.1 + ph) * 0.02 + (o.breeze || 0);
    ctx.rotate(sway * 0.4);
    var fKey = 'sp:' + sp.id;
    var fA = spriteAlpha(fKey);
    if (fA < 0.999) switch (a.form) {
      case 'moss': moss(ctx, c, t, ph, sp.art.fl); break;
      case 'fern': fern(ctx, c, t, ph); break;
      case 'flower': flower(ctx, c, sp.art.fl, t, ph); break;
      case 'reed': reed(ctx, c, t, ph, sp.art.fl); break;
      case 'waterplant': waterplant(ctx, c, t, ph); break;
      default: moss(ctx, c, t, ph, sp.art.fl);
    }
    if (fA > 0 && SPRSET[fKey]) {
      drawSprite(ctx, fKey, {
        h: SPRSET[fKey].dh / (a.s || 1), alpha: fA,
        sy: 1 + Math.sin(t * 0.9 + ph) * 0.012,
        tilt: Math.sin(t * 1.3 + ph + 0.7) * 0.008,
        tint: o.tint
      });
    }
    ctx.restore();
  }

  function moss(ctx, c, t, ph, fl) {
    var pulse = 1 + Math.sin(t * 0.9 + ph) * 0.02;
    ctx.scale(1, pulse);
    for (var i = 0; i < 9; i++) {
      var x = -14 + (i % 5) * 7 + Math.sin(i * 2.3) * 2;
      var y = -3 - Math.abs(Math.sin(i * 1.7)) * 5;
      ctx.fillStyle = i % 3 === 0 ? shade(c[1], 0.05) : (i % 3 === 1 ? c[0] : shade(c[0], -0.14));
      ell(ctx, x, y, 5.5 + (i % 3), 3.6 + (i % 2)); ctx.fill();
    }
    ctx.fillStyle = shade(c[1], 0.15, 0.9);
    for (var d = 0; d < 8; d++) { ell(ctx, -12 + d * 3.4, -6 - (d % 3) * 2, 0.9, 0.9); ctx.fill(); }
    if (fl.indexOf('moonlit') >= 0) {
      ctx.strokeStyle = 'rgba(220,240,235,.7)'; ctx.lineWidth = 0.9;
      for (var m = 0; m < 4; m++) {
        ctx.beginPath(); ctx.moveTo(-8 + m * 5, -6); ctx.quadraticCurveTo(-9 + m * 5, -12, -6 + m * 5, -14); ctx.stroke();
        ctx.fillStyle = 'rgba(230,245,240,.8)'; ell(ctx, -6 + m * 5, -14, 1.1, 1.1); ctx.fill();
      }
    }
    // 포자 줄기
    ctx.strokeStyle = shade(c[2], 0.1, 0.75); ctx.lineWidth = 0.7;
    for (var p = 0; p < 3; p++) {
      var px = -8 + p * 8;
      ctx.beginPath(); ctx.moveTo(px, -5); ctx.lineTo(px + 1, -15 - p * 2); ctx.stroke();
      ctx.fillStyle = shade(c[2], 0.2); ell(ctx, px + 1, -16 - p * 2, 1.2, 2); ctx.fill();
    }
  }

  function fern(ctx, c, t, ph) {
    var n = 6;
    for (var i = 0; i < n; i++) {
      var ang = -Math.PI / 2 + (i - (n - 1) / 2) * 0.34;
      var len = 26 + Math.sin(i * 2.1) * 5;
      var sway = Math.sin(t * 1.4 + ph + i * 0.5) * 0.9;
      var tx = Math.cos(ang + sway * 0.02) * len;
      var ty = Math.sin(ang + sway * 0.02) * len - 2;
      ctx.strokeStyle = shade(c[0], -0.05); ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(tx * 0.35, ty * 0.6, tx, ty); ctx.stroke();
      for (var k = 1; k < 6; k++) {
        var p = k / 6;
        var lx = tx * p + Math.sin(p * 3 + i) * 1.5;
        var ly = ty * p;
        var r = 4.6 * (1 - p * 0.55);
        ctx.fillStyle = k % 2 ? shade(c[1], 0.05, 0.95) : shade(c[0], 0.08, 0.95);
        ell(ctx, lx - r * 0.75, ly, r, Math.max(1, r * 0.5), -0.55); ctx.fill();
        ell(ctx, lx + r * 0.75, ly, r, Math.max(1, r * 0.5), 0.55); ctx.fill();
      }
    }
  }

  function flower(ctx, c, fl, t, ph) {
    var sway = Math.sin(t * 1.5 + ph) * 0.03;
    ctx.rotate(sway);
    var tall = fl.indexOf('shrub') >= 0 ? 26 : 22;
    // 줄기
    ctx.strokeStyle = shade(c[1], -0.1); ctx.lineWidth = 1.6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(-2, -tall * 0.6, 0, -tall); ctx.stroke();
    // 잎
    ctx.fillStyle = c[1];
    for (var i = 0; i < 3; i++) {
      var y = -6 - i * 6;
      var side = i % 2 ? 1 : -1;
      ell(ctx, side * 5, y, 5.5, 2.2, side * 0.5); ctx.fill();
      ctx.strokeStyle = shade(c[1], -0.25, 0.5); ctx.lineWidth = 0.6;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(side * 9, y - side * 1.5); ctx.stroke();
    }
    // 꽃
    var cx = 0, cy = -tall;
    if (c[0] === '#e8c53a' || fl.indexOf('dandelion') >= 0) {
      // 민들레: 노란 꽃 + 솜공
      ctx.fillStyle = c[0];
      for (var d = 0; d < 12; d++) {
        var a = d / 12 * TAU;
        ell(ctx, cx + Math.cos(a) * 3.6, cy + Math.sin(a) * 3.6, 2.4, 1.5, a); ctx.fill();
      }
      ctx.fillStyle = shade(c[0], 0.4); ell(ctx, cx, cy, 2.2, 2.2); ctx.fill();
      ctx.strokeStyle = 'rgba(250,248,235,.75)'; ctx.lineWidth = 0.6;
      for (var s = 0; s < 10; s++) {
        var a2 = s / 10 * TAU + 0.3;
        ctx.beginPath(); ctx.moveTo(cx + Math.cos(a2) * 2, cy + Math.sin(a2) * 2);
        ctx.lineTo(cx + Math.cos(a2) * 7.6, cy + Math.sin(a2) * 7.6); ctx.stroke();
        ctx.fillStyle = 'rgba(252,250,240,.85)'; ell(ctx, cx + Math.cos(a2) * 7.6, cy + Math.sin(a2) * 7.6, 0.8, 0.8); ctx.fill();
      }
    } else {
      var petals = fl.indexOf('shrub') >= 0 ? 5 : 6;
      for (var p = 0; p < petals; p++) {
        var a3 = p / petals * TAU + 0.2;
        ctx.fillStyle = p % 2 ? shade(c[0], 0.08) : c[0];
        ell(ctx, cx + Math.cos(a3) * 4.4, cy + Math.sin(a3) * 4.4, 3.6, 2.4, a3); ctx.fill();
        ctx.strokeStyle = shade(c[0], -0.3, 0.35); ctx.lineWidth = 0.5; ctx.stroke();
      }
      ctx.fillStyle = c[2];
      ell(ctx, cx, cy, 2.4, 2.4); ctx.fill();
      ctx.fillStyle = shade(c[2], -0.25, 0.6);
      for (var q = 0; q < 5; q++) { ell(ctx, cx + Math.cos(q * 1.3) * 1.1, cy + Math.sin(q * 1.3) * 1.1, 0.5, 0.5); ctx.fill(); }
      if (fl.indexOf('glossy') >= 0) {
        ctx.fillStyle = 'rgba(255,255,255,.35)'; ell(ctx, cx - 3.4, cy - 3.4, 2.6, 1.4, -0.6); ctx.fill();
      }
    }
    if (fl.indexOf('shrub') >= 0) {
      ctx.strokeStyle = shade(c[1], -0.2); ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(0, -6); ctx.quadraticCurveTo(9, -14, 14, -20); ctx.stroke();
      ctx.fillStyle = shade(c[1], -0.05);
      for (var l = 0; l < 3; l++) { ell(ctx, 6 + l * 3, -13 - l * 3, 4.4, 1.9, 0.5); ctx.fill(); }
      ctx.fillStyle = c[0];
      for (var f2 = 0; f2 < 3; f2++) {
        var fx = 8 + f2 * 3, fy = -17 - f2 * 2.4;
        for (var pp = 0; pp < 5; pp++) {
          var aa = pp / 5 * TAU;
          ell(ctx, fx + Math.cos(aa) * 2.6, fy + Math.sin(aa) * 2.6, 2.1, 1.3, aa); ctx.fill();
        }
        ctx.fillStyle = shade(c[2], 0.2); ell(ctx, fx, fy, 1.1, 1.1); ctx.fill();
        ctx.fillStyle = c[0];
      }
    }
  }

  function reed(ctx, c, t, ph, fl) {
    for (var i = 0; i < 5; i++) {
      var h = 30 + i * 3;
      var sw = Math.sin(t * 1.1 + ph + i * 0.7) * 2;
      var x = -8 + i * 4;
      ctx.strokeStyle = shade(c[0], -0.1 - i * 0.02); ctx.lineWidth = 1.2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.quadraticCurveTo(x + sw * 0.4, -h * 0.6, x + sw, -h); ctx.stroke();
      // 이삭
      if (fl.indexOf('plume') >= 0 || i % 2 === 0) {
        ctx.strokeStyle = shade(c[1], 0.1, 0.8); ctx.lineWidth = 0.8;
        for (var k = 0; k < 6; k++) {
          ctx.beginPath();
          ctx.moveTo(x + sw, -h);
          ctx.lineTo(x + sw + Math.cos(k * 1.05 + 0.6) * 4.4, -h - 2 + Math.sin(k * 1.05) * 3.4);
          ctx.stroke();
        }
        ctx.fillStyle = shade(c[1], 0.25, 0.7);
        ell(ctx, x + sw, -h - 3.4, 4.6, 2.4); ctx.fill();
      }
    }
  }

  function waterplant(ctx, c, t, ph) {
    var bob = Math.sin(t * 1.3 + ph) * 1.2;
    ctx.translate(0, bob);
    // 뿌리
    ctx.strokeStyle = shade(c[0], -0.1, 0.55); ctx.lineWidth = 0.7;
    for (var r = 0; r < 4; r++) {
      ctx.beginPath(); ctx.moveTo(-3 + r * 2, 0); ctx.quadraticCurveTo(-6 + r * 3, 5, -4 + r * 3, 9); ctx.stroke();
    }
    // 잎 로제트
    for (var i = 0; i < 6; i++) {
      var a = i / 6 * TAU + 0.3;
      ctx.fillStyle = i % 2 ? c[0] : shade(c[0], 0.08);
      ell(ctx, Math.cos(a) * 6, -2 + Math.sin(a) * 2.6, 6.4, 3.6, a * 0.4); ctx.fill();
      ctx.strokeStyle = shade(c[2], 0, 0.4); ctx.lineWidth = 0.5; ctx.stroke();
    }
    // 꽃
    ctx.fillStyle = c[1];
    for (var p = 0; p < 6; p++) {
      var a2 = p / 6 * TAU;
      ell(ctx, Math.cos(a2) * 3, -7 + Math.sin(a2) * 2.6, 2.6, 1.8, a2); ctx.fill();
    }
    ctx.fillStyle = '#f4e9a8'; ell(ctx, 0, -7, 1.8, 1.5); ctx.fill();
  }

  /* ────────────────────────── 소품 ────────────────────────── */

  function drawProp(ctx, id, o) {
    ctx.save();
    ctx.translate(o.x, o.y);
    var s = o.s || 1;
    ctx.scale(s, s);
    var t = o.t || 0, night = o.night;
    var pKey = 'prop:' + id;
    var pA = spriteAlpha(pKey);
    if (pA < 0.999) switch (id) {
      case 'mossrock': propRock(ctx, t); break;
      case 'pebbles': propPebbles(ctx); break;
      case 'waterwheel': propWheel(ctx, t); break;
      case 'pond': propPond(ctx, t); break;
      case 'eave': propEave(ctx); break;
      case 'tile': propTile(ctx); break;
      case 'nest': propNest(ctx); break;
      case 'fernpot': propFernpot(ctx, t); break;
      case 'mushrooms': propMushrooms(ctx); break;
      case 'cherry': propBranch(ctx, '#e8a8b8', true); break;
      case 'camellia-branch': propBranch(ctx, '#b23a3a', false); break;
      case 'reeds': propReeds(ctx, t); break;
      case 'silvergrass-prop': propSilver(ctx, t); break;
      case 'lamp': propLamp(ctx, night, t); break;
      case 'stone-tower': propTower(ctx); break;
      default: break;
    }
    if (pA > 0 && SPRSET[pKey]) {
      drawSprite(ctx, pKey, { alpha: pA, tilt: Math.sin(t * 0.7 + (id.length || 0)) * 0.004, tint: o.tint });
    }
    ctx.restore();
  }

  function propRock(ctx, t) {
    ctx.fillStyle = lin(ctx, -22, -8, 20, 10, [[0, '#a3a495'], [0.6, '#8c8f7e'], [1, '#6f7263']]);
    ctx.beginPath();
    ctx.moveTo(-26, 0); ctx.quadraticCurveTo(-26, -16, -10, -20);
    ctx.quadraticCurveTo(6, -24, 16, -13); ctx.quadraticCurveTo(26, -4, 20, 0);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(70,72,62,.6)'; ctx.lineWidth = 1; ctx.stroke();
    // 이끼
    ctx.fillStyle = '#5f7a4a';
    for (var i = 0; i < 5; i++) {
      ell(ctx, -16 + i * 6, -19 + Math.abs(Math.sin(i)) * 4, 5, 2.6); ctx.fill();
    }
    ctx.fillStyle = '#7f9a5f';
    for (var k = 0; k < 6; k++) { ell(ctx, -17 + k * 5.5, -21 + (k % 2) * 1.6, 2.2, 1.4); ctx.fill(); }
    // 작은 고사리
    ctx.strokeStyle = '#4a6b3a'; ctx.lineWidth = 0.8;
    for (var f = 0; f < 3; f++) {
      ctx.beginPath(); ctx.moveTo(-8 + f * 4, -21); ctx.quadraticCurveTo(-10 + f * 5, -27, -7 + f * 5, -29); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,.14)';
    ell(ctx, 6, -14, 6, 2.4, -0.5); ctx.fill();
  }
  function propPebbles(ctx) {
    var cols = ['#b3b1a3', '#9a988c', '#87867a', '#c0bdaf'];
    for (var i = 0; i < 6; i++) {
      var x = -18 + i * 6.4, r = 4 + (i % 3);
      ctx.fillStyle = cols[i % 4];
      ell(ctx, x, -r * 0.7, r, r * 0.72); ctx.fill();
      ctx.strokeStyle = 'rgba(70,68,60,.4)'; ctx.lineWidth = 0.6; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.2)'; ell(ctx, x - 1.4, -r, 1.6, 0.8); ctx.fill();
    }
  }
  function propWheel(ctx, t) {
    // 물레방아 (오른쪽 물가)
    ctx.strokeStyle = '#8a6a45'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(-14, -20); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(10, -20); ctx.stroke();
    ctx.fillStyle = '#a8875a';
    rr(ctx, -17, -22, 30, 3, 2); ctx.fill();
    // 바퀴
    ctx.save();
    ctx.translate(-1, -11);
    ctx.rotate(t * 0.6);
    ctx.strokeStyle = '#b08a52'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, 9, 0, TAU); ctx.stroke();
    for (var i = 0; i < 8; i++) {
      var a = i / 8 * TAU;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * 9, Math.sin(a) * 9); ctx.stroke();
      ctx.fillStyle = '#8a6a45';
      rr(ctx, Math.cos(a) * 9 - 2.4, Math.sin(a) * 9 - 1.4, 4.8, 3, 1); ctx.fill();
    }
    ctx.fillStyle = '#d9c9a8'; ell(ctx, 0, 0, 2, 2); ctx.fill();
    ctx.restore();
    // 물줄기
    ctx.strokeStyle = 'rgba(200,230,235,.55)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(4, -3); ctx.quadraticCurveTo(8, -8, 12, -3); ctx.stroke();
    ctx.fillStyle = 'rgba(200,230,235,.45)';
    ell(ctx, 7, -1.5, 6, 1.6); ctx.fill();
  }
  function propPond(ctx, t) {
    ctx.fillStyle = lin(ctx, 0, -10, 0, 2, [[0, 'rgba(120,168,178,.9)'], [1, 'rgba(52,92,102,.95)']]);
    ell(ctx, 0, -3, 30, 9); ctx.fill();
    ctx.strokeStyle = 'rgba(210,235,235,.45)'; ctx.lineWidth = 1;
    ell(ctx, 0, -3, 30, 9); ctx.stroke();
    ctx.strokeStyle = 'rgba(235,250,250,.4)';
    for (var i = 0; i < 2; i++) {
      var k = (t * 0.5 + i * 0.5) % 1;
      ell(ctx, -6 + i * 12, -3, 5 + k * 10, 1.6 + k * 3); ctx.stroke();
    }
    // 수련 잎
    ctx.fillStyle = '#5f8a5a';
    ell(ctx, -12, -5, 6, 3, -0.2); ctx.fill();
    ctx.strokeStyle = '#3f6034'; ctx.lineWidth = 0.5; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-12, -5); ctx.lineTo(-8, -6); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.16)'; ell(ctx, 6, -7, 8, 2); ctx.fill();
  }
  function propEave(ctx) {
    // 기둥
    ctx.strokeStyle = '#6b4f38'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(-14, -21); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(12, 0); ctx.lineTo(12, -21); ctx.stroke();
    // 처마 도리
    ctx.fillStyle = '#7a5a3a';
    rr(ctx, -18, -23, 34, 3.4, 1.6); ctx.fill();
    // 기와지붕 (겹겹)
    for (var layer = 0; layer < 2; layer++) {
      var yy = -23 - layer * 4.4;
      ctx.fillStyle = layer ? '#4f524f' : '#5d605c';
      ctx.beginPath();
      ctx.moveTo(-32, yy);
      ctx.quadraticCurveTo(0, yy - 11, 32, yy);
      ctx.quadraticCurveTo(20, yy + 3.6, 0, yy + 2.6);
      ctx.quadraticCurveTo(-20, yy + 3.6, -32, yy);
      ctx.closePath(); ctx.fill();
      // 기와 골
      ctx.strokeStyle = 'rgba(30,32,30,.45)'; ctx.lineWidth = 0.8;
      for (var i = 0; i < 9; i++) {
        var tx = -27 + i * 6.8;
        ctx.beginPath(); ctx.moveTo(tx, yy - 1.4); ctx.lineTo(tx + 1, yy + 1.8); ctx.stroke();
      }
      // 처마 끝 반전
      ctx.strokeStyle = 'rgba(240,246,238,.25)'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(-32, yy); ctx.quadraticCurveTo(-34, yy - 3, -31, yy - 5); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(32, yy); ctx.quadraticCurveTo(34, yy - 3, 31, yy - 5); ctx.stroke();
    }
    // 망와
    ctx.fillStyle = '#3f423f';
    ell(ctx, 0, -27.8, 3.4, 2.4); ctx.fill();
    // 서까래
    ctx.strokeStyle = 'rgba(120,90,60,.8)'; ctx.lineWidth = 1;
    for (var r = 0; r < 5; r++) {
      ctx.beginPath(); ctx.moveTo(-14 + r * 7, -21); ctx.lineTo(-17 + r * 7, -19); ctx.stroke();
    }
    // 처마 밑 그림자
    ctx.fillStyle = 'rgba(20,26,20,.18)';
    ell(ctx, 0, -18.6, 17, 2.4); ctx.fill();
  }

  function propTile(ctx) {
    ctx.fillStyle = '#8a8a86';
    ctx.beginPath();
    ctx.moveTo(-18, 0); ctx.quadraticCurveTo(-18, -12, -6, -14);
    ctx.quadraticCurveTo(8, -16, 16, -6); ctx.quadraticCurveTo(18, -2, 16, 0);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#5a5a58'; ctx.lineWidth = 0.9; ctx.stroke();
    ctx.strokeStyle = 'rgba(60,60,58,.45)'; ctx.lineWidth = 0.7;
    for (var i = 0; i < 3; i++) {
      ctx.beginPath(); ctx.moveTo(-12 + i * 8, -2); ctx.quadraticCurveTo(-2 + i * 8, -11, 10 + i * 6, -4); ctx.stroke();
    }
    ctx.fillStyle = '#5f7a4a';
    ell(ctx, -8, -9, 4, 1.8); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.15)'; ell(ctx, 4, -8, 5, 1.6, -0.3); ctx.fill();
  }
  function propNest(ctx) {
    // 바닥 가지
    ctx.fillStyle = '#6b4f32';
    ell(ctx, 0, -3.4, 13, 4.6); ctx.fill();
    ctx.strokeStyle = '#8a6a42'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
    for (var i = 0; i < 9; i++) {
      var a = i / 9 * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(-11 + i * 2.6, -2);
      ctx.quadraticCurveTo(-7 + i * 2.2, -6 + (i % 3), -2 + i * 2.4, -5);
      ctx.stroke();
    }
    // 테두리
    ctx.strokeStyle = '#a8875a'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.ellipse(0, -5, 12.4, 5.2, 0, 0.1, Math.PI - 0.1); ctx.stroke();
    ctx.strokeStyle = '#c9b98a'; ctx.lineWidth = 1;
    for (var k = 0; k < 6; k++) {
      ctx.beginPath(); ctx.moveTo(-11 + k * 4.2, -6.6); ctx.quadraticCurveTo(-9 + k * 4.4, -8.6, -6 + k * 4.4, -6.2); ctx.stroke();
    }
    // 안쪽
    ctx.fillStyle = 'rgba(90,66,40,.55)';
    ell(ctx, 0, -4.6, 9.4, 2.8); ctx.fill();
    // 깃털 하나
    ctx.strokeStyle = 'rgba(240,235,220,.8)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(3, -5); ctx.quadraticCurveTo(7, -8, 9, -6); ctx.stroke();
    // 매달린 줄기
    ctx.strokeStyle = '#8a6a42'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(-13, -4); ctx.quadraticCurveTo(-20, -3, -23, -7); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(12, -5); ctx.quadraticCurveTo(18, -4, 21, -8); ctx.stroke();
  }

  function propFernpot(ctx, t) {
    ctx.fillStyle = '#b07a52';
    ctx.beginPath(); ctx.moveTo(-9, 0); ctx.lineTo(-7, -10); ctx.lineTo(7, -10); ctx.lineTo(9, 0); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#7a4f34'; ctx.lineWidth = 0.8; ctx.stroke();
    ctx.fillStyle = '#8a5a3a'; rr(ctx, -9.6, -11, 19.2, 3, 1.5); ctx.fill();
    ctx.save();
    ctx.translate(0, -11);
    fern(ctx, ['#3f6b3a', '#6f9a52', '#2c4f2a'], t, 0);
    ctx.restore();
  }
  function propMushrooms(ctx) {
    var cap = ['#c9624a', '#b8503a', '#d9a07a'];
    for (var i = 0; i < 3; i++) {
      var x = -10 + i * 10, h = 7 + i * 2;
      ctx.strokeStyle = '#efe3cf'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, -h); ctx.stroke();
      ctx.fillStyle = cap[i];
      ctx.beginPath(); ctx.ellipse(x, -h, 6.5, 3.6, 0, Math.PI, 0); ctx.fill();
      ctx.strokeStyle = 'rgba(80,50,40,.4)'; ctx.lineWidth = 0.6; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.55)';
      ell(ctx, x - 2, -h - 1.6, 1.1, 0.8); ctx.fill();
      ell(ctx, x + 2.4, -h - 1, 0.8, 0.6); ctx.fill();
    }
    ctx.fillStyle = '#5f7a4a'; ell(ctx, -8, -1, 7, 2); ctx.fill();
  }
  function propBranch(ctx, flowerColor, cherry) {
    // 나뭇가지
    ctx.strokeStyle = '#6b5236'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-22, 0); ctx.quadraticCurveTo(-6, -10, 4, -8); ctx.quadraticCurveTo(16, -6, 22, -14); ctx.stroke();
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(-2, -9); ctx.quadraticCurveTo(2, -18, 8, -22); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(10, -8); ctx.quadraticCurveTo(14, -15, 20, -18); ctx.stroke();
    // 잎
    ctx.fillStyle = cherry ? '#6f9a52' : '#2f4f35';
    for (var i = 0; i < 5; i++) {
      ell(ctx, -14 + i * 8, -10 - (i % 3) * 4, 4.4, 1.8, i * 0.5); ctx.fill();
    }
    // 꽃
    var spots = [[-4, -12], [6, -20], [16, -16], [-14, -4], [10, -8]];
    for (var k = 0; k < spots.length; k++) {
      var x = spots[k][0], y = spots[k][1];
      for (var p = 0; p < 5; p++) {
        var a = p / 5 * TAU;
        ctx.fillStyle = p % 2 ? shade(flowerColor, 0.1) : flowerColor;
        ell(ctx, x + Math.cos(a) * 3.2, y + Math.sin(a) * 3.2, 2.6, 1.7, a); ctx.fill();
      }
      ctx.fillStyle = cherry ? '#f4e9c8' : '#e8c84a';
      ell(ctx, x, y, 1.3, 1.3); ctx.fill();
    }
  }
  function propReeds(ctx, t) {
    reed(ctx, ['#b0a06a', '#e0d4b0', '#8a7a55'], t, 0.4, ['plume']);
  }
  function propSilver(ctx, t) {
    reed(ctx, ['#c9b98a', '#e8dcbc', '#8a7a55'], t, 1.2, ['plume']);
  }
  function propLamp(ctx, night, t) {
    // 돌 등불
    ctx.fillStyle = '#9a968a';
    rr(ctx, -7, -4, 14, 4, 1.5); ctx.fill();
    rr(ctx, -4, -12, 8, 8, 1); ctx.fill();
    ctx.fillStyle = '#b3afa2';
    ctx.beginPath(); ctx.moveTo(-10, -12); ctx.lineTo(0, -18); ctx.lineTo(10, -12); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#6e6a60'; ctx.lineWidth = 0.8; ctx.stroke();
    ctx.fillStyle = night ? 'rgba(255,214,130,.95)' : 'rgba(210,200,170,.8)';
    rr(ctx, -3.4, -11, 6.8, 5, 1); ctx.fill();
    if (night) {
      glow(ctx, 'rgba(255,210,120,1)', 0, -9, 26 + Math.sin(t * 2) * 2, 0.5);
    }
    ctx.fillStyle = '#6e6a60'; ell(ctx, 0, -19, 2, 1.2); ctx.fill();
  }
  function propTower(ctx) {
    var stones = [[0, -5, 9, 4], [0, -12, 7.4, 3.4], [-2, -18, 6, 3], [2, -23, 4.8, 2.4], [0, -27, 3.4, 1.8]];
    stones.forEach(function (s, i) {
      ctx.fillStyle = ['#b3b1a3', '#a3a192', '#969486', '#a9a798', '#b8b6a8'][i];
      ell(ctx, s[0], s[1], s[2], s[3]); ctx.fill();
      ctx.strokeStyle = 'rgba(70,68,60,.45)'; ctx.lineWidth = 0.6; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.18)'; ell(ctx, s[0] - 1.6, s[1] - 1, s[2] * 0.4, s[3] * 0.3); ctx.fill();
    });
    ctx.fillStyle = '#5f7a4a'; ell(ctx, -4, -1, 4.4, 1.4); ctx.fill();
  }

  /* 물그릇 (기본) */
  function drawDish(ctx, x, y, s, t) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    ctx.fillStyle = 'rgba(28,34,24,.14)'; ell(ctx, 0, 1, 17, 4); ctx.fill();
    ctx.fillStyle = '#c9bda3';
    ctx.beginPath(); ctx.ellipse(0, -3, 15, 5.4, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#8a7a5a'; ctx.lineWidth = 0.8; ctx.stroke();
    ctx.fillStyle = 'rgba(120,170,180,.85)';
    ell(ctx, 0, -3.6, 12.4, 3.9); ctx.fill();
    ctx.strokeStyle = 'rgba(230,250,250,.5)'; ctx.lineWidth = 0.7;
    ctx.beginPath(); ctx.ellipse(0, -3.6, 6 + Math.sin(t * 1.5) * 3, 1.4, 0, 0, TAU); ctx.stroke();
    ctx.restore();
  }

  /* ────────────────────────── 먹이/기념품/아이콘 ────────────────────────── */

  function drawFood(ctx, itemId, x, y, s) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    var fKey = 'food:' + itemId;
    var fdA = spriteAlpha(fKey);
    if (fdA < 0.999) switch (itemId) {
      case 'anchovy':
        ctx.fillStyle = '#c9c2b0';
        ctx.beginPath(); ctx.ellipse(0, 0, 6, 1.8, -0.2, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.moveTo(-5, 0); ctx.lineTo(-8, -1.4); ctx.lineTo(-8, 1.4); ctx.fill();
        ctx.fillStyle = '#6a6458'; ell(ctx, 4, -0.4, 0.7, 0.7); ctx.fill();
        break;
      case 'mealworm':
        ctx.strokeStyle = '#d9b06a'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(-5, 0); ctx.quadraticCurveTo(0, -3, 5, 0); ctx.stroke();
        ctx.strokeStyle = 'rgba(120,90,50,.4)'; ctx.lineWidth = 0.5;
        for (var i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(i, -1.4); ctx.lineTo(i, 1.4); ctx.stroke(); }
        break;
      case 'honey':
        ctx.fillStyle = '#a87f45'; rr(ctx, -4, -6, 8, 7, 1.5); ctx.fill();
        ctx.fillStyle = '#e0a53a'; rr(ctx, -3.4, -5.4, 6.8, 2.6, 1); ctx.fill();
        ctx.fillStyle = '#f2cd72'; ell(ctx, 0, -6, 4, 1.2); ctx.fill();
        break;
      case 'acorn':
        ctx.fillStyle = '#b08a52'; ell(ctx, 0, 0, 3.2, 4.4); ctx.fill();
        ctx.fillStyle = '#6b4f2e'; ell(ctx, 0, -3.4, 3.6, 2); ctx.fill();
        ctx.strokeStyle = '#4a361e'; ctx.lineWidth = 0.7;
        ctx.beginPath(); ctx.moveTo(0, -5.2); ctx.lineTo(0.6, -6.6); ctx.stroke();
        break;
      case 'apple':
        ctx.fillStyle = '#c94a3a';
        ctx.beginPath(); ctx.arc(-1.6, 0, 3.4, 0, TAU); ctx.arc(1.6, 0, 3.4, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.3)'; ell(ctx, -2.4, -1.6, 1.2, 0.7); ctx.fill();
        ctx.fillStyle = '#5f7a3a'; ell(ctx, 2.8, -3.4, 1.8, 0.8, -0.5); ctx.fill();
        break;
      case 'leaf':
        ctx.fillStyle = '#6f9a52';
        ctx.beginPath(); ctx.moveTo(-5, 0); ctx.quadraticCurveTo(0, -6, 6, -1); ctx.quadraticCurveTo(0, 4, -5, 0); ctx.fill();
        ctx.strokeStyle = '#3f6b3a'; ctx.lineWidth = 0.6;
        ctx.beginPath(); ctx.moveTo(-4, 0); ctx.lineTo(5, -1); ctx.stroke();
        break;
      case 'seeds':
        ctx.fillStyle = '#d0b980';
        for (var s2 = 0; s2 < 4; s2++) { ell(ctx, -4 + s2 * 2.6, -1 + (s2 % 2) * 2, 1.4, 0.9, s2 * 0.5); ctx.fill(); }
        break;
      case 'shrimp':
        ctx.strokeStyle = '#e08a6a'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.arc(-1, 0, 3.2, -0.5, 3.3); ctx.stroke();
        ctx.fillStyle = '#e08a6a';
        ell(ctx, 2.6, -1.2, 1.8, 1.4, -0.3); ctx.fill();
        ctx.fillStyle = '#b05a3a';
        ctx.beginPath(); ctx.moveTo(-3.6, 1); ctx.lineTo(-6.4, -0.4); ctx.lineTo(-5.6, 2.2); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#b05a3a'; ctx.lineWidth = 0.5;
        for (var sl = 0; sl < 3; sl++) { ctx.beginPath(); ctx.moveTo(-2 + sl * 1.4, -2 + sl); ctx.lineTo(-3 + sl * 1.4, 2.4 - sl); ctx.stroke(); }
        break;
      case 'nectar':
        ctx.fillStyle = '#e8c05a'; ell(ctx, 0, 0, 3.6, 2.6); ctx.fill();
        ctx.fillStyle = '#f6e0a0'; ell(ctx, -1, -0.8, 1.4, 0.8); ctx.fill();
        break;
      case 'grain':
        ctx.strokeStyle = '#d9c48a'; ctx.lineWidth = 1;
        for (var g = 0; g < 3; g++) {
          ctx.beginPath(); ctx.moveTo(-3 + g * 3, 2); ctx.lineTo(-1 + g * 3, -4); ctx.stroke();
          ctx.fillStyle = '#c9b06a'; ell(ctx, -1 + g * 3, -4.4, 1.1, 1.6); ctx.fill();
        }
        break;
      case 'mushroom-food':
        ctx.fillStyle = '#efe3cf'; rr(ctx, -1.6, -2, 3.2, 3.6, 1); ctx.fill();
        ctx.fillStyle = '#c9a07a';
        ctx.beginPath(); ctx.ellipse(0, -2, 4.4, 2.6, 0, Math.PI, 0); ctx.fill();
        break;
      case 'peach':
        ctx.fillStyle = '#e89a9a';
        ctx.beginPath(); ctx.arc(-1.4, 0, 3.6, 0, TAU); ctx.arc(1.4, 0, 3.6, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.3)'; ell(ctx, -2, -1.6, 1.3, 0.7); ctx.fill();
        ctx.strokeStyle = '#c96a6a'; ctx.lineWidth = 0.5;
        ctx.beginPath(); ctx.moveTo(0, -3); ctx.quadraticCurveTo(0.6, 0, 0, 3); ctx.stroke();
        break;
      default: ctx.fillStyle = '#c9bda3'; ell(ctx, 0, 0, 2.4, 2); ctx.fill();
    }
    if (fdA > 0) drawSprite(ctx, fKey, { alpha: fdA });
    ctx.restore();
  }

  function drawSouvenir(ctx, gift, x, y, s, t) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    sparkle(ctx, 0, -8, 4, 'rgba(255,248,220,.9)', 0.5 + Math.sin(t * 3) * 0.3);
    var gKey = 'gift:' + (gift === 'moss' ? 'mossgift' : gift === 'honey' ? 'honeygift' : gift === 'reed' ? 'reedgift' : gift);
    var gA = spriteAlpha(gKey);
    if (gA < 0.999) switch (gift) {
      case 'feather':
        ctx.strokeStyle = '#e8e0cf'; ctx.lineWidth = 1.4; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(0, 2); ctx.quadraticCurveTo(-4, -4, 2, -10); ctx.stroke();
        ctx.strokeStyle = 'rgba(180,190,200,.8)'; ctx.lineWidth = 0.8;
        for (var i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(1 - i * 0.4, -2 - i * 2); ctx.lineTo(4 - i * 0.5, -3 - i * 2); ctx.stroke(); }
        break;
      case 'acorncap':
        ctx.fillStyle = '#8a6a42'; ell(ctx, 0, -2, 4.2, 2.6); ctx.fill();
        ctx.strokeStyle = '#5a4028'; ctx.lineWidth = 0.6;
        for (var k = 0; k < 3; k++) { ctx.beginPath(); ctx.arc(0, -2, 4 - k, Math.PI, 0); ctx.stroke(); }
        break;
      case 'pebble':
        ctx.fillStyle = '#a9a79a'; ell(ctx, 0, -1.4, 4, 2.6); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.35)'; ell(ctx, -1.2, -2.4, 1.6, 0.8); ctx.fill();
        break;
      case 'shell':
        ctx.fillStyle = '#e0d0b0'; ell(ctx, 0, -1.2, 4.2, 3.4); ctx.fill();
        ctx.strokeStyle = '#a88f68'; ctx.lineWidth = 0.6;
        for (var s2 = 0; s2 < 3; s2++) { ctx.beginPath(); ctx.arc(0, -1, 3.2 - s2, -0.4, 2.8); ctx.stroke(); }
        break;
      case 'scale':
        ctx.fillStyle = 'rgba(220,230,225,.85)'; ell(ctx, 0, -1.4, 4, 3); ctx.fill();
        ctx.strokeStyle = 'rgba(120,150,150,.6)'; ctx.lineWidth = 0.6;
        ctx.beginPath(); ctx.arc(0, -1.4, 3, -0.8, 0.8); ctx.stroke();
        break;
      case 'petal':
        ctx.fillStyle = '#e8a8b8';
        ctx.beginPath(); ctx.moveTo(0, 2); ctx.bezierCurveTo(-6, -1, -3, -8, 0, -9); ctx.bezierCurveTo(3, -8, 6, -1, 0, 2); ctx.fill();
        ctx.strokeStyle = 'rgba(180,110,130,.5)'; ctx.lineWidth = 0.5; ctx.stroke();
        break;
      case 'fur':
        ctx.strokeStyle = '#c9a87a'; ctx.lineWidth = 1; ctx.lineCap = 'round';
        for (var f = 0; f < 5; f++) {
          ctx.beginPath(); ctx.moveTo(-3 + f * 1.5, 1); ctx.quadraticCurveTo(-4 + f * 1.6, -4, -2 + f * 1.5, -7); ctx.stroke();
        }
        break;
      case 'wing':
        ctx.fillStyle = 'rgba(200,220,230,.8)';
        ctx.beginPath(); ctx.ellipse(-2, -2, 4, 2.4, -0.5, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.ellipse(2, -2, 3.4, 2, 0.5, 0, TAU); ctx.fill();
        ctx.strokeStyle = 'rgba(140,160,180,.7)'; ctx.lineWidth = 0.5; ctx.stroke();
        break;
      case 'moss':
        ctx.fillStyle = '#5f8a4a'; ell(ctx, 0, -1, 4.2, 2.4); ctx.fill();
        ctx.fillStyle = '#7f9a5f';
        for (var m = 0; m < 4; m++) { ell(ctx, -2 + m * 1.6, -2.6 + (m % 2), 1.1, 0.8); ctx.fill(); }
        break;
      case 'honey':
        ctx.fillStyle = '#e0a53a';
        ctx.beginPath(); ctx.moveTo(0, -7); ctx.quadraticCurveTo(4, -1, 0, 1); ctx.quadraticCurveTo(-4, -1, 0, -7); ctx.fill();
        ctx.fillStyle = 'rgba(255,240,190,.7)'; ell(ctx, -1, -4, 1, 1.4); ctx.fill();
        break;
      case 'reed':
        ctx.strokeStyle = '#c9b98a'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(-3, 2); ctx.quadraticCurveTo(0, -4, 4, -6); ctx.stroke();
        ctx.beginPath(); ctx.arc(1, -3, 2, 0, TAU); ctx.stroke();
        break;
      case 'leafprint':
        ctx.fillStyle = 'rgba(220,225,200,.55)';
        ctx.beginPath(); ctx.moveTo(-5, 0); ctx.quadraticCurveTo(0, -8, 6, -1); ctx.quadraticCurveTo(0, 4, -5, 0); ctx.fill();
        ctx.strokeStyle = '#8a9a70'; ctx.lineWidth = 0.6;
        ctx.beginPath(); ctx.moveTo(-4, 0); ctx.lineTo(5, -1); ctx.stroke();
        for (var v = 0; v < 3; v++) {
          ctx.beginPath(); ctx.moveTo(-2 + v * 2.4, -0.4); ctx.lineTo(-3 + v * 2.6, -2.6); ctx.stroke();
        }
        break;
      default: break;
    }
    if (gA > 0) drawSprite(ctx, gKey, { alpha: gA, dy: Math.sin((t || 0) * 2) * 0.4 });
    ctx.restore();
  }

  function drawIcon(ctx, item, x, y, size) {
    var s = size / 40;
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    if (item.type === 'prop') {
      ctx.translate(0, 8);
      drawProp(ctx, item.id, { x: 0, y: 0, s: 0.62, t: 0, night: false });
    } else {
      drawFood(ctx, item.id, 0, 2, 2.1);
    }
    ctx.restore();
  }

  /* 도감 초상화 */
  function drawPortrait(ctx, sp, w, h, t) {
    if (sp.art.zone === 'flora') {
      ctx.save();
      ctx.translate(w / 2, h * 0.84);
      var sc = Math.min(w / 70, h / 76);
      drawFlora(ctx, sp, { x: 0, y: 0, s: sc, t: t || 0, phase: 0.6 });
      ctx.restore();
    } else {
      ctx.save();
      ctx.translate(w / 2, h * 0.8);
      var s = Math.min(w / 62, h / 58) * 1.05;
      drawCreature(ctx, sp, { x: 0, y: 0, s: s, dir: 1, t: t || 0, anim: 'idle', phase: 0.4 });
      ctx.restore();
    }
  }

  root.TCArt = {
    drawCreature: drawCreature, drawFlora: drawFlora, drawProp: drawProp,
    drawDish: drawDish, drawFood: drawFood, drawSouvenir: drawSouvenir,
    drawIcon: drawIcon, drawPortrait: drawPortrait,
    shadow: shadow, softShadow: softShadow, tintedSprite: tintedSprite, glow: glow, sparkle: sparkle, heart: heart, zzz: zzz, rr: rr, ell: ell,
    shade: shade, mix: mix, lin: lin, rad: rad, outline: outline, eye: eye,
    sprites: SPRSET, preloadSprites: preloadSprites, spriteAlpha: spriteAlpha,
    image: image, sprite: drawSprite, onReady: onReady
  };

  /* 그림을 미리 받아 둡니다 (첫 프레임부터 일러스트가 보이도록) */
  try { preloadSprites(); } catch (e) {}
}(typeof self !== 'undefined' ? self : this));
