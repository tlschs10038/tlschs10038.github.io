/* 작은 생태계 — 1080×1350 포토카드 */
(function (root) {
  'use strict';
  var A = root.TCArt, D = root.TData, I = root.TI18N;
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  function roundRect(c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  function rarest(st, n) {
    var list = D.SPECIES.filter(function (s) { return st.discovered[s.id]; });
    var rank = { legend: 0, rare: 1, common: 2 };
    list.sort(function (a, b) {
      if (rank[a.grade] !== rank[b.grade]) return rank[a.grade] - rank[b.grade];
      return (st.counts[b.id] || 0) - (st.counts[a.id] || 0);
    });
    return list.slice(0, n);
  }

  function build(st, snap, lang) {
    var W = 1080, H = 1350;
    var cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    var c = cv.getContext('2d');
    var serif = '"T Serif","Nanum Myeongjo","Noto Serif KR",Georgia,serif';
    var sans = '"Noto Sans KR","Apple SD Gothic Neo","Malgun Gothic",system-ui,sans-serif';

    // 종이
    var bg = c.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#f7f1e2');
    bg.addColorStop(0.55, '#f1e9d6');
    bg.addColorStop(1, '#e9dfc8');
    c.fillStyle = bg; c.fillRect(0, 0, W, H);
    // 결
    var rng = mulberry32(481);
    for (var i = 0; i < 2600; i++) {
      c.fillStyle = 'rgba(120,100,70,' + (0.02 + rng() * 0.04) + ')';
      c.fillRect(rng() * W, rng() * H, 1.2, 1.2);
    }
    // 테두리
    c.strokeStyle = 'rgba(120,104,74,.35)'; c.lineWidth = 2;
    roundRect(c, 34, 34, W - 68, H - 68, 18); c.stroke();
    c.strokeStyle = 'rgba(160,140,100,.18)'; c.lineWidth = 1;
    roundRect(c, 46, 46, W - 92, H - 92, 14); c.stroke();

    // 머리
    c.fillStyle = 'rgba(90,84,64,.65)';
    c.font = '600 17px ' + sans;
    c.textAlign = 'left';
    c.letterSpacing = '4px';
    c.fillText(I.t('card.kicker'), 84, 110);
    c.letterSpacing = '0px';
    c.fillStyle = '#2c3528';
    c.font = '600 74px ' + serif;
    c.fillText(I.t('card.title'), 80, 196);
    c.fillStyle = 'rgba(70,80,62,.8)';
    c.font = '400 25px ' + sans;
    c.fillText(I.t('card.sub'), 84, 238);
    // 오른쪽 작은 표본 그림
    drawSprig(c, 940, 110, 70);

    // 유리병 사진
    var box = { x: 74, y: 276, w: W - 148, h: 700 };
    c.save();
    c.shadowColor = 'rgba(40,44,32,.22)'; c.shadowBlur = 26; c.shadowOffsetY = 12;
    c.fillStyle = '#e6dcc4';
    roundRect(c, box.x, box.y, box.w, box.h, 14); c.fill();
    c.restore();
    if (snap && snap.canvas) {
      c.save();
      roundRect(c, box.x, box.y, box.w, box.h, 14); c.clip();
      var sx = snap.x * snap.dpr, sy = snap.y * snap.dpr, sw = snap.w * snap.dpr, sh = snap.h * snap.dpr;
      var scale = Math.max(box.w / sw, box.h / sh);
      var dw = sw * scale, dh = sh * scale;
      var dx = box.x + (box.w - dw) / 2, dy = box.y + (box.h - dh) / 2;
      // 빈 여백은 병 뒤 벽처럼 부드럽게
      var back = c.createLinearGradient(box.x, box.y, box.x, box.y + box.h);
      back.addColorStop(0, '#5d715c'); back.addColorStop(1, '#37452f');
      c.fillStyle = back; c.fillRect(box.x, box.y, box.w, box.h);
      c.drawImage(snap.canvas, sx, sy, sw, sh, dx, dy, dw, dh);
      // 사진 느낌
      var vg = c.createRadialGradient(box.x + box.w / 2, box.y + box.h / 2, box.h * 0.25, box.x + box.w / 2, box.y + box.h / 2, box.w * 0.7);
      vg.addColorStop(0, 'rgba(255,248,230,0)');
      vg.addColorStop(1, 'rgba(60,50,34,.18)');
      c.fillStyle = vg; c.fillRect(box.x, box.y, box.w, box.h);
      c.restore();
    }
    c.strokeStyle = 'rgba(255,255,255,.6)'; c.lineWidth = 3;
    roundRect(c, box.x + 1.5, box.y + 1.5, box.w - 3, box.h - 3, 13); c.stroke();
    c.strokeStyle = 'rgba(120,104,74,.25)'; c.lineWidth = 1;
    roundRect(c, box.x, box.y, box.w, box.h, 14); c.stroke();

    // 통계
    var col = root.TEngine.collection(st);
    var statsY = 1052;
    c.textAlign = 'center';
    var cols = [
      { x: W * 0.22, label: I.t('card.collection'), value: col.got + '/' + col.total },
      { x: W * 0.5, label: I.t('card.species'), value: String(Object.keys(st.discovered).length) + (lang === 'ko' ? '종' : '') },
      { x: W * 0.78, label: I.t('card.weatherLabel'), value: I.weather(st.weather) }
    ];
    cols.forEach(function (s) {
      c.fillStyle = '#2c3528';
      c.font = '600 46px ' + serif;
      c.fillText(s.value, s.x, statsY);
      c.fillStyle = 'rgba(90,84,64,.65)';
      c.font = '500 19px ' + sans;
      c.fillText(s.label, s.x, statsY + 32);
    });
    c.strokeStyle = 'rgba(120,104,74,.25)'; c.lineWidth = 1;
    [0.36, 0.64].forEach(function (k) {
      c.beginPath(); c.moveTo(W * k, statsY - 46); c.lineTo(W * k, statsY + 24); c.stroke();
    });

    // 대표 생물
    var picks = rarest(st, 5);
    var rowY = 1162;
    if (picks.length) {
      var startX = W / 2 - (picks.length - 1) * 100;
      picks.forEach(function (sp, idx) {
        var cx = startX + idx * 200;
        c.save();
        c.fillStyle = 'rgba(255,255,255,.5)';
        c.beginPath(); c.arc(cx, rowY, 54, 0, Math.PI * 2); c.fill();
        c.strokeStyle = 'rgba(120,104,74,.25)'; c.lineWidth = 1; c.stroke();
        var tmp = document.createElement('canvas');
        tmp.width = tmp.height = 184;
        var tc = tmp.getContext('2d');
        tc.setTransform(2, 0, 0, 2, 0, 0);
        A.drawPortrait(tc, sp, 92, 92, 0.6);
        c.beginPath(); c.arc(cx, rowY, 50, 0, Math.PI * 2); c.clip();
        c.drawImage(tmp, cx - 46, rowY - 50, 92, 92);
        c.restore();
        c.fillStyle = 'rgba(60,64,50,.9)';
        c.font = '500 18px ' + sans;
        var name = I.sp(sp.id).name;
        c.fillText(name.length > 12 ? name.slice(0, 12) + '…' : name, cx, rowY + 82);
      });
    } else {
      c.fillStyle = 'rgba(90,84,64,.6)';
      c.font = 'italic 22px ' + serif;
      c.fillText(I.t('card.noSpecies'), W / 2, rowY);
    }

    // 바닥
    c.strokeStyle = 'rgba(120,104,74,.3)'; c.lineWidth = 1;
    c.beginPath(); c.moveTo(84, 1272); c.lineTo(W - 84, 1272); c.stroke();
    c.fillStyle = 'rgba(80,76,58,.75)';
    c.font = '500 19px ' + sans;
    c.textAlign = 'left';
    var d = new Date();
    var ds = I.date(d.getTime()) + ' ' + d.getFullYear();
    c.fillText(I.t('card.dateLabel') + ' · ' + ds, 84, 1306);
    c.textAlign = 'right';
    c.fillStyle = 'rgba(110,100,76,.7)';
    c.font = '500 17px ' + sans;
    c.fillText(I.t('card.footer'), W - 84, 1306);

    return cv;
  }

  function drawSprig(c, x, y, s) {
    c.save();
    c.translate(x, y);
    c.strokeStyle = 'rgba(96,120,78,.5)'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(0, 40); c.quadraticCurveTo(-6, -10, 6, -50); c.stroke();
    c.fillStyle = 'rgba(110,140,86,.45)';
    for (var i = 0; i < 6; i++) {
      var yy = 26 - i * 13;
      var side = i % 2 ? 1 : -1;
      c.beginPath(); c.ellipse(side * 12, yy, 13, 4.6, side * 0.5, 0, Math.PI * 2); c.fill();
    }
    c.restore();
  }

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function fileName() {
    var d = new Date();
    var p = function (n) { return String(n).padStart(2, '0'); };
    return 'terrarium-' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + '.png';
  }

  function download(cv) {
    return new Promise(function (resolve) {
      cv.toBlob(function (blob) {
        if (!blob) { resolve(false); return; }
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = fileName();
        document.body.appendChild(a);
        a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
        resolve(true);
      }, 'image/png');
    });
  }

  /* 공유 문구 끝에 붙는 접속 주소 */
  var SHARE_URL = 'https://tlschs10038.github.io/play/terrarium/';

  function shareText(st) {
    var col = root.TEngine.collection(st);
    return I.t('share.text', { got: col.got, total: col.total, weather: I.weather(st.weather) }) + '\n' + SHARE_URL;
  }

  /* 클립보드 API가 막힌 브라우저(구형·비보안 컨텍스트)용 대체 경로 */
  function legacyCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand ? document.execCommand('copy') : false;
      ta.remove();
      return !!ok;
    } catch (e) { return false; }
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return legacyCopy(text); });
    }
    return Promise.resolve(legacyCopy(text));
  }

  var lastShare = 'none';

  /* 반환값은 기존과 같은 Promise<boolean>. 마지막으로 쓴 방법은 TCard.lastShare에 남깁니다. */
  async function share(cv, st) {
    var text = shareText(st);
    var title = I.t('share.title');
    var blob = await new Promise(function (res) { cv.toBlob(res, 'image/png'); });
    var file = null;
    if (blob) {
      try {
        file = new File([blob], fileName(), { type: 'image/png' });
        if (!navigator.canShare || !navigator.canShare({ files: [file] })) file = null;
      } catch (e) { file = null; }
    }
    if (navigator.share) {
      try {
        if (file) await navigator.share({ files: [file], title: title, text: text });
        else await navigator.share({ title: title, text: text });
        lastShare = file ? 'file' : 'text';
        return true;
      } catch (e) {
        if (e && e.name === 'AbortError') { lastShare = 'cancelled'; return false; }
        /* 공유 시트를 못 열면 문구·링크 복사로 넘어갑니다 */
      }
    }
    var copied = await copyText(text);
    lastShare = copied ? 'copy' : 'none';
    return copied;
  }

  root.TCard = {
    build: build, download: download, share: share, shareText: shareText, fileName: fileName,
    get lastShare() { return lastShare; }
  };
}(typeof self !== 'undefined' ? self : this));
