/* 화면 조립과 입력 처리 */
import {
  START_BALANCE, createGame, buy, donateRest, dueEvent, tick, finish, result,
  tendency, formatWon, koMoney, mmss, pctText, timeLeft, unitPrice, modeOf, itemById, applyEvent, wonTitles
} from './engine.js?v=20261217';
import { CATS, ITEMS, MODES, EVENTS, TITLES, MILESTONES } from './data.js?v=20261224';
import { Sfx } from './audio.js?v=20261217';
import { receiptCanvas, saveCanvas, shareCanvas } from './receipt.js?v=20261217';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const won = n => Math.round(n).toLocaleString('ko-KR');
const fmtPct = pctText;

const el = {
  balance: $('balance'), walletKo: $('walletKo'), wallet: $('wallet'), spendBar: $('spendBar'),
  clock: $('clock'), time: $('time'), clockCap: $('clockCap'), mute: $('mute'),
  tabs: $('tabs'), grid: $('grid'), toolbar: $('toolbar'),
  qtyMinus: $('qtyMinus'), qtyPlus: $('qtyPlus'), qtyTen: $('qtyTen'), qtyView: $('qtyView'), bulkHint: $('bulkHint'),
  rail: $('rail'), railClose: $('railClose'), railDonate: $('railDonate'), railDonateAmt: $('railDonateAmt'),
  spentTotal: $('spentTotal'), spentShare: $('spentShare'), gauge: $('gauge'),
  liveList: $('liveList'), liveCount: $('liveCount'),
  eventLayer: $('eventLayer'), floatLayer: $('floatLayer'), scrim: $('scrim'),
  dock: $('dock'), dockReceipt: $('dockReceipt'), dockCount: $('dockCount'), dockDonate: $('dockDonate'),
  intro: $('intro'), modes: $('modes'), startBtn: $('startBtn'),
  result: $('result'), resGrade: $('resGrade'), resTitles: $('resTitles'), resRatio: $('resRatio'),
  resStats: $('resStats'), resVerdict: $('resVerdict'), resFine: $('resFine'), paper: $('paper'),
  resTend: $('resTend'), resTop: $('resTop'), resGoal: $('resGoal'), resSwitch: $('resSwitch'), endLink: $('endLink'),
  saveBtn: $('saveBtn'), shareBtn: $('shareBtn'), againBtn: $('againBtn')
};

const sfx = new Sfx();
const G = {
  game: null, qty: 1, cat: CATS[0].id, shown: START_BALANCE,
  raf: 0, loop: 0, lastSecond: -1, ended: false,
  result: null, mode: 'classic', lastSale: -1, lastPriceKey: '', pendingDonate: 0, donateTimer: 0,
  cardNodes: new Map(), cardCache: new Map(),
  mileNext: 0, seenTitles: new Set(), liveSig: '', clockSig: '', barSig: -1
};
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

/* ── 시작 화면 ─────────────────────────────────────── */

function paintModes() {
  el.modes.innerHTML = MODES.map(m => `
    <button class="mode ${m.id === G.mode ? 'is-on' : ''}" type="button" data-mode="${m.id}">
      <span class="m-top"><b>${m.label}</b>${m.tag ? `<i>${m.tag}</i>` : ''}</span>
      <span class="m-desc">${m.desc}</span>
    </button>`).join('');
}

el.modes.addEventListener('click', e => {
  const btn = e.target.closest('.mode');
  if (!btn) return;
  G.mode = btn.dataset.mode;
  paintModes();
  sfx.init(); sfx.tap();
});

el.startBtn.addEventListener('click', () => startGame(G.mode));

/* ── 게임 시작 ─────────────────────────────────────── */

function startGame(mode) {
  sfx.init();
  G.game = createGame({ mode, now: Date.now() });
  G.ended = false;
  G.qty = 1;
  G.cat = CATS[0].id;
  G.shown = START_BALANCE;
  G.lastSale = -1;
  G.lastPriceKey = '';
  G.lastSecond = -1;
  G.result = null;
  G.pendingDonate = 0;
  clearTimeout(G.donateTimer);
  G.mileNext = 0;
  G.seenTitles = new Set();
  G.liveSig = '';
  G.clockSig = '';
  G.barSig = -1;
  endArmed = 0;
  clearTimeout(endTimer);
  el.endLink.classList.remove('is-armed');
  el.endLink.textContent = '여기서 그만 쓰고 영수증 받기';
  el.railDonate.classList.remove('is-armed');
  el.dockDonate.classList.remove('is-armed');

  /* 이전 판의 배너 타이머가 새 판 큐를 건드리지 않게 세대를 바꿉니다. */
  bannerGen++;
  bannerBusy = false;
  bannerQueue.length = 0;
  el.eventLayer.innerHTML = '';
  el.floatLayer.innerHTML = '';
  el.intro.classList.remove('is-on');
  el.result.classList.remove('is-on');
  el.result.setAttribute('aria-hidden', 'true');
  closeSheet();

  paintTabs();
  paintGrid();
  setQty(1); /* 수량 UI도 1로 되돌립니다 (이전 판 표시가 남지 않게) */
  refresh(true);
  paintClock();

  clearInterval(G.loop);
  G.loop = setInterval(loop, 120);
}

function loop() {
  const g = G.game;
  if (!g || G.ended) return;
  const now = Date.now();

  const rec = dueEvent(g, now);
  if (rec) {
    showBanner(rec);
    sfx.event(rec.tone);
    refresh();
    if (g.ended) { endGame(g.endReason || 'zero'); return; }
    celebrate(); /* 추징으로 마일스톤을 넘을 수도 있습니다 */
  }

  const sale = activeSale(now);
  const priceKey = sale + '|' + activeTax(now);
  if (priceKey !== G.lastPriceKey) {
    G.lastSale = sale;
    G.lastPriceKey = priceKey;
    g.effects = g.effects.filter(e => e.until > now); /* 만료 효과는 쌓아 두지 않습니다 */
    paintCardPrices();
  }

  if (tick(g, now) === 'time') { endGame('time'); return; }

  paintClock();

  const left = timeLeft(g, now);
  if (left !== null && left <= 10000) {
    const sec = Math.ceil(left / 1000);
    if (sec !== G.lastSecond) { G.lastSecond = sec; if (sec > 0) sfx.tick(); }
  }
}

function activeSale(now) {
  let pct = 0;
  for (const e of G.game.effects) if (e.kind === 'sale' && e.until > now) pct = Math.max(pct, e.pct);
  return pct;
}
function activeTax(now) {
  let pct = 0;
  for (const e of G.game.effects) if (e.kind === 'tax' && e.until > now) pct = Math.max(pct, e.pct);
  return pct;
}

/* ── 탭 · 카드 ─────────────────────────────────────── */

function paintTabs() {
  const counts = {};
  for (const it of ITEMS) counts[it.cat] = (counts[it.cat] || 0) + 1;
  const tabs = CATS.map(c => ({ id: c.id, label: c.label, n: counts[c.id] }) );
  tabs.push({ id: 'all', label: '전체', n: ITEMS.length });
  el.tabs.innerHTML = tabs.map(t => `
    <button class="tab ${t.id === G.cat ? 'is-on' : ''}" type="button" role="tab"
      aria-selected="${t.id === G.cat}" data-cat="${t.id}">
      ${t.label}<b>${t.n}</b>
    </button>`).join('');
}

el.tabs.addEventListener('click', e => {
  const btn = e.target.closest('.tab');
  if (!btn || btn.dataset.cat === G.cat) return;
  G.cat = btn.dataset.cat;
  paintTabs();
  paintGrid();
  sfx.init(); sfx.tap();
  const top = el.toolbar.getBoundingClientRect().bottom + window.scrollY - 4;
  if (window.scrollY > top - 40) window.scrollTo({ top: Math.max(0, top - el.toolbar.offsetHeight - 8), behavior: 'smooth' });
});

function cardNode(it) {
  /* 카드는 물건당 하나만 만들어 탭을 오갈 때 재사용합니다. */
  let node = G.cardCache.get(it.id);
  if (node) return node;
  node = document.createElement('button');
  node.type = 'button';
  node.className = 'card';
  node.dataset.id = it.id;
  node.innerHTML = `
    <span class="card-ico"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-${it.icon}"></use></svg></span>
    <span class="card-body">
      <span class="card-name">${esc(it.name)}</span>
      <span class="card-desc">${esc(it.desc)}</span>
    </span>
    <span class="card-foot">
      <span class="card-price"><b>${formatWon(it.price)}</b></span>
      <span class="card-buy">사기</span>
    </span>`;
  node.__price = node.querySelector('.card-price');
  node.__buy = node.querySelector('.card-buy');
  node.__sig = '';
  G.cardCache.set(it.id, node);
  return node;
}

function paintGrid() {
  const items = G.cat === 'all' ? ITEMS : ITEMS.filter(i => i.cat === G.cat);
  const frag = document.createDocumentFragment();
  G.cardNodes.clear();
  for (const it of items) {
    const n = cardNode(it);
    G.cardNodes.set(it.id, n);
    frag.appendChild(n);
  }
  el.grid.innerHTML = '';
  el.grid.appendChild(frag);
  paintCardPrices();
}

function paintCardPrices() {
  const g = G.game;
  if (!g) return;
  const now = Date.now();
  for (const [id, node] of G.cardNodes) {
    const it = itemById(id);
    const unit = unitPrice(g, it, now);
    const poor = unit * G.qty > g.balance;
    /* 단가·수량·잔액부족이 그대로면 DOM을 건드리지 않습니다.
       빠른 연속 구매 때 카드 전체를 다시 그리는 비용이 사라집니다. */
    const sig = unit + '|' + G.qty + '|' + (poor ? 1 : 0);
    if (node.__sig === sig) continue;
    node.__sig = sig;
    const base = it.price;
    node.__price.innerHTML = unit !== base
      ? `<s>${formatWon(base)}</s><b class="${unit > base ? 'is-taxed' : ''}">${formatWon(unit)}</b>`
      : `<b>${formatWon(unit)}</b>`;
    node.classList.toggle('is-poor', poor);
    node.__buy.textContent = poor ? '잔액 부족' : (G.qty > 1 ? `사기 ×${G.qty}` : '사기');
    node.setAttribute('aria-label', `${it.name} ${formatWon(unit)}${G.qty > 1 ? ' × ' + G.qty : ''} 구매`);
  }
}

el.grid.addEventListener('click', e => {
  const node = e.target.closest('.card');
  if (!node || !G.game || G.ended) return;
  const it = itemById(node.dataset.id);
  if (!it) return;
  doBuy(it, node);
});

function doBuy(it, node) {
  const now = Date.now();
  const r = buy(G.game, it, G.qty, now);
  if (r.ok) {
    sfx.init();
    sfx.buy(r.cost);
    burst(node);
    floatText(`-${formatWon(r.cost)}`, node, 'is-out');
    node.classList.remove('is-hit');
    void node.offsetWidth;
    node.classList.add('is-hit');
    refresh();
    if (G.game.ended) endGame('zero');
    else celebrate();
  } else if (r.reason === 'poor') {
    sfx.init();
    sfx.poor();
    floatText(`₩${won(r.need)} 부족`, node, 'is-poor');
    node.classList.remove('is-shake');
    void node.offsetWidth;
    node.classList.add('is-shake');
  }
}

/* ── 수량 ──────────────────────────────────────────── */

function setQty(q) {
  G.qty = Math.max(1, Math.min(9999, q));
  el.qtyView.textContent = G.qty.toLocaleString('ko-KR');
  el.qtyTen.classList.toggle('is-on', G.qty >= 10);
  el.qtyTen.textContent = G.qty >= 1000 ? '×1' : '×10';
  el.bulkHint.textContent = G.qty === 1 ? '한 번에 1개' : `한 번에 ${G.qty.toLocaleString('ko-KR')}개`;
  paintCardPrices();
}

el.qtyMinus.addEventListener('click', () => { sfx.init(); sfx.tap(); setQty(G.qty - 1); });
el.qtyPlus.addEventListener('click', () => { sfx.init(); sfx.tap(); setQty(G.qty + 1); });
el.qtyTen.addEventListener('click', () => { sfx.init(); sfx.tap(); setQty(G.qty >= 1000 ? 1 : Math.max(10, G.qty * 10)); });

/* ── 잔고 · 성향 · 영수증 패널 ─────────────────────── */

/* 자릿수 롤링 카운터 — 각 숫자가 제자리에서 돌아갑니다. */
function buildOdometer(node, chars) {
  node.innerHTML = '';
  const cur = document.createElement('span');
  cur.className = 'cur';
  cur.textContent = '₩';
  node.appendChild(cur);
  const cols = [];
  for (const ch of chars) {
    if (/[0-9]/.test(ch)) {
      const od = document.createElement('span');
      od.className = 'od';
      const strip = document.createElement('i');
      for (let d = 0; d < 10; d++) {
        const b = document.createElement('b');
        b.textContent = String(d);
        strip.appendChild(b);
      }
      od.appendChild(strip);
      node.appendChild(od);
      strip.style.transform = `translateY(-${Number(ch)}em)`;
      cols.push({ el: strip, digit: Number(ch) });
    } else {
      const sep = document.createElement('span');
      sep.className = 'sep';
      sep.textContent = ch;
      node.appendChild(sep);
    }
  }
  node.__cols = cols;
  node.__shape = chars;
  node.dataset.value = '₩' + chars;
}

function paintOdometer(node, value) {
  const rounded = Math.round(value);
  if (node.__value === rounded) return; /* 애니메이션 프레임마다 같은 값을 다시 쓰지 않습니다 */
  node.__value = rounded;
  const chars = rounded.toLocaleString('ko-KR');
  node.dataset.value = '₩' + chars;
  node.setAttribute('aria-label', '남은 잔고 ' + formatWon(value));
  if (!node.__shape || node.__shape !== chars) buildOdometer(node, chars);
  let k = 0;
  for (const ch of chars) {
    if (!/[0-9]/.test(ch)) continue;
    const col = node.__cols[k++];
    const d = Number(ch);
    if (col.digit !== d) {
      col.digit = d;
      col.el.style.transform = `translateY(-${d}em)`;
    }
  }
}

function paintWallet(instant) {
  const g = G.game;
  if (!g) return;
  const target = g.balance;
  const dir = target < G.shown - 0.5 ? 'is-down' : target > G.shown + 0.5 ? 'is-up' : '';
  cancelAnimationFrame(G.raf);
  if (instant) {
    G.shown = target;
    paintOdometer(el.balance, target);
  } else {
    const from = G.shown;
    const t0 = performance.now();
    const dur = 520;
    const step = t => {
      const k = Math.min(1, (t - t0) / dur);
      const e = 1 - Math.pow(1 - k, 3);
      G.shown = from + (target - from) * e;
      paintOdometer(el.balance, G.shown);
      if (k < 1) G.raf = requestAnimationFrame(step);
      else { G.shown = target; paintOdometer(el.balance, target); }
    };
    G.raf = requestAnimationFrame(step);
  }
  el.walletKo.textContent = koMoney(target);
  const barPct = Math.round(Math.min(100, (g.spent / g.total) * 100) * 10) / 10;
  if (barPct !== G.barSig) { G.barSig = barPct; el.spendBar.style.width = barPct + '%'; }
  el.wallet.classList.remove('is-down', 'is-up');
  if (dir) {
    void el.wallet.offsetWidth;
    el.wallet.classList.add(dir);
  }
}

function paintSpent() {
  const g = G.game;
  if (!g) return;
  el.spentTotal.textContent = formatWon(g.spent);
  el.spentShare.textContent = `${fmtPct(g.spent / g.total)}% 소진`;
  el.spentShare.classList.toggle('is-live', g.spent > 0);
  el.railDonateAmt.textContent = formatWon(g.balance);
  el.railDonate.classList.toggle('is-armed', !!G.pendingDonate);
}

let gaugeRows = null;
function paintGauge() {
  const g = G.game;
  if (!g) return;
  const t = tendency(g);
  if (!gaugeRows) {
    el.gauge.innerHTML = t.map(x => `
    <div class="g-row">
      <span class="g-label">${x.label}</span>
      <span class="g-bar"><i style="width:0%"></i></span>
      <b class="g-pct">0</b>
    </div>`).join('');
    gaugeRows = [...el.gauge.children].map(row => ({
      row, bar: row.querySelector('.g-bar i'), pct: row.querySelector('.g-pct'), shown: -1
    }));
  }
  const max = Math.max(...t.map(x => x.pct));
  t.forEach((x, i) => {
    const r = gaugeRows[i];
    r.row.classList.toggle('is-top', x.pct === max && max > 0);
    if (r.shown === x.pct) return; /* 값이 그대로면 다시 그리지 않습니다 (막대 애니메이션도 유지) */
    r.shown = x.pct;
    r.bar.style.width = x.pct + '%';
    r.pct.textContent = x.pct;
  });
}

function paintLive() {
  const g = G.game;
  if (!g) return;
  const last = g.log[g.log.length - 1];
  const sig = g.log.length + '|' + (last ? last.at + ':' + last.amount : '');
  if (sig === G.liveSig) return; /* 구매가 없으면 목록을 다시 만들지 않습니다 */
  G.liveSig = sig;
  el.liveCount.textContent = `${g.log.length}건`;
  el.dockCount.textContent = g.log.length;
  const log = g.log.slice(-8).reverse();
  el.liveList.innerHTML = log.length
    ? log.map(r => `
      <li class="live-item">
        <span class="l-name">${esc(r.name)}${r.qty > 1 ? `<em>×${r.qty.toLocaleString('ko-KR')}</em>` : ''}</span>
        <span class="l-amt">${formatWon(r.amount)}</span>
      </li>`).join('')
    : `<li class="live-empty">아직 아무것도 사지 않았습니다.<br>카드를 누르면 바로 사집니다.</li>`;
}

function paintClock() {
  const g = G.game;
  if (!g) { el.time.textContent = '05:00'; return; }
  const left = timeLeft(g, Date.now());
  const text = left === null ? '∞' : mmss(left);
  const urgent = left !== null && left <= 15000;
  const sig = text + '|' + (urgent ? 1 : 0);
  if (sig === G.clockSig) return; /* 120ms 루프에서 초가 바뀔 때만 씁니다 */
  G.clockSig = sig;
  el.time.textContent = text;
  el.clockCap.textContent = left === null ? '여유 모드' : '남은 시간';
  el.clock.classList.toggle('is-urgent', urgent);
}

function refresh(instant) {
  paintWallet(!!instant);
  paintSpent();
  paintGauge();
  paintLive();
  paintCardPrices();
}

/* ── 돌발 이벤트 배너 ──────────────────────────────── */

const bannerQueue = [];
let bannerBusy = false;
let bannerGen = 0;

/* prio 1 = 돌발 이벤트(세일 타이밍이 중요해 축하 배너보다 먼저), 0 = 마일스톤·칭호 축하 */
function showBanner(rec, prio = 1) {
  if (prio === 0 && bannerQueue.filter(q => q.prio === 0).length >= 2) return;
  bannerQueue.push({ rec, prio });
  if (!bannerBusy) nextBanner();
}

function nextBanner() {
  let idx = bannerQueue.findIndex(q => q.prio === 1);
  if (idx < 0) idx = 0;
  const item = bannerQueue.splice(idx, 1)[0];
  if (!item) { bannerBusy = false; return; }
  const rec = item.rec;
  bannerBusy = true;
  const gen = bannerGen;
  const node = document.createElement('div');
  node.className = `banner tone-${rec.tone}${rec.badge ? ' is-celebrate' : ''}`;
  const amount = rec.badge
    ? `<b class="b-amt up">${esc(rec.badge)}</b>`
    : rec.amount
      ? `<b class="b-amt ${rec.amount > 0 ? 'up' : 'down'}">${rec.amount > 0 ? '+' : ''}${formatWon(rec.amount)}</b>`
      : (rec.pct ? `<b class="b-amt ${rec.kind === 'sale' ? 'up' : 'down'}">${rec.pct}% ${rec.kind === 'sale' ? '할인' : '할증'}</b>` : '');
  node.innerHTML = `
    <span class="b-dot"></span>
    <div class="b-body"><b class="b-title">${esc(rec.title)}</b><span class="b-text">${esc(rec.body)}</span></div>
    ${amount}`;
  el.eventLayer.appendChild(node);
  requestAnimationFrame(() => node.classList.add('is-in'));
  let dead = false;
  const kill = () => {
    if (dead) return;
    dead = true;
    node.classList.remove('is-in');
    setTimeout(() => {
      node.remove();
      if (gen === bannerGen) nextBanner(); /* 새 판이 시작됐으면 큐를 건드리지 않습니다 */
    }, 260);
  };
  const timer = setTimeout(kill, rec.dur || 3600);
  node.addEventListener('click', () => { clearTimeout(timer); kill(); });
}

/* ── 마일스톤 · 칭호 축하 ─────────────────────────────
   소진율이 선을 넘거나 칭호 조건을 처음 만족하면 그 자리에서 알립니다.
   한 번에 여러 선을 넘으면 가장 높은 것만 축하합니다. */
function celebrate() {
  const g = G.game;
  if (!g || G.ended || g.ended) return;
  const ratio = g.total ? g.spent / g.total : 0;
  let crossed = null;
  while (G.mileNext < MILESTONES.length && ratio >= MILESTONES[G.mileNext].at) {
    crossed = MILESTONES[G.mileNext];
    G.mileNext++;
  }
  if (crossed) {
    showBanner({
      tone: 'hot', title: crossed.title, body: crossed.body,
      badge: `${Math.round(crossed.at * 100)}%`, dur: 2600
    }, 0);
    sfx.milestone(G.mileNext);
    if (navigator.vibrate) navigator.vibrate(G.mileNext >= 3 ? [30, 40, 30] : 25);
  }
  for (const t of wonTitles(g)) {
    if (G.seenTitles.has(t.id)) continue;
    G.seenTitles.add(t.id);
    showBanner({
      tone: 'good', title: `칭호 획득 · ${t.label}`, body: t.hint, badge: '칭호', dur: 2800
    }, 0);
    sfx.title();
  }
}

/* ── 떠오르는 금액 · 골드 버스트 ──────────────────── */

function burst(node) {
  if (!node || reducedMotion.matches) return;
  if (el.floatLayer.childElementCount > 24) return; /* 연타 때 노드가 쌓이지 않게 */
  const r = node.getBoundingClientRect();
  const wrap = document.createElement('div');
  wrap.className = 'burst';
  wrap.style.left = `${Math.round(r.left + r.width / 2)}px`;
  wrap.style.top = `${Math.round(r.top + r.height / 2)}px`;
  wrap.appendChild(document.createElement('b'));
  for (let i = 0; i < 9; i++) {
    const a = (Math.PI * 2 * i) / 9 + Math.random() * .3;
    const dist = 26 + Math.random() * 26;
    const dot = document.createElement('i');
    dot.style.setProperty('--bx', `${Math.cos(a) * dist}px`);
    dot.style.setProperty('--by', `${Math.sin(a) * dist}px`);
    wrap.appendChild(dot);
  }
  el.floatLayer.appendChild(wrap);
  setTimeout(() => wrap.remove(), 720);
}

function floatText(text, node, cls) {
  while (el.floatLayer.childElementCount > 30) el.floatLayer.firstElementChild.remove();
  const r = node.getBoundingClientRect();
  const d = document.createElement('span');
  d.className = `float ${cls || ''}`;
  d.textContent = text;
  d.style.left = `${Math.round(r.left + r.width / 2)}px`;
  d.style.top = `${Math.round(r.top + r.height / 2)}px`;
  el.floatLayer.appendChild(d);
  setTimeout(() => d.remove(), 900);
}

/* ── 전액 기부 ─────────────────────────────────────── */
function donate(btn) {
  const g = G.game;
  if (!g || G.ended) return;
  const now = Date.now();
  if (now > G.pendingDonate) {
    G.pendingDonate = now + 3200;
    clearTimeout(G.donateTimer);
    G.donateTimer = setTimeout(() => {
      G.pendingDonate = 0;
      el.railDonate.classList.remove('is-armed');
      el.dockDonate.classList.remove('is-armed');
      paintSpent();
    }, 3200);
    paintSpent();
    el.railDonate.classList.add('is-armed');
    el.dockDonate.classList.add('is-armed');
    floatText(`${formatWon(g.balance)} 기부하기`, btn || el.railDonate, 'is-poor');
    sfx.init(); sfx.tap();
    return;
  }
  G.pendingDonate = 0;
  clearTimeout(G.donateTimer);
  const r = donateRest(g, now);
  el.railDonate.classList.remove('is-armed');
  el.dockDonate.classList.remove('is-armed');
  if (r.ok) {
    sfx.buy(50000000);
    refresh();
    endGame('zero');
  } else if (g.ended) {
    endGame(g.endReason || 'time'); /* 기부 직전에 시간이 끝난 경우 */
  }
}

el.railDonate.addEventListener('click', e => donate(e.currentTarget));
el.dockDonate.addEventListener('click', e => donate(e.currentTarget));

/* ── 기록 저장 ─────────────────────────────────────────
   영수증은 어차피 이 브라우저에만 남는다. 최고 소진율과 모은 칭호를 남겨
   다음 판에 목표를 준다. */
const REC_KEY = 'spend100b.rec.v1';

function readRec() {
  try {
    const raw = localStorage.getItem(REC_KEY);
    const r = raw ? JSON.parse(raw) : null;
    if (!r || typeof r !== 'object') return { plays: 0, best: null, titles: [] };
    return {
      plays: Number(r.plays) || 0,
      best: r.best && typeof r.best.ratio === 'number' ? r.best : null,
      titles: Array.isArray(r.titles) ? [...new Set(r.titles.map(t => { const hit = TITLES.find(x => x.id === t || x.label === t); return hit ? hit.id : null; }).filter(Boolean))] : []
    };
  } catch (e) {
    return { plays: 0, best: null, titles: [] };
  }
}

function writeRec(rec) {
  try { localStorage.setItem(REC_KEY, JSON.stringify(rec)); } catch (e) { /* 저장 불가 */ }
  return rec;
}

/* ── 결과 ──────────────────────────────────────────── */

function endGame(reason) {
  if (G.ended || !G.game) return;
  G.ended = true;
  clearInterval(G.loop);
  finish(G.game, reason, Date.now());
  const r = result(G.game, Date.now());
  r.modeLabel = modeOf(G.game).label;
  r.dateLabel = dateLabel(new Date(r.at));
  G.result = r;

  el.resGrade.textContent = r.grade.title;
  el.resTitles.textContent = r.titles.join(' · ');
  el.resTitles.style.display = r.titles.length ? '' : 'none';
  el.resRatio.textContent = `${fmtPct(r.ratio)}%`;
  el.resStats.innerHTML = [
    ['쓴 돈', formatWon(r.spent)],
    ['남은 잔고', formatWon(r.left)],
    ['산 물건', `${r.buys.toLocaleString('ko-KR')}개`],
    ['걸린 시간', `${r.elapsed}초`],
    ['초당 지출', `${koMoney(r.perSecond)}`]
  ].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
  el.resVerdict.textContent = `“${r.verdict}”`;

  /* 이번 판을 기록에 얹고, 아직 못 모은 칭호를 다음 목표로 보여 준다. */
  const rec = readRec();
  const before = new Set(rec.titles);
  const added = (r.titleIds || []).filter(t => !before.has(t));
  rec.plays += 1;
  (r.titleIds || []).forEach(id => { if (!rec.titles.includes(id)) rec.titles.push(id); });
  if (added.length && el.resTitles.style.display !== 'none') {
    el.resTitles.textContent += ` · 새 칭호 ${added.length}`;
  } else if (added.length) {
    el.resTitles.textContent = `새 칭호 ${added.length}`;
    el.resTitles.style.display = '';
  }
  const isBest = !rec.best || r.ratio > rec.best.ratio + 1e-9;
  if (isBest) rec.best = { ratio: r.ratio, grade: r.grade.title, mode: r.modeLabel, at: r.at };
  writeRec(rec);
  r.rec = rec;
  r.addedTitles = added;
  r.isBest = isBest;
  renderGoal(rec, r);
  el.resTend.innerHTML = r.tendency.map(x => `
    <div class="g-row ${x.pct === Math.max(...r.tendency.map(t => t.pct)) && x.pct > 0 ? 'is-top' : ''}">
      <span class="g-label">${x.label}</span>
      <span class="g-bar"><i style="width:${x.pct}%"></i></span>
      <b class="g-pct">${x.pct}</b>
    </div>`).join('');
  const big = r.topByAmount;
  const many = r.topByQty;
  el.resTop.innerHTML = [
    big ? `최고가 지출 · <b>${esc(big.name)}</b> <i class="amt">${formatWon(big.amount)}</i>` : '',
    many && many.qty > 1 ? `가장 많이 산 것 · <b>${esc(many.name)}</b> <i class="amt">${many.qty.toLocaleString('ko-KR')}개</i>` : ''
  ].filter(Boolean).map(line => `<span>${line}</span>`).join('');
  el.resFine.textContent = `영수증 ${r.receiptNo} · ${r.modeLabel} · 실제 결제는 없었습니다`;
  el.paper.innerHTML = paperHTML(r);
  printReceipt();

  el.result.classList.add('is-on');
  el.result.setAttribute('aria-hidden', 'false');
  el.result.scrollTop = 0;

  sfx.fanfare(r.left === 0);
  setTimeout(() => { if (G.ended && G.result === r) sfx.print(); }, 380);
}

/** 결과 아래 — 최고 기록과 아직 못 받은 칭호(다음 판의 목표). */
function renderGoal(rec, r) {
  const box = $('resGoal');
  if (!box) return;
  const got = rec.titles.length;
  const left = TITLES.filter(t => !rec.titles.includes(t.id));
  const bestLine = r.isBest
    ? (rec.plays > 1 ? '이번 판이 최고 기록입니다.' : '첫 기록입니다.')
    : `최고 ${fmtPct(rec.best.ratio)}% · ${esc(rec.best.grade)}`;
  const goals = left.slice(0, 3).map(t => `
    <li><b>${esc(t.label)}</b><span>${esc(t.hint)}</span></li>`).join('');
  box.innerHTML = `
    <div class="goal-head">
      <span class="goal-best">${r.isBest ? '★ ' : ''}${bestLine}</span>
      <span class="goal-count">칭호 <b>${got}</b>/${TITLES.length}</span>
    </div>
    <div class="goal-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${TITLES.length}" aria-valuenow="${got}" aria-label="칭호 수집">
      <i style="width:${Math.round((got / TITLES.length) * 100)}%"></i>
    </div>
    ${left.length ? `<p class="goal-label">${rec.plays > 1 ? '아직 못 받은 칭호' : '노려볼 만한 칭호'}</p>
    <ul class="goal-list">${goals}</ul>` : '<p class="goal-label">칭호를 모두 모았습니다. 이제 시간을 줄여 보세요.</p>'}`;
  box.hidden = false;
}

function printReceipt() {
  const pr = el.paper.parentElement;
  if (!pr) return;
  pr.classList.remove('is-printing');
  void pr.offsetWidth;
  pr.classList.add('is-printing');
}

function dateLabel(d) {
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}. ${p(d.getMonth() + 1)}. ${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function paperHTML(r) {
  const shown = r.items.slice(0, 16);
  const restN = r.items.length - shown.length;
  let items = shown.map(it => `
    <li class="p-item">
      <div class="p-name">${esc(it.name)}${it.qty > 1 ? `<span class="p-x">×${it.qty.toLocaleString('ko-KR')}</span>` : ''}</div>
      <div class="p-line"><span>${it.qty > 1 ? `${it.qty.toLocaleString('ko-KR')} × ${won(it.unit)}` : ''}</span><b>${won(it.amount)}</b></div>
    </li>`).join('');
  if (restN > 0) items += `<li class="p-more">외 ${restN}종 (합계에 포함)</li>`;

  const moneyEvents = r.events.filter(e => e.amount);
  const events = moneyEvents.length ? `
    <div class="p-sec">
      <div class="p-sub">돌발 이벤트 ${moneyEvents.length}건</div>
      ${moneyEvents.map(e => `
        <div class="p-row"><span>${esc(e.title)}</span><b class="${e.amount >= 0 ? 'up' : 'down'}">${e.amount > 0 ? '+' : ''}${won(e.amount)}</b></div>`).join('')}
    </div>` : '';

  const total = r.items.reduce((a, b) => a + b.amount, 0);
  const bars = Array.from({ length: 46 }, (_, i) => (i * 7 + 3) % 5 === 0 ? 1 : (i * 3) % 4 === 0 ? 3 : 2);
  const barcode = `<div class="p-barcode">${bars.map(w => `<i style="width:${w}px"></i>`).join('')}</div>`;

  return `
    <header class="p-head">
      <h3>0.01% 소비 영수증</h3>
      <div class="p-head-row"><span>대한민국 · 서울</span><span>SPEND-100B</span></div>
    </header>
    <div class="p-meta">
      <div class="p-row"><span>일시</span><b>${r.dateLabel}</b></div>
      <div class="p-row"><span>영수증</span><b>${r.receiptNo}</b></div>
      <div class="p-row"><span>모드</span><b>${esc(r.modeLabel)}</b></div>
    </div>
    <ul class="p-items">${items || '<li class="p-empty">아무것도 사지 않았습니다.</li>'}</ul>
    ${events}
    <div class="p-total">
      <div class="p-row"><span>총 가용액</span><b>${won(r.total ?? 10000000000)}</b></div>
      <div class="p-row big"><span>합계</span><b>${won(total)}</b></div>
      ${moneyEvents.length ? `<div class="p-row"><span>돌발 이벤트</span><b class="${r.eventsNet >= 0 ? 'up' : 'down'}">${r.eventsNet > 0 ? '+' : ''}${won(r.eventsNet)}</b></div>` : ''}
      <div class="p-row big"><span>남은 잔고</span><b class="${r.left === 0 ? 'down' : ''}">${won(r.left)}</b></div>
    </div>
    <div class="p-grade">
      <span class="p-sub">등급</span>
      <strong>${esc(r.grade.title)}</strong>
      <span class="p-ratio">소진율 ${fmtPct(r.ratio)}% · ${esc(r.grade.sub)}</span>
    </div>
    ${r.titles.length ? `<div class="p-titles"><span class="p-sub">칭호</span><b>${r.titles.map(esc).join(' · ')}</b></div>` : ''}
    <div class="p-tend">
      <span class="p-sub">성향</span>
      ${r.tendency.filter(t => t.pct > 0).map(t => `<div class="p-tend-row"><span>${t.label}</span><span class="p-tend-bar"><i style="width:${t.pct}%"></i></span><b>${t.pct}</b></div>`).join('') || '<div class="p-row"><span>아직 없음</span><b>0</b></div>'}
    </div>
    <p class="p-verdict">“${esc(r.verdict)}”</p>
    ${barcode}
    <div class="p-no">* ${r.receiptNo} *</div>
    <p class="p-foot">실제 결제는 없었습니다 · 광고 수익으로 운영됩니다</p>`;
}

function resultCanvas() {
  const r = G.result;
  return receiptCanvas(r, { maxItems: 16 });
}

el.saveBtn.addEventListener('click', async () => {
  if (!G.result) return;
  try {
    const canvas = resultCanvas();
    await saveCanvas(canvas, `0.01%-영수증-${G.result.receiptNo}.png`);
    el.saveBtn.textContent = '저장했습니다';
  } catch (e) {
    el.saveBtn.textContent = '저장 실패';
  }
  setTimeout(() => { el.saveBtn.textContent = '영수증 PNG 저장'; }, 2000);
});

el.shareBtn.addEventListener('click', async () => {
  if (!G.result) return;
  const r = G.result;
  const text = `나는 ${formatWon(r.spent)}을 썼습니다 · ${r.grade.title} · ${r.titles.join(' · ')}\n“${r.verdict}”\nhttps://tlschs10038.github.io/play/spend-100b/`;
  try {
    if (navigator.share) {
      const how = await shareCanvas(resultCanvas(), { title: '100억을 5분 안에 써라', text });
      if (how === 'none') throw new Error('none');
    } else {
      await navigator.clipboard.writeText(text);
      el.shareBtn.textContent = '결과를 복사했습니다';
      setTimeout(() => { el.shareBtn.textContent = '공유하기'; }, 2000);
    }
  } catch (e) {
    if (e && e.name === 'AbortError') return;
    try {
      await navigator.clipboard.writeText(text);
      el.shareBtn.textContent = '결과를 복사했습니다';
      setTimeout(() => { el.shareBtn.textContent = '공유하기'; }, 2000);
    } catch (e2) { /* 복사도 안 되면 조용히 */ }
  }
});

el.againBtn.addEventListener('click', () => startGame(G.mode));

el.resSwitch.addEventListener('click', () => {
  el.result.classList.remove('is-on');
  el.result.setAttribute('aria-hidden', 'true');
  el.intro.classList.add('is-on');
  paintModes();
  paintIntroRecord(); /* 방금 판 기록까지 반영 */
});

let endArmed = 0;
let endTimer = 0;
el.endLink.addEventListener('click', () => {
  if (!G.game || G.ended) return;
  const now = Date.now();
  if (now > endArmed) {
    endArmed = now + 3200;
    clearTimeout(endTimer);
    endTimer = setTimeout(() => {
      if (Date.now() >= endArmed && !G.ended) {
        el.endLink.classList.remove('is-armed');
        el.endLink.textContent = '여기서 그만 쓰고 영수증 받기';
      }
    }, 3250);
    el.endLink.classList.add('is-armed');
    el.endLink.textContent = '정말 끝낼까요? 영수증이 바로 나옵니다';
    sfx.init(); sfx.tap();
    return;
  }
  endArmed = 0;
  el.endLink.classList.remove('is-armed');
  el.endLink.textContent = '여기서 그만 쓰고 영수증 받기';
  endGame('manual');
});

/* ── 영수증 시트 (모바일) ───────────────────────────── */

function openSheet() {
  el.rail.classList.add('is-open');
  el.scrim.classList.add('is-on');
}
function closeSheet() {
  el.rail.classList.remove('is-open');
  el.scrim.classList.remove('is-on');
}
el.dockReceipt.addEventListener('click', () => { el.rail.classList.contains('is-open') ? closeSheet() : openSheet(); });
el.scrim.addEventListener('click', closeSheet);
el.railClose.addEventListener('click', closeSheet);
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });

/* ── 소리 ──────────────────────────────────────────── */

function paintMute() {
  el.mute.classList.toggle('is-muted', sfx.muted);
  el.mute.setAttribute('aria-pressed', String(sfx.muted));
  el.mute.setAttribute('aria-label', sfx.muted ? '소리 켜기' : '소리 끄기');
}
el.mute.addEventListener('click', () => { sfx.setMuted(!sfx.muted); sfx.init(); paintMute(); if (!sfx.muted) sfx.tap(); });
document.addEventListener('pointerdown', () => sfx.init(), { once: true });

/* ── 레이아웃 ──────────────────────────────────────── */

const topBar = document.querySelector('.top');
function measure() {
  document.documentElement.style.setProperty('--hdr', `${topBar.offsetHeight}px`);
}
let measureRaf = 0;
window.addEventListener('resize', () => {
  if (measureRaf) return;
  measureRaf = requestAnimationFrame(() => { measureRaf = 0; measure(); });
});

/* ── 디버그 훅 (자동 테스트용) ─────────────────────── */

window.__spend100b = {
  get state() { return G.game; },
  get result() { return G.result; },
  start: mode => startGame(mode || 'sprint'),
  buy: (id, qty = 1) => {
    const it = itemById(id);
    if (!it || !G.game) return null;
    const r = buy(G.game, it, qty, Date.now());
    refresh();
    if (G.game.ended) endGame('zero');
    else celebrate();
    return r;
  },
  fire: id => {
    const ev = EVENTS.find(e => e.id === id);
    if (!ev || !G.game) return null;
    const rec = applyEvent(G.game, ev, Date.now());
    showBanner(rec);
    sfx.event(rec.tone);
    refresh();
    if (G.game.ended) endGame('zero');
    else celebrate();
    return rec;
  },
  end: reason => endGame(reason || 'manual'),
  setBalance: v => { if (G.game) { G.game.balance = v; refresh(true); } }
};

/* ── 부팅 ──────────────────────────────────────────── */

measure();
paintModes();
paintMute();
setQty(1);
$('itemCount').textContent = ITEMS.length;
$('metaItems').textContent = ITEMS.length;
$('metaEvents').textContent = EVENTS.length;
$('metaTitles').textContent = TITLES.length;
$('taste').innerHTML = ['bungeoppang', 'chicken', 'seongsu', 'subwayads'].map(id => {
  const it = itemById(id);
  return `<span class="taste-chip"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-${it.icon}"></use></svg>${it.name}<b>${formatWon(it.price)}</b></span>`;
}).join('');
paintOdometer(el.balance, START_BALANCE);
el.walletKo.textContent = koMoney(START_BALANCE);
paintGaugeInit();
paintIntroRecord();

/** 다시 온 사람에게는 지난 기록을 먼저 보여 준다 — 이어서 할 이유가 된다. */
function paintIntroRecord() {
  const rec = readRec();
  const line = $('introRecord');
  if (!line) return;
  if (!rec.plays) { line.hidden = true; return; }
  const best = rec.best ? `${fmtPct(rec.best.ratio)}%` : '—';
  line.hidden = false;
  line.innerHTML = `<b>${rec.plays}</b>판째 · 최고 소진 <b>${best}</b> · 칭호 <b>${rec.titles.length}</b>/${TITLES.length}`;
}

function paintGaugeInit() {
  const t = tendency(createGame({ mode: 'classic' }));
  el.gauge.innerHTML = t.map(x => `
    <div class="g-row"><span class="g-label">${x.label}</span><span class="g-bar"><i style="width:0%"></i></span><b class="g-pct">0</b></div>`).join('');
  gaugeRows = [...el.gauge.children].map(row => ({
    row, bar: row.querySelector('.g-bar i'), pct: row.querySelector('.g-pct'), shown: 0
  }));
}
