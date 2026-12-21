# Proposal

## Why

On the web snapshot reader (`/b/[id]`), the article title scrolls away with the header, so a reader in the middle of a long article cannot see what they are reading without scrolling back to the top and losing their reading position. Readers also have no in-page view of the article's structure or of how far they have read.

## What Changes

- After the in-article title scrolls under the top bar, the desktop top bar shows the article title as plain, selectable text. Clicking it does nothing beyond normal text selection; in particular it never scrolls the page.
- At narrow widths (768px and below) the top bar does not show the title.
- The top bar gains an always-visible "article info" button. It opens a card with the source, full title, current section, read percentage, a progress bar, and a table of contents built from the article body's headings. Choosing a table-of-contents entry scrolls to that section.
- Articles without body headings show the card without a table of contents.
- No hover-to-open, no "back to top" control, and no scroll-to-top on top-bar clicks.

## Capabilities

### New Capabilities

- `web-reader-article-context`: Keeps the article title, current section, reading progress, and section navigation available on the web snapshot reader without changing the reading position.

### Modified Capabilities

None.

## Impact

- `apps/web/app/pages/b/[id].vue` and the snapshot top bar (`apps/web/app/components/Snapshot/SnapshotTopBar.vue`), plus a new card component and a composable that tracks the title, headings, and progress of the rendered article body.
- New UI strings in the Web locale files.
- No API, data model, or backend change. The public share page (`/s/[id]`), the Extension, and Mobile are out of scope.
- Shipped Web UI changes; the app version question applies before hand-off.

## Requirements-discovery demo approval

- **Approved by:** the change requester, in the role of Slax Reader product owner.
- **Date:** 2026-12-19.
- **Demonstrated scope:** a standalone clickable demo of the `/b/[id]` reader built from the Web runtime tokens, with five variants: A (title in the top bar), B (title plus current section in the top bar with a progress line), C (on-demand card from a top-bar button or hover), D (floating section pill with an expandable card), and E (A combined with C).
- **Covered themes:** light, dark, and e-ink.
- **Covered widths:** desktop (1280px and fluid), 768px, 375px, and 320px.
- **Covered states:** title visible and scrolled past, card open and closed, current-section highlight, overlong title, and an article without headings. Loading and error states were not demonstrated because the feature reads an already rendered article and adds no request.
- **Feedback that changed the requirements:**
  - The change requester preferred combining A's top-bar title with C's card, and asked for the table of contents and read percentage in addition to the title. The requirements now include both.
  - The change requester rejected the demo behavior where clicking the top-bar title scrolled to the top, because a click there may be for copying text and must not lose the reading position. The requirements now forbid any scroll on that click.
  - At narrow widths the title would be truncated to a few characters, so the change requester chose to hide it there and rely on the card for the full title.
  - The table of contents uses the article body's headings rather than the AI outline, so the current section and jump targets match the body exactly.
  - After the demo, the change requester asked to reuse the existing Inbox Continue reading progress. The read percentage now uses the same definition as that strip so both show the same number.
  - The info button stays visible at the top of the article, so the table of contents is available before reading starts.
  - Hover-to-open and the card's "back to top" control were removed, consistent with not moving the reading position implicitly.
- **Conditions:** none beyond the requirements above.
- **Decision:** the updated requirements in this change may be implemented.
