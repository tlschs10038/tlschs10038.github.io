/**
 * ui.test.js — end-to-end checks for the /tools/ pages (Playwright, Chromium).
 *   NODE_PATH=../calc/node_modules node tests/ui.test.js [--shots]
 *
 * Checks: every page 200, console errors 0, no sideways scroll, the three
 * tools produce the expected numbers when driven like a visitor, AdSense once
 * per page, and screenshots on a phone and a desktop viewport.
 */
import http from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = path.join(ROOT, 'tests/screens');
const wantShots = process.argv.includes('--shots');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.xml': 'application/xml', '.txt': 'text/plain'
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

let browser;
try {
  const { chromium } = await import('playwright');
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/`;
  if (wantShots) await mkdir(SHOTS, { recursive: true });
  browser = await chromium.launch({ args: ['--no-sandbox'] });

  const pages = [
    ['index.html', 'Small tools that run in your browser'],
    ['kr-tax-refund/', 'Korea tax refund calculator'],
    ['kr-size-converter/', 'Korean size converter'],
    ['word-counter/', 'Word and character counter'],
    ['privacy.html', 'Privacy'],
    ['contact.html', 'Contact']
  ];

  for (const [viewport, label] of [
    [{ width: 390, height: 844 }, 'mobile'],
    [{ width: 1280, height: 900 }, 'desktop']
  ]) {
    const context = await browser.newContext({ viewport, deviceScaleFactor: label === 'mobile' ? 2 : 1 });
    const page = await context.newPage();
    const errors = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push(String(e)));

    for (const [url, heading] of pages) {
      errors.length = 0;
      const resp = await page.goto(base + url, { waitUntil: 'load' });
      check(`${label} ${url} status 200`, resp && resp.status() === 200, String(resp && resp.status()));
      const h1 = (await page.textContent('h1').catch(() => '')) || '';
      check(`${label} ${url} h1`, h1.includes(heading), h1.trim().slice(0, 60));
      await page.waitForTimeout(120);

      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      check(`${label} ${url} no sideways scroll`, overflow <= 1, `${overflow}px`);

      const ads = await page.locator('script[src*="adsbygoogle"]').count();
      check(`${label} ${url} AdSense script once`, ads === 1, `${ads}`);

      check(`${label} ${url} console errors 0`, errors.length === 0, errors.join(' | ').slice(0, 200));

      if (wantShots) {
        const name = url.replace(/\//g, '-').replace('.html', '') || 'index';
        await page.screenshot({ path: path.join(SHOTS, `tools-${name}-${label}.png`), fullPage: true });
      }
    }

    /* ---------------- tax refund page behaviour ---------------- */

    await page.goto(base + 'kr-tax-refund/', { waitUntil: 'load' });
    const refund = () => page.textContent('[data-out="refund"]');
    await page.fill('input[name="amount"]', '100000');
    await page.waitForTimeout(80);
    check(`${label} refund on ₩100,000`, (await refund()) === '7,000', await refund());
    check(`${label} VAT line on ₩100,000`, (await page.textContent('[data-out="vatIn"]')).includes('9,091'),
      await page.textContent('[data-out="vatIn"]'));
    check(`${label} share of price`, (await page.textContent('[data-out="share"]')) === '7.00%',
      await page.textContent('[data-out="share"]'));
    check(`${label} route is in-store`, (await page.textContent('[data-out="route"]')).startsWith('In-store'),
      await page.textContent('[data-out="route"]'));

    await page.fill('input[name="amount"]', '14999');
    await page.waitForTimeout(80);
    check(`${label} under minimum pays nothing`, (await refund()) === '0', await refund());
    check(`${label} under minimum warns`, await page.isVisible('#rf-warn'));

    await page.fill('input[name="amount"]', '1000000');
    await page.waitForTimeout(80);
    check(`${label} ₩1,000,000 pays ₩75,000`, (await refund()) === '75,000', await refund());
    check(`${label} ₩1,000,000 goes downtown`, (await page.textContent('[data-out="route"]')).startsWith('Over the in-store limit'));

    await page.fill('input[name="amount"]', '999999');
    await page.waitForTimeout(80);
    check(`${label} bracket tip appears near a cliff`, await page.isVisible('#rf-tip'));
    check(`${label} bracket tip names ₩1,000,000`, (await page.textContent('#rf-tip')).includes('1,000,000'));

    /* currency entry: $85 at the reference rate */
    await page.fill('input[name="amount"]', '85');
    await page.selectOption('select[name="unit"]', 'USD');
    await page.waitForTimeout(80);
    const paid = await page.textContent('[data-out="price"]');
    check(`${label} $85 converts to ₩111,546`, paid.includes('111,546'), paid);
    check(`${label} $85 pays ₩7,000`, (await refund()) === '7,000', await refund());
    const usdRefund = await page.textContent('[data-out="fxUSD"]');
    check(`${label} refund shown in dollars`, usdRefund === '$5.33', usdRefund);

    /* editing a rate re-renders the conversion */
    await page.fill('[data-rate="USD"]', '1400');
    await page.waitForTimeout(80);
    check(`${label} edited rate changes the dollar refund`,
      (await page.textContent('[data-out="fxUSD"]')) === '$5.00', await page.textContent('[data-out="fxUSD"]'));
    await page.click('[data-rate-reset]');
    await page.waitForTimeout(80);
    check(`${label} reset restores the reference rate`,
      (await page.textContent('[data-out="fxUSD"]')) === '$5.33', await page.textContent('[data-out="fxUSD"]'));

    /* ---------------- size converter behaviour ---------------- */

    await page.goto(base + 'kr-size-converter/', { waitUntil: 'load' });
    await page.selectOption('select[name="shoeMm"]', '250');
    await page.waitForTimeout(80);
    check(`${label} 250 mm is US 7`, (await page.textContent('[data-out="shoeUs"]')) === '7',
      await page.textContent('[data-out="shoeUs"]'));
    check(`${label} 250 mm is EU 40`, (await page.textContent('[data-out="shoeEu"]')) === '40');
    check(`${label} men's chart highlighted`, (await page.locator('[data-shoe-row="men:250"]').getAttribute('class') || '').includes('is-now'));

    await page.click('input[name="shoeGender"][value="women"]');
    await page.waitForTimeout(80);
    check(`${label} women's 250 is US 8`, (await page.textContent('[data-out="shoeUs"]')) === '8',
      await page.textContent('[data-out="shoeUs"]'));

    await page.click('input[name="shoeMode"][value="us"]');
    await page.waitForTimeout(80);
    check(`${label} US input appears`, await page.isVisible('input[name="shoeUs"]'));
    await page.fill('input[name="shoeUs"]', '9');
    await page.waitForTimeout(80);
    check(`${label} women's US 9 is 260 mm`, (await page.textContent('[data-out="shoeMmOut"]')) === '260 mm',
      await page.textContent('[data-out="shoeMmOut"]'));

    await page.click('input[name="clothesGender"][value="women"]');
    await page.waitForTimeout(60);
    await page.selectOption('select[name="clothesKr"]', '55');
    await page.waitForTimeout(80);
    check(`${label} 55 is US 4–6`, (await page.textContent('[data-out="clUs"]')) === '4–6',
      await page.textContent('[data-out="clUs"]'));
    check(`${label} 55 is a small`, (await page.textContent('[data-out="clLetter"]')) === 'S');

    await page.fill('input[name="bustCm"]', '88');
    await page.waitForTimeout(80);
    check(`${label} bust 88 cm finds 66`, (await page.textContent('[data-out="clKr2"]')) === '66',
      await page.textContent('[data-out="clKr2"]'));

    await page.click('input[name="clothesGender"][value="men"]');
    await page.waitForTimeout(80);
    check(`${label} men's chart switches labels`, (await page.textContent('[data-out="clM1Label"]')) === 'Chest',
      await page.textContent('[data-out="clM1Label"]'));
    await page.selectOption('select[name="clothesKr"]', '100');
    await page.waitForTimeout(80);
    check(`${label} men 100 is US 40`, (await page.textContent('[data-out="clUs"]')) === '40',
      await page.textContent('[data-out="clUs"]'));

    /* ---------------- word counter behaviour ---------------- */

    await page.goto(base + 'word-counter/', { waitUntil: 'load' });
    await page.fill('textarea[name="text"]', 'Hello world. This is a test.');
    await page.waitForTimeout(80);
    check(`${label} six words`, (await page.textContent('[data-out="words"]')) === '6',
      await page.textContent('[data-out="words"]'));
    check(`${label} 28 characters`, (await page.textContent('[data-out="chars"]')) === '28');
    check(`${label} 23 characters without spaces`, (await page.textContent('[data-out="charsNoSpaces"]')) === '23');
    check(`${label} two sentences`, (await page.textContent('[data-out="sentences"]')) === '2');

    await page.click('[data-case="title"]');
    await page.waitForTimeout(60);
    check(`${label} title case`, (await page.inputValue('[data-case-output]')) === 'Hello World. This Is A Test.',
      await page.inputValue('[data-case-output]'));

    await page.click('[data-case="snake"]');
    await page.waitForTimeout(60);
    check(`${label} snake case`, (await page.inputValue('[data-case-output]')) === 'hello_world_this_is_a_test');

    await page.click('button[name="clear"]');
    await page.waitForTimeout(60);
    check(`${label} clear empties the counts`, (await page.textContent('[data-out="words"]')) === '0');

    await context.close();
  }

  /* ---------------- links resolve ---------------- */

  {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto(base, { waitUntil: 'load' });
    const hrefs = await page.$$eval('a[href]', (as) => as.map((a) => a.getAttribute('href')));
    const local = [...new Set(hrefs.filter((h) => h && !/^(https?:|mailto:|#)/.test(h)))];
    for (const href of local) {
      const url = new URL(href, base + 'index.html').href;
      const r = await page.goto(url, { waitUntil: 'domcontentloaded' }).catch(() => null);
      check(`link ${href} resolves`, r && r.status() === 200, String(r && r.status()));
    }
    await context.close();
  }

  /* ---------------- theme toggle ---------------- */

  {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto(base + 'word-counter/', { waitUntil: 'load' });
    const before = await page.getAttribute('html', 'data-theme');
    await page.click('[data-theme-toggle]');
    await page.waitForTimeout(100);
    const after = await page.getAttribute('html', 'data-theme');
    check('theme toggle switches', before !== after, `${before} → ${after}`);
    await page.reload({ waitUntil: 'load' });
    check('theme choice survives a reload', (await page.getAttribute('html', 'data-theme')) === after);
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
