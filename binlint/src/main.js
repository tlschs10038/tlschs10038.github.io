/**
 * Binlint — application shell
 *
 * One page, three views, no framework. State lives in `app`; every change calls
 * render(), which rebuilds the view from state. That is cheap at this size and
 * keeps the rule engine (the part that must be correct) free of DOM concerns.
 */

import { ITEMS, ITEM_BY_ID, MATERIALS, searchItems, observationForItem, weightFor } from './catalog.js';
import { evaluate, nextQuestion, lint, t as ruleT, classifyOutcome, decideBin, binDistribution } from './engine.js';
import { PACK_FILES, loadPack } from './rulepacks/index.js';
import { makeT } from './i18n.js';
import { identify, loadModels, isLoaded } from './vision.js';

/* ------------------------------------------------------------------ *
 * Persistence
 * ------------------------------------------------------------------ */

const KEYS = {
  lang: 'binlint.lang',
  pack: 'binlint.pack',
  log: 'binlint.log',
  imported: 'binlint.imported',
};

function readJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

/* ------------------------------------------------------------------ *
 * State
 * ------------------------------------------------------------------ */

const app = {
  lang: localStorage.getItem(KEYS.lang) || ((navigator.language || 'en').startsWith('ko') ? 'ko' : 'en'),
  packId: localStorage.getItem(KEYS.pack) || 'seoul',
  packs: {},
  imported: readJSON(KEYS.imported, []),
  log: readJSON(KEYS.log, []),
  view: 'check',
  scan: null,
  busy: null,
  error: null,
  notice: null,
  search: '',
};

let t = makeT(app.lang);

const root = document.getElementById('app');

/* ------------------------------------------------------------------ *
 * Bootstrap
 * ------------------------------------------------------------------ */

async function boot() {
  await loadAllPacks();
  // One delegated click handler for every [data-action], including markup that
  // render() did not create itself (search results are swapped in place).
  root.addEventListener('click', (event) => {
    const node = event.target.closest('[data-action]');
    if (node) onAction({ currentTarget: node });
  });
  window.addEventListener('hashchange', () => {
    app.view = hashView();
    render();
  });
  app.view = hashView();
  render();
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

function hashView() {
  const hash = location.hash.replace(/^#\/?/, '');
  return ['check', 'log', 'about'].includes(hash) ? hash : 'check';
}

async function loadAllPacks() {
  const results = await Promise.allSettled(PACK_FILES.map((p) => loadPack(p.id)));
  for (const result of results) {
    if (result.status === 'fulfilled') app.packs[result.value.id] = result.value;
  }
  for (const pack of app.imported) app.packs[pack.id] = pack;
  if (!app.packs[app.packId]) app.packId = Object.keys(app.packs)[0] || 'generic';
}

function pack() {
  return app.packs[app.packId] || app.packs.generic;
}

/* ------------------------------------------------------------------ *
 * Rendering helpers
 * ------------------------------------------------------------------ */

const esc = (value) =>
  String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const pct = (value) => `${Math.round(value * 100)}%`;

function itemName(item) {
  if (!item) return '';
  return ruleT(item.name, app.lang) || item.id;
}

function materialName(material) {
  const meta = MATERIALS[material];
  return meta ? ruleT(meta.name, app.lang) : material;
}

function binLabel(binMeta, bin) {
  if (!binMeta) return bin;
  return ruleT(binMeta.label, app.lang) || bin;
}

function rulesLabel(count) {
  return app.lang === 'ko' ? `${count}개 규칙` : `${count} rules`;
}

function render() {
  t = makeT(app.lang);
  root.innerHTML = `
    <div class="shell">
      ${renderTopbar()}
      <main id="main">
        ${app.error ? `<p class="notice notice-error">${esc(app.error)}</p>` : ''}
        ${app.view === 'check' ? renderCheck() : ''}
        ${app.view === 'log' ? renderLog() : ''}
        ${app.view === 'about' ? renderAbout() : ''}
      </main>
      ${renderFooter()}
    </div>
  `;
  bind();
}

function renderTopbar() {
  const options = Object.values(app.packs)
    .map((p) => `<option value="${esc(p.id)}" ${p.id === app.packId ? 'selected' : ''}>${esc(ruleT(p.label, app.lang) || p.city)}</option>`)
    .join('');
  return `
    <header class="topbar">
      <a class="wordmark" href="#/check"><span class="mark" aria-hidden="true"></span>Binlint</a>
      <div class="topbar-right">
        <label class="field city">
          <span class="sr-only">${esc(t('cityLabel'))}</span>
          <select id="city-select" aria-label="${esc(t('cityLabel'))}">${options}</select>
        </label>
        <button class="lang" data-action="toggle-lang" aria-label="Language">${app.lang === 'ko' ? 'KO' : 'EN'}</button>
      </div>
    </header>
    <nav class="tabs" aria-label="Sections">
      ${tab('check', t('checkTab'))}
      ${tab('log', t('logTab'))}
      ${tab('about', t('aboutTab'))}
    </nav>
  `;
}

function tab(id, label) {
  const active = app.view === id;
  return `<a href="#/${id}" class="tab ${active ? 'is-active' : ''}" ${active ? 'aria-current="page"' : ''}>${esc(label)}</a>`;
}

/* ------------------------------------------------------------------ *
 * View: check
 * ------------------------------------------------------------------ */

function renderCheck() {
  const scan = app.scan;
  return `
    <section class="hero ${scan ? 'hero-compact' : ''}">
      <h1>${esc(t('tagline'))}</h1>
      ${scan ? '' : `<p class="lede">${esc(t('lede'))}</p>`}
    </section>

    ${
      !scan
        ? renderScanner()
        : `
      ${renderScanBody(scan)}
    `
    }
    ${renderRecent()}
  `;
}

function renderScanner() {
  return `
    <section class="scanner" id="scanner">
      <div class="scanner-head">
        <h2>${esc(t('scanTitle'))}</h2>
        <p class="hint">${esc(t('scanHint'))}</p>
      </div>

      <div class="scanner-actions">
        <label class="button button-primary">
          ${esc(t('takePhoto'))}
          <input type="file" accept="image/*" capture="environment" data-role="photo" hidden />
        </label>
        <label class="button">
          ${esc(t('uploadPhoto'))}
          <input type="file" accept="image/*" data-role="photo" hidden />
        </label>
      </div>

      <div class="divider"><span>or</span></div>

      <div class="search">
        <input type="search" id="item-search" placeholder="${esc(t('searchPlaceholder'))}" value="${esc(app.search)}" autocomplete="off" />
        ${renderSearchResults()}
      </div>

      ${renderExamples()}

      ${app.busy ? renderBusy() : ''}
    </section>
  `;
}

function renderSearchResults() {
  if (!app.search.trim()) return '';
  const results = searchItems(app.search, 6);
  if (results.length === 0) return `<p class="empty small">${esc(t('noResults'))}</p>`;
  return `
    <ul class="suggestions" role="listbox">
      ${results
        .map(
          (item) => `
        <li>
          <button class="suggestion" role="option" data-action="pick-item" data-item="${esc(item.id)}">
            <span class="suggestion-name">${esc(itemName(item))}</span>
            <span class="suggestion-meta">${esc(materialName(item.material))}</span>
          </button>
        </li>`
        )
        .join('')}
    </ul>
  `;
}

function renderExamples() {
  if (app.search.trim()) return '';
  const examples = ['pizza-box', 'coffee-cup', 'water-bottle', 'battery'];
  return `
    <div class="examples">
      <p class="label">${esc(t('tryOne'))}</p>
      <ul class="chips">
        ${examples
          .map(
            (id) =>
              `<li><button class="chip" data-action="pick-item" data-item="${esc(id)}">${esc(itemName(ITEM_BY_ID[id]))}</button></li>`
          )
          .join('')}
      </ul>
    </div>
  `;
}

function renderBusy() {
  const busy = app.busy;
  return `
    <div class="busy" role="status" aria-live="polite">
      <div class="busy-bar"><span style="width:${Math.round((busy.progress || 0.05) * 100)}%"></span></div>
      <p>${esc(busy.label)}</p>
      ${busy.note ? `<p class="hint">${esc(busy.note)}</p>` : ''}
    </div>
  `;
}

function renderScanBody(scan) {
  const pack_ = pack();
  const verdict = scan.verdict;
  return `
    ${scan.imageUrl ? `<figure class="preview"><img src="${scan.imageUrl}" alt="" /></figure>` : ''}

    ${app.busy ? renderBusy() : ''}

    ${renderCandidatePicker(scan)}

    ${scan.question ? renderQuestion(scan.question) : ''}

    ${(!scan.question || scan.answered) && verdict ? renderVerdict(verdict, pack_, scan) : ''}

    ${scan.question ? `<div class="scan-foot"><button class="button button-quiet" data-action="skip-question">${esc(t('questionSkip'))}</button></div>` : ''}

    <div class="scan-foot">
      <button class="button" data-action="reset">${esc(t('another'))}</button>
    </div>
  `;
}

function renderCandidatePicker(scan) {
  if (!scan.candidates || scan.candidates.length === 0) return '';
  if (scan.itemId && scan.candidates[0] && scan.candidates[0].itemId === scan.itemId && scan.candidates[0].score > 0.18) {
    return '';
  }
  const label = scan.confident ? t('likely') : t('unsure');
  return `
    <section class="candidates">
      <p class="label">${esc(label)}</p>
      <ul class="chips">
        ${scan.candidates
          .map(
            (candidate) => `
          <li>
            <button class="chip ${scan.itemId === candidate.itemId ? 'is-active' : ''}" data-action="pick-item" data-item="${esc(candidate.itemId)}">
              ${esc(itemName(ITEM_BY_ID[candidate.itemId]))}
              <span class="chip-score">${pct(candidate.score)}</span>
            </button>
          </li>`
          )
          .join('')}
      </ul>
    </section>
  `;
}

function renderQuestion(question) {
  const pack_ = pack();
  const spec = pack_.questions && pack_.questions[question.attr];
  const label = spec ? ruleT(spec.label, app.lang) : question.attr;
  const options = spec ? spec.options : question.values.map((v) => ({ value: v, label: { en: String(v) } }));
  return `
    <section class="question" aria-live="polite">
      <p class="label">${esc(t('nextQuestion'))}</p>
      <p class="question-text">${esc(label)}</p>
      <ul class="chips">
        ${options
          .map(
            (option) => `
          <li><button class="chip" data-action="answer" data-attr="${esc(question.attr)}" data-value="${esc(option.value)}">${esc(ruleT(option.label, app.lang))}</button></li>`
          )
          .join('')}
      </ul>
    </section>
  `;
}

function renderVerdict(verdict, pack_, scan) {
  const meta = verdict.binMeta || {};
  const color = meta.color || '#555';
  const impactKey = meta.impact === 'diverted' ? 'binImpactDiverted' : meta.impact === 'special' ? 'binImpactSpecial' : 'binImpactLandfill';
  const item = scan.itemId ? ITEM_BY_ID[scan.itemId] : null;
  return `
    <article class="verdict" style="--bin:${color}" aria-live="polite">
      <div class="verdict-top">
        <p class="label">${esc(t('putItIn'))}</p>
        <h2 class="bin">${esc(binLabel(meta, verdict.bin))}</h2>
        <p class="verdict-meta">
          ${item ? `<span>${esc(itemName(item))}</span>` : ''}
          ${item ? `<span class="dot">·</span><span>${esc(materialName(item.material))}</span>` : ''}
          <span class="dot">·</span><span class="impact">${esc(t(impactKey))}</span>
        </p>
      </div>

      ${verdict.reasons.length ? `<section class="block"><p class="label">${esc(t('why'))}</p><p>${esc(verdict.reasons.join(' '))}</p></section>` : ''}

      ${
        verdict.prep && verdict.prep.length
          ? `<section class="block"><p class="label">${esc(t('before'))}</p><ol class="prep">${verdict.prep.map((s) => `<li>${esc(s)}</li>`).join('')}</ol></section>`
          : ''
      }

      ${
        verdict.mistake
          ? `<section class="block mistake"><p class="label">${esc(t('mistake'))}</p><p>${esc(verdict.mistake)}</p></section>`
          : ''
      }
      ${renderCites(verdict.cites, pack_)}
      ${renderOtherCities(scan)}
    </article>
  `;
}

function renderCites(cites, pack_) {
  const sources = (pack_.sources || []).filter((s) => cites.includes(s.id));
  if (sources.length === 0) return '';
  return `
    <section class="block sources">
      <p class="label">${esc(t('source'))}</p>
      <ul>
        ${sources
          .map(
            (source) => `
          <li><a href="${esc(source.url)}" target="_blank" rel="noopener">${esc(source.title)}</a>
          <span class="muted">${esc(t('retrieved'))} ${esc(source.retrieved)}</span></li>`
          )
          .join('')}
      </ul>
    </section>
  `;
}

function renderOtherCities(scan) {
  if (!scan.obs || !scan.itemId) return '';
  const rows = Object.values(app.packs)
    .filter((p) => p.id !== app.packId)
    .slice(0, 4)
    .map((p) => {
      const verdict = evaluate(p, scan.obs);
      return { pack: p, verdict };
    });
  if (rows.length === 0) return '';
  return `
    <section class="block other-cities">
      <p class="label">${esc(t('otherCities'))}</p>
      <ul class="city-rows">
        ${rows
          .map(
            (row) => `
          <li>
            <span class="city-name">${esc(row.pack.city)}</span>
            <span class="city-bin" style="--bin:${row.verdict.binMeta ? row.verdict.binMeta.color : '#555'}">${esc(binLabel(row.verdict.binMeta, row.verdict.bin))}</span>
          </li>`
          )
          .join('')}
      </ul>
    </section>
  `;
}

function renderRecent() {
  if (app.log.length === 0) return '';
  const recent = app.log.slice(-4).reverse();
  return `
    <section class="recent">
      <p class="label">${esc(t('logTitle'))}</p>
      <ul class="recent-list">
        ${recent
          .map(
            (entry) => `
          <li>
            <span class="recent-item">${esc(entry.itemName)}</span>
            <span class="recent-bin" style="--bin:${entry.color || '#555'}">${esc(entry.binLabel)}</span>
          </li>`
          )
          .join('')}
      </ul>
      <a class="link" href="#/log">${esc(t('logTab'))} →</a>
    </section>
  `;
}

/* ------------------------------------------------------------------ *
 * View: log / impact
 * ------------------------------------------------------------------ */

function renderLog() {
  const totals = computeTotals();
  return `
    <section class="hero">
      <h1>${esc(t('logTitle'))}</h1>
    </section>

    ${
      app.log.length === 0
        ? `<p class="empty">${esc(t('logEmpty'))}</p>`
        : `
      <section class="stats">
        ${stat(totals.items, t('statItems'))}
        ${stat(formatGrams(totals.diverted), t('statDiverted'))}
        ${stat(totals.contamination, t('statContamination'))}
        ${stat(totals.recovery, t('statRecovery'))}
      </section>

      <section class="block">
        <p class="note">${esc(t('statContaminationNote'))}</p>
        <p class="note">${esc(t('statRecoveryNote'))}</p>
      </section>

      <section class="block">
        <p class="label">${esc(t('lastWeeks'))}</p>
        ${totals.weeks.some((w) => w.grams > 0) ? renderChart(totals.weeks) : `<p class="empty small">${esc(t('noChart'))}</p>`}
      </section>

      <section class="block">
        <ul class="log-list">
          ${app.log
            .slice()
            .reverse()
            .map(
              (entry) => `
            <li>
              <span class="log-date">${esc(entry.date)}</span>
              <span class="log-item">${esc(entry.itemName)}</span>
              <span class="log-bin" style="--bin:${entry.color || '#555'}">${esc(entry.binLabel)}</span>
              <span class="log-grams">${entry.impact === 'landfill' ? '—' : `${entry.grams}${esc(t('grams'))}`}</span>
            </li>`
            )
            .join('')}
        </ul>
      </section>

      <div class="row">
        <button class="button" data-action="export">${esc(t('exportLog'))}</button>
        <button class="button button-quiet" data-action="clear">${esc(t('clearLog'))}</button>
      </div>
    `
    }
  `;
}

function stat(value, label) {
  return `<div class="stat"><span class="stat-value">${esc(value)}</span><span class="stat-label">${esc(label)}</span></div>`;
}

function renderChart(weeks) {
  const max = Math.max(1, ...weeks.map((w) => w.grams));
  return `
    <svg class="chart" viewBox="0 0 320 120" role="img" aria-label="${esc(t('lastWeeks'))}">
      ${weeks
        .map((week, index) => {
          const height = Math.round((week.grams / max) * 88);
          const x = index * 40 + 8;
          return `
        <rect x="${x}" y="${100 - height}" width="24" height="${height}" rx="2" class="bar"></rect>
        <text x="${x + 12}" y="114" class="chart-label">${esc(week.label)}</text>`;
        })
        .join('')}
    </svg>
  `;
}

function computeTotals() {
  const totals = { items: 0, diverted: 0, contamination: 0, recovery: 0 };
  for (const entry of app.log) {
    totals.items += 1;
    if (entry.impact === 'diverted') totals.diverted += entry.grams || 0;
    if (entry.outcome === 'contamination') totals.contamination += 1;
    if (entry.outcome === 'recovery') totals.recovery += 1;
  }
  totals.weeks = lastWeeks(app.log);
  return totals;
}

function lastWeeks(log) {
  const now = new Date();
  const weeks = [];
  for (let i = 7; i >= 0; i -= 1) {
    const start = startOfWeek(new Date(now.getFullYear(), now.getMonth(), now.getDate() - i * 7));
    weeks.push({ start, grams: 0, label: `${start.getMonth() + 1}/${start.getDate()}` });
  }
  for (const entry of log) {
    const date = new Date(entry.ts);
    for (let i = weeks.length - 1; i >= 0; i -= 1) {
      if (date >= weeks[i].start) {
        if (entry.impact === 'diverted') weeks[i].grams += entry.grams || 0;
        break;
      }
    }
  }
  return weeks;
}

function startOfWeek(date) {
  const copy = new Date(date);
  const day = (copy.getDay() + 6) % 7; // Monday
  copy.setDate(copy.getDate() - day);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

function formatGrams(grams) {
  if (grams >= 1000) return `${(grams / 1000).toFixed(1)}kg`;
  return `${Math.round(grams)}g`;
}

/* ------------------------------------------------------------------ *
 * View: about
 * ------------------------------------------------------------------ */

function renderAbout() {
  const pack_ = pack();
  const status = lint(pack_);
  return `
    <section class="hero">
      <h1>${esc(t('aboutTitle'))}</h1>
      <p class="lede">${esc(t('aboutIntro'))}</p>
    </section>

    <section class="blocks">
      <article><h3>${esc(t('how1Title'))}</h3><p>${esc(t('how1Body'))}</p></article>
      <article><h3>${esc(t('how2Title'))}</h3><p>${esc(t('how2Body'))}</p></article>
      <article><h3>${esc(t('how3Title'))}</h3><p>${esc(t('how3Body'))}</p></article>
      <article><h3>${esc(t('how4Title'))}</h3><p>${esc(t('how4Body'))}</p></article>
    </section>

    <section class="block">
      <p class="label">${esc(t('privacyTitle'))}</p>
      <p>${esc(t('privacyBody'))}</p>
    </section>

    <section class="block">
      <p class="label">${esc(t('packsTitle'))}</p>
      <p>${esc(t('packsBody'))}</p>
      <ul class="pack-list">
        ${Object.values(app.packs)
          .map(
            (p) => `
          <li>
            <span class="pack-name">${esc(ruleT(p.label, app.lang) || p.city)}</span>
            <span class="pack-meta">${rulesLabel(p.rules.length)} · ${p.verified ? esc(t('verified')) : esc(t('unverified'))} · ${esc(p.effective || '')}</span>
          </li>`
          )
          .join('')}
      </ul>
      <p class="lint ${status.ok ? 'lint-ok' : 'lint-bad'}">
        ${status.ok ? esc(t('lintPassed')) : esc(t('lintFailed'))} — ${rulesLabel(status.ruleCount)}${status.warnings.length ? `, ${status.warnings.length} warning(s)` : ''}
      </p>
      <label class="button button-quiet">
        ${esc(t('importPack'))}
        <input type="file" accept="application/json,.json" data-role="pack" hidden />
      </label>
    </section>
  `;
}

function renderFooter() {
  return `
    <footer class="foot">
      <p>${esc(t('footNote'))}</p>
      <p class="muted">${esc(t('footLegal'))}</p>
      <p class="muted">Binlint · ${new Date().getFullYear()}</p>
    </footer>
  `;
}

/* ------------------------------------------------------------------ *
 * Actions
 * ------------------------------------------------------------------ */

function bind() {
  root.querySelectorAll('[data-role="photo"]').forEach((node) => {
    node.addEventListener('change', (event) => {
      const file = event.target.files && event.target.files[0];
      if (file) startPhotoScan(file);
    });
  });
  root.querySelectorAll('[data-role="pack"]').forEach((node) => {
    node.addEventListener('change', (event) => {
      const file = event.target.files && event.target.files[0];
      if (file) importPack(file);
    });
  });
  const search = root.querySelector('#item-search');
  if (search) {
    search.addEventListener('input', (event) => {
      app.search = event.target.value;
      const list = root.querySelector('.search');
      if (list) {
        const wrapper = list.querySelector('.suggestions, .empty');
        const html = renderSearchResults();
        if (wrapper) wrapper.outerHTML = html || '<span></span>';
        else list.insertAdjacentHTML('beforeend', html);
      }
    });
  }
  const city = root.querySelector('#city-select');
  if (city) {
    city.addEventListener('change', (event) => {
      app.packId = event.target.value;
      localStorage.setItem(KEYS.pack, app.packId);
      rescan();
      render();
    });
  }
}

async function onAction(event) {
  const node = event.currentTarget;
  const action = node.dataset.action;
  if (action === 'toggle-lang') {
    app.lang = app.lang === 'ko' ? 'en' : 'ko';
    localStorage.setItem(KEYS.lang, app.lang);
    render();
  }
  if (action === 'pick-item') {
    selectItem(node.dataset.item);
  }
  if (action === 'answer') {
    answerQuestion(node.dataset.attr, node.dataset.value);
  }
  if (action === 'skip-question') {
    if (app.scan) {
      app.scan.question = null;
      app.scan.answered = true;
      render();
    }
  }
  if (action === 'reset') {
    app.scan = null;
    app.search = '';
    app.error = null;
    render();
  }
  if (action === 'export') {
    exportLog();
  }
  if (action === 'clear') {
    if (window.confirm(t('clearConfirm'))) {
      app.log = [];
      persistLog();
      render();
    }
  }
}

/* ------------------------------------------------------------------ *
 * Scan flow
 * ------------------------------------------------------------------ */

function newScan(overrides = {}) {
  return { id: `s${Date.now()}`, obs: {}, candidates: [], itemId: null, confident: false, verdict: null, question: null, imageUrl: null, logged: false, ...overrides };
}

async function startPhotoScan(file) {
  app.error = null;
  app.scan = newScan({ imageUrl: URL.createObjectURL(file) });
  app.busy = { label: t('reading'), progress: 0.15, note: isLoaded() ? null : t('loadingModelNote') };
  render();

  try {
    if (!isLoaded()) {
      app.busy = { label: t('loadingModel'), progress: 0.05, note: t('loadingModelNote') };
      render();
    }
    const result = await identify(file, { topK: 4 });
    app.scan.candidates = result.candidates;
    app.scan.confident = result.confident;
    app.busy = null;
    if (result.confident) {
      selectItem(result.candidates[0].itemId, { fromVision: true });
    } else {
      render();
    }
  } catch (error) {
    console.error(error);
    app.busy = null;
    app.error = t('errorModel');
    render();
  }
}

function selectItem(itemId, { fromVision = false } = {}) {
  const item = ITEM_BY_ID[itemId];
  if (!item) return;
  const scan = app.scan || newScan();
  scan.itemId = itemId;
  scan.obs = observationForItem(item);
  scan.answered = false;
  app.scan = scan;
  decide();
}

function answerQuestion(attr, rawValue) {
  const scan = app.scan;
  if (!scan) return;
  const value = rawValue === 'true' ? true : rawValue === 'false' ? false : rawValue;
  scan.obs = { ...scan.obs, [attr]: value };
  scan.answered = true;
  decide();
}

/** Re-evaluate the current observation against the selected pack. */
function decide() {
  const scan = app.scan;
  if (!scan || !scan.itemId) return render();
  const item = ITEM_BY_ID[scan.itemId];
  const verdict = evaluate(pack(), scan.obs);
  scan.verdict = verdict;
  const question = nextQuestion(pack(), scan.obs, [{ itemId: scan.itemId }]);
  scan.question = verdict.decided === false ? null : question;
  logEntry(scan, item, verdict);
  render();
}

function rescan() {
  if (app.scan && app.scan.itemId) decide();
}

/* ------------------------------------------------------------------ *
 * Log
 * ------------------------------------------------------------------ */

function logEntry(scan, item, verdict) {
  const meta = verdict.binMeta || {};
  const naive = naiveImpact(item.material);
  const grams = weightFor(item, item.material);
  const entry = {
    id: scan.id,
    ts: Date.now(),
    date: new Date().toISOString().slice(0, 10),
    itemId: item.id,
    itemName: itemName(item),
    material: item.material,
    bin: verdict.bin,
    binLabel: binLabel(meta, verdict.bin),
    color: meta.color || '#555',
    impact: meta.impact || 'landfill',
    outcome: classifyOutcome(verdict, naive),
    grams,
    packId: app.packId,
  };
  const index = app.log.findIndex((e) => e.id === entry.id);
  if (index >= 0) app.log[index] = entry;
  else app.log.push(entry);
  scan.logged = true;
  persistLog();
}

function naiveImpact(material) {
  const meta = MATERIALS[material];
  if (!meta) return 'landfill';
  if (meta.family === 'hazardous' || meta.family === 'ewaste') return 'special';
  return 'diverted';
}

function persistLog() {
  try {
    localStorage.setItem(KEYS.log, JSON.stringify(app.log.slice(-500)));
  } catch {
    /* storage full or disabled: the app still works without a log */
  }
}

function exportLog() {
  const blob = new Blob([JSON.stringify(app.log, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'binlint-log.json';
  a.click();
  URL.revokeObjectURL(url);
}

/* ------------------------------------------------------------------ *
 * Rulepack import
 * ------------------------------------------------------------------ */

async function importPack(file) {
  app.error = null;
  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    const status = lint(parsed);
    if (!status.ok) {
      app.error = `${t('lintFailed')}: ${status.errors.map((e) => e.code).join(', ')}`;
      render();
      return;
    }
    const pack = { ...parsed, imported: true };
    app.packs[pack.id] = pack;
    app.imported = app.imported.filter((p) => p.id !== pack.id).concat([pack]);
    localStorage.setItem(KEYS.imported, JSON.stringify(app.imported));
    app.packId = pack.id;
    localStorage.setItem(KEYS.pack, app.packId);
    app.notice = t('lintPassed');
    rescan();
    render();
  } catch (error) {
    app.error = t('lintFailed');
    render();
  }
}

/* ------------------------------------------------------------------ *
 * Go
 * ------------------------------------------------------------------ */

boot().catch((error) => {
  console.error(error);
  root.innerHTML = `<div class="shell"><p class="notice notice-error">Something went wrong loading the app.</p></div>`;
});
