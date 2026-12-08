# Tasks

A separate design document is intentionally omitted: the change replaces ordering expressions in existing queries and adds one response field.

## 1. Order

- [x] 1.1 Order collection articles by `published_at` in `listUserStarBookmarksWithStatsByTargetUser` and the local `watchCollectionBookmarks` query, and return `published_at` in the public collection list.
- [x] 1.2 Group and date the collection page, collection cell and Inbox collection feed by `published_at`, falling back to `starred_at`.
- [x] 1.3 Order `SUBSCRIBED_SQL` and `getUserCollectionSubscribeList` by the newest article `published_at` (nulls last), then subscription time, then collection id, ordering before `LIMIT/OFFSET`.

## 2. Verification

- [ ] 2.1 Run the affected web and API tests, the layer architecture test, typecheck and lint.
- [ ] 2.2 In a running environment, back-fill an older article into a collection and confirm it sorts by its publication month on the collection page, and that a collection receiving a newer article moves to the front of the feed switcher without being opened; record the result in `validation.md`.
- [ ] 2.3 Human hands-on acceptance of the collection page and feed switcher order before the pull request opens.
