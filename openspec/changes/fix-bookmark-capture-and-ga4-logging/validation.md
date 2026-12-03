# Validation

Date: 2026-12-03

## Requested outcomes

- Bookmark capture fixes for X, Weixin, Zhihu, and YouTube are implemented and exercised beyond mocked orchestration.
- GA4 delivery failures use log-level output, retain sanitized error detail, detect non-2xx responses, and do not fail the originating request.
- No production data, deployment, or production request replay is performed.

## Automated verification

| Check | Result |
| --- | --- |
| `pnpm api -- test` | 292 files passed, 21 skipped; 4712 tests passed, 171 skipped |
| `pnpm api -- typecheck` | Passed after `pnpm api -- gen:all` restored branch schema artifacts |
| `pnpm api -- lint` | 0 errors; 317 pre-existing warnings |
| `pnpm api -- test test/script/layerArchitecture.test.ts` | Included in the 369-test affected suite; passed |
| `pnpm api -- build` | All Worker dry-run bundles completed |
| Focused X suite | 48 passed |
| Focused Zhihu suites | 51 passed, including Workerd |
| Focused Weixin/crawl suites | 161 passed |
| Focused YouTube validation/diagnostics | 8 passed after adding `/add_url` coverage |
| Focused GA4 telemetry | 58 passed |
| `pnpm api -- test:http` | Passed with real local Worker, PostgreSQL, D1, R2, and logs databases |
| This change's `openspec validate --strict` | Passed |
| Repository-wide `openspec validate --all --strict` | This change passed; 4 unrelated historical no-delta changes still fail: `add-email-otp-auth`, `login-startup-performance`, `polish-web-sign-in-methods`, `refine-email-login-flow` |

The full API suite was run before the final log-only change that removed URL query/title from the add-start log. The focused diagnostics, YouTube, and `test:http` suites were run again after that change.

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

### GA4 actual network failure path

An isolated `tsx` invocation executed `GA4AnalyticsClient` against a real local closed TCP port. It confirmed:

- Network failure logged through `console.log`.
- Error detail retained in sanitized form.
- `api_secret`, private URL text, and host endpoint absent from the log.
- `trackEvent` completed without throwing to the caller.

The 400/429/500 and redirect branches are covered by the focused test suite. A local HTTP listener needed to produce a live 500/redirect response could not start in this environment (`listen` callback did not complete), so a live status-code check was not obtained. This is a declared agent-verification gap; the HTTP-status behavior is still exercised by the focused tests.

### Workerd

The Zhihu runtime test builds and executes the real Worker code in Miniflare/Workerd with an isolated provider fixture. The new direct-answer scenario verified:

- answer-detail failure is followed by the parent-question answer-list request;
- the requested answer is selected by ID;
- reader body and source URL are persisted;
- successful requests are not replayed on read.

## Substituted dependencies and limits

- External X, Weixin, and Zhihu provider transports were substituted by local fixtures in Workerd/tests. Their real production APIs were not replayed, to avoid production-side effects and third-party charges. The implemented code paths, retries, response parsing, persistence, and failure boundaries were executed.
- GA4 HTTP status responses were substituted in tests; the actual network failure path was executed against a real local socket.
- The local HTTP smoke uses isolated local services, not production.
- No visible UI or Extension change was introduced, so no UI hands-on acceptance or Extension version increment was applicable.

## Local pre-push review

- **Bugs:** Found that the initial YouTube guard covered only `/add`; `/add_url` could still create invalid watch bookmarks. Added the shared guard to both save entries, unit coverage, and real HTTP smoke coverage. Rechecked after the fix.
- **Security:** Reviewed all new log paths. Add failures expose only route/method/error category; add-start logs expose only host/path; GA4 redacts URLs and secret parameters; provider diagnostics expose names only. No dependency or credential change was introduced.
- **Compliance:** Proposal, delta specs, design, tasks, and implementation match. No migration or production operation was introduced. The only unresolved evidence gap is live third-party X/Weixin/Zhihu provider transport; this is declared above.

No Important finding remains in the implemented change.

## Package versions

No Extension runtime code or package output changed, so no Extension version increment is required. API changes do not use package-version increments under `docs/release/VERSIONING.md`.
