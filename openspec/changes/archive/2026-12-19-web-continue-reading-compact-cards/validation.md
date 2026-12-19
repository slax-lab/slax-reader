# Validation

## Automated checks (2026-12-18)

- Unit: new `ContinueReadingStrip.spec.ts` (title and progress only, tooltip and accessible name, untitled fallback) and existing `continueReading.spec.ts`: 7 passed.
- `pnpm typecheck` in `apps/web`: passed. `eslint` on every changed file: passed. `openspec validate --all --strict`: 201 passed.
- Full `vitest run` in `apps/web` on Node 26.13.1: 30 files fail, all outside this change (for example `PodcastPlayer.spec.ts` fails on `localStorage.clear` being undefined). The same run with this change stashed fails 31 files, so the change introduces no new failure.
- Full `eslint .`: 78 errors before and after this change, all in files this change does not touch.

## Running-environment verification (2026-12-19)

Environment: this worktree's `pnpm api -- dev` (local Workers, PostgreSQL, PowerSync) and `pnpm web -- dev`, with a worktree-only `deploy/local/.env.web.dev` pointing `DWEB_API_BASE_URL` at the local API. Account `continue-reading@internal.invalid` via internal email-code login. Headless Chromium (Playwright). Four Wikipedia articles were added through the Inbox add-link control and read partway; two qualified (48% and 21%), the others ended at 0% and did not qualify.

| Scenario | Observed |
| --- | --- |
| Card content | English title on one line, Chinese title wrapping to two lines; progress row shows `48% read` / `21% read`; no site or time |
| Title room for More | Title `padding-right` is 26px in default and hovered states, so line breaks do not change on hover |
| Hover | More control opacity goes from 0 to 1 |
| More menu | Opens with three items (Remove from Continue reading, Archive, Delete); Escape closes it |
| Themes and widths | Strip rendered in light, dark, e-ink at 1280px, 768px, 375px; 375px scrolls horizontally; e-ink keeps the solid border and no shadow; dark progress label readable with `--slax-text-muted` |

Declared gaps:

- A third qualifying card was not produced in this run, so the three-across layout was checked in the demo and by the unchanged grid rule, not with live data.
- Menu actions and card open were not re-exercised; this change does not touch their code paths.

## Local pre-push review (REVIEW.md)

Change-id `web-continue-reading-compact-cards`. No Important findings across the Bugs, Security, and Compliance passes. Nits:

- `ContinueReadingItem.site` is still computed but no longer rendered; left in place because the selection utility and its tests are outside this change.
- `design.md` named the label class `.cr-pct`; corrected to `.cr-progress` to match the code.

## Hands-on acceptance

Accepted by the change requester (product owner) on 2026-12-19 at about 09:30 Asia/Shanghai, in Chrome against the same local environment, signed in as `continue-reading@internal.invalid` after partially reading articles. Adjustment requested and made before acceptance: the title weight was returned from 600 to the default 400 to match the live strip and Inbox list titles; it had been carried over from the demo without being an approved decision.
