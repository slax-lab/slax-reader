# Proposal

## Why

The change requester wants to simplify the personal bookmarks toolbar when collection subscriptions are present and give the Web settings navigation the same unboxed treatment as the bookmarks sidebar.

## What Changes

- Show the bookmarks update timestamp only for an account whose subscribed collection list is empty, wherever the timestamp already qualifies to appear.
- Remove the enclosing background, border, and corner rounding from the desktop `/user` navigation. Space adjacent links like the bookmarks sidebar and keep the current section highlight.

## Capabilities

### Modified Capabilities

- `web-collection-feed-presentation` changes when the personal bookmarks toolbar displays its update timestamp.
- `web-settings-sections` specifies the desktop presentation of the settings navigation.

## Impact

The Web bookmarks toolbar and settings navigation styles are affected. The capability baselines come from the merged `polish-web-subscription-and-fork-ui` and `deduplicate-web-settings` changes. Archive those baselines before this follow-up.

## Non-goals

- Change subscription rules or avatar visibility, list filters, or display modes.
- Redesign the settings sections or the narrow-screen sticky bar.
