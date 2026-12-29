# Tasks

## 1. Bar

- [x] 1.1 In `ContinueReadingStrip.vue`, set `.cr-bar` height to 3px, keep `flex: 1` with `min-width: 0`, and set `.cr-row` gap to 16px. Verify the bar is not sized with a percentage of the row.

## 2. Verification

- [x] 2.1 Run `pnpm exec vitest run tests/unit/components/BookmarkList/ContinueReadingStrip.spec.ts` from `apps/web` and `pnpm exec openspec validate --all --strict` from the repository root, and record the results.
- [x] 2.2 Exercise the strip in a running Web environment at light, dark, and e-ink, and at 1280px, 768px, and 375px. Record that the bar is 3px and the gap before the percentage is 16px, and that the percentage stays inside the card. Record evidence in `validation.md`.
- [x] 2.3 Record the pre-PR human hands-on acceptance (`DESIGN.md` §10.2): who, when, and what was adjusted.
