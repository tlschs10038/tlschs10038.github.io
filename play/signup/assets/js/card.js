/* card.js — 결과 카드(1080×1350 PNG)를 캔버스로 그립니다. */
window.G1 = window.G1 || {};
(function (G1) {
  'use strict';

  var FONT = '"Noto Sans CJK KR","Apple SD Gothic Neo","Pretendard","Malgun Gothic",sans-serif';
  var MONO = 'ui-monospace,"SFMono-Regular",Menlo,Consolas,monospace';

  function font(w, s) { return w + ' ' + s + 'px ' + FONT; }
  function mono(w, s) { return w + ' ' + s + 'px ' + MONO + ', ' + FONT; }

  function round(g, x, y, w, h, r) {
    g.beginPath();
    if (g.roundRect) g.roundRect(x, y, w, h, r);
    else {
      g.moveTo(x + r, y);
      g.arcTo(x + w, y, x + w, y + h, r);
      g.arcTo(x + w, y + h, x, y + h, r);
      g.arcTo(x, y + h, x, y, r);
      g.arcTo(x, y, x + w, y, r);
      g.closePath();
    }
  }

  function fit(g, text, maxW, w, size) {
    var s = size;
    while (s > 12) {
      g.font = font(w, s);
      if (g.measureText(text).width <= maxW) break;
      s -= 2;
    }
    return s;
  }

  function draw(canvas, o) {
    var W = 1080, H = 1350;
    canvas.width = W; canvas.height = H;
    var g = canvas.getContext('2d');

    var win = !!o.win;
    var ink = '#141d26', sub = '#7d7565', line = '#d8ccb4';
    var paper = '#f4eee0';
    var accent = win ? '#1c7550' : '#b53f28';

    g.fillStyle = paper; g.fillRect(0, 0, W, H);

    /* 옅은 격자 */
    g.strokeStyle = 'rgba(20,29,38,.045)'; g.lineWidth = 1;
    for (var x = 0; x < W; x += 36) { g.beginPath(); g.moveTo(x + .5, 0); g.lineTo(x + .5, H); g.stroke(); }
    for (var y = 0; y < H; y += 36) { g.beginPath(); g.moveTo(0, y + .5); g.lineTo(W, y + .5); g.stroke(); }

    /* 테두리 */
    g.strokeStyle = '#8a8272'; g.lineWidth = 3;
    round(g, 44, 44, W - 88, H - 88, 26); g.stroke();

    var L = 96, Rr = W - 96;

    /* 머리 — 검문소 띠 */
    g.save();
    round(g, 44, 44, W - 88, 132, 26); g.clip();
    g.fillStyle = '#16283a'; g.fillRect(44, 44, W - 88, 132);
    g.restore();
    g.fillStyle = '#c19a4b'; g.fillRect(44, 176, W - 88, 4);

    g.fillStyle = '#f6efdd';
    g.font = font(800, 40);
    g.fillText(o.brand || '가입닷컴', L, 132);
    g.fillStyle = 'rgba(246,239,221,.66)';
    g.font = mono(600, 21);
    g.textAlign = 'right';
    g.fillText(o.modeLabel || '', Rr, 130);
    g.textAlign = 'left';

    /* 제목 */
    g.fillStyle = ink;
    g.font = font(800, 60);
    g.fillText('절대 가입 못 하는', L, 264);
    g.fillText('회원가입', L, 332);

    /* 도장 */
    if (win) {
      g.save();
      g.translate(846, 268); g.rotate(-0.16);
      g.strokeStyle = 'rgba(28,117,80,.85)'; g.lineWidth = 7;
      g.beginPath(); g.arc(0, 0, 92, 0, Math.PI * 2); g.stroke();
      g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 78, 0, Math.PI * 2); g.stroke();
      g.fillStyle = 'rgba(28,117,80,.9)';
      g.font = font(800, 52); g.textAlign = 'center';
      g.fillText('승인', 0, 6);
      g.font = font(600, 17);
      g.fillText('가입 완료', 0, 40);
      g.textAlign = 'left';
      g.restore();
    } else {
      g.save();
      g.translate(836, 272); g.rotate(-0.09);
      g.strokeStyle = 'rgba(90,96,108,.55)'; g.lineWidth = 6;
      round(g, -104, -66, 208, 132, 10); g.stroke();
      g.fillStyle = 'rgba(90,96,108,.72)';
      g.font = font(800, 46); g.textAlign = 'center';
      g.fillText(o.timedout ? '시간 초과' : '미승인', 0, 4);
      g.font = font(600, 17);
      g.fillText(o.timedout ? '다음에 다시' : '포기', 0, 36);
      g.textAlign = 'left';
      g.restore();
    }

    /* 큰 기록 */
    g.fillStyle = sub;
    g.font = font(600, 26);
    g.fillText('가입 시도', L, 470);

    g.fillStyle = ink;
    var timeStr = o.timeText || '0분 0초';
    var ts = fit(g, timeStr, 880, 800, 150);
    g.fillText(timeStr, L, 620);

    g.fillStyle = accent;
    g.font = font(800, 54);
    var stepStr = o.steps + '단계 돌파';
    var stepW = g.measureText(stepStr).width;
    g.fillText(stepStr, L, 710);
    g.fillStyle = sub;
    g.font = font(500, 27);
    g.fillText('/ ' + o.total + '단계', L + stepW + 20, 708);

    /* 진행 막대 */
    var bx = L, by = 772, bw = Rr - L, gap = 7;
    var cell = (bw - gap * (o.total - 1)) / o.total;
    for (var i = 0; i < o.total; i++) {
      g.fillStyle = i < o.steps ? accent : 'rgba(20,24,31,.10)';
      round(g, bx + i * (cell + gap), by, cell, 14, 7); g.fill();
    }

    /* 비밀번호 미리보기 */
    var boxY = 836, boxH = 168;
    g.fillStyle = '#fffdf6';
    round(g, L, boxY, Rr - L, boxH, 16); g.fill();
    g.strokeStyle = line; g.lineWidth = 2; round(g, L, boxY, Rr - L, boxH, 16); g.stroke();

    g.fillStyle = sub; g.font = font(600, 20);
    g.fillText('비밀번호', L + 26, boxY + 40);
    g.fillStyle = ink;
    var pwText = (o.pw || '').replace(/\s/g, ' ');
    if (!pwText) pwText = '(비어 있음)';
    var pwSize = 40;
    g.font = mono(700, pwSize);
    while (pwSize > 18 && g.measureText(pwText).width > (Rr - L - 52)) { pwSize -= 2; g.font = mono(700, pwSize); }
    var shown = pwText;
    if (g.measureText(shown).width > (Rr - L - 52)) {
      while (shown.length > 4 && g.measureText(shown + '…').width > (Rr - L - 52)) shown = shown.slice(0, -1);
      shown += '…';
    }
    g.fillText(shown, L + 26, boxY + 108);

    g.fillStyle = sub; g.font = font(500, 19);
    g.fillText(o.hintText || '', L + 26, boxY + 146);

    /* 아래 */
    g.strokeStyle = line; g.beginPath(); g.moveTo(L, 1140); g.lineTo(Rr, 1140); g.stroke();

    g.fillStyle = ink; g.font = font(700, 30);
    g.fillText(o.kicker || '', L, 1196);

    g.fillStyle = sub; g.font = font(500, 22);
    g.fillText(o.dateLabel || '', L, 1240);

    g.textAlign = 'right';
    g.fillStyle = accent; g.font = font(700, 24);
    g.fillText(o.url || '', Rr, 1240);
    g.textAlign = 'left';

    g.fillStyle = 'rgba(20,24,31,.28)';
    g.font = font(500, 18);
    g.fillText(o.footnote || '', L, 1290);

    return canvas;
  }

  function blob(canvas) {
    return new Promise(function (res) {
      if (canvas.toBlob) canvas.toBlob(function (b) { res(b); }, 'image/png');
      else {
        var d = canvas.toDataURL('image/png');
        res(dataURLtoBlob(d));
      }
    });
  }
  function dataURLtoBlob(d) {
    var parts = d.split(','), mime = parts[0].match(/:(.*?);/)[1];
    var bin = atob(parts[1]), n = bin.length, u = new Uint8Array(n);
    for (var i = 0; i < n; i++) u[i] = bin.charCodeAt(i);
    return new Blob([u], { type: mime });
  }

  G1.Card = { render: draw, blob: blob };
})(window.G1);
