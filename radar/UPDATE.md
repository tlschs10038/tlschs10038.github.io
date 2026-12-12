# 레이더 갱신 가이드

`/radar/`는 매일 한 번, 공식 출처를 직접 열어 확인한 것만 싣습니다. 이 문서는 그 한 번을
누가 언제 어떤 순서로 하는지 적어 둔 것입니다. 스케줄 액션이든 사람이든 같은 순서를 따릅니다.

- 권장 시각: **매일 07:00 KST** (아침 브리핑과 같은 시간대)
- 소요: 10~15분
- 손대는 파일: `data/feed.json` → (자동) `index.html`
- 손대지 않는 파일: `style.css`, `app.js`, `scripts/*`, `tests/*` (구조를 바꿀 때만)

## 1. 원칙

1. **공식 출처에서 직접 확인한 것만 싣습니다.** 블로그·커뮤니티 요약, 검색 결과 발췌, 다른 사이트의 재정리는 근거로 쓰지 않습니다.
2. **날짜·자격·금액은 공고 표기를 그대로 옮깁니다.** "12월 말", "약 1억"처럼 바꿔 쓰지 않습니다. 표기가 없으면 비웁니다.
3. **원문을 복제하지 않습니다.** 제목, 한두 문장 요약, 자격·규모, 원문 링크만 씁니다.
4. **확인하지 못한 날은 `verified_at`을 올리지 않습니다.** 링크가 열리지 않거나 내용이 바뀌었으면 그 항목은 그대로 두고 다음 날 다시 봅니다.
5. **마감이 지난 항목은 목록에서 내립니다.** 지우지 않고 `data/archive.json`(없으면 새로 만듭니다)에 옮겨 둡니다. 같은 사업의 다음 회차는 새 `id`로 올립니다.
6. **확인일(`last_verified`)은 모든 항목을 다 본 날짜로만 올립니다.** 일부만 봤다면 올리지 않습니다.

## 2. 매일 순서

```sh
cd site-root/radar

# 1) 지금 상태가 깨지지 않았는지
python3 scripts/validate_feed.py

# 2) 원문 링크가 살아 있는지 (200 + 제목 낱말 확인)
python3 scripts/fetch_sources.py

# 3) 아래 출처를 열어 새 공고·마감 변경 확인 → data/feed.json 수정
# 4) 손본 뒤 다시 검사
python3 scripts/validate_feed.py

# 5) 정적 목록 다시 만들기 (index.html의 FEED/SOON 블록)
python3 scripts/build.py

# 6) 화면 검사 (Playwright; 30개 항목 통과해야 함)
node tests/ui.test.js --shots
```

이 환경에서 Playwright는 시스템 라이브러리를 `LD_LIBRARY_PATH`로 붙여야 실행됩니다(2026-12-12 확인).

```sh
LD_LIBRARY_PATH=/workspace/.tools/sysroot/usr/lib/x86_64-linux-gnu:/workspace/.tools/sysroot/lib/x86_64-linux-gnu \
  /workspace/nodetmp/node-v22.14.0-linux-x64/bin/node tests/ui.test.js --shots
```

배포는 이 폴더 담당이 하지 않습니다. 커밋·푸시는 `site-root` 전체를 합치는 쪽에서 한 번에 합니다.

## 3. 출처 체크리스트

### 연구지원·장학
- 한국장학재단 공지 — https://www.kosaf.go.kr/ko/notice.do?ctgrId1=0000000002
  - 국가장학금·국가근로·주거안정·푸른등대 등 학기별 신청 공지
- 범부처통합연구지원시스템(IRIS) 사업공고 — https://iris.go.kr/contents/retrieveBsnsAncmListView.do
  - `ancmPrg=ancmIng`(접수 중)으로 보면 마감이 남은 공고만 나옵니다
- 한국연구재단 사업공지 — https://www.nrf.re.kr (사업일반공지)
- 재단·협회 공지: 운해장학재단(http://woonhaefoundation.org), 관정이종환교육재단, 한국고등교육재단 등
- 대학원생 대상 공동연구: 마이크로소프트연구소·IITP 공고(news.microsoft.com/source/asia)

### AI·개발 크레딧
- Google 학생 혜택 — https://gemini.google/kr/students/ (마감·요금제 변경 확인)
- GitHub Education — https://education.github.com/pack/
- Microsoft Azure for Students — https://azure.microsoft.com/en-us/free/students
- JetBrains 교육 — https://www.jetbrains.com/community/education/
- Notion for Education — https://www.notion.com/product/notion-for-education

### 오픈소스 릴리스
- GitHub Releases: `nodejs/node`, `kubernetes/kubernetes`, `rust-lang/rust`, `python/cpython`(python.org 다운로드 페이지), `denoland/deno`, `microsoft/vscode`
- 확인 명령 예:
  ```sh
  gh api repos/nodejs/node/releases/latest --jq '.tag_name+" "+.published_at'
  ```
- 보안 릴리스(CVE)는 등급과 대상 라인을 함께 적습니다. 후보(RC)·알파는 "후보"라고 명시합니다.

## 4. 항목 형식 (`data/feed.json`)

```json
{
  "id": "woonhae-2027-2",
  "category": "research",            // research | credits | oss
  "status": "open",                  // open | rolling | release
  "title": "운해장학재단 2027년 제2기 학술연구지원사업",
  "summary": "한두 문장. 무엇을 주는지, 누가 쓸 수 있는지.",
  "eligibility": "지원 자격 (없으면 null)",
  "amount": "규모·금액 (없으면 null)",
  "conditions": "조건·의무 (없으면 null)",
  "deadline": "2026-12-28",          // open일 때만. 상시·릴리스는 null
  "deadline_note": "마감 시각, 접수 방법",
  "date": "2026-11-30",              // 공고일 또는 릴리스일
  "source": "운해장학재단",
  "url": "https://…",                // 공식 원문
  "tags": ["대학원생", "연구비"],
  "verified_at": "2026-12-12"
}
```

- `status: open` → `deadline` 필수, 마감이 지나면 목록에서 뺍니다.
- `status: rolling` → `deadline: null`. 학생 신분·상시 혜택.
- `status: release` → `deadline: null`, `date`는 릴리스 날짜.
- `id`는 겹치지 않게. 다음 회차는 `-2`, `-2027-1`처럼 구분합니다.
- 제목이 영어인 항목은 원제를 그대로 두고 요약만 한국어로 씁니다.

## 5. 화면 구조

- `index.html` — 정적 목록(FEED/SOON 블록), 소개·갱신 방식·고지
- `app.js` — D-day 계산, 분류·검색·정렬, 북마크(localStorage `radar.bm.v1`), `.ics` 내보내기
- `style.css` — 사이트 공통 종이·잉크 팔레트, 라이트/다크
- `scripts/build.py` — `feed.json` → `index.html` 목록. `--check`로 일치 여부만 확인
- `scripts/validate_feed.py` — 형식·중복·날짜 검사 (네트워크 없음)
- `scripts/fetch_sources.py` — 원문 링크 200 확인 + 제목 낱말 확인
- `tests/ui.test.js` — 화면 검사 30개 + `tests/screens/` 스크린샷

`feed.json`만 고치고 `build.py`를 돌리지 않으면 화면은 그대로입니다. 항목을 고쳤는데 목록이 안 바뀌면 이 순서를 먼저 의심합니다.

## 6. 문제가 생겼을 때

| 증상 | 대응 |
| --- | --- |
| 원문이 403/429 | 차단일 뿐 없는 페이지가 아닙니다. 브라우저로 직접 열어 확인하고, 그날은 `verified_at`을 올리지 않습니다. |
| 원문이 404 | 공고가 내려갔거나 주소가 바뀐 것입니다. 새 주소를 찾아 교체하고, 못 찾으면 항목을 아카이브로 옮깁니다. |
| 공고 내용이 바뀜 | 마감·자격이 바뀌면 요약과 `deadline_note`를 고치고 `verified_at`을 오늘로 올립니다. |
| `validate_feed.py` 실패 | 오류 줄에 적힌 항목만 고칩니다. 검사를 느슨하게 바꾸지 않습니다. |
| `build.py --check` 불일치 | `build.py`를 실행합니다. 그래도 다르면 FEED/SOON 마커가 지워졌는지 봅니다. |
| 화면 검사 실패 | 콘솔 오류·가로 스크롤·항목 수부터 봅니다. 스크린샷은 `tests/screens/`에 있습니다. |

## 7. 스케줄 액션으로 돌릴 때

한 번의 실행이 하는 일:

1. `python3 scripts/validate_feed.py` — 실패하면 여기서 멈추고 보고
2. `python3 scripts/fetch_sources.py` — 404가 나온 링크만 보고
3. 출처 목록을 열어 새 공고·마감 변경 수집 (브라우저)
4. `data/feed.json` 수정 → `validate` → `build` → `tests/ui.test.js`
5. 결과 보고: 새 항목, 내린 항목, 확인하지 못한 링크, 다음 확인 시각

자동으로 판단하지 말아야 하는 것: 마감일 추정, 자격 요건 해석, 마감 지난 항목의 임의 연장. 셋 다 사람이 원문을 보고 정합니다.
