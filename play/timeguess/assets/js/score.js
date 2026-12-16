/* 점수 계산·데일리 선정 — 순수 함수만 모아 두어 단위 테스트에서 그대로 씁니다. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.TGScore = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var ROUND_MAX = 10000;
  var YEAR_MAX_POINTS = 5000;
  var PLACE_MAX_POINTS = 5000;
  var YEAR_TAU = 12;   // 연도 오차 12년이면 만점의 약 37%
  var PLACE_TAU = 180; // 지역 오차 180km면 만점의 약 37%

  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }

  function haversineKm(a, b) {
    var R = 6371;
    var dLat = (b.lat - a.lat) * Math.PI / 180;
    var dLng = (b.lng - a.lng) * Math.PI / 180;
    var la1 = a.lat * Math.PI / 180;
    var la2 = b.lat * Math.PI / 180;
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(la1) * Math.cos(la2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
  }

  function curve(value, tau, maxPoints) {
    var r = Math.exp(-Math.pow(value / tau, 2));
    return Math.round(maxPoints * r);
  }

  function yearPoints(yearError) {
    var err = Math.abs(Number(yearError) || 0);
    return clamp(curve(err, YEAR_TAU, YEAR_MAX_POINTS), 0, YEAR_MAX_POINTS);
  }

  function placePoints(km) {
    var d = Math.abs(Number(km) || 0);
    return clamp(curve(d, PLACE_TAU, PLACE_MAX_POINTS), 0, PLACE_MAX_POINTS);
  }

  function scoreRound(guessYear, guessRegion, scene, regions) {
    var byId = {};
    (regions || []).forEach(function (r) { byId[r.id] = r; });
    var answerRegion = byId[scene.region];
    var guess = byId[guessRegion];
    var gy = Number(guessYear);
    var yearError = isFinite(gy) && isFinite(scene.year) ? Math.abs(gy - scene.year) : 999;
    var km = answerRegion && guess ? haversineKm(answerRegion, guess) : 9999;
    var yearPts = yearPoints(yearError);
    var placePts = placePoints(km);
    return {
      yearError: yearError,
      km: km,
      yearPts: yearPts,
      placePts: placePts,
      total: yearPts + placePts
    };
  }

  function scoreRun(rounds) {
    var total = 0;
    rounds.forEach(function (r) { total += r.total; });
    return { total: total, max: rounds.length * ROUND_MAX };
  }

  // 정확도 → 공유용 이모지 (연도·지역 각각)
  function emojiFor(ratio) {
    if (ratio >= 0.8) return '🟩';
    if (ratio >= 0.55) return '🟨';
    if (ratio >= 0.3) return '🟠';
    return '🟥';
  }

  function roundEmoji(round) {
    return emojiFor(round.yearPts / YEAR_MAX_POINTS) + emojiFor(round.placePts / PLACE_MAX_POINTS);
  }

  function grade(total, max) {
    var pct = max ? total / max : 0;
    if (pct >= 0.9) return { title: '시간 탐정', line: '단서 하나로 연도를 짚어 내는 눈.' };
    if (pct >= 0.75) return { title: '연대기 수집가', line: '간판과 기기만 봐도 연도가 읽힙니다.' };
    if (pct >= 0.58) return { title: '기억의 사진사', line: '지나간 거리의 공기를 기억하고 있네요.' };
    if (pct >= 0.4) return { title: '견습 여행자', line: '몇 장면은 확실히 맞혔습니다.' };
    return { title: '처음 보는 거리', line: '다음 장면에선 간판부터 읽어 보세요.' };
  }

  function hashString(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffle(list, rand) {
    var arr = list.slice();
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(rand() * (i + 1));
      var tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
    }
    return arr;
  }

  // 같은 날짜면 언제 열어도 같은 5장면이 나옵니다.
  function pickDaily(scenes, dateKey, count) {
    count = count || 5;
    var rand = mulberry32(hashString('timeguess:' + dateKey));
    var pool = shuffle(scenes, rand);
    var picked = [];
    pool.forEach(function (s) {
      if (picked.length >= count) return;
      var ok = picked.every(function (p) {
        return p.id !== s.id && p.region !== s.region && Math.abs(p.year - s.year) >= 4;
      });
      if (ok) picked.push(s);
    });
    if (picked.length < count) {
      pool.forEach(function (s) {
        if (picked.length >= count) return;
        if (!picked.some(function (p) { return p.id === s.id; })) picked.push(s);
      });
    }
    return picked.slice(0, count);
  }

  function pickRandom(scenes, count, rand) {
    return shuffle(scenes, rand || Math.random).slice(0, count || 5);
  }

  function dateKeyKST(date) {
    var d = date || new Date();
    var parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit'
    }).formatToParts(d);
    var map = {};
    parts.forEach(function (p) { map[p.type] = p.value; });
    return map.year + '-' + map.month + '-' + map.day;
  }

  function labelKST(date) {
    var d = date || new Date();
    return new Intl.DateTimeFormat('ko-KR', {
      timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', weekday: 'short'
    }).format(d);
  }

  function fmt(n) {
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  function buildShareText(data) {
    var lines = [];
    lines.push('지금 여긴 몇 년도? ' + data.dateLabel + (data.mode === 'archive' ? ' · 무작위' : ''));
    (data.rounds || []).forEach(function (r) {
      lines.push(roundEmoji(r) + ' ' + fmt(r.total));
    });
    lines.push(fmt(data.total) + ' / ' + fmt(data.max));
    if (data.url) lines.push(data.url);
    return lines.join('\n');
  }

  return {
    ROUND_MAX: ROUND_MAX,
    YEAR_MAX_POINTS: YEAR_MAX_POINTS,
    PLACE_MAX_POINTS: PLACE_MAX_POINTS,
    YEAR_MIN_GUESS: 1980,
    YEAR_MAX_GUESS: 2025,
    haversineKm: haversineKm,
    yearPoints: yearPoints,
    placePoints: placePoints,
    scoreRound: scoreRound,
    scoreRun: scoreRun,
    emojiFor: emojiFor,
    roundEmoji: roundEmoji,
    grade: grade,
    hashString: hashString,
    mulberry32: mulberry32,
    shuffle: shuffle,
    pickDaily: pickDaily,
    pickRandom: pickRandom,
    dateKeyKST: dateKeyKST,
    labelKST: labelKST,
    fmt: fmt,
    buildShareText: buildShareText
  };
});
