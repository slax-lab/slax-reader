# Order collections and their articles by original publication time

## Why

Collection surfaces order articles by when they were starred into the collection, and the Inbox feed switcher does not follow collection activity at all:

- The public collection page and the Inbox collection feed order articles by `starred_at`. Publisher accounts back-fill older articles, so an article first published months ago appears above this week's articles, while the page displays and groups by the same `starred_at`. Readers expect the order of the source's publication time, which every publisher bookmark carries in `sr_bookmark.published_at` (mirrored into `sr_user_bookmark.metadata.bookmark.published_at` by the existing `trigger_bookmark_update`).
- The local-first feed switcher query (`SUBSCRIBED_SQL` in `apps/web/app/composables/bookmark/useLocalCollections.ts`) orders by `sr_user_collection_subscriber.updated_at DESC`, which changes whenever the subscription row changes (for example opening a collection updates `last_read_at`), so the most recently opened collection moves to the front.
- The REST subscription list (`DbCollectionRepo.getUserCollectionSubscribeList` in `apps/api/src/infra/repository/dbCollection.ts`) has no `ORDER BY` and applies `LIMIT/OFFSET` to subscriptions before any ordering.

## What Changes

- Articles inside a collection are ordered, grouped by month and dated by `published_at`, newest first, on the public collection page and in the Inbox collection feed. Recommended collection previews keep choosing recently starred members, because the recommendation ranking and its freshness ablations are defined over that member set. A missing value falls back to `starred_at` in the client display.
- Subscribed collections in the feed switcher are ordered by the newest `published_at` among their starred articles, newest first; collections without articles follow, by subscription time, newest first, with the collection id breaking ties. The local-first query and the REST query use the same rule, and the REST query orders before `LIMIT/OFFSET`.
- The public collection list response adds `published_at` to each item. Unread state keeps using `starred_at`, so an older article added today still marks the collection as having something new.

## Capabilities

### Modified Capabilities

- `collection-sync`: adds the collection article and subscribed-collection order requirement.

## Impact

`packages/contracts` (one additive response field), `apps/api` collection and bookmark repositories, and `apps/web` collection page, collection cell, Inbox collection feed and local collection queries, with their tests. No schema, dependency or configuration change. Ordering by `published_at` sorts at most one collection's starred bookmarks after the existing `sr_user_bookmark (user_id, deleted_at, is_starred, starred_at DESC)` index scan, so no new index is required.
