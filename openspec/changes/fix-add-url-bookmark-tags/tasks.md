# Tasks

## 1. Fix

- [x] 1.1 Add private `attachUserTags(ctx, bmId, rawTags, createSource)` to `BookmarkService` in `apps/api/src/domain/bookmark.ts`: normalize/dedupe tag names, write user tags (`source = 'user'`), revive hidden words, touch `last_used_at`, swallow and log errors.
- [x] 1.2 Call `attachUserTags(..., 'mine')` in `createUrlBookmark()` after bookmark creation and admission, covering queued, cached-success and shortcut results.
- [x] 1.3 Call `attachUserTags(..., 'mine')` in the Reader-link branch of `addUrlBookmark()` for the resolved `bookmark_id` (`admit` and callback `fork`, including `already_saved`).
- [x] 1.4 Reuse the helper in both `addUrlBookmarkItem()` branches with `createSource = 'auto'`; imported tag names are normalized/deduped like every other path, while new words stay `auto`.
- [x] 1.5 Route `addBookmark()` / `createInlineBookmark()` through the helper with `createSource = 'mine'` so saved tags are handled consistently across entry points.
- [x] 1.6 Log dropped invalid tag entries (non-strings and names that normalize to empty) with counts only, without logging raw tag values.

## 2. Tests

- [x] 2.1 Add `apps/api/test/domain/addUrlBookmarkTags.test.ts` covering: new URL save with tags, existing Reader bookmark link (`already_saved`, `created`, `updated`, callback `fork`), normalization/dedupe, empty/missing tags, tag-write failure isolation, dropped-invalid-tag logging, import `auto` source (both import branches), and the `addBookmark()` tag field. Use the real reproduction links from the issue report.
- [x] 2.2 Run `test/domain/addUrlBookmarkTags.test.ts`, `test/domain/bookmarkFork.test.ts`, `test/domain/privateBookmarkSave.test.ts`.
- [x] 2.3 Run `test/flow/addUrl` + `test/domain` regression and `tsc --noEmit`.

## 3. Verification and acceptance

- [x] 3.1 Exercise the real `reader-cli add --tags` / `reader-cli get` against a local HTTP harness that loads the fixed `BookmarkService` code for both reproduction links (new save and existing Reader bookmark) and record results in `validation.md`.
- [ ] 3.2 Verify on a deployed API after release: run `reader-cli add ... --tags` for both reproduction links against the production endpoint and confirm metadata `tags` is non-empty (blocked until deployment).
