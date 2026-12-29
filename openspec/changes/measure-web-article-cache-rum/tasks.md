# Tasks

## 1. Document classification and measurement

- [x] 1.1 Record the enum on eligible document responses and verify store, hit, rejected, bypass, failed access, restart and absent platform Ray cases. Verify an entry served from Cache API always gets its fresh label and the token does not change access or cache headers.
- [x] 1.2 Implement same-navigation TTFB and finalized LCP measurement. Exercise text, matching and missing image resources, background navigation, soft navigation, and back-forward cache cases.
- [x] 1.3 Exercise cold/store and hit loads for the same public fixture in a running browser. Confirm the marker matches server behavior and no extra document fetch is made.

## 2. Intake and analysis

- [x] 2.1 Add scoped credential-free ingestion and validate small records, schema versions, enum values and timing bounds. Verify bad input is rejected and the structured log has no URL, Ray or identity fields.
- [x] 2.2 Deliver observations asynchronously and verify one final event on supported article navigations. Verify intake failure, duplicate lifecycle callbacks and unavailable phase data do not alter article rendering or populate a false sample.
- [x] 2.3 Add a repeatable cache cohort aggregation with a synthetic fixture that verifies TTFB/LCP means and percentiles, incomplete-phase denominators, slow rate, slow-population contribution, and unknown handling.

## 3. Verification and production readout

- [x] 3.1 Run targeted Web and API tests, type checks, the browser smoke and strict OpenSpec validation. Record cold/hit, revocation, lifecycle and intake evidence in the change verification record.
- [ ] 3.2 Verify receiver and browser records on the deployed build. Check effective coverage and sampling against the existing analytics scope, and save aggregates before retention expiry.
- [ ] 3.3 Publish a first production cohort comparison and a seven-day follow-up if coverage allows. State matched dimensions, indicate sparse cohorts or missing phases and rank document, render and resource work by contribution to slow observations.
