## 1. Safe import failure cleanup

- [x] Scope failed-import selection and deletion to eligible rows.
- [x] Update the search mirror from committed deletions.

## 2. Verification

- [x] Verify mixed import tasks and recovered bookmarks in isolated PostgreSQL.
- [x] Run the targeted tests, API layer checks, and OpenSpec validation.

## 3. Failure list review follow-up

- [x] Reproduce recovered saves, shared saves, account isolation and pagination with PostgreSQL regression tests.
- [x] Filter and deduplicate actionable saves before pagination without changing deletion behavior.
- [x] Verify the query plan, rerun focused checks and record the results.
