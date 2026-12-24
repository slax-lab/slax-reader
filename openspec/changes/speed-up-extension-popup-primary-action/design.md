# Design

## Context

- `ActionPopup.vue` starts in the `checking` state. It sends `open`, becomes visible, and then sends `bookmark-state`. That request crosses the worker, the offscreen document, the Web bridge iframe and SQLite.
- `updateTabBookmarkStatus` in `background/index.ts` runs the same lookup after page load, after a save or delete, and during periodic checkups. It keeps only a saved flag for the toolbar icon. That flag is also false when the bridge is not ready, so the popup cannot rely on it.
- `open` triggers a reminder refresh, which always publishes a new snapshot revision. `onStorageChanged` then calls `refreshBookmark` again. The new call increments `bookmarkRead`, so the running lookup drops its response.

## Goals / Non-Goals

**Goals:**

- Render the primary action in the first visible popup frame when a confirmed state exists.
- Need only one completed lookup to leave the `checking` state.

**Non-Goals:**

- Change the bridge protocol, the save path or the PDF operation lifecycle.

## Decisions

### Store the confirmed state per tab in session storage

Store `{ url, account, bookmark }` under one key per tab, in the same way as the existing save receipt. Session storage survives a worker restart and is cleared when the browser closes. One key per tab avoids conflicting writes from concurrent lookups.

Write an entry only when the bridge was ready and the account is the same before and after the lookup. Both `updateTabBookmarkStatus` and the live popup lookup write it. A lookup that cannot confirm the state leaves the previous entry in place. Closing the tab removes the entry.

An entry applies only when its URL and account match the current ones exactly. Navigation, sign-out and account changes therefore make it unusable without a separate cleanup path.

Alternative: extend the toolbar icon map. It has no URL or account and cannot tell "not saved" from "unknown".

### Return the known state with the `open` response

The popup reads the active tab first and sends its tab ID and URL with `open`. The worker adds the known state to the response. The popup is already hidden until `open` returns, so the button is present in the first visible frame without another round trip.

The known state uses the same precedence as the live lookup:

1. A PDF operation for the tab returns nothing. The live lookup restores PDF progress as it does today, because reconciliation can wait for a page response.
2. A save in progress returns `saving`.
3. A readable stored entry is returned.
4. A save receipt returns `saved`, so an older `unsaved` entry cannot hide an acknowledged save.
5. Any other matching entry is returned.

Only the live popup lookup removes a save receipt, as before this change. A page-load lookup can still read the earlier failure of a page that the user has just saved again.

The popup reads the active tab again after `open` returns. It ignores the known state when the tab or URL has changed.

Open snapshot still repeats the lookup before it opens a tab. If that lookup is inconclusive, it uses the known state, because the popup can now offer the action while the bridge is not ready.

Alternative: let the popup read session storage directly. That would duplicate the account and precedence rules in the popup.

### Always confirm in the background

The popup still sends `bookmark-state` after it opens. A different result replaces the displayed one. A failed or inconclusive check keeps the displayed state, because the retry action applies only to `checking`. This includes a disabled Already saved status; the next opening checks again.

### Queue repeated lookups

If a passive refresh arrives while a current lookup is running, record that another check is needed and keep the running one. When it finishes, apply its result and run one more check. A user action or account change still invalidates the running lookup. An explicit retry and a PDF progress change always start a new one, so PDF progress does not wait for a slow bridge.

## Risks / Trade-offs

- [A bookmark changed on another device or on the Web] → The first frame can be out of date until the background check finishes. The user can press Save on a page that is already saved in that time. The API uses upserts for the bookmark and its relation: no duplicate is created, and the item moves to the top of Inbox.
- [No stored entry, for example just after browser start] → The loading indicator remains, as today.
- [An extra session storage read during `open`] → It is a local read and replaces a much longer wait. Measure the opening time before and after the change.
