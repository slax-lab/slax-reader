# Proposal

## Why

The toolbar popup can briefly show a dark Save current page button after acknowledging a webpage save. Its empty status slot on reader pages and tight reminder hover background also make routine interactions harder to read.

## What Changes

- Keep the acknowledged save state visually consistent until Open snapshot becomes available. A confirmed processing failure still allows retry.
- Give the bottom reminder's hover background more space above and below the text while keeping the popup at its current height.
- Show a compact loading indicator while checking the current tab's save status, including on reader detail pages.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `extension-action-popup` covers the acknowledged-save transition, initial lookup feedback, and reminder hover spacing.

## Impact

The native Extension toolbar popup and its verification coverage. The change follows the already-merged `unify-extension-pdf-popup` and `update-extension-popup-saved-state` changes in the same capability. Apply their spec deltas before this one when archiving.

## Non-goals

Changes to navigation, reminder eligibility, sign-in, or PDF save behavior.
