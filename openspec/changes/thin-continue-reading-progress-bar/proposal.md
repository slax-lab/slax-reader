# Proposal

## Why

The continue-reading cards on the Reader Web Inbox draw a 4px progress bar that sits close to the "读到 x%" / "x% read" label. The change requester wants a thinner bar and a slightly larger gap between the bar and that label, so the row is easier to scan.

## What Changes

- The progress bar on each continue-reading card is 3px tall instead of 4px.
- The gap between the bar and the percentage label grows from 10px to 16px. The bar still fills the remaining width of the row; only the gap changes.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-continue-reading`: the card content requirement now states the progress bar height and the gap before the percentage label.

## Impact

- `apps/web`: styles in `ContinueReadingStrip.vue` only. No markup, copy, API, or data change.

## Non-goals

- Changing which bookmarks qualify, how many cards are shown, or the card layout.
- Changing the percentage copy or the bar's accent color.
