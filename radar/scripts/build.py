#!/usr/bin/env python3
"""data/feed.json → index.html 정적 목록 생성.

사용법:
    python3 scripts/build.py            # index.html의 FEED/SOON 블록을 다시 그림
    python3 scripts/build.py --check    # 쓰지 않고, 지금 index.html이 feed.json과 같은지만 확인

스크립트 없이도 목록이 보이도록 항목을 HTML에 직접 넣습니다. app.js는 그 위에
마감 계산·정렬·검색·북마크만 더합니다. 항목을 고칠 때는 feed.json만 고치고
이 스크립트를 다시 돌리면 됩니다.
"""

import argparse
import html
import json
import re
import sys
from datetime import date, datetime, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FEED = ROOT / "data" / "feed.json"
PAGE = ROOT / "index.html"

WEEKDAYS = ["월", "화", "수", "목", "금", "토", "일"]
CAT_LABEL = {"research": "연구지원", "credits": "크레딧", "oss": "릴리스"}
CAT_CLASS = {"research": "research", "credits": "credits", "oss": "oss"}

FEED_START = "<!-- FEED:START -->"
FEED_END = "<!-- FEED:END -->"
SOON_START = "<!-- SOON:START -->"
SOON_END = "<!-- SOON:END -->"


def esc(value):
    return html.escape("" if value is None else str(value), quote=True)


def parse_day(value):
    if not value:
        return None
    return date.fromisoformat(value)


def dday_label(deadline, base):
    d = (parse_day(deadline) - base).days
    if d > 0:
        return f"D-{d}", ""
    if d == 0:
        return "D-DAY", " is-soon"
    return "마감", " is-done"


def korean_date(deadline):
    d = parse_day(deadline)
    return f"{d.month}월 {d.day}일 ({WEEKDAYS[d.weekday()]})"


def render_item(item, base):
    cat = item["category"]
    deadline = item.get("deadline")
    day = parse_day(deadline)
    status = item.get("status", "")

    if day:
        label, cls = dday_label(deadline, base)
        when_html = (f'<span class="dday{cls}">{label}</span>\n          '
                     f'<time datetime="{deadline}">{day.month:02d}.{day.day:02d}</time>\n          '
                     f'<span class="when-sub">{WEEKDAYS[day.weekday()]}</span>')
    elif status == "rolling":
        when_html = '<span class="dday is-plain">상시</span>\n          <span class="when-sub">크레딧</span>'
    else:
        d = parse_day(item.get("date"))
        stamp = f'{d.month:02d}.{d.day:02d}' if d else ''
        when_html = f'<span class="dday is-plain">{stamp}</span>\n          <span class="when-sub">공개</span>'

    facts = []
    fact_label = "참고" if cat == "oss" else "조건"
    if item.get("eligibility"):
        facts.append(f'<li><b>지원 자격</b><span>{esc(item["eligibility"])}</span></li>')
    if item.get("amount"):
        facts.append(f'<li><b>규모</b><span>{esc(item["amount"])}</span></li>')
    if item.get("conditions"):
        facts.append(f'<li><b>{fact_label}</b><span>{esc(item["conditions"])}</span></li>')
    facts_html = "\n        ".join(facts)

    note = item.get("deadline_note") or ""
    ics_btn = '<button type="button" class="btn-icon js-ics">캘린더</button>' if deadline else ''
    note_html = f'\n          <p class="row-note">{esc(note)}</p>' if note else ''

    return f"""      <article class="row"
        data-id="{esc(item['id'])}"
        data-cat="{esc(cat)}"
        data-status="{esc(status)}"
        data-deadline="{esc(deadline or '')}"
        data-date="{esc(item.get('date', ''))}"
        data-verified="{esc(item.get('verified_at', ''))}">
        <div class="row-when">
          {when_html}
        </div>
        <div class="row-body">
          <span class="tag" data-cat="{CAT_CLASS.get(cat, '')}">{CAT_LABEL.get(cat, cat)}</span>
          <h3 class="row-title"><a href="{esc(item['url'])}" target="_blank" rel="noopener noreferrer">{esc(item['title'])}</a></h3>
          <p class="row-summary">{esc(item['summary'])}</p>
          <ul class="row-facts">
        {facts_html}
          </ul>
          <p class="row-foot">
            <span class="src">{esc(item.get("source"))}</span>
            <span class="dot">·</span>
            <span>확인 {esc(item.get("verified_at"))}</span>
          </p>{note_html}
        </div>
        <div class="row-act">
          <button type="button" class="btn-icon js-bm" aria-pressed="false">북마크</button>
          {ics_btn}
        </div>
      </article>"""


def render_soon(items, base):
    upcoming = []
    for item in items:
        day = parse_day(item.get("deadline"))
        if not day:
            continue
        if day < base:
            continue
        upcoming.append((day, item))
    upcoming.sort(key=lambda x: x[0])
    rows = []
    for day, item in upcoming[:3]:
        label, _ = dday_label(item["deadline"], base)
        rows.append(
            f'        <li class="soon-item" data-deadline="{item["deadline"]}">'
            f'<span class="soon-when">{day.month:02d}.{day.day:02d} · {label}</span>'
            f'<span class="soon-body"><a href="{esc(item["url"])}" target="_blank" rel="noopener noreferrer">{esc(item["title"])}</a>'
            f'<span class="soon-cat">{CAT_LABEL.get(item["category"], "")}</span></span></li>'
        )
    return '<ul class="soon-list">\n' + "\n".join(rows) + "\n      </ul>"


def replace_block(text, start, end, inner):
    pattern = re.compile(re.escape(start) + r".*?" + re.escape(end), re.S)
    if not pattern.search(text):
        raise SystemExit(f"구간을 찾지 못했습니다: {start}")
    return pattern.sub(start + "\n" + inner + "\n      " + end, text, count=1)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true", help="파일을 쓰지 않고 일치 여부만 확인")
    ap.add_argument("--today", help="기준일(YYYY-MM-DD), 기본은 실행일")
    args = ap.parse_args()

    data = json.loads(FEED.read_text(encoding="utf-8"))
    items = data["items"]
    base = date.fromisoformat(args.today) if args.today else date.today()

    ids = [i["id"] for i in items]
    if len(ids) != len(set(ids)):
        raise SystemExit("feed.json에 중복 id가 있습니다")

    page = PAGE.read_text(encoding="utf-8")
    counts = {"all": len(items)}
    for item in items:
        counts[item["category"]] = counts.get(item["category"], 0) + 1

    verified = parse_day(data["last_verified"])
    verified_ko = f"{verified.year}년 {verified.month}월 {verified.day}일 확인"
    verified_dotted = verified.strftime("%Y.%m.%d")

    new = replace_block(page, FEED_START, FEED_END, "\n".join(render_item(i, base) for i in items))
    new = replace_block(new, SOON_START, SOON_END, render_soon(items, base))

    new = re.sub(r'(<dd data-count-total>)[^<]*(</dd>)', rf'\g<1>{len(items)}\g<2>', new)
    month_end = (base.replace(day=1) + timedelta(days=32)).replace(day=1) - timedelta(days=1)
    month_count = sum(1 for i in items if i.get("deadline") and base <= parse_day(i["deadline"]) <= month_end)
    new = re.sub(r'(<dd data-count-week>)[^<]*(</dd>)', rf'\g<1>{month_count}\g<2>', new)
    new = re.sub(r'(<span class="chip-n" data-n="all">)[^<]*(</span>)', rf'\g<1>{counts["all"]}\g<2>', new)
    for cat in ("research", "credits", "oss"):
        new = re.sub(rf'(<span class="chip-n" data-n="{cat}">)[^<]*(</span>)', rf'\g<1>{counts.get(cat, 0)}\g<2>', new)
    new = re.sub(r'(<span data-verified-ko>)[^<]*(</span>)', rf'\g<1>{verified_ko}\g<2>', new)
    new = re.sub(r'(<dd data-verified-dotted>)[^<]*(</dd>)', rf'\g<1>{verified_dotted}\g<2>', new)
    new = re.sub(r'(<p class="result" id="result" role="status" aria-live="polite">)[^<]*(</p>)',
                 rf'\g<1>{len(items)}건\g<2>', new)
    new = re.sub(r'("dateModified": ")[^"]*(")', rf'\g<1>{data["last_verified"]}\g<2>', new)

    if args.check:
        if new != page:
            print("index.html이 feed.json과 다릅니다. scripts/build.py를 실행하세요.")
            return 1
        print(f"OK: {len(items)}건, {verified_dotted} 기준으로 index.html과 일치")
        return 0

    if new == page:
        print(f"변경 없음: {len(items)}건")
        return 0

    PAGE.write_text(new, encoding="utf-8")
    print(f"index.html 갱신: {len(items)}건 (기준일 {base.isoformat()})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
