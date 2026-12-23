# Proposal

## Why

Reader Web replaces the current page when a reader opens a collection page from the Inbox or the starred-bookmark surface, so the reader loses their list position and has to navigate back. On the public collection page, hovering the subscribed control makes the page flicker continuously: the hover state widens the control, the hero re-lays out, the control moves out from under the pointer, the hover ends, and the cycle repeats.

## What Changes

- The "View collection" action in a subscribed collection's Inbox header opens the collection page in a new browser tab and leaves the Inbox page unchanged.
- The "View collection" action on the owner's public-collection card on the starred-bookmark surface opens the collection page in a new browser tab and leaves the starred list unchanged.
- Both actions become real links, so standard link gestures (middle-click, modifier-click, copy link address) work.
- Revealing the unsubscribe affordance on the subscribed control no longer changes the layout around the pointer, so hovering it is stable on the collection page and on Discover.
- The Renew action for an expired subscription keeps its current same-page behavior.

## Capabilities

### New Capabilities

- `web-collection-subscribe-control`: Stable presentation of the subscribed/unsubscribe control on Reader Web collection surfaces.

### Modified Capabilities

- `web-collection-feed-presentation`: The subscribed collection header's "View collection" action opens in a new tab.
- `starred-collection-sharing`: The owner's "View collection" action on the starred-bookmark surface opens in a new tab.

## Impact

- `apps/web/app/components/BookmarkList/BookmarksPage.vue` (Inbox collection header action).
- `apps/web/app/components/BookmarkList/StarredSharePrompt.vue` (owner collection card action).
- `apps/web/app/components/Collection/SubscribeCollectionButton.vue` and the collection page hero in `apps/web/app/pages/c/[id]/index.vue`; Discover surfaces that reuse the control are regression-checked.
- Unit tests under `apps/web/tests/unit/components/`.
- No API, data, or analytics contract change: the `_slax_entry` attribution parameter travels in the URL and works in a new tab.
