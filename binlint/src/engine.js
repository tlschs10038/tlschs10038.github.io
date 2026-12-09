/**
 * Binlint — rule engine
 *
 * Everything here is pure and environment-free so it runs the same in the
 * browser, in a service worker, and under `node --test`.
 *
 * The engine takes two inputs:
 *   1. a rulepack  (a jurisdiction's sorting rules, as data)
 *   2. an observation (what the user is holding: material, form, condition, ...)
 * and returns a verdict with the rule that produced it, the reason, the
 * preparation steps, and the citation for the source rule.
 *
 * A rulepack never contains code. Municipalities rewrite their rules constantly,
 * so the product ships rules as versioned, citable data and keeps the reasoning
 * in one auditable place.
 */

/** Bins that count as recovery (material actually returns to a use). */
const RECOVERY_IMPACTS = new Set(['diverted', 'reuse']);

/* ------------------------------------------------------------------ *
 * Predicates
 * ------------------------------------------------------------------ */

/**
 * A predicate is one of:
 *   { all: [pred, ...] }        every child must hold
 *   { any: [pred, ...] }        at least one child
 *   { not: pred }               negation
 *   { attr: "material", in: [values] }
 *   { attr: "cleanliness", eq: value }
 *   { attr: "deposit", eq: true }
 *
 * Unknown attributes are treated as "not known" and make the predicate
 * indeterminate (null) rather than false — that is what lets the app ask a
 * follow-up question instead of guessing.
 */
export function testPredicate(pred, obs) {
  if (!pred || typeof pred !== 'object') return null;

  if (Array.isArray(pred.all)) {
    let sawNull = false;
    for (const p of pred.all) {
      const r = testPredicate(p, obs);
      if (r === false) return false;
      if (r === null) sawNull = true;
    }
    return sawNull ? null : true;
  }
  if (Array.isArray(pred.any)) {
    let sawNull = false;
    for (const p of pred.any) {
      const r = testPredicate(p, obs);
      if (r === true) return true;
      if (r === null) sawNull = true;
    }
    return sawNull ? null : false;
  }
  if (pred.not !== undefined) {
    const r = testPredicate(pred.not, obs);
    return r === null ? null : !r;
  }
  if (typeof pred.attr === 'string') {
    const value = obs[pred.attr];
    if (pred.in !== undefined) {
      if (Array.isArray(value)) {
        const hit = value.some((v) => pred.in.includes(v));
        return hit;
      }
      if (value === undefined || value === null) return null;
      return pred.in.includes(value);
    }
    if (pred.eq !== undefined) {
      if (value === undefined || value === null) return null;
      return value === pred.eq;
    }
  }
  throw new Error('Unsupported predicate: ' + JSON.stringify(pred));
}

/** Values a predicate can be asked about, for building follow-up questions. */
export function predicateAttrs(pred, out = new Set()) {
  if (!pred || typeof pred !== 'object') return out;
  if (Array.isArray(pred.all)) pred.all.forEach((p) => predicateAttrs(p, out));
  else if (Array.isArray(pred.any)) pred.any.forEach((p) => predicateAttrs(p, out));
  else if (pred.not !== undefined) predicateAttrs(pred.not, out);
  else if (typeof pred.attr === 'string') out.add(pred.attr);
  return out;
}

/* ------------------------------------------------------------------ *
 * Evaluation
 * ------------------------------------------------------------------ */

/**
 * Score every rule against the observation.
 *  - 'match'    predicate is definitively true
 *  - 'partial'  predicate could still be true if an unknown field resolved one
 *               way (used only to build questions, never to decide a bin)
 *  - 'no'       false
 */
export function matchRules(pack, obs) {
  const rows = [];
  for (const rule of pack.rules || []) {
    const result = testPredicate(rule.when, obs);
    rows.push({ rule, result: result === true ? 'match' : result === null ? 'partial' : 'no' });
  }
  return rows;
}

/**
 * Decide the bin.
 *
 * Rules are ordered by priority (highest first). The first definitive match
 * wins; ties are broken by rule order in the pack, which is why the linter
 * flags same-priority rules that can overlap.
 */
export function evaluate(pack, obs) {
  const rows = matchRules(pack, obs);
  const matches = rows
    .filter((r) => r.result === 'match')
    .sort((a, b) => (b.rule.priority || 0) - (a.rule.priority || 0));

  if (matches.length === 0) {
    const fallback = pack.fallback;
    return {
      decided: false,
      bin: fallback ? fallback.bin : 'trash',
      binMeta: pack.bins[fallback ? fallback.bin : 'trash'],
      ruleId: null,
      reasons: [fallback ? fallback.reason : null].filter(Boolean),
      prep: [],
      mistake: null,
      cites: fallback ? fallback.cite || [] : [],
      alsoConsidered: [],
      observation: obs,
    };
  }

  const winner = matches[0].rule;
  return {
    decided: true,
    bin: winner.bin,
    binMeta: pack.bins[winner.bin],
    ruleId: winner.id,
    reasons: flattenText(winner.reason),
    prep: flattenList(winner.prep),
    mistake: flattenText(winner.mistake).join(' ') || null,
    cites: winner.cite ? asArray(winner.cite) : [],
    alsoConsidered: matches.slice(1, 4).map((m) => ({
      ruleId: m.rule.id,
      bin: m.rule.bin,
      reason: flattenText(m.rule.reason),
    })),
    observation: obs,
  };
}

/** Is this verdict a contamination catch or a missed recovery? */
export function classifyOutcome(verdict, naiveBinImpact) {
  const impact = verdict.binMeta && verdict.binMeta.impact;
  if (!impact) return 'unknown';
  if (naiveBinImpact && RECOVERY_IMPACTS.has(naiveBinImpact) && impact === 'landfill') {
    return 'contamination'; // people would have wishcycled it
  }
  if (naiveBinImpact === 'landfill' && RECOVERY_IMPACTS.has(impact)) {
    return 'recovery'; // people would have thrown away something recoverable
  }
  return impact === 'landfill' ? 'landfill' : 'ok';
}

/* ------------------------------------------------------------------ *
 * Adaptive questioning
 *
 * The point of the app is to ask as little as possible. If the machine vision
 * narrows the item to two candidates and the bin is already certain, there is
 * nothing to ask. If one unknown field splits the rules 50/50, that is the one
 * field worth a tap.
 * ------------------------------------------------------------------ */

/** Shannon entropy of a bin distribution. */
export function entropy(counts) {
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  if (total === 0) return 0;
  let h = 0;
  for (const c of Object.values(counts)) {
    if (c === 0) continue;
    const p = c / total;
    h -= p * Math.log2(p);
  }
  return h;
}

/** Observations that a question could ask about, with the values they take. */
export function questionSpace(pack) {
  const referenced = new Map();
  for (const rule of pack.rules || []) walkForQuestions(rule.when, referenced);

  // A pack can declare the full domain of a field (and the wording to ask it).
  // Without that, the values a predicate mentions are all we know, and
  // "clean" — the case no rule mentions — would be unsampleable.
  const space = new Map();
  for (const [attr, fromRules] of referenced) {
    const declared = pack.questions && pack.questions[attr] && pack.questions[attr].options;
    space.set(attr, declared ? declared.map((o) => o.value) : [...fromRules]);
  }
  return space;
}

function walkForQuestions(pred, space) {
  if (!pred || typeof pred !== 'object') return;
  if (Array.isArray(pred.all)) return pred.all.forEach((p) => walkForQuestions(p, space));
  if (Array.isArray(pred.any)) return pred.any.forEach((p) => walkForQuestions(p, space));
  if (pred.not !== undefined) return walkForQuestions(pred.not, space);
  if (typeof pred.attr !== 'string') return;
  if (pred.attr === 'material' || pred.attr === 'itemId') return; // both come from identification, not a tap
  const values = pred.in || (pred.eq !== undefined ? [pred.eq] : []);
  const entry = space.get(pred.attr) || new Set();
  values.forEach((v) => entry.add(v));
  space.set(pred.attr, entry);
}

/**
 * Pick the highest-information follow-up question given the candidate set.
 * Returns null when no question can change the answer.
 */
export function nextQuestion(pack, obs, candidates = [null]) {
  const base = binDistribution(pack, obs, candidates);
  const baseH = entropy(base);
  if (baseH < 1e-9) return null;

  let best = null;
  for (const [attr, values] of questionSpace(pack)) {
    if (obs[attr] !== undefined && obs[attr] !== null) continue;
    let expected = 0;
    const outcomes = [];
    for (const value of values) {
      const branch = binDistribution(pack, { ...obs, [attr]: value }, candidates);
      const n = Object.values(branch).reduce((a, b) => a + b, 0);
      const total = Object.values(base).reduce((a, b) => a + b, 0);
      expected += (n / total) * entropy(branch);
      outcomes.push({ value, bins: branch });
    }
    const gain = baseH - expected;
    if (!best || gain > best.gain) best = { attr, values: [...values], gain, outcomes };
  }
  return best && best.gain > 0.15 ? best : null;
}

/**
 * How the rules split across bins for the candidate set.
 *
 * Unknown fields are *sampled*, not assumed: every combination of values a
 * follow-up question could produce is evaluated, so a rule that is still
 * 'maybe' shows up as uncertainty in the distribution instead of disappearing.
 */
export function binDistribution(pack, obs, candidates = [null]) {
  const space = [...questionSpace(pack)].filter(([attr]) => obs[attr] === undefined || obs[attr] === null);
  const worlds = enumerateWorlds(space);
  const counts = {};
  for (const candidate of candidates) {
    const base = mergeObservations(obs, candidate || {});
    for (const world of worlds) {
      const bin = decideBin(pack, { ...base, ...world });
      counts[bin] = (counts[bin] || 0) + 1;
    }
  }
  return counts;
}

/** First definitive match by priority, else the pack's fallback bin. */
export function decideBin(pack, obs) {
  const rows = matchRules(pack, obs);
  const decided = rows
    .filter((r) => r.result === 'match')
    .sort((a, b) => (b.rule.priority || 0) - (a.rule.priority || 0))[0];
  return decided ? decided.rule.bin : pack.fallback ? pack.fallback.bin : 'trash';
}

/** Cartesian product of the unknown question fields, capped for safety. */
function enumerateWorlds(space, cap = 4096) {
  let worlds = [{}];
  for (const [attr, values] of space) {
    const next = [];
    for (const world of worlds) {
      for (const value of values) {
        next.push({ ...world, [attr]: value });
        if (next.length >= cap) break;
      }
      if (next.length >= cap) break;
    }
    worlds = next;
  }
  return worlds;
}

/** Candidate observations only fill fields the user/vision has not fixed. */
export function mergeObservations(obs, candidate) {
  const out = { ...candidate };
  for (const [k, v] of Object.entries(obs)) {
    if (v !== undefined && v !== null) out[k] = v;
  }
  return out;
}

/* ------------------------------------------------------------------ *
 * Rulepack linter
 *
 * The same static analysis a compiler does to an unreachable branch. Waste
 * rules are written by hand in prose by thousands of agencies; shadowed rules
 * are how "recycle this" quietly becomes "throw it away".
 * ------------------------------------------------------------------ */

export function lint(pack) {
  const errors = [];
  const warnings = [];

  const need = ['id', 'city', 'country', 'version', 'bins', 'rules'];
  for (const key of need) {
    if (pack[key] === undefined) errors.push({ code: 'missing-field', field: key });
  }
  if (!pack.bins || Object.keys(pack.bins).length === 0) {
    errors.push({ code: 'missing-bin', field: 'bins' });
  } else if (pack.fallback && !pack.bins[pack.fallback.bin]) {
    errors.push({ code: 'missing-bin', field: `bins.${pack.fallback.bin}` });
  }

  const ids = new Set();
  const cites = new Set((pack.sources || []).map((s) => s.id));
  for (const rule of pack.rules || []) {
    if (!rule.id) errors.push({ code: 'rule-missing-id', rule: rule });
    if (ids.has(rule.id)) errors.push({ code: 'duplicate-rule-id', ruleId: rule.id });
    ids.add(rule.id);
    if (!pack.bins || !pack.bins[rule.bin]) {
      errors.push({ code: 'unknown-bin', ruleId: rule.id, bin: rule.bin });
    }
    if (rule.cite) {
      for (const c of asArray(rule.cite)) {
        if (!cites.has(c)) warnings.push({ code: 'missing-citation', ruleId: rule.id, cite: c });
      }
    }
    if (!rule.reason) warnings.push({ code: 'rule-without-reason', ruleId: rule.id });
  }

  // Shadowing: a lower-priority rule whose material set is fully covered by a
  // higher-priority rule with the same or broader conditions can never fire.
  const rules = [...(pack.rules || [])].sort((a, b) => (b.priority || 0) - (a.priority || 0));
  for (let i = 0; i < rules.length; i += 1) {
    for (let j = i + 1; j < rules.length; j += 1) {
      const a = rules[i];
      const b = rules[j];
      if ((a.priority || 0) === (b.priority || 0) && mightOverlap(a, b)) {
        warnings.push({ code: 'ambiguous-priority', a: a.id, b: b.id });
      }
    }
  }

  return { ok: errors.length === 0, errors, warnings, ruleCount: (pack.rules || []).length };
}

/** Cheap conservative overlap check on the material dimension. */
function mightOverlap(a, b) {
  const ma = materialsOf(a.when);
  const mb = materialsOf(b.when);
  if (!ma || !mb) return true;
  return [...ma].some((m) => mb.has(m));
}

function materialsOf(pred, out = new Set()) {
  if (!pred || typeof pred !== 'object') return null;
  if (Array.isArray(pred.all)) {
    pred.all.forEach((p) => {
      const set = materialsOf(p, new Set());
      if (set) set.forEach((v) => out.add(v));
    });
    return out.size ? out : null;
  }
  if (Array.isArray(pred.any)) {
    let any = null;
    for (const p of pred.any) {
      const set = materialsOf(p, new Set());
      if (!set) return null;
      any = any ? new Set([...any, ...set]) : set;
    }
    return any;
  }
  if (pred.not !== undefined) return null;
  if (pred.attr === 'material' && pred.in) return new Set(pred.in);
  return null;
}

/* ------------------------------------------------------------------ *
 * Text helpers — rulepacks are bilingual; unseen keys fall back to English.
 * ------------------------------------------------------------------ */

export function t(value, lang = 'en') {
  if (value == null) return null;
  if (typeof value === 'string') return value;
  return value === '' ? '' : value[lang] || value.en || Object.values(value)[0] || null;
}

export function flattenText(value, lang) {
  const text = t(value, lang);
  if (text == null) return [];
  return Array.isArray(text) ? text : [text];
}

export function flattenList(value, lang) {
  const text = t(value, lang);
  if (text == null) return [];
  return Array.isArray(text) ? text : [text];
}

export function asArray(value) {
  return Array.isArray(value) ? value : [value];
}

export const engineIds = { RECOVERY_IMPACTS };
