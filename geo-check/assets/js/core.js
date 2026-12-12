/* ==========================================================================
   geo-check — llms.txt 생성 · robots.txt 판독 · llms.txt 점수
   순수 함수. 네트워크 요청 없이 입력된 텍스트만 분석한다.
   ========================================================================== */

export const BOTS = [
  { id: 'GPTBot', vendor: 'OpenAI', role: 'Model training crawler' },
  { id: 'OAI-SearchBot', vendor: 'OpenAI', role: 'Search index crawler' },
  { id: 'ChatGPT-User', vendor: 'OpenAI', role: 'Fetches a page when a user asks' },
  { id: 'ClaudeBot', vendor: 'Anthropic', role: 'Model training crawler' },
  { id: 'Claude-User', vendor: 'Anthropic', role: 'Fetches a page on user request' },
  { id: 'PerplexityBot', vendor: 'Perplexity', role: 'Search index crawler' },
  { id: 'Google-Extended', vendor: 'Google', role: 'Gemini training and grounding' },
  { id: 'Applebot-Extended', vendor: 'Apple', role: 'Apple Intelligence training' },
  { id: 'CCBot', vendor: 'Common Crawl', role: 'Open dataset crawler' },
  { id: 'Bytespider', vendor: 'ByteDance', role: 'Training crawler' }
];

const trim = (v) => String(v ?? '').trim();

export function normalizeUrl(value) {
  const v = trim(value);
  if (!v) return '';
  if (/^https?:\/\//i.test(v)) return v;
  if (/^\/\//.test(v)) return `https:${v}`;
  return `https://${v.replace(/^\/+/, '')}`;
}

/* llms.txt 생성 ------------------------------------------------------------ */
export function generateLlms(input = {}) {
  const name = trim(input.name) || 'Your site';
  const site = normalizeUrl(input.url);
  const summary = trim(input.summary);
  const details = trim(input.details);
  const pages = (input.pages || [])
    .map((p) => ({ title: trim(p.title), url: normalizeUrl(p.url), description: trim(p.description) }))
    .filter((p) => p.title && p.url);
  const contact = trim(input.contact);
  const notes = trim(input.notes);

  const out = [];
  out.push(`# ${name}`, '');
  if (summary) out.push(`> ${summary}`, '');
  if (details) out.push(details, '');
  if (pages.length) {
    out.push('## Pages', '');
    for (const p of pages) out.push(`- [${p.title}](${p.url})${p.description ? `: ${p.description}` : ''}`);
    out.push('');
  }
  if (contact) out.push('## Contact', '', `- ${contact}`, '');
  if (notes) out.push('## Notes', '', notes, '');
  if (!pages.length && !contact && !notes) out.push('## Pages', '', `- [Home](${site || 'https://example.com'})`, '');
  return `${out.join('\n').replace(/\n{3,}/g, '\n\n').trim()}\n`;
}

/* 구조화 데이터(JSON-LD) 생성 --------------------------------------------- */
export function buildJsonLd(input = {}) {
  const name = trim(input.name) || 'Your site';
  const site = normalizeUrl(input.url) || 'https://example.com';
  const summary = trim(input.summary);
  const pages = (input.pages || [])
    .map((p) => ({ title: trim(p.title), url: normalizeUrl(p.url), description: trim(p.description) }))
    .filter((p) => p.title && p.url);

  const orgId = `${site.replace(/\/+$/, '')}/#organization`;
  const siteId = `${site.replace(/\/+$/, '')}/#website`;

  const graph = [
    {
      '@type': 'Organization',
      '@id': orgId,
      name,
      url: site,
      ...(summary ? { description: summary } : {})
    },
    {
      '@type': 'WebSite',
      '@id': siteId,
      url: site,
      name,
      ...(summary ? { description: summary } : {}),
      publisher: { '@id': orgId }
    }
  ];

  if (pages.length) {
    graph.push({
      '@type': 'ItemList',
      name: `${name} — key pages`,
      numberOfItems: pages.length,
      itemListElement: pages.map((p, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        name: p.title,
        url: p.url,
        ...(p.description ? { description: p.description } : {})
      }))
    });
  }

  return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }, null, 2);
}

/* robots.txt 파서 ---------------------------------------------------------- */
export function parseRobots(text) {
  const src = String(text ?? '');
  const lines = src.split(/\r?\n/);
  const groups = [];
  const sitemaps = [];
  let current = null;
  let lastWasAgent = false;

  for (const raw of lines) {
    const line = raw.replace(/#.*$/, '').trim();
    if (!line) continue;
    const m = line.match(/^([A-Za-z][A-Za-z-]*)\s*:\s*(.*)$/);
    if (!m) continue;
    const key = m[1].toLowerCase();
    const value = m[2].trim();

    if (key === 'user-agent') {
      if (!current || !lastWasAgent) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
    } else if (key === 'allow' || key === 'disallow') {
      if (current) current.rules.push({ type: key, path: value });
      lastWasAgent = false;
    } else if (key === 'crawl-delay') {
      if (current) current.crawlDelay = value;
      lastWasAgent = false;
    } else if (key === 'sitemap') {
      if (value) sitemaps.push(value);
      lastWasAgent = false;
    } else {
      lastWasAgent = false;
    }
  }
  return { groups, sitemaps, hasSitemap: sitemaps.length > 0 };
}

function agentToken(agent) {
  return (agent || '').split('/')[0].trim();
}

function siteVerdict(rules) {
  const active = rules.filter((r) => r.path !== '');
  if (!active.length) {
    const empty = rules.length > 0;
    return {
      state: 'allowed',
      rule: empty ? 'Disallow:' : null,
      detail: empty ? 'Empty Disallow — everything is crawlable.' : 'No rules for this group.'
    };
  }

  const blocksAll = active.filter((r) => r.type === 'disallow' && /^\/\*?$|^\/\$$|^\*$/.test(r.path));
  const allowsRoot = active.filter((r) => r.type === 'allow' && /^\/\*?$|^\/\$$|^\*$/.test(r.path));
  if (blocksAll.length && !allowsRoot.length) {
    return { state: 'blocked', rule: `Disallow: ${blocksAll[0].path}`, detail: 'The whole site is disallowed for this group.' };
  }

  const disallowed = active.filter((r) => r.type === 'disallow');
  if (disallowed.length) {
    const shown = disallowed.slice(0, 2).map((r) => `Disallow: ${r.path}`);
    return {
      state: 'partial',
      rule: shown.join(', ') + (disallowed.length > 2 ? ` +${disallowed.length - 2}` : ''),
      detail: 'Some paths are closed; the rest of the site is crawlable.'
    };
  }

  const allowRule = active.find((r) => r.type === 'allow' && r.path);
  return { state: 'allowed', rule: allowRule ? `Allow: ${allowRule.path}` : null, detail: 'Nothing is disallowed for this group.' };
}

export function botAccess(parsed, botId) {
  const token = botId.toLowerCase();
  const hit = (group) => group.agents.some((a) => {
    const name = agentToken(a);
    return name !== '*' && name !== '' && (name === token || token.startsWith(name));
  });

  let groups = parsed.groups.filter(hit);
  let source = 'specific';
  if (!groups.length) {
    groups = parsed.groups.filter((g) => g.agents.some((a) => agentToken(a) === '*'));
    source = groups.length ? 'wildcard' : 'none';
  }

  const rules = groups.flatMap((g) => g.rules);
  const verdict = siteVerdict(rules);
  const crawlDelay = groups.map((g) => g.crawlDelay).find(Boolean) || null;

  return {
    bot: botId,
    state: verdict.state,
    source,
    rule: verdict.rule,
    detail: verdict.detail,
    crawlDelay,
    groupCount: groups.length
  };
}

export function analyzeRobots(text) {
  const parsed = parseRobots(text);
  const bots = BOTS.map((b) => ({ ...b, ...botAccess(parsed, b.id) }));
  const empty = !String(text ?? '').trim();
  const blocked = bots.filter((b) => b.state === 'blocked').length;
  const partial = bots.filter((b) => b.state === 'partial').length;
  const allowed = bots.filter((b) => b.state === 'allowed').length;
  return {
    empty,
    parsed,
    bots,
    summary: {
      blocked,
      partial,
      allowed,
      groups: parsed.groups.length,
      sitemaps: parsed.sitemaps
    }
  };
}

/* llms.txt 구조 점수 ------------------------------------------------------- */
const LINK_LINE = /^\s*(?:[-*+]|\d+\.)\s*\[([^\]]+)\]\(([^)\s]+)\)\s*(.*)$/;

export function scoreLlms(text) {
  const src = String(text ?? '');
  const empty = !src.trim();
  const checks = [];
  const add = (key, ok, max, detail) => {
    const pass = !empty && !!ok;
    checks.push({ key, ok: pass, max, points: pass ? max : 0, detail });
  };

  const h1 = /^#\s+\S/m.test(src);
  add('h1', h1, 10, h1 ? 'Title line found.' : 'Add a single H1 title: "# Site name".');

  const blockquote = /^>\s+\S/m.test(src);
  add('summary', blockquote, 15, blockquote ? 'Summary blockquote found.' : 'Add a one-line summary as "> ...".');

  const sections = (src.match(/^##\s+\S/gm) || []).length;
  add('sections', sections >= 1, 10, sections >= 1 ? `${sections} section(s).` : 'Add at least one "## Section".');

  const links = src
    .split(/\r?\n/)
    .map((line) => {
      const m = line.match(LINK_LINE);
      return m ? { title: m[1].trim(), url: m[2].trim(), tail: m[3].trim() } : null;
    })
    .filter(Boolean);

  add('links', links.length >= 3, 15, links.length >= 3 ? `${links.length} links.` : `Found ${links.length}; 3 or more is recommended.`);

  const absolute = links.length > 0 && links.every((l) => /^https?:\/\//i.test(l.url));
  add('absolute', absolute, 10, absolute ? 'All links are absolute URLs.' : 'Use absolute https URLs for every link.');

  const describedCount = links.filter((l) => l.tail.length > 0).length;
  const described = links.length > 0 && describedCount >= Math.ceil(links.length * 0.6);
  add('descriptions', described, 10, links.length === 0 ? 'No links to describe yet.' : `${describedCount} of ${links.length} links have a note.`);

  const noHtml = !/<\/?(div|p|span|br|a|h[1-6]|ul|li|table)\b/i.test(src);
  add('nohtml', noHtml, 5, noHtml ? 'Plain Markdown, no HTML tags.' : 'Remove HTML tags; llms.txt is Markdown.');

  const len = src.trim().length;
  const lengthOk = len >= 120 && len <= 50000;
  add('length', lengthOk, 5, lengthOk ? `${len.toLocaleString()} characters.` : 'Keep it between 120 and 50,000 characters.');

  const unique = new Set(links.map((l) => l.url));
  const noDup = links.length > 0 && unique.size === links.length;
  add('duplicates', noDup, 10, noDup ? 'No duplicate links.' : 'Remove duplicate links.');

  const hasContact = /^##\s+(contact|about|company|who we are)/im.test(src) || /(^|\n)\s*-\s*(email|contact)\b/im.test(src);
  add('contact', hasContact, 10, hasContact ? 'Contact or about section found.' : 'Add a "## Contact" section with an email or page.');

  const score = checks.reduce((s, c) => s + c.points, 0);
  const total = checks.reduce((s, c) => s + c.max, 0);
  const pct = total ? Math.round((score / total) * 100) : 0;
  const grade = pct >= 85 ? 'excellent' : pct >= 60 ? 'good' : pct >= 35 ? 'weak' : 'missing';

  return {
    score: pct,
    raw: score,
    total,
    grade,
    checks,
    stats: {
      sections,
      links: links.length,
      characters: len,
      words: src.trim() ? src.trim().split(/\s+/).length : 0
    }
  };
}

/* 샘플 (화면의 예시 버튼용) ------------------------------------------------- */
export const SAMPLES = {
  robotsBlockingAll: `# Example: AI crawlers blocked, search engines allowed
User-agent: GPTBot
Disallow: /

User-agent: OAI-SearchBot
Disallow: /

User-agent: ClaudeBot
Disallow: /

User-agent: Google-Extended
Disallow: /

User-agent: *
Disallow: /admin
Allow: /

Sitemap: https://example.com/sitemap.xml
`,
  robotsSelective: `# Example: training crawlers blocked, search crawlers welcome
User-agent: GPTBot
Disallow: /

User-agent: ClaudeBot
Disallow: /

User-agent: Google-Extended
Disallow: /

User-agent: OAI-SearchBot
Allow: /

User-agent: PerplexityBot
Allow: /

User-agent: *
Crawl-delay: 1
Disallow: /admin/
Disallow: /cart

Sitemap: https://example.com/sitemap.xml
`,
  llmsGood: `# Acme Analytics

> Privacy-first web analytics for small teams.

Acme Analytics is a lightweight analytics tool. It stores no cookies
and keeps all data in the EU.

## Docs

- [Getting started](https://analytics.example.com/docs/start): Install the script in five minutes.
- [Metrics reference](https://analytics.example.com/docs/metrics): Every metric and how it is calculated.
- [API](https://analytics.example.com/docs/api): REST endpoints for reports.

## Contact

- Email: hello@analytics.example.com

## Notes

- Pricing is public. No account is required for the free tier.
`,
  llmsThin: `# My site
Some text about my site.
[Home](/) [About](/about)
`
};
