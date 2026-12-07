/**
 * core.test.js — calculation tests for the /tools/ pages.
 *   node tests/core.test.js
 * No packages: node:assert only.
 */
const assert = require('node:assert');
const T = require('../assets/js/core.js');

let pass = 0;
const ok = (name, cond, detail) => {
  if (!cond) {
    console.error(`✗ ${name}${detail ? ' — ' + detail : ''}`);
    assert.fail(name);
  }
  pass++;
};
const eq = (name, actual, expected, tol = 0.5) => {
  ok(name, Math.abs(actual - expected) <= tol, `got ${actual}, expected ${expected}`);
};

/* ---------------- Korea VAT refund: the decree's limits ---------------- */

{
  const r = T.taxRefund({ price: 15000 });
  eq('VAT inside ₩15,000', r.vat, 1363.64, 0.01);
  eq('refund at ₩15,000', r.refund, 1000);
  eq('fee at ₩15,000', r.fee, 363.64, 0.01);
  ok('₩15,000 qualifies', r.eligible === true);
  ok('₩15,000 can be refunded at the till', r.route === 'instant');
}

{
  ok('₩14,999 does not qualify', T.taxRefund({ price: 14999 }).eligible === false);
  eq('refund at ₩14,999', T.taxRefund({ price: 14999 }).refund, 0);
  ok('empty price is not an error', T.taxRefund({ price: '' }).refund === 0);
}

/* ---------------- bracket table (Global Tax Free) ---------------- */

const brackets = [
  [15000, 1000], [29999, 1000], [30000, 2000], [49999, 2000], [50000, 3000],
  [74999, 3000], [75000, 5000], [99999, 5000], [100000, 7000], [124999, 7000],
  [125000, 8000], [200000, 12000], [250000, 15000], [300000, 19000],
  [500000, 35000], [700000, 50000], [950000, 68000], [999999, 68000],
  [1000000, 75000], [1200000, 90000], [2000000, 150000], [3000000, 225000],
  [5000000, 390000], [5900000, 480000], [5999999, 480000]
];
brackets.forEach(([price, refund]) => {
  eq(`bracket ₩${price}`, T.operatorRefund(price), refund);
});

/* ₩6,000,000 and over: 90% of the VAT, rounded down to the hundred */
eq('₩6,000,000 refund', T.operatorRefund(6000000), 490900);
eq('₩6,500,000 refund', T.operatorRefund(6500000), 531800);
eq('₩10,000,000 refund', T.operatorRefund(10000000), 818100);
ok('big-order refund is a multiple of 100', T.operatorRefund(6666666) % 100 === 0);

/* ---------------- the caps that pick a route ---------------- */

{
  ok('₩999,999 is refundable at the till', T.taxRefund({ price: 999999 }).route === 'instant');
  ok('₩1,000,000 is not (under, not up to)', T.taxRefund({ price: 1000000 }).instantOk === false);
  ok('₩1,000,000 goes downtown', T.taxRefund({ price: 1000000 }).route === 'downtown');
  ok('₩6,000,000 still downtown', T.taxRefund({ price: 6000000 }).route === 'downtown');
  ok('₩6,000,001 is airport only', T.taxRefund({ price: 6000001 }).route === 'airport');

  const trip = T.taxRefund({ price: 600000, refundedSoFar: 4500000 });
  ok('trip cap: ₩5,100,000 total is over the limit', trip.tripOk === false);
  ok('trip cap sends the receipt downtown', trip.route === 'downtown');
  eq('trip cap does not change the amount', trip.refund, 41000);

  const fits = T.taxRefund({ price: 600000, refundedSoFar: 4000000 });
  ok('trip cap: ₩4,600,000 total is fine', fits.tripOk === true && fits.route === 'instant');
}

/* ---------------- next bracket ---------------- */

{
  const n = T.nextBracket(100000);
  eq('next bracket after ₩100,000', n.at, 125000);
  eq('next bracket pays', n.refund, 8000);
  eq('next bracket gain', n.gain, 1000);

  const cliff = T.nextBracket(999999);
  eq('next bracket after ₩999,999', cliff.at, 1000000);
  eq('cliff gain is ₩7,000', cliff.gain, 7000);

  const none = T.nextBracket(7000000);
  ok('no next bracket above ₩6,000,000', none === null);
}

/* ---------------- currency conversion ---------------- */

{
  const rates = T.FX.krwPer;
  eq('$1,000 costs ₩1,312,310', T.toKrw(1000, 'USD', rates), 1312310, 1);
  eq('₩1,312,310 is $1,000', T.toCurrency(1312310, 'USD', rates), 1000, 0.01);
  eq('₩8,180 is ¥1,000', T.toCurrency(8180, 'JPY', rates), 1000, 0.5);
  ok('JPY displays without decimals', T.money(1234.5, 'JPY') === '1,235', T.money(1234.5, 'JPY'));
  ok('USD displays with two decimals', T.money(1234.5, 'USD') === '1,234.50', T.money(1234.5, 'USD'));
  eq('unknown currency is zero, not NaN', T.toCurrency(1000, 'XXX', rates), 0);
}

/* ---------------- shoe sizes ---------------- */

{
  const m = T.shoeByMm(250, 'men');
  ok('250 mm men is US 7', m.us === '7', `got ${m.us}`);
  ok('250 mm men is UK 6', m.uk === '6');
  ok('250 mm men is EU 40', m.eu === '40');

  const w = T.shoeByMm(250, 'women');
  ok('250 mm women is US 8', w.us === '8', `got ${w.us}`);

  ok('265 mm men is US 8.5', T.shoeByMm(265, 'men').us === '8.5');
  ok('US 9 men is 270 mm', T.shoeByUs('9', 'men').mm === 270);
  ok('US 9 women is 260 mm', T.shoeByUs('9', 'women').mm === 260);
  ok('US 9.4 rounds to the nearest step', T.shoeByUs('9.4', 'men').mm === 275);
  ok('unlisted mm falls back to the nearest', T.shoeByMm(258, 'men').mm === 260);
}

/* ---------------- clothing sizes ---------------- */

{
  const w55 = T.clothesByKr('55', 'women');
  ok('women 55 is S', w55.letter === 'S');
  ok('women 55 is US 4–6', w55.us === '4–6');
  ok('women 88 is XL', T.clothesByKr('88', 'women').letter === 'XL');
  ok('men 100 is US 40', T.clothesByKr('100', 'men').us === '40');
  ok('men 105 is EU 52', T.clothesByKr('105', 'men').eu === '52');
  ok('unknown label returns null', T.clothesByKr('123', 'women') === null);

  ok('bust 88 cm lands on 66', T.clothesByMeasure(88, 'women').row.kr === '66');
  ok('bust 79 cm lands on 44', T.clothesByMeasure(79, 'women').row.kr === '44');
  ok('bust 109 cm lands on 99', T.clothesByMeasure(109, 'women').row.kr === '99');
  ok('chest 86 cm lands on 90', T.clothesByMeasure(86, 'men').row.kr === '90');
  ok('chest 97 cm lands on 100', T.clothesByMeasure(97, 'men').row.kr === '100');
  ok('measurement mode reports the field it used', T.clothesByMeasure(97, 'men').field === 'chest');
}

/* ---------------- text statistics ---------------- */

{
  const s = T.wordStats('Hello world. This is a test.');
  eq('words', s.words, 6);
  eq('characters with spaces', s.characters, 28);
  eq('characters without spaces', s.charactersNoSpaces, 23);
  eq('sentences', s.sentences, 2);
  eq('paragraphs', s.paragraphs, 1);

  const empty = T.wordStats('');
  eq('empty words', empty.words, 0);
  eq('empty characters', empty.characters, 0);
  eq('empty reading time', empty.readingMinutes, 0);

  const paras = T.wordStats('First para.\n\nSecond para here.');
  eq('two paragraphs', paras.paragraphs, 2);

  const hyphen = T.wordStats("don't e-mail 2026 - ok");
  eq('hyphenated words count once each', hyphen.words, 4);

  const korean = T.wordStats('안녕하세요 세계');
  eq('Korean words split on spaces', korean.words, 2);
  eq('Korean characters', korean.characters, 8);

  const emoji = T.wordStats('hi 😀');
  eq('emoji is one character', emoji.characters, 4);

  const long = T.wordStats(new Array(401).join('word '));
  ok('400 words read in 2 minutes', Math.abs(long.readingMinutes - 2) < 0.01);
}

/* ---------------- case conversion ---------------- */

{
  const C = T.caseConvert;
  ok('upper', C.upper('Seoul shoes') === 'SEOUL SHOES');
  ok('lower', C.lower('Seoul SHOES') === 'seoul shoes');
  ok('title', C.title('the quick brown fox') === 'The Quick Brown Fox', C.title('the quick brown fox'));
  ok('title keeps hyphens', C.title('state-of-the-art design') === 'State-Of-The-Art Design', C.title('state-of-the-art design'));
  ok('sentence', C.sentence('hello THERE. next one! third?') === 'Hello there. Next one! Third?', C.sentence('hello THERE. next one! third?'));
  ok('sentence capitalises I', C.sentence('i think i know') === 'I think I know', C.sentence('i think i know'));
  ok('camel', C.camel('Seoul shoe sizes') === 'seoulShoeSizes', C.camel('Seoul shoe sizes'));
  ok('camel from kebab', C.camel('seoul-shoe-sizes') === 'seoulShoeSizes');
  ok('pascal', C.pascal('seoul shoe sizes') === 'SeoulShoeSizes');
  ok('snake', C.snake('Seoul shoe sizes') === 'seoul_shoe_sizes');
  ok('kebab', C.kebab('Seoul shoe sizes') === 'seoul-shoe-sizes');
  ok('constant', C.constant('Seoul shoe sizes') === 'SEOUL_SHOE_SIZES');
  ok('snake keeps lines apart? no — joins all', C.snake('a b') === 'a_b');
  ok('empty input stays empty', C.title('') === '');
}

console.log(`\n${pass} checks passed`);
