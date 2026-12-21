# Proposal

## Why

Reading calendar is meant to reward regular reading, but its layout reads as a neutral data display. The heading stacks a component title above a bold month label, and the only count sits below the grid as a log-style line ("Monthly archives: 4", "Dec 13, archived bookmarks: 2"). Past days without archives share a tinted background with archived days, so the days a reader actually finished something do not stand out. Collapsing leaves only the words "Reading calendar", and the module cannot be dismissed the way Continue reading can.

## What Changes

- Replace the two-line heading (component title plus month label) with a two-line header: the month and year as the title, which still opens the month picker, and a subtitle with the count in plain language, using "finished" / "读完" for archived bookmarks.
- Remove the count line under the grid. Selecting a date replaces the subtitle with that day's count; selecting the same date again returns to the month count.
- Show the month picker's monthly totals as numbers instead of color levels only.
- Highlight only days with archives, using four accent levels; mark today with an outline; render other days without a background. Use single-letter English weekday labels styled as a header distinct from the date numbers.
- Replace the collapse disclosure with a text close control that hides the calendar and shows the shared top notice with a Settings action, matching Continue reading. Following the action highlights the Reading calendar row in Settings.
- Replace the `expand_button` and `collapse_button` click events with one close event.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-reading-heatmap`: the header, count presentation, day styling, month picker labels, and dismissal change. Data source, counting rules, availability gating, and month navigation are unchanged.

## Non-goals

- Changing what counts as reading (archived bookmarks remain the only signal) or adding streaks, goals, or comparisons.
- Changing the data source, queries, or synchronization.
- Syncing the visibility preference across browsers.

## Impact

- `apps/web`: `ReadingHeatmap.vue`, `ReadingHeatmapDays.vue`, `BookmarksPage.vue` (close notice), `pages/user.vue` (Reading calendar row anchor and highlight), English and Chinese strings.
- No API, contract, or server change.
- Tracking: requires registering the close event `reading_heatmap_hide_button` and retiring `reading_heatmap_expand_button` and `reading_heatmap_collapse_button` in the Q9 entry of slax-reader-event-tracking before merge.

## Demo approval record

| Field | Value |
| --- | --- |
| Approver | The change requester, product owner of Slax Reader |
| Date | 2026-12-17 |
| Demo | Static clickable HTML prototype comparing the shipped calendar with three header directions, Chinese and English copy, and three month scenarios (temporary, not committed). Colors approximated the Web light theme rather than using runtime tokens. |
| Covered states | Current month with archives, current month with none, a busy month, a past month with Back to this month, date selected and cleared, month picker with year navigation and outside-click dismissal, close with the top notice |
| Not covered | Dark and e-ink themes, loading and error states; these are verified during implementation |
| Decision | Direction B (month title, count subtitle) may be implemented |

Decisions from the demo:

- The header has at most two lines and neither may wrap at the sidebar width; the second line is the subtitle.
- Copy uses "读完" / "finished" and always states a number in a sentence, never a "label: number" pair. A zero day reads "5 日读完 0 篇" / "0 finished on Dec 5".
- The current month with no archives uses the subtitle "读完一篇，今天就会亮起来" / "Finish one and today lights up".
- Spacing and type separate the subtitle from the weekday header, and the weekday header from the date numbers.
- Dismissal matches Continue reading: a text "关闭" / "Close" control, immediate hide, and the shared top notice with "去设置" / "Go to Settings".
- Clicking anywhere outside the open month picker closes it.
- During hands-on review the close control read as an invitation to close. It now uses the quieter Continue reading close style and stays hidden until the pointer is over the calendar or keyboard focus is inside it; devices without hover always show it.
