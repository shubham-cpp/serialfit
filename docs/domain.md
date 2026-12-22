# Domain

## In short

A parts catalogue records which part goes where on a machine, and for which serial numbers. SerialFit answers "does it fit?" from those records:

- **Fits:** a record covers this serial.
- **Replaced:** a record covers it, but the part has a newer number.
- **No fit:** the records cover other serials only.
- **Unknown:** the records are missing or disagree, so nobody can tell.

Four kinds of bad data cause Unknown. Each has its own fixes on the desk:

| Problem            | Example                                                 | Fix                                                       |
| ------------------ | ------------------------------------------------------- | --------------------------------------------------------- |
| Gap                | No brake pad is recorded for serials 30000 to 31999     | Extend the part before or after, or confirm there is none |
| Conflict           | Two parts claim the same place for the same serials     | Set the serial where one ends, or say that both fit       |
| Broken replacement | The newer number is not in the catalogue                | Choose the right part, or remove the link                 |
| Duplicate          | One machine is entered twice, as Halden 35 and Halden35 | Merge the two, or say that they are different machines    |

The records alone do not say which fix is right. Staff need a source outside the app, such as the maker's parts book. A fix changes the records, never an answer directly. The answers are worked out again from the new records. The demo data has 24 such problems, planted on purpose, so the tests can check that all of them are found and nothing else.

**[The demo issue](#the-demo-issue)** follows one example from start to end. The rest of this page is the detail.

## The core

The domain core lives in `src/core`. It is pure TypeScript: no React, no browser APIs, no network, no unseeded randomness. The server, the tests and `pnpm dump` all use it.

- **Two entries.** `src/core/index.ts` is the server entry. Browser code imports only `@/core/client` (types, `parseSerial`, `formatSerial`, `formatSpan`, `FixSchema`, `FixListSchema`, `MAX_FIXES`, `countStatuses`, `STATUS_ORDER`, `DEMO`, `DATASET_VERSION`, `ID_PATTERN`); an ESLint rule enforces it, type-only imports aside. A build probe puts the client code at about 1 KB gzip, without the generator, the catalogue or the detector. `FixSchema` brings Zod with it (about 7.5 KB gzip); `parseSerial` alone is about 0.6 KB.
- **Read-only.** Every type the core returns (`Dataset`, `Index`, `Issue`, answers and results) is read-only, and a test runs the core on deep-frozen data. One analysed value can serve many requests. Only the generator builds a mutable draft (`DatasetDraft`), before anything else sees it.

## The data

All data is invented and generated in memory from a fixed seed (`generateDataset()`). Nothing is committed as JSON; `pnpm dump` writes the dataset and its issues to `.tmp/` for inspection.

- **Makes**: Brannvik, Tolvane, Querrin, Kestrom. **Models**: Varde, Ostra, Corran, Hollo, Reko, Halden, Reach, Lumo, Tarn, Lift, Skarn, Mavo, Fell and Dig, each with a size number. All invented; a web search (2026-12-22) found no equipment maker, parts brand or machine model sold under these names.
- **Models**: 20 machines in 4 families (forklift, telehandler, scissor lift, compact excavator), plus 3 duplicate records planted as problems. Each model has a serial prefix (`BFB`), a production span (`10000` to `49999`) and a list of required positions.
- **Positions**: slots in a machine, such as "Brake pad (front left)", "Lift cylinder hose (left)" or "Fuse, work lights". 795 in total. They are named by what they do; only small hardware has numbers ("O-ring, item 12").
- **Pairs.** A component that sits on both sides is one set: its parts and serial breaks are picked once and used for both positions, so left and right never disagree. Most sets use one part number on both sides. A handed component (`HANDED_COMPONENTS`, such as a mirror) has a left and a right number with the same specs. So one part can have an answer in two positions of a machine.
- **Parts**: about 2,640, with part numbers like `SF-BRK-00042`, a component ("Brake pad"), a name, specs, price, stock, tags and a drawing. There are 105 component kinds in 13 categories. The drawing belongs to the kind (14 of them, `DRAWINGS` in `data/kinds.ts`) and is `null` when none shows that kind of part.
  - Specs, price band and notes come from the component's kind (`data/kinds.ts`): a tyre has a size, a fuse a rating, a hose a size, length and pressure. "Replace in pairs" appears only on brake friction, discs, tyres, chains, tracks and forks.
  - Engines follow the fuel: forklifts run on LPG (spark plugs, ignition coil, LPG filter); telehandlers and excavators are diesel (glow plugs, injectors, fuel filters); scissor lifts are electric, with no engine and no cab.
  - Commodity parts (filters, O-rings, fuses, relays, connectors, sensors, lights, alarms, grease nipples, clamps) are shared across machines and families, as in a real catalogue: one part can fit up to 10 machines.
- **Fitment rows**: about 5,200. A row says "part P goes in position X of model M for serials A to B". Changes fall on whole thousands. 70% of positions keep one part for the whole span, 22% change once, 8% twice.
- **Supersessions**: about 180 links "part A is replaced by part B", including 25 chains A to B to C. A replacement is the same part under a new number: it copies the name, component and specs, its price is within 15% of the old one, its description says "Replaces SF-...", and `replaces` names the old part. It has no fitment rows of its own: it fits wherever the part it replaces fits.

**Prices are in euros**, stored as a number rounded to cents. The currency is on every part, so a second currency would be a data change, not a code change.

## One analysed value

`analyse(dataset)` returns `{ dataset, issues, issuesById, issuesByModel, issuesByPlace, index }`: the data, its issues in queue order, the issues indexed by id, by model record and by (model, position), and the lookup maps (including rows by id). The resolver reads issues through these indexes, so an answer never scans the whole issue list. The resolver, the fix applier and `fixOptions` all take this value, so answers can never be computed against stale issues. The server caches one analysed value per canonical sandbox cookie value.

## Fit answers

`resolveFit(analysed, modelId, serial)` answers every part fitted to the machine, including the parts on an unresolved duplicate record of it. There is one answer per position and part (`answerKey`: `fk001|pt00002`), so a part used on both sides is answered twice and counted twice. Answers are sorted by position, then part, and carry `positionId`, `positionName` and their evidence: the rows considered (with their serial ranges), the replacement chain, a confirmed no-part or interchangeable record, and the issue id behind an Unknown.

| Status   | Reason              | When                                                                                     |
| -------- | ------------------- | ---------------------------------------------------------------------------------------- |
| Fits     | `in-range`          | A row covers the serial, and the part is not replaced                                    |
| Fits     | `interchangeable`   | Two parts overlap there and a steward confirmed both fit                                 |
| Replaced | `superseded`        | A row covers the serial, and the replacement chain is valid                              |
| Unknown  | `conflict`          | The serial is inside an overlap that involves this part                                  |
| Unknown  | `broken-chain`      | A row covers the serial, but the replacement chain is broken or ends in another position |
| Unknown  | `gap`               | The serial is in a gap and this part's range touches it (the part just before or after)  |
| Unknown  | `duplicate-model`   | Only the machine's other, unresolved record covers the serial for this part              |
| No fit   | `no-part-confirmed` | No row covers the serial, and a steward confirmed no part exists there                   |
| No fit   | `out-of-range`      | No row covers the serial (including parts further from a gap than its edges)             |

**A gap makes only its edge parts Unknown.** In a position with parts A (to 19999), B (20000 to 29999) and C (from 32000), at 31000 B and C are Unknown (the gap could belong to either) while A is a plain No fit. A gap with no part next to it, such as a required position with no rows at all, still gets an answer: one position-level Unknown with `partId: null` and a sentence such as "Nothing is recorded for BFB-30000 to BFB-31999 in this position."

The part page (`resolvePart`) answers for the position it was opened from, or, when the URL names none or one the part is not used in, for the position with the least certain answer: Unknown first, then Replaced, Fits and No fit, so a doubt in one position never hides behind another's answer. Equal answers go to the first position. It adds two cases: a replacement part takes its answer from the part it replaces (`fits` / `replacement` for the final part; when several fitted parts lead to it, Replaced wins over Unknown, Unknown over No fit), and a part with no fitment on the machine is No fit / `no-fitment`. `sourcePartId` names the older part whose serials a replacement takes over. It also returns the timeline of the position: every range, overlap, gap, confirmed no-part span and interchangeable span.

Serials are typed as `BFB-31000`, `bfb31000`, `BFB 31000` or `31000`. Another prefix, a bad format and a serial outside the production span are input errors with a plain message, never answers. The resolvers take a number and accept only whole numbers: `19999.5`, `NaN`, `Infinity` or a string is `bad-format`.

Unknown is never turned into Fits or No fit. Only a fix changes it.

## Issues

Issues are found from the data alone. A model and its unresolved duplicate are checked as one machine.

| Kind              | What is wrong                                                                                  | Fixes                                                                                 |
| ----------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `overlap`         | Two different parts claim one position for the same serials                                    | `set-break` (one range ends where the other starts) or `interchangeable` (both fit)   |
| `gap`             | A required position has no part for some serials                                               | `extend` a neighbouring range over the gap, or `confirm-no-part`                      |
| `broken-chain`    | A replacement is missing from the catalogue, the chain loops, or the final part sits elsewhere | `replace` the broken link with an existing part of the same component, or `unlink` it |
| `duplicate-model` | One machine exists as two records (`Halden 35` and `Halden35`), fitment split between them     | `merge` (keep one id, move fitment, keep the old id as an alias) or `distinct`        |

A broken chain has one of three causes: `missing-target` (the link points to a part that is not in the catalogue; `missingPartId` names it), `loop`, or `final-does-not-fit` (the chain is valid but its final part is recorded on the machine for a different position). Summaries use part numbers, never internal ids.

**Issue ids come from content**, not from a counter, so a staged fix still finds its issue after other fixes change the data. A machine is named by the smallest id among its records and aliases, so ids survive a merge whichever record is kept.

- overlap: `ov.<machine>.<position>.<earlier row>.<later row>`
- gap: `gap.<machine>.<position>.<from>-<to>`
- broken chain: `bc.<part whose link is broken>`. For a loop, that is the link pointing to the loop's smallest part id, so every part in or leading into the loop shares one issue.
- duplicate: `dup.<first record>.<second record>`

**Impact is the number of Unknown answers the issue causes**, counted per (machine, position, part): an overlap makes its 2 parts Unknown; a gap its edge parts (at least 1); a broken chain every place of every fitted part whose chain runs into the bad link, on every machine it fits; a duplicate every part that only the other record covers for some serials. The desk queue sorts by impact (largest first), then machine id, then issue id, and a test pins that order. Duplicates rank first (hundreds of answers each, which is honest: anyone who picks the wrong record sees mostly Unknown), then broken chains that reach several machines, then the demo gaps.

Marking a duplicate as `distinct` makes each record stand alone, so the positions whose fitment sat on the other record become gaps, and their answers become position-level Unknowns. That is the true state of the data if they really are two machines.

## Fixes

`applyFixes(analysed, fixes)` applies fixes in order and returns a new analysed value; the base is never changed. Each fix is checked against the data as it stands after the fixes before it. A bad fix stops the run and returns a typed error, the index of the fix and the analysed value after the valid fixes before it, so the server can serve that prefix:

| Code                  | When                                                                                          |
| --------------------- | --------------------------------------------------------------------------------------------- |
| `issue-not-found`     | The issue no longer exists (fixed already, or the data changed)                               |
| `wrong-fix-kind`      | e.g. `extend` on an overlap: "This fix does not apply to an overlap."                         |
| `serial-outside-span` | A `set-break` serial that would leave one range empty                                         |
| `contained-range`     | A `set-break` where one range sits inside the other; mark the parts interchangeable instead   |
| `row-not-adjacent`    | An `extend` row that does not touch the gap                                                   |
| `part-not-found`      | A `replace` target that does not exist, or is the broken part itself                          |
| `wrong-replacement`   | A `replace` target of another component, with fitment of its own, or already replacing a part |
| `chain-still-broken`  | A `replace` that leaves the chain broken                                                      |
| `model-not-in-issue`  | A `merge` that keeps a record outside the issue                                               |

`fixOptions(analysed, issueId)` gives the desk what it needs for one issue: a title, labels (machine names, position, part numbers, serials such as "BFB-30000 to BFB-31999"), a sample machine and serial, and per kind the set-break limits (the lowest and highest break serial and the part on each side, or none when one range is contained), the rows to extend and on which side, up to 5 replacement candidates (a part that says it replaces the broken one first, then unused parts of the same component, equal specs first; `differs` lists specs that are not the old part's) with the bad link, the fitted part and the route from it to the bad end or round the loop, or the duplicate records with their row counts, the record to keep, the positions where they differ and how many problems `distinct` would open.

The desk preselects a fix only where the records support one (`suggestedKey` in `src/features/desk/choices.ts`): a part made to replace the broken one, the record with more ranges, or the only choice there is. A gap between two parts and an overlap start with nothing picked, because the records do not say which part is right. For many overlaps at once the desk offers two rules instead of a serial: the later part takes the shared serials (the break is at the first shared serial), or the earlier part keeps them (just after the last).

On success `applyFixes` also returns the **outcome** of the whole list compared with the base, so the same call saves a list and previews it (a dry run of the staged list, preview fix included):

- `resolvedIssueIds` and `createdIssueIds`: base issues the list closes, and issues it opens (e.g. gaps after `distinct`).
- `samples`: for each fixed issue's sample machine and serial (taken when the fix was applied, duplicates dropped), the net answer changes from the base to the final data. `changed` lists status changes (part or position id, before and after status), which is what "N answers changed for <machine> at <serial>" counts; `appeared` and `disappeared` count answers only one side has (a merged record's parts, a new position-level gap); `before` and `after` are the counts by status.

The outcome holds ids and counts only, not answers: the three demo extends give one sample with 6 changes, a few hundred bytes of JSON.

For the sandbox cookie, `encodeFixes` writes each fix as `code~issueId~value` and joins fixes with `!`. Ids use `[a-z0-9.-]`, so every character is one that `encodeURIComponent` (Express's default cookie encoder) leaves as it is: the text does not grow on the wire and is safe in a URL. The suggested fixes for all 24 planted issues encode to about 840 bytes. Ids are at most 48 characters and a sandbox holds at most 30 fixes, so the longest valid list is under 3,000 bytes. `decodeFixes` rejects text over 3,500 characters before splitting it, then validates with Zod and returns `null` for anything malformed. It checks syntax only: a fix whose issue no longer exists decodes fine and fails in `applyFixes` with `issue-not-found`.

The encoding is canonical: serials have no leading zeros and nothing else can vary, so `encodeFixes(decodeFixes(text))` is `text` for every text that decodes. So text that decodes can be used as a cache key as it is. Pass `encodeFixes` only fixes that passed `FixSchema`: its output goes into a cookie as it is.

**`DATASET_VERSION`** (in `src/core/version.ts`, now 2) names the generated data a fix list was made against; it is in the cookie name and in the desk's stored drafts. Row and part ids are generation counters, so a change to the generator renumbers them. Bump it whenever the dataset fingerprint in `generate.test.ts`, the issue-id format or the fix encoding changes; the fingerprint test fails until the new values are recorded under the new version.

## Planted problems

24 problems are planted into the clean data and exported as ground truth (`plantedIssues`); the tests check, on four seeds, that the detector finds exactly these, and that the clean data has none.

- 8 gaps (3 of them the demo), at the start, middle and end of spans
- 7 overlaps
- 6 broken chains: 3 missing targets (each leaves an orphan part whose text says what it replaces, so the desk can suggest it) and 3 loops. None touches the demo machine.
- 3 duplicate models: Querrin `Halden 35` / `Halden35`, Querrin `Tarn 10` / `TARN-10`, Kestrom `Dig 35` / `DIG35`

They sit on models across all four families.

## The demo issue

Use **Brannvik Varde 25, serial `BFB-31000`** (`?model=bv-varde25&serial=31000`).

On this forklift the front brake pads (left and right, `fk001`, `fk002`) and the front left brake disc (`fk003`) change part at serials 20000 and 30000. The third part of each was recorded only from 32000, so serials 30000 to 31999 have no part: three gap issues, `gap.bv-varde25.fk001.30000-31999`, `fk002` and `fk003`, each with impact 2. They are the top 3 of the gap queue (`/desk?kind=gap`) and ranks 5 to 7 of the full queue.

At serial 31000 the machine has 274 answers covering 232 parts: 184 Fits, 10 Replaced, 74 No fit and 6 Unknown. The six are the parts just before and after each gap: `SF-BRK-00002` and `SF-BRK-00003` for the left pad and again for the right pad, and `SF-BRK-00007` and `SF-BRK-00008` for the disc. Every other answer is Fits, Replaced or No fit. The demo flow goes from an Unknown answer to `/desk?issue=<id>`. The records do not say whether the earlier or the later part is right, so the demo supposes that the maker's parts book shows the later ones from 30000. Extending each later range back to 30000 (rows `r00281`, `r00284` and `r00287`) changes those 6 answers into 3 Fits and 3 No fit, and Unknown drops to 0 (187 Fits, 10 Replaced, 77 No fit). The toast says "6 answers changed for Brannvik Varde 25 at BFB-31000." At serial 29000 nothing on the machine is Unknown, which shows the answer depends on the serial.
