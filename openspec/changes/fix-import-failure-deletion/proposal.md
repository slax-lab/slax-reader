# Proposal

## Why

Deleting all entries from the failed-import list can permanently remove successfully imported bookmarks from the same task.
Historical failures can also outlive a retry or the saved relation, so the list can keep offering entries that cleanup cannot remove.

## What Changes

- Limit failed-import deletion to the current account and task.
- List only distinct, still-failed saves before pagination without rewriting historical task totals.
- Preserve bookmarks that succeed before cleanup and update search only for bookmarks actually removed.

## Capabilities

### Modified Capabilities

- `web-library-import-feedback` covers cleanup from the failed-import list.

## Impact

The existing import-failure endpoint and PostgreSQL repository change. The existing UI invokes the corrected operation without an interface change.

The change requester approved the separate repair in conversation.
