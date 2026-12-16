# Tasks

## 1. Data

- [x] 1.1 Add a local-first watch query for continue-reading candidates (join `local_reading_state` with `sr_user_bookmark`, filters and limit per design) in `useLocalBookmarks`.
- [x] 1.2 Add a dismiss write that sets `dismissed_at` inside the reading-state JSON without changing the anchor.
- [x] 1.3 Unit tests for qualification: percent bounds, 14-day window, archived, trashed, dismissed, re-qualification after a new save, ordering, and the limit of three.

## 2. UI

- [x] 2.1 Create the Continue reading strip component with cards (title, site, progress bar, percentage, last-read time) using `--slax-*` tokens.
- [x] 2.2 Add the hover/focus More menu with Remove, Archive, Delete; keyboard navigation and Escape to close.
- [x] 2.3 Show a success notice after each action (undo dropped by the change requester; see proposal).
- [x] 2.4 Mount the strip in `BookmarksPage.vue` above the avatar row with the visibility rules from the spec.
- [x] 2.5 Add English and Chinese strings.
- [x] 2.6 Narrow-width horizontal scrolling and e-ink adjustments.

## 3. Verification

- [x] 3.1 Run web lint, type check, unit tests, and `openspec validate --all --strict`.
- [x] 3.2 Exercise the strip in a running Web environment: qualifying and non-qualifying bookmarks, collection switching, search and source filter hiding, resume, remove, archive, delete; light, dark, e-ink at 1280px, 768px, and 375px. Record evidence in `validation.md`.
- [x] 3.3 Human hands-on acceptance per `DESIGN.md` §10.2 before opening the pull request; record it.
- [x] 3.4 Run the `REVIEW.md` local pre-push review and resolve Important findings.
- [x] 3.5 Version decision: not applicable; Web deployments do not use package-version increments (`docs/release/VERSIONING.md`).