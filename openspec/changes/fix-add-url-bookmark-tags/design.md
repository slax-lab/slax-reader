# Design

## Approach

`addUrlBookmarkItem()` already had a complete, tested tag-attachment block for imports. Rather than duplicating it a third time, it moves into a private `BookmarkService.attachUserTags(ctx, bmId, rawTags, createSource)`:

1. Guard `Array.isArray(rawTags)`, keep string entries, apply `normalizeTagName`, drop empties, dedupe.
2. `bookmarkData.updateUserTagsDisplay(userId, names, true, createSource)` — resolve names to ids, create missing words with the given source, revive hidden words.
3. `bookmarkData.upsertBookmarkTags(bmId, userId, tags, 'user')` and `bookmarkData.touchUserTagsLastUsed(userId, ids)`.
4. Any thrown error is logged and swallowed so the bookmark save still succeeds.

## Source choice

- `add_url` / CLI tags are typed by the user, so new words are created as `mine` (same as the manual tag endpoints).
- Imported words keep `auto`, matching the existing import comment: they only become the user's tag after confirmation on the tags page.

## Placement

- `createUrlBookmark()`: after `createBookmarkBase()` succeeds and admission is confirmed, before the cached-success branch, so every outcome (queued parse, cached success, shortcut) receives the tags.
- `addUrlBookmark()` Reader-link branch: after `forkService.admit()` / `fork()` resolves, using `result.bookmark_id`. `already_saved` is included on purpose: saving a link to a bookmark the user already owns should still apply the supplied tags.

## Risks

- Tag writes add one extra database round trip (two statements) per save only when `tags` is non-empty.
- Failure isolation means a tag write error never blocks saving; the error is logged with the bookmark id.
