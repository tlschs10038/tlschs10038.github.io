# Binlint

**A linter for the bin.** Photograph what you are about to throw away; Binlint names the material, checks it against your city's sorting rules, and tells you the one thing people usually get wrong.

- **Live app:** https://tlschs10038.github.io/binlint/ (works offline after the first scan; installable as a PWA)
- **Demo video (2:05):** https://youtu.be/4idvEWJIHoQ
- **Code:** https://github.com/tlschs10038/tlschs10038.github.io/tree/main/binlint
- **Devpost entry:** https://devpost.com/software/binlint
- **Track:** Arbiter Hacks V1 — Theme Track, Rethinking Waste

---

## The problem

Sorting rules are local, and that is the whole problem.

Two cities an hour apart disagree about a coffee cup, a pizza box, and a plastic bag, and the disagreement is written in prose on a council website. Generic "recycling apps" freeze one city's list and go stale; the result is **contamination** — the greasy pizza box in the paper stream, the film bag that tangles a sorting line — and contaminated loads are diverted to landfill. Recycling does not fail because people do not care. It fails at the bin, at the moment of the decision, because the correct answer is hyper-local and nobody can hold it in their head.

Binlint is built around three observations:

1. **The rules are data, not advice.** They can be versioned, cited, and diffed.
2. **What decides a bin is material plus condition, not the object's name.** "Pizza box" is not a bin. "Cardboard, soaked in grease" is.
3. **You cannot fix contamination if you do not measure it.** Every check is classified: diverted mass, contamination caught, recovery saved.

## What it does

- **Identify** an item from a photo with CLIP running **in the browser** — no server, no upload, no account. The photo never leaves the device.
- **Answer** with the local rule: the bin, the reason, the preparation steps, the mistake people usually make, and a link to the source rule with the date it was retrieved.
- **Ask at most one question.** When two candidates are close, or when one unknown (clean vs greasy) would change the bin, the app asks exactly that question and nothing else.
- **Show the disagreement.** The same item, evaluated in every bundled city, side by side: the pizza box is compost in San Francisco, compost in New York, Restabfall in Berlin, and the pay-as-you-throw bag in Seoul.
- **Measure.** A private, on-device log with diverted mass, contamination caught, and recoveries — the numbers a pilot would report.

## How it works

```
     photo ──► CLIP vision tower (WASM, in-tab) ──┐
              prompt bank embeddings (180 KB)  ───┼──► ranked item candidates
                                                  │
     barcode / text search ───────────────────────┘
                                                  │
                                                  ▼
                              material + condition observation
                                                  │
                       ┌──────────────────────────┴───────────────────┐
                       │                                              │
             rulepack (JSON, cited, versioned)                adaptive question
             priority-ordered predicates                    (max entropy reduction)
                       │                                              │
                       └──────────────► verdict ◄─────────────────────┘
                                          │
                             log → contaminated caught / diverted mass
```

**Rulepacks** are plain JSON. A rule is a predicate over the observation plus a bin, a reason, preparation steps, the common mistake, and one or more citations:

```json
{
  "id": "kr-greasy-paper",
  "priority": 85,
  "when": {
    "all": [
      { "attr": "material", "in": ["cardboard", "paper", "soiled_paper", "tissue"] },
      { "attr": "condition", "in": ["greasy", "soiled", "wet"] }
    ]
  },
  "bin": "trash",
  "reason": { "en": "Paper soaked with food or oil cannot be repulped...", "ko": "음식물이나 기름에 젖은 종이는 재활용이 되지 않습니다." },
  "mistake": { "en": "A greasy pizza box in the paper bin can spoil the whole bundle." },
  "cite": ["seoul-pet"]
}
```

Predicates return **true, false, or unknown**. Unknown is a first-class answer: it is what lets the app ask a question instead of guessing, and what makes the confidence honest.

**The linter** runs the static analysis a compiler runs on unreachable code, on the rulepack itself: rules that can never fire because a higher-priority rule shadows them, bins that are referenced but never declared, citations that do not resolve. Rules that can never fire are how "recyclable" quietly becomes "landfill". Every pack is linted before it can be used — including packs a user imports.

**Vision.** CLIP ViT-B/32's vision tower (~63 MB, 4-bit) runs through transformers.js. The prompt bank's text embeddings are precomputed at build time (`src/prompt-embeddings.json`, 180 KB), so a device downloads the vision half only — 63 MB instead of 150 MB — and a scan starts without a text encoder. Scores are a softmax over the prompt bank, so a flat distribution reads as "not sure" rather than as a confident wrong answer.

**Privacy.** No account, no analytics, no backend. The model, the rulepacks, and the log all live in the browser. The log can be exported as JSON or cleared at any time. A service worker caches the shell and packs so the app works at the bin, where the signal is worst.

## Bundled rulepacks

| City | Streams | Rules | Source | Retrieved |
|---|---|---|---|---|
| Seoul, KR | clear PET (투명 페트병), plastics, vinyl, paper, cartons, glass, cans, styrofoam, food waste, pay-as-you-throw, drop-off | 21 | Seoul Metropolitan Government, Ministry of Environment, district offices | 2026-12-09 |
| New York City, US | metal/glass/plastic/cartons, mixed paper, compost, trash, drop-off | 20 | DSNY | 2026-12-09 |
| San Francisco, US | blue recycling, green compost, black landfill, drop-off | 19 | Recology SF | 2026-12-09 |
| Berlin, DE | Wertstofftonne, Papiertonne, Altglas, Biogut, Restabfall, Schadstoffannahme | 19 | BSR | 2026-12-09 |
| Generic | conservative defaults for any other city | 13 | — | — |

Each rule links to the page it came from. Rules change; the app says so, and every verdict carries its retrieval date.

## Run it

Static files, no build step:

```bash
node tools/serve.mjs 8080 .   # or any static server
# open http://localhost:8080
```

Test the engine (rules, adaptive questioning, linter):

```bash
node --test tests/
```

Regenerate the prompt embeddings after editing the catalogue (needs a local copy of the model or `--remote`):

```bash
node tools/embed-prompts.mjs --write
```

Screenshots of the real UI, driven through the real model:

```bash
node tools/shot.mjs full
node tools/photo-flow.mjs .testdata/pizza_0.jpg shots/pizza
```

## What is verified, and what is not

- **Verified:** the rule engine, the linter, and the adaptive question logic are covered by 15 tests, including the same item landing in four different bins across four cities.
- **Verified:** recognition runs end to end in the browser on real photographs — 37-item prompt bank, ~0.5 s per scan after load on CPU.
- **Known limits:** item weights are typical masses used for the impact estimate, not measurements. Recognition is coarse (material family plus object guess) and says so; the app asks a question rather than pretending. Five rulepacks are bundled; more cities are a data contribution, not a code change.

## Roadmap

1. **Pilot protocol** (in `docs/pilot-protocol.md`): 4 weeks, one building, before/after bin audits, contamination rate as the primary metric.
2. **Barcode + packaging lookup** for layered materials the camera cannot resolve.
3. **A rulepack authoring format** so a municipality can publish its list as a file instead of a PDF, and a linter that keeps the city's list from contradicting itself.
4. **On-device fine-tuning** of the vision tower on corrected scans — the corrections already accumulate locally.

## Licence

MIT. The bundled rules belong to the municipalities that published them and are cited as sources; the text is summarised, not copied.
