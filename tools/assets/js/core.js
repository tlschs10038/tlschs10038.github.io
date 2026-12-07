/* ==========================================================================
   tlschs10038 tools — calculation logic
   No dependencies. Browser: window.ToolsCore. Node: require().
   Every number here is traceable to a source named in the page that uses it.
   ========================================================================== */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ToolsCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ---------------------------------------------------------------- helpers */

  function num(v) {
    var n = Number(String(v == null ? '' : v).replace(/[^0-9.\-]/g, ''));
    return isFinite(n) ? n : 0;
  }

  function floorTo(n, unit) {
    return Math.floor(n / unit) * unit;
  }

  function comma(n) {
    var s = String(Math.round(num(n)));
    var sign = s.charAt(0) === '-' ? '-' : '';
    if (sign) s = s.slice(1);
    return sign + s.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  /* ------------------------------------------------------- Korea VAT refund
     Rules: Special Cases Concerning VAT and Individual Consumption Tax for
     Foreign Tourists (외국인관광객 등에 대한 부가가치세 및 개별소비세 특례규정)
       Art. 3(1)5 + Enforcement Rule Art. 2(1)  minimum purchase ₩15,000
       Art. 6(2)1  in-store (instant) refund only under ₩1,000,000 per transaction
       Art. 6(2)2  in-store refunds ₩5,000,000 or less per trip
       Art. 10-4(1) downtown refund ₩6,000,000 or less per transaction
     Refund amounts: Global Tax Free published refund-rate table
     (merchant.gtfetrs.com/serviceGuide/refund_table), read 2026-12-08.
     6,000,000 and over: 90% of the VAT, rounded down to the hundred.
     ------------------------------------------------------------------------ */

  var REFUND = {
    vatRate: 0.1,
    vatShareOfPrice: 10 / 110,
    minimum: 15000,
    instantMax: 1000000,       // "under" this amount
    tripMax: 5000000,          // "or less"
    downtownMax: 6000000,      // "or less"
    bigOrderFrom: 6000000,
    bigOrderShare: 0.9,
    brackets: [
      [15000, 1000], [30000, 2000], [50000, 3000], [75000, 5000],
      [100000, 7000], [125000, 8000], [150000, 9000], [175000, 10000],
      [200000, 12000], [225000, 13000], [250000, 15000], [275000, 17000],
      [300000, 19000], [325000, 21000], [350000, 23000], [375000, 25000],
      [400000, 27000], [425000, 28000], [450000, 30000], [475000, 32000],
      [500000, 35000], [550000, 37000], [600000, 41000], [650000, 45000],
      [700000, 50000], [750000, 53000], [800000, 57000], [850000, 60000],
      [900000, 65000], [950000, 68000], [1000000, 75000], [1100000, 80000],
      [1200000, 90000], [1300000, 95000], [1400000, 105000], [1500000, 110000],
      [1600000, 115000], [1700000, 127000], [1800000, 135000], [1900000, 140000],
      [2000000, 150000], [2100000, 155000], [2200000, 160000], [2300000, 170000],
      [2400000, 177000], [2500000, 185000], [2600000, 190000], [2700000, 200000],
      [2800000, 210000], [2900000, 215000], [3000000, 225000], [3100000, 230000],
      [3200000, 235000], [3300000, 240000], [3400000, 250000], [3500000, 260000],
      [3600000, 270000], [3700000, 280000], [3800000, 285000], [3900000, 290000],
      [4000000, 300000], [4100000, 310000], [4200000, 315000], [4300000, 320000],
      [4400000, 333000], [4500000, 340000], [4600000, 350000], [4700000, 360000],
      [4800000, 370000], [4900000, 380000], [5000000, 390000], [5100000, 400000],
      [5200000, 410000], [5300000, 420000], [5400000, 430000], [5500000, 440000],
      [5600000, 450000], [5700000, 460000], [5800000, 470000], [5900000, 480000]
    ]
  };

  /* VAT inside a tax-inclusive price. */
  function vatInPrice(price) {
    return num(price) * REFUND.vatShareOfPrice;
  }

  /* Refund a refund operator pays for one receipt, fees already deducted. */
  function operatorRefund(price) {
    var p = num(price);
    if (p < REFUND.minimum) return 0;
    if (p >= REFUND.bigOrderFrom) {
      return floorTo(vatInPrice(p) * REFUND.bigOrderShare, 100);
    }
    var out = 0;
    for (var i = 0; i < REFUND.brackets.length; i++) {
      if (p >= REFUND.brackets[i][0]) out = REFUND.brackets[i][1];
      else break;
    }
    return out;
  }

  /* Next bracket up: the purchase amount that pays more, and how much more. */
  function nextBracket(price) {
    var p = num(price);
    if (p < REFUND.minimum) {
      return { at: REFUND.minimum, refund: operatorRefund(REFUND.minimum), gain: operatorRefund(REFUND.minimum) };
    }
    var here = operatorRefund(p);
    for (var i = 0; i < REFUND.brackets.length; i++) {
      var at = REFUND.brackets[i][0];
      if (at > p) {
        var refund = REFUND.brackets[i][1];
        if (refund > here) return { at: at, refund: refund, gain: refund - here };
      }
    }
    if (p < REFUND.bigOrderFrom) {
      var big = operatorRefund(REFUND.bigOrderFrom);
      if (big > here) return { at: REFUND.bigOrderFrom, refund: big, gain: big - here };
    }
    return null;
  }

  /* Full estimate for one receipt. */
  function taxRefund(input) {
    var price = num(input && input.price);
    var refundedSoFar = num(input && input.refundedSoFar);
    var vat = vatInPrice(price);
    var refund = operatorRefund(price);
    var eligible = price >= REFUND.minimum;
    var instantOk = price < REFUND.instantMax;
    var tripTotal = refundedSoFar + price;
    var tripOk = tripTotal <= REFUND.tripMax;
    var route = 'airport';
    if (eligible && instantOk && tripOk) route = 'instant';
    else if (eligible && price <= REFUND.downtownMax) route = 'downtown';

    return {
      price: price,
      vat: vat,
      refund: refund,
      fee: vat - refund,
      eligible: eligible,
      refundShareOfPrice: price > 0 ? refund / price : 0,
      refundShareOfVat: vat > 0 ? refund / vat : 0,
      instantOk: instantOk,
      tripOk: tripOk,
      tripTotal: tripTotal,
      route: route,
      next: eligible ? nextBracket(price) : nextBracket(0),
      brackets: REFUND.brackets
    };
  }

  /* ------------------------------------------------------------ money rates
     Reference rates only: European Central Bank daily reference rates through
     the Frankfurter API, 2026-12-07. The page lets the visitor overwrite them,
     because a card's rate at the counter is never exactly this.
     krwPer[code] = KRW for 1 unit of that currency.
     ------------------------------------------------------------------------ */

  var FX = {
    date: '2026-12-07',
    source: 'ECB reference rates',
    krwPer: { USD: 1312.31, EUR: 1425.84, CNY: 196.88, JPY: 8.18, GBP: 1704.13 },
    list: [
      { code: 'USD', symbol: '$', name: 'US dollar' },
      { code: 'EUR', symbol: '€', name: 'euro' },
      { code: 'CNY', symbol: '¥', name: 'Chinese yuan' },
      { code: 'JPY', symbol: '¥', name: 'Japanese yen' },
      { code: 'GBP', symbol: '£', name: 'pound sterling' }
    ]
  };

  function toCurrency(krw, code, rates) {
    var r = (rates || FX.krwPer)[code];
    if (!r) return 0;
    return num(krw) / r;
  }

  function toKrw(amount, code, rates) {
    var r = (rates || FX.krwPer)[code];
    if (!r) return 0;
    return num(amount) * r;
  }

  function money(amount, code) {
    var digits = code === 'JPY' ? 0 : 2;
    var v = num(amount);
    var s = Math.abs(v).toFixed(digits);
    var parts = s.split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return parts.join('.');
  }

  /* ------------------------------------------------------------ shoe sizes
     Foot length in millimetres (ISO 9407 / Mondopoint), the number on Korean
     shoe boxes. US, UK and EU columns follow Nike Korea's published footwear
     chart (read 2026-10). Brands sit up to a size either side of this.
     ------------------------------------------------------------------------ */

  var SHOES = {
    men: [
      { mm: 240, us: '5.5', uk: '5', eu: '38' },
      { mm: 245, us: '6.5', uk: '6', eu: '39' },
      { mm: 250, us: '7', uk: '6', eu: '40' },
      { mm: 255, us: '7.5', uk: '6.5', eu: '40.5' },
      { mm: 260, us: '8', uk: '7', eu: '41' },
      { mm: 265, us: '8.5', uk: '7.5', eu: '42' },
      { mm: 270, us: '9', uk: '8', eu: '42.5' },
      { mm: 275, us: '9.5', uk: '8.5', eu: '43' },
      { mm: 280, us: '10', uk: '9', eu: '44' },
      { mm: 285, us: '10.5', uk: '9.5', eu: '44.5' },
      { mm: 290, us: '11', uk: '10', eu: '45' },
      { mm: 295, us: '11.5', uk: '10.5', eu: '45.5' },
      { mm: 300, us: '12', uk: '11', eu: '46' },
      { mm: 310, us: '13', uk: '12', eu: '47.5' },
      { mm: 320, us: '14', uk: '13', eu: '48.5' }
    ],
    women: [
      { mm: 215, us: '4.5', uk: '2', eu: '35' },
      { mm: 220, us: '5', uk: '2.5', eu: '35.5' },
      { mm: 225, us: '5.5', uk: '3', eu: '36' },
      { mm: 230, us: '6', uk: '3.5', eu: '36.5' },
      { mm: 235, us: '6.5', uk: '4', eu: '37.5' },
      { mm: 240, us: '7', uk: '4.5', eu: '38' },
      { mm: 245, us: '7.5', uk: '5', eu: '38.5' },
      { mm: 250, us: '8', uk: '5.5', eu: '39' },
      { mm: 255, us: '8.5', uk: '6', eu: '40' },
      { mm: 260, us: '9', uk: '6.5', eu: '40.5' },
      { mm: 265, us: '9.5', uk: '7', eu: '41' },
      { mm: 270, us: '10', uk: '7.5', eu: '42' }
    ]
  };

  function shoeByMm(mm, gender) {
    var rows = SHOES[gender === 'women' ? 'women' : 'men'];
    var target = num(mm);
    var best = null;
    var bestDiff = Infinity;
    for (var i = 0; i < rows.length; i++) {
      var d = Math.abs(rows[i].mm - target);
      if (d < bestDiff) { bestDiff = d; best = rows[i]; }
    }
    return best;
  }

  /* Nearest row by US size, for shopping in US sizes. */
  function shoeByUs(us, gender) {
    var rows = SHOES[gender === 'women' ? 'women' : 'men'];
    var target = num(us);
    var best = null;
    var bestDiff = Infinity;
    for (var i = 0; i < rows.length; i++) {
      var d = Math.abs(num(rows[i].us) - target);
      if (d < bestDiff) { bestDiff = d; best = rows[i]; }
    }
    return best;
  }

  /* --------------------------------------------------------- clothing sizes
     Korean womenswear still uses the 44/55/66/77/88 labels; menswear and a lot
     of unisex clothing is labelled by chest circumference in cm (90, 95, 100…).
     The letter and US/UK/EU columns are what Korean shops and cross-border
     shoppers use; body measurements are the part worth trusting.
     ------------------------------------------------------------------------ */

  var CLOTHES = {
    women: [
      { kr: '44', letter: 'XS', us: '0–2', uk: '4–6', eu: '32–34', bust: '78–82', waist: '58–62', hip: '84–88', bustMid: 80 },
      { kr: '55', letter: 'S', us: '4–6', uk: '8–10', eu: '36–38', bust: '83–86', waist: '63–67', hip: '89–93', bustMid: 84.5 },
      { kr: '66', letter: 'M', us: '6–8', uk: '10–12', eu: '38–40', bust: '87–91', waist: '68–72', hip: '94–98', bustMid: 89 },
      { kr: '77', letter: 'L', us: '8–10', uk: '12–14', eu: '40–42', bust: '92–97', waist: '73–77', hip: '99–103', bustMid: 94.5 },
      { kr: '88', letter: 'XL', us: '10–12', uk: '14–16', eu: '42–44', bust: '98–103', waist: '78–82', hip: '104–108', bustMid: 100.5 },
      { kr: '99', letter: 'XXL', us: '14–16', uk: '18–20', eu: '46–48', bust: '104–110', waist: '83–90', hip: '109–115', bustMid: 107 }
    ],
    men: [
      { kr: '90', letter: 'XS', us: '36', uk: '36', eu: '46', chest: '84–88', waist: '70–74', chestMid: 86 },
      { kr: '95', letter: 'S', us: '38', uk: '38', eu: '48', chest: '89–93', waist: '75–79', chestMid: 91 },
      { kr: '100', letter: 'M', us: '40', uk: '40', eu: '50', chest: '94–98', waist: '80–84', chestMid: 96 },
      { kr: '105', letter: 'L', us: '42', uk: '42', eu: '52', chest: '99–103', waist: '85–89', chestMid: 101 },
      { kr: '110', letter: 'XL', us: '44', uk: '44', eu: '54', chest: '104–108', waist: '90–94', chestMid: 106 },
      { kr: '115', letter: 'XXL', us: '46', uk: '46', eu: '56', chest: '109–113', waist: '95–99', chestMid: 111 }
    ]
  };

  function clothesByKr(kr, gender) {
    var rows = CLOTHES[gender === 'men' ? 'men' : 'women'];
    var target = String(kr).replace(/[^0-9]/g, '');
    for (var i = 0; i < rows.length; i++) if (rows[i].kr === target) return rows[i];
    return null;
  }

  /* Nearest Korean label to a body measurement in cm (bust for women, chest for men). */
  function clothesByMeasure(cm, gender) {
    var g = gender === 'men' ? 'men' : 'women';
    var rows = CLOTHES[g];
    var key = g === 'men' ? 'chestMid' : 'bustMid';
    var target = num(cm);
    var best = null;
    var bestDiff = Infinity;
    for (var i = 0; i < rows.length; i++) {
      var d = Math.abs(rows[i][key] - target);
      if (d < bestDiff) { bestDiff = d; best = rows[i]; }
    }
    return { row: best, diff: bestDiff, field: g === 'men' ? 'chest' : 'bust' };
  }

  /* ------------------------------------------------------------ text stats */

  var STOPWORDS = {};

  function codePoints(s) {
    return Array.from ? Array.from(s).length : s.length;
  }

  function wordStats(text) {
    var s = String(text == null ? '' : text);
    var trimmed = s.trim();
    var words = trimmed ? trimmed.split(/\s+/).filter(function (w) { return /[\p{L}\p{N}]/u ? /[\p{L}\p{N}]/u.test(w) : /\S/.test(w); }) : [];
    var sentences = 0;
    if (trimmed) {
      var parts = trimmed.split(/[.!?…]+/);
      for (var i = 0; i < parts.length; i++) if (parts[i].trim()) sentences++;
      if (!/[.!?…]\s*$/.test(trimmed)) { /* last fragment already counted */ }
    }
    var paragraphs = trimmed ? trimmed.split(/\n\s*\n/).filter(function (p) { return p.trim(); }).length : 0;
    return {
      words: words.length,
      characters: codePoints(s),
      charactersNoSpaces: codePoints(s.replace(/\s/g, '')),
      sentences: sentences,
      paragraphs: paragraphs,
      readingMinutes: words.length / 200,
      speakingMinutes: words.length / 130,
      longestWord: words.reduce(function (a, w) { return w.length > a.length ? w : a; }, '')
    };
  }

  /* --------------------------------------------------------- case changing */

  function splitWords(s) {
    return String(s)
      .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .split(' ')
      .filter(Boolean);
  }

  function upper(s) { return String(s).toUpperCase(); }
  function lower(s) { return String(s).toLowerCase(); }

  function titleCase(s) {
    return String(s).toLowerCase().replace(/(^|[\s\-–—/(])([\p{L}\p{N}])/gu, function (m, pre, ch) {
      return pre + ch.toUpperCase();
    });
  }

  function sentenceCase(s) {
    var t = String(s).toLowerCase();
    return t.replace(/(^\s*|[.!?]\s+|\n\s*)([\p{L}\p{N}])/gu, function (m, pre, ch) {
      return pre + ch.toUpperCase();
    }).replace(/\bi\b/g, 'I');
  }

  function camelCase(s) {
    var w = splitWords(s).map(function (x) { return x.toLowerCase(); });
    return w.map(function (x, i) {
      return i === 0 ? x : x.charAt(0).toUpperCase() + x.slice(1);
    }).join('');
  }

  function pascalCase(s) {
    return splitWords(s).map(function (x) {
      x = x.toLowerCase();
      return x.charAt(0).toUpperCase() + x.slice(1);
    }).join('');
  }

  function snakeCase(s) {
    return splitWords(s).map(function (x) { return x.toLowerCase(); }).join('_');
  }

  function kebabCase(s) {
    return splitWords(s).map(function (x) { return x.toLowerCase(); }).join('-');
  }

  function constantCase(s) {
    return splitWords(s).map(function (x) { return x.toUpperCase(); }).join('_');
  }

  return {
    REFUND: REFUND,
    FX: FX,
    SHOES: SHOES,
    CLOTHES: CLOTHES,
    vatInPrice: vatInPrice,
    operatorRefund: operatorRefund,
    nextBracket: nextBracket,
    taxRefund: taxRefund,
    toCurrency: toCurrency,
    toKrw: toKrw,
    money: money,
    shoeByMm: shoeByMm,
    shoeByUs: shoeByUs,
    clothesByKr: clothesByKr,
    clothesByMeasure: clothesByMeasure,
    wordStats: wordStats,
    caseConvert: {
      upper: upper,
      lower: lower,
      title: titleCase,
      sentence: sentenceCase,
      camel: camelCase,
      pascal: pascalCase,
      snake: snakeCase,
      kebab: kebabCase,
      constant: constantCase
    },
    format: { comma: comma, num: num }
  };
});
