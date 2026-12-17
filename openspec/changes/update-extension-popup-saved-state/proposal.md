# Proposal

## Why

The approved Slax Reader toolbar popup design was updated for the state after a page is saved and processed. The saved-primary action and the reminder row below the card no longer match the new design, and the acknowledged-but-not-yet-readable save needs a simpler button that only shows the saved label.

## What Changes

- Show the acknowledged saved state as a muted, disabled primary button labelled Already saved, without a completion icon, snapshot action or divider.
- When the bookmark becomes readable, keep the muted primary surface and show Already saved, a divider and the localized Open snapshot action with the gray Inbox-style chevron.
- Complete the reminder row without the localized new-message label: show the dot, subject, status and chevron, with the subject in muted text and the status in the accent color, while retaining middle truncation and the full accessible text.
- Update the brand casing to Slax Reader and the localized Open snapshot copy for English and Simplified Chinese.
- Preserve the existing accent-colored Submitted label and completion icon for an online PDF whose URL submission is queued.

This is a local component adjustment inside the existing approved toolbar popup pattern; no requirements-discovery demo is required.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `extension-action-popup` updates the saved/readable primary action and reminder-row presentation.

## Impact

Only the Extension popup component, reminder text component, locales, popup browser test expectation and the living popup specification change. No backend, storage, permissions or API contracts change.

## Approval

On 2026-12-17 the change requester reviewed the implemented Popup states, requested the left-top brand capitalization adjustment to `Slax Reader`, and asked to open a pull request with per-state screenshots. The build and attached after screenshots use `Slax Reader`, and no further adjustments were requested.

## Sequencing

`unify-extension-pdf-popup` is merged on `dev` but still active and carries a delta for the same `extension-action-popup` capability. Archive it before this change. This change's delta also modifies the PDF requirement to replace `View details` with `Open snapshot` and `Saved` with `Already saved`, so that update applies after the PDF delta.
