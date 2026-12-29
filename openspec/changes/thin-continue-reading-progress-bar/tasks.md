# Tasks

## 1. Bar

- [x] 1.1 In `ContinueReadingStrip.vue`, set `.cr-bar` height to 3px, keep `flex: 1` with `min-width: 0`, and set `.cr-row` gap to 16px. Verify the bar is not sized with a percentage of the row.

## 2. Verification

- [x] 2.1 Run `pnpm exec vitest run tests/unit/components/BookmarkList/ContinueReadingStrip.spec.ts` from `apps/web` and `pnpm exec openspec validate --all --strict` from the repository root, and record the results.
- [ ] 2.2 Exercise the strip in the signed-in Web Inbox. Check the 3px bar, 16px gap, and label containment in light, dark, and e-ink at 1280px, 768px, and 375px. See `validation.md` for the partial browser evidence from the static card render.
- [x] 2.3 Record the human hands-on acceptance (`DESIGN.md` §10.2): who accepted, when they accepted, and what was adjusted.
