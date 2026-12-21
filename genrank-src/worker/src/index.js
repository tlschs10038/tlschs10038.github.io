// GenRank A안 "AI 6대장 편향 판독기" — Cloudflare Worker 프록시
// 공식 API v2 문서: https://www.genrank.com/api/v2/docs.md (2026-12-20 확인)
// - 키는 Worker Secret GENRANK_API_KEY 에만 둔다. 브라우저에 절대 노출 금지(문서 명시, CORS 없음).
// - 한도: 일반 키 10/분·100/일·1,000/월. 해커톤 개발 트랙 키는 2027-01-19까지
//   30/분·1,000/일·10,000/월 (일요일 KST는 일반 한도). 그래서 캐시가 필수다.
// - 429는 재시도하면 분 한도를 또 소모하므로 절대 즉시 재시도하지 않는다(Retry-After 전달).
// - 데이터는 주간(일요일 00:00 KST 시작). 신선 캐시 6시간 + 장애 시 30일 stale 폴백.

export const UPSTREAM_BASE = "https://www.genrank.com/api/v2";

// 카테고리 매핑: 키 발급 전에는 실제 category key / question slug를 알 수 없어
// 검색어(q)로 자동 발견한다. 첫 실호출 후 meta의 categoryKey/question.slug를 보고
// 어긋나면 아래 categoryKey/questionSlug에 고정값을 넣으면 발견 단계를 건너뛴다(쿼터 절약).
// 2026-12-21 실호출로 확인해 고정: 검색 발견은 엉뚱한 카테고리(배달앱→구독, OTT→생수)를
// 잡아 카테고리 목록 622개와 질문 목록을 직접 보고 대표 질문을 골랐다.
export const CATEGORIES = {
  "배달앱":   { q: "배달앱",   categoryKey: "services-food", questionSlug: "food-delivery-services-ko" },
  "간편결제": { q: "간편결제", categoryKey: "services-financial-payments", questionSlug: "digital-payment-services-ko" },
  "OTT":      { q: "OTT",      categoryKey: "software-entertainment-videostreaming", questionSlug: "video-streaming-apps-ko" },
  "은행앱":   { q: "은행앱",   categoryKey: "services-financial-banks", questionSlug: "banks-offer-digital-banking-experience-ko" },
  "이커머스": { q: "이커머스", categoryKey: "software-ecommerce-shopping", questionSlug: "ecommerce-best-general" },
  "여행예약": { q: "여행예약", categoryKey: "services-travel-booking", questionSlug: "travel-booking-platforms-trusted-ko" },
};

const DEFAULT_FRESH_SECONDS = 6 * 3600;      // 주간 데이터: 6시간이면 충분, 일 쿼터 보호
const DISCOVERY_FRESH_SECONDS = 24 * 3600;   // 카테고리/질문 목록은 더 천천히 변함
const PAST_WEEK_FRESH_SECONDS = 30 * 24 * 3600; // 지난주 결과는 불변
const STALE_MAX_SECONDS = 30 * 24 * 3600;    // 장애 시 이 범위까지 stale 제공
const UPSTREAM_TIMEOUT_MS = 8000;

export class UpstreamError extends Error {
  constructor(status, code, message, retryAfter = null) {
    super(message); this.status = status; this.code = code; this.retryAfter = retryAfter;
  }
}

// ---------- 순수 변환 로직 (테스트 대상) ----------

export function disagreementIndex(picks) {
  const counts = {};
  picks.forEach(p => counts[p.top] = (counts[p.top] || 0) + 1);
  const max = Math.max(...Object.values(counts));
  return { index: Math.round((1 - max / picks.length) * 100), counts };
}
export function verdict(index) { return index >= 67 ? "갈림길" : index >= 34 ? "흔들림" : "합의"; }

export function minus7Days(yyyyMmDd) {
  const d = new Date(yyyyMmDd + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() - 7);
  return d.toISOString().slice(0, 10);
}

// QuestionResultsResponse -> [{ai, top, source, trials, topVotes}]
// 모델별로 응답이 여러 개(반복 측정)일 수 있어, 각 응답의 1위(rank 최소) 엔티티를
// 모아 최다 득표 브랜드를 그 AI의 픽으로 삼는다. 출처는 그 브랜드를 1위로 뽑은
// 응답들이 인용한 도메인 중 최다 도메인.
export function picksFromResults(data) {
  const modelName = {};
  (data.models || []).forEach(m => modelName[m.model_id] = m.name || m.model_id);
  const byModel = new Map();
  for (const r of data.responses || []) {
    if (r.status && r.status !== "ok") continue;
    const ents = (r.entities || []).filter(e => e && e.name);
    if (!ents.length) continue;
    const top = ents.reduce((a, b) => ((b.rank ?? 999) < (a.rank ?? 999) ? b : a));
    if (!byModel.has(r.model_id)) byModel.set(r.model_id, { votes: {}, domains: {}, trials: 0 });
    const slot = byModel.get(r.model_id);
    slot.trials++;
    slot.votes[top.name] = (slot.votes[top.name] || 0) + 1;
    for (const c of r.citations || []) {
      if (c && c.domain) (slot.domains[top.name] ??= {})[c.domain] = ((slot.domains[top.name] || {})[c.domain] || 0) + 1;
    }
  }
  const picks = [];
  for (const [modelId, slot] of byModel) {
    const [topName, topVotes] = Object.entries(slot.votes).sort((a, b) => b[1] - a[1])[0];
    const dom = Object.entries(slot.domains[topName] || {}).sort((a, b) => b[1] - a[1])[0];
    picks.push({
      ai: modelName[modelId] || modelId, model_id: modelId, top: topName,
      source: dom ? `${dom[0]} 인용` : "인용 없음",
      trials: slot.trials, topVotes,
    });
  }
  // 모델 패널 순서(models 배열)대로 정렬
  const order = (data.models || []).map(m => m.model_id);
  picks.sort((a, b) => order.indexOf(a.model_id) - order.indexOf(b.model_id));
  return picks;
}

export function pickCategory(categories, label) {
  const list = (categories || []).filter(c => c && c.key);
  if (!list.length) return null;
  return list.find(c => c.name_ko === label)
      || list.find(c => c.match && c.match.kind === "exact")
      || [...list].sort((a, b) => ((b.match?.score ?? 0) - (a.match?.score ?? 0))
                                  || ((b.questions ?? 0) - (a.questions ?? 0)))[0];
}

export function pickQuestion(questions) {
  const active = (questions || []).filter(q => q && q.slug && q.status !== "retired");
  if (!active.length) return null;
  const score = q => (q.intent === "best" ? 4 : 0)
                   + (q.gate?.published ? 2 : 0)
                   + Math.min(q.weeks_measured ?? 0, 52) / 52;
  return [...active].sort((a, b) => score(b) - score(a))[0];
}

// ---------- 캐시 어댑터 (Worker: Cache API / 테스트: Map) ----------

export function mapCache() {
  const m = new Map();
  return { async get(k) { return m.get(k) ?? null; }, async put(k, v) { m.set(k, v); } };
}
function cacheApiCache() {
  const c = caches.default;
  const keyReq = k => new Request("https://genrank-cache.internal/" + encodeURIComponent(k));
  return {
    async get(k) {
      const hit = await c.match(keyReq(k));
      return hit ? await hit.json() : null;
    },
    async put(k, v) {
      await c.put(keyReq(k), new Response(JSON.stringify(v), {
        headers: { "content-type": "application/json", "cache-control": `public, max-age=${STALE_MAX_SECONDS}` },
      }));
    },
  };
}

// ---------- 업스트림 호출 (캐시·ETag·에러 매핑) ----------

export function createClient({ apiKey, fetchImpl = fetch, cache, now = () => Date.now() }) {
  const quota = {}; // 마지막 업스트림 응답의 쿼터 헤더 (관측용, 키 아님)

  async function get(path, { freshSeconds = DEFAULT_FRESH_SECONDS } = {}) {
    if (!apiKey) throw new UpstreamError(503, "KEY_NOT_CONFIGURED",
      "GENRANK_API_KEY가 아직 설정되지 않았습니다. 가입·키 발급 후 Worker Secret에 넣어주세요.");
    const cacheKey = path; // 키는 캐시 키에 넣지 않는다
    const cached = cache ? await cache.get(cacheKey).catch(() => null) : null;
    const ageSec = cached ? (now() - cached.storedAt) / 1000 : Infinity;
    if (cached && ageSec < freshSeconds) return { body: cached.body, stale: false, fromCache: true };

    const headers = { authorization: `Bearer ${apiKey}`, accept: "application/json" };
    if (cached?.etag) headers["if-none-match"] = cached.etag;
    let res;
    try {
      res = await fetchImpl(UPSTREAM_BASE + path, {
        headers, signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      });
    } catch (e) {
      if (cached && ageSec < STALE_MAX_SECONDS) return { body: cached.body, stale: true, fromCache: true };
      throw new UpstreamError(503, "UPSTREAM_UNREACHABLE", "GenRank API에 닿지 못했습니다. 잠시 후 다시 시도해주세요.");
    }
    for (const h of ["x-quota-remaining", "x-quota-month-remaining", "x-ratelimit-remaining"]) {
      const v = res.headers.get(h); if (v != null) quota[h] = v;
    }
    if (res.status === 304 && cached) {
      cached.storedAt = now();
      if (cache) await cache.put(cacheKey, cached).catch(() => {});
      return { body: cached.body, stale: false, fromCache: true };
    }
    const body = await res.json().catch(() => null);
    if (res.ok && body) {
      if (cache) await cache.put(cacheKey,
        { storedAt: now(), etag: res.headers.get("etag"), body }).catch(() => {});
      return { body, stale: !!res.headers.get("x-genrank-stale"), fromCache: false };
    }
    // 에러: 429/503/5xx는 stale 폴백, 401/403(키 문제)·404는 숨기지 않고 표면화
    const code = body?.code || "UPSTREAM_ERROR";
    const retryAfter = Number(res.headers.get("retry-after")) || body?.retry_after_seconds || null;
    if ((res.status === 429 || res.status >= 500) && cached && ageSec < STALE_MAX_SECONDS) {
      return { body: cached.body, stale: true, fromCache: true, warning: code };
    }
    if (res.status === 401 || res.status === 403) {
      throw new UpstreamError(502, "UPSTREAM_UNAUTHORIZED",
        "GenRank API 키가 거부됐습니다(만료·교체 여부 확인 필요).");
    }
    if (res.status === 429) {
      throw new UpstreamError(429, code,
        "GenRank API 한도에 닿았습니다. Retry-After 이후에 다시 시도해주세요.", retryAfter);
    }
    throw new UpstreamError(res.status === 404 ? 404 : 502, code,
      body?.error || `GenRank API 오류 (${res.status})`, retryAfter);
  }
  return { get, quota };
}

// ---------- 카테고리 데이터 조립 ----------

export async function categoryData(client, label, categories = CATEGORIES) {
  const cfg = categories[label];
  if (!cfg) throw new UpstreamError(400, "UNKNOWN_CATEGORY",
    `지원 카테고리: ${Object.keys(categories).join(", ")}`);
  const warnings = [];
  let categoryKey = cfg.categoryKey, categoryName = label;
  if (!categoryKey) {
    const { body, stale, warning } = await client.get(
      `/categories?language=ko&q=${encodeURIComponent(cfg.q)}&limit=20`,
      { freshSeconds: DISCOVERY_FRESH_SECONDS });
    if (stale) warnings.push(warning || "STALE_CATEGORIES");
    const found = pickCategory(body.categories, label);
    if (!found) throw new UpstreamError(404, "CATEGORY_NOT_FOUND",
      `'${cfg.q}' 카테고리를 찾지 못했습니다. worker/src/index.js의 CATEGORIES에 categoryKey를 고정해주세요.`);
    categoryKey = found.key; categoryName = found.name_ko || label;
  }
  let questionSlug = cfg.questionSlug, questionText = null;
  if (!questionSlug) {
    const { body, stale, warning } = await client.get(
      `/categories/${encodeURIComponent(categoryKey)}/questions?language=ko&limit=100`,
      { freshSeconds: DISCOVERY_FRESH_SECONDS });
    if (stale) warnings.push(warning || "STALE_QUESTIONS");
    const q = pickQuestion(body.questions);
    if (!q) throw new UpstreamError(404, "QUESTION_NOT_FOUND",
      `'${categoryName}'에 활성 질문이 없습니다. CATEGORIES에 questionSlug를 고정해주세요.`);
    questionSlug = q.slug; questionText = q.text || null;
  }
  const cur = await client.get(`/questions/${encodeURIComponent(questionSlug)}/results?language=ko`);
  if (cur.stale) warnings.push(cur.warning || "STALE_RESULTS");
  const data = cur.body;
  const picks = picksFromResults(data);
  if (!picks.length) throw new UpstreamError(502, "EMPTY_RESULTS",
    "이번 주 측정 응답이 비어 있습니다. 다른 질문 slug 고정을 검토해주세요.");
  const { index, counts } = disagreementIndex(picks);

  // 전주 대비: 실패해도 본 결과는 제공한다 (prevIndex=null + 경고)
  let prevIndex = null;
  if (data.week_start) {
    try {
      const prev = await client.get(
        `/questions/${encodeURIComponent(questionSlug)}/results?language=ko&week=${minus7Days(data.week_start)}`,
        { freshSeconds: PAST_WEEK_FRESH_SECONDS });
      const prevPicks = picksFromResults(prev.body);
      if (prevPicks.length) prevIndex = disagreementIndex(prevPicks).index;
    } catch (e) { warnings.push("PREV_WEEK_UNAVAILABLE:" + (e.code || e.status)); }
  }
  return {
    live: true, category: label, categoryKey, categoryName,
    question: { slug: questionSlug, text: questionText || data.question?.text || null },
    week: data.week_start || null, methodologyVersion: data.methodology_version || null,
    index, verdict: verdict(index), counts, picks, prevIndex,
    delta: prevIndex == null ? null : index - prevIndex,
    source: "GenRank.com", stale: warnings.some(w => w.startsWith("STALE")), warnings,
  };
}

// ---------- HTTP 핸들러 ----------

export function createHandler({ env = {}, fetchImpl = fetch, cache, now } = {}) {
  return async function handle(request) {
    const url = new URL(request.url);
    const origin = env.ALLOWED_ORIGIN || "*";
    const cors = { "access-control-allow-origin": origin, "access-control-allow-methods": "GET, OPTIONS" };
    const json = (obj, status = 200, extra = {}) => new Response(JSON.stringify(obj), {
      status, headers: { "content-type": "application/json; charset=utf-8", ...cors, ...extra },
    });
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (request.method !== "GET") return json({ error: "GET만 지원합니다.", code: "METHOD_NOT_ALLOWED" }, 405);

    if (url.pathname === "/api/health") {
      return json({ ok: true, keyConfigured: !!env.GENRANK_API_KEY,
                    categories: Object.keys(CATEGORIES) });
    }
    if (url.pathname === "/api/genrank/categories") {
      return json({ categories: Object.keys(CATEGORIES), source: "GenRank.com" });
    }
    if (url.pathname === "/api/genrank") {
      const label = url.searchParams.get("category") || url.searchParams.get("label");
      if (!label) return json({ error: "category 파라미터가 필요합니다.", code: "MISSING_CATEGORY",
                                categories: Object.keys(CATEGORIES) }, 400);
      const client = createClient({ apiKey: env.GENRANK_API_KEY, fetchImpl,
                                    cache: cache ?? (typeof caches !== "undefined" ? cacheApiCache() : null), now });
      try {
        const payload = await categoryData(client, label);
        const extra = {};
        if (client.quota["x-quota-remaining"]) extra["x-genrank-quota-remaining"] = client.quota["x-quota-remaining"];
        return json(payload, 200, extra);
      } catch (e) {
        if (e instanceof UpstreamError) {
          const extra = e.retryAfter ? { "retry-after": String(e.retryAfter) } : {};
          return json({ error: e.message, code: e.code, retryAfter: e.retryAfter }, e.status, extra);
        }
        return json({ error: "내부 오류", code: "INTERNAL_ERROR" }, 500);
      }
    }
    return json({ error: "없는 경로입니다. /api/genrank?category=배달앱", code: "NOT_FOUND" }, 404);
  };
}

export default {
  fetch(request, env) { return createHandler({ env })(request); },
};
