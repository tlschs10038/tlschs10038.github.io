/**
 * tests/ui.test.js — /radar/ 화면 검사 (Playwright, Chromium)
 *   node tests/ui.test.js [--shots]
 *
 * 확인: 파일 4종 200 · 콘솔/페이지 오류 0 · 가로 스크롤 0(390/1280) ·
 *       항목 수(feed.json 계산) · 분류 필터 · 검색 · 정렬 · 북마크 저장 · .ics 내보내기 ·
 *       마감 D-day 계산. --shots를 주면 tests/screens에 스크린샷을 남긴다.
 */
import http from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '/workspace/tmp/pw/node_modules/playwright/index.mjs';

const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'); // site-root
const SHOTS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'screens');
const wantShots = process.argv.includes('--shots');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.xml': 'application/xml',
  '.txt': 'text/plain'
};

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? '✓' : '✗'} ${name}${detail ? ` — ${detail}` : ''}`);
};

const server = http.createServer(async (req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(SITE, p);
  try {
    const body = await readFile(f);
    res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('not found');
  }
});

let browser;
try {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  if (wantShots) await mkdir(SHOTS, { recursive: true });

  browser = await chromium.launch();

  // ---- 파일 응답
  for (const p of ['/radar/', '/radar/style.css', '/radar/app.js', '/radar/data/feed.json', '/favicon.svg']) {
    const r = await fetch(base + p);
    check(`${p} 200`, r.status === 200, String(r.status));
  }

  // ---- 데스크톱
  const desktop = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  desktop.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  desktop.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  const res = await desktop.goto(base + '/radar/', { waitUntil: 'networkidle' });
  check('200 /radar/', res.status() === 200, String(res.status()));

  /* 기대값은 feed.json에서 계산한다 (항목이 들고 날 때마다 하드코딩이 깨진다) */
  const feed = JSON.parse(await readFile(path.join(SITE, 'radar/data/feed.json'), 'utf8'));
  const byCat = (c) => feed.items.filter((i) => i.category === c).length;
  const soonest = feed.items.filter((i) => i.deadline).sort((a, b) => a.deadline.localeCompare(b.deadline))[0];

  check(`항목 ${feed.items.length}건 렌더`, (await desktop.locator('.row').count()) === feed.items.length, String(await desktop.locator('.row').count()));

  const firstId = await desktop.locator('.row').first().getAttribute('data-id');
  check(`기본 정렬 = 마감 임박(${soonest.id} ${soonest.deadline} 먼저)`, firstId === soonest.id, firstId);

  const dday = await desktop.locator('.row[data-id="google-ai-plus-student"] .dday').innerText();
  /* 12/31 마감이므로 오늘 날짜에서 계산한다 (날짜 고정값을 쓰면 하루만 지나도 깨진다) */
  const seoul = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Seoul' }));
  const startDay = new Date(seoul.getFullYear(), seoul.getMonth(), seoul.getDate());
  const expected = Math.round((new Date(2026, 11, 31) - startDay) / 86400000);
  check(`D-day 계산 (Google 12/31 → D-${expected})`, dday === `D-${expected}`, dday);

  const weekStat = await desktop.locator('[data-count-week]').innerText();
  check('이번 주 마감 수 표시', /^\d+$/.test(weekStat), weekStat);

  const soonCount = await desktop.locator('.soon-item').count();
  check('가까운 마감 3건', soonCount === 3, String(soonCount));

  // 필터
  await desktop.click('.chip[data-cat="research"]');
  check(`연구지원 필터 ${byCat('research')}건`, (await desktop.locator('.row:not([hidden])').count()) === byCat('research'),
    String(await desktop.locator('.row:not([hidden])').count()));
  await desktop.click('.chip[data-cat="credits"]');
  check(`크레딧 필터 ${byCat('credits')}건`, (await desktop.locator('.row:not([hidden])').count()) === byCat('credits'),
    String(await desktop.locator('.row:not([hidden])').count()));
  await desktop.click('.chip[data-cat="oss"]');
  check(`릴리스 필터 ${byCat('oss')}건`, (await desktop.locator('.row:not([hidden])').count()) === byCat('oss'),
    String(await desktop.locator('.row:not([hidden])').count()));
  await desktop.click('.chip[data-cat="all"]');

  // 검색
  await desktop.fill('#q', 'Rust');
  check('검색 Rust → 1건', (await desktop.locator('.row:not([hidden])').count()) === 1,
    String(await desktop.locator('.row:not([hidden])').count()));
  await desktop.fill('#q', '장학금');
  check('검색 장학금 → 2건', (await desktop.locator('.row:not([hidden])').count()) === 2,
    String(await desktop.locator('.row:not([hidden])').count()));
  await desktop.fill('#q', '존재하지않는검색어');
  check('결과 없음 안내', await desktop.locator('#empty').isVisible());
  await desktop.fill('#q', '');

  // 정렬
  await desktop.selectOption('#sort', 'recent');
  const recentFirst = await desktop.locator('.row').first().getAttribute('data-date');
  /* 기대값은 feed.json의 가장 최근 date에서 계산한다 (하드코딩하면 새 소식이 들어올 때마다 깨진다) */
  const newest = feed.items.map((i) => i.date).filter(Boolean).sort().pop();
  check(`최근 소식순 첫 항목 = 최신 소식(${newest})`, recentFirst === newest, recentFirst);
  await desktop.selectOption('#sort', 'deadline');

  // 북마크
  const bmBtn = desktop.locator('.row[data-id="msra-2027-joint-research"] .js-bm');
  await bmBtn.click();
  check('북마크 켜짐', (await bmBtn.getAttribute('aria-pressed')) === 'true');
  await desktop.reload({ waitUntil: 'networkidle' });
  const bmAfter = desktop.locator('.row[data-id="msra-2027-joint-research"] .js-bm');
  check('북마크 새로고침 후 유지', (await bmAfter.getAttribute('aria-pressed')) === 'true');
  await desktop.click('#onlyBm');
  check('북마크만 보기 1건', (await desktop.locator('.row:not([hidden])').count()) === 1,
    String(await desktop.locator('.row:not([hidden])').count()));

  // .ics 내보내기
  const [download] = await Promise.all([
    desktop.waitForEvent('download', { timeout: 5000 }),
    desktop.click('#exportIcs')
  ]);
  const icsPath = await download.path();
  const ics = await readFile(icsPath, 'utf8');
  check('ics 파일 이름', /radar-\d{8}\.ics/.test(download.suggestedFilename()), download.suggestedFilename());
  check('ics 내용(VERSION·VEVENT·DTSTART)', ics.includes('BEGIN:VCALENDAR') && ics.includes('BEGIN:VEVENT') &&
    ics.includes('DTSTART;VALUE=DATE:20270115'), ics.split('\r\n').slice(0, 6).join(' | '));

  await desktop.click('#onlyBm'); // 해제
  await desktop.click('.row[data-id="msra-2027-joint-research"] .js-bm'); // 북마크 정리

  // 가로 스크롤
  const overflowDesktop = await desktop.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check('데스크톱 가로 스크롤 0', overflowDesktop <= 0, `${overflowDesktop}px`);

  if (wantShots) {
    await desktop.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; window.scrollTo(0, 0); });
    await desktop.waitForTimeout(2400);
    await desktop.screenshot({ path: path.join(SHOTS, 'desktop-1280x800.png') });
    await desktop.screenshot({ path: path.join(SHOTS, 'desktop-full.png'), fullPage: true });
  }

  // 접근성: 제목·링크에 빈 값 없음
  const emptyLinks = await desktop.$$eval('.row-title a', (as) => as.filter((a) => !a.textContent.trim() || !a.href).length);
  check(`원문 링크 ${feed.items.length}개 모두 유효`, (await desktop.locator('.row-title a').count()) === feed.items.length && emptyLinks === 0);

  await desktop.close();

  // ---- 모바일
  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const mErrors = [];
  mobile.on('console', (m) => { if (m.type() === 'error') mErrors.push(m.text()); });
  mobile.on('pageerror', (e) => mErrors.push('pageerror: ' + e.message));
  await mobile.goto(base + '/radar/', { waitUntil: 'networkidle' });

  const overflowMobile = await mobile.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check('모바일 가로 스크롤 0', overflowMobile <= 0, `${overflowMobile}px`);

  const tap = await mobile.locator('.chip[data-cat="research"]').boundingBox();
  check('칩 터치 영역 ≥ 32px', tap.height >= 32, `${Math.round(tap.height)}px`);

  await mobile.click('.chip[data-cat="credits"]');
  check('모바일 필터 동작', (await mobile.locator('.row:not([hidden])').count()) === byCat('credits'));
  await mobile.click('.chip[data-cat="all"]');

  if (wantShots) {
    await mobile.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; window.scrollTo(0, 0); });
    await mobile.waitForTimeout(400);
    await mobile.screenshot({ path: path.join(SHOTS, 'mobile-390x844.png') });
    await mobile.screenshot({ path: path.join(SHOTS, 'mobile-full.png'), fullPage: true });
  }
  await mobile.close();

  check('데스크톱 콘솔 오류 0', errors.length === 0, errors.join(' / '));
  check('모바일 콘솔 오류 0', mErrors.length === 0, mErrors.join(' / '));
} catch (e) {
  check('예외', false, e && e.message ? e.message : String(e));
} finally {
  if (browser) await browser.close();
  server.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} 통과`);
process.exit(failed.length ? 1 : 0);
