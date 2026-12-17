# Tasks

## 1. Calendar

- [x] 1.1 Replace the disclosure heading with the month title, the text close control, and the subtitle; keep the picker trigger and section label.
- [x] 1.2 Move the count from under the grid to the subtitle; add re-selecting a date to clear it; keep Back to this month.
- [x] 1.3 Show numeric month totals in the picker.
- [x] 1.4 Restyle day levels, today, and the weekday header with Web tokens; use narrow English weekdays.
- [x] 1.5 Add and replace English and Chinese strings.

## 2. Close and Settings

- [x] 2.1 Emit `close`, turn the preference off in `BookmarksPage.vue`, and show the shared notice with the Settings action.
- [x] 2.2 Anchor and highlight the Reading calendar row in `pages/user.vue`.

## 3. Tracking

- [x] 3.1 Register `reading_heatmap_hide_button` and retire the expand and collapse events in slax-reader-event-tracking (slax-reader-event-tracking#8, merged).
- [x] 3.2 Report the close event and remove the expand and collapse reports.

## 4. Verification

- [ ] 4.1 Run web lint, type check, unit tests, and `openspec validate --all --strict`.
- [ ] 4.2 Exercise every scenario in a running Web environment in light, dark, and e-ink, in Chinese and English, checking that no header line wraps; record evidence and `/events` payloads in `validation.md`.
- [ ] 4.3 Record human hands-on acceptance per `DESIGN.md` §10.2 before opening the pull request.
- [ ] 4.4 Run the `REVIEW.md` local pre-push review and resolve Important findings.
