/* 결과 카드(PNG) 만들기와 공유 — 외부 라이브러리 없이 canvas로 그립니다. */
(function (root) {
  'use strict';

  var C = {
    paper: '#f2e9d7', paper2: '#fbf6ea', ink: '#241f1a', inkSoft: '#544a3d',
    mute: '#7d7160', line: '#c9bda3', red: '#ae3a2c', gold: '#c68e2c', teal: '#2b675e'
  };
  var MARKS = { green: '#57a05f', yellow: '#d8b23c', orange: '#d47c30', red: '#b0463a' };
  var SERIF = '"TG Serif","Nanum Myeongjo","Noto Serif KR","Noto Serif CJK KR",Georgia,serif';
  var SANS = '"Noto Sans KR","Apple SD Gothic Neo","Malgun Gothic",sans-serif';

  function colorFor(ratio) {
    if (ratio >= 0.8) return MARKS.green;
    if (ratio >= 0.55) return MARKS.yellow;
    if (ratio >= 0.3) return MARKS.orange;
    return MARKS.red;
  }

  function roundRect(ctx, x, y, w, h, r) {
    var rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function loadImage(src) {
    return new Promise(function (resolve) {
      var im = new Image();
      im.onload = function () { resolve(im); };
      im.onerror = function () { resolve(null); };
      im.src = src;
    });
  }

  function label(run) {
    return run.mode === 'archive' ? '무작위 5장면' : '오늘의 5장면';
  }

  function build(run) {
    var W = 1080, H = 1220;
    var cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    var ctx = cv.getContext('2d');

    return Promise.all((run.rounds || []).map(function (r) { return loadImage(r.scene.img); }))
      .then(function (imgs) {
        var fontsReady = (document.fonts && document.fonts.ready) ? document.fonts.ready : Promise.resolve();
        return fontsReady.then(function () { return imgs; });
      })
      .then(function (imgs) {
        // 배경
        ctx.fillStyle = C.paper;
        ctx.fillRect(0, 0, W, H);
        var g = ctx.createRadialGradient(180, 60, 40, 180, 60, 900);
        g.addColorStop(0, 'rgba(255,255,255,.55)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);

        // 테두리
        ctx.strokeStyle = C.ink;
        ctx.lineWidth = 6;
        roundRect(ctx, 34, 34, W - 68, H - 68, 22);
        ctx.stroke();

        var x = 84, y = 104;

        ctx.fillStyle = C.red;
        ctx.font = '600 24px ' + SANS;
        ctx.fillText('T I M E   T R A V E L   K O R E A', x, y);
        y += 74;

        ctx.fillStyle = C.ink;
        ctx.font = '700 76px ' + SERIF;
        ctx.fillText('지금 여긴 몇 년도?', x, y);
        y += 46;

        ctx.fillStyle = C.inkSoft;
        ctx.font = '400 30px ' + SANS;
        ctx.fillText(run.dateLabel + ' · ' + label(run), x, y);
        y += 30;

        ctx.strokeStyle = C.line;
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(x, y + 16); ctx.lineTo(W - 84, y + 16); ctx.stroke();
        y += 54;

        (run.rounds || []).forEach(function (r, i) {
          var rowH = 118;
          if (imgs[i]) {
            ctx.save();
            roundRect(ctx, x, y, 150, 100, 8);
            ctx.clip();
            ctx.drawImage(imgs[i], 0, 0, imgs[i].width, imgs[i].height, x, y, 150, 100);
            ctx.restore();
            ctx.strokeStyle = C.ink;
            ctx.lineWidth = 2;
            roundRect(ctx, x, y, 150, 100, 8);
            ctx.stroke();
          }
          var tx = x + 176;
          ctx.fillStyle = C.ink;
          ctx.font = '600 33px ' + SANS;
          ctx.fillText(r.scene.place, tx, y + 38);

          ctx.fillStyle = C.mute;
          ctx.font = '400 25px ' + SANS;
          ctx.fillText(r.scene.year + '년 · 내 답 ' + r.guessYear + '년', tx, y + 78);

          // 정확도 마크 두 개
          var mx = W - 84 - 250;
          [1, 0].forEach(function (k, j) {
            var ratio = k ? r.yearPts / 5000 : r.placePts / 5000;
            ctx.fillStyle = colorFor(ratio);
            roundRect(ctx, mx + j * 52, y + 28, 44, 44, 9);
            ctx.fill();
          });

          ctx.fillStyle = C.ink;
          ctx.font = '700 30px ' + SERIF;
          ctx.textAlign = 'right';
          ctx.fillText(String(r.total).replace(/\B(?=(\d{3})+(?!\d))/g, ','), W - 84, y + 52);
          ctx.textAlign = 'left';

          y += rowH;
        });

        // 총점
        y += 16;
        ctx.strokeStyle = C.ink;
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(W - 84, y); ctx.stroke();
        y += 80;

        ctx.fillStyle = C.ink;
        ctx.font = '700 104px ' + SERIF;
        ctx.fillText(String(run.total).replace(/\B(?=(\d{3})+(?!\d))/g, ','), x, y);

        var tw = ctx.measureText(String(run.total).replace(/\B(?=(\d{3})+(?!\d))/g, ',')).width;
        ctx.fillStyle = C.mute;
        ctx.font = '400 34px ' + SANS;
        ctx.fillText(' / ' + String(run.max).replace(/\B(?=(\d{3})+(?!\d))/g, ','), x + tw + 8, y);

        y += 60;
        var pct = run.max ? Math.round(run.total / run.max * 100) : 0;
        var grade = root.TGScore.grade(run.total, run.max).title;
        ctx.fillStyle = C.red;
        ctx.font = '700 38px ' + SERIF;
        ctx.fillText(grade, x, y);
        ctx.fillStyle = C.inkSoft;
        ctx.font = '400 26px ' + SANS;
        ctx.fillText('만점의 ' + pct + '%', x + ctx.measureText(grade).width + 24, y - 4);

        // 하단
        ctx.fillStyle = C.mute;
        ctx.font = '400 24px ' + SANS;
        ctx.fillText('1980–2024 한국 장면 20개 · tlschs10038.github.io/play/timeguess/', x, H - 78);

        return cv;
      });
  }

  function fileName(run) {
    return '지금-여긴-몇-년도-' + (run.dateKey || 'record') + (run.mode === 'archive' ? '-무작위' : '') + '.png';
  }

  function download(cv, run) {
    var url = cv.toDataURL('image/png');
    var a = document.createElement('a');
    a.href = url;
    a.download = fileName(run);
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  function blobOf(cv) {
    return new Promise(function (resolve) {
      if (cv.toBlob) cv.toBlob(function (b) { resolve(b); }, 'image/png');
      else resolve(null);
    });
  }

  function shareText(run) {
    return root.TGScore.buildShareText({
      dateLabel: run.dateLabel,
      mode: run.mode,
      rounds: run.rounds,
      total: run.total,
      max: run.max,
      url: 'https://tlschs10038.github.io/play/timeguess/'
    });
  }

  async function share(run) {
    var text = shareText(run);
    var cv = await build(run);
    var blob = await blobOf(cv);
    var file = null;
    if (blob && root.File && navigator.canShare) {
      try {
        file = new File([blob], fileName(run), { type: 'image/png' });
        if (!navigator.canShare({ files: [file] })) file = null;
      } catch (e) { file = null; }
    }
    if (navigator.share) {
      try {
        if (file) await navigator.share({ files: [file], text: text });
        else await navigator.share({ text: text });
        return 'shared';
      } catch (e) {
        if (e && e.name === 'AbortError') return 'cancelled';
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      return 'copied';
    } catch (e) {
      // 클립보드 API가 막힌 브라우저(구형·비보안 컨텍스트)용 대체 경로
      try {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.top = '-1000px';
        document.body.appendChild(ta);
        ta.select();
        var ok = document.execCommand('copy');
        ta.remove();
        return ok ? 'copied' : 'failed';
      } catch (e2) {
        return 'failed';
      }
    }
  }

  root.TGShare = { build: build, download: download, share: share, shareText: shareText, colorFor: colorFor };
})(typeof self !== 'undefined' ? self : this);
