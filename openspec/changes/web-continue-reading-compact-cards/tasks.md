# Tasks

## 1. Card

- [x] 1.1 Update `ContinueReadingStrip.vue` markup: two-line title, bar and percentage row, tooltip and accessible name; remove site, time, and `formatReadAt`.
- [x] 1.2 Update styles: two-line title with permanently reserved room for the More control; 4px bar; `--slax-text-muted` label; spacing.
- [x] 1.3 Update `continue_reading.progress` in English and Chinese and remove unused `today` / `yesterday` strings.
- [x] 1.4 Add or update unit tests for card content and the accessible name.

## 2. Verification

- [x] 2.1 Run web lint, type check, unit tests, and `openspec validate --all --strict`.
- [x] 2.2 Exercise the strip in a running Web environment: hover, keyboard focus, More menu, each menu action, long and short titles, Chinese and English; light, dark, e-ink at 1280px, 768px, 375px. Record evidence in `validation.md`.
- [x] 2.3 Human hands-on acceptance per `DESIGN.md` §10.2 before opening the pull request; record it.
- [x] 2.4 Run the `REVIEW.md` local pre-push review and resolve Important findings.