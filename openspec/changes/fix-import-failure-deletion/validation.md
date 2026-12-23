# Validation

## Concurrency review follow-up (2026-12-23)

Ran both PostgreSQL suites against a fresh migrated PostgreSQL 17 instance with `FORK_TEST_DATABASE_URL` set. All 55 fork tests and 10 import cleanup tests passed, including the empty batch case. Both updated races observed the cleanup query waiting for a lock: a concurrently committed translation was removed with its save, while a re-bound save survived and cleanup returned no deleted IDs. Together with the mirror, import metadata and architecture suites, 115 tests passed with none skipped. API type checking passed and regeneration left no tracked changes.

## Failure list review follow-up (2026-12-23)

Applied all 64 migrations to disposable PostgreSQL 17.6. All five new regression tests failed against the list query at `674d26e2` while all four original deletion tests passed. After the change, all 59 tests across the four focused suites passed, including nine PostgreSQL cases.

- Called the list, delete-all and list HTTP handlers in sequence for a mixed task. Only the still-failed save appeared initially and the final list was empty.
- A recovered save disappeared before cleanup and remained absent afterwards. Its library relation survived and search received no deletion for it.
- Clearing one task removed the shared save from both lists. Clearing the second task did not repeat the search deletion or erase its historical row. Another account's save alone did not qualify a bookmark.
- Twenty stale rows could not hide a later failure. Interleaved missing saves, recovered bookmarks, pending imports and duplicate rows did not displace distinct failures across pages.
- `EXPLAIN ANALYZE` on 20,000 synthetic saves used the task and saved-bookmark indexes and a sequential scan of raw bookmarks (two thirds failed). The first 20 results took 3.42 ms locally; this is not a production benchmark.

API generation produced no tracked drift. Type checking, architecture tests, strict OpenSpec validation (214 items) and whitespace checks passed. Repository ESLint reported two existing `any` warnings and no errors; the test file is outside its configuration. The handlers used a fixture account context and mock search adapter. No browser, production database or live search service was exercised.

## Isolated PostgreSQL

On 2026-12-18, rebased the fix onto `dev` at `c275d22f` and applied all 61 PostgreSQL migrations to a new disposable PostgreSQL 17.12 database. The regression calls the actual import-failure HTTP handler and service against the PostgreSQL repository. The signed-in user context and search adapter are fixtures.

| Case | Observed result |
| --- | --- |
| Delete all failures from a mixed import | The endpoint returned success. It removed one still-failed library relation and its failed import row. Both successful saves, the recovered save, the pending import, the other task's failed save, and the other account's failed save remained. The search adapter received only the removed bookmark. |
| Select a successful item together with a failed item | Validation rejected the request and preserved both bookmarks and their search entries. |
| Recover after candidate selection | The write-time check preserved the recovered bookmark. |
| Publish a successful retry while cleanup is waiting | The initial query reproduced PostgreSQL deadlock `40P01` against the bookmark metadata trigger. The revised lock order lets publication finish and keeps the recovered bookmark. |

## Automated checks

- The four focused API suites passed all 54 tests, including the four live PostgreSQL cases, search mirror behavior, import metadata, and layer architecture.
- API type checking, scoped ESLint, and strict OpenSpec validation for all 204 items passed. The whitespace check passed.
- API generation completed without changing tracked artifacts.

The test exercised the deletion path against an isolated database. Production search and the production library were outside this run.
