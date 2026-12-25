# Proposal

## Why

The toolbar popup hides its primary button until a full bookmark lookup returns. The change requester sees the Save current page label appear late, by up to about one second. The background worker already performs the same lookup when a page loads, but the popup does not use that result. A reminder refresh during opening can also discard a lookup that is still running, which extends the wait.

## What Changes

- Remember the last confirmed bookmark state of each open page. When the popup opens on that page, show the matching primary action or status immediately and confirm it in the background.
- Keep the result of a running lookup when reminders refresh. Follow it with at most one more check instead of starting again.
- Keep the loading indicator when no confirmed state is known for the current tab, URL and account.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `extension-action-popup` changes how the popup resolves the initial bookmark state.

## Impact

The Extension background worker, the popup component and their tests change. The state is kept in session storage. No permission, API, Web bridge or visual style changes.

This change is not material UX: the layout, the actions and their placement stay the same.

## Non-goals

- Showing Save current page before any lookup has confirmed the page state. The change requester excluded this option.
- Checking for an existing bookmark again before a save is submitted.
- Optimizing the Web bridge queries or its cold start.

## Sequencing

`unify-extension-pdf-popup`, `update-extension-popup-saved-state` and `polish-extension-popup-feedback` are merged on `dev` and still active with deltas for this capability. Archive them in that order before this change. This delta starts from the requirement text in `polish-extension-popup-feedback`.
