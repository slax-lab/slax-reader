# Tasks

## 1. Visibility

- [x] 1.1 Add `useContinueReadingVisibility` mirroring `useReadingHeatmapVisibility`, with unit tests for default, persistence, and account switching.
- [x] 1.2 Add the heading close control to `ContinueReadingStrip.vue` and the close notice with a Settings action.
- [x] 1.3 Gate `showContinueReading` in `BookmarksPage.vue` on the preference.
- [x] 1.4 Add the Continue reading switch to `pages/user.vue`.
- [x] 1.5 Add English and Chinese strings.

## 2. Tracking

- [x] 2.1 Add `continue_reading` to `BookmarkOpenedFrom` and the reader page entry list; use it for strip cards.
- [x] 2.2 Report `element_clicked` for Remove, Archive, Delete, the close control, and both switch directions.

## 3. Verification

- [x] 3.1 Run web lint, type check, unit tests, and `openspec validate --all --strict`.
- [x] 3.2 Exercise close, persistence, account isolation, settings on/off, and every tracked event in a running Web environment against the local API, capturing the `/events` payloads; light, dark, e-ink at 1280px, 768px, 375px. Record evidence in `validation.md`.
- [x] 3.3 Human hands-on acceptance per `DESIGN.md` §10.2 before opening the pull request; record it.
- [x] 3.4 Run the `REVIEW.md` local pre-push review and resolve Important findings.