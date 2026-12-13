/**
 * ui-v2.test.js — end-to-end checks for the four tools added in December 2026.
 *   NODE_PATH=../calc/node_modules node tests/ui-v2.test.js [--shots]
 *
 * For each page: HTTP 200, the expected heading, no console errors, no sideways
 * scroll on a phone and a desktop, zero requests leaving the site, AdSense
 * placeholder intact. Then each tool is driven like a visitor and its numbers
 * are checked against values worked out by hand. With --shots it also writes
 * full-page screenshots to tests/screens-v2/ at 390x844 and 1280x800.
 */
import http from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = path.join(ROOT, 'tests/screens-v2');
const wantShots = process.argv.includes('--shots');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.xml': 'application/xml', '.txt': 'text/plain', '.woff2': 'font/woff2'
};

const results = [];
const check = (name, cond, detail = '') => {
  results.push({ name, ok: !!cond, detail });
  console.log(`${cond ? '✓' : '✗'} ${name}${detail ? ` — ${detail}` : ''}`);
};

const server = http.createServer(async (req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p);
  try {
    const body = await readFile(f);
    res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404, { 'content-type': 'text/html; charset=utf-8' });
    res.end('not found');
  }
});

const PAGES = [
  ['freelance-rate/', 'What your hour has to earn', 'freelance-rate'],
  ['mortgage-payoff/', 'What an extra payment takes off the loan', 'mortgage-payoff'],
  ['json-csv-studio/', 'JSON in, CSV out, and back again', 'json-csv-studio'],
  ['qr-wifi-card/', 'A QR code made here', 'qr-wifi-card']
];

let browser;
try {
  const { chromium } = await import('playwright');
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/`;
  if (wantShots) await mkdir(SHOTS, { recursive: true });
  browser = await chromium.launch({ args: ['--no-sandbox'] });

  for (const [viewport, label, scale] of [
    [{ width: 390, height: 844 }, 'mobile', 1],
    [{ width: 1280, height: 800 }, 'desktop', 1]
  ]) {
    const context = await browser.newContext({ viewport, deviceScaleFactor: scale, acceptDownloads: true });
    const page = await context.newPage();
    const errors = [];
    const external = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('request', (r) => {
      const u = r.url();
      if (!u.startsWith(base) && !u.startsWith('data:') && !u.startsWith('blob:')) external.push(u);
    });

    for (const [url, heading, slug] of PAGES) {
      errors.length = 0;
      external.length = 0;
      const resp = await page.goto(base + url, { waitUntil: 'load' });
      check(`${label} ${url} status 200`, resp && resp.status() === 200, String(resp && resp.status()));
      const h1 = (await page.textContent('h1').catch(() => '')) || '';
      check(`${label} ${url} heading`, h1.includes(heading), h1.trim().slice(0, 60));
      await page.waitForTimeout(250);

      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      check(`${label} ${url} no sideways scroll`, overflow <= 1, `${overflow}px`);

      check(`${label} ${url} no request leaves the site`, external.length === 0, external.join(' | ').slice(0, 160));

      const adsMeta = await page.getAttribute('meta[name="google-adsense-account"]', 'content');
      check(`${label} ${url} AdSense account meta`, adsMeta === 'ca-pub-3579535751257390', String(adsMeta));
      const placeholders = await page.locator('ins.adsbygoogle[data-ad-slot="0000000000"]').count();
      check(`${label} ${url} hidden ad placeholder present`, placeholders >= 1, String(placeholders));
      const eagerAdScript = await page.locator('script[src*="adsbygoogle.js"]').count();
      check(`${label} ${url} no ad script before approval`, eagerAdScript === 0, String(eagerAdScript));

      const canonical = await page.getAttribute('link[rel="canonical"]', 'href');
      check(`${label} ${url} canonical`, canonical === 'https://tlschs10038.github.io/tools/' + url, String(canonical));
      const ogTitle = await page.getAttribute('meta[property="og:title"]', 'content');
      check(`${label} ${url} og:title`, !!ogTitle, String(ogTitle));
      const faq = await page.locator('.faq details').count();
      if (url !== 'qr-wifi-card/' && url !== 'json-csv-studio/') {
        check(`${label} ${url} FAQ items`, faq >= 5, String(faq));
      }

      check(`${label} ${url} console errors 0`, errors.length === 0, errors.join(' | ').slice(0, 200));

      if (wantShots) {
        /* show the page in a state that says what it does */
        if (slug === 'json-csv-studio') {
          await page.click('#btnSample');
          await page.waitForTimeout(250);
        }
        await page.screenshot({ path: path.join(SHOTS, `${slug}-${label}.png`), fullPage: true });
      }
    }

    /* ------------------------------------------------------- the hub page */

    {
      const resp = await page.goto(base + 'index.html', { waitUntil: 'load' });
      check(`${label} hub status 200`, resp && resp.status() === 200, String(resp && resp.status()));
      check(`${label} hub lists thirteen tools`, (await page.locator('.cards .card').count()) === 13,
        String(await page.locator('.cards .card').count()));
      for (const href of ['time-card/', 'freelance-rate/', 'mortgage-payoff/', 'json-csv-studio/', 'qr-wifi-card/', 'invoice-generator/']) {
        check(`${label} hub links to ${href}`, (await page.locator(`.cards a[href="${href}"]`).count()) === 1);
      }
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      check(`${label} hub no sideways scroll`, overflow <= 1, `${overflow}px`);
      if (wantShots) {
        await page.screenshot({ path: path.join(SHOTS, `tools-index-${label}.png`), fullPage: true });
      }
    }

    /* ---------------------------------------------------- freelance rate */

    await page.goto(base + 'freelance-rate/', { waitUntil: 'load' });
    const rate = () => page.textContent('[data-out="hourly"]');
    check(`${label} rate: default hourly $96`, (await rate()) === '$96', await rate());
    check(`${label} rate: default day $770`, (await page.textContent('[data-out="daily"]')) === '$770',
      await page.textContent('[data-out="daily"]'));
    check(`${label} rate: default monthly $10,334`, (await page.textContent('[data-out="monthly"]')) === '$10,334',
      await page.textContent('[data-out="monthly"]'));
    check(`${label} rate: modest take-home matches the target`,
      (await page.textContent('[data-out="takeHome"]')) === '$80,000', await page.textContent('[data-out="takeHome"]'));
    check(`${label} rate: 1,288 billable hours`, (await page.textContent('[data-out="billableHours"]')) === '1,288');
    check(`${label} rate: three scenarios`, (await page.locator('#scenarioBody tr').count()) === 3);
    check(`${label} rate: five sensitivity rows`, (await page.locator('#rateBody tr').count()) === 5);
    check(`${label} rate: scenario order lean → base → heavy`,
      (await page.$$eval('#scenarioBody [data-key]', (rows) => rows.map((r) => r.dataset.key).join(','))) === 'lean,base,heavy');
    check(`${label} rate: quote is 40h at $96 + 15%`,
      (await page.textContent('[data-out="quote"]')) === '$4,430', await page.textContent('[data-out="quote"]'));

    await page.fill('#target', '120,000');
    await page.waitForTimeout(150);
    const higher = await rate();
    check(`${label} rate: a higher target raises the rate`, higher !== '$96', higher);
    check(`${label} rate: a $120k target needs $142/hr`, higher === '$142', higher);

    await page.fill('#nonBillPct', '50');
    await page.waitForTimeout(150);
    check(`${label} rate: half the week unbillable pushes the rate up`,
      parseInt((await rate()).replace(/[^0-9]/g, ''), 10) === 199, await rate());

    await page.fill('#vacationDays', '300');
    await page.waitForTimeout(150);
    check(`${label} rate: impossible calendar is explained`,
      (await page.textContent('#summaryNote')).includes('more days off'), await page.textContent('#summaryNote'));
    await page.click('#resetBtn');
    await page.waitForTimeout(150);
    check(`${label} rate: reset restores $96`, (await rate()) === '$96', await rate());

    await page.click('[data-mode="gross"]');
    await page.waitForTimeout(150);
    check(`${label} rate: a pre-tax target of $80k leaves $56,000 after 30% tax`,
      (await page.textContent('[data-out="takeHome"]')) === '$56,000', await page.textContent('[data-out="takeHome"]'));

    /* --------------------------------------------------- mortgage payoff */

    await page.goto(base + 'mortgage-payoff/', { waitUntil: 'load' });
    check(`${label} mortgage: default payment $2,022.62`,
      (await page.textContent('[data-out="basePayment"]')) === '$2,022.62', await page.textContent('[data-out="basePayment"]'));
    check(`${label} mortgage: $200 extra pays off in 23y5m`,
      (await page.textContent('[data-out="payoffTime"]')) === '23 years 5 months', await page.textContent('[data-out="payoffTime"]'));
    check(`${label} mortgage: interest saved $105,429`,
      (await page.textContent('[data-out="interestSaved"]')) === '$105,429', await page.textContent('[data-out="interestSaved"]'));
    check(`${label} mortgage: 6 years 7 months saved`,
      (await page.textContent('[data-out="timeSaved"]')) === '6 years 7 months', await page.textContent('[data-out="timeSaved"]'));
    check(`${label} mortgage: chart canvas has pixels`,
      await page.evaluate(() => {
        const c = document.getElementById('chart');
        if (!c || !c.width) return false;
        const ctx = c.getContext('2d');
        const d = ctx.getImageData(0, 0, c.width, c.height).data;
        let painted = 0;
        for (let i = 3; i < d.length; i += 4) if (d[i] > 0) painted++;
        return painted > 1000;
      }));
    check(`${label} mortgage: comparison has at least five rows`, (await page.locator('#cmpBody tr').count()) >= 5);

    await page.click('#tableDetails summary');
    await page.waitForTimeout(150);
    check(`${label} mortgage: yearly table rows`, (await page.locator('#yearBody tr').count()) >= 20,
      String(await page.locator('#yearBody tr').count()));

    await page.fill('#extraMonthly', '500');
    await page.waitForTimeout(200);
    const savedAt500 = parseInt((await page.textContent('[data-out="interestSaved"]')).replace(/[^0-9]/g, ''), 10);
    check(`${label} mortgage: $500 extra saves more than $105,429`, savedAt500 > 105429, String(savedAt500));
    check(`${label} mortgage: $500 extra is $185,552`, savedAt500 === 185552, String(savedAt500));

    await page.fill('#extraMonthly', '1');
    await page.waitForTimeout(200);
    check(`${label} mortgage: $1 a month still saves only about $750`,
      parseInt((await page.textContent('[data-out="interestSaved"]')).replace(/[^0-9]/g, ''), 10) === 746,
      await page.textContent('[data-out="interestSaved"]'));

    await page.fill('#ratePct', '0');
    await page.fill('#principal', '120,000');
    await page.fill('#years', '10');
    await page.fill('#extraMonthly', '100');
    await page.waitForTimeout(250);
    check(`${label} mortgage: zero rate and $100 extra pays off in 9y2m`,
      (await page.textContent('[data-out="payoffTime"]')) === '9 years 2 months', await page.textContent('[data-out="payoffTime"]'));
    check(`${label} mortgage: zero-rate interest is $0`,
      (await page.textContent('[data-out="interestPlan"]')) === '$0', await page.textContent('[data-out="interestPlan"]'));

    /* ------------------------------------------------ JSON and CSV studio */

    await page.goto(base + 'json-csv-studio/', { waitUntil: 'load' });
    check(`${label} json: empty state invites input`,
      (await page.textContent('#status')).toLowerCase().includes('paste'), await page.textContent('#status'));

    await page.click('#btnSample');
    await page.waitForTimeout(250);
    check(`${label} json: sample is valid`, (await page.textContent('#status')).startsWith('Valid JSON'), await page.textContent('#status'));
    check(`${label} json: output is indented`, (await page.textContent('#output')).includes('\n    "order": 1041'));
    check(`${label} json: preview table appears`, await page.isVisible('#preview'));

    await page.click('#optMinify');
    await page.waitForTimeout(250);
    check(`${label} json: minify removes the newlines`, !(await page.textContent('#output')).includes('\n'));

    await page.click('[data-mode="json2csv"]');
    await page.waitForTimeout(250);
    const csv = await page.textContent('#output');
    check(`${label} json2csv: header row`, csv.startsWith('order,customer.name,customer.email,total,status,tags'),
      csv.slice(0, 60));
    check(`${label} json2csv: quotes an array of values`, csv.includes('priority | gift'));
    check(`${label} json2csv: two rows`, (await page.textContent('#stats')).startsWith('2 rows'),
      await page.textContent('#stats'));

    await page.click('#optFlatten');
    await page.waitForTimeout(250);
    check(`${label} json2csv: without flatten the nested object stays JSON`,
      (await page.textContent('#output')).includes('""name"":""Mira Halvorsen""') &&
      (await page.textContent('#output')).startsWith('order,customer,total,status,tags'),
      (await page.textContent('#output')).slice(0, 60));

    await page.click('[data-mode="csv2json"]');
    await page.waitForTimeout(150);
    await page.click('#btnSample');
    await page.waitForTimeout(250);
    const parsed = JSON.parse(await page.textContent('#output'));
    check(`${label} csv2json: three objects`, parsed.length === 3, String(parsed.length));
    check(`${label} csv2json: numbers detected`, parsed[0].rate === 85);
    check(`${label} csv2json: quoted comma kept`, parsed[1].role === 'Engineer, backend', String(parsed[1].role));
    check(`${label} csv2json: preview shows the rows`, (await page.textContent('#previewMeta')).startsWith('3 rows'));

    await page.click('[data-mode="format"]');
    await page.fill('#input', '{\n  "a": 1,\n  // a note\n  name: \'Mira\',\n  ok: True,\n}');
    await page.waitForTimeout(350);
    check(`${label} json: error names line 3`, (await page.textContent('#status')).includes('Line 3'),
      await page.textContent('#status'));
    check(`${label} json: problems listed`, (await page.locator('#issueList li').count()) >= 3);
    check(`${label} json: repair offered`, await page.isVisible('#btnRepair'));
    await page.click('#btnRepair');
    await page.waitForTimeout(300);
    check(`${label} json: repair makes it valid`, (await page.textContent('#status')).startsWith('Valid JSON'),
      await page.textContent('#status'));
    const fixed = JSON.parse(await page.textContent('#output'));
    check(`${label} json: repair kept the values`, fixed.name === 'Mira' && fixed.ok === true, JSON.stringify(fixed));

    const download = page.waitForEvent('download');
    await page.click('#btnDownload');
    const file = await download;
    check(`${label} json: download is named formatted.json`, file.suggestedFilename() === 'formatted.json', file.suggestedFilename());

    /* ---------------------------------------------------------- QR codes */

    await page.goto(base + 'qr-wifi-card/', { waitUntil: 'load' });
    await page.waitForTimeout(250);
    check(`${label} qr: link payload`, (await page.textContent('#payloadText')) === 'https://example.com/menu');
    check(`${label} qr: meta describes the image`, (await page.textContent('#qrMeta')).includes('modules'),
      await page.textContent('#qrMeta'));
    const structure = await page.evaluate(() => {
      const c = document.getElementById('qrCanvas');
      const ctx = c.getContext('2d');
      const d = ctx.getImageData(0, 0, c.width, c.height).data;
      const w = c.width;
      const dark = (x, y) => d[(y * w + x) * 4] < 128;
      let x0 = -1, y0 = -1;
      for (let y = 0; y < w && y0 < 0; y++) {
        for (let x = 0; x < w; x++) { if (dark(x, y)) { x0 = x; y0 = y; break; } }
      }
      let fx = x0;
      while (fx < w && dark(fx, y0 + 2)) fx++;
      const finder = fx - x0;              // 7 modules wide
      const m = finder / 7;
      const at = (i, j) => dark(Math.round(x0 + i * m), Math.round(y0 + j * m));
      return {
        square: c.width === c.height,
        quiet: !dark(0, 0) && !dark(w - 1, 0) && !dark(0, w - 1),
        finderWidth: finder,
        modulePx: m,
        ring: at(0.5, 0.5) && at(6.5, 0.5) && at(0.5, 6.5),
        gap: !at(1.5, 1.5),
        centre: at(3.5, 3.5)
      };
    });
    check(`${label} qr: canvas is square with a quiet zone`, structure.square === true && structure.quiet === true,
      JSON.stringify(structure));
    check(`${label} qr: finder square (7 modules, ring, gap, centre)`,
      structure.finderWidth > 6 && structure.ring && structure.gap && structure.centre, JSON.stringify(structure));

    await page.click('[data-type="wifi"]');
    await page.waitForTimeout(200);
    await page.fill('#wifiPassword', 's3cret pass');
    await page.waitForTimeout(250);
    check(`${label} qr: wifi payload`, (await page.textContent('#payloadText')) === 'WIFI:T:WPA;S:Cafe Guest;P:s3cret pass;;',
      await page.textContent('#payloadText'));

    await page.selectOption('#wifiSecurity', 'nopass');
    await page.waitForTimeout(200);
    check(`${label} qr: open network drops the password field`,
      (await page.textContent('#payloadText')) === 'WIFI:T:nopass;S:Cafe Guest;;');
    check(`${label} qr: password input hidden on open networks`, !(await page.isVisible('#wifiPassword')));

    await page.click('[data-type="card"]');
    await page.waitForTimeout(250);
    const card = await page.textContent('#payloadText');
    check(`${label} qr: vcard payload`, card.startsWith('BEGIN:VCARD\nVERSION:3.0\nN:Halvorsen;Mira;;;'), card.slice(0, 40));
    check(`${label} qr: vcard ends`, card.endsWith('END:VCARD'));

    const png = page.waitForEvent('download');
    await page.click('#btnPng');
    const pngFile = await png;
    check(`${label} qr: png download named for a contact`, pngFile.suggestedFilename() === 'qr-contact.png', pngFile.suggestedFilename());

    const svg = page.waitForEvent('download');
    await page.click('#btnSvg');
    const svgFile = await svg;
    const svgPath = await svgFile.path();
    const svgText = await readFile(svgPath, 'utf8');
    check(`${label} qr: svg download`, svgFile.suggestedFilename() === 'qr-contact.svg');
    check(`${label} qr: svg is an svg with a path`, svgText.startsWith('<?xml') && svgText.includes('<path fill='),
      svgText.slice(0, 40));

    await page.click('[data-type="text"]');
    await page.fill('#textValue', '한글');
    await page.waitForTimeout(250);
    check(`${label} qr: utf-8 text is encoded`, (await page.textContent('#qrMeta')).includes('6 bytes'),
      await page.textContent('#qrMeta'));

    await page.fill('#fgColor', '#dddddd');
    await page.waitForTimeout(250);
    check(`${label} qr: low contrast is warned about`,
      (await page.textContent('#qrNote')).toLowerCase().includes('light on dark') ||
      (await page.textContent('#qrNote')).toLowerCase().includes('contrast'),
      await page.textContent('#qrNote'));

    await page.fill('#textValue', 'x'.repeat(3000));
    await page.waitForTimeout(300);
    check(`${label} qr: over-capacity text is refused`,
      (await page.textContent('#qrNote')).includes('more than a QR code can hold'), await page.textContent('#qrNote'));

    await context.close();
  }

  /* ---------------- links from the hub and between the tools ---------------- */

  {
    const context = await browser.newContext();
    const page = await context.newPage();
    for (const start of ['index.html', ...PAGES.map((p) => p[0])]) {
      await page.goto(base + start, { waitUntil: 'domcontentloaded' });
      const hrefs = await page.$$eval('a[href]', (as) => as.map((a) => a.getAttribute('href')));
      const local = [...new Set(hrefs.filter((h) => h && !/^(https?:|mailto:|#)/.test(h)))];
      for (const href of local) {
        const url = new URL(href, base + start);
        const r = await page.goto(url.href, { waitUntil: 'domcontentloaded' }).catch(() => null);
        check(`link from ${start} → ${href} resolves`, r && r.status() === 200, String(r && r.status()));
        await page.goto(base + start, { waitUntil: 'domcontentloaded' });
      }
    }
    await context.close();
  }
} finally {
  if (browser) await browser.close();
  server.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
if (failed.length) {
  console.error('\nFailed:');
  failed.forEach((f) => console.error(` - ${f.name} ${f.detail}`));
  process.exit(1);
}
