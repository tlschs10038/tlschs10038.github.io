/* 100억을 5분 안에 써라 — 게임 엔진
 * DOM 을 모르는 순수 로직만 둡니다. Node 테스트에서 그대로 import 합니다.
 */
import { ITEMS, ITEM_BY_ID, EVENTS, MODES, GRADES, TITLES, TENDENCY, VERDICTS } from './data.js?v=20261217';

export const START_BALANCE = 10000000000;
export const DONATE_ID = '__donate';
export const DONATE_NAME = '남은 잔액 전액 기부';

export function modeOf(state) {
  return MODES.find(m => m.id === state.mode) || MODES[0];
}

export function createGame({ mode = 'sprint', now = Date.now() } = {}) {
  const m = modeOf({ mode });
  return {
    mode: m.id,
    total: START_BALANCE,
    balance: START_BALANCE,
    spent: 0,
    buys: 0,
    qty: {},
    catSpent: { small: 0, estate: 0, flex: 0, give: 0 },
    catCount: { small: 0, estate: 0, flex: 0, give: 0 },
    log: [],
    events: [],
    effects: [],
    startedAt: now,
    endsAt: m.seconds ? now + m.seconds * 1000 : 0,
    endedAt: 0,
    nextEventAt: now + m.firstEvent,
    lastEventId: '',
    ended: false,
    endReason: null
  };
}

/* ── 가격 ───────────────────────────────────────────── */

export function activePct(state, kind, now) {
  let pct = 0;
  for (const e of state.effects) {
    if (e.kind === kind && e.until > now) pct = Math.max(pct, e.pct);
  }
  return pct;
}

export function unitPrice(state, item, now = Date.now()) {
  const sale = activePct(state, 'sale', now) / 100;
  const tax = activePct(state, 'tax', now) / 100;
  const raw = item.price * (1 - sale) * (1 + tax);
  return Math.max(1, Math.round(raw));
}

export function maxBuyable(state, item, now = Date.now()) {
  const unit = unitPrice(state, item, now);
  return Math.floor(state.balance / unit);
}

/* ── 구매 ───────────────────────────────────────────── */

export function buy(state, item, qty = 1, now = Date.now()) {
  if (state.ended) return { ok: false, reason: 'ended' };
  if (state.endsAt && now >= state.endsAt) { finish(state, 'time', now); return { ok: false, reason: 'ended' }; }
  qty = Math.floor(Number(qty) || 0);
  if (!item || qty < 1) return { ok: false, reason: 'invalid' };

  const unit = unitPrice(state, item, now);
  const cost = unit * qty;
  if (cost > state.balance) {
    return {
      ok: false, reason: 'poor', unit, need: cost - state.balance,
      max: Math.floor(state.balance / unit)
    };
  }

  state.balance -= cost;
  state.spent += cost;
  state.buys += qty;
  state.qty[item.id] = (state.qty[item.id] || 0) + qty;
  state.catSpent[item.cat] = (state.catSpent[item.cat] || 0) + cost;
  state.catCount[item.cat] = (state.catCount[item.cat] || 0) + qty;

  const record = {
    type: 'buy', itemId: item.id, name: item.name, cat: item.cat,
    qty, unit, amount: cost, at: now
  };
  state.log.push(record);

  if (state.balance === 0) finish(state, 'zero', now);
  return { ok: true, unit, cost, qty, record, balance: state.balance };
}

export function donateRest(state, now = Date.now()) {
  if (state.ended) return { ok: false, reason: 'ended' };
  if (state.endsAt && now >= state.endsAt) { finish(state, 'time', now); return { ok: false, reason: 'ended' }; }
  const rest = state.balance;
  if (rest <= 0) return { ok: false, reason: 'empty' };

  state.balance = 0;
  state.spent += rest;
  state.buys += 1;
  state.qty[DONATE_ID] = (state.qty[DONATE_ID] || 0) + 1;
  state.catSpent.give += rest;
  state.catCount.give += 1;

  const record = {
    type: 'donate', itemId: DONATE_ID, name: DONATE_NAME, cat: 'give',
    qty: 1, unit: rest, amount: rest, at: now
  };
  state.log.push(record);
  finish(state, 'zero', now);
  return { ok: true, amount: rest, record };
}

/* ── 돌발 이벤트 ────────────────────────────────────── */

export function applyEvent(state, ev, now = Date.now()) {
  const rec = { id: ev.id, kind: ev.kind, title: ev.title, body: ev.body, tone: ev.tone, at: now, amount: 0 };

  if (ev.kind === 'money') {
    const delta = ev.delta < 0 ? -Math.min(-ev.delta, state.balance) : ev.delta;
    state.balance += delta;
    /* 소진율 분모는 실제 가용액: 수입은 총액을 늘리고, 추징은 쓴 돈으로 셉니다.
       그래야 잔고 0 = 소진율 100% 가 항상 성립합니다. */
    if (delta > 0) state.total += delta;
    else if (delta < 0) state.spent += -delta;
    rec.amount = delta;
    if (delta < 0 && state.balance === 0) finish(state, 'zero', now);
  } else {
    state.effects.push({ kind: ev.kind, pct: ev.pct, until: now + ev.seconds * 1000, id: ev.id });
    rec.pct = ev.pct;
    rec.until = now + ev.seconds * 1000;
  }

  state.lastEventId = ev.id;
  state.events.push(rec);
  return rec;
}

export function pickEvent(state, rng = Math.random) {
  const pool = EVENTS.filter(e => e.id !== state.lastEventId);
  return pool[Math.floor(rng() * pool.length)] || EVENTS[0];
}

/* 시간이 됐으면 이벤트를 하나 터뜨리고 다음 시각을 잡습니다. */
export function dueEvent(state, now = Date.now(), rng = Math.random) {
  if (state.ended || !state.nextEventAt || now < state.nextEventAt) return null;
  if (state.endsAt && now >= state.endsAt) return null;
  const m = modeOf(state);
  const ev = pickEvent(state, rng);
  const rec = applyEvent(state, ev, now);
  const [lo, hi] = m.gap;
  state.nextEventAt = now + lo + Math.floor(rng() * (hi - lo));
  return rec;
}

export function tick(state, now = Date.now()) {
  if (state.ended) return state.endReason;
  if (state.endsAt && now >= state.endsAt) {
    finish(state, 'time', now);
    return 'time';
  }
  return null;
}

export function finish(state, reason, now = Date.now()) {
  if (state.ended) return;
  state.ended = true;
  state.endReason = reason;
  state.endedAt = now;
}

export function timeLeft(state, now = Date.now()) {
  if (!state.endsAt) return null;
  return Math.max(0, state.endsAt - now);
}

/* ── 성향 · 결과 ─────────────────────────────────────── */

export function tendency(state) {
  const spent = state.spent || 0;
  const count = state.buys || 0;
  if (!spent || !count) {
    return TENDENCY.map(t => ({ ...t, pct: 0, value: 0 }));
  }
  const raw = TENDENCY.map(t => ({
    ...t,
    value: 0.55 * (state.catSpent[t.cat] / spent) + 0.45 * (state.catCount[t.cat] / count)
  }));
  const sum = raw.reduce((a, b) => a + b.value, 0) || 1;
  const out = raw.map(t => ({ ...t, pct: Math.round((t.value / sum) * 100) }));
  let diff = 100 - out.reduce((a, b) => a + b.pct, 0);
  const order = out.map((t, i) => [t.pct, i]).sort((a, b) => b[0] - a[0]);
  let i = 0;
  while (diff !== 0) {
    const idx = order[i % order.length][1];
    out[idx].pct += diff > 0 ? 1 : -1;
    diff += diff > 0 ? -1 : 1;
    i++;
  }
  return out;
}

export function receiptItems(state) {
  const map = new Map();
  for (const r of state.log) {
    if (r.type === 'event') continue;
    let e = map.get(r.itemId);
    if (!e) {
      e = { itemId: r.itemId, name: r.name, cat: r.cat, qty: 0, amount: 0 };
      map.set(r.itemId, e);
    }
    e.qty += r.qty;
    e.amount += r.amount;
  }
  return [...map.values()]
    .map(e => ({ ...e, unit: Math.round(e.amount / e.qty) }))
    .sort((a, b) => b.amount - a.amount);
}

/* 지금 조건을 만족하는 칭호 — 플레이 중 획득 알림과 결과 판정이 같은 기준을 씁니다. */
export function wonTitles(state) {
  const spent = state.spent;
  const stats = {
    left: state.balance, spent, ratio: state.total ? spent / state.total : 0, buys: state.buys,
    share: cat => (spent ? state.catSpent[cat] / spent : 0),
    qty: id => state.qty[id] || 0
  };
  return TITLES.filter(t => t.test(stats));
}

function dominantKey(tend) {
  const top = [...tend].sort((a, b) => b.pct - a.pct);
  if (!top[0] || top[0].pct < 40) return 'mixed';
  return top[0].key;
}

export function result(state, now = Date.now()) {
  const left = state.balance;
  const spent = state.spent;
  const ratio = spent / state.total;
  const grade = GRADES.find(g => ratio >= g.min) || GRADES[GRADES.length - 1];
  const tend = tendency(state);
  const items = receiptItems(state);

  const won = wonTitles(state);
  const titles = won.map(t => t.label);
  const titleIds = won.map(t => t.id);

  const topByAmount = items.filter(i => i.itemId !== DONATE_ID).sort((a, b) => b.amount - a.amount)[0] || null;
  const topByQty = items.filter(i => i.itemId !== DONATE_ID).sort((a, b) => b.qty - a.qty)[0] || null;

  const key = dominantKey(tend);
  const pool = VERDICTS[key] || VERDICTS.mixed;
  const verdict = pool[items.length % pool.length].replace('{n}', String((state.qty.bungeoppang || 0).toLocaleString('ko-KR')));

  const elapsed = Math.max(1, Math.round(((state.endedAt || now) - state.startedAt) / 1000));
  const eventsNet = state.events.reduce((a, e) => a + (e.amount || 0), 0);

  return {
    mode: state.mode, ended: state.ended, endReason: state.endReason || 'manual',
    left, spent, ratio, total: state.total, grade, titles, titleIds,
    tendency: tend, dominant: key, buys: state.buys,
    items, events: state.events.slice(), eventsNet,
    topByAmount, topByQty, verdict, elapsed,
    perSecond: Math.round(spent / elapsed),
    at: state.endedAt || now,
    startedAt: state.startedAt,
    receiptNo: receiptNo(state)
  };
}

export function receiptNo(state) {
  const d = new Date(state.startedAt);
  const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  const n = String((state.log.length * 37 + Math.floor(state.spent / 1000)) % 1000000).padStart(6, '0');
  return `${stamp}-${n}`;
}

/* ── 표기 ───────────────────────────────────────────── */

export function formatWon(n) {
  const v = Math.round(Number(n) || 0);
  const sign = v < 0 ? '-' : '';
  return sign + '₩' + Math.abs(v).toLocaleString('ko-KR');
}

export function koMoney(n) {
  let v = Math.round(Math.abs(Number(n) || 0));
  const sign = n < 0 ? '-' : '';
  if (v === 0) return '0원';
  const eok = Math.floor(v / 1e8);
  const man = Math.floor((v % 1e8) / 1e4);
  const won = v % 1e4;
  const parts = [];
  if (eok) parts.push(eok.toLocaleString('ko-KR') + '억');
  if (man) parts.push(man.toLocaleString('ko-KR') + '만');
  if (won && !eok) parts.push(won.toLocaleString('ko-KR'));
  return sign + parts.join(' ') + '원';
}

export function mmss(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/* 소진율 표기 — 작을수록 소수점을 더 보여줍니다. */
export function pctText(ratio) {
  const p = ratio * 100;
  if (p >= 99.95) return '100';
  if (p === 0) return '0';
  if (p < 0.01) return '<0.01';
  if (p < 1) return p.toFixed(2);
  if (p < 10) return p.toFixed(1);
  return p.toFixed(0);
}

export function itemById(id) {
  return ITEM_BY_ID[id] || null;
}

export { ITEMS, MODES, EVENTS, TENDENCY };
