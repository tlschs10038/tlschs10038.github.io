# Pilot protocol — measuring whether Binlint moves the needle

This is the paragraph the Theme Track asks for, turned into something a building manager could actually run.

## The waste problem we targeted

**Contamination at the point of disposal.** Municipal recycling fails when the wrong item enters the right stream: a greasy pizza box in the paper bin, film in the plastics stream, a drinking glass in the bottle bank. Contaminated material is not quietly sorted out — a single item can divert an entire load to landfill, and haulers charge the building for it. The cause is not indifference but ambiguity: the answer depends on the material, the condition, and the specific list of the city the bin belongs to, and that list exists as prose on a council website. A tool that helps people sort correctly *somewhere else* does not help at the bin.

Binlint targets the decision itself: identify the item on the device, apply the local rule, explain the mistake that would have been made, and record the outcome so the effect can be measured.

## What would count as success

Primary metric — **contamination rate**, measured by bin audit:

- Sample one building's recycling stream weekly (four weeks before, four weeks after the app is introduced).
- At each audit, sort a fixed sample (e.g. 100 items or one full cart) into: correct recycling, compost, landfill, and hazardous. Contamination rate = weight of items that do not belong in the stream ÷ total sampled weight.
- Target: a **25% relative reduction** in contamination rate over four weeks, with the app's own log used as the process measure (how often a check changed the intended bin).

Secondary metrics — **diversion** and **recovery**:

- Diversion: mass of material that enters a recovery stream instead of landfill, summed from the app log (item weights are typical masses).
- Recovery: items that a household said they would have thrown away, which the rules send to a recovery stream.
- Both are recorded automatically by the app; a pilot only has to export the JSON log at the end of each week.

Guardrails — what failure looks like:

- Participation below 20% of the households in the building (the effect cannot be attributed).
- No measurable change in contamination rate (a plausible result: the app may need to be cheaper than the alternative, i.e. one photo and one answer, which is what the current design tests).
- Self-reported change without an audit change — treated as a null result, not a win.

## Why this measure is the right one

Contamination is the variable that dominates the economics of municipal recycling and the one a household can actually move. It is also measurable without anything the app does not already do: every check already produces the item, the bin the rules require, and the bin the household would have used. That last comparison — *would have* versus *should* — is the mechanism the pilot is testing, so the app's log is a leading indicator of the audit's lagging one.
