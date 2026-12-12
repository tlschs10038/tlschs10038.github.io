#!/usr/bin/env python3
"""data/feed.json 무결성 검사 (네트워크 없이 동작).

    python3 scripts/validate_feed.py

매일 갱신 작업의 첫 단계로 돌립니다. 실패가 있으면 0이 아닌 코드로 끝납니다.
"""

import json
import re
import sys
from datetime import date
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parent.parent
FEED = ROOT / "data" / "feed.json"

CATS = {"research", "credits", "oss"}
STATUSES = {"open", "rolling", "release"}
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
PLACEHOLDER = ("example.com", "localhost", "/todo", "tbd.")


def main():
    data = json.loads(FEED.read_text(encoding="utf-8"))
    errors, warnings = [], []

    for key in ("last_verified", "items"):
        if key not in data:
            errors.append(f"최상위 키 없음: {key}")
    items = data.get("items", [])
    if not 8 <= len(items) <= 12:
        warnings.append(f"항목 수 {len(items)}건 — 8~12건을 유지하는 것이 좋습니다")

    verified = data.get("last_verified", "")
    if not DATE_RE.match(verified):
        errors.append("last_verified는 YYYY-MM-DD 형식이어야 합니다")

    seen = set()
    for i, item in enumerate(items):
        label = item.get("id") or f"#{i}"
        for key in ("id", "category", "status", "title", "summary", "source", "url", "verified_at", "date"):
            if not item.get(key):
                errors.append(f"{label}: 필수 값 없음 — {key}")
        if item.get("id") in seen:
            errors.append(f"{label}: id 중복")
        seen.add(item.get("id"))

        if item.get("category") not in CATS:
            errors.append(f"{label}: category 값이 잘못됨({item.get('category')})")
        if item.get("status") not in STATUSES:
            errors.append(f"{label}: status 값이 잘못됨({item.get('status')})")

        url = item.get("url", "")
        parsed = urlparse(url)
        if parsed.scheme not in ("http", "https") or not parsed.netloc:
            errors.append(f"{label}: url 형식 오류")
        if any(p in url for p in PLACEHOLDER):
            errors.append(f"{label}: 자리표시자로 보이는 url")

        for key in ("date", "verified_at", "deadline"):
            value = item.get(key)
            if value is not None and not DATE_RE.match(str(value)):
                errors.append(f"{label}: {key} 날짜 형식 오류({value})")

        if item.get("verified_at") and verified and item["verified_at"] > verified:
            errors.append(f"{label}: verified_at({item['verified_at']})이 last_verified보다 나중")

        if item.get("status") == "open":
            if not item.get("deadline"):
                errors.append(f"{label}: status=open인데 deadline 없음")
            elif verified and item["deadline"] < verified:
                warnings.append(f"{label}: 마감일({item['deadline']})이 last_verified보다 이전 — 목록에서 빼야 함")
            if not item.get("deadline_note"):
                warnings.append(f"{label}: deadline_note가 비어 있음")
        if item.get("status") in ("rolling", "release") and item.get("deadline"):
            errors.append(f"{label}: status={item['status']}인데 deadline이 있음")

        if len(item.get("summary", "")) > 220:
            warnings.append(f"{label}: summary가 깁니다({len(item['summary'])}자)")

        d = item.get("date")
        if d:
            try:
                if date.fromisoformat(d) > date.fromisoformat(verified or "1970-01-01"):
                    errors.append(f"{label}: date({d})가 확인일보다 미래")
            except ValueError:
                errors.append(f"{label}: date 파싱 실패({d})")

    print(f"항목 {len(items)}건 · 확인일 {verified}")
    for w in warnings:
        print(f"  주의  {w}")
    for e in errors:
        print(f"  오류  {e}")
    if errors:
        print(f"실패: 오류 {len(errors)}건")
        return 1
    print("통과")
    return 0


if __name__ == "__main__":
    sys.exit(main())
