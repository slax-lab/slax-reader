# Validation

Date: 2026-12-03

## Requested outcomes

- Bookmark capture fixes for X, Weixin, and YouTube are implemented and exercised beyond mocked orchestration.
- GA4 delivery failures use log-level output, retain sanitized error detail, detect non-2xx responses, and do not fail the originating request.
- No production data, deployment, or production request replay is performed.

## Automated verification

| Check | Result |
| --- | --- |
| `pnpm api -- test` | 292 files passed, 21 skipped; 4713 tests passed, 171 skipped |
| `pnpm api -- typecheck` | Passed after `pnpm api -- gen:all` restored branch schema artifacts |
| `pnpm api -- lint` | 0 errors; 317 pre-existing warnings |
| `pnpm api -- test test/script/layerArchitecture.test.ts` | 45 passed |
| `pnpm api -- build` | All Worker dry-run bundles completed |
| Focused add/addUrl flow suites | 433 passed, including the new alert privacy cases |
| Focused X suite | 48 passed |
| Focused Weixin/crawl suites | 161 passed |
| Focused YouTube validation/diagnostics | 8 passed after adding `/add_url` coverage |
| Focused GA4 telemetry | 58 passed |
| `pnpm api -- test:http` | Passed with real local Worker, PostgreSQL, D1, R2, and logs databases |
| This change's `openspec validate --strict` | Passed |
| Repository-wide `openspec validate --all --strict` | 214 passed, 0 failed |

All results in this record were rerun after the review-driven alert hardening (sanitized alert URLs, no alerts for parameter rejections, corrected `/add_url` repository stub). `pnpm api -- gen:all` completed after `pnpm api -- config:init` initialized the local example configuration and produced no generated drift.

## Running-environment evidence

### Real local HTTP Worker

`pnpm api -- test:http` started the isolated local Worker and databases. The added request sent:

`POST /v1/bookmark/add` with `https://www.youtube.com/watch?v=short&token=smoke-private`.

Observed evidence:

- `/v1/bookmark/add` response: HTTP 400, code 400, `ERROR_PARAM`.
- `/v1/bookmark/add_url` response: HTTP 400, code 400, `ERROR_PARAM`.
- PostgreSQL `sr_bookmark` rows for the invalid watch target: 0.
- PostgreSQL `sr_user_bookmark` relations for that target: 0.
- Worker logs contained safe rejection entries for both `/v1/bookmark/add` and `/v1/bookmark/add_url`.
- Worker log did not contain `smoke-private`.
- Existing valid bookmark add/list/delete continued to pass in the same run.

### Pre-workflow alert privacy

Orchestrator-level tests execute the real `BookmarkAddOrchestrator` catch paths with a mocked alert boundary:

- `/add` and `/add_url` system failures still push `pre_workflow.invalid_input`, but the alert URL is reduced to origin plus pathname; `?token=private` never reaches the alert payload.
- Parameter-validation rejections (`ERROR_PARAM`) rethrow to the caller without scheduling any alert on either route.
- The short-link resolution alert uses the same sanitized URL form.

The Feishu push itself was not executed against the real channel; the alert content is asserted at the `pushBookmarkFailureAlert` boundary. This is a declared agent-verification gap.

### GA4 actual network failure path

An isolated `tsx` invocation executed `GA4AnalyticsClient` against a real local closed TCP port. It confirmed:

- Network failure logged through `console.log`.
- Error detail retained in sanitized form.
- `api_secret`, private URL text, and host endpoint absent from the log.
- `trackEvent` completed without throwing to the caller.

The 400/429/500 and redirect branches are covered by the focused test suite. A local HTTP listener needed to produce a live 500/redirect response could not start in this environment (`listen` callback did not complete), so a live status-code check was not obtained. This is a declared agent-verification gap; the HTTP-status behavior is still exercised by the focused tests.

## Substituted dependencies and limits

- External X and Weixin provider transports were substituted by local fixtures in tests. Their real production APIs were not replayed, to avoid production-side effects and third-party charges. The implemented code paths, retries, response parsing, persistence, and failure boundaries were executed.
- GA4 HTTP status responses were substituted in tests; the actual network failure path was executed against a real local socket.
- The local HTTP smoke uses isolated local services, not production.
- No visible UI or Extension change was introduced, so no UI hands-on acceptance or Extension version increment was applicable.

## Local pre-push review

- **Bugs:** Found that the initial YouTube guard covered only `/add`; `/add_url` could still create invalid watch bookmarks. Added the shared guard to both save entries, unit coverage, and real HTTP smoke coverage. Rechecked after the fix. In the follow-up pass, fixed the `/add_url` validation test to stub `bookmarkRepo` (the repository `createUrlBookmark` actually reads) instead of the unused `bookmarkData`, so the no-write assertion can really fail.
- **Security:** Reviewed all new log paths. Add failures expose only route/method/error category; add-start logs expose only host/path; GA4 redacts URLs and secret parameters; provider diagnostics expose names only. The follow-up pass found that pre-workflow failure alerts forwarded the full `target_url` (including query secrets) to Feishu and fired on user-input rejections; alerts now carry origin plus pathname only and `ERROR_PARAM` no longer alerts. No dependency or credential change was introduced.
- **Compliance:** Proposal, delta specs, design, tasks, and implementation match. No migration or production operation was introduced. The only unresolved evidence gap is live third-party X/Weixin provider transport; this is declared above.

No Important finding remains in the implemented change.

## Package versions

No Extension runtime code or package output changed, so no Extension version increment is required. API changes do not use package-version increments under `docs/release/VERSIONING.md`.
