# Validation

## Automated checks (2026-12-16)

- Unit: `useContinueReadingVisibility.spec.ts` (default visible, per-account persistence, account switch restores the other account's preference, no write without an account) and `continueReading.spec.ts`: 8 passed.
- `pnpm typecheck` in `apps/web`: passed. `eslint` on every changed file: passed. `openspec validate --all --strict`: passed.

## Running-environment verification (2026-12-16)

Environment: this worktree's `pnpm api -- dev` (local Workers, PostgreSQL, PowerSync) and `pnpm web -- dev`, with a worktree-only `deploy/local/.env.web.dev` pointing `DWEB_API_BASE_URL` at the local API. Account `continue-reading@internal.invalid` via internal email-code login. Headless Chromium (Playwright) captured every `POST /events` payload from all tabs.

| Scenario | Observed |
| --- | --- |
| Open a strip card | New tab reports `bookmark_opened` with `opened_from=continue_reading` (plus the existing `screen_viewed(detail)`); no `bookmark_list_row` |
| Open the More menu | No event |
| Remove / Archive | One `element_clicked` each: `continue_reading_remove_menu_item`, `continue_reading_archive_menu_item` (Delete uses the same code path with `continue_reading_delete_menu_item`; not clicked in this run) |
| Heading 关闭 | Strip disappears, one `continue_reading_hide_button`, notice `已关闭继续阅读，可在设置中重新打开` with `去设置` |
| Reload after closing | Strip stays hidden |
| Notice 去设置 | Opens `/user#continue-reading-setting`, scrolls to the row, highlights it for about 2s, settings navigation shows 偏好设置 |
| Settings switch on, then off | `continue_reading_show_toggle` then `continue_reading_hide_toggle`, once each; strip returns after turning on |
| Themes and widths | Inbox heading and settings row rendered in light, dark, e-ink at 1280, 768, 375px |

Fixes found during verification: the settings highlight originally ran during the page transition and the row was not scrolled into view; it now waits for the out-in transition and names the Preferences group in the settings navigation.

Declared gaps:

- Delete menu item event: not clicked in the running environment; it shares the reporting call with Remove and Archive.
- Per-account isolation in one browser: covered by unit tests only; a second account was not signed in.
- Event-warehouse acceptance (Q10 C5): requires deployment; not part of local verification.

## Hands-on acceptance

Accepted by the change requester (product owner) on 2026-12-16 at about 19:50 Asia/Shanghai, in Chrome against the same local environment, signed in as `continue-reading@internal.invalid`, after partially reading several added articles. No adjustments requested.

## Local pre-push review (REVIEW.md)

Change-id `web-continue-reading-controls`. No Important findings across the Bugs, Security, and Compliance passes. Nits:

- The settings highlight waits a fixed 350ms for the page transition; if the transition duration changes, the delay must follow.
- Menu and close clicks are reported before the action resolves, so a failed write still counts as a click (intended: the event records the interaction).