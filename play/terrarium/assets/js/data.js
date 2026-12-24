/* 작은 생태계 — 게임 데이터 (언어 중립)
 * 생물·소품·먹이의 구조와 조건만 담습니다. 이름·설명·힌트 같은 문구는
 * assets/i18n/{lang}.js 사전에 있고, 여기서는 id로 연결합니다.
 * 새 언어를 추가하려면 i18n/ja.js 처럼 같은 키 구조의 파일만 더하면 됩니다.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TData = factory();
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ── 날씨/시간대 ────────────────────────────────────────── */
  var WEATHERS = [
    { id: 'sun',  tint: '#ffe6b8', humidity: 52, light: 88 },
    { id: 'rain', tint: '#8fa6b5', humidity: 93, light: 34 },
    { id: 'night',tint: '#1b2740', humidity: 72, light: 7  },
    { id: 'fog',  tint: '#cfd6d2', humidity: 96, light: 42 },
    { id: 'snow', tint: '#dce8f2', humidity: 78, light: 56 }
  ];

  /* ── 배치 슬롯 (소품 5곳) ───────────────────────────────── */
  var SLOTS = [
    { id: 'groundL', x: 0.175, y: 0.765, tags: ['ground'] },
    { id: 'rock',    x: 0.485, y: 0.685, tags: ['rock'] },
    { id: 'groundR', x: 0.775, y: 0.775, tags: ['ground'] },
    { id: 'branch',  x: 0.715, y: 0.435, tags: ['branch'] },
    { id: 'water',   x: 0.860, y: 0.885, tags: ['water'] }
  ];

  /* ── 테라리움 4종 ────────────────────────────────────────
   * jar    : 유리병 외형 (jar 호리병 · bowl 둥근 어항 · hex 육각 · case 유리온실)
   * bg     : 낮/저녁 수채화 배경
   * cost   : 해금에 드는 이슬 (0이면 처음부터 열려 있음)
   * tags   : 이 병에 원래 있는 것 (기본 소품 태그)
   * pos    : 소품 다섯 자리의 기본 위치 (병마다 배치가 다릅니다)
   * floor  : 생물이 딛는 땅·물 범위 (병 안 비율 좌표)
   */
  var BIOMES = [
    {
      id: 'forest', emoji: '🌲', jar: 'jar', cost: 0, tags: ['damp'], accent: '#8fb06a',
      bg: { day: 'assets/sprites/pano-forest-day.jpg', dusk: 'assets/sprites/pano-forest-dusk.jpg' },
      pano: { horizon: 0.400, soil: 0.668, near: 0.580 },
      pos: { groundL: { x: 0.170, y: 0.858 }, rock: { x: 0.455, y: 0.820 }, groundR: { x: 0.775, y: 0.874 },
             branch: { x: 0.705, y: 0.862 }, water: { x: 0.860, y: 0.890 } },
      floor: { gy: [0.705, 0.895], gx: [0.075, 0.930], wx: [0.790, 0.935], wy: [0.858, 0.922] }
    },
    {
      id: 'pond', emoji: '🪷', jar: 'bowl', cost: 0, tags: ['water', 'damp', 'pond'], accent: '#6fb3b8',
      bg: { day: 'assets/sprites/pano-pond-day.jpg', dusk: 'assets/sprites/pano-pond-dusk.jpg' },
      pano: { horizon: 0.425, soil: 0.655, near: 0.570 },
      pos: { groundL: { x: 0.135, y: 0.846 }, rock: { x: 0.330, y: 0.812 }, groundR: { x: 0.268, y: 0.862 },
             branch: { x: 0.215, y: 0.852 }, water: { x: 0.800, y: 0.862 } },
      floor: { gy: [0.715, 0.880], gx: [0.030, 0.330], wx: [0.320, 0.945], wy: [0.700, 0.870] }
    },
    {
      id: 'desert', emoji: '🏜️', jar: 'hex', cost: 640, tags: ['dry'], accent: '#d09a5c',
      bg: { day: 'assets/sprites/pano-desert-day.jpg', dusk: 'assets/sprites/pano-desert-dusk.jpg' },
      pano: { horizon: 0.470, soil: 0.685, near: 0.595 },
      pos: { groundL: { x: 0.180, y: 0.860 }, rock: { x: 0.450, y: 0.822 }, groundR: { x: 0.730, y: 0.876 },
             branch: { x: 0.720, y: 0.866 }, water: { x: 0.858, y: 0.893 } },
      floor: { gy: [0.705, 0.895], gx: [0.070, 0.930], wx: [0.800, 0.930], wy: [0.856, 0.918] }
    },
    {
      id: 'snow', emoji: '❄️', jar: 'case', cost: 920, tags: ['snow', 'cold'], accent: '#9fc3dd',
      bg: { day: 'assets/sprites/pano-snow-day.jpg', dusk: 'assets/sprites/pano-snow-dusk.jpg' },
      pano: { horizon: 0.455, soil: 0.615, near: 0.560 },
      pos: { groundL: { x: 0.165, y: 0.848 }, rock: { x: 0.455, y: 0.814 }, groundR: { x: 0.760, y: 0.866 },
             branch: { x: 0.695, y: 0.854 }, water: { x: 0.825, y: 0.872 } },
      floor: { gy: [0.720, 0.890], gx: [0.070, 0.930], wx: [0.690, 0.900], wy: [0.630, 0.790] }
    }
  ];

  /* ── 기념품 ─────────────────────────────────────────────── */
  var SOUVENIRS = ['feather', 'acorncap', 'pebble', 'shell', 'scale', 'petal', 'fur', 'wing', 'moss', 'honey', 'reed', 'leafprint'];

  var GRADES = ['common', 'rare', 'legend'];

  /* ── 생물 도감 (53종) ─────────────────────────────────────
   * need.weather : 이 날씨에서만 나옴 ('any'면 아무 때나)
   * need.food    : 좋아하는 먹이 태그 (여럿이면 그중 하나)
   * need.prop    : 좋아하는 소품 태그
   * need.foodReq / need.propReq : 반드시 있어야 함
   * need.anytime: 조건 없이도(날씨만 맞으면) 나타나는 흔한 손님
   * art.form / art.c[] / art.fl[] : 캔버스 그림 파라미터
   */
  var SPECIES = [
    /* ── 흔한 손님 (27) ── */
    { id: 'snail', grade: 'common', kind: 'mollusk', gift: 'shell', need: { weather: ['any'], prop: ['damp'], anytime: true },
      art: { form: 'snail', zone: 'ground', s: 1.0, c: ['#c39a6b', '#e9d7b4', '#7a5537'], fl: [] } },
    { id: 'cat-namsan', grade: 'common', kind: 'mammal', gift: 'fur', need: { weather: ['sun', 'night', 'fog'], prop: ['city', 'hide'], food: ['fish'] },
      art: { form: 'mammal', zone: 'ground', s: 1.06, c: ['#e7d8c0', '#b07a4e', '#3a3330'], fl: ['catEars', 'curlTail', 'calico', 'whiskers'] } },
    { id: 'squirrel', grade: 'common', kind: 'mammal', gift: 'acorncap', need: { weather: ['sun', 'fog', 'snow'], prop: ['forest', 'hide'], food: ['nut'] },
      art: { form: 'mammal', zone: 'ground', s: 0.9, c: ['#b4703f', '#f0dfc2', '#6b3f22'], fl: ['roundEars', 'bushyTail', 'belly'] } },
    { id: 'pigeon', grade: 'common', kind: 'bird', gift: 'feather', need: { weather: ['any'], food: ['grain'], prop: ['city'], anytime: true },
      art: { form: 'bird', zone: 'ground', s: 0.95, c: ['#8d939b', '#5d6b7a', '#b9bfc6'], fl: ['shortBill'] } },
    { id: 'sparrow', grade: 'common', kind: 'bird', gift: 'feather', need: { weather: ['sun', 'fog'], food: ['seed'], prop: ['field', 'city'] },
      art: { form: 'bird', zone: 'ground', s: 0.8, c: ['#a9825c', '#e8d9c2', '#5f452c'], fl: ['shortBill', 'cheek'] } },
    { id: 'magpie', grade: 'common', kind: 'bird', gift: 'feather', need: { weather: ['sun', 'snow'], food: ['nut'], prop: ['city'] },
      art: { form: 'bird', zone: 'ground', s: 1.0, c: ['#f2f2ef', '#22262b', '#3a5f8a'], fl: ['longTail', 'shortBill'] } },
    { id: 'mallard', grade: 'common', kind: 'bird', gift: 'feather', need: { weather: ['rain', 'fog', 'snow'], food: ['fish'], foodReq: true, prop: ['water'] },
      art: { form: 'bird', zone: 'water', s: 1.12, c: ['#c9b79a', '#1f6b4f', '#e0b23c'], fl: ['duckBill', 'waterline'] } },
    { id: 'carp', grade: 'common', kind: 'fish', gift: 'scale', need: { weather: ['sun', 'rain', 'fog', 'night'], food: ['fish'], foodReq: true, prop: ['water'] },
      art: { form: 'fish', zone: 'water', s: 1.0, c: ['#a9803f', '#d8b46a', '#7a5a30'], fl: ['scales'] } },
    { id: 'goldfish', grade: 'common', kind: 'fish', gift: 'scale', need: { weather: ['sun'], food: ['fish'], foodReq: true, prop: ['water'] },
      art: { form: 'fish', zone: 'water', s: 0.85, c: ['#e07a35', '#f6c07a', '#c04d26'], fl: ['fanTail'] } },
    { id: 'loach', grade: 'common', kind: 'fish', gift: 'scale', need: { weather: ['rain'], food: ['fish'], foodReq: true, prop: ['water', 'damp'] },
      art: { form: 'fish', zone: 'water', s: 0.9, c: ['#7a6a4a', '#b9a77a', '#4a3f2c'], fl: ['longBody', 'whisker'] } },
    { id: 'greenfrog', grade: 'common', kind: 'amphibian', gift: 'moss', need: { weather: ['rain'], food: ['insect'], foodReq: true, prop: ['water', 'damp'] },
      art: { form: 'frog', zone: 'ground', s: 0.9, c: ['#6f9c4a', '#e8e2b8', '#3f6a2c'], fl: ['stripes'] } },
    { id: 'pondfrog', grade: 'common', kind: 'amphibian', gift: 'moss', need: { weather: ['rain', 'fog'], food: ['insect'], prop: ['water'] },
      art: { form: 'frog', zone: 'water', s: 1.0, c: ['#7d8f45', '#efe9c8', '#4f5f2a'], fl: ['spots'] } },
    { id: 'salamander', grade: 'common', kind: 'amphibian', gift: 'moss', need: { weather: ['rain'], food: ['insect'], prop: ['damp', 'forest'] },
      art: { form: 'salamander', zone: 'ground', s: 0.9, c: ['#c2905f', '#ffe7bd', '#8a5a35'], fl: ['spots'] } },
    { id: 'ladybug', grade: 'common', kind: 'insect', gift: 'wing', need: { weather: ['sun'], food: ['nectar'], prop: ['bloom', 'field'] },
      art: { form: 'ladybug', zone: 'ground', s: 0.9, c: ['#c8402f', '#242424', '#f4efe3'], fl: ['shellSpots'] } },
    { id: 'butterfly', grade: 'common', kind: 'insect', gift: 'wing', need: { weather: ['sun'], food: ['nectar'], prop: ['bloom'] },
      art: { form: 'butterfly', zone: 'air', s: 0.95, c: ['#f7f2e4', '#3a3a3a', '#d9c9a8'], fl: [] } },
    { id: 'dragonfly', grade: 'common', kind: 'insect', gift: 'wing', need: { weather: ['sun'], food: ['insect'], prop: ['water'] },
      art: { form: 'dragonfly', zone: 'air', s: 1.0, c: ['#4a7f8c', '#cfe6ea', '#2c4f5a'], fl: [] } },
    { id: 'ant', grade: 'common', kind: 'insect', gift: 'pebble', need: { weather: ['any'], food: ['sweet'], prop: ['field', 'city'], anytime: true },
      art: { form: 'ant', zone: 'ground', s: 0.8, c: ['#2f2620', '#5a4a3a', '#1c1712'], fl: [] } },
    { id: 'cricket', grade: 'common', kind: 'insect', gift: 'wing', need: { weather: ['night'], food: ['leaf'], foodReq: true, prop: ['field', 'damp'] },
      art: { form: 'cricket', zone: 'ground', s: 0.85, c: ['#3a3024', '#6b5a3a', '#241d15'], fl: [] } },
    { id: 'cicada', grade: 'common', kind: 'insect', gift: 'wing', need: { weather: ['sun'], prop: ['forest'], propReq: true },
      art: { form: 'cicada', zone: 'branch', s: 0.95, c: ['#4a4438', '#c9c2ae', '#2e2a22'], fl: [] } },
    { id: 'moss', grade: 'common', kind: 'plant', gift: 'leafprint', need: { weather: ['any'], prop: ['damp'], anytime: true },
      art: { form: 'moss', zone: 'flora', s: 1.0, c: ['#5f8a4a', '#8fb06a', '#3f6034'], fl: [] } },
    { id: 'fern', grade: 'common', kind: 'plant', gift: 'leafprint', need: { weather: ['rain', 'fog'], prop: ['damp', 'forest'] },
      art: { form: 'fern', zone: 'flora', s: 1.0, c: ['#3f6b3a', '#6f9a52', '#2c4f2a'], fl: [] } },
    { id: 'dandelion', grade: 'common', kind: 'plant', gift: 'petal', need: { weather: ['sun'], prop: ['field'] },
      art: { form: 'flower', zone: 'flora', s: 0.85, c: ['#e8c53a', '#5e7a3a', '#f6efc8'], fl: ['dandelion'] } },
    { id: 'camellia', grade: 'common', kind: 'plant', gift: 'petal', need: { weather: ['snow', 'fog'], prop: ['forest'] },
      art: { form: 'flower', zone: 'flora', s: 1.05, c: ['#b23a3a', '#2f4f35', '#f0d9c0'], fl: ['shrub', 'glossy'] } },
    { id: 'forsythia', grade: 'common', kind: 'plant', gift: 'petal', need: { weather: ['sun'], prop: ['city'] },
      art: { form: 'flower', zone: 'flora', s: 0.95, c: ['#e8c33a', '#5a7a3a', '#f6efb8'], fl: ['shrub'] } },
    { id: 'azalea', grade: 'common', kind: 'plant', gift: 'petal', need: { weather: ['sun', 'fog'], prop: ['forest'] },
      art: { form: 'flower', zone: 'flora', s: 0.9, c: ['#d66a8a', '#3f6034', '#f4d9e0'], fl: ['shrub'] } },
    { id: 'silvergrass', grade: 'common', kind: 'plant', gift: 'reed', need: { weather: ['fog', 'snow'], prop: ['field'] },
      art: { form: 'reed', zone: 'flora', s: 1.0, c: ['#c9b98a', '#e0d4b0', '#8a7a55'], fl: ['plume'] } },
    { id: 'waterhyacinth', grade: 'common', kind: 'plant', gift: 'petal', need: { weather: ['rain'], prop: ['water'] },
      art: { form: 'waterplant', zone: 'flora', s: 0.9, c: ['#5f8a5a', '#b48ac9', '#3f6034'], fl: ['float'] } },

    /* ── 드문 손님 (18) ── */
    { id: 'firefly', grade: 'rare', kind: 'insect', gift: 'wing', need: { weather: ['night'], food: ['sweet'], foodReq: true, prop: ['damp', 'water', 'night'] },
      art: { form: 'firefly', zone: 'air', s: 0.85, c: ['#2a2a22', '#c8e878', '#141410'], fl: ['glow'] } },
    { id: 'otter', grade: 'rare', kind: 'mammal', gift: 'pebble', need: { weather: ['rain', 'fog'], food: ['fish'], foodReq: true, prop: ['water'] },
      art: { form: 'mammal', zone: 'water', s: 1.05, c: ['#6b4a35', '#c9a87a', '#3f2c1e'], fl: ['roundEars', 'whiskers', 'swim'] } },
    { id: 'bear-cub', grade: 'rare', kind: 'mammal', gift: 'honey', need: { weather: ['fog'], food: ['sweet'], prop: ['forest'] },
      art: { form: 'mammal', zone: 'ground', s: 0.95, c: ['#3a2f28', '#e8d9b8', '#241d18'], fl: ['roundEars', 'band', 'stubTail'] } },
    { id: 'fox', grade: 'rare', kind: 'mammal', gift: 'fur', need: { weather: ['snow', 'fog'], food: ['fruit', 'nut'], prop: ['forest'] },
      art: { form: 'mammal', zone: 'ground', s: 1.0, c: ['#c96a3a', '#f2e3cf', '#3a2a20'], fl: ['longEars', 'bushyTail', 'whiteTip', 'darkLegs'] } },
    { id: 'raccoon', grade: 'rare', kind: 'mammal', gift: 'fur', need: { weather: ['night'], food: ['fish', 'fruit'], prop: ['city'] },
      art: { form: 'mammal', zone: 'ground', s: 0.95, c: ['#8a8378', '#2f2f2f', '#d9d2c2'], fl: ['roundEars', 'mask', 'bushyTail'] } },
    { id: 'gorani', grade: 'rare', kind: 'mammal', gift: 'reed', need: { weather: ['fog'], food: ['leaf'], prop: ['field'] },
      art: { form: 'mammal', zone: 'ground', s: 1.12, c: ['#8a6a4a', '#e3d3b8', '#4a3626'], fl: ['longEars', 'longSnout', 'stubTail', 'mask'] } },
    { id: 'flying-squirrel', grade: 'rare', kind: 'mammal', gift: 'acorncap', need: { weather: ['night'], food: ['nut'], prop: ['forest', 'hide'] },
      art: { form: 'mammal', zone: 'branch', s: 0.85, c: ['#7a6a5a', '#d9c9b0', '#4a3f34'], fl: ['roundEars', 'bushyTail', 'membrane', 'bigEyes'] } },
    { id: 'kingfisher', grade: 'rare', kind: 'bird', gift: 'feather', need: { weather: ['sun'], food: ['fish'], foodReq: true, prop: ['water'] },
      art: { form: 'bird', zone: 'water', s: 0.9, c: ['#2f7fa8', '#e8a94a', '#e6e0cf'], fl: ['longBill', 'shortTail'] } },
    { id: 'kestrel', grade: 'rare', kind: 'bird', gift: 'feather', need: { weather: ['sun'], prop: ['city', 'hide'], propReq: true },
      art: { form: 'bird', zone: 'branch', s: 1.0, c: ['#b07a4a', '#6b4a33', '#7a8a9a'], fl: ['hookedBill', 'fanTail'] } },
    { id: 'toad', grade: 'rare', kind: 'amphibian', gift: 'moss', need: { weather: ['rain'], food: ['insect'], prop: ['damp'] },
      art: { form: 'frog', zone: 'ground', s: 1.1, c: ['#8a7a4a', '#e0d4b0', '#5a4f2f'], fl: ['spots', 'toad'] } },
    { id: 'narrowfrog', grade: 'rare', kind: 'amphibian', gift: 'moss', need: { weather: ['rain', 'night'], food: ['insect'], prop: ['field', 'water'] },
      art: { form: 'frog', zone: 'ground', s: 0.72, c: ['#a89a5a', '#efe9c8', '#6f6335'], fl: ['spots'] } },
    { id: 'tail-salamander', grade: 'rare', kind: 'amphibian', gift: 'moss', need: { weather: ['rain'], prop: ['forest', 'damp'], propReq: true },
      art: { form: 'salamander', zone: 'ground', s: 1.0, c: ['#b07a52', '#ffdca8', '#7a4a2c'], fl: ['longTail', 'spots'] } },
    { id: 'mandarin-fish', grade: 'rare', kind: 'fish', gift: 'scale', need: { weather: ['sun'], food: ['fish'], foodReq: true, prop: ['water'] },
      art: { form: 'fish', zone: 'water', s: 1.0, c: ['#c9b06a', '#3a3a2a', '#8a7a45'], fl: ['bars', 'spinyFin'] } },
    { id: 'bitterling', grade: 'rare', kind: 'fish', gift: 'scale', need: { weather: ['sun'], food: ['fish'], foodReq: true, prop: ['water'] },
      art: { form: 'fish', zone: 'water', s: 0.72, c: ['#c9a07a', '#d86a5a', '#8a6a4a'], fl: ['redFin'] } },
    { id: 'longhorn', grade: 'rare', kind: 'insect', gift: 'wing', need: { weather: ['night'], prop: ['forest'], propReq: true },
      art: { form: 'longhorn', zone: 'branch', s: 1.1, c: ['#4a3a2a', '#e8e0c9', '#2a2018'], fl: ['longAntennae', 'spots'] } },
    { id: 'swallow', grade: 'rare', kind: 'bird', gift: 'feather', need: { weather: ['sun'], food: ['insect'], foodReq: true, prop: ['city'] },
      art: { form: 'bird', zone: 'air', s: 0.85, c: ['#2f3a4a', '#e8d9c2', '#c96a4a'], fl: ['forkTail', 'shortBill'] } },
    { id: 'oriole', grade: 'rare', kind: 'bird', gift: 'feather', need: { weather: ['sun'], food: ['fruit'], foodReq: true, prop: ['forest'] },
      art: { form: 'bird', zone: 'branch', s: 0.95, c: ['#e0b93a', '#2a2a24', '#f0e0a0'], fl: ['longBill', 'longTail'] } },
    { id: 'diving-beetle', grade: 'rare', kind: 'insect', gift: 'wing', need: { weather: ['night'], food: ['insect'], foodReq: true, prop: ['water'] },
      art: { form: 'waterbeetle', zone: 'water', s: 0.95, c: ['#3a4a3a', '#c9b06a', '#1f2a20'], fl: [] } },

    /* ── 전설 (8) ── */
    { id: 'bear-mother', grade: 'legend', kind: 'mammal', gift: 'honey', need: { weather: ['fog', 'night'], food: ['sweet'], foodReq: true, prop: ['forest'], propReq: true },
      art: { form: 'mammal', zone: 'ground', s: 1.35, c: ['#2f2620', '#e8d9b8', '#1c1612'], fl: ['roundEars', 'band', 'stubTail', 'heavy'] } },
    { id: 'jewel-beetle', grade: 'legend', kind: 'insect', gift: 'wing', need: { weather: ['sun'], prop: ['forest'], propReq: true },
      art: { form: 'beetle', zone: 'branch', s: 1.0, c: ['#7a3a8a', '#3aa87a', '#2a1a3a'], fl: ['iridescent'] } },
    { id: 'crested-ibis', grade: 'legend', kind: 'bird', gift: 'feather', need: { weather: ['fog'], food: ['fish'], foodReq: true, prop: ['water'] },
      art: { form: 'bird', zone: 'water', s: 1.15, c: ['#f2e6df', '#c94a4a', '#f0c9c9'], fl: ['longBill', 'crest', 'longLegs'] } },
    { id: 'serow', grade: 'legend', kind: 'mammal', gift: 'fur', need: { weather: ['snow'], prop: ['hide'], propReq: true },
      art: { form: 'mammal', zone: 'ground', s: 1.2, c: ['#6a5a48', '#e0d4b8', '#3a3028'], fl: ['horns', 'longSnout', 'heavy'] } },
    { id: 'late-firefly', grade: 'legend', kind: 'insect', gift: 'wing', need: { weather: ['night'], food: ['sweet'], foodReq: true, prop: ['water'] },
      art: { form: 'firefly', zone: 'air', s: 1.0, c: ['#3a3020', '#e8d06a', '#1c1810'], fl: ['glow', 'late'] } },
    { id: 'golden-carp', grade: 'legend', kind: 'fish', gift: 'scale', need: { weather: ['rain'], food: ['fish'], foodReq: true, prop: ['water', 'pond'] },
      art: { form: 'fish', zone: 'water', s: 1.25, c: ['#d8b04a', '#f2d98a', '#a87f2a'], fl: ['longBody', 'golden', 'whisker'] } },
    { id: 'moon-moss', grade: 'legend', kind: 'plant', gift: 'leafprint', need: { weather: ['night', 'fog'], prop: ['damp'], propReq: true },
      art: { form: 'moss', zone: 'flora', s: 1.2, c: ['#8aa8a0', '#cfe0d4', '#5f7a72'], fl: ['moonlit'] } },
    { id: 'tiger', grade: 'legend', kind: 'mammal', gift: 'fur', need: { weather: ['snow', 'night'], prop: ['forest', 'hide'], propReq: true },
      art: { form: 'mammal', zone: 'ground', s: 1.4, c: ['#d88a3a', '#f2e3cf', '#2a2018'], fl: ['roundEars', 'longTail', 'stripes', 'whiskers', 'heavy'] } },

    /* ── 연못 병 손님 ── */
    { id: 'water-strider', grade: 'common', kind: 'insect', gift: 'wing', need: { weather: ['sun', 'rain'], prop: ['water', 'pond'] },
      art: { form: 'ant', zone: 'water', s: 0.8, c: ['#4a4038', '#8a7a63', '#2a241e'], fl: [] } },
    { id: 'lotus', grade: 'common', kind: 'plant', gift: 'petal', need: { weather: ['sun', 'rain'], prop: ['water', 'pond'], propReq: true },
      art: { form: 'waterplant', zone: 'flora', s: 0.95, c: ['#e6a8bc', '#5f8a5a', '#c96a86'], fl: ['float'] } },
    { id: 'koi', grade: 'rare', kind: 'fish', gift: 'scale', need: { weather: ['sun', 'rain'], food: ['fish'], foodReq: true, prop: ['pond', 'water'] },
      art: { form: 'fish', zone: 'water', s: 1.15, c: ['#f2e6da', '#e0703a', '#c94a2a'], fl: ['longBody', 'fanTail'] } },

    /* ── 사막 병 손님 ── */
    { id: 'fennec', grade: 'rare', kind: 'mammal', gift: 'fur', need: { weather: ['sun', 'night'], prop: ['dry', 'sand'] },
      art: { form: 'mammal', zone: 'ground', s: 0.95, c: ['#e8cfa6', '#f6ecd8', '#4a382a'], fl: ['longEars', 'bushyTail', 'whiteTip', 'bigEyes'] } },
    { id: 'sand-lizard', grade: 'common', kind: 'reptile', gift: 'scale', need: { weather: ['sun'], prop: ['dry', 'sand', 'stone'] },
      art: { form: 'salamander', zone: 'ground', s: 0.85, c: ['#c9a86a', '#efe0b8', '#7a5f3a'], fl: ['longTail', 'spots'] } },
    { id: 'scorpion', grade: 'rare', kind: 'insect', gift: 'shell', need: { weather: ['sun', 'night'], prop: ['dry', 'hide'], propReq: true },
      art: { form: 'beetle', zone: 'ground', s: 0.9, c: ['#d9b06a', '#efe0b8', '#8a6a3a'], fl: [] } },
    { id: 'cactus', grade: 'common', kind: 'plant', gift: 'petal', need: { weather: ['sun'], prop: ['dry', 'sand'] },
      art: { form: 'flower', zone: 'flora', s: 1.0, c: ['#c76a86', '#6f9a5a', '#f0dcc8'], fl: ['shrub'] } },
    { id: 'sand-beetle', grade: 'common', kind: 'insect', gift: 'wing', need: { weather: ['sun', 'night'], prop: ['dry', 'sand'], food: ['insect'] },
      art: { form: 'beetle', zone: 'ground', s: 0.85, c: ['#3a3028', '#6b5a44', '#201a14'], fl: [] } },

    /* ── 설원 병 손님 ── */
    { id: 'stoat', grade: 'rare', kind: 'mammal', gift: 'fur', need: { weather: ['snow', 'fog'], food: ['insect', 'fish'], prop: ['snow', 'cold', 'hide'] },
      art: { form: 'mammal', zone: 'ground', s: 0.92, c: ['#f6f4ee', '#e8e4da', '#2a2622'], fl: ['roundEars', 'stubTail', 'longBody', 'blackTip'] } },
    { id: 'snowy-owl', grade: 'rare', kind: 'bird', gift: 'feather', need: { weather: ['snow', 'night'], prop: ['snow', 'cold'], propReq: true },
      art: { form: 'bird', zone: 'branch', s: 1.05, c: ['#f4f2ec', '#d9d6cc', '#e0b04a'], fl: ['hookedBill', 'roundHead', 'fanTail'] } },
    { id: 'arctic-hare', grade: 'common', kind: 'mammal', gift: 'fur', need: { weather: ['snow'], prop: ['snow'] },
      art: { form: 'mammal', zone: 'ground', s: 0.9, c: ['#f8f6f0', '#e6e2d8', '#3a332e'], fl: ['longEars', 'stubTail', 'heavy'] } },
    { id: 'pine-sapling', grade: 'common', kind: 'plant', gift: 'leafprint', need: { weather: ['snow', 'fog'], prop: ['snow', 'cold'] },
      art: { form: 'fern', zone: 'flora', s: 1.05, c: ['#3f5f4a', '#dfe8ea', '#2c4a38'], fl: [] } },
    { id: 'boar', grade: 'rare', kind: 'mammal', gift: 'fur', need: { weather: ['snow', 'fog'], food: ['nut', 'fruit'], prop: ['forest'] },
      art: { form: 'mammal', zone: 'ground', s: 1.12, c: ['#5a4636', '#a8886a', '#2a1f16'], fl: ['roundEars', 'stubTail', 'longSnout', 'heavy', 'stripes'] } },
    { id: 'mistletoe', grade: 'common', kind: 'plant', gift: 'petal', need: { weather: ['snow', 'fog'], prop: ['forest'] },
      art: { form: 'flower', zone: 'flora', s: 0.95, c: ['#f4f0e4', '#5a7a48', '#d8b48a'], fl: ['shrub'] } },

    /* ── 하늘 · 땅속 층 손님 ───────────────────────────────── */
    { id: 'honeybee', grade: 'common', kind: 'insect', gift: 'honey', layer: 'sky',
      need: { weather: ['sun'], food: ['nectar', 'sweet'], prop: ['bloom', 'field'] },
      art: { form: 'ant', zone: 'sky', s: 0.8, c: ['#e0a83a', '#3a3024', '#8a6a2a'], fl: [] } },
    { id: 'swift', grade: 'rare', kind: 'bird', gift: 'feather', layer: 'sky',
      need: { weather: ['sun', 'rain'], prop: ['forest', 'city'] },
      art: { form: 'bird', zone: 'sky', s: 0.9, c: ['#4a443c', '#cfc7b4', '#2a2520'], fl: ['forkTail', 'shortBill'] } },
    { id: 'sky-lark', grade: 'common', kind: 'bird', gift: 'feather', layer: 'sky',
      need: { weather: ['sun'], prop: ['field', 'dry'] },
      art: { form: 'bird', zone: 'sky', s: 0.85, c: ['#a88a5e', '#efe4c8', '#5f4a30'], fl: ['shortBill', 'crest'] } },
    { id: 'snow-bunting', grade: 'common', kind: 'bird', gift: 'feather', layer: 'sky',
      need: { weather: ['snow'], prop: ['snow', 'field'] },
      art: { form: 'bird', zone: 'sky', s: 0.85, c: ['#f4f2ea', '#d8cba8', '#2f2b26'], fl: ['shortBill'] } },
    { id: 'earthworm', grade: 'common', kind: 'worm', gift: 'pebble', layer: 'under',
      need: { weather: ['rain', 'fog'], prop: ['damp', 'forest'] },
      art: { form: 'worm', zone: 'under', s: 1.0, c: ['#c07a62', '#e8cdbd', '#6a4636'], fl: [] } },
    { id: 'mole', grade: 'rare', kind: 'mammal', gift: 'pebble', layer: 'under',
      need: { weather: ['any'], food: ['insect'], prop: ['damp', 'field'] },
      art: { form: 'mammal', zone: 'under', s: 0.95, c: ['#4a423a', '#d8c4b0', '#241d18'], fl: ['roundEars', 'stubTail', 'longSnout'] } },
    { id: 'crayfish', grade: 'common', kind: 'crustacean', gift: 'shell', layer: 'under',
      need: { weather: ['rain', 'fog'], prop: ['water', 'pond'] },
      art: { form: 'beetle', zone: 'deepwater', s: 0.95, c: ['#a8503a', '#e0a080', '#5a2a1c'], fl: [] } },
    { id: 'cave-cricket', grade: 'common', kind: 'insect', gift: 'wing', layer: 'under',
      need: { weather: ['night', 'fog'], prop: ['stone', 'hide'] },
      art: { form: 'cricket', zone: 'under', s: 0.85, c: ['#a89470', '#d8c8a8', '#5a4a34'], fl: [] } },
    { id: 'ice-fish', grade: 'common', kind: 'fish', gift: 'scale', layer: 'under',
      need: { weather: ['snow'], prop: ['cold', 'snow', 'water'] },
      art: { form: 'fish', zone: 'deepwater', s: 0.8, c: ['#cfdce4', '#eef6fa', '#7a8f9e'], fl: ['longBody'] } },
    { id: 'sand-swimmer', grade: 'rare', kind: 'reptile', gift: 'scale', layer: 'under',
      need: { weather: ['sun', 'night'], prop: ['sand', 'dry'] },
      art: { form: 'salamander', zone: 'under', s: 0.85, c: ['#d8bc84', '#f2e4c0', '#8a6f45'], fl: ['longTail', 'spots'] } },

    /* ── 숨은 손님 — 비밀 조합으로만 찾아옵니다 ────────────── */
    { id: 'glass-frog', grade: 'legend', kind: 'amphibian', gift: 'moss', secret: true,
      need: { weather: ['rain'], time: 'night', food: ['insect'], prop: ['water'], foodReq: true, propReq: true },
      art: { form: 'frog', zone: 'ground', s: 0.82, c: ['#bfe0c4', '#f2f8ee', '#6f9a80'], fl: ['spots'] } },
    { id: 'moon-squirrel', grade: 'legend', kind: 'mammal', gift: 'acorncap', secret: true,
      need: { weather: ['night'], food: ['nut'], prop: ['forest', 'bloom'], foodReq: true, propReq: true },
      art: { form: 'mammal', zone: 'canopy', s: 0.9, c: ['#c8c8d0', '#f0eee6', '#5a5a66'], fl: ['roundEars', 'bushyTail', 'bigEyes'] } },
    { id: 'emperor-dragonfly', grade: 'legend', kind: 'insect', gift: 'wing', secret: true,
      need: { weather: ['sun'], time: 'day', food: ['fish'], prop: ['pond'], foodReq: true, propReq: true },
      art: { form: 'dragonfly', zone: 'sky', s: 1.2, c: ['#2f7f8a', '#cfeef0', '#1f4f5a'], fl: [] } },
    { id: 'pearl-mussel', grade: 'legend', kind: 'shell', gift: 'shell', secret: true,
      need: { weather: ['rain'], food: ['seed'], prop: ['water'], foodReq: true, propReq: true },
      art: { form: 'beetle', zone: 'deepwater', s: 0.85, c: ['#e8d8d0', '#f8f0ea', '#8a7a74'], fl: [] } },
    { id: 'mirage-beetle', grade: 'legend', kind: 'insect', gift: 'wing', secret: true,
      need: { weather: ['sun'], time: 'day', food: ['insect'], prop: ['hide'], foodReq: true, propReq: true },
      art: { form: 'beetle', zone: 'ground', s: 1.0, c: ['#b07a3a', '#e8d08a', '#4a2f6a'], fl: ['iridescent'] } },
    { id: 'sand-cat', grade: 'legend', kind: 'mammal', gift: 'fur', secret: true,
      need: { weather: ['night'], food: ['fish'], prop: ['dry', 'stone'], foodReq: true, propReq: true },
      art: { form: 'mammal', zone: 'ground', s: 1.0, c: ['#d8c8a8', '#f2ead8', '#6a5a44'], fl: ['roundEars', 'longTail', 'whiskers'] } },
    { id: 'silver-fox', grade: 'legend', kind: 'mammal', gift: 'fur', secret: true,
      need: { weather: ['snow'], time: 'night', food: ['sweet'], prop: ['cold'], foodReq: true, propReq: true },
      art: { form: 'mammal', zone: 'ground', s: 1.0, c: ['#dfe3e8', '#f8fafa', '#5a6270'], fl: ['longEars', 'bushyTail', 'whiteTip'] } },
    { id: 'aurora-bunting', grade: 'legend', kind: 'bird', gift: 'feather', secret: true,
      need: { weather: ['snow'], time: 'night', food: ['seed'], prop: ['cold', 'snow'], foodReq: true, propReq: true },
      art: { form: 'bird', zone: 'canopy', s: 0.9, c: ['#cfe6c8', '#f2f8e8', '#6f8a6a'], fl: ['shortBill', 'crest'] } },

    /* ── 교배로만 태어나는 히든 종 (7) ─────────────────────
     * 두 성체를 교배했을 때 정해진 조합에서만 나옵니다.
     * 들에서는 절대 저절로 찾아오지 않습니다(hybrid: true). */
    { id: 'glow-moth', grade: 'rare', kind: 'insect', gift: 'wing', hybrid: true,
      need: { weather: ['any'] },
      art: { form: 'butterfly', zone: 'air', s: 1.0, c: ['#efe8c8', '#e8d06a', '#c9a24a'], fl: ['glow'] } },
    { id: 'aurora-carp', grade: 'legend', kind: 'fish', gift: 'scale', hybrid: true,
      need: { weather: ['any'] },
      art: { form: 'fish', zone: 'water', s: 1.15, c: ['#8fd8d0', '#e8b93a', '#3a6a8a'], fl: ['longBody', 'fanTail', 'golden'] } },
    { id: 'moon-hare', grade: 'rare', kind: 'mammal', gift: 'fur', hybrid: true,
      need: { weather: ['any'] },
      art: { form: 'mammal', zone: 'ground', s: 0.98, c: ['#eef0f6', '#f8f8ff', '#6a6a8a'], fl: ['longEars', 'stubTail', 'bigEyes'] } },
    { id: 'frost-owl', grade: 'rare', kind: 'bird', gift: 'feather', hybrid: true,
      need: { weather: ['any'] },
      art: { form: 'bird', zone: 'branch', s: 1.02, c: ['#eef4fa', '#c9d8e8', '#e0b04a'], fl: ['hookedBill', 'roundHead', 'fanTail'] } },
    { id: 'glass-salamander', grade: 'rare', kind: 'amphibian', gift: 'moss', hybrid: true,
      need: { weather: ['any'] },
      art: { form: 'salamander', zone: 'ground', s: 0.95, c: ['#bfe0d4', '#f2f8ee', '#6f9a80'], fl: ['longTail', 'spots'] } },
    { id: 'prism-beetle', grade: 'rare', kind: 'insect', gift: 'wing', hybrid: true,
      need: { weather: ['any'] },
      art: { form: 'beetle', zone: 'branch', s: 1.05, c: ['#7a3a8a', '#3aa87a', '#2a1a3a'], fl: ['iridescent', 'longAntennae', 'spots'] } },
    { id: 'pearl-snail', grade: 'rare', kind: 'mollusk', gift: 'shell', hybrid: true,
      need: { weather: ['any'] },
      art: { form: 'snail', zone: 'ground', s: 1.08, c: ['#f2ece2', '#e8d8d0', '#a89a90'], fl: [] } }
  ];

  /* ── 교배 조합 레시피 ─────────────────────────────────────
   * a × b → out. 그 밖의 같은 종류끼리는 한쪽 종으로 태어납니다.
   */
  var HYBRIDS = [
    { a: 'butterfly', b: 'firefly', out: 'glow-moth', chance: 0.62 },
    { a: 'carp', b: 'koi', out: 'aurora-carp', chance: 0.55 },
    { a: 'squirrel', b: 'fox', out: 'moon-hare', chance: 0.6 },
    { a: 'snowy-owl', b: 'magpie', out: 'frost-owl', chance: 0.6 },
    { a: 'tail-salamander', b: 'greenfrog', out: 'glass-salamander', chance: 0.58 },
    { a: 'longhorn', b: 'ladybug', out: 'prism-beetle', chance: 0.58 },
    { a: 'snail', b: 'pearl-mussel', out: 'pearl-snail', chance: 0.5 }
  ];


  /* ── 테라리움별 생물 분포 ─────────────────────────────────
   * 적지 않은 생물은 숲·연못·설원 어디서나 찾아옵니다.
   * 연못 생물은 숲·연못에, 겨울 생물은 숲·설원에, 사막 생물은 사막에만.
   */
  var BIO_POND = ['mallard', 'carp', 'goldfish', 'loach', 'pondfrog', 'greenfrog', 'dragonfly',
    'waterhyacinth', 'diving-beetle', 'kingfisher', 'otter', 'mandarin-fish', 'bitterling',
    'golden-carp', 'crested-ibis', 'water-strider', 'lotus', 'koi'];
  var BIO_POND_SNOW = ['mallard', 'otter', 'crested-ibis'];
  var BIO_SNOW = ['magpie', 'camellia', 'fox', 'serow', 'tiger', 'silvergrass', 'flying-squirrel',
    'raccoon', 'bear-cub', 'moon-moss', 'longhorn', 'stoat', 'snowy-owl', 'arctic-hare', 'pine-sapling',
    'snow-bunting', 'ice-fish', 'silver-fox', 'aurora-bunting', 'boar', 'mistletoe'];
  var BIO_DESERT = ['fennec', 'sand-lizard', 'scorpion', 'cactus', 'sand-beetle',
    'sky-lark', 'sand-swimmer', 'mirage-beetle', 'sand-cat'];
  var BIO_FOREST = ['earthworm', 'mole', 'glass-frog', 'moon-squirrel'];
  var BIO_ALL = ['ant', 'pigeon', 'butterfly', 'kestrel', 'honeybee', 'cave-cricket'];
  var BIO_BY_ID = {};
  SPECIES.forEach(function (sp) { BIO_BY_ID[sp.id] = ['forest', 'pond', 'snow']; });
  BIO_POND.forEach(function (id) { if (BIO_BY_ID[id]) BIO_BY_ID[id] = ['forest', 'pond']; });
  BIO_POND_SNOW.forEach(function (id) { if (BIO_BY_ID[id]) BIO_BY_ID[id] = ['forest', 'pond', 'snow']; });
  ['swift', 'crayfish', 'emperor-dragonfly', 'pearl-mussel'].forEach(function (id) { if (BIO_BY_ID[id]) BIO_BY_ID[id] = ['forest', 'pond']; });
  BIO_FOREST.forEach(function (id) { if (BIO_BY_ID[id]) BIO_BY_ID[id] = ['forest']; });
  BIO_SNOW.forEach(function (id) { if (BIO_BY_ID[id]) BIO_BY_ID[id] = ['forest', 'snow']; });
  BIO_DESERT.forEach(function (id) { if (BIO_BY_ID[id]) BIO_BY_ID[id] = ['desert']; });
  BIO_ALL.forEach(function (id) { if (BIO_BY_ID[id]) BIO_BY_ID[id] = ['forest', 'pond', 'desert', 'snow']; });
  SPECIES.forEach(function (sp) { sp.bio = BIO_BY_ID[sp.id].slice(); });

  /* ── 상점: 소품 15 + 먹이 12 = 27종 ─────────────────────── */
  var ITEMS = [
    /* 소품 */
    { id: 'mossrock', type: 'prop', price: 40, tags: ['hide', 'damp'], slots: ['ground', 'rock'], icon: { f: 'rock', c: ['#8c8f7e', '#5f7a4a'] } },
    { id: 'pebbles', type: 'prop', price: 55, tags: ['water'], slots: ['ground', 'water'], icon: { f: 'pebbles', c: ['#a9a79a', '#7c7a6e'] } },
    { id: 'waterwheel', type: 'prop', price: 130, tags: ['water'], slots: ['water'], icon: { f: 'wheel', c: ['#b08a52', '#7a6a45'] } },
    { id: 'pond', type: 'prop', price: 170, tags: ['water', 'pond'], slots: ['water'], icon: { f: 'pond', c: ['#6f9aa8', '#4a6f7a'] } },
    { id: 'eave', type: 'prop', price: 95, tags: ['hide', 'city'], slots: ['rock', 'branch'], icon: { f: 'eave', c: ['#5a5a58', '#3a3a38'] } },
    { id: 'tile', type: 'prop', price: 35, tags: ['hide', 'city'], slots: ['ground', 'rock'], icon: { f: 'tile', c: ['#8a8a86', '#5a5a58'] } },
    { id: 'nest', type: 'prop', price: 75, tags: ['hide', 'forest'], slots: ['branch'], icon: { f: 'nest', c: ['#a8875a', '#6b5232'] } },
    { id: 'fernpot', type: 'prop', price: 45, tags: ['forest', 'damp'], slots: ['ground', 'rock'], icon: { f: 'fernpot', c: ['#b07a52', '#3f6b3a'] } },
    { id: 'mushrooms', type: 'prop', price: 50, tags: ['forest', 'damp'], slots: ['ground', 'rock'], icon: { f: 'mushroom', c: ['#c9624a', '#f0e0cf'] } },
    { id: 'cherry', type: 'prop', price: 80, tags: ['bloom', 'forest'], slots: ['branch'], icon: { f: 'cherry', c: ['#e8a8b8', '#6b5236'] } },
    { id: 'camellia-branch', type: 'prop', price: 85, tags: ['bloom', 'forest'], slots: ['branch'], icon: { f: 'camellia', c: ['#b23a3a', '#2f4f35'] } },
    { id: 'reeds', type: 'prop', price: 40, tags: ['field', 'water'], slots: ['water', 'ground'], icon: { f: 'reed', c: ['#b0a06a', '#e0d4b0'] } },
    { id: 'silvergrass-prop', type: 'prop', price: 45, tags: ['field'], slots: ['ground'], icon: { f: 'grass', c: ['#c9b98a', '#e0d4b0'] } },
    { id: 'lamp', type: 'prop', price: 90, tags: ['night'], slots: ['ground', 'rock'], icon: { f: 'lamp', c: ['#9a968a', '#e8c878'] } },
    { id: 'stone-tower', type: 'prop', price: 65, tags: ['hide', 'field'], slots: ['ground', 'rock'], icon: { f: 'stones', c: ['#9a968a', '#6e6a60'] } },
    /* 소품 — 연못 병 */
    { id: 'lilypad', type: 'prop', price: 90, tags: ['water', 'pond', 'bloom'], slots: ['water'], icon: { f: 'pond', c: ['#6f9a68', '#e6a8bc'] } },
    { id: 'waterweed', type: 'prop', price: 55, tags: ['water', 'pond', 'damp'], slots: ['water', 'ground'], icon: { f: 'reed', c: ['#5f8a5a', '#8fb06a'] } },
    { id: 'mossy-stone', type: 'prop', price: 60, tags: ['hide', 'damp', 'pond', 'stone'], slots: ['ground', 'rock'], icon: { f: 'rock', c: ['#8a8f7e', '#5f8a4a'] } },
    /* 소품 — 사막 병 */
    { id: 'desert-rock', type: 'prop', price: 55, tags: ['hide', 'dry', 'stone'], slots: ['ground', 'rock'], icon: { f: 'rock', c: ['#b06a45', '#8a4a2a'] } },
    { id: 'dry-branch', type: 'prop', price: 45, tags: ['dry', 'hide'], slots: ['branch', 'ground'], icon: { f: 'cherry', c: ['#c9b898', '#a89474'] } },
    { id: 'cactus-pot', type: 'prop', price: 60, tags: ['dry', 'bloom'], slots: ['ground', 'rock'], icon: { f: 'fernpot', c: ['#b07a52', '#6f9a5a'] } },
    /* 소품 — 설원 병 */
    { id: 'snowman', type: 'prop', price: 70, tags: ['snow', 'hide'], slots: ['ground', 'rock'], icon: { f: 'stones', c: ['#f2f4f6', '#2a2622'] } },
    { id: 'ice-block', type: 'prop', price: 65, tags: ['snow', 'cold', 'hide'], slots: ['ground', 'rock'], icon: { f: 'rock', c: ['#cfe2ee', '#9fbfd4'] } },
    { id: 'snow-pine', type: 'prop', price: 75, tags: ['snow', 'cold', 'forest', 'hide'], slots: ['ground', 'branch'], icon: { f: 'cherry', c: ['#3f5f4a', '#e8eef2'] } },
    /* 먹이 */
    { id: 'anchovy', type: 'food', price: 15, tags: ['fish'], icon: { f: 'fish', c: ['#c9c2b0', '#8a8578'] } },
    { id: 'mealworm', type: 'food', price: 22, tags: ['insect'], icon: { f: 'worm', c: ['#d9b06a', '#a87f45'] } },
    { id: 'honey', type: 'food', price: 25, tags: ['sweet'], icon: { f: 'honey', c: ['#e0a53a', '#8a6a2a'] } },
    { id: 'acorn', type: 'food', price: 20, tags: ['nut'], icon: { f: 'acorn', c: ['#b08a52', '#6b4f2e'] } },
    { id: 'apple', type: 'food', price: 30, tags: ['fruit'], icon: { f: 'apple', c: ['#c94a3a', '#7a3a2a'] } },
    { id: 'leaf', type: 'food', price: 10, tags: ['leaf'], icon: { f: 'leaf', c: ['#6f9a52', '#3f6b3a'] } },
    { id: 'seeds', type: 'food', price: 18, tags: ['seed'], icon: { f: 'seed', c: ['#d0b980', '#8a7a4a'] } },
    { id: 'shrimp', type: 'food', price: 35, tags: ['fish'], icon: { f: 'shrimp', c: ['#e08a6a', '#b05a3a'] } },
    { id: 'nectar', type: 'food', price: 28, tags: ['nectar'], icon: { f: 'nectar', c: ['#e8c05a', '#b08a3a'] } },
    { id: 'grain', type: 'food', price: 20, tags: ['grain'], icon: { f: 'grain', c: ['#d9c48a', '#a08a52'] } },
    { id: 'mushroom-food', type: 'food', price: 22, tags: ['mushroom'], icon: { f: 'mushroom', c: ['#c9a07a', '#f0e0cf'] } },
    { id: 'peach', type: 'food', price: 40, tags: ['fruit', 'sweet'], icon: { f: 'peach', c: ['#e89a9a', '#c96a6a'] } }
  ];

  var JAR_LEVELS = [
    { level: 1, cost: 0, cap: 4, rate: 1.0 },
    { level: 2, cost: 420, cap: 5, rate: 1.15 },
    { level: 3, cost: 1200, cap: 6, rate: 1.3 },
    { level: 4, cost: 3000, cap: 7, rate: 1.5 }
  ];

  /* ── 층 안내 · 층마다 늘 지나다니는 손님 ─────────────────
   * 하늘·지상·땅속 세 층에는 조건과 상관없이 늘 조용히 지나다니는
   * 작은 생물이 있어, 어느 층을 보든 움직이는 것이 보입니다.
   */
  var LAYERS = [
    { id: 'sky', emoji: '🌤' },
    { id: 'ground', emoji: '🌿' },
    { id: 'under', emoji: '🕳' }
  ];
  var AMBIENT = {
    forest: ['butterfly', 'honeybee', 'earthworm', 'ant'],
    pond: ['dragonfly', 'crayfish', 'earthworm', 'honeybee'],
    desert: ['sky-lark', 'sand-beetle', 'sand-swimmer'],
    snow: ['snow-bunting', 'cave-cricket', 'ice-fish']
  };

  var DEFAULT_PROP_TAGS = ['water', 'damp']; // 유리병 기본: 젖은 흙 + 물그릇

  return {
    WEATHERS: WEATHERS, SLOTS: SLOTS, SPECIES: SPECIES, ITEMS: ITEMS, BIOMES: BIOMES,
    SOUVENIRS: SOUVENIRS, GRADES: GRADES, JAR_LEVELS: JAR_LEVELS,
    LAYERS: LAYERS, AMBIENT: AMBIENT, HYBRIDS: HYBRIDS,
    DEFAULT_PROP_TAGS: DEFAULT_PROP_TAGS
  };
}));
