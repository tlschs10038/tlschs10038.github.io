# AI 6대장 편향 판독기 — 브랜드 갈림길 불일치 지수

ChatGPT·Claude·Gemini 등 AI 6개가 같은 질문에 서로 다른 브랜드를 1위로 꼽는 정도를
불일치 지수(0~100)로 계산해, 브랜드 순위를 득표순으로 보여주는 웹 서비스입니다.

- 배포 주소: https://tlschs10038.github.io/genrank/
- 데이터 출처: GenRank.com (GenRank API v2 실데이터)

## 문제 정의

AI 추천이 구매 결정에 영향을 주는데, AI마다 1위가 다르면 소비자는 무엇을 믿어야 할지
모르고 브랜드는 어느 AI에서 밀리는지 모릅니다. 기존 순위표는 "누가 1위인가"만 보여주고
"AI들끼리 얼마나 갈리는가"는 보여주지 않습니다.

## 데이터 활용

- GenRank API v2 실데이터: 카테고리 6개(배달앱·간편결제·OTT·은행앱·이커머스·여행예약)
  대표 질문의 AI별 1위 브랜드·인용 출처·주간 결과
- 불일치 지수 = (1 - 최다 1위 득표 AI 수 / 전체 AI 수) × 100
- 등급: 합의 / 흔들림 / 갈림길, 전주 대비 지수 변동 표시
- 결과는 브랜드 순위(득표순, 공동 순위·표수·비율·막대, 고른 AI와 인용 출처)로 표시
- 예시 실측 (2026-12-20 주): 은행앱 지수 67 갈림길 — 공동 1위 토스뱅크·토스 각 2표,
  공동 3위 Nubank·카카오뱅크 각 1표. 배달앱·간편결제 0(합의), OTT·이커머스 17, 여행예약 50

카테고리/대표 질문은 실호출로 확인한 고정 매핑을 씁니다. 검색 자동 발견이 엉뚱한
카테고리를 잡는 것을 확인했기 때문입니다(배달앱→구독, OTT→생수 등).

## 기술 구성

```
브라우저(frontend/) → Cloudflare Worker(worker/) /api/genrank?category=배달앱
  → GenRank API v2 (Authorization: Bearer $GENRANK_API_KEY, language=ko)
```

- 프론트: GitHub Pages 정적 페이지 (`frontend/index.html`, `frontend/app.js`)
- 백엔드: Cloudflare Worker 프록시 (`worker/src/index.js`)
  - API 키는 Worker Secret `GENRANK_API_KEY`로만 보관하며, 이 저장소에는 키가 없습니다.
  - 캐시: Cache API (결과 6시간, 전주 30일), ETag 재검증,
    429 시 재시도 없이 Retry-After 전달, 장애 시 stale 표시와 함께 제공
  - 키 거부(401/403)는 stale로 숨기지 않고 오류로 드러냅니다.
- 실데이터 실패 시 목업 폴백 + 화면·공유문에 "목업" 명시
- 출처 "GenRank.com" 표기 유지, 비제휴 표기 포함

## 실행·검증

```bash
cd worker && node --test          # 테스트 11개
BASE=https://genrank-a.tlschs10038.workers.dev bash scripts/verify.sh
```

로컬에서 Worker를 돌리려면 본인 GenRank API 키를 발급받아
`worker/.dev.vars.example`을 `.dev.vars`로 복사해 넣으세요. `.dev.vars`는 커밋하지 마세요.
배포 시에는 `npx wrangler secret put GENRANK_API_KEY`로 Secret을 등록합니다.

## AI 코딩 도구 사용 고지

- Muse (Meta AI 에이전트)를 코드 작성·검증·배포 전 과정에 사용했습니다.
- 활용 부위: Worker 프록시, 프론트 UI, 지수 계산 로직, 테스트, 문서
