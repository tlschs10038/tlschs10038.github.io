#!/usr/bin/env python3
"""feed.json의 원문 링크를 하나씩 열어 살아 있는지, 제목 낱말이 페이지에 있는지 본다.

    python3 scripts/fetch_sources.py           # 요약 출력
    python3 scripts/fetch_sources.py --json    # 기계가 읽기 좋은 형태

하루 한 번, validate_feed.py 다음에 돌립니다. 200이 아니거나 제목 낱말을 찾지 못하면
사람이 브라우저로 직접 확인합니다. 이 스크립트는 feed.json을 고치지 않습니다.

접속이 막히는 기관(403/429)은 실패로 단정하지 않고 '확인 필요'로 표시합니다.
"""

import argparse
import json
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FEED = ROOT / "data" / "feed.json"
UA = "Mozilla/5.0 (compatible; radar-check/1.0; +https://tlschs10038.github.io/radar/)"


def key_token(title):
    """제목에서 페이지에 있을 만한 토큰 하나를 고른다."""
    cleaned = re.sub(r"[^0-9A-Za-z가-힣·.\- ]", " ", title)
    parts = [p for p in cleaned.split() if len(p) >= 2]
    for p in parts:
        if re.search(r"[A-Za-z]{3,}|\d{4}", p):
            return p
    return parts[0] if parts else title[:6]


def check(item):
    url = item["url"]
    token = key_token(item["title"])
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Language": "ko,en;q=0.8"})
    try:
        with urllib.request.urlopen(req, timeout=12) as res:
            status = res.status
            body = res.read(400000).decode("utf-8", "ignore")
    except urllib.error.HTTPError as e:
        return {"id": item["id"], "status": e.code, "found": False, "token": token, "note": "HTTP 오류"}
    except Exception as e:  # noqa: BLE001 - 네트워크 상황을 그대로 보고
        return {"id": item["id"], "status": None, "found": False, "token": token, "note": type(e).__name__}

    found = token.lower() in body.lower()
    return {"id": item["id"], "status": status, "found": found, "token": token, "note": ""}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--json", action="store_true")
    args = ap.parse_args()

    data = json.loads(FEED.read_text(encoding="utf-8"))
    results = []
    for item in data["items"]:
        r = check(item)
        results.append(r)
        if not args.json:
            mark = "확인" if r["status"] == 200 and r["found"] else "확인 필요"
            status = r["status"] if r["status"] is not None else "-"
            print(f"{r['id']:<30} {status:<4} {mark}  (낱말: {r['token']})")

    if args.json:
        print(json.dumps(results, ensure_ascii=False, indent=2))

    broken = [r for r in results if r["status"] in (404, 410)]
    if broken:
        print(f"\n끊긴 링크 {len(broken)}건: " + ", ".join(r["id"] for r in broken))
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
