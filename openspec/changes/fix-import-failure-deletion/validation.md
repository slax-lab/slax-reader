# Validation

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
