# Validation

## Automated checks

Run in `apps/api`:

- `pnpm exec vitest run --config vitest.config.ts test/domain/addUrlBookmarkTags.test.ts` — 8 passed. Covers: new URL save with tags (zhihu reproduction link), existing Reader bookmark link (`already_saved`, `created`, callback `fork`), normalization/dedupe, empty/missing tags, tag-write failure isolation, import `auto` source.
- `pnpm exec vitest run --config vitest.config.ts test/domain/addUrlBookmarkTags.test.ts test/domain/bookmarkFork.test.ts test/domain/privateBookmarkSave.test.ts` — 3 files, 100 passed.
- `pnpm exec vitest run --config vitest.config.ts test/flow/addUrl test/domain` — 111 files, 2227 passed.
- `pnpm exec tsc --project tsconfig.json --noEmit` — passed.

## Running-environment verification (CLI against fixed code)

A local HTTP harness loaded the fixed `BookmarkService` from `apps/api/src/domain/bookmark.ts` (storage layer replaced by an in-memory fake; no production database or network). An isolated `HOME` ran the real `reader-cli` 1.0.0 with `--api-base http://127.0.0.1:18999`, so the user's own CLI login and library were untouched.

| Path | Command | Result |
| --- | --- | --- |
| New bookmark | `reader-cli add "https://www.zhihu.com/question/2115833257485001571/answer/2116445970800063621" --tags "穿搭,clitest" --json` | `ok: true`, `tags: ["穿搭","clitest"]`; server log shows `createUrlBookmark` (bookmarkId 901) |
| New bookmark read-back | `reader-cli get ebcaeed7-b6d3-41d7-9da9-f4f3ee4c4f6c --json` | `tags: ['穿搭', 'clitest']`, `status: pending` |
| Existing Reader bookmark | `reader-cli add "https://r.slax.com/b/b8c7f69d-b0af-4c72-a915-86d2cabf35da" --tags "更新标签" --json` | `ok: true`, `tags: ["更新标签"]`; server log shows `forkService.admit` → `disposition: already_saved`, `bookmark_id: 888` |
| Existing Reader bookmark read-back | `reader-cli get b8c7f69d-b0af-4c72-a915-86d2cabf35da --json` | `tags: ['更新标签']`, `status: success` |

## Not verified

- End-to-end on a real deployed Worker + PostgreSQL environment: the fix is local only and has not been deployed; the harness substitutes the persistence layer. Task 3.2 tracks post-deployment acceptance.
- Full `pnpm api -- test:http` HTTP smoke: requires a running Docker daemon and cached `postgres:17-alpine`, which was not available locally.
