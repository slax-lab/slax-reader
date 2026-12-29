# Validation

## Automated checks (2026-12-29)

- From `apps/web`: `pnpm exec vitest run tests/unit/components/BookmarkList/ContinueReadingStrip.spec.ts` — 2 passed. The tests cover title, progress copy, tooltip, and accessible name. They do not assert bar height or the gap.
- From the repository root: `pnpm exec openspec validate thin-continue-reading-progress-bar --type change --strict` — valid.
- From an isolated export of the PR's tracked `openspec/` tree: `pnpm exec openspec validate --all --strict` passed all 227 items. The export excludes unrelated local drafts.

## Browser component check (2026-12-29)

Headless Chrome rendered static card markup with the flex rules, padding, tokens, and breakpoints from `ContinueReadingStrip.vue`. The baseline used a 4px track and 10px gap. The updated CSS produced the following measurements.

| Theme | Width | Bar height | Gap | Label inside card |
| --- | --- | --- | --- | --- |
| light | 1280px | 3px | 16px | yes |
| dark | 768px | 3px | 16px | yes |
| e-ink | 375px | 3px | 16px | yes |

The bar still fills the width left after the 16px gap and the "读到 42%" label. The label does not overflow the card.

## Requested outcome

- Original request: pull latest `dev`, set the continue-reading progress bar to 3px, and make the bar shorter to leave more space before "读到 xx%". **Partial.** In the static render, the track was 3px tall and the flexible bar gave up 6px to the gap, which grew from 10px to 16px. The label fit inside the card.
- The browser check substitutes static card markup for the signed-in Web Inbox. The live Inbox layout, bookmark qualification, More menu, and reading-position restoration were outside that check. The local verification environment denied the browser probe's loopback bind, so the running-app check in task 2.2 remains open.

## Hands-on acceptance

The change requester accepted the implemented bar on 2026-12-29. They looked at the continue-reading progress bar and said it was fine. Nothing was adjusted.
