// GenRank Worker 프록시 테스트 — 공식 API v2 문서의 응답 모양을 본뜬 픽스처 사용.
// 실행: cd worker && node --test
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHandler, createClient, mapCache, picksFromResults,
         pickCategory, pickQuestion, disagreementIndex, minus7Days } from "../src/index.js";

const MODELS = ["ChatGPT", "Gemini", "Claude", "Perplexity", "Grok", "Copilot"]
  .map((name, i) => ({ model_id: `m${i}`, name, provider: "p", weight: 1, web_search: true, collection: "api" }));
const TOPS = ["배달의민족", "쿠팡이츠", "배달의민족", "요기요", "쿠팡이츠", "배달의민족"];

function resultsBody(week, tops = TOPS) {
  return {
    question: { id: "q1", slug: "food-delivery-services-ko", text: "가장 좋은 음식 배달 서비스는?", status: "active", categories: ["services-food"] },
    week_start: week, methodology_version: "4.0", models: MODELS,
    responses: tops.map((top, i) => ({
      model_id: `m${i}`, measured_at: "2026-12-20T00:00:00Z", week_start: week,
      route: "direct", search_location: null, response_text: "…", status: "ok",
      entities: [{ id: "e-" + top, slug: top, name: top, rank: 1, role: "answer" },
                 { id: "e-other", slug: "other", name: "기타", rank: 2, role: "answer" }],
      citations: [{ url: "https://news.example/a", domain: "news.example", title: "t", type: "media" }],
    })),
    cells_4w: { from_week: week, to_week: week, cells: [] }, entities: [], meta: {},
  };
}
const CATS_BODY = { meta: {}, total: 2, categories: [
  { key: "food", name_ko: "음식", name_en: "Food", level: 1, questions: 50, brands: 10, leaders: [], match: { kind: "question", score: 0.5 } },
  { key: "food-delivery", name_ko: "배달앱", name_en: "Delivery", level: 2, questions: 12, brands: 8, leaders: [], match: { kind: "name", score: 0.9 } },
]};
const QUESTIONS_BODY = { meta: {}, category: { key: "food-delivery", name_ko: "배달앱" }, total: 3, questions: [
  { id: "q0", slug: "old", text: "옛 질문", intent: "best", status: "retired", weeks_measured: 30, gate: { published: true } },
  { id: "q2", slug: "delivery-compare", text: "비교해줘", intent: "compare", status: "active", weeks_measured: 20, gate: { published: true } },
  { id: "q1", slug: "delivery-best", text: "배달앱 추천해줘", intent: "best", status: "active", weeks_measured: 10, gate: { published: true } },
]};

function fakeFetch(routes, calls = []) {
  return async (url, opts = {}) => {
    calls.push({ url: String(url), headers: opts.headers || {} });
    for (const [match, respond] of routes) {
      if (String(url).includes(match)) {
        const r = typeof respond === "function" ? respond(opts) : respond;
        return new Response(r.body == null ? null : JSON.stringify(r.body),
          { status: r.status ?? 200, headers: r.headers || { "content-type": "application/json" } });
      }
    }
    return new Response(JSON.stringify({ error: "not found", code: "NOT_FOUND" }), { status: 404 });
  };
}
const happyRoutes = () => [ // 카테고리/질문은 고정값이라 발견 호출 없이 결과만 탄다
  ["week=2026-12-13", { body: resultsBody("2026-12-13", ["배달의민족", "배달의민족", "쿠팡이츠", "배달의민족", "요기요", "배달의민족"]) }],
  ["/questions/food-delivery-services-ko/results", { body: resultsBody("2026-12-20"),
    headers: { etag: '"c1"', "x-quota-remaining": "97" } }],
];
const req = (path) => new Request("https://worker.example" + path);

test("순수 로직: 지수·전주 날짜·카테고리/질문 선택", () => {
  assert.equal(disagreementIndex(TOPS.map(top => ({ top }))).index, 50);
  assert.equal(minus7Days("2026-12-20"), "2026-12-13");
  assert.equal(pickCategory(CATS_BODY.categories, "배달앱").key, "food-delivery");
  assert.equal(pickQuestion(QUESTIONS_BODY.questions).slug, "delivery-best"); // retired 제외 + best 우선
});

test("picksFromResults: 모델별 반복 응답은 최다 득표 1위, 실패 응답 제외", () => {
  const body = resultsBody("2026-12-20");
  body.responses.push({ ...body.responses[0], entities: [{ id: "x", slug: "x", name: "요기요", rank: 1, role: "answer" }], citations: [] });
  body.responses.push({ ...body.responses[0], status: "failed" });
  const picks = picksFromResults(body);
  assert.equal(picks.length, 6);
  assert.equal(picks[0].top, "배달의민족"); // 1표 vs 요기요 1표 → 먼저 나온 쪽 유지(동률)
  assert.equal(picks[0].trials, 2);
  assert.equal(picks[0].source, "news.example 인용");
});

test("정상 흐름: 고정 질문→이번주/전주, 지수·델타·출처", async () => {
  const calls = [];
  const handler = createHandler({ env: { GENRANK_API_KEY: "test-api-key" },
    fetchImpl: fakeFetch(happyRoutes(), calls), cache: mapCache() });
  const res = await handler(req("/api/genrank?category=" + encodeURIComponent("배달앱")));
  assert.equal(res.status, 200);
  const j = await res.json();
  assert.equal(j.live, true); assert.equal(j.index, 50); assert.equal(j.prevIndex, 33);
  assert.equal(j.delta, 17); assert.equal(j.week, "2026-12-20");
  assert.equal(j.categoryKey, "services-food"); assert.equal(j.question.slug, "food-delivery-services-ko");
  assert.equal(j.source, "GenRank.com"); assert.equal(j.picks.length, 6);
  assert.equal(calls.length, 2);
  assert.ok(calls.every(c => c.headers.authorization === "Bearer test-api-key"));
  assert.equal(res.headers.get("x-genrank-quota-remaining"), "97");
});

test("캐시: 두 번째 호출은 업스트림 0회", async () => {
  const calls = []; const cache = mapCache();
  const handler = createHandler({ env: { GENRANK_API_KEY: "test-api-key" },
    fetchImpl: fakeFetch(happyRoutes(), calls), cache });
  await handler(req("/api/genrank?category=" + encodeURIComponent("배달앱")));
  const before = calls.length;
  const res = await handler(req("/api/genrank?category=" + encodeURIComponent("배달앱")));
  assert.equal(res.status, 200);
  assert.equal(calls.length, before);
});

test("키 없음: 503 KEY_NOT_CONFIGURED, 업스트림 호출 없음 / health는 키 값 미노출", async () => {
  const calls = [];
  const handler = createHandler({ env: {}, fetchImpl: fakeFetch([], calls), cache: mapCache() });
  const res = await handler(req("/api/genrank?category=" + encodeURIComponent("배달앱")));
  assert.equal(res.status, 503);
  assert.equal((await res.json()).code, "KEY_NOT_CONFIGURED");
  assert.equal(calls.length, 0);
  const h = await (await handler(req("/api/health"))).json();
  assert.deepEqual(h.keyConfigured, false);
});

test("429: stale 없으면 Retry-After 전달, 재시도 없음", async () => {
  const calls = [];
  const handler = createHandler({ env: { GENRANK_API_KEY: "test-api-key" }, cache: mapCache(),
    fetchImpl: fakeFetch([["/questions/", { status: 429,
      body: { error: "too many", code: "RATE_LIMITED", retry_after_seconds: 23 },
      headers: { "retry-after": "23" } }]], calls) });
  const res = await handler(req("/api/genrank?category=" + encodeURIComponent("배달앱")));
  assert.equal(res.status, 429);
  assert.equal(res.headers.get("retry-after"), "23");
  assert.equal(calls.length, 1);
});

test("429/장애 + stale 캐시: stale 데이터 제공 + 경고", async () => {
  const cache = mapCache(); let t = 1_000_000;
  const ok = createHandler({ env: { GENRANK_API_KEY: "test-api-key" },
    fetchImpl: fakeFetch(happyRoutes()), cache, now: () => t });
  await ok(req("/api/genrank?category=" + encodeURIComponent("배달앱")));
  t += 7 * 3600 * 1000; // 신선 기간(6h) 경과
  const down = createHandler({ env: { GENRANK_API_KEY: "test-api-key" }, cache, now: () => t,
    fetchImpl: async () => { throw new Error("network down"); } });
  const res = await down(req("/api/genrank?category=" + encodeURIComponent("배달앱")));
  assert.equal(res.status, 200);
  const j = await res.json();
  assert.equal(j.index, 50); assert.equal(j.stale, true);
});

test("401 키 거부: 502로 표면화 (stale로 숨기지 않음)", async () => {
  const handler = createHandler({ env: { GENRANK_API_KEY: "bad-api-key" }, cache: mapCache(),
    fetchImpl: fakeFetch([["/questions/", { status: 401, body: { error: "no", code: "UNAUTHORIZED" } }]]) });
  const res = await handler(req("/api/genrank?category=" + encodeURIComponent("배달앱")));
  assert.equal(res.status, 502);
  assert.equal((await res.json()).code, "UPSTREAM_UNAUTHORIZED");
});

test("전주 없음(404 WEEK_NOT_MEASURED): prevIndex=null로 본 결과 유지", async () => {
  const routes = happyRoutes();
  routes[0] = ["week=2026-12-13", { status: 404, body: { error: "none", code: "WEEK_NOT_MEASURED" } }];
  const handler = createHandler({ env: { GENRANK_API_KEY: "test-api-key" },
    fetchImpl: fakeFetch(routes), cache: mapCache() });
  const j = await (await handler(req("/api/genrank?category=" + encodeURIComponent("배달앱")))).json();
  assert.equal(j.index, 50); assert.equal(j.prevIndex, null); assert.equal(j.delta, null);
});

test("ETag: 만료 후 If-None-Match 전송, 304면 캐시 본문 재사용", async () => {
  const cache = mapCache(); let t = 0; const seen = [];
  const client = createClient({ apiKey: "test-api-key", cache, now: () => t,
    fetchImpl: async (url, opts) => {
      seen.push(opts.headers["if-none-match"] || null);
      if (opts.headers["if-none-match"]) return new Response(null, { status: 304 });
      return new Response(JSON.stringify({ ok: 1 }), { status: 200, headers: { etag: '"e1"' } });
    } });
  await client.get("/categories?language=ko", { freshSeconds: 60 });
  t += 61_000;
  const r = await client.get("/categories?language=ko", { freshSeconds: 60 });
  assert.deepEqual(seen, [null, '"e1"']);
  assert.deepEqual(r.body, { ok: 1 }); assert.equal(r.fromCache, true);
});

test("잘못된 카테고리/경로/메서드", async () => {
  const handler = createHandler({ env: { GENRANK_API_KEY: "test-api-key" },
    fetchImpl: fakeFetch([]), cache: mapCache() });
  assert.equal((await handler(req("/api/genrank?category=nope"))).status, 400);
  assert.equal((await handler(req("/api/genrank"))).status, 400);
  assert.equal((await handler(req("/nope"))).status, 404);
  assert.equal((await handler(new Request("https://w/api/genrank", { method: "POST" }))).status, 405);
});
