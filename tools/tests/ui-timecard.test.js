/**
 * ui-timecard.test.js — end-to-end checks for the time card calculator.
 *   cd site-root/tools && NODE_PATH=../calc/node_modules node tests/ui-timecard.test.js
 *
 * Serves site-root/tools, then drives the page at 390x844 and 1280x800: HTTP
 * 200, the heading, no console errors, no sideways scroll, no request leaving
 * the site, the AdSense placeholder left alone. Then it fills the card like a
 * visitor would and checks the hours and the money against figures worked out
 * by hand. Screenshots go to work/tools-timecard/.
 */
import http from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = path.resolve(ROOT, '../../work/tools-timecard');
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

const text = (page, sel) => page.textContent(sel).then((t) => (t || '').trim()).catch(() => '');
const wait = (page, ms = 150) => page.waitForTimeout(ms);
const money = (s) => Number(String(s).replace(/[^0-9.\-]/g, ''));

let browser;
try {
  const { chromium } = await import('playwright');
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/`;
  await mkdir(SHOTS, { recursive: true });
  browser = await chromium.launch({ args: ['--no-sandbox'] });

  for (const [viewport, label] of [
    [{ width: 390, height: 844 }, 'mobile'],
    [{ width: 1280, height: 800 }, 'desktop']
  ]) {
    const context = await browser.newContext({
      viewport,
      deviceScaleFactor: 1,
      acceptDownloads: true,
      permissions: ['clipboard-read', 'clipboard-write']
    });
    const page = await context.newPage();
    const errors = [];
    const external = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('request', (r) => {
      const u = r.url();
      if (!u.startsWith(base) && !u.startsWith('data:') && !u.startsWith('blob:')) external.push(u);
    });

    /* ---------------------------------------------------------- the page */

    const resp = await page.goto(base + 'time-card/', { waitUntil: 'load' });
    check(`${label} status 200`, resp && resp.status() === 200, String(resp && resp.status()));
    check(`${label} heading`, (await text(page, 'h1')) === 'From clock-in to gross pay', await text(page, 'h1'));
    await wait(page, 250);

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(`${label} no sideways scroll`, overflow <= 1, `${overflow}px`);

    check(`${label} no request leaves the site`, external.length === 0, external.join(' | ').slice(0, 160));

    const adsMeta = await page.getAttribute('meta[name="google-adsense-account"]', 'content');
    check(`${label} AdSense account meta`, adsMeta === 'ca-pub-3579535751257390', String(adsMeta));
    check(`${label} hidden ad placeholders`, (await page.locator('ins.adsbygoogle[data-ad-slot="0000000000"]').count()) >= 1);
    check(`${label} no eager ad script`, (await page.locator('script[src*="adsbygoogle.js"]').count()) === 0);

    const canonical = await page.getAttribute('link[rel="canonical"]', 'href');
    check(`${label} canonical`, canonical === 'https://tlschs10038.github.io/tools/time-card/', String(canonical));
    check(`${label} og:title`, !!(await page.getAttribute('meta[property="og:title"]', 'content')));
    check(`${label} FAQ items`, (await page.locator('.faq details').count()) >= 6, String(await page.locator('.faq details').count()));
    check(`${label} schema parses`, await page.evaluate(() => {
      const nodes = Array.from(document.querySelectorAll('script[type="application/ld+json"]'));
      return nodes.length === 1 && (() => { try { JSON.parse(nodes[0].textContent); return true; } catch { return false; } })();
    }));
    check(`${label} Korean hub link at the top`, (await page.locator('.head-nav a[href="../../calc/"]').count()) === 1);

    /* -------------------------------------------------------- defaults */

    check(`${label} default rows 7`, (await page.locator('.tc-day').count()) === 7);
    check(`${label} default total 40h 00m`, (await text(page, '[data-out="totalHours"]')) === '40h 00m', await text(page, '[data-out="totalHours"]'));
    check(`${label} default gross $740.00`, (await text(page, '[data-out="gross"]')) === '$740.00', await text(page, '[data-out="gross"]'));
    check(`${label} default no overtime`, (await text(page, '[data-out="otHours"]')) === '0m', await text(page, '[data-out="otHours"]'));
    check(`${label} default unpaid break 2h 30m`, (await text(page, '[data-out="breakHours"]')) === '2h 30m', await text(page, '[data-out="breakHours"]'));
    check(`${label} day table has 7 rows`, (await page.locator('#dayBody tr').count()) === 7, String(await page.locator('#dayBody tr').count()));

    /* ------------------------------------------------------ clear + sample */

    await page.click('#clearBtn');
    await wait(page);
    check(`${label} clear empties the card`, (await text(page, '[data-out="totalHours"]')) === '0m', await text(page, '[data-out="totalHours"]'));

    await page.click('#sampleBtn');
    await wait(page, 200);
    check(`${label} sample total 45h 00m`, (await text(page, '[data-out="totalHours"]')) === '45h 00m', await text(page, '[data-out="totalHours"]'));
    check(`${label} sample regular 40h 00m`, (await text(page, '[data-out="regularHours"]')) === '40h 00m', await text(page, '[data-out="regularHours"]'));
    check(`${label} sample overtime 5h 00m`, (await text(page, '[data-out="otHours"]')) === '5h 00m', await text(page, '[data-out="otHours"]'));
    check(`${label} sample gross $878.75`, (await text(page, '[data-out="gross"]')) === '$878.75', await text(page, '[data-out="gross"]'));
    check(`${label} sample regular pay $740.00`, (await text(page, '[data-out="regularPay"]')) === '$740.00', await text(page, '[data-out="regularPay"]'));
    check(`${label} sample overtime pay $138.75`, (await text(page, '[data-out="overtimePay"]')) === '$138.75', await text(page, '[data-out="overtimePay"]'));
    check(`${label} sample straight time $832.50`, (await text(page, '[data-out="straight"]')) === '$832.50', await text(page, '[data-out="straight"]'));
    check(`${label} sample premium $46.25`, (await text(page, '[data-out="premium"]')) === '$46.25', await text(page, '[data-out="premium"]'));
    check(`${label} sample split day is 8.50 h`, (await text(page, '#dayBody tr:nth-child(4) td:nth-child(4)')).startsWith('8.50'),
      await text(page, '#dayBody tr:nth-child(4) td:nth-child(4)'));
    check(`${label} sample Saturday is mostly overtime`, (await text(page, '#dayBody tr:nth-child(6) td:nth-child(6)')) === '4.50',
      await text(page, '#dayBody tr:nth-child(6) td:nth-child(6)'));
    check(`${label} sample Friday crosses the 40-hour mark`, (await text(page, '#dayBody tr:nth-child(5) td:nth-child(6)')) === '0.50',
      await text(page, '#dayBody tr:nth-child(5) td:nth-child(6)'));
    check(`${label} live region reports the total`, (await text(page, '#liveResult')).includes('45h 00m'), await text(page, '#liveResult'));
    check(`${label} bars drawn`, (await page.locator('#bars .tc-bar-col').count()) === 7, String(await page.locator('#bars .tc-bar-col').count()));

    await page.screenshot({ path: path.join(SHOTS, `${label}.png`), fullPage: true });
    console.log(`   screenshot → ${path.join(SHOTS, `${label}.png`)}`);

    /* ------------------------------------------------------ overtime rules */

    await page.selectOption('#otRule', 'daily');
    await wait(page);
    check(`${label} daily rule: overtime 30m`, (await text(page, '[data-out="otHours"]')) === '30m', await text(page, '[data-out="otHours"]'));
    check(`${label} daily rule: regular 44h 30m`, (await text(page, '[data-out="regularHours"]')) === '44h 30m', await text(page, '[data-out="regularHours"]'));
    check(`${label} daily rule: gross $837.13`, (await text(page, '[data-out="gross"]')) === '$837.13', await text(page, '[data-out="gross"]'));
    check(`${label} daily rule explains itself`, (await text(page, '#summaryNote')).includes('after 8 h a day'), await text(page, '#summaryNote'));

    await page.selectOption('#otRule', 'both');
    await wait(page);
    check(`${label} both rules: no hour counted twice`, (await text(page, '[data-out="otHours"]')) === '5h 00m', await text(page, '[data-out="otHours"]'));
    check(`${label} both rules: back to $878.75`, (await text(page, '[data-out="gross"]')) === '$878.75', await text(page, '[data-out="gross"]'));

    await page.selectOption('#otRule', 'weekly');
    await wait(page);

    await page.click('[data-mult="2"]');
    await wait(page);
    check(`${label} 2x multiplier: $925.00`, (await text(page, '[data-out="gross"]')) === '$925.00', await text(page, '[data-out="gross"]'));
    await page.click('[data-mult="1.5"]');
    await wait(page);
    check(`${label} back to 1.5x: $878.75`, (await text(page, '[data-out="gross"]')) === '$878.75', await text(page, '[data-out="gross"]'));

    /* ---------------------------------------------------------- rounding */

    await page.click('#clearBtn');
    await wait(page);
    await page.fill('[aria-label="Monday start time"]', '08:07');
    await page.fill('[aria-label="Monday end time"]', '16:38');
    await page.fill('[aria-label="Monday unpaid break in minutes"]', '30');
    await wait(page);
    await page.click('#roundingDetails > summary');
    await wait(page);
    check(`${label} exact minutes: 8.02 h`, (await text(page, '#dayBody tr:nth-child(1) td:nth-child(4)')).startsWith('8.02'),
      await text(page, '#dayBody tr:nth-child(1) td:nth-child(4)'));
    await page.selectOption('#rounding', '15');
    await wait(page);
    check(`${label} quarter-hour rounding: 8.25 h`, (await text(page, '#dayBody tr:nth-child(1) td:nth-child(4)')).startsWith('8.25'),
      await text(page, '#dayBody tr:nth-child(1) td:nth-child(4)'));
    check(`${label} rounded day reads 8h 15m`, (await text(page, '#dayBody tr:nth-child(1) td:nth-child(4)')).includes('8h 15m'));
    await page.selectOption('#rounding', '0');
    await wait(page);

    /* ---------------------------------------------------- night shift */

    await page.fill('[aria-label="Monday start time"]', '');
    await page.fill('[aria-label="Monday end time"]', '');
    await page.fill('[aria-label="Monday unpaid break in minutes"]', '');
    await page.fill('[aria-label="Tuesday start time"]', '22:00');
    await page.fill('[aria-label="Tuesday end time"]', '06:00');
    await wait(page);
    check(`${label} night shift counts 8 hours`, (await text(page, '#dayBody tr:nth-child(2) td:nth-child(4)')).startsWith('8.00'),
      await text(page, '#dayBody tr:nth-child(2) td:nth-child(4)'));
    check(`${label} night shift shows overnight times`, (await text(page, '#dayBody tr:nth-child(2) td:nth-child(2)')) === '22:00–06:00',
      await text(page, '#dayBody tr:nth-child(2) td:nth-child(2)'));

    /* ------------------------------------------------------- two weeks */

    await page.click('#clearBtn');
    await wait(page);
    await page.click('#sampleBtn');
    await wait(page, 200);
    await page.click('[data-period="biweek"]');
    await wait(page, 200);
    check(`${label} two weeks: 14 rows of days`, (await page.locator('.tc-day').count()) === 14);
    check(`${label} two weeks: total 90h 00m`, (await text(page, '[data-out="totalHours"]')) === '90h 00m', await text(page, '[data-out="totalHours"]'));
    check(`${label} two weeks: overtime tested per week, 10h`, (await text(page, '[data-out="otHours"]')) === '10h 00m', await text(page, '[data-out="otHours"]'));
    check(`${label} two weeks: gross $1,757.50`, (await text(page, '[data-out="gross"]')) === '$1,757.50', await text(page, '[data-out="gross"]'));
    check(`${label} two weeks: table grouped by week`, (await page.locator('#dayBody tr.tc-group').count()) === 2);

    /* -------------------------------------------------------- persistence */

    await page.reload({ waitUntil: 'load' });
    await wait(page, 250);
    check(`${label} reload keeps the card`, (await text(page, '[data-out="totalHours"]')) === '90h 00m', await text(page, '[data-out="totalHours"]'));
    check(`${label} reload keeps two-week period`,
      (await page.getAttribute('[data-period="biweek"]', 'aria-pressed')) === 'true');

    /* --------------------------------------------------------- the output */

    const [download] = await Promise.all([page.waitForEvent('download'), page.click('#csvBtn')]);
    const csvPath = await download.path();
    const csv = await readFile(csvPath, 'utf8');
    check(`${label} CSV file name`, /time-card-\d{4}-\d{2}-\d{2}\.csv/.test(download.suggestedFilename()), download.suggestedFilename());
    check(`${label} CSV header`, csv.includes('Date,Day,Times,Unpaid break (min),Hours (decimal),Hours (h:m),Regular,Overtime,Pay'), csv.slice(0, 120));
    check(`${label} CSV carries 14 day rows`, csv.trim().split('\r\n').filter((l) => /^\d{4}-\d{2}-\d{2},/.test(l)).length === 14);
    check(`${label} CSV total gross`, csv.includes('Total gross pay,1757.50,USD'), csv.split('\r\n').slice(-3).join(' | '));

    await page.click('#copyBtn');
    await wait(page, 300);
    const clip = await page.evaluate(() => navigator.clipboard.readText().catch(() => ''));
    check(`${label} copy puts the card on the clipboard`, clip.includes('Time card') && clip.includes('Total gross pay'), clip.slice(0, 60));
    check(`${label} copy toast`, (await text(page, '#toast')).length > 0, await text(page, '#toast'));

    check(`${label} console errors 0`, errors.length === 0, errors.join(' | ').slice(0, 220));

    await context.close();
  }

  await browser.close();
} catch (e) {
  console.error('TEST RUN FAILED:', e);
  if (browser) await browser.close().catch(() => {});
  server.close();
  process.exitCode = 1;
} finally {
  server.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
if (failed.length) {
  console.log('FAILED:');
  failed.forEach((f) => console.log(`  ✗ ${f.name} — ${f.detail}`));
  process.exitCode = 1;
}
