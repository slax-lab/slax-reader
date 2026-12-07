# Label mobile Library and Reader actions

## Why

Feedback P2-10 identified a hard-coded English accessible name on the Library add button and a Share label on the Reader More button.

## What Changes

- Name the Library button after the localized Add content dialog it opens.
- Give the Reader More button a localized name that identifies the actions menu.

## Capabilities

### New Capabilities

- `mobile-action-accessibility` defines the accessible names for these Library and Reader controls.

### Modified Capabilities

None.

## Impact

Mobile Library and Reader accessibility labels and their mounted regression checks.

## Non-goals

- Changes to the controls' layout or handlers.

## Review status

The change requester reviewed the two-label scope in conversation and approved work on the confirmed straightforward fixes on November 30, 2026.

The change requester chose to keep the current Mobile version and ship the fix with the next release.
