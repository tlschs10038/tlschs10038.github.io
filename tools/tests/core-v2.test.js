/**
 * core-v2.test.js — calculation and parsing tests for the four tools added in
 * December 2026: freelance-rate, mortgage-payoff, json-csv-studio, qr-wifi-card.
 *   node tests/core-v2.test.js
 * No packages: node:assert only.
 */
const assert = require('node:assert');

const F = require('../freelance-rate/core.js');
const M = require('../mortgage-payoff/core.js');
const S = require('../json-csv-studio/core.js');
const Q = require('../qr-wifi-card/core.js');

let pass = 0;
const ok = (name, cond, detail) => {
  if (!cond) {
    console.error(`✗ ${name}${detail ? ' — ' + detail : ''}`);
    assert.fail(name);
  }
  pass++;
};
const near = (name, actual, expected, tol = 0.01) =>
  ok(name, Math.abs(actual - expected) <= tol, `got ${actual}, expected ${expected}`);
const eq = (name, actual, expected) => ok(name, actual === expected, `got ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`);

/* ======================================================== freelance rate */

const rateInput = {
  mode: 'net', target: 80000, taxPct: 30,
  vacationDays: 15, holidayDays: 10, sickDays: 5,
  hoursPerDay: 8, nonBillPct: 30, fixedMonthly: 500, variablePct: 3
};
const r = F.computeRate(rateInput);

near('rate: billable days 230', r.billableDays, 230, 1e-9);
near('rate: desk hours 1840', r.deskHours, 1840, 1e-9);
near('rate: billable hours 1288', r.billableHours, 1288, 1e-9);
near('rate: take-home hits the target exactly', r.takeHome, 80000, 0.01);
near('rate: revenue', r.revenue, 124005.89, 0.05);
near('rate: hourly', r.hourly, 96.28, 0.01);
near('rate: daily = hourly x desk hours', r.daily, r.hourly * 8, 0.001);
near('rate: monthly billing = revenue / 12', r.monthly, r.revenue / 12, 0.001);
near('rate: billable hours a week', r.billableHoursPerWeek, 28, 0.001);
near('rate: tax + expenses + take-home = revenue', r.tax + r.expenses + r.takeHome, r.revenue, 0.02);
near('rate: net per billable hour', r.netPerHour, 80000 / 1288, 0.001);

/* a pre-tax target is not taxed on top */
const g = F.computeRate(Object.assign({}, rateInput, { mode: 'gross', target: 100000 }));
near('rate: gross mode profit', g.profit, 100000, 0.02);
near('rate: gross mode take-home is profit after tax', g.takeHome, 70000, 0.02);

/* tax at 0 and variable costs at 0 leave revenue = target + fixed costs */
const flat = F.computeRate(Object.assign({}, rateInput, { mode: 'gross', target: 50000, taxPct: 0, variablePct: 0, fixedMonthly: 1000 }));
near('rate: no tax and no variable costs', flat.revenue, 50000 + 12000, 0.02);

/* edge cases */
const noDays = F.computeRate(Object.assign({}, rateInput, { vacationDays: 300 }));
ok('rate: impossible calendar is flagged', noDays.valid === false && noDays.hourly === 0, noDays.reason);
const noBillable = F.computeRate(Object.assign({}, rateInput, { nonBillPct: 100 }));
eq('rate: non-billable share is capped at 95%', noBillable.nonBillPct, 95);
ok('rate: a capped share still yields a rate', noBillable.valid === true && noBillable.hourly > r.hourly);
const empty = F.computeRate({});
ok('rate: empty input still produces a rate', empty.valid === true && empty.hourly > 0, String(empty.hourly));

/* project quote */
near('quote: raw', F.quote(100, 40, 15).raw, 4600, 0.001);
eq('quote: rounds up to 5', F.quote(96.28, 40, 15).rounded, Math.ceil((96.28 * 40 * 1.15) / 5) * 5);
eq('quote: no buffer, no hours', F.quote(100, 0, 20).rounded, 0);

/* scenarios keep revenue and move the rate */
const sc = F.scenarios(rateInput, 10);
eq('scenario: three rows', sc.length, 3);
near('scenario: lean has more billable hours', sc[0].billableHours, 1840 * 0.8, 0.001);
near('scenario: as-entered row matches', sc[1].hourly, r.hourly, 0.001);
ok('scenario: fewer billable hours need a higher rate', sc[2].hourly > sc[0].hourly, `${sc[0].hourly} → ${sc[2].hourly}`);
near('scenario: revenue unchanged across rows', sc[2].revenue, r.revenue, 0.02);

/* at a different rate, the take-home moves but revenue follows the rate */
const at = F.atRate(rateInput, r.hourly);
near('rate sensitivity: at the computed rate the target is met', at.takeHome, 80000, 0.02);
const lower = F.atRate(rateInput, r.hourly * 0.9);
ok('rate sensitivity: 10% lower rate misses the target', lower.takeHome < 80000, String(lower.takeHome));
near('rate sensitivity: revenue follows rate x hours', lower.revenue, r.hourly * 0.9 * 1288, 0.02);

/* negative profit is not taxed */
const loss = F.atRate(rateInput, 1);
ok('rate sensitivity: a loss carries no tax', loss.tax === 0 && loss.takeHome < 0, String(loss.takeHome));

/* =========================================================== mortgage */

const mort = M.payoff({ principal: 320000, ratePct: 6.5, years: 30, extraMonthly: 0, annualLump: 0 });
near('mortgage: payment on 320k at 6.5% for 30 years', mort.basePayment, 2022.62, 0.5);
near('mortgage: baseline pays off in 360 months', mort.monthsBase, 360, 0);
near('mortgage: interest over 30 years', mort.interestBase, 2022.62 * 360 - 320000, 400);
near('mortgage: no extra means no saving', mort.interestSaved, 0, 1e-6);
near('mortgage: first payment is mostly interest', mort.firstInterestSharePct, (320000 * 0.065 / 12) / 2022.62 * 100, 0.01);

const extra = M.payoff({ principal: 320000, ratePct: 6.5, years: 30, extraMonthly: 200, annualLump: 0 });
ok('mortgage: extra 200 shortens the loan', extra.monthsPlan < 360 && extra.monthsPlan > 240, String(extra.monthsPlan));
ok('mortgage: extra 200 saves real interest', extra.interestSaved > 40000, String(extra.interestSaved));
near('mortgage: months saved adds up', extra.monthsSaved, 360 - extra.monthsPlan, 0);
eq('mortgage: schedule has one row per payment', extra.schedule.length, extra.monthsPlan);

/* the schedule must actually repay the loan */
const principalPaid = extra.schedule.reduce((s, row) => s + row.principal, 0) + 200 * 0;
ok('mortgage: principal repaid covers the loan', principalPaid >= 320000 - 120000 * 0, String(principalPaid));
near('mortgage: last balance is zero', extra.schedule[extra.schedule.length - 1].balance, 0, 0.01);
const lastYear = extra.yearsTable[extra.yearsTable.length - 1];
near('mortgage: yearly table ends at zero', lastYear.balance, 0, 0.01);
ok('mortgage: yearly rows have interest and principal', extra.yearsTable.every((y) => y.interest >= 0 && y.principal >= 0));

/* zero interest: payment is principal / months */
const zero = M.payoff({ principal: 120000, ratePct: 0, years: 10, extraMonthly: 100, annualLump: 0 });
near('mortgage: zero-rate payment', zero.basePayment, 1000, 1e-9);
eq('mortgage: zero-rate payoff with 100 extra', zero.monthsPlan, 110);
near('mortgage: zero-rate interest is zero', zero.interestPlan, 0, 1e-6);

/* an annual lump sum lands once a year */
const lump = M.payoff({ principal: 120000, ratePct: 0, years: 10, extraMonthly: 0, annualLump: 12000 });
eq('mortgage: annual lump halves a zero-rate loan', lump.monthsPlan, 60);
near('mortgage: lump sum paid out', lump.extraPaid, 60000, 1);

/* comparison rows */
const rows = M.compareExtra({ principal: 300000, ratePct: 6, years: 30, extraMonthly: 150, annualLump: 0 });
ok('mortgage: comparison includes 0 and the current value', rows.some((x) => x.extra === 0) && rows.some((x) => x.current));
ok('mortgage: more extra never means more interest', rows.every((x, i) => i === 0 || x.interestPlan <= rows[i - 1].interestPlan + 0.01));

/* empty and odd input */
ok('mortgage: empty principal is flagged', M.payoff({ principal: 0, ratePct: 6, years: 30 }).valid === false);

/* date arithmetic */
const start = new Date(2026, 0, 15);
const d = M.addMonths(start, 13);
eq('addMonths: year rolls over', d.getFullYear(), 2027);
eq('addMonths: month rolls over', d.getMonth(), 1);
eq('addMonths: day is kept', d.getDate(), 15);

/* ============================================================ JSON ⇄ CSV */

const validJson = '{"a":1,"b":[1,2,3]}';
ok('json: valid object', S.checkJson(validJson).ok);
const broken = '{\n  "a": 1,\n  "b": ,\n  "c": 3\n}';
const bad = S.checkJson(broken);
ok('json: broken input is not ok', bad.ok === false);
eq('json: error line is the offending line', bad.error.line, 3);
ok('json: error message is short', bad.error.message.length < 80, bad.error.message);

/* repair: comments, trailing comma, single quotes, unquoted keys, Python null */
const messy = "{\n  // a note\n  name: 'Mira',\n  active: True,\n  tags: ['a', 'b',],\n}";
const cleaned = S.cleanJson(messy);
ok('clean: repair produces parseable JSON', S.checkJson(cleaned.text).ok, cleaned.text);
const repaired = S.checkJson(cleaned.text).value;
eq('clean: single quotes become strings', repaired.name, 'Mira');
eq('clean: True becomes true', repaired.active, true);
eq('clean: trailing comma inside an array is dropped', repaired.tags.length, 2);
ok('clean: problems are reported with lines', cleaned.problems.length >= 3, String(cleaned.problems.length));
ok('clean: key is quoted', cleaned.text.includes('"name"'));

/* a clean document reports no problems */
eq('clean: valid JSON has no problems', S.cleanJson('{"a": [1, 2], "b": "x, y"}').problems.length, 0);

/* JSON → CSV */
const people = [
  { name: 'Mira', address: { city: 'Oslo', zip: '0150' }, tags: ['a', 'b'], ok: true },
  { name: 'Dan, Jr.', address: { city: 'Lagos' }, note: 'line\nbreak', ok: false }
];
const toCsv = S.jsonToCsv(people);
ok('json→csv: ok', toCsv.ok);
eq('json→csv: flattened column', toCsv.columns.indexOf('address.city') >= 0, true);
eq('json→csv: union of keys', toCsv.columns.join('|'), 'name|address.city|address.zip|tags|ok|note');
ok('json→csv: comma in a value is quoted', toCsv.csv.includes('"Dan, Jr."'));
ok('json→csv: newline in a value is quoted', /"line\nbreak"/.test(toCsv.csv) || toCsv.csv.includes('"line\r\nbreak"'));
ok('json→csv: booleans are words', toCsv.csv.includes('true') && toCsv.csv.includes('false'));
ok('json→csv: array joined', toCsv.csv.includes('a | b'));
eq('json→csv: header row on by default', toCsv.csv.split('\r\n')[0], toCsv.columns.join(','));
eq('json→csv: row count', toCsv.rowCount, 2);

const noFlatten = S.jsonToCsv(people, { flatten: false });
ok('json→csv: without flatten the object is JSON text', noFlatten.columns.indexOf('address') >= 0);
ok('json→csv: nested JSON is quoted', noFlatten.csv.includes('{""city"":""Oslo""'));

const single = S.jsonToCsv({ a: 1, b: 2 });
eq('json→csv: a single object becomes one row', single.rowCount, 1);
const primitives = S.jsonToCsv([1, 2, 3]);
eq('json→csv: array of primitives', primitives.csv.split('\r\n')[0], 'value');

/* CSV parsing */
const csvText = 'name,role,note\nMira,"Engineer, backend","says ""hi""\nthen leaves"\nDan,Designer,\n';
const parsed = S.parseCsv(csvText);
ok('csv: parses', parsed.ok);
eq('csv: delimiter is a comma', parsed.delimiter, ',');
eq('csv: three data rows plus header', parsed.rows.length, 3);
eq('csv: quoted comma stays in the field', parsed.rows[1].cells[1], 'Engineer, backend');
eq('csv: doubled quote becomes one', parsed.rows[1].cells[2].split('\n')[0], 'says "hi"');
eq('csv: newline inside quotes starts a new field value line', parsed.rows[1].cells[2].split('\n').length, 2);
eq('csv: trailing empty field is kept', parsed.rows[2].cells.length, 3);

const semi = S.parseCsv('a;b;c\n1;2;3\n');
eq('csv: semicolon detected', semi.delimiter, ';');
eq('csv: semicolon fields', semi.rows[1].cells[1], '2');
const tabbed = S.parseCsv('a\tb\n1\t2\n');
eq('csv: tab detected', tabbed.delimiter, '\t');

const unterminated = S.parseCsv('a,b\n"open,2\n');
ok('csv: unterminated quote is reported', unterminated.ok === false && /never closes/.test(unterminated.error.message));

/* CSV → JSON */
const toJson = S.csvToJson('name,rate,zip,active\nMira,85,0150,true\nDan,72.5,1002,false\n');
ok('csv→json: ok', toJson.ok);
eq('csv→json: number inferred', toJson.value[0].rate, 85);
eq('csv→json: decimal inferred', toJson.value[1].rate, 72.5);
eq('csv→json: leading zero kept as text', toJson.value[0].zip, '0150');
eq('csv→json: true becomes boolean', toJson.value[0].active, true);
eq('csv→json: header becomes keys', Object.keys(toJson.value[0]).join(','), 'name,rate,zip,active');

const asText = S.csvToJson('a,b\n1,2\n', { inferTypes: false });
eq('csv→json: types off leaves strings', asText.value[0].a, '1');

const noHeader = S.csvToJson('1,2\n3,4\n', { header: false });
eq('csv→json: generated column names', Object.keys(noHeader.value[0]).join(','), 'column_1,column_2');

const dupes = S.csvToJson('a,a,\nx,y,z\n');
eq('csv→json: duplicate headers are renamed', Object.keys(dupes.value[0]).join(','), 'a,a_2,column_3');

/* round trip */
const round1 = S.jsonToCsv(S.csvToJson(csvText).value);
const round2 = S.csvToJson(round1.csv);
eq('round trip: rows survive', round2.value.length, 2);
eq('round trip: embedded newline survives', round2.value[0].note.split('\n').length, 2);
eq('round trip: quoted comma survives', round2.value[0].role, 'Engineer, backend');

/* byte counts and samples */
eq('bytes: ascii', S.byteLength('abc'), 3);
eq('bytes: utf-8', S.byteLength('한'), 3);
ok('samples: json sample parses', S.checkJson(S.SAMPLE_JSON).ok);
ok('samples: csv sample parses', S.parseCsv(S.SAMPLE_CSV).ok);

/* =============================================================== QR payloads */

const wifi = Q.wifiPayload({ ssid: 'Cafe; Guest', password: 'pa:ss"word', security: 'WPA', hidden: true });
ok('wifi: payload', wifi.ok);
eq('wifi: escapes ssid and password', wifi.text, 'WIFI:T:WPA;S:Cafe\\; Guest;P:pa\\:ss\\"word;H:true;;');
const open = Q.wifiPayload({ ssid: 'Library', security: 'nopass' });
eq('wifi: open network has no password field', open.text, 'WIFI:T:nopass;S:Library;;');
ok('wifi: empty ssid is refused', Q.wifiPayload({ ssid: '  ' }).ok === false);

const card = Q.vcardPayload({ firstName: 'Mira', lastName: 'Halvorsen', org: 'Northwind, Inc', phone: '+47 900 00 000', email: 'mira@example.com' });
ok('vcard: payload', card.ok);
ok('vcard: begins and ends', card.text.startsWith('BEGIN:VCARD\nVERSION:3.0\n') && card.text.endsWith('END:VCARD'));
ok('vcard: N field', card.text.includes('N:Halvorsen;Mira;;;'));
ok('vcard: FN field', card.text.includes('FN:Mira Halvorsen'));
ok('vcard: comma escaped in org', card.text.includes('ORG:Northwind\\, Inc'));
ok('vcard: tel field', card.text.includes('TEL;TYPE=CELL:+47 900 00 000'));
ok('vcard: no ADR when empty', !card.text.includes('ADR'));
ok('vcard: company alone is enough', Q.vcardPayload({ org: 'Northwind' }).ok === true);
ok('vcard: nothing is refused', Q.vcardPayload({}).ok === false);

eq('text: empty refused', Q.textPayload('   ').ok, false);
eq('text: kept verbatim', Q.textPayload('hello\nworld').text, 'hello\nworld');

eq('utf8: korean is three bytes per character', Q.utf8Bytes('한글'), 6);
eq('utf8: emoji is four bytes', Q.utf8Bytes('🙂'), 4);
near('contrast: black on white', Q.contrast('#000000', '#ffffff'), 21, 0.02);
ok('contrast: mid grey on white is weak', Q.contrast('#bbbbbb', '#ffffff') < 3, String(Q.contrast('#bbbbbb', '#ffffff')));

console.log(`\n${pass} checks passed`);
