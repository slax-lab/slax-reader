# Design

## Context

`ContinueReadingStrip.vue` renders each card as a link containing `.cr-title` (two-line clamp, serif), `.cr-bar` (3px), and `.cr-meta` (site and `continue_reading.progress`, which interpolates percent and a formatted last-read time). The More button is absolutely positioned at the card's top right, hidden with `opacity: 0` until `:hover`, `:focus-within`, or `.menu-open`, and always shown under `@media (hover: none)`. The title reserves `padding-right: 20px` for it permanently.

## Decisions

### Markup

Replace `.cr-meta` with a `.cr-row` holding `.cr-bar` (flex: 1, 4px) and a `.cr-progress` label. Drop `formatReadAt` and the `today` / `yesterday` strings. `continue_reading.progress` becomes `读到 {percent}%` / `{percent}% read`. The link gets `title` set to the display title and an `aria-label` combining title and progress, so the removed visual text does not reduce what assistive technology announces about the article.

### Title truncation and the More control

The title keeps the two-line clamp with `min-height: 2.8em`, so bars align across cards, and permanently reserves `padding-right: 26px` for the control. Reserving it only while the control is visible was used for the earlier one-line design; with two lines it moves the line break on hover, so it was dropped. Alternative considered: overlaying the button on the title with a gradient in the surface color. Rejected after the demo: the ellipsis rendered next to the dots, and the translucent `--slax-surface` cannot be matched by a solid gradient in the dark theme.

### Tokens

`.cr-progress` uses `--slax-text-muted`; spacing moves to 16px/18px padding and a 12px gap. E-ink keeps its existing border override. No new token.

## Risks / Trade-offs

- Removing the last-read time loses a cue for telling similar titles apart. Accepted; the strip lists at most three recent articles and the tooltip shows the full title.
- Each title line is about one and a half characters shorter than the card allows, even when the control is hidden. Accepted in exchange for stable line breaks.