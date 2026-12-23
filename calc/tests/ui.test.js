/**
 * ui.test.js — 생활 계산기 화면 검사 (Playwright, Chromium).
 *   node tests/ui.test.js [--shots]
 *
 * 확인: 8개 페이지 200·콘솔 오류 0·가로 스크롤 0, 새 계산기 3종의 실제 계산값,
 *       중개보수 거래 종류 전환, 애드센스 메타·스크립트.
 */
import http from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = path.join(ROOT, 'tests/screens');
const wantShots = process.argv.includes('--shots');
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.xml': 'application/xml', '.txt': 'text/plain' };

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? '✓' : '✗'} ${name}${detail ? ` — ${detail}` : ''}`);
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
    res.end(existsSync(path.join(ROOT, '404.html')) ? await readFile(path.join(ROOT, '404.html')) : 'not found');
  }
});

let browser;
try {
  const { chromium } = await import('playwright');
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/`;
  if (wantShots) await mkdir(SHOTS, { recursive: true });
  browser = await chromium.launch({ args: ['--no-sandbox'] });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const page = await context.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));

  const pages = ['index.html', 'salary.html', 'loan.html', 'severance.html', 'savings.html', 'hourly.html', 'unemployment.html', 'jeonse.html', 'brokerage.html', 'about.html', 'contact.html', 'privacy.html', 'terms.html'];
  for (const p of pages) {
    const resp = await page.goto(base + p, { waitUntil: 'networkidle' });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(`${p} 200·오류 없음·넘침 없음`, resp.status() === 200 && overflow <= 1, `${resp.status()} · ${overflow}px`);
  }

  check('콘솔 오류 0 (전체)', errors.length === 0, errors.slice(0, 3).join(' | '));

  /* ---------- 실업급여 ---------- */
  await page.goto(base + 'unemployment.html', { waitUntil: 'networkidle' });
  const readOut = async (name) => (await page.textContent(`[data-out="${name}"]`))?.trim();
  check('실업급여 기본 1일액', (await readOut('main')) === '68,480', await readOut('main'));
  check('실업급여 기본 기간', (await readOut('days')) === '180일', await readOut('days'));
  check('실업급여 기본 총액', (await readOut('total')) === '12,326,400원', await readOut('total'));
  check('실업급여 적용 기준', (await readOut('basis')) === '하한액', await readOut('basis'));

  await page.fill('input[name="wage"]', '400');
  await page.waitForTimeout(120);
  check('월 400만원 → 2027년 하한 우선 68,480', (await readOut('main')) === '68,480', await readOut('main'));

  await page.fill('input[name="wage"]', '300');
  await page.fill('input[name="age"]', '55');
  await page.fill('input[name="years"]', '12');
  await page.waitForTimeout(120);
  check('50세 이상 12년 → 270일', (await readOut('days')) === '270일', await readOut('days'));
  const adsUn = await page.evaluate(() => ({
    meta: !!document.querySelector('meta[name="google-adsense-account"][content="ca-pub-3579535751257390"]'),
    script: !!document.querySelector('script[src*="adsbygoogle"][src*="ca-pub-3579535751257390"]'),
  }));
  check('실업급여 애드센스 메타·스크립트', adsUn.meta && adsUn.script, JSON.stringify(adsUn));
  if (wantShots) await page.screenshot({ path: path.join(SHOTS, 'calc-unemployment-mobile.png'), fullPage: false });

  /* ---------- 전월세 ---------- */
  await page.goto(base + 'jeonse.html', { waitUntil: 'networkidle' });
  check('전월세 기본 월세', (await readOut('main')) === '1,093,750', await readOut('main'));
  check('전월세 법정 상한', (await readOut('cap')) === '5.25%', await readOut('cap'));
  await page.fill('input[name="rate"]', '7');
  await page.waitForTimeout(120);
  const warnText = (await page.textContent('[data-warn]')) || '';
  check('법정 상한 초과 경고', warnText.includes('법정 상한'), warnText.slice(0, 40));
  await page.fill('input[name="rate"]', '5.25');
  await page.fill('input[name="rent"]', '80');
  await page.waitForTimeout(120);
  check('월세 → 전세 환산', (await readOut('deposit')) === '232,857,143원', await readOut('deposit'));
  if (wantShots) await page.screenshot({ path: path.join(SHOTS, 'calc-jeonse-mobile.png') });

  /* ---------- 중개보수 ---------- */
  await page.goto(base + 'brokerage.html', { waitUntil: 'networkidle' });
  check('매매 5억 부가세 포함', (await readOut('main')) === '2,200,000', await readOut('main'));
  check('매매 요율 0.4%', (await readOut('rateShown')) === '0.4%', await readOut('rateShown'));
  await page.selectOption('select[name="kind"]', 'lease');
  await page.waitForTimeout(150);
  const saleHidden = await page.evaluate(() => document.querySelector('input[name="price"]').closest('.field').hidden);
  const leaseShown = await page.evaluate(() => !document.querySelector('input[name="deposit"]').closest('.field').hidden);
  check('거래 종류 전환 시 입력칸 교체', saleHidden && leaseShown, `${saleHidden}/${leaseShown}`);
  check('전세 3억 부가세 포함', (await readOut('main')) === '990,000', await readOut('main'));
  await page.fill('input[name="deposit"]', '1000');
  await page.fill('input[name="rent"]', '50');
  await page.waitForTimeout(120);
  check('월세 1천/50만 환산 요율', (await readOut('rateShown')) === '0.4%', await readOut('rateShown'));
  check('월세 1천/50만 중개보수', (await readOut('main')) === '264,000', await readOut('main'));
  if (wantShots) await page.screenshot({ path: path.join(SHOTS, 'calc-brokerage-mobile.png') });

  /* ---------- 홈 카드 · 320px ---------- */
  await page.goto(base, { waitUntil: 'networkidle' });
  const cards = await page.locator('.cards .card').count();
  check('홈 카드 20개', cards === 20, `${cards}개`);
  await page.fill('#calc-q', 'ㅂㄱㅅ');
  await page.waitForTimeout(120);
  const choseongVisible = await page.locator('.cards .card:not([hidden])').count();
  const choseongText = await page.locator('.cards .card:not([hidden])').allTextContents();
  check('허브 초성 검색', choseongVisible >= 1 && choseongText.some(t => t.includes('부가가치세')), `${choseongVisible}개`);
  await page.fill('#calc-q', '복비');
  await page.waitForTimeout(120);
  const synonymText = await page.locator('.cards .card:not([hidden])').first().textContent();
  check('허브 상황어 검색', synonymText.includes('중개보수'), synonymText.trim().slice(0, 30));
  await page.click('[data-filter="tax"]');
  await page.waitForTimeout(120);
  const taxVisible = await page.locator('.cards .card:not([hidden])').count();
  check('허브 분야 필터', taxVisible === 0, `${taxVisible}개`);
  await page.click('#calc-no-result [data-reset-find]');
  await page.waitForTimeout(120);
  check('허브 검색 초기화', await page.locator('.cards .card:not([hidden])').count() === 20);
  await page.goto(base + 'vat.html', { waitUntil: 'networkidle' });
  check('결과 공유 버튼', await page.getByRole('button', { name: '결과 공유' }).count() === 1);
  await page.goto(base, { waitUntil: 'networkidle' });
  const small = await browser.newPage({ viewport: { width: 320, height: 720 } });
  for (const p of ['unemployment.html', 'jeonse.html', 'brokerage.html', 'index.html']) {
    await small.goto(base + p, { waitUntil: 'networkidle' });
    const ov = await small.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(`320px ${p}`, ov <= 1, `${ov}px`);
  }
  await small.close();
  if (wantShots) await page.screenshot({ path: path.join(SHOTS, 'calc-home-desktop.png'), fullPage: true });
} catch (e) {
  check('테스트 실행', false, String(e?.message || e));
  console.error(e);
} finally {
  if (browser) await browser.close();
  server.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${failed.length ? '실패' : '통과'} — 검사 ${results.length}개, 실패 ${failed.length}개`);
process.exit(failed.length ? 1 : 0);
