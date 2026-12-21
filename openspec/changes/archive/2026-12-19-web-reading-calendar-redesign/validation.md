# Validation

## Requested outcome

Reading calendar header, count copy, day styling, month picker totals, and dismissal behave as approved in the demo and the delta spec. Result: **verified** — agent browser walkthrough of the delta-spec scenarios passed (28 checks), and the change requester accepted it hands-on in the same environment.

## Environment

- Web: this branch, `pnpm web -- dev --port 3001`, with a worktree-local `deploy/local/.env.web.dev` pointing to the local API (`http://localhost:8787`). The shared `.env.web` points to the production API, so the override was required.
- API: this branch, `pnpm api -- setup` then `pnpm api -- dev`, local PostgreSQL and PowerSync containers.
- Accounts: `reader@internal.invalid` for the requester's hands-on review and `rc-verify@internal.invalid` for the agent walkthrough, both signed in through the Web email-code form with the backend-log code.
- Data (substituted): 15 `sr_user_bookmark` rows inserted directly into local PostgreSQL for each account, reusing existing local `sr_bookmark` rows. Archived on 2026-12-02, 12-06, 12-13 (two), 12-15, 11-03 (two), 11-10, 11-21, 10-08, 03-14, and 2025-12-25; three left unarchived.

## Automated checks

- `vue-tsc` typecheck (`pnpm run typecheck` in `apps/web`): passed.
- ESLint on changed files: no errors; one pre-existing warning for the unscoped global style block in `ReadingHeatmap.vue`.
- Vitest, full Web suite on Node 22.22.2: 302 files passed, 1 skipped; 3714 tests passed. New `tests/unit/components/BookmarkList/ReadingHeatmapDays.spec.ts` covers the month and day subtitles in English and Chinese, the empty current month versus an empty past month, re-selecting a date to clear it, zero-day copy, single-letter weekdays, and the removed count line. On Node 26.13.1 the suite fails in 30 unrelated files because `localStorage` is undefined in the test environment; this is independent of the change.
- `openspec validate --all --strict`: passed.

## Exercised in the running environment

- The change requester signed in, reviewed the calendar with the seeded data, and requested two adjustments to the close control (see Hands-on acceptance). Both were applied and reloaded in the same environment before acceptance.
- The local API logged `POST /v1/user/email/send 200` and the internal login code, confirming the Web build talked to the local API.

## Agent walkthrough

Headless Chromium (Playwright 1.62.1) at 1280×900 against `http://localhost:3001`, signing in through the email-code form, then exercising the calendar. All 28 checks passed:

- Header: "December 2026" / "5 finished"; Chinese "2026年12月" / "读完 5 篇". Neither line wraps in either language (`scrollWidth <= clientWidth`, single-line height).
- Weekdays render `M T W T F S S`; the count line under the grid is absent.
- Close control: opacity 0 at rest, 1 while the pointer is over the calendar and while focus is on the month title. Chinese label "关闭".
- Dates: selecting the 13th shows "2 finished on Dec 13" (Chinese "13 日读完 2 篇"); selecting it again restores "5 finished"; the 5th shows "0 finished on Dec 5". Today with no archives has a 1.5 px accent inset outline and no background.
- Month picker: totals Mar 1, Oct 1, Nov 4, Dec 5 for 2026 and Dec 1 for 2025; clicking outside closes it. January 2026 shows "0 finished" with Back to this month, which returns to December.
- Close: the calendar disappears, the top notice "Reading calendar is closed. You can turn it back on in Settings." appears within the top 120 px, and `/events` receives `{"event_name":"element_clicked","properties":{"screen_name":"bookmarks","element_id":"reading_heatmap_hide_button",...}}` with no expand or collapse events. Go to Settings opens `/user#reading-heatmap-setting` with the row highlighted; turning the switch on restores the calendar on `/bookmarks`.
- Themes: light, dark, and e-ink screenshots of the calendar were reviewed (theme applied by setting `data-slax-theme` on the document); levels, today outline, weekday header, and close label remain legible in each. Chinese was switched through the app's i18n instance at runtime.
- The empty current month subtitle ("Finish one and today lights up") is covered by the unit test rather than the walkthrough, because the seeded accounts have archives this month.

## Gaps

- Event-warehouse acceptance for `reading_heatmap_hide_button` follows the Q9 plan in slax-reader-event-tracking after deployment.
- Widths below 921 px are not covered because the calendar renders only in the desktop sidebar.

## Hands-on acceptance

- Who: the change requester, product owner of Slax Reader.
- When: 2026-12-17.
- Where: the environment above.
- Adjusted before acceptance: the close control read as an invitation to close. It first moved to the quieter Continue reading close style (12 px, light text), then was hidden until the pointer is over the calendar or keyboard focus is inside it, always visible on devices without hover.
- The requester also confirmed that day intensity levels are unchanged from the shipped calendar; only zero-count days lost their background and the month picker shows numbers instead of levels.
- Result: accepted.