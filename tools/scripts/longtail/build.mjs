/* Generates the long-tail pages under /tools/time-card/ and
 * /tools/freelance-rate/ from the data in ./data/.
 *
 *   node site-root/tools/scripts/longtail/build.mjs
 *   node site-root/tools/scripts/longtail/build.mjs --only california-overtime
 *
 * Each page is a static index.html: the preset week is worked out here with the
 * same core the browser runs, so every figure in the prose is a figure the page
 * itself produces. The tool rewrites its own <url> entries in the tools sitemap
 * and leaves everything else in the file alone.
 */
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderPage, computeCard, computeRate, cardControls, cardResults, rateControls, rateResults, money } from './render.mjs';
import { statePages } from './data/states.mjs';
import { statePagesB } from './data/states-b.mjs';
import { jobPages } from './data/jobs.mjs';
import { ratePages } from './data/rates.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const TOOLS = path.resolve(HERE, '../..');
const SITE_URL = 'https://tlschs10038.github.io';
const TODAY = '2026-12-13';

const only = (() => {
  const i = process.argv.indexOf('--only');
  return i > -1 ? process.argv[i + 1] : null;
})();

function ruleText(page, result) {
  const r = page.rule;
  const m = r.overtimeMultiplier === undefined ? 1.5 : r.overtimeMultiplier;
  let text;
  if ((r.otRule || 'weekly') === 'both') {
    text = 'overtime after ' + trim(r.dailyThreshold) + ' h a day or ' + trim(r.weeklyThreshold) + ' h a week, at ' + trim(m) + '×';
  } else if (r.otRule === 'daily') {
    text = 'overtime after ' + trim(r.dailyThreshold) + ' h a day at ' + trim(m) + '×';
  } else {
    text = 'overtime after ' + trim(r.weeklyThreshold) + ' h a week at ' + trim(m) + '×';
  }
  if (r.doubleThreshold) text += ', and ' + trim(r.doubleMultiplier || 2) + '× after ' + trim(r.doubleThreshold) + ' h in a day';
  return text;
}

function trim(n) {
  return String(Math.round(Number(n) * 100) / 100);
}

function legalHtml(subject) {
  return [
    '<p><strong>This site is an independent free tool.</strong> It is not affiliated with, endorsed by, or acting on behalf of any government agency, tax, labour or customs authority, bank, payroll provider or other company.</p>',
    `<p>This page adds up hours and multiplies them by a rate. It is not a statement of what ${subject} requires of your employer, and it is not legal, payroll or tax advice. Rules, thresholds and multipliers change, and exemptions turn on details of your job that a calculator cannot see.</p>`,
    '<p>All figures are estimates built only from the times and the rate you enter. Check anything that matters against your contract, your employer\'s written policy and the labour authority named in the sources above before you rely on it or raise a query about your pay.</p>',
    '<p>The service is provided <strong>“as is” and “as available”</strong>, without warranties of any kind, express or implied. To the fullest extent permitted by law, the operator disclaims all liability for any direct, indirect, incidental, special or consequential loss arising from the use of, or reliance on, this page or its output. You are solely responsible for the figures you enter and for the use you make of the result.</p>'
  ].join('');
}

const stats = { written: 0, pages: [] };

async function writeCardPage(page) {
  const { result, tokens } = computeCard(page);
  const rule = ruleText(page, result);
  tokens.summaryNote = rule.charAt(0).toUpperCase() + rule.slice(1) + '. ' +
    (result.rateValid
      ? tokens.totalDecimal + ' h at ' + money(result.rate, 2) + ' an hour comes to ' + money(result.gross, 2) +
        ' before tax, of which ' + money(result.premium, 2) + ' is the overtime premium.'
      : 'Add an hourly rate to turn these hours into pay.');

  const prepared = {
    ...page,
    tool: 'time-card',
    moreTitle: page.moreTitle || 'Other states and jobs',
    moreLede: page.moreLede || 'The same card with the rule set that applies somewhere else.',
    parentLabel: page.parentLabel || 'The full time card calculator',
    controlsHtml: cardControls(page),
    features: page.features,
    config: {
      mode: 'timecard',
      currency: 'USD',
      rate: page.rate,
      days: page.days,
      rule: {
        otRule: page.rule.otRule || 'weekly',
        dailyThreshold: page.rule.dailyThreshold === undefined ? 8 : page.rule.dailyThreshold,
        weeklyThreshold: page.rule.weeklyThreshold === undefined ? 40 : page.rule.weeklyThreshold,
        overtimeMultiplier: page.rule.overtimeMultiplier === undefined ? 1.5 : page.rule.overtimeMultiplier,
        doubleThreshold: page.rule.doubleThreshold || 0,
        doubleMultiplier: page.rule.doubleMultiplier || 2
      }
    },
    legal: legalHtml(page.legalSubject)
  };
  prepared.resultsHtml = cardResults(prepared, { result, tokens });
  return emit(prepared, [...statePages, ...statePagesB, ...jobPages], { result, tokens });
}

async function writeRatePage(page) {
  const { result, tokens } = computeRate(page);
  if (!result.valid) throw new Error(page.slug + ': the preset leaves no billable hours');
  tokens.summaryNote = 'To keep ' + tokens.target + ' at ' + tokens.taxPct + ' tax and ' + tokens.fixedMonthly +
    ' a month in costs, you have to invoice about ' + tokens.revenue + ' a year: ' +
    tokens.billableHours + ' billable hours at ' + tokens.hourly + ' an hour.';

  const prepared = {
    ...page,
    tool: 'freelance-rate',
    moreTitle: page.moreTitle || 'Other trades',
    moreLede: page.moreLede || 'The same calculation with the costs and billable share a different trade carries.',
    parentLabel: page.parentLabel || 'The full freelance rate calculator',
    controlsHtml: rateControls(page),
    config: {
      mode: 'rate',
      target: page.target,
      taxPct: page.taxPct,
      nonBillPct: page.nonBillPct,
      fixedMonthly: page.fixedMonthly,
      hoursPerDay: page.hoursPerDay,
      vacationDays: page.vacationDays ?? 15,
      holidayDays: page.holidayDays ?? 10,
      sickDays: page.sickDays ?? 5,
      variablePct: page.variablePct ?? 3
    },
    legal: legalHtml(page.legalSubject)
  };
  prepared.resultsHtml = rateResults(prepared, { result, tokens });
  return emit(prepared, ratePages, { result, tokens });
}

async function emit(page, siblings, ctx) {
  if (only && page.slug !== only) return;
  const base = page.tool === 'time-card' ? 'time-card' : 'freelance-rate';
  const dir = path.join(TOOLS, base, page.slug);
  const { html, url } = renderPage(page, siblings, ctx);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, 'index.html'), html, 'utf8');
  stats.written++;
  stats.pages.push({ url, slug: page.slug, tool: base, title: page.title });
  console.log('✓ ' + url);
}

async function updateSitemap() {
  const file = path.join(TOOLS, 'sitemap.xml');
  let xml = await readFile(file, 'utf8');
  const keep = xml.replace(/\s*<url>\s*<loc>[^<]*<\/loc>[\s\S]*?<\/url>/g, (block) => {
    const loc = /<loc>([^<]*)<\/loc>/.exec(block);
    const isLongTail = loc && (/\/(time-card|freelance-rate)\/[a-z0-9-]+\/$/.test(loc[1]));
    return isLongTail ? '' : block;
  });
  const lines = stats.pages
    .sort((a, b) => a.url.localeCompare(b.url))
    .map((p) => [
      '  <url>',
      `    <loc>${p.url}</loc>`,
      `    <lastmod>${TODAY}</lastmod>`,
      '    <changefreq>monthly</changefreq>',
      '    <priority>0.7</priority>',
      '  </url>'
    ].join('\n'))
    .join('\n');
  const next = keep.replace(/\n<\/urlset>/, '\n' + lines + '\n</urlset>');
  await writeFile(file, next, 'utf8');
  console.log('sitemap: ' + stats.pages.length + ' long-tail entries written');
}

const all = [...statePages, ...statePagesB, ...jobPages, ...ratePages];
const seen = new Set();
for (const page of all) {
  if (seen.has(page.slug)) throw new Error('duplicate slug ' + page.slug);
  seen.add(page.slug);
}

for (const page of [...statePages, ...statePagesB]) await writeCardPage(page);
for (const page of jobPages) await writeCardPage(page);
for (const page of ratePages) await writeRatePage(page);

if (!only) await updateSitemap();
console.log(stats.written + ' pages written');
