# Proposal

## Why

The merged timestamp change left the My Inbox subscription avatars directly against the compact text list. Text view omits the date group that provides space in Card view.

## What Changes

- Add 16px of space before the personal text list when the subscribed avatar row is directly above it. Apply the same spacing on narrow screens that use the text layout automatically.

## Capabilities

### Modified Capabilities

- `web-collection-feed-presentation` defines the spacing between the subscribed avatar row and the personal text list.

## Impact

Affects Web My Inbox layout only. Archive the merged `polish-web-subscription-and-fork-ui` and `polish-inbox-and-settings-sidebar` baselines before archiving this follow-up.

## Non-goals

- Change timestamp visibility, card layout spacing, source-filter rows, or subscribed collection feeds.
