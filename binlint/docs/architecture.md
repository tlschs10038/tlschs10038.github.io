# Architecture notes

## Layers

| Layer | File | Contract |
|---|---|---|
| Rule data | `src/rulepacks/*.json` | No code. Bins, predicates, reasons, prep steps, citations. Lintable. |
| Engine | `src/engine.js` | Pure functions: `evaluate`, `matchRules`, `nextQuestion`, `binDistribution`, `lint`. No DOM, no network. Runs the same in the browser and under `node --test`. |
| Catalogue | `src/catalog.js` | Material ontology, 37 items, prompt bank, typical weights. |
| Vision | `src/vision.js` | transformers.js + precomputed prompt embeddings. Returns ranked candidates and a confidence. |
| UI | `src/main.js` | State, routing, rendering. Rebuilds the view from state on every change. |
| Offline | `sw.js` | Precaches the shell and every rulepack; network-first for documents so deploys are picked up. |

## The three-valued predicate

Every predicate returns `true`, `false`, or `null` (unknown). `all` is false if any child is false, unknown if none is false and one is unknown; `any` is the mirror image. This is what makes the rest of the system honest:

- `evaluate` only decides on a definitive match.
- `binDistribution` **samples** the unknown space: for each candidate item and each combination of values a question could produce, it computes the bin and counts. A rule that is "maybe" shows up as entropy instead of disappearing.
- `nextQuestion` picks the field whose answer reduces that entropy the most, and stays silent when the answer cannot change the bin.

## Rulepack linter

The linter is deliberately the same idea as a compiler's unreachable-code analysis:

- `unknown-bin` — a rule points at a stream the pack does not declare.
- `ambiguous-priority` — two rules at the same priority can match the same material, so the winner depends on file order.
- `missing-citation` — a rule cites a source id that the pack does not define.
- `rule-without-reason` — a rule that cannot explain itself cannot be shown to a user.

Errors block import; warnings are shown. A user-imported pack goes through the same gate as a bundled one.

## Why the text tower is not shipped

A CLIP ViT-B/32 checkpoint is ~150 MB quantised: 64 MB of text encoder and 89 MB of vision encoder. The prompt bank never changes at runtime, so its embeddings are computed once at build time (`tools/embed-prompts.mjs`) and committed as a 180 KB JSON file. The device downloads the vision tower only, at 4-bit (~63 MB), and none of the first scan is spent encoding 37 sentences.

The trade-off is explicit: editing the prompt bank requires re-running the build step. That is documented in the README and enforced at runtime — the app refuses to start if the embedding file's length does not match the catalogue.

## Failure behaviour

- The model is optional. If it fails to load, search and the rule engine still work; the UI says the model is unavailable rather than failing silently.
- The log is best-effort: if `localStorage` is unavailable or full, the app keeps working without persistence.
- Rulepacks load independently; one broken pack cannot take the app down.
