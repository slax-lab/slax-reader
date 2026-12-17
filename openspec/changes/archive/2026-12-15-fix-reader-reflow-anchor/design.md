# Design

## Context

- The desktop layout (`useSnapshotLayout`) pushes the article by writing `--slax-push-amount` into `padding-right` on `.snapshot-detail-layout`, with a 0.3 s transition. The article is `width: var(--slax-content-w); max-width: 100%`, so in the `push` and `push-soft` modes the article column narrows and the text rewraps. The window is the scroll container.
- Native scroll anchoring is suppressed, because the width change is a `padding` change on an ancestor of every candidate anchor ([CSS Scroll Anchoring §2.2.2](https://drafts.csswg.org/css-scroll-anchoring/)). Removing the transition does not help: the measured shift was the same.
- Existing scroll writers on the page:
  - `useReadingPosition` uses the reading line (header offset) and the `.html-text` children with a fraction. Some articles wrap the whole body in a single child, so the child index carries no information there.
  - The text-size anchor in `BookmarkArticle.vue` uses a reference point at a quarter of the viewport height.
  - Quote and mark navigation uses `scrollIntoView`.
  - PDF zoom and fit go through `InlinePdfViewer.setScale`, which keeps its own anchor.

## Goals / Non-Goals

**Goals:**

- Correct the scroll offset in the same frame as each layout change, so that no frame paints the shifted position.
- Cover every source of a width change with one mechanism, without hooking each trigger separately.

**Non-Goals:**

- Changing how the layout pushes the article, or the panel animation.
- Unifying the text-size anchor or the PDF anchor with this mechanism. That remains a possible follow-up.
- Anchoring against height-only changes, such as images loading. Native scroll anchoring still handles those.

## Decisions

### Trigger: a `ResizeObserver` on the article prose element, filtered to width changes

Resize observations are delivered after layout and before paint. A scroll correction made in the callback therefore lands in the same frame. During a CSS transition, and during a panel drag, the observer fires once per frame. Width-only filtering leaves text-size changes and image loads to their existing handlers.

Alternatives considered:

- Watching `pushAmount` and the window `resize` event: panel changes could be captured before the DOM update. A window `resize` event, however, already sees the new layout, so a stored anchor would still be needed. Two hooks would cover fewer sources than one observer.
- A `requestAnimationFrame` loop for the transition duration: the prototype measured 0–1 px. It depends on the transition timing, though, and needs a separate path for dragging and window resize.
- Restructuring the layout so that native anchoring works, for example a grid column instead of `padding-right`: in the replica this left 36 px, about one line, of drift inside the paragraph. Any later `padding`, `width`, or `transform` on the ancestor path would break it again silently.

### Anchor: a text position at the reading line, refreshed whenever the position is not being corrected

The anchor is a `(text node, offset)` taken with `caretPositionFromPoint` (or `caretRangeFromPoint` as a fallback) at the reading line (`getHeaderOffset()` plus a small inset) near the left edge of the prose, together with that character's screen `top`.

When the probe misses text, for example on an image, a gap between blocks, or a table, the anchor falls back to the first block element crossing the reading line plus the line's fraction within that element. This is the same rule the text-size anchor uses.

A width change cannot be observed before it happens. The anchor is therefore kept current before any change arrives. It is refreshed after scroll events and after height-only resize observations, so programmatic scrolls and native anchoring adjustments are folded in. While a width change is in progress, it is held fixed unless another writer moves the page (see "Whoever moved the page last wins").

Alternatives considered:

- An element plus a fraction only: this is simpler, but it drifted 14 px in the replica, and it becomes coarse on long paragraphs.

### Correction is computed from the measured position

On each width observation, the composable measures the anchor's current `top` and scrolls by the difference from its stored `top`. Because the correction is measured rather than predicted, it stays correct if native anchoring or another writer also moved the page in that frame.

A width change ends when no width change has been observed for about 150 ms, after which the anchor is refreshed again. Any width difference counts, including the sub-pixel steps at the end of a CSS transition; filtering those as height-only left 30–59 px of drift after a drag.

During a window resize, native scroll anchoring also adjusts the page, which the handover rule below would read as another writer. Resize events run before that frame's layout, so the composable sets `overflow-anchor: none` on the root element from the first resize event until the width settles, then restores the previous inline value. Panel changes need no pause: the `padding-right` change already suppresses native anchoring.

### Whoever moved the page last wins

The composable records the `scrollY` it last wrote, or last observed when it did not need to write. At the start of every width observation, before correcting, it compares the current `scrollY` with that record:

- Within 1 px: nobody else moved the page. The composable corrects against the held anchor as usual. The tolerance absorbs sub-pixel rounding of its own writes, which would otherwise be misread as a foreign scroll.
- More than 1 px: another writer moved the page since the last frame. The composable skips the correction for this frame, recaptures the anchor at the current position, and keeps holding that new anchor for the rest of the width change.

"Another writer" includes the reader's wheel, trackpad, touch, scrollbar, and keyboard scrolling, and programmatic scrolls such as `findQuote`, mark reveal (`revealMark`, `flashMarkByInfoId`), the `?highlight=` deep link in `useArticleSelection` (an instant scroll followed by a smooth scroll 500 ms later), outline jumps, and reading-position restore. Telling writers apart is unnecessary: the rule only asks whether the page moved. Existing callers need no change, and future scroll entry points are covered automatically.

A smooth scroll moves the page on every frame until it ends. Each of those frames is treated as foreign, so the composable never issues a `scrollBy` that would cancel the smooth scroll in progress. When the smooth scroll ends while the width is still changing, holding resumes from the position it reached.

The browser computes a smooth scroll's target when it starts. Text that rewraps during the scroll moves the passage away from that target, so the scroll can stop some distance from the passage (480 px in the harness, the same as without the anchor). The composable does not know the intended passage and does not try to correct this.

No time-based debounce is applied to this handover. A delay before resuming would leave part of a 0.3 s transition uncorrected and reintroduce the jump.

Alternatives considered:

- An explicit suppression window that callers open before scrolling (for example `suspendReflowAnchor()` called by `findQuote`): every current and future scroll entry point would have to call it, and a single omission reproduces the pull-back.
- Ending the hold on reader input events only (wheel, touch, keys): this misses programmatic scrolls, which is the gap this decision closes.

### Scope

- The composable is mounted by the HTML article component on `/b/[id]` and `/s/[id]`. It is disabled for PDF bookmarks, so it does not compete with `InlinePdfViewer.setScale`.
- It is inactive only when the page is scrolled to the very top, so that the article stays at the top. It does not reuse `useReadingPosition`'s 240 px dead zone, which would leave the first screens unanchored.

## Risks / Trade-offs

- [Startup: the side panel opens automatically while reading-position restore or a `?highlight=` deep link is scrolling] → Each of those scrolls moves the page by more than 1 px, so the composable yields and recaptures from the destination. The harness covers the same rule with mid-transition `scrollIntoView` calls; both startup flows themselves still need an owner-session check (tasks 3.3).
- [A frame in which the reader scrolls and the width changes at the same time is not corrected] → That frame's rewrap offset, usually a few pixels to a few tens of pixels, remains. Accepted: the reader is actively scrolling at that moment, and the next frames hold the position the reader reached.
- [A smooth scroll would be cancelled by an instant `scrollBy`] → Avoided by the handover rule, which never corrects while the page is moving under another writer.
- [`caretPositionFromPoint` / `caretRangeFromPoint` support differs between browsers] → Feature detection, with the block-fraction fallback. Chromium and WebKit are verified. Firefox is checked manually if available, otherwise recorded as a gap.
- [The probe lands inside custom elements, mark layers, or shadow roots] → The probe stays within the prose element. If the caret is outside it, the anchor falls back to the block rule.
- [Per-frame layout reads during a drag cost time] → One range measurement per observed frame, and only while the width is changing.
- [Two anchor reference points, the top reading line here and a quarter of the viewport for text size] → Accepted for now. Unifying them would change the `reader-appearance-preferences` behavior and needs its own change.

## Migration Plan

Client-only behavior with no persisted state. Rollback is reverting the change.
