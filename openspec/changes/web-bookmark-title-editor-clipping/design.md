# Design

## Context

The input already has a stylesheet width of 100%. Its input handler overrides that width with a measurement of the full title, while its container clips overflow. In Chromium, placing the caret at the end of an oversized title scrolls the clipping container. A component reproduction measured an input width of 3,083 px inside a 268 px title area at a 390 px viewport.

## Decisions

- Let the stylesheet width bound the editor and use the input's native text scrolling. The input handler still clears the validation error when the reader enters a nonblank title. Moving the initial caret alone would leave the sizing failure in place when the reader edits the end.
- Put the caret at the start before focusing the input. In Chromium, focusing first can scroll the input to the end even when the caret is subsequently moved to the start. Starting at the beginning gives the same behavior at every width and keeps normal keyboard navigation through the full value available.

## Risks / Trade-offs

Short titles also open with the caret at the beginning. The input occupies the full title area in edit mode, including for short titles, so its width stays stable while typing.
