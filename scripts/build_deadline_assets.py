#!/usr/bin/env python3
"""Build deadlines.ics (calendar subscription) and today.svg (README card)
from the existing radar/grants feeds. No network, no dependencies.

Usage: python3 scripts/build_deadline_assets.py [--check]
Dates use Asia/Seoul. Only factual fields (title, organizer, deadline,
eligibility summary) and the original-source link are published; every
event/card says to verify at the original source before applying.
"""
import json
import sys
import xml.etree.ElementTree as ET
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from xml.sax.saxutils import escape

ROOT = Path(__file__).resolve().parent.parent
SITE = "https://tlschs10038.github.io"
KST = timezone(timedelta(hours=9))
DISCLAIMER = "비공식 정리입니다. 신청 전 원문에서 마감·자격을 반드시 확인하세요."


def load_items(today):
    items, seen, verified = [], set(), ""
    for feed in ("radar/data/feed.json", "grants/data/feed.json"):
        data = json.loads((ROOT / feed).read_text(encoding="utf-8"))
        verified = max(verified, data.get("last_verified", ""))
        for it in data.get("items", []):
            dl = it.get("deadline")
            if not dl or it["id"] in seen:
                continue
            if date.fromisoformat(dl) < today:
                continue
            seen.add(it["id"])
            items.append(it)
    items.sort(key=lambda it: (it["deadline"], it["id"]))
    return items, verified


def ics_escape(text):
    return (str(text).replace("\\", "\\\\").replace(";", "\\;")
            .replace(",", "\\,").replace("\r\n", "\\n").replace("\n", "\\n"))


def fold(line):
    """RFC 5545 folding: max 75 octets per line, UTF-8 safe."""
    out, cur = [], ""
    for ch in line:
        if len((cur + ch).encode("utf-8")) > 74:
            out.append(cur)
            cur = " " + ch
        else:
            cur += ch
    out.append(cur)
    return out


def build_ics(items, today):
    stamp = datetime(today.year, today.month, today.day, tzinfo=KST)
    stamp = stamp.astimezone(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    lines = [
        "BEGIN:VCALENDAR", "VERSION:2.0",
        "PRODID:-//tlschs10038.github.io//deadlines//KO",
        "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
        "X-WR-CALNAME:한국 지원금·공모전 마감 (tlschs10038)",
        "X-WR-TIMEZONE:Asia/Seoul",
        "REFRESH-INTERVAL;VALUE=DURATION:P1D",
        "X-PUBLISHED-TTL:P1D",
    ]
    for it in items:
        dl = date.fromisoformat(it["deadline"])
        desc = " / ".join(x for x in [it.get("amount", ""), it.get("eligibility", "")] if x)
        desc = (desc + "\n" if desc else "") + f"원문: {it['url']}\n{DISCLAIMER}\n" \
               f"전체 목록: {SITE}/radar/?utm_source=ics&utm_medium=calendar&utm_campaign=deadlines"
        lines += [
            "BEGIN:VEVENT",
            f"UID:{it['id']}@tlschs10038.github.io",
            f"DTSTAMP:{stamp}",
            f"DTSTART;VALUE=DATE:{dl:%Y%m%d}",
            f"DTEND;VALUE=DATE:{dl + timedelta(days=1):%Y%m%d}",
            f"SUMMARY:{ics_escape('[마감] ' + it['title'])}",
            f"DESCRIPTION:{ics_escape(desc)}",
            f"URL:{it['url']}",
            "BEGIN:VALARM", "ACTION:DISPLAY",
            f"DESCRIPTION:{ics_escape('내일 마감: ' + it['title'])}",
            "TRIGGER:-P1D", "END:VALARM",
            "END:VEVENT",
        ]
    lines.append("END:VCALENDAR")
    folded = [p for line in lines for p in fold(line)]
    return "\r\n".join(folded) + "\r\n"


def build_svg(items, today, verified):
    top = items[:5]
    width, row_h, head_h, foot_h = 640, 34, 56, 34
    height = head_h + row_h * max(len(top), 1) + foot_h
    rows = []
    for i, it in enumerate(top):
        dl = date.fromisoformat(it["deadline"])
        dday = (dl - today).days
        label = "D-DAY" if dday == 0 else f"D-{dday}"
        title = it["title"]
        width_units = sum(2 if ord(c) > 0x1100 else 1 for c in title)
        while width_units > 68 and title:
            title = title[:-1]
            width_units = sum(2 if ord(c) > 0x1100 else 1 for c in title)
        if title != it["title"]:
            title = title.rstrip() + "…"
        y = head_h + row_h * i
        rows.append(
            f'<rect x="16" y="{y + 4}" width="58" height="24" rx="6" fill="#1f6feb"/>'
            f'<text x="45" y="{y + 21}" text-anchor="middle" font-size="13" '
            f'font-weight="700" fill="#ffffff">{label}</text>'
            f'<text x="86" y="{y + 21}" font-size="14" fill="#e6edf3">{escape(title)}</text>'
            f'<text x="{width - 16}" y="{y + 21}" text-anchor="end" font-size="13" '
            f'fill="#8b949e">{dl:%m/%d}</text>')
    if not top:
        rows.append(f'<text x="16" y="{head_h + 22}" font-size="14" fill="#e6edf3">'
                    "등록된 임박 마감이 없습니다.</text>")
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" '
        f'viewBox="0 0 {width} {height}" role="img" '
        f'aria-label="오늘의 한국 지원금·공모전 마감">'
        f'<rect width="{width}" height="{height}" rx="12" fill="#0d1117"/>'
        f'<text x="16" y="34" font-size="17" font-weight="700" fill="#ffffff" '
        f'font-family="-apple-system,Segoe UI,Malgun Gothic,sans-serif">'
        f"오늘의 한국 마감 · {today:%Y-%m-%d} (KST)</text>"
        f'<g font-family="-apple-system,Segoe UI,Malgun Gothic,sans-serif">'
        + "".join(rows) +
        f'<text x="16" y="{height - 12}" font-size="11" fill="#8b949e">'
        f"tlschs10038.github.io/radar · 데이터 확인 {escape(verified)} · 신청 전 원문 확인 필수</text>"
        "</g></svg>\n")


def check(ics, svg, items):
    assert ics.startswith("BEGIN:VCALENDAR\r\n") and ics.endswith("END:VCALENDAR\r\n")
    assert ics.count("BEGIN:VEVENT") == ics.count("END:VEVENT") == len(items)
    assert all(len(line.encode("utf-8")) <= 75 for line in ics.split("\r\n"))
    assert "TRIGGER:-P1D" in ics and "utm_source=ics" in ics
    ET.fromstring(svg)  # raises if not well-formed XML
    assert svg.count("D-") >= min(len(items), 5) or not items
    print(f"check OK: {len(items)} events, ics {len(ics.encode())}B, svg {len(svg.encode())}B")


def main():
    today = datetime.now(KST).date()
    items, verified = load_items(today)
    ics, svg = build_ics(items, today), build_svg(items, today, verified)
    if "--check" in sys.argv:
        check(ics, svg, items)
        return
    (ROOT / "deadlines.ics").write_text(ics, encoding="utf-8", newline="")
    (ROOT / "today.svg").write_text(svg, encoding="utf-8")
    check(ics, svg, items)
    print(f"wrote deadlines.ics + today.svg ({len(items)} upcoming deadlines, {today} KST)")


if __name__ == "__main__":
    main()
