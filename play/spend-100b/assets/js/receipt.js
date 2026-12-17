/* 결과 영수증을 PNG 로 그립니다. (canvas) */
import { koMoney, pctText } from './engine.js?v=20261217';

const INK = '#1b1712';
const DIM = '#6f6657';
const LINE = '#c9c0ae';
const RED = '#b8341f';
const GREEN = '#25694a';
const PAPER = '#fffdf6';

const MONO = '"Noto Sans Mono CJK KR", "Noto Sans Mono", "D2Coding", ui-monospace, "SFMono-Regular", Menlo, monospace';
const SANS = '"Noto Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", system-ui, sans-serif';

function font(ctx, size, weight = '400', family = MONO) {
  ctx.font = `${weight} ${size}px ${family}`;
}

function won(n) {
  const v = Math.round(n);
  return (v < 0 ? '-' : '') + Math.abs(v).toLocaleString('ko-KR');
}

function wrap(ctx, text, maxWidth) {
  const words = String(text).split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    const t = line ? line + ' ' + w : w;
    if (ctx.measureText(t).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else {
      line = t;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function dashed(ctx, x1, y, x2) {
  ctx.save();
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 2;
  ctx.setLineDash([9, 9]);
  ctx.beginPath();
  ctx.moveTo(x1, y);
  ctx.lineTo(x2, y);
  ctx.stroke();
  ctx.restore();
}

function zigzag(ctx, W, y, dir) {
  const step = 24;
  ctx.save();
  ctx.fillStyle = PAPER;
  ctx.strokeStyle = PAPER;
  ctx.lineWidth = 1;
  ctx.beginPath();
  if (dir < 0) {
    for (let x = 0; x <= W + step; x += step) {
      ctx.lineTo(x, y);
      ctx.lineTo(x + step / 2, y - 12);
    }
  } else {
    for (let x = 0; x <= W + step; x += step) {
      ctx.lineTo(x, y);
      ctx.lineTo(x + step / 2, y + 12);
    }
  }
  ctx.stroke();
  ctx.restore();
}

/* 내용만 그립니다. 마지막 y 를 돌려줍니다. */
function drawContent(c, r, opts) {
  const W = 900;
  const PAD = 64;
  const inner = W - PAD * 2;
  const maxItems = opts.maxItems || 18;

  const items = r.items.slice(0, maxItems);
  const rest = r.items.length - items.length;
  const events = r.events.filter(e => e.amount).slice(0, 6);

  c.textBaseline = 'alphabetic';
  let y = 96;

  // 헤더
  c.fillStyle = INK;
  font(c, 46, '700', SANS);
  c.fillText('0.01% 소비 영수증', PAD, y);
  y += 42;
  font(c, 22, '400', MONO);
  c.fillStyle = DIM;
  c.fillText('대한민국 · 서울', PAD, y);
  c.textAlign = 'right';
  c.fillText('SPEND-100B', W - PAD, y);
  c.textAlign = 'left';
  y += 40;

  dashed(c, PAD, y, W - PAD);
  y += 44;

  // 메타
  font(c, 21, '400', MONO);
  for (const [k, v] of [['일시', r.dateLabel || ''], ['영수증', r.receiptNo || ''], ['모드', r.modeLabel || '']]) {
    c.fillStyle = DIM; c.fillText(k, PAD, y);
    c.fillStyle = INK; c.textAlign = 'right'; c.fillText(v, W - PAD, y); c.textAlign = 'left';
    y += 38;
  }
  y += 6;
  dashed(c, PAD, y, W - PAD);
  y += 44;

  // 물건
  for (const it of items) {
    c.fillStyle = INK;
    font(c, 25, '700', MONO);
    let name = it.name;
    while (c.measureText(name).width > inner - 150 && name.length > 4) name = name.slice(0, -1);
    c.fillText(name, PAD, y);
    c.textAlign = 'right';
    c.fillText(won(it.amount), W - PAD, y);
    c.textAlign = 'left';
    y += 30;
    font(c, 19, '400', MONO);
    c.fillStyle = DIM;
    c.fillText(`${it.qty} × ${won(it.unit)}`, PAD + 6, y);
    y += 44;
  }
  if (rest > 0) {
    font(c, 20, '400', MONO);
    c.fillStyle = DIM;
    c.fillText(`외 ${rest}종 (합계에 포함)`, PAD + 6, y);
    y += 44;
  }

  y += 4;
  dashed(c, PAD, y, W - PAD);
  y += 50;

  // 합계
  const total = r.items.reduce((a, b) => a + b.amount, 0);
  const rows = [['처음 잔고', won(r.total ?? 10000000000), DIM, '400'], ['합계', won(total), INK, '700']];
  if (events.length) rows.push(['돌발 이벤트', (r.eventsNet >= 0 ? '+' : '') + won(r.eventsNet), r.eventsNet >= 0 ? GREEN : RED, '400']);
  rows.push(['남은 잔고', won(r.left), r.left === 0 ? RED : INK, '700']);
  for (const [k, v, color, weight] of rows) {
    font(c, k === '합계' ? 27 : 23, weight, MONO);
    c.fillStyle = color;
    c.fillText(k, PAD, y);
    c.textAlign = 'right';
    c.fillText(v, W - PAD, y);
    c.textAlign = 'left';
    y += k === '합계' ? 50 : 44;
  }

  if (events.length) {
    y += 6;
    font(c, 18, '400', MONO);
    for (const e of events) {
      c.fillStyle = DIM;
      c.fillText(`· ${e.title}`, PAD, y);
      c.fillStyle = e.amount >= 0 ? GREEN : RED;
      c.textAlign = 'right';
      c.fillText((e.amount > 0 ? '+' : '') + won(e.amount), W - PAD, y);
      c.textAlign = 'left';
      y += 34;
    }
  }

  y += 14;
  c.save();
  c.strokeStyle = INK;
  c.lineWidth = 3;
  c.beginPath(); c.moveTo(PAD, y); c.lineTo(W - PAD, y); c.stroke();
  c.restore();
  y += 74;

  // 등급
  font(c, 20, '400', MONO);
  c.fillStyle = DIM;
  c.fillText('등급', PAD, y);
  y += 58;
  font(c, 56, '700', SANS);
  c.fillStyle = INK;
  c.fillText(wrap(c, r.grade.title, inner)[0], PAD, y);
  y += 52;
  font(c, 22, '400', MONO);
  c.fillStyle = DIM;
  c.fillText(`소진율 ${pctText(r.ratio)}% · ${koMoney(r.spent)} 사용`, PAD, y);
  y += 46;

  // 칭호
  if (r.titles.length) {
    font(c, 20, '400', MONO);
    c.fillStyle = DIM;
    c.fillText('칭호', PAD, y);
    y += 36;
    font(c, 26, '700', SANS);
    c.fillStyle = RED;
    for (let i = 0; i < r.titles.length; i += 2) {
      c.fillText(r.titles.slice(i, i + 2).join(' · '), PAD, y);
      y += 40;
    }
    y += 14;
  }

  // 성향
  font(c, 20, '400', MONO);
  c.fillStyle = DIM;
  c.fillText('성향', PAD, y);
  font(c, 21, '400', MONO);
  c.fillStyle = INK;
  const tend = r.tendency.filter(t => t.pct > 0).map(t => `${t.label} ${t.pct}`).join(' · ') || '아직 없음';
  c.fillText(tend, PAD + 62, y);
  y += 54;

  // 한 줄 평
  font(c, 22, '400', SANS);
  c.fillStyle = '#3a342a';
  for (const line of wrap(c, `“${r.verdict}”`, inner).slice(0, 3)) {
    c.fillText(line, PAD, y);
    y += 36;
  }
  y += 34;

  // 바코드
  const bx = PAD, bw = inner, bh = 56;
  c.fillStyle = INK;
  let x = bx;
  let seed = 7;
  while (x < bx + bw - 6) {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    const w = 2 + (seed % 5);
    if ((seed >> 8) % 3 !== 0) c.fillRect(x, y, w, bh);
    x += w + 3 + ((seed >> 4) % 4);
  }
  y += bh + 26;
  font(c, 18, '400', MONO);
  c.fillStyle = DIM;
  c.fillText(`* ${r.receiptNo} *`, PAD, y);
  y += 44;

  font(c, 17, '400', MONO);
  c.fillStyle = DIM;
  c.fillText('실제 결제는 없었습니다 · 광고 수익으로 운영됩니다', PAD, y);

  return y + 30;
}

export function receiptCanvas(r, opts = {}) {
  const W = 900;
  const stage = document.createElement('canvas');
  stage.width = W;
  stage.height = 4200;
  const sc = stage.getContext('2d');
  const yEnd = drawContent(sc, r, opts);

  const H = Math.ceil(yEnd + 40);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext('2d');

  c.fillStyle = PAPER;
  c.fillRect(0, 0, W, H);
  const grad = c.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, 'rgba(255,255,255,.6)');
  grad.addColorStop(1, 'rgba(228,219,200,.3)');
  c.fillStyle = grad;
  c.fillRect(0, 0, W, H);

  c.drawImage(stage, 0, 0, W, H, 0, 0, W, H);
  zigzag(c, W, 0, +1);
  zigzag(c, W, H, -1);

  return canvas;
}

export function saveCanvas(canvas, filename) {
  return new Promise(resolve => {
    canvas.toBlob(blob => {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      resolve(blob);
    }, 'image/png');
  });
}

export async function shareCanvas(canvas, { title = '', text = '' } = {}) {
  const blob = await new Promise(res => canvas.toBlob(res, 'image/png'));
  const file = new File([blob], '0.01-영수증.png', { type: 'image/png' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    await navigator.share({ files: [file], title, text });
    return 'file';
  }
  if (navigator.share) {
    await navigator.share({ title, text });
    return 'text';
  }
  return 'none';
}
