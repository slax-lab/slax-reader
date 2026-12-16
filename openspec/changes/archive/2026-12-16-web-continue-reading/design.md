# Design

## Context

The reader page records progress through `useReadingPosition` (`apps/web/app/composables/useReadingPosition.ts`) into the local-only PowerSync table `local_reading_state` (`anchor_index`, `anchor_ratio`, `percent` from 0 to 1, `updated_at`), keyed by the bookmark id. Recording runs only in local-first mode and not for PDFs, and the composable clears the row when the reader scrolls back within 240px of the top. Nothing outside the reader page reads this table. The Inbox (`BookmarksPage.vue`) renders the subscribed-collection `FeedSwitcher` and either the personal list or `CollectionFeedList`. Collection articles live in `sr_collection_bookmark` and open in the same reader at `/b/{id}`, so they also get reading rows; saving one into the library creates a separate `sr_user_bookmark` row.

## Goals / Non-Goals

Goals: a zero-input path back to partially read own bookmarks, using existing local data, with no server change. Non-goals are listed in the proposal.

## Decisions

### Query own bookmarks only, by joining reading state to the library

A local watch query joins `local_reading_state` to `sr_user_bookmark` on id, filters `archive_status = 0`, `deleted_at IS NULL`, `percent > 0 AND percent < 0.95`, `updated_at` within 14 days, and not dismissed, orders by `updated_at DESC`, and limits to 3. The inner join excludes collection articles without extra logic. Title and site reuse the existing `SELECT_COLS` metadata extraction so cards match Inbox cells. Because the query watches both tables, archive or delete from any device removes the card on sync.

Alternative considered: include collection articles through a union with `sr_collection_bookmark`. Rejected because a saved collection article has two ids and two progress rows, so one article could appear twice with conflicting percentages.

### Store dismissal inside the reading-state JSON

Remove writes `dismissed_at` into the same local-only row. `setReadingPosition` replaces the whole JSON on every save, so the next progress update drops `dismissed_at` and the bookmark qualifies again, which is the specified behavior. No new table and no change to the saved anchor. The row stays local-only, so removal is per browser, consistent with progress itself.

### Archive and delete reuse library writes

Archive and Delete call the existing `setArchive` and `setTrashed` local writes, which already sync. There is no undo; see the proposal's approval record.

### Placement and visibility

The strip renders in `BookmarksPage.vue` before the avatar/toolbar block, gated on the Inbox filter, no search text, no source filter, local-first availability, and a non-empty result. It does not depend on the selected collection.

### Action notice

Each action shows the existing success `Toast` text used by the Inbox list (a dedicated string for Remove).

### Selection in a pure function

The SQL query only joins and applies the library filters. Percent bounds, the 14-day window, dismissal, ordering, and the limit run in `selectContinueReading` (`apps/web/app/utils/continueReading.ts`), which is unit-tested and evaluates the window against the current clock rather than a value frozen into a watched query.

### Loading

The strip renders nothing until the local query returns. The query is local and fast, and a skeleton that then disappears for readers with nothing to resume would shift the layout twice.

### Presentation

Cards use `--slax-*` tokens only, serif title clamped to two lines, a 3px accent progress bar, and the "More" button revealed on `:hover` and `:focus-within`. Below 768px the row becomes a horizontal scroll-snap list. E-ink drops shadows and transitions as elsewhere in the shell. Relative time reuses the existing date formatting used by the Inbox.

## Risks / Trade-offs

- Progress is per browser. A reader who switches browsers sees an empty strip there. Accepted; syncing is a non-goal.
- Scrolling back to the top clears the reading row, so such an article leaves the strip. This follows the existing restoration behavior and is acceptable.
- The 95% threshold may treat long footers as unfinished articles. The threshold is a single constant and can be tuned after use.