/* Renders one long-tail page from its data record.
 *
 * Everything that is a number is computed here from the same core the page
 * runs in the browser, so the prose, the JSON-LD and the calculator cannot
 * disagree. A token the renderer does not know is a build error, not an empty
 * gap on the page.
 */
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const SITE = 'https://tlschs10038.github.io';

let TC = null;
let FR = null;

function core() {
  if (!TC) TC = require('../../time-card/core.js').TimeCardCore;
  if (!FR) FR = require('../../freelance-rate/core.js');
  return { TC, FR };
}

const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export function money(value, digits = 2) {
  if (!Number.isFinite(value)) return '$—';
  const d = digits;
  const neg = value < 0;
  const fixed = Math.abs(value).toFixed(d);
  const [whole, frac] = fixed.split('.');
  const grouped = whole.replace(/\B(?=(?:\d{3})+(?!\d))/g, ',');
  return (neg ? '-' : '') + '$' + grouped + (frac ? '.' + frac : '');
}

export function group(value, digits = 0) {
  const fixed = Number(value).toFixed(digits);
  const [whole, frac] = fixed.split('.');
  return whole.replace(/\B(?=(?:\d{3})+(?!\d))/g, ',') + (frac ? '.' + frac : '');
}

export function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/* --------------------------------------------------------------- the maths */

export function computeCard(page) {
  const { TC } = core();
  const r = page.rule;
  const state = {
    rate: page.rate,
    currency: 'USD',
    otRule: r.otRule || 'weekly',
    dailyThreshold: r.dailyThreshold === undefined ? 8 : r.dailyThreshold,
    weeklyThreshold: r.weeklyThreshold === undefined ? 40 : r.weeklyThreshold,
    overtimeMultiplier: r.overtimeMultiplier === undefined ? 1.5 : r.overtimeMultiplier,
    doubleThreshold: r.doubleThreshold || 0,
    doubleMultiplier: r.doubleMultiplier || 2,
    rounding: 0,
    weeks: [page.days.map((row, i) => ({
      name: DAY_NAMES[i],
      shifts: [{ start: row[0], end: row[1], breakMinutes: String(row[2] ?? 0) }]
    }))]
  };
  const result = TC.compute(state);
  return {
    result,
    tokens: {
      rate: money(result.rate, 2),
      otRate: money(result.rate * result.multiplier, 2),
      doubleRate: money(result.rate * result.doubleMultiplier, 2),
      gross: money(result.gross, 2),
      premium: money(result.premium, 2),
      straight: money(result.straight, 2),
      totalHours: TC.hm(result.minutes),
      totalDecimal: TC.decimal(result.minutes),
      regularHours: TC.hm(result.regularMinutes),
      regularDecimal: TC.decimal(result.regularMinutes),
      otHours: TC.hm(result.otMinutes),
      otDecimal: TC.decimal(result.otMinutes),
      doubleHours: TC.hm(result.doubleMinutes),
      doubleDecimal: TC.decimal(result.doubleMinutes),
      breakHours: TC.hm(result.breakMinutes),
      daysWorked: String(result.daysWorked),
      averagePay: money(result.averagePay, 2)
    }
  };
}

export function computeRate(page) {
  const { FR } = core();
  const r = FR.computeRate({
    mode: 'net',
    target: page.target,
    taxPct: page.taxPct,
    vacationDays: page.vacationDays ?? 15,
    holidayDays: page.holidayDays ?? 10,
    sickDays: page.sickDays ?? 5,
    hoursPerDay: page.hoursPerDay,
    nonBillPct: page.nonBillPct,
    fixedMonthly: page.fixedMonthly,
    variablePct: page.variablePct ?? 3
  });
  return {
    result: r,
    tokens: {
      target: money(r.target, 0),
      taxPct: group(r.taxPct, 0) + '%',
      nonBillPct: group(r.nonBillPct, 0) + '%',
      fixedMonthly: money(r.fixedMonthly, 0),
      fixedAnnual: money(r.fixedAnnual, 0),
      hoursPerDay: group(r.hoursPerDay, 1),
      hourly: money(r.hourly, 0),
      daily: money(r.daily, 0),
      weekly: money(r.weekly, 0),
      monthly: money(r.monthly, 0),
      revenue: money(r.revenue, 0),
      expenses: money(r.expenses, 0),
      tax: money(r.tax, 0),
      takeHome: money(r.takeHome, 0),
      takeHomeMonthly: money(r.takeHomeMonthly, 0),
      billableHours: group(r.billableHours, 0),
      billableWeek: group(r.billableHoursPerWeek, 1),
      netHour: money(r.netPerHour, 0),
      deskHours: group(r.deskHours, 0),
      daysOff: group(r.daysOff, 0),
      billableDays: group(r.billableDays, 0)
    }
  };
}

/* -------------------------------------------------------------- the tokens */

function fill(text, tokens) {
  return String(text).replace(/\{\{(\w+)\}\}/g, (whole, key) => {
    if (!(key in tokens)) throw new Error('Unknown token ' + whole);
    return tokens[key];
  });
}

function fillDeep(value, tokens) {
  if (typeof value === 'string') return fill(value, tokens);
  if (Array.isArray(value)) return value.map((v) => fillDeep(v, tokens));
  if (value && typeof value === 'object') {
    const out = {};
    for (const key of Object.keys(value)) out[key] = fillDeep(value[key], tokens);
    return out;
  }
  return value;
}

/* --------------------------------------------------------------- fragments */

const SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function cardControls(page) {
  return [
    '      <div class="lt-rate-row">',
    '        <div class="field" style="margin:0">',
    '          <label for="ltRate">Hourly rate, before tax</label>',
    '          <div class="input-group">',
    '            <span class="affix" data-cur>$</span>',
    `            <input id="ltRate" name="ltRate" type="text" inputmode="decimal" autocomplete="off" value="${page.rate}">`,
    '          </div>',
    '        </div>',
    '        <p class="hint">The rate this page was worked out with. Change it and every figure moves with it.</p>',
    '      </div>',
    '      <div class="lt-week">',
    '        <div class="lt-week-head" aria-hidden="true"><span>Day</span><span>Clock in</span><span>Clock out</span><span>Break</span><span>Hours</span></div>',
    '        <div id="ltDays"></div>',
    '      </div>',
    '      <div class="lt-actions">',
    '        <button type="button" class="btn btn-ghost btn-sm" id="ltReset">Load the example</button>',
    '      </div>',
    '      <p class="hint tc-save">Nothing is stored: reload and the example comes back, and no figure you type leaves this browser.</p>'
  ].join('\n');
}

export function cardResults(page, ctx) {
  const { TC } = core();
  const r = ctx.result;
  const real = r.minutes === 0
    ? 'No hours on the card yet.'
    : `${TC.hm(r.minutes)} worked` +
      (r.otMinutes > 0 ? ` · ${TC.hm(r.otMinutes)} overtime` : ' · no overtime') +
      (r.doubleMinutes > 0 ? ` · ${TC.hm(r.doubleMinutes)} at double time` : '');

  const payRow = (label, basis, value) =>
    `          <li><span class="k">${label} <small>${basis}</small></span><span class="v">${value}</span></li>`;

  const doubleRow = r.doubleMinutes > 0 || page.rule.doubleThreshold
    ? payRow('Double time', `${TC.hm(r.doubleMinutes)} × ${money(r.rate * (r.doubleMultiplier || 2), 2)}`, money(r.doublePay, 2))
    : null;

  return [
    '      <section class="summary">',
    '        <p class="summary-label">Gross pay for the week</p>',
    `        <p class="summary-big"><span data-out="gross">${money(r.gross, 2)}</span></p>`,
    `        <p class="summary-real" id="ltReal">${real}</p>`,
    '        <div class="summary-grid">',
    '          <div><span class="k">Total hours</span><span class="v" data-out="totalHours">' + TC.hm(r.minutes) + '</span></div>',
    '          <div><span class="k">Regular</span><span class="v" data-out="regularHours">' + TC.hm(r.regularMinutes) + '</span></div>',
    '          <div><span class="k">Overtime</span><span class="v" data-out="otHours">' + TC.hm(r.otMinutes) + '</span></div>',
    '          <div><span class="k">Double time</span><span class="v" data-out="doubleHours">' + TC.hm(r.doubleMinutes) + '</span></div>',
    '        </div>',
    '        <p class="summary-note" id="ltNote">' + ctx.tokens.summaryNote + '</p>',
    '      </section>',
    '      <p class="warn" id="ltWarn" hidden><strong>Hours only so far.</strong> Put an hourly rate in and the card turns these hours into pay.</p>',
    '      <section class="panel figure-card">',
    '        <h2>Where the pay comes from</h2>',
    '        <ul class="kv-list lt-kv">',
    payRow('Regular pay', `${TC.hm(r.regularMinutes)} × ${money(r.rate, 2)}`, money(r.regularPay, 2)),
    payRow('Overtime', `${TC.hm(r.otMinutes)} × ${money(r.rate * r.multiplier, 2)}`, money(r.overtimePay, 2)),
    doubleRow,
    `          <li class="is-total"><span class="k">Gross pay, before tax</span><span class="v" data-out="grossTotal">${money(r.gross, 2)}</span></li>`,
    payRow('The same hours at straight time', `${TC.decimal(r.minutes)} h × ${money(r.rate, 2)}`, money(r.straight, 2)),
    payRow('What the premium adds', '', money(r.premium, 2)),
    '        </ul>',
    `        <p class="figure-basis">${page.tableNote}</p>`,
    '      </section>'
  ].filter((line) => line !== null).join('\n');
}

export function rateControls(page) {
  const field = (key, label, opts) => [
    '      <div class="field">',
    `        <label for="${key}">${label}</label>`,
    '        <div class="input-group">',
    opts.prefix ? `          <span class="affix">${opts.prefix}</span>` : '',
    `          <input id="${key}" name="${key}" type="text" inputmode="decimal" autocomplete="off" value="${opts.value}">`,
    opts.suffix ? `          <span class="suffix">${opts.suffix}</span>` : '',
    '        </div>',
    opts.hint ? `        <span class="hint">${opts.hint}</span>` : '',
    '      </div>'
  ].filter(Boolean).join('\n');

  return [
    field('target', 'Income you want to keep, a year after tax', { prefix: '$', value: page.target, hint: 'What has to reach your account. Tax is added back on top of it.' }),
    field('taxPct', 'Income tax and self-employment contributions', { suffix: '%', value: page.taxPct, hint: 'The share taken out of profit. One flat rate is enough here.' }),
    field('nonBillPct', 'Share of the week that is not billable', { suffix: '%', value: page.nonBillPct, hint: page.nonBillHint }),
    field('fixedMonthly', 'Fixed business costs, a month', { prefix: '$', value: page.fixedMonthly, hint: page.costHint }),
    field('hoursPerDay', 'Hours at the desk, a working day', { suffix: 'h', value: page.hoursPerDay, hint: 'Desk hours, not billable hours.' }),
    '      <div class="lt-actions">',
    '        <button type="button" class="btn btn-ghost btn-sm" id="ltReset">Reset to the example</button>',
    '      </div>',
    '      <p class="hint tc-save">Days off are fixed at 15 vacation days, 10 public holidays and 5 sick days for this page. Nothing is stored and nothing is sent anywhere.</p>'
  ].join('\n');
}

export function rateResults(page, ctx) {
  const r = ctx.result;
  const t = ctx.tokens;
  return [
    '      <section class="summary">',
    '        <p class="summary-label">Your rate has to be at least</p>',
    `        <p class="summary-big"><span data-out="hourly">${t.hourly}</span><span style="font-size:18px;color:var(--summary-mut);font-weight:400">&nbsp;an hour</span></p>`,
    `        <p class="summary-real">or <b data-out="daily">${t.daily}</b> a day · <b data-out="netHour">${t.netHour}</b> an hour reaches you</p>`,
    '        <div class="summary-grid">',
    `          <div><span class="k">Per week</span><span class="v" data-out="weekly">${t.weekly}</span></div>`,
    `          <div><span class="k">Per month</span><span class="v" data-out="monthly">${t.monthly}</span></div>`,
    `          <div><span class="k">Billable hours</span><span class="v"><span data-out="billableHours">${t.billableHours}</span> <small>a year</small></span></div>`,
    '        </div>',
    `        <p class="summary-note" id="ltNote">${ctx.tokens.summaryNote}</p>`,
    '      </section>',
    '      <section class="panel figure-card">',
    '        <h2>Where the money goes</h2>',
    '        <ul class="kv-list">',
    `          <li><span class="k">Revenue you invoice</span><span class="v" data-out="revenue">${t.revenue}</span></li>`,
    `          <li><span class="k">Fixed and percentage costs</span><span class="v">${t.expenses}</span></li>`,
    `          <li><span class="k">Tax on profit</span><span class="v">${t.tax}</span></li>`,
    `          <li class="is-total"><span class="k">What you keep</span><span class="v" data-out="takeHome">${t.takeHome}</span></li>`,
    `          <li><span class="k">That is, per month</span><span class="v">${t.takeHomeMonthly}</span></li>`,
    '        </ul>',
    '        <p class="figure-basis">Includes ' + t.fixedAnnual + ' of fixed costs a year and ' + page.variablePct + '% of revenue in fees. No pension or health insurance is added unless you put it in the monthly costs.</p>',
    '      </section>',
    '      <section class="panel figure-card">',
    '        <h2>Your working year</h2>',
    '        <ul class="kv-list">',
    '          <li><span class="k">Weekdays in a year</span><span class="v">260</span></li>',
    `          <li><span class="k">Days off</span><span class="v">${t.daysOff} <small>vacation, holidays, sick</small></span></li>`,
    `          <li><span class="k">Working days</span><span class="v">${t.billableDays}</span></li>`,
    `          <li><span class="k">Hours at the desk</span><span class="v">${t.deskHours}</span></li>`,
    `          <li class="is-total"><span class="k">Hours you can bill</span><span class="v"><span data-out="billableHours2">${t.billableHours}</span> <small>= <span data-out="billableWeek">${t.billableWeek}</span> a week</small></span></li>`,
    '        </ul>',
    '        <p class="figure-basis">' + page.yearNote + '</p>',
    '      </section>'
  ].join('\n');
}


function ruleSentence(page, tokens) {
  const r = page.rule;
  const bits = [];
  if (r.otRule === 'both') {
    bits.push('overtime after ' + trim(r.dailyThreshold) + ' h in a day or ' +
      trim(r.weeklyThreshold) + ' h in a week');
  } else if (r.otRule === 'daily') {
    bits.push('overtime after ' + trim(r.dailyThreshold) + ' h in a day');
  } else {
    bits.push('overtime after ' + trim(r.weeklyThreshold) + ' h in a week');
  }
  let text = bits[0] + ' at ' + trim(r.overtimeMultiplier ?? 1.5) + '×';
  if (r.doubleThreshold) text += ', and ' + trim(r.doubleMultiplier ?? 2) + '× after ' + trim(r.doubleThreshold) + ' h in a day';
  return text;
}

function trim(n) {
  return String(Math.round(Number(n) * 100) / 100);
}

function sectionHtml(section) {
  const parts = [`    <section aria-labelledby="${section.id}">`, `      <h2 id="${section.id}">${section.h2}</h2>`];
  (section.paras || []).forEach((p) => parts.push(`      <p>${p}</p>`));
  if (section.list && section.list.length) {
    parts.push('      <ul>');
    section.list.forEach((li) => parts.push(`        <li>${li}</li>`));
    parts.push('      </ul>');
  }
  if (section.callout) {
    parts.push(`      <div class="callout"><b>${section.callout.b}</b> ${section.callout.text}</div>`);
  }
  if (section.after && section.after.length) {
    section.after.forEach((p) => parts.push(`      <p>${p}</p>`));
  }
  parts.push('    </section>');
  return parts.join('\n');
}

function faqHtml(faq) {
  return ['    <section aria-labelledby="faq-title">',
    '      <h2 id="faq-title">Questions</h2>',
    '      <div class="faq">',
    ...faq.map((item) => [
      '        <details>',
      `          <summary>${item.q}</summary>`,
      `          <div class="answer"><p>${item.a}</p></div>`,
      '        </details>'
    ].join('\n')),
    '      </div>',
    '    </section>'].join('\n');
}

function relatedHtml(page, siblings, base) {
  const items = siblings.map((sib) => {
    const current = sib.slug === page.slug;
    return `        <li><a href="../${sib.slug}/${current ? '" aria-current="page' : ''}">${sib.label}${sib.hint ? `<small>${sib.hint}</small>` : ''}</a></li>`;
  });
  return ['    <section class="lt-more" aria-labelledby="more-title">',
    '      <h2 id="more-title">' + page.moreTitle + '</h2>',
    '      <p class="lt-more-lede">' + page.moreLede + '</p>',
    '      <ul class="lt-links">',
    ...items,
    '      </ul>',
    `      <p class="lt-more-lede" style="margin-top:14px"><a href="../../${base}/">${page.parentLabel}</a> · <a href="../../">All tools</a> · <a href="../../privacy.html">Privacy</a></p>`,
    '    </section>'].join('\n');
}

/* ------------------------------------------------------------------- page */

export function renderPage(page, siblings, ctx) {
  const tokens = ctx.tokens;
  const p = fillDeep(page, tokens);
  const isCard = page.tool === 'time-card';
  const base = isCard ? 'time-card' : 'freelance-rate';
  const url = `${SITE}/tools/${base}/${p.slug}/`;

  const features = (p.features || [])
    .map((f) => `        "${escapeHtml(f)}"`)
    .join(',\n');

  const ld = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebApplication',
        name: p.appName,
        url,
        applicationCategory: isCard ? 'BusinessApplication' : 'BusinessApplication',
        operatingSystem: 'Any browser',
        browserRequirements: 'JavaScript enabled',
        inLanguage: 'en',
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
        description: p.description,
        featureList: p.features || []
      },
      {
        '@type': 'FAQPage',
        mainEntity: p.faq.map((item) => ({
          '@type': 'Question',
          name: item.q,
          acceptedAnswer: { '@type': 'Answer', text: item.a }
        }))
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Free browser tools', item: `${SITE}/tools/` },
          { '@type': 'ListItem', position: 2, name: isCard ? 'Time card calculator' : 'Freelance rate calculator', item: `${SITE}/tools/${base}/` },
          { '@type': 'ListItem', position: 3, name: p.crumb, item: url }
        ]
      }
    ]
  };

  const facts = p.facts && p.facts.length
    ? ['  <div class="wrap">', '    <div class="lt-facts">',
      ...p.facts.map((f) => `      <div><span class="k">${f.k}</span><span class="v">${f.v}</span></div>`),
      '    </div>', '  </div>'].join('\n')
    : '';

  const cardForm = [
    '    <form class="panel lt-form" id="ltForm" novalidate>',
    '      <div class="panel-head">',
    '        <h2>' + (isCard ? 'Your week' : 'Your numbers') + '</h2>',
    isCard
      ? '        <button type="button" class="link" id="ltClear">Clear times</button>'
      : '        <button type="button" class="link" id="ltReset">Reset</button>',
    '      </div>',
    p.controlsHtml,
    '    </form>'
  ].join('\n');

  const ad = (label) => [
    '  <div class="wrap">',
    '    <aside class="ad" aria-label="Advertisement">',
    '      <span class="ad-label">Advertisement</span>',
    '      <ins class="adsbygoogle" style="display:block" data-ad-client="ca-pub-3579535751257390" data-ad-slot="0000000000" data-ad-format="auto" data-full-width-responsive="true"></ins>',
    '    </aside>',
    '  </div>'
  ].join('\n');

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="google-adsense-account" content="ca-pub-3579535751257390">
<title>${escapeHtml(p.title)}</title>
<meta name="description" content="${escapeHtml(p.description)}">
<link rel="canonical" href="${url}">
<meta name="theme-color" content="#fbfaf7">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Free browser tools">
<meta property="og:locale" content="en">
<meta property="og:title" content="${escapeHtml(p.ogTitle || p.title)}">
<meta property="og:description" content="${escapeHtml(p.ogDescription || p.description)}">
<meta property="og:url" content="${url}">
<meta name="twitter:card" content="summary">
<link rel="icon" href="../../assets/calc/img/favicon.svg" type="image/svg+xml">
<link rel="preload" href="../../assets/calc/fonts/inter-var.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="../../assets/calc/site.css">
<link rel="stylesheet" href="../../assets/calc/longtail.css">
<script>
  (function () {
    try {
      if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
        document.documentElement.setAttribute('data-theme', 'dark');
      }
    } catch (e) {}
  })();
</script>
<script type="application/ld+json">
${JSON.stringify(ld, null, 2)}
</script>
</head>
<body>
<a class="skip" href="#main">Skip to the calculator</a>

<header class="site-head">
  <div class="wrap head-in">
    <a class="brand" href="../../">
      <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
        <rect x="1.5" y="10.5" width="3.4" height="6" rx="1" fill="currentColor"/>
        <rect x="7.3" y="6.5" width="3.4" height="10" rx="1" fill="currentColor" opacity=".72"/>
        <rect x="13.1" y="1.5" width="3.4" height="15" rx="1" fill="currentColor" opacity=".45"/>
      </svg>
      <span>Free browser tools</span>
    </a>
    <nav class="head-nav" aria-label="Tools">
      <a href="../">${isCard ? 'Time card' : 'Freelance rate'}</a>
      <a href="../../${isCard ? 'freelance-rate' : 'time-card'}/" class="hide-sm">${isCard ? 'Freelance rate' : 'Time card'}</a>
      <a href="../../" class="hide-sm">All tools</a>
    </nav>
  </div>
</header>

<main id="main">
  <section class="hero">
    <div class="wrap">
      <p class="eyebrow">${p.eyebrow}</p>
      <h1>${p.h1}</h1>
      <p class="lede">${p.lede}</p>
      <p class="lt-preset"><b>Preset</b> ${p.presetLabel} <span>${p.presetNote}</span></p>
    </div>
  </section>

  <div class="wrap lt-calc">
${cardForm}
    <div class="results tc-results lt-results">
${p.resultsHtml}
      <p class="sr-only" id="ltLive" role="status" aria-live="polite"></p>
    </div>
  </div>

${ad()}

${facts}

  <article class="article wrap">
${p.sections.map(sectionHtml).join('\n')}
${faqHtml(p.faq)}
    <section aria-labelledby="assump-title">
      <h2 id="assump-title">Assumptions and limits</h2>
      <ul>
${p.assumptions.map((a) => `        <li>${a}</li>`).join('\n')}
      </ul>
      <p class="source-note">${p.sources}</p>
    </section>
  </article>

${relatedHtml(p, siblings, base)}

${ad()}

  <div class="wrap">
<!-- legal-note:start -->
<section class="legal" aria-labelledby="legal-h">
  <h2 id="legal-h">Disclaimer</h2>
${p.legal}
<p>Every calculation runs locally in your browser. This page keeps no copy of what you type and sends nothing to a server. Third-party advertising scripts such as Google AdSense may set cookies — see the <a href="../../privacy.html">privacy policy</a>.</p>
</section>
<!-- legal-note:end -->
  </div>

</main>

<footer class="site-foot">
  <div class="wrap">
    <div class="foot-in">
      <span>Free browser tools · ${p.crumb}</span>
      <div class="foot-links">
        <a href="../">${isCard ? 'Time card' : 'Freelance rate'}</a>
        <a href="../../${isCard ? 'freelance-rate' : 'time-card'}/">${isCard ? 'Freelance rate' : 'Time card'}</a>
        <a href="../../">All tools</a>
        <a href="../../privacy.html">Privacy</a>
        <a href="../../contact.html">Contact</a>
      </div>
    </div>
    <p class="foot-bottom">© <span data-year>2026</span> tlschs10038. Estimates for checking a figure, not legal, payroll or tax advice. Calculated in your browser; no account, no upload.</p>
  </div>
</footer>

<script src="../../assets/calc/money.js" defer></script>
<script src="../../assets/calc/ads.js" defer></script>
<script src="../core.js" defer></script>
<script src="../../assets/calc/longtail.js" defer></script>
<script>
window.LONGTAIL = ${JSON.stringify(p.config, null, 2)};
</script>
<script>document.querySelectorAll('[data-year]').forEach(function(n){n.textContent=new Date().getFullYear();});</script>
</body>
</html>
`;

  return { html, tokens, url };
}
