# Proposal

## Why

Continue reading cards on the Reader Web Inbox show a two-line title, the site, a thin progress bar, and a combined "read x% · last-read time" line. The extra metadata makes the three cards slower to scan than their purpose needs: a reader only has to recognize the article and see how far they got. In the dark theme the progress text also uses the lightest text token and is hard to read.

## What Changes

- Each card shows the display title on at most two lines, truncated with an ellipsis, followed by a single row with the progress bar and a "读到 x%" / "x% read" label to its right.
- The site name and the last-read time are no longer shown on the card. The full title remains available as the card's tooltip and accessible name.
- The title always reserves room for the More control at its top right, so the control never covers the title and the lines do not rewrap when it appears.
- The progress label uses the muted text token instead of the light one, which fixes its low contrast in the dark theme.
- Unchanged: qualification rules, the three-card limit and three-column desktop layout, horizontal scrolling below 768px, the More menu and its actions, the heading close control, the Settings switch, and usage tracking.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-continue-reading`: the card content requirement changes from title, site, bar, percentage, and last-read time to a two-line title with a bar and percentage.

## Non-goals

- Changing which bookmarks qualify or how many are shown.
- Changing the native mobile Continue Reading banner.
- New tracking events.

## Impact

- `apps/web`: `ContinueReadingStrip.vue`, the `continue_reading.progress` string in English and Chinese, and the strip's unit tests if any assert the removed metadata.
- No API, data, or event change. The last-read time is still used for ordering and qualification.

## Demo approval record

| Field | Value |
| --- | --- |
| Approver | The change requester, product owner of Slax Reader |
| Date | 2026-12-18 |
| Demo | Static interactive HTML demo built on the Web runtime theme tokens from `origin/dev` (temporary, not committed). Real hover, keyboard focus, More menu open and close (outside click, Escape), and menu actions removing a card were exercisable. |
| Compared variants | Current card; A: one-line title with bar and percentage; B: A plus site name. Layout options of two or three cards per row, and one- or two-line titles. |
| Covered states | Default, hovered, focused, More menu open, card removed with the next card filling the slot, long and short titles, Chinese and English. Empty state renders nothing, as today. Loading and error states do not exist because the strip reads local data. |
| Covered themes | Light, dark, e-ink |
| Covered widths | 960px desktop, 768px, 375px |
| Decision | The updated requirements may be implemented |

Decisions from the demo:

- Variant A is adopted: title, progress bar, and "读到 x%" / "x% read". Site name and last-read time are removed.
- Three cards per row are kept after trying a two-card layout. One-line titles were first chosen; after the proposal was approved the change requester switched to two-line titles (also exercised in the demo), so a title at 768px shows about fourteen Chinese characters instead of seven.
- The More control stays hidden until hover or focus, consistent with Inbox list cards. Overlaying the control on the title with a fade was tried and rejected because the title's ellipsis collided with the control and the fade showed as a patch in the dark theme; the title instead keeps room for the control. With two-line titles that room is reserved permanently, because reserving it only on hover rewrapped the first line, which the demo showed.
- The progress label moves to the muted text token so it is readable in the dark theme.
- The serif title face stays; the sans-serif face in the reference screenshot was not a design intent.