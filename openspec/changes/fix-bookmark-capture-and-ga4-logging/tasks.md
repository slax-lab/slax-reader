# Tasks

## 1. X and Weixin capture reliability

- [x] 1.1 Add the empty-initial-tweet embed/API fallback and regression tests proving recovery, exhaustion, status-ID preservation, and unchanged transport-error behavior; run the focused X capture tests.
- [x] 1.2 Preserve sanitized Weixin provider failure categories and test exhausted fallbacks and business-terminal behavior without exposing provider payloads; run the focused Weixin/crawl tests.

## 2. YouTube input and save diagnostics

- [x] 2.1 Add pre-write API validation for YouTube watch URLs without valid video IDs on `/add` and `/add_url`, and tests proving existing parameter errors with no bookmark or relation writes; run the focused API save tests.
- [x] 2.2 Add sanitized `/add` and `/add_url` rejection diagnostics and tests proving useful exception categories without URLs, queries, article content, or credentials; run the focused controller tests.
- [x] 2.3 Strip URL queries from pre-workflow failure alerts, stop alerting on parameter-validation rejections, and fix the `/add_url` validation test to stub the repository actually used; add alert regression tests and rerun the save flow suites.

## 3. GA4 delivery logging

- [x] 3.1 Check GA4 HTTP response status, use `console.log` for HTTP and thrown failures, and include bounded sanitized error details; add tests for 400/429/500, redirect/network errors, secret redaction, and unchanged caller completion, then run the external telemetry tests.

## 4. Verification and delivery

- [x] 4.1 Run the affected API focused suites, typecheck, lint, architecture checks, and production-equivalent local builds; resolve every regression introduced by this change.
- [x] 4.2 Exercise the new save, fallback, validation, and GA4 log behavior in running local environments, using real local stores and substituted external providers where necessary; record results and any live-provider gaps in `validation.md` without replaying production requests.
- [x] 4.3 Run `openspec validate --all --strict` and all three local pre-push review passes, resolve Important findings, and record the evidence required by `docs/DEFINITION-OF-DONE.md`.
- [x] 4.4 Commit only this backend change and open the `feat/error-fix-1203` task PR to `dev` with `OpenSpec: fix-bookmark-capture-and-ga4-logging` and a complete Test plan.
