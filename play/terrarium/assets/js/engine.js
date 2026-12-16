/* 작은 생태계 — 게임 규칙 엔진 (DOM 없이 동작, node --test로 검증)
 * 오프라인 정산, 출현 조건/가중치, 상점·배치, 도감, 친밀도, 데일리 미션.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./data.js'));
  } else {
    root.TEngine = factory(root.TData);
  }
}(typeof self !== 'undefined' ? self : this, function (D) {
  'use strict';

  var SAVE_KEY = 'terrarium.save.v1';
  var SAVE_VER = 1;
  var MAX_OFFLINE_H = 10;
  var OFFLINE_MIN_MS = 90 * 1000;
  var FOOD_LIFE = 180 * 1000;
  var FOOD_BITES = 4;
  var MAX_JAR = 4;

  var BY_ID = {};
  D.SPECIES.forEach(function (s) { BY_ID[s.id] = s; });
  var ITEM_BY_ID = {};
  D.ITEMS.forEach(function (i) { ITEM_BY_ID[i.id] = i; });
  var BIOME_BY_ID = {};
  D.BIOMES.forEach(function (b) { BIOME_BY_ID[b.id] = b; });

  function biomeOf(st) { return BIOME_BY_ID[(st && st.biome) || 'forest'] || D.BIOMES[0]; }
  var SLOT_BY_ID = {};
  D.SLOTS.forEach(function (s) { SLOT_BY_ID[s.id] = s; });

  var GRADE_BASE = { common: 100, rare: 24, legend: 3.4 };
  var GRADE_REWARD = { common: 35, rare: 90, legend: 220 };
  var AFFINITY_STEPS = [3, 6, 10]; // 1단계 3회, 2단계 6회, 3단계 10회

  var MISSIONS = {
    visit: { goal: 3, reward: 60, metric: 'visits' },
    spray: { goal: 3, reward: 40, metric: 'sprays' },
    dew: { goal: 30, reward: 50, metric: 'dew' },
    gift: { goal: 1, reward: 50, metric: 'gifts' },
    new: { goal: 1, reward: 90, metric: 'newSpecies' },
    photo: { goal: 1, reward: 40, metric: 'photos' }
  };

  function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }
  function toInt(n, def) { n = Number(n); return isFinite(n) ? Math.round(n) : def; }
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hashStr(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function dateKey(now) {
    var d = new Date(now + 9 * 3600 * 1000); // 한국 시간 기준
    return d.toISOString().slice(0, 10);
  }
  /* 지금이 밤인가 — 비밀 조합(시간 조건)에 씁니다 */
  function hourOf(now) {
    var d = new Date((now || Date.now()) + 9 * 3600 * 1000);
    return d.getUTCHours() + d.getUTCMinutes() / 60;
  }
  function isNightHour(now) {
    var h = hourOf(now);
    return h >= 19 || h < 6;
  }

  function discount(c) {
    var k = c - 0xAC00;
    if (k < 0 || k > 11171) return false;
    return k % 28 !== 0;
  }

  function blankSlots() {
    var o = {};
    D.SLOTS.forEach(function (s) { o[s.id] = null; });
    return o;
  }

  /* 병마다 자기 소품 배치를 가집니다 — 사막의 선인장이 설원에 남지 않도록 */
  function cleanSlots(raw) {
    var out = blankSlots();
    if (!raw || typeof raw !== 'object') return out;
    var used = {};
    D.SLOTS.forEach(function (s) {
      var id = raw[s.id];
      if (!id || used[id] || !ITEM_BY_ID[id] || ITEM_BY_ID[id].type !== 'prop') return;
      if (!ITEM_BY_ID[id].slots.some(function (t) { return s.tags.indexOf(t) >= 0; })) return;
      out[s.id] = id; used[id] = true;
    });
    return out;
  }

  /* 지금 병과 다른 병에 놀아 있는 소품까지 모두 셉니다 */
  function allPlacedSlots(st) {
    var list = [st.slots || {}];
    Object.keys(st.slotsByBiome || {}).forEach(function (k) { list.push(st.slotsByBiome[k] || {}); });
    return list;
  }
  function isPlaced(st, itemId) {
    return allPlacedSlots(st).some(function (slots) {
      return Object.keys(slots).some(function (k) { return slots[k] === itemId; });
    });
  }
  function placedIn(st, slotId) {
    var cur = st.slots && st.slots[slotId];
    if (cur) return cur;
    var keys = Object.keys(st.slotsByBiome || {});
    for (var k = 0; k < keys.length; k++) {
      var sl = st.slotsByBiome[keys[k]] || {};
      if (sl[slotId]) return sl[slotId];
    }
    return null;
  }

  function newState(now) {
    now = now || Date.now();
    var st = {
      v: SAVE_VER, dew: 280, weather: 'sun', jarLevel: 1,
      biome: 'forest', unlocked: { forest: true, pond: true }, pos: {}, slotsByBiome: {},
      humidity: 58, lastSpray: 0,
      discovered: {}, counts: {}, flora: [],
      slots: blankSlots(), inventory: { anchovy: 1, mossrock: 1 },
      drops: [], souvenirs: {}, logs: [],
      tut: { step: 0, welcomed: false },
      day: null, goal: null, missions: [],
      stats: { totalVisits: 0, totalDew: 0 },
      fed: {}, names: {}, album: [], variants: {},
      breed: { log: [], hybrids: {}, eggs: 0, variants: {} },
      muted: false, lastSeen: now
    };
    // 처음부터 도감에 한 칸: 유리병에 원래 살던 달팽이
    st.discovered.snail = { at: now, count: 1 };
    st.counts.snail = 1;
    st.day = newDay(now, st);
    st.goal = pickGoal(st, now);
    st.missions = pickMissions(dateKey(now), hasUndiscovered(st));
    addLog(st, { kind: 'welcome' }, now);
    return st;
  }

  function hasUndiscovered(st) {
    return D.SPECIES.some(function (s) { return !st.discovered[s.id]; });
  }

  function newDay(now, st) {
    return {
      date: dateKey(now), visits: 0, sprays: 0, dew: 0, gifts: 0,
      newSpecies: 0, photos: 0, taps: 0, hiddenFound: 0, missionDone: {}, allDone: false, goalDone: false
    };
  }

  function ensureDay(st, now) {
    var k = dateKey(now);
    if (!st.day || st.day.date !== k) {
      st.day = newDay(now, st);
      st.missions = pickMissions(k, hasUndiscovered(st));
      st.goal = pickGoal(st, now);
      return true;
    }
    return false;
  }

  function pickGoal(st, now) {
    var pool = D.SPECIES.filter(function (s) { return !st.discovered[s.id] && !s.secret; });
    if (!pool.length) pool = D.SPECIES.filter(function (s) { return s.grade !== 'legend'; });
    var rng = mulberry32(hashStr('goal:' + dateKey(now)));
    return pool[Math.floor(rng() * pool.length)].id;
  }

  function pickMissions(key, hasNew) {
    var fixed = 'visit';
    var rest = ['spray', 'dew', 'gift', 'photo'];
    if (hasNew) rest.push('new');
    var rng = mulberry32(hashStr('missions:' + key));
    // 섞기
    for (var i = rest.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var t = rest[i]; rest[i] = rest[j]; rest[j] = t;
    }
    return [fixed].concat(rest.slice(0, 2));
  }

  function missionState(st, id) {
    var m = MISSIONS[id]; if (!m) return null;
    var cur = Math.min(st.day[m.metric] || 0, m.goal);
    return { id: id, cur: cur, goal: m.goal, reward: m.reward, done: !!st.day.missionDone[id] };
  }

  function checkMissions(st, now) {
    var done = [];
    st.missions.forEach(function (id) {
      if (st.day.missionDone[id]) return;
      var ms = missionState(st, id);
      if (ms && ms.cur >= ms.goal) {
        st.day.missionDone[id] = true;
        gain(st, ms.reward);
        done.push(id);
      }
    });
    if (!st.day.allDone && st.missions.length && st.missions.every(function (id) { return st.day.missionDone[id]; })) {
      st.day.allDone = true;
      gain(st, 30);
      done.push('all');
    }
    return done;
  }

  function addLog(st, entry, now) {
    entry.t = now || Date.now();
    st.logs.push(entry);
    if (st.logs.length > 80) st.logs = st.logs.slice(-80);
  }

  function gain(st, n) {
    n = Math.max(0, Math.round(n));
    st.dew += n;
    st.stats.totalDew += n;
    if (st.day) st.day.dew += n;
    return n;
  }

  function spend(st, n) {
    n = Math.round(n);
    if (st.dew < n) return false;
    st.dew -= n;
    return true;
  }

  function humidityNow(st, now) {
    var w = D.WEATHERS.filter(function (x) { return x.id === st.weather; })[0] || D.WEATHERS[0];
    var base = Math.max(45, w.humidity * 0.62);
    var last = st.lastSpray || 0;
    var cur = (st.humidity || 58) - ((now - last) / 60000) * 1.25;
    return clamp(Math.max(cur, base), 0, 100);
  }

  function spray(st, now) {
    var cur = humidityNow(st, now);
    st.humidity = clamp(cur + 10, 0, 100);
    st.lastSpray = now;
    st.day.sprays += 1;
    addLog(st, { kind: 'spray' }, now);
    return st.humidity;
  }

  function placedProps(st) {
    return D.SLOTS.map(function (s) { return st.slots[s.id]; }).filter(Boolean).map(function (id) { return ITEM_BY_ID[id]; }).filter(Boolean);
  }

  function propTags(st) {
    var tags = biomeOf(st).tags.slice();
    placedProps(st).forEach(function (it) { it.tags.forEach(function (t) { if (tags.indexOf(t) < 0) tags.push(t); }); });
    return tags;
  }

  function activeDrops(st, now) {
    if (!st.drops) return [];
    return st.drops.filter(function (d) { return d.bites > 0 && now - d.at < FOOD_LIFE; });
  }

  function foodTags(st, now) {
    var tags = [];
    activeDrops(st, now).forEach(function (d) {
      var it = ITEM_BY_ID[d.item];
      if (it) it.tags.forEach(function (t) { if (tags.indexOf(t) < 0) tags.push(t); });
    });
    return tags;
  }

  function affinityLevel(count) {
    if (count >= AFFINITY_STEPS[2]) return 3;
    if (count >= AFFINITY_STEPS[1]) return 2;
    if (count >= AFFINITY_STEPS[0]) return 1;
    return 0;
  }

  /* 출현 조건 판정 — 맞지 않으면 null, 맞으면 만족한 조건 목록 */
  function match(st, sp, now) {
    var w = st.weather;
    if (sp.bio && sp.bio.indexOf(biomeOf(st).id) < 0) return null;
    var wa = sp.need.weather || ['any'];
    if (wa.indexOf('any') < 0 && wa.indexOf(w) < 0) return null;
    // 시간대 조건 (숨은 손님)
    if (sp.need.time === 'night' && w !== 'night' && !isNightHour(now)) return null;
    if (sp.need.time === 'day' && w !== 'night' && isNightHour(now)) return null;

    var fTags = foodTags(st, now);
    var pTags = propTags(st);
    var fHits = (sp.need.food || []).filter(function (t) { return fTags.indexOf(t) >= 0; });
    var pHits = (sp.need.prop || []).filter(function (t) { return pTags.indexOf(t) >= 0; });

    var hasNeed = (sp.need.food && sp.need.food.length) || (sp.need.prop && sp.need.prop.length);
    if (hasNeed && !sp.need.anytime && !fHits.length && !pHits.length) return null;
    if (sp.need.foodReq && !fHits.length) return null;
    if (sp.need.propReq && !pHits.length) return null;
    // 숨은 손님은 적어 둔 조합을 하나도 빠짐없이 맞춰야 찾아옵니다
    if (sp.secret) {
      if (!fHits.length || !pHits.length) return null;
      if (fHits.length < (sp.need.food || []).length) return null;
      if (pHits.length < (sp.need.prop || []).length) return null;
    }

    return { food: fHits, prop: pHits };
  }

  function eligible(st, now, opts) {
    opts = opts || {};
    var out = [];
    var seenIds = opts.exclude || [];
    var hum = humidityNow(st, now);
    D.SPECIES.forEach(function (sp) {
      if (seenIds.indexOf(sp.id) >= 0) return;
      if (sp.hybrid) return;                          // 교배로만 태어나는 종은 들에서 오지 않습니다
      if (sp.art.zone === 'flora' && (st.flora.indexOf(sp.id) >= 0 || st.discovered[sp.id])) return;
      if (opts.noFlora && sp.art.zone === 'flora') return;
      var m = match(st, sp, now);
      if (!m) return;
      var wt = GRADE_BASE[sp.grade];
      wt *= 1 + 0.95 * m.food.length;
      wt *= 1 + 0.5 * m.prop.length;
      var count = st.counts[sp.id] || 0;
      var af = affinityLevel(count);
      if (af > 0) wt *= 1 + 0.14 * af;
      if (!st.discovered[sp.id]) wt *= 1.5;
      if (st.goal === sp.id) wt *= 1.4;
      if (hum > 68 && (sp.need.prop || []).indexOf('damp') >= 0) wt *= 1.35;
      if (hum < 50 && sp.kind === 'amphibian') wt *= 0.7;
      if (opts.excludeRecent && opts.excludeRecent.indexOf(sp.id) >= 0) wt *= 0.3;
      out.push({ id: sp.id, weight: wt, affinity: af });
    });
    return out;
  }

  function pickVisitor(st, now, rng, opts) {
    var list = eligible(st, now, opts);
    if (!list.length) return null;
    var total = list.reduce(function (a, b) { return a + b.weight; }, 0);
    var r = rng() * total;
    var pick = list[list.length - 1];
    for (var i = 0; i < list.length; i++) { r -= list[i].weight; if (r <= 0) { pick = list[i]; break; } }
    var sp = BY_ID[pick.id];
    var hidden = false;
    if ((st.weather === 'night' || st.weather === 'fog') && pick.affinity < 2 && sp.grade !== 'common') {
      hidden = rng() < 0.5;
    }
    return { id: pick.id, hidden: hidden, affinity: pick.affinity };
  }

  function discover(st, id, now) {
    var sp = BY_ID[id];
    if (!sp) return { isNew: false, reward: 0, affinity: 0 };
    var had = st.discovered[id];
    var reward = 0;
    if (!had) {
      st.discovered[id] = { at: now, count: 1 };
      st.counts[id] = 1;
      reward = GRADE_REWARD[sp.grade];
      gain(st, reward);
      st.day.newSpecies += 1;
      if (sp.art.zone === 'flora' && st.flora.indexOf(id) < 0) st.flora.push(id);
    } else {
      st.counts[id] = (st.counts[id] || 0) + 1;
      var af = affinityLevel(st.counts[id]);
      reward = 6 + af * 3;
      gain(st, reward);
    }
    addLog(st, { kind: had ? 'visit' : 'new', id: id, weather: st.weather }, now);
    return { isNew: !had, reward: reward, affinity: affinityLevel(st.counts[id] || 0) };
  }

  function collectGift(st, gift, now) {
    if (D.SOUVENIRS.indexOf(gift) < 0) return null;
    var isNew = !st.souvenirs[gift];
    st.souvenirs[gift] = (st.souvenirs[gift] || 0) + 1;
    st.day.gifts += 1;
    addLog(st, { kind: 'gift', gift: gift }, now);
    return { isNew: isNew, count: st.souvenirs[gift] };
  }

  function buy(st, itemId) {
    var it = ITEM_BY_ID[itemId];
    if (!it) return { ok: false, reason: 'unknown' };
    if (it.type === 'prop') {
      var owns = (st.inventory[itemId] || 0) > 0 || isPlaced(st, itemId);
      if (owns) return { ok: false, reason: 'owned' };
    }
    if (st.dew < it.price) return { ok: false, reason: 'dew' };
    st.dew -= it.price;
    st.inventory[itemId] = (st.inventory[itemId] || 0) + 1;
    return { ok: true, item: it };
  }

  function canPlace(st, slotId, itemId) {
    var slot = D.SLOTS.filter(function (s) { return s.id === slotId; })[0];
    var it = ITEM_BY_ID[itemId];
    if (!slot || !it || it.type !== 'prop') return false;
    return it.slots.some(function (t) { return slot.tags.indexOf(t) >= 0; });
  }

  function place(st, slotId, itemId) {
    if (!canPlace(st, slotId, itemId)) return { ok: false, reason: 'slot' };
    if (st.slots[slotId] === itemId) return { ok: true };
    var moved = false;
    Object.keys(st.slots).forEach(function (k) {
      if (st.slots[k] === itemId) { st.slots[k] = null; moved = true; }
    });
    // 다른 병에 놓아 둔 소품이면 그 병에서 거둬 옵니다
    if (!moved) {
      Object.keys(st.slotsByBiome || {}).forEach(function (bid) {
        var sl = st.slotsByBiome[bid] || {};
        Object.keys(sl).forEach(function (k) {
          if (sl[k] === itemId) { sl[k] = null; moved = true; }
        });
      });
    }
    if (!moved) {
      if ((st.inventory[itemId] || 0) <= 0) return { ok: false, reason: 'owned' };
      st.inventory[itemId] -= 1;
      if (st.inventory[itemId] <= 0) delete st.inventory[itemId];
    }
    if (st.slots[slotId]) {
      var old = st.slots[slotId];
      st.inventory[old] = (st.inventory[old] || 0) + 1;
    }
    st.slots[slotId] = itemId;
    addLog(st, { kind: 'place', item: itemId, slot: slotId }, Date.now());
    return { ok: true };
  }

  function removeProp(st, slotId) {
    var id = st.slots[slotId];
    if (!id) return { ok: false };
    st.inventory[id] = (st.inventory[id] || 0) + 1;
    st.slots[slotId] = null;
    return { ok: true };
  }

  /* ── 테라리움(병) 전환 · 해금 · 소품 자유 배치 ────────────── */
  function isUnlocked(st, id) {
    if (!BIOME_BY_ID[id]) return false;
    var b = BIOME_BY_ID[id];
    if (b.cost <= 0) return true;
    return !!(st.unlocked && st.unlocked[id]);
  }

  function unlockBiome(st, id) {
    var b = BIOME_BY_ID[id];
    if (!b) return { ok: false, reason: 'unknown' };
    if (isUnlocked(st, id)) return { ok: true }; // 이미 열림
    if (st.dew < b.cost) return { ok: false, reason: 'dew', cost: b.cost };
    st.dew -= b.cost;
    st.unlocked = st.unlocked || {};
    st.unlocked[id] = true;
    addLog(st, { kind: 'biome', id: id }, Date.now());
    return { ok: true, cost: b.cost };
  }

  function setBiome(st, id) {
    if (!isUnlocked(st, id)) return { ok: false, reason: 'locked' };
    var prev = biomeOf(st).id;
    if (prev !== id) {
      st.slotsByBiome = st.slotsByBiome || {};
      st.slotsByBiome[prev] = st.slots;
      st.slots = cleanSlots(st.slotsByBiome[id]);
    }
    st.biome = id;
    if (!st.pos) st.pos = {};
    return { ok: true, biome: BIOME_BY_ID[id] };
  }

  /* 소품 자리 — 병마다 기본 위치가 다르고, 손으로 옮긴 자리가 있으면 그 자리를 씁니다 */
  function propPos(st, slotId) {
    var b = biomeOf(st);
    var base = (b.pos && b.pos[slotId]) || (SLOT_BY_ID[slotId] || { x: 0.5, y: 0.78 });
    var key = b.id + ':' + slotId;
    var custom = st.pos && st.pos[key];
    if (custom && isFinite(custom.x) && isFinite(custom.y)) {
      return { x: clamp(custom.x, .06, .94), y: clamp(custom.y, .24, .94) };
    }
    return { x: base.x, y: base.y };
  }

  /* 옮길 수 있는 범위: 자리 성격에 따라 높이만 제한합니다 (가로는 넓게) */
  function moveRange(st, slotId) {
    var slot = SLOT_BY_ID[slotId];
    var tags = (slot && slot.tags) || [];
    if (tags.indexOf('water') >= 0) return { x: [.06, .94], y: [.80, .93] };
    if (tags.indexOf('branch') >= 0) return { x: [.06, .94], y: [.24, .62] };
    return { x: [.06, .94], y: [.63, .79] };
  }

  function moveProp(st, slotId, x, y) {
    if (!SLOT_BY_ID[slotId]) return { ok: false, reason: 'slot' };
    var r = moveRange(st, slotId);
    st.pos = st.pos || {};
    st.pos[biomeOf(st).id + ':' + slotId] = {
      x: Math.round(clamp(Number(x) || .5, r.x[0], r.x[1]) * 1000) / 1000,
      y: Math.round(clamp(Number(y) || .78, r.y[0], r.y[1]) * 1000) / 1000
    };
    return { ok: true, pos: st.pos[biomeOf(st).id + ':' + slotId] };
  }

  function resetPropPos(st, slotId) {
    if (!st.pos) return;
    delete st.pos[biomeOf(st).id + ':' + slotId];
  }

  function nextJar(st) {
    return D.JAR_LEVELS.filter(function (l) { return l.level === st.jarLevel + 1; })[0] || null;
  }

  function upgrade(st) {
    var nx = nextJar(st);
    if (!nx) return { ok: false, reason: 'max' };
    if (st.dew < nx.cost) return { ok: false, reason: 'dew' };
    st.dew -= nx.cost;
    st.jarLevel = nx.level;
    addLog(st, { kind: 'level', level: nx.level }, Date.now());
    return { ok: true, level: nx.level };
  }

  function feed(st, itemId, x, y, now) {
    var it = ITEM_BY_ID[itemId];
    if (!it || it.type !== 'food') return { ok: false, reason: 'unknown' };
    if ((st.inventory[itemId] || 0) < 1) return { ok: false, reason: 'empty' };
    st.drops = activeDrops(st, now);
    if (st.drops.length >= 4) st.drops.shift();
    st.inventory[itemId] -= 1;
    if (st.inventory[itemId] <= 0) delete st.inventory[itemId];
    st.drops.push({ id: 'd' + Math.floor(now) + Math.floor(Math.random() * 999), item: itemId, x: clamp(x, .08, .92), y: clamp(y, .4, .93), at: now, bites: FOOD_BITES });
    addLog(st, { kind: 'feed', item: itemId }, now);
    return { ok: true, id: st.drops[st.drops.length - 1].id };
  }

  function bite(st, dropId, now) {
    var d = (st.drops || []).filter(function (x) { return x.id === dropId; })[0];
    if (!d) return null;
    d.bites -= 1;
    if (d.bites <= 0) st.drops = st.drops.filter(function (x) { return x.id !== dropId; });
    return d;
  }

  function ratePerHour(st) {
    var disc = Object.keys(st.discovered).length;
    var props = placedProps(st).length;
    var souv = Object.keys(st.souvenirs || {}).length;
    var lvl = (D.JAR_LEVELS.filter(function (l) { return l.level === st.jarLevel; })[0] || D.JAR_LEVELS[0]).rate;
    return Math.round((15 + disc * 4 + props * 3 + souv * 2) * lvl);
  }

  function settleOffline(st, now) {
    var last = st.lastSeen || now;
    var away = Math.max(0, now - last);
    if (away < OFFLINE_MIN_MS) return null;
    var hours = Math.min(away / 3600000, MAX_OFFLINE_H);
    var gross = ratePerHour(st) * hours;
    var dew = Math.floor(gross);
    var visitors = [];
    var rng = mulberry32(hashStr('off:' + dateKey(now) + ':' + Math.floor(last / 60000)));
    var pool = D.SPECIES.filter(function (sp) {
      if (!st.discovered[sp.id] || sp.art.zone === 'flora') return false;
      if (sp.bio && sp.bio.indexOf(biomeOf(st).id) < 0) return false;
      var wa = sp.need.weather || ['any'];
      return wa.indexOf('any') >= 0 || wa.indexOf(st.weather) >= 0;
    });
    if (!pool.length) pool = D.SPECIES.filter(function (sp) {
      return st.discovered[sp.id] && sp.art.zone !== 'flora'
        && (!sp.bio || sp.bio.indexOf(biomeOf(st).id) >= 0);
    });
    var picks = Math.min(3, pool.length);
    for (var i = 0; i < picks; i++) {
      var pick = pool[Math.floor(rng() * pool.length)];
      var existing = visitors.filter(function (v) { return v.id === pick.id; })[0];
      if (existing) existing.count++;
      else visitors.push({ id: pick.id, count: 1 });
      st.counts[pick.id] = (st.counts[pick.id] || 0) + 1;
    }
    gain(st, dew);
    return { away: away, hours: hours, capped: away > MAX_OFFLINE_H * 3600000, dew: dew, rate: ratePerHour(st), visitors: visitors };
  }

  function collection(st) {
    var total = D.SPECIES.length;
    var got = Object.keys(st.discovered).length;
    var byGrade = { common: 0, rare: 0, legend: 0 };
    D.SPECIES.forEach(function (s) { if (st.discovered[s.id]) byGrade[s.grade] += 1; });
    return { got: got, total: total, pct: Math.round(got / total * 100), byGrade: byGrade };
  }

  function clue(sp) {
    // 미발견 생물의 은은한 단서: 날씨는 공개, 먹이/소품 중 하나만 공개
    var c = { weather: sp.need.weather || ['any'], food: [], prop: [] };
    if (sp.need.food) c.food = sp.need.food;
    if (sp.need.prop) c.prop = sp.need.prop;
    return c;
  }

  function needsDesc(sp) {
    return {
      weather: sp.need.weather || ['any'],
      food: sp.need.food || [],
      prop: sp.need.prop || [],
      foodReq: !!sp.need.foodReq, propReq: !!sp.need.propReq
    };
  }

  /* ── 이름 · 성장 · 사진첩 ────────────────────────────────── */
  function setName(st, id, name) {
    if (!BY_ID[id]) return { ok: false };
    var nm = String(name || '').replace(/[\u0000-\u001f<>"']/g, '').trim().slice(0, 12);
    if (!nm) { delete st.names[id]; return { ok: true, name: '' }; }
    st.names[id] = nm;
    return { ok: true, name: nm };
  }

  /* 아기(0) → 어린이(1) → 어른(2). 만난 횟수와 먹인 횟수가 함께 자랍니다. */
  function growthScore(st, id) {
    return ((st.counts && st.counts[id]) || 0) + Math.min(3, Math.floor(((st.fed && st.fed[id]) || 0) / 2));
  }
  function growthStage(st, id) {
    var n = growthScore(st, id);
    if (n < 3) return 0;
    if (n < 6) return 1;
    return 2;
  }
  function feedCount(st, id) {
    st.fed = st.fed || {};
    st.fed[id] = (st.fed[id] || 0) + 1;
    return st.fed[id];
  }
  function noteVariant(st, id, variant) {
    if (!variant) return false;
    st.variants = st.variants || {};
    var o = st.variants[id] = st.variants[id] || {};
    if (o[variant]) return false;
    o[variant] = true;
    return true;
  }
  function addPhoto(st, ph) {    st.album = st.album || [];
    st.album.push(ph);
    while (st.album.length > 12) st.album.shift();
    return st.album.length;
  }

  /* ── 교배 · 부화 기록 ───────────────────────────────────── */
  function noteBreed(st, rec) {
    rec = rec || {};
    st.breed = st.breed || { log: [], hybrids: {}, eggs: 0 };
    st.breed.eggs = (st.breed.eggs || 0) + 1;
    var e = {
      t: rec.t || Date.now(), a: String(rec.a || '').slice(0, 24), b: String(rec.b || '').slice(0, 24),
      out: String(rec.out || '').slice(0, 24), gen: clamp(toInt(rec.gen, 2), 1, 99), v: String(rec.v || '').slice(0, 12)
    };
    st.breed.log.push(e);
    while (st.breed.log.length > 40) st.breed.log.shift();
    if (rec.hybrid && BY_ID[rec.out]) {
      st.breed.hybrids = st.breed.hybrids || {};
      st.breed.hybrids[rec.out] = (st.breed.hybrids[rec.out] || 0) + 1;
    }
    return e;
  }
  function breedStats(st) {
    st.breed = st.breed || { log: [], hybrids: {}, eggs: 0 };
    var hy = (D.SPECIES || []).filter(function (s) { return s.hybrid; });
    var got = hy.filter(function (s) { return (st.discovered && st.discovered[s.id]) || (st.breed.hybrids && st.breed.hybrids[s.id]); });
    return {
      eggs: st.breed.eggs || 0, hybrids: got.length, hybridTotal: hy.length,
      hybridIds: got.map(function (s) { return s.id; }), log: (st.breed.log || []).slice(-12).reverse()
    };
  }

  /* ── 저장 검증 ───────────────────────────────────────────── */
  function normalize(raw, now) {
    now = now || Date.now();
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    if (raw.v !== SAVE_VER) return null;
    var st = newState(now);
    st.dew = clamp(toInt(raw.dew, 280), 0, 100000000);
    st.weather = D.WEATHERS.some(function (w) { return w.id === raw.weather; }) ? raw.weather : 'sun';
    st.unlocked = { forest: true, pond: true };
    if (raw.unlocked && typeof raw.unlocked === 'object') {
      Object.keys(raw.unlocked).forEach(function (id) {
        if (BIOME_BY_ID[id] && raw.unlocked[id]) st.unlocked[id] = true;
      });
    }
    st.biome = (BIOME_BY_ID[raw.biome] && isUnlocked(st, raw.biome)) ? raw.biome : 'forest';
    st.pos = {};
    if (raw.pos && typeof raw.pos === 'object') {
      Object.keys(raw.pos).slice(0, 24).forEach(function (k) {
        var p = raw.pos[k];
        if (!p || !isFinite(p.x) || !isFinite(p.y)) return;
        var parts = k.split(':');
        if (parts.length !== 2 || !BIOME_BY_ID[parts[0]] || !SLOT_BY_ID[parts[1]]) return;
        st.pos[k] = { x: clamp(Number(p.x), .06, .94), y: clamp(Number(p.y), .24, .94) };
      });
    }
    st.jarLevel = clamp(toInt(raw.jarLevel, 1), 1, 4);
    st.humidity = clamp(Number(raw.humidity) || 58, 0, 100);
    st.lastSpray = toInt(raw.lastSpray, 0);
    st.muted = !!raw.muted;

    if (raw.discovered && typeof raw.discovered === 'object') {
      st.discovered = {};
      Object.keys(raw.discovered).forEach(function (id) {
        if (!BY_ID[id]) return;
        var d = raw.discovered[id] || {};
        st.discovered[id] = { at: toInt(d.at, now), count: clamp(toInt(d.count, 1), 1, 9999) };
      });
    }
    if (raw.counts && typeof raw.counts === 'object') {
      st.counts = {};
      Object.keys(raw.counts).forEach(function (id) {
        if (BY_ID[id]) st.counts[id] = clamp(toInt(raw.counts[id], 0), 0, 99999);
      });
      Object.keys(st.discovered).forEach(function (id) {
        st.counts[id] = Math.max(st.counts[id] || 0, st.discovered[id].count);
      });
    }
    if (Array.isArray(raw.flora)) {
      st.flora = raw.flora.filter(function (id, i, arr) {
        return BY_ID[id] && BY_ID[id].art.zone === 'flora' && arr.indexOf(id) === i;
      }).slice(0, 12);
    }
    st.discovered && Object.keys(st.discovered).forEach(function (id) {
      if (BY_ID[id] && BY_ID[id].art.zone === 'flora' && st.flora.indexOf(id) < 0) st.flora.push(id);
    });
    st.slots = blankSlots();
    if (raw.slots && typeof raw.slots === 'object') {
      var used = {};
      D.SLOTS.forEach(function (s) {
        var id = raw.slots[s.id];
        if (!id || used[id] || !ITEM_BY_ID[id] || ITEM_BY_ID[id].type !== 'prop') return;
        if (!canPlace(st, s.id, id)) return;
        st.slots[s.id] = id; used[id] = true;
      });
    }
    st.slotsByBiome = {};
    if (raw.slotsByBiome && typeof raw.slotsByBiome === 'object') {
      Object.keys(raw.slotsByBiome).slice(0, 6).forEach(function (bid) {
        if (!BIOME_BY_ID[bid] || bid === st.biome) return;
        st.slotsByBiome[bid] = cleanSlots(raw.slotsByBiome[bid]);
      });
    }
    st.inventory = {};
    if (raw.inventory && typeof raw.inventory === 'object') {
      Object.keys(raw.inventory).forEach(function (id) {
        var n = clamp(toInt(raw.inventory[id], 0), 0, 99);
        if (ITEM_BY_ID[id] && n > 0) st.inventory[id] = n;
      });
    }
    st.drops = [];
    if (Array.isArray(raw.drops)) {
      raw.drops.slice(-4).forEach(function (d) {
        if (!d || !ITEM_BY_ID[d.item] || ITEM_BY_ID[d.item].type !== 'food') return;
        if (now - toInt(d.at, 0) > FOOD_LIFE) return;
        st.drops.push({
          id: typeof d.id === 'string' ? d.id.slice(0, 24) : 'd' + Math.floor(now),
          item: d.item, x: clamp(Number(d.x) || .5, .08, .92), y: clamp(Number(d.y) || .8, .4, .93),
          at: toInt(d.at, now), bites: clamp(toInt(d.bites, FOOD_BITES), 1, FOOD_BITES)
        });
      });
    }
    st.souvenirs = {};
    if (raw.souvenirs && typeof raw.souvenirs === 'object') {
      D.SOUVENIRS.forEach(function (g) {
        var n = clamp(toInt(raw.souvenirs[g], 0), 0, 999);
        if (n > 0) st.souvenirs[g] = n;
      });
    }
    st.logs = [];
    if (Array.isArray(raw.logs)) {
      raw.logs.slice(-80).forEach(function (l) {
        if (!l || typeof l !== 'object' || typeof l.kind !== 'string') return;
        st.logs.push({ t: toInt(l.t, now), kind: l.kind.slice(0, 16), id: l.id, item: l.item, gift: l.gift, slot: l.slot, level: l.level });
      });
    }
    // 손수 지어 준 이름
    st.names = {};
    if (raw.names && typeof raw.names === 'object') {
      Object.keys(raw.names).slice(0, 200).forEach(function (id) {
        if (!BY_ID[id]) return;
        var nm = String(raw.names[id] || '').replace(/[<>"']/g, '').trim().slice(0, 12);
        if (nm) st.names[id] = nm;
      });
    }
    // 먹인 횟수 (성장)
    st.fed = {};
    if (raw.fed && typeof raw.fed === 'object') {
      Object.keys(raw.fed).forEach(function (id) {
        if (BY_ID[id]) st.fed[id] = clamp(toInt(raw.fed[id], 0), 0, 9999);
      });
    }
    // 희귀 변종을 만난 기록
    st.variants = {};
    if (raw.variants && typeof raw.variants === 'object') {
      Object.keys(raw.variants).forEach(function (id) {
        if (!BY_ID[id] || typeof raw.variants[id] !== 'object') return;
        var o = {};
        ['golden', 'albino', 'autumn', 'frost', 'emerald', 'onyx', 'prism'].forEach(function (k) { if (raw.variants[id][k]) o[k] = true; });
        if (Object.keys(o).length) st.variants[id] = o;
      });
    }
    // 교배 · 부화 기록
    if (raw.breed && typeof raw.breed === 'object') {
      st.breed.eggs = clamp(toInt(raw.breed.eggs, 0), 0, 1e6);
      if (raw.breed.hybrids && typeof raw.breed.hybrids === 'object') {
        Object.keys(raw.breed.hybrids).forEach(function (id) {
          if (BY_ID[id] && BY_ID[id].hybrid) st.breed.hybrids[id] = clamp(toInt(raw.breed.hybrids[id], 1), 1, 1e6);
        });
      }
      if (Array.isArray(raw.breed.log)) {
        raw.breed.log.slice(-40).forEach(function (e2) {
          if (!e2 || typeof e2 !== 'object') return;
          st.breed.log.push({
            t: toInt(e2.t, now), a: String(e2.a || '').slice(0, 24), b: String(e2.b || '').slice(0, 24),
            out: String(e2.out || '').slice(0, 24), gen: clamp(toInt(e2.gen, 2), 1, 99),
            v: String(e2.v || '').slice(0, 12)
          });
        });
      }
    }
    // 찰나 사진첩 (작은 미리보기만 저장합니다)
    st.album = [];
    if (Array.isArray(raw.album)) {
      raw.album.forEach(function (ph) {
        if (!ph || typeof ph !== 'object') return;
        if (!BY_ID[ph.id]) return;
        if (typeof ph.thumb !== 'string' || ph.thumb.length < 64 || ph.thumb.length > 90000) return;
        if (ph.thumb.indexOf('data:image/jpeg;base64,') !== 0) return;
        var variant = ['golden', 'albino', 'autumn', 'frost'].indexOf(ph.variant) >= 0 ? ph.variant : '';
        st.album.push({
          t: toInt(ph.t, now), id: ph.id,
          moment: String(ph.moment || 'pet').replace(/[^a-z]/g, '').slice(0, 16) || 'pet',
          variant: variant,
          thumb: ph.thumb
        });
      });
      st.album = st.album.slice(-12);
    }
    st.tut = { step: clamp(toInt(raw.tut && raw.tut.step, 0), 0, 3), welcomed: !!(raw.tut && raw.tut.welcomed) };
    st.layerIntro = !!raw.layerIntro;
    st.nameTip = !!raw.nameTip;
    st.stats = {
      totalVisits: clamp(toInt(raw.stats && raw.stats.totalVisits, 0), 0, 1e7),
      totalDew: clamp(toInt(raw.stats && raw.stats.totalDew, 0), 0, 1e9)
    };
    st.lastSeen = clamp(toInt(raw.lastSeen, now), 0, now + 60000);
    if (raw.day && typeof raw.day === 'object' && raw.day.date === dateKey(now)) {
      st.day = {
        date: raw.day.date,
        visits: clamp(toInt(raw.day.visits, 0), 0, 1e6),
        sprays: clamp(toInt(raw.day.sprays, 0), 0, 1e6),
        dew: clamp(toInt(raw.day.dew, 0), 0, 1e9),
        gifts: clamp(toInt(raw.day.gifts, 0), 0, 1e6),
        newSpecies: clamp(toInt(raw.day.newSpecies, 0), 0, 1e6),
        photos: clamp(toInt(raw.day.photos, 0), 0, 1e6),
        taps: clamp(toInt(raw.day.taps, 0), 0, 1e6),
        hiddenFound: clamp(toInt(raw.day.hiddenFound, 0), 0, 1e6),
        missionDone: raw.day.missionDone && typeof raw.day.missionDone === 'object' ? raw.day.missionDone : {},
        allDone: !!raw.day.allDone,
        goalDone: !!raw.day.goalDone
      };
    }
    if (Array.isArray(raw.missions)) {
      st.missions = raw.missions.filter(function (id) { return MISSIONS[id]; }).slice(0, 3);
    }
    if (st.missions.indexOf('visit') < 0) st.missions = ['visit'].concat(st.missions).slice(0, 3);
    if (raw.goal && BY_ID[raw.goal]) st.goal = raw.goal;
    else st.goal = pickGoal(st, now);
    if (!Object.keys(st.discovered).length) {
      st.discovered.snail = { at: now, count: 1 };
      st.counts.snail = 1;
    }
    return st;
  }

  return {
    SAVE_KEY: SAVE_KEY, SAVE_VER: SAVE_VER, MISSIONS: MISSIONS, MAX_OFFLINE_H: MAX_OFFLINE_H,
    FOOD_LIFE: FOOD_LIFE, FOOD_BITES: FOOD_BITES,
    newState: newState, ensureDay: ensureDay, newDay: newDay,
    dateKey: dateKey, mulberry32: mulberry32, hashStr: hashStr,
    gain: gain, spend: spend, addLog: addLog,
    humidityNow: humidityNow, spray: spray,
    placedProps: placedProps, propTags: propTags, activeDrops: activeDrops, foodTags: foodTags,
    affinityLevel: affinityLevel, match: match, eligible: eligible, pickVisitor: pickVisitor,
    biomeOf: biomeOf, isUnlocked: isUnlocked, unlockBiome: unlockBiome, setBiome: setBiome,
    propPos: propPos, moveProp: moveProp, moveRange: moveRange, resetPropPos: resetPropPos,
    isPlaced: isPlaced, placedIn: placedIn, allPlacedSlots: allPlacedSlots,
    discover: discover, collectGift: collectGift, setName: setName, growthScore: growthScore,
    growthStage: growthStage, feedCount: feedCount, noteVariant: noteVariant, addPhoto: addPhoto,
    noteBreed: noteBreed, breedStats: breedStats,
    buy: buy, place: place, removeProp: removeProp, canPlace: canPlace,
    nextJar: nextJar, upgrade: upgrade, feed: feed, bite: bite,
    ratePerHour: ratePerHour, settleOffline: settleOffline,
    collection: collection, clue: clue, needsDesc: needsDesc,
    normalize: normalize, missionState: missionState, checkMissions: checkMissions,
    hourOf: hourOf, isNightHour: isNightHour,
    pickGoal: pickGoal, pickMissions: pickMissions, hasUndiscovered: hasUndiscovered,
    discount: discount
  };
}));
