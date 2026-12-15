# Proposal

## Why

On the desktop Web reader (`/b/[id]` and `/s/[id]`), opening or closing the Analysis, Chat, or Comment side panel moves the reader to a different passage. The panel changes the article column width, the text rewraps, and the content above the viewport changes height while the window scroll offset stays the same. Native CSS scroll anchoring cannot correct this, because the width change comes from a `padding-right` change on an ancestor of every candidate anchor, and that is a suppression trigger.

Measured on a production article at 1200×800 in Chromium and WebKit, the text at the top reading line moved by:

| Interaction | Shift of the top reading line |
| --- | --- |
| Open or close the side panel | 254–284 px |
| Drag the side panel 200 px wider | about 980 px |
| Resize the window from 1200 to 1400 px with the panel open | about 1000 px |
| Resize the window from 1000 to 800 px with the panel closed | 86–144 px |

The change requester closes the panel to read with a wider column, so losing the passage defeats the purpose of the action.

## What Changes

- When the HTML article column changes width because the side panel opens, closes, or is resized, or because the window is resized, the reader keeps the text at the top reading line (just below the top bar) at the same screen position. The line stays in place for every frame of the width transition, not only after it ends.
- The top reading line is the same reference line that reading-position restore already uses.
- Scrolling the page with a wheel, touch, or keyboard during a width change stops the correction, so the reader is never pulled back against their own scroll.
- Out of scope, already covered by existing requirements and implementations:
  - Reader text-size changes keep the passage in view through the reflow anchor in `BookmarkArticle.vue` (`reader-appearance-preferences`). Measured drift was 10–55 px. That anchor uses a reference point at one quarter of the viewport height, so the two mechanisms use different points.
  - PDF bookmarks keep the passage through the page-relative anchor in `InlinePdfViewer.setScale` (`pdf-bookmarks`). Measured drift was 0–32 px across simulated panel open, resize, and close, and 0–2 px across window resize.
- No change to the H5 layout. The side panel is an overlay sheet there and does not change the article width.
- No change to the panel layout, widths, animation timing, or visual design.

## Capabilities

### New Capabilities

- `web-reader-reflow-anchoring`: keeping the reader's current passage in place when the desktop HTML article column changes width.

### Modified Capabilities

None.

## Impact

- `apps/web`: a new composable that captures the text position at the top reading line and corrects the window scroll offset while the article column width changes. It is wired into the HTML reader on `/b/[id]` and `/s/[id]`, which share `SnapshotDetailLayout` and `useSnapshotLayout`. The composable does not run for PDF bookmarks.
- No API, data, or dependency changes. No change to the Extension or Mobile apps.
- It must not interfere with existing scroll writers: reading-position restore (`useReadingPosition`), quote and mark navigation (`findQuote`, `scrollIntoView`), and the text-size reflow anchor.
