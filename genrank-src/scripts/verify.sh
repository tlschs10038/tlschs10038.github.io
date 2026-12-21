#!/usr/bin/env bash
# 키 투입·배포 후 검증: BASE=https://genrank-a.<계정>.workers.dev bash scripts/verify.sh
set -u; BASE="${BASE:?BASE 환경변수를 지정하세요}"
echo "== health (keyConfigured=true 여야 함)"; curl -s "$BASE/api/health"; echo
for c in 배달앱 간편결제 OTT 은행앱 이커머스 여행예약; do
  echo "== $c"; curl -s -D - "$BASE/api/genrank?category=$(python3 -c "import urllib.parse,sys;print(urllib.parse.quote(sys.argv[1]))" "$c")" \
    | grep -iE '^(HTTP|x-genrank-quota-remaining)' ; curl -s "$BASE/api/genrank?category=$(python3 -c "import urllib.parse,sys;print(urllib.parse.quote(sys.argv[1]))" "$c")" \
    | python3 -c "import json,sys; j=json.load(sys.stdin); print(j.get('category'), j.get('categoryKey'), j.get('question'), 'index', j.get('index'), 'prev', j.get('prevIndex'), 'week', j.get('week'), 'warnings', j.get('warnings'))" 2>/dev/null || echo "  (파싱 실패 — 위 응답 확인)"
  sleep 3  # 분 한도(일반 10/분) 보호: 카테고리당 첫 호출만 업스트림을 탄다
done
echo "확인: categoryKey/question.slug가 의도와 다르면 worker/src/index.js CATEGORIES에 고정값을 넣고 재배포."
