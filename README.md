# tlschs10038.github.io

Small free tools, one page each, served straight from GitHub Pages. No build step, no framework, no server behind the pages, and no account anywhere on the site.

The point of the project is narrower than "a tools site": a page should finish one job and then get out of the way. No sign-up wall, no upload to someone's server, no watermark, and every number shows how it got there.

[![오늘의 한국 마감](https://tlschs10038.github.io/today.svg)](https://tlschs10038.github.io/radar/?utm_source=readme-card&utm_medium=readme&utm_campaign=deadline-card)

**Deadline calendar — subscribe once, get reminded the day before.** Korean grants, scholarships and contest deadlines from `/radar/` and `/grants/` as a subscribable calendar (updates daily, no account, nothing collected):

- Subscribe: `webcal://tlschs10038.github.io/deadlines.ics` (or add the [https URL](https://tlschs10038.github.io/deadlines.ics) as a calendar subscription in Google/Apple Calendar)
- Embed the card above in your own README: `[![오늘의 한국 마감](https://tlschs10038.github.io/today.svg)](https://tlschs10038.github.io/radar/?utm_source=readme-card&utm_medium=readme&utm_campaign=deadline-card)`
- Unofficial summaries only — always confirm the deadline and eligibility at the original source linked in each event before applying.

## What is here

**English tools — `/tools/`**

| Page | What it does |
| --- | --- |
| `/tools/invoice-generator/` | Freelance and small-business invoices, written to a PDF in the browser with pdf-lib. Ten currencies, live A4 preview, multi-page output. |
| `/tools/time-card/` | Clock-in/clock-out hours, split shifts, an overtime multiplier you set yourself, gross pay for a week or a fortnight. |
| `/tools/freelance-rate/` | A take-home income goal turned into an hourly rate, with unpaid leave, non-billable hours, tax and fixed costs in the sum. |
| `/tools/gpa-calculator/` | Weighted and unweighted GPA side by side, 4.0 / 4.3 / 4.5 scales, prior GPA carried forward, the term GPA a goal needs. |
| `/tools/pdf-toolkit/`, `/tools/image-converter/` | Merge, split and convert files; both read and write locally, nothing is uploaded. |
| `/tools/mortgage-payoff/`, `/tools/compound-interest/`, `/tools/subscription-audit/` | Money over time, written as arithmetic rather than a black box. |
| `/tools/json-csv-studio/`, `/tools/qr-wifi-card/`, `/tools/word-counter/`, `/tools/kr-tax-refund/`, `/tools/kr-size-converter/` | Smaller utilities in the same style. |

**A grants list — `/grants/`**

`Indie Perks Radar`: AI credits, cloud startup credits, open-source grants and developer free tiers, each opened on the vendor's own page and reduced to what you get, who qualifies, what it costs to start and when it closes. Every card carries the date it was last checked. Not affiliated with any vendor; paid placements are labelled.

**Korean tools — `/calc/`**

Salary net pay, loans, severance, savings, hourly and weekly-holiday pay, unemployment benefit, jeonse/wolse conversion, brokerage fees, year-end tax. Built for Korean tax and labour rules, in Korean.

**Games — `/play/`, `/Game/`**

A daily arcade (number puzzle, reaction, memory, number baseball), a 3D terrarium sandbox in Three.js, a few five-minute browser games, and a Korean historical drama.

**Other pages** — `/support/` (benefit filter), `/lease-check/`, `/medical-refund/`, `/tax-refund/`, `/grad-pay/`, `/geo-check/`, `/safe-check/`, `/radar/` (daily curated feed), `/binlint/`.

## How it is built

- Plain HTML, CSS and ES modules. Each page is a single HTML file with its styles either inline or in one stylesheet of its own section, plus a self-hosted Inter variable font. There is no bundler, no build step and no npm install to view the site.
- PDF generation uses [pdf-lib](https://pdf-lib.js.org/); Binlint's vision model runs through [transformers.js](https://github.com/huggingface/transformers.js) on WebGPU/WASM; the terrarium runs on [Three.js](https://threejs.org/). Those libraries are the only third-party code, and each page that uses one says so in its notices.
- Everything user-entered stays in the browser: form state lives in `localStorage`, files are read with the File API, and no page has an endpoint to post to.
- Advertising is Google AdSense, labelled, and never inserted into a form or a result.

## Running it locally

```
python3 -m http.server 8000
# then open http://localhost:8000/
```

Opening `index.html` from the filesystem mostly works too; a few pages use ES modules, which browsers only load over http.

## Notes

- The site is an independent, personal project. Product and company names on the grants list belong to their owners and are used only to identify the programme being described.
- `/binlint/` is also kept as its own repository: [tlschs10038/binlint](https://github.com/tlschs10038/binlint).
- Contact: tlschs10038@gmail.com
