# Devpost submission form — exact values, ready to paste

Status: **SUBMITTED** 2026-12-09 20:59 KST → https://devpost.com/software/binlint
The project stays editable until the deadline (2026-12-21 14:00 KST).

## Project name

```
Binlint
```

## Elevator pitch (tagline, ≤200 chars)

```
A linter for the bin: photograph what you throw away, get the answer for your city — the material, the bin, the reason, the mistake people usually make, and a measurement to prove it worked.
```

## Track

```
Theme Track: Rethinking Waste
```

## Links

- **Repository:** https://github.com/tlschs10038/tlschs10038.github.io/tree/main/binlint
- **Live demo:** https://tlschs10038.github.io/binlint/
- **Demo video (2:05, unlisted):** https://youtu.be/4idvEWJIHoQ
- **Try it on a phone:** open the live demo, pick your city, then "Take a photo" (first scan downloads a 63 MB model once).

## "Built with" tags

```
javascript, html, css, transformers.js, CLIP, WebAssembly, service-worker, pwa, json, node.js
```

## Inspiration

Sorting rules are local. Two cities an hour apart disagree about a coffee cup, a pizza box, and a plastic bag, and the disagreement lives as prose on a council website. Generic recycling apps freeze one city's list and go stale, so the wrong item keeps entering the right stream — and contaminated loads are diverted to landfill. The failure is not apathy; it is an unanswerable question at the moment of the decision.

## What it does

- Photograph an item. A CLIP vision model running in the browser names the likely item — no server, no upload, no account.
- Binlint applies the local rulepack and answers with the bin, the reason, the preparation steps, the mistake people usually make, and a link to the source rule with its retrieval date.
- When the item is ambiguous, or when one unknown (clean or greasy) would change the bin, it asks exactly one question — chosen because it maximises the reduction in uncertainty over the rule set.
- The same item is evaluated in every bundled city: the pizza box is compost in San Francisco, compost in New York, Restabfall in Berlin, and the pay-as-you-throw bag in Seoul.
- Every check is logged on-device and classified: diverted mass, contamination caught, recoveries.

## How we built it

- **Rulepacks as data.** Five packs (Seoul, New York City, San Francisco, Berlin, generic), 92 rules, each with a reason, preparation steps, the common mistake, and citations to the municipal page it came from with the date retrieved. Adding a city is a JSON file, not a code change; users can import a pack and it is linted before it can be used.
- **A rule engine with three-valued logic.** Predicates return true / false / unknown. Unknown is what makes "ask one question" possible: the engine samples the unknown space and picks the field whose answer changes the most.
- **A linter for the rules.** The same static analysis a compiler runs on unreachable code runs on the rulepack: shadowed rules, unknown bins, missing citations.
- **On-device vision.** CLIP ViT-B/32's vision tower (~63 MB, 4-bit) via transformers.js on WASM. The prompt bank's text embeddings are precomputed at build time (180 KB), so the download is 63 MB instead of 150 MB and a scan starts without a text encoder. Scores are a softmax over the prompt bank, so a flat distribution reads as "not sure".
- **An offline PWA.** A service worker precaches the shell and every pack; the app works at the bin, where the signal is worst.
- **Privacy by construction.** No backend, no analytics, no account. The photo is decoded to a tensor in the tab and never uploaded; the log is local and exportable.
- **AI tools were used** to write the code, the rulepacks, and the demo video, and the results were verified: 15 automated tests, and the model exercised on real photographs in the deployed build.

## Challenges we ran into

- **Honest confidence.** A classifier that is wrong and certain is worse than no app: a contaminated bin is exactly the cost we are trying to avoid. Making "unknown" a first-class result — and then deciding which question to ask — took more design than the model did.
- **Size on a phone.** The first build pulled the whole CLIP checkpoint (150 MB). Precomputing the text embeddings and loading only the vision tower cut it by more than half without changing the ranking.
- **Rules that disagree with themselves.** Writing the packs by hand surfaced the real problem with municipal rules: the same page accepts "empty coffee cups" in recycling and refuses "soiled paper take-out containers" in the same stream. Modelling condition separately from material is what makes both statements true at once.

## Accomplishments we are proud of

- The same greasy pizza box lands in four different places depending on the city, and every answer is traceable to the sentence on the municipal site it came from.
- A 92-rule corpus that passes its own linter, with 15 tests, including a test that proves a shadowed rule is caught.
- Recognition that works on real photographs with the model running entirely in the tab — about half a second per scan after the first load.

## What we learned

Waste rules are a data problem disguised as a consumer app problem. Once the rules are data, three things become possible that no static guide offers: comparison across cities, automated checking of the rules against themselves, and measurement of the effect at the bin.

## What's next

1. A pilot with a building: four weeks, weekly bin audits, contamination rate as the primary metric (protocol in the repo).
2. Barcode and packaging lookup for layered materials the camera cannot resolve.
3. A rulepack authoring format so municipalities publish a file instead of a PDF, and the linter keeps their list from contradicting itself.
4. On-device fine-tuning on corrected scans — the corrections already accumulate locally.

## Theme Track — waste problem and measurement (required paragraph)

We targeted **contamination at the point of disposal** — the greasy pizza box in the paper stream, film in the plastics stream, a drinking glass in the bottle bank — because contamination is what diverts whole loads to landfill and it is decided by a household in a few seconds. Binlint answers that decision on the device with the local rule, then records whether the answer changed the bin the household would have used. Success in a pilot is a **25% relative reduction in contamination rate** measured by weekly bin audits over four weeks (100-item samples, before and after), with diverted mass and recoveries from the app log as secondary process metrics, and no change in the audit as an explicit null result.

---

## Notes before pressing Submit

- Registration is already done (Arbiter Hacks V1, solo). Track is chosen in the submission form — pick **Theme Track: Rethinking Waste**.
- The video is **unlisted** on YouTube; the rules accept a YouTube link, and unlisted keeps it off the public feed.
- The repository link points at the `/binlint/` folder of the owner's public GitHub Pages repository. The folder holds the full source (app, rulepacks, tests, tools, docs).
- Links in the YouTube description are not yet clickable (YouTube wants a one-time channel verification); the same links appear in the Devpost fields and in the README.
