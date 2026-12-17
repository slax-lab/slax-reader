# Validation

## Automated checks (2026-12-16)

- `npx vitest run tests/unit/utils/continueReading.spec.ts` in `apps/web`: 5 passed. Covers percent bounds, the 14-day window and its edge, dismissal and re-qualification, ordering, the limit of three, title and site fallbacks, and SQLite-style timestamps.
- `pnpm typecheck` in `apps/web`: passed.
- `eslint` on every changed and added Web file: passed.
- Full `apps/web` Vitest suite: 492 failed, 3203 passed, 3 skipped, identical to the same suite on the unmodified base (`580acda4`) in this environment, so the failures are pre-existing and not caused by this change. The `BookmarksPage.vue` integration spec fails identically (77 of 77) with and without the change.
- `openspec validate --all --strict`: 193 passed.

## Running-environment verification (2026-12-16)

Environment: worktree `pnpm api -- dev` (local Workers on :8787, local PowerSync and PostgreSQL) and `pnpm web -- dev` on :3000, with a worktree-only `deploy/local/.env.web.dev` pointing `DWEB_API_BASE_URL` at the local API. Account: `continue-reading@internal.invalid` via the internal email-code login. Driven by headless Chromium (Playwright) against real saved articles.

| Scenario | Result |
| --- | --- |
| Five bookmarks read to 20%, 30%, 50%, 60%, 100% | 100% excluded; the three most recently read of the other four shown, most recent first |
| Card content | Title, site (`paulgraham.com` derived from host when no site name), progress bar, `读到 N% · 今天 HH:mm` |
| Remove | Card leaves, next candidate fills, bookmark stays in the Inbox |
| Removed bookmark read further | Reappears in the strip |
| Archive | Card leaves, next candidate fills, bookmark leaves the Inbox, `内容已归档` notice |
| Delete | Card leaves, next candidate fills, bookmark leaves the Inbox and stays gone after reload, `已放入回收站` notice |
| Keyboard | Tab reaches More, Enter opens the menu with focus on the first item, ArrowDown moves, Escape closes and returns focus to More |
| Search active | Strip not rendered |
| Source filter (site chip) | Strip not rendered |
| Archive view | Strip not rendered |
| Themes and widths | Light, dark, e-ink at 1280px, 768px, 375px rendered with tokens; at 375px the list scrolls horizontally (scrollWidth 859 > clientWidth 375) |

Fixes found during verification: cards now open in a new tab like Inbox rows. An Undo for Delete could not work because trashed rows leave the synced dataset; Undo was then dropped for all actions by the change requester (see proposal).

Declared gaps:

- Switching a subscribed-collection avatar: the test account has no subscriptions. The strip is mounted outside the collection-dependent branch and its query does not read the selected collection; to be confirmed during hands-on acceptance.
- The 14-day window and SQLite timestamp parsing are covered by unit tests only.
- Observed separately, not part of this change: `POST /v1/bookmark/trash_revert` rejects a UUID `bookmark_id` (Prisma expects an integer), so Trash restore may be broken in local-first mode.

## Hands-on acceptance

Accepted by the change requester (product owner) on 2026-12-16 at about 16:35 Asia/Shanghai, in Chrome against the same local environment, signed in as `continue-reading@internal.invalid`. Adjustment made before acceptance: Undo removed from all card actions (see proposal).

## Local pre-push review (REVIEW.md)

Change-id `web-continue-reading`. No Important findings across the Bugs, Security, and Compliance passes. Nits:

- The 14-day window is evaluated when the local query emits; a bookmark that ages past 14 days while the Inbox stays open leaves the strip on the next data change or reload.
- Archive and Delete from the strip do not emit the `bookmark_archive` / `bookmark_delete` analytics events that Inbox rows emit; analytics are out of scope for this change.