# Validation

## Requested outcome

Verified on December 11, 2026 in desktop Chromium. Opening Edit title for a long bookmark in the running Web Inbox shows the beginning of the title, with the input focused and contained inside the row. Moving to the end scrolls the input itself and allows the full title to be edited and saved.

## Running Web list

Ran the actual Nuxt `/bookmarks` route against two synthetic bookmarks in a disposable Chromium browser context. The route, list, editor, keyboard handling and local PowerSync SQLite writes were real. Authentication and remote API responses were supplied by a loopback fixture. No sync service or live account was used.

- **Baseline:** desktop light mode at 1,280 px, with a 476-character mixed Chinese and English title. The 774 px title area contained a 3,656 px input and scrolled horizontally by 2,882 px when editing opened. The browser assertion failed, and the captured row showed only the title ending.
- **After:** all 12 combinations of light, dark and e-ink at 1,280, 768, 390 and 320 px passed. The input measured 774, 664, 286 and 216 px at those widths, matching its title area. The input and wrapper both started at scroll offset zero with the caret at the first character. A matching desktop screenshot showed the `BEGIN — 标题开头可见` prefix.
- In every combination, moving the caret to the title ending and typing caused only native input scrolling. Pressing Enter saved the complete title plus the new character, confirmed by reading the local bookmark's `alias_title` from SQLite.
- In every combination, the short title opened prefilled. An attempted whitespace-only rename showed the validation message. Entering nonblank text cleared it, and Cancel Edit restored the prior displayed title.
- At 1,280 px the browser clicked the actual row actions. The existing text layout hides those actions at and below 768 px, so at the three smaller widths the runner dispatched clicks to the existing Edit title and Cancel Edit buttons to exercise the editor's rendering and behavior. This covers the narrow editor layout without establishing a user-facing narrow edit entry point.

## Automated checks

- `pnpm web -- test` passed, including the existing BookmarkCell suite. Overall, 3,648 tests passed and three were skipped. Happy DOM emitted an abort message during teardown, and the command exited successfully.
- `pnpm web -- typecheck` passed.
- `pnpm web -- build` completed using the development profile and loopback configuration. The build emitted CSS and dependency annotation warnings and exited successfully.
- `pnpm --filter @apps/slax-reader-dweb exec eslint app/components/BookmarkList/BookmarkCell.vue` passed.
- `pnpm exec openspec validate --all --strict` passed all 230 items.
- `git diff --check` passed.

## Environment limits and acceptance

This exercise covered the library list and local rename flow. It used no remote authentication, bookmark synchronization, server persistence, or Extension bridge. Reader, highlights and comments were outside this exercise.

The change requester accepted the implemented fix on December 11, 2026 after exercising Edit Title on a long bookmark in the local Web list. They confirmed that the beginning of the title was visible. The accepted implementation bounds the input to the row and places the caret at the start before focusing it. The change requester requested no further adjustments.

## Local review

- **Bugs:** Reviewed the edit activation, native input scrolling, blank validation, cancellation, and confirmation paths against the browser and unit results.
- **Security:** The patch changes input sizing and focus ordering without adding a data path, dependency, or change to permissions.
- **Compliance:** The change matches the reviewed OpenSpec scope. The running Web list evidence, environment limits, and pre-PR hands-on acceptance are recorded above.
