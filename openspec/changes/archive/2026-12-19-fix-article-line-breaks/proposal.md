# Proposal

## Why

Article text in the Web reader does not render source line breaks the way the source page does. Two symptoms come from the same styles (issue #868):

- Stroking or commenting text inside a paragraph that the reader shows with visible line breaks joins the lines inside the mark, so a mark changes the paragraph layout.
- Hard-wrapped prose renders as ragged short lines. Many sites keep source newlines inside `<p>` (hand-written HTML, HTML generated from hard-wrapped Markdown) while their browsers render those newlines as spaces.

Measured on December 18, 2026: multi-line `<p>` elements are common in ordinary articles (`jvns.ca` 49 of 63 paragraphs, `martinfowler.com` 35 of 108, `lwn.net` 9 of 12), and every one of them computes `white-space: normal` on the source site. The reader shows all of them with visible line breaks.

## What Changes

- Article content sets the default `white-space` once on the content root and lets descendants inherit it, instead of resetting `white-space` on every descendant element. Marks, links, emphasis, and other inline elements then render line breaks the same way as their surrounding text. This also fixes tweet text, whose container shows line breaks but whose nested elements were reset.
- The reader no longer turns every paragraph whose text contains a newline into a line-preserving paragraph. Source newlines inside article paragraphs render as spaces, matching default browser rendering of the saved HTML. Line breaks authored as `<br>`, preformatted blocks, and containers that intentionally preserve line breaks (tweet text) are unchanged.

Decided by the change requester: both symptoms are handled together, and the fix addresses the cascade at its source rather than adding a higher-priority mark rule.

## Capabilities

### New Capabilities

- `web-reader-line-breaks`: how the Web reader renders line breaks in article text, and that marks do not change that rendering.

### Modified Capabilities

None. `web-reader-sentence-selection` keeps its rendered-text rules; its pre-line scenario still applies to text that renders visible line breaks.

## Impact

- Web only: `apps/web/styles/article/_content-mixin.scss` (shared by article body, tweet content, social posts, and newsletter bodies in the feed panel), `_custom-classes.scss`, `PreLineProcessor`, its SSR counterpart in `BlankMarkProcessor`, and their tests.
- All saved articles render through the new styles immediately; stored content and stored marks are unchanged because the line-break marker is added at render time.
- Out of scope: Mobile ships its own copy of the line-preserving processor in its generated reader bridge and has the same hard-wrap symptom but not the mark symptom; Extension mark styles; capture-time preservation of a source page's `white-space` intent.
- Known trade-off: a source page that shows paragraph line breaks only through its own CSS (for example verse styled with `white-space: pre-line`) will render as flowing text, because saved content does not carry the source CSS.
