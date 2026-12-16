# Design

## Context

`ContinueReadingStrip.vue` renders the strip and its More menu; `BookmarksPage.vue` mounts it under `showContinueReading`. The Reading calendar already has a per-account, per-browser visibility preference (`useReadingHeatmapVisibility`, localStorage key `slax-reading-heatmap-visible:<account>`) with a `SwitchToggle` row in `pages/user.vue`. Cards open `/b/{id}` through `eventEntryUrl(..., 'bookmarks')`; the reader page reads the entry with `consumeEventEntry` and reports `bookmark_opened`. UI clicks are reported with `eventLog({ event_name: 'element_clicked', properties: { screen_name, element_id } })`.

## Decisions

### Visibility preference mirrors the Reading calendar

Add `useContinueReadingVisibility(accountKey)` with key `slax-continue-reading-visible:<account>`, default visible, same restore-on-account-change behavior. `BookmarksPage.vue` adds the preference to `showContinueReading`; the strip emits `hide` from its close control and the page sets the preference. `pages/user.vue` adds a second row in the same group, shown under the same `accountKey` guard as the calendar row. Alternative considered: a server-synced preference. Rejected as out of scope; progress itself is per browser.

### Close notice

Use the existing `Toast` with an `action` that navigates to `/user#continue-reading-setting`. The notice text names Settings so the exit path is discoverable without the action. On arrival `pages/user.vue` scrolls the row into view and applies a short highlight using `--slax-accent-bg`, suppressed in e-ink.

### Tracking

- Add `continue_reading` to `BookmarkOpenedFrom` and to the reader page's accepted entry list; cards use it in `eventEntryUrl`.
- Report menu clicks inside `run()` before applying the action, so a failed write still records the intent, matching how Inbox rows report clicks before requests.
- The settings switch reports from its update handler with the direction-specific `element_id`.

## Risks / Trade-offs

- Per-browser preference: a reader who closed the strip in one browser still sees it in another. Accepted, consistent with the Reading calendar.
- Without an exposure event, open counts cannot be turned into a click-through rate. Accepted by the change requester; see the event-tracking decision record for Q10.
