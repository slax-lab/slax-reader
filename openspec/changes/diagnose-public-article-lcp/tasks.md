# Tasks

## 1. Establish comparable inputs

- [x] 1.1 Record the lab revision containing #846, the observed production versions, cache state, fixture identities and measurement settings in validation.md. Separate build and field results explicitly.

## 2. Trace the reader locally

- [x] 2.1 Capture the four mobile traces in design A. Provide a per-page timeline identifying the final LCP element and which startup, decode or layout work preceded it.
- [x] 2.2 For a repeatable blocking task, run the paired local comparison in design A, report functional checks and discard experimental edits. If no task qualifies, record the negative finding and the next trace question.

## 3. Measure image delivery

- [x] 3.1 Record the four image controls in design B with discovery, priority, response wait, transfer and paint timing. Identify missing or changed LCP candidates explicitly.
- [x] 3.2 Add failing cases in imageProxy.test.ts for each supplier, skipped phases, below and at 500 ms, missing or invalid platform Ray, private fields, nested signatures, RSS, Range, non-images and unsuccessful responses. Verify the failure is the missing diagnostic.
- [x] 3.3 Instrument existing operations in imageProxy.ts. Verify that eligible requests emit one bounded summary, excluded requests emit none and the tests preserve status, headers, bytes and I/O counts.
- [x] 3.4 Exercise imageProxy.runtime.test.ts in workerd with a real R2 fill and cache reuse. Include controlled slow responses and check event order, returned bytes, unchanged cache keys and no extra stream consumption. Record any substituted upstream dependency.
- [x] 3.5 Compare the diagnostic with a controlled image response by its own Ray where a running preview exposes logs. Record event volume and coverage limits or declare the missing deployment evidence and the staging check to perform before rollout.

## 4. Correlate document requests

- [x] 4.1 Verify existing log visibility with controlled cold and warm articles. Record one joined HTTP, Pages, Edge and Core timeline for each available cache path and flag missing records.
- [x] 4.2 Capture a bounded natural mobile window. Report complete slow hit and miss examples separately from probes, counts of unmatched requests and remaining gaps. Explicitly mark any missing comparison inconclusive.

## 5. Verify and decide

- [x] 5.1 Run the API image proxy unit and runtime suites, pnpm api -- test test/script/layerArchitecture.test.ts, API typecheck, changed-file lint and pnpm exec openspec validate --all --strict. Record results and resolve new failures.
- [x] 5.2 Write the decision for each route in validation.md with evidence, limitations, rollback and the post-release measurement window. Keep subsequent optimization work separate. Verify the record against REVIEW.md and docs/DEFINITION-OF-DONE.md before proposing delivery.
