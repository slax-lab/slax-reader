# Design

## Context

See proposal.md for why. Before this change, `ContinueReadingStrip.vue` laid the bar and the percentage out in `.cr-row` (`display: flex; align-items: center; gap: 10px`). `.cr-bar` was `flex: 1` and 4px tall; `.cr-progress` was `flex: none`.

## Goals / Non-Goals

**Goals:**

- Draw the track and fill at 3px.
- Put 16px between the bar and the percentage, and let the bar take the remaining width.

**Non-Goals:**

- Changing the percentage copy, the accent color, or the card layout.

## Decisions

### Size the bar with flex, not a percentage of the row

Keep `.cr-bar` at `flex: 1` with `min-width: 0`, and raise `.cr-row` `gap` from 10px to 16px. The gap is the only spacing between the bar and the label, so raising it is the larger gap, and flex still gives the bar whatever width is left.

Alternative considered: `width: calc(100% - 18px)` with `flex: none`. Rejected. The percentage is a sibling of the bar, so a width based on the whole row stacks on top of the gap and the label and overflows the card.

### Height

Set `.cr-bar` `height` to 3px. The fill already uses `height: 100%`, so it follows the track. The 2px radius stays.

## Risks / Trade-offs

- [A 3px bar is easier to miss than 4px] → Accepted; the change requester asked for 3px, and the accent fill stays.
