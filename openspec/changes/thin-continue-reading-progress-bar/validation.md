# Validation

## Automated checks (2026-12-29)

- From `apps/web`: `pnpm exec vitest run tests/unit/components/BookmarkList/ContinueReadingStrip.spec.ts` — 2 passed. The tests cover title, progress copy, tooltip, and accessible name. They do not assert bar height or the gap.
- From the repository root: `pnpm exec openspec validate thin-continue-reading-progress-bar --type change --strict` — valid.
- `pnpm exec openspec validate --all --strict` reports pre-existing failures in other changes (for example `youtube-article-concurrency` has no delta). This change is valid on its own.

## Running-environment verification (2026-12-29)

The change is scoped CSS. It was exercised by rendering the card markup with the same flex rules, padding, tokens, and breakpoints as `ContinueReadingStrip.vue`, once with the previous bar (4px, gap 10px) and once with the change (3px, `flex: 1`, gap 16px). Computed styles were read in headless Chrome.

| Theme | Width | Bar height | Gap | Label inside card |
| --- | --- | --- | --- | --- |
| light | 1280px | 3px | 16px | yes |
| dark | 768px | 3px | 16px | yes |
| e-ink | 375px | 3px | 16px | yes |

The bar still fills the width left after the 16px gap and the "读到 42%" label. The label does not overflow the card.

## Requested outcome

- Original request: pull latest `dev`, set the continue-reading progress bar to 3px, and increase the space before "读到 xx%" by making the bar shorter. Result: **partial**. Height is 3px. The extra space is a 16px flex gap (was 10px), so the bar is shorter by the extra 6px of gap and still fills the rest of the row. A `calc(100% - 18px)` width was tried first and rejected because it overflowed the label.
- Substituted dependency: a static render of the card, not a signed-in Inbox. Qualification, the More menu, and reading-position restore were not re-exercised; this change does not touch them.

## Hands-on acceptance

The change requester accepted the implemented bar on 2026-12-29. They looked at the continue-reading progress bar and said it was fine. Nothing was adjusted.
