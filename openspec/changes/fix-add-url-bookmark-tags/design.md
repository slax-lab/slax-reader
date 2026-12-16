# Design

## Approach

`addUrlBookmarkItem()` already had a complete, tested tag-attachment block for imports. Rather than duplicating it a third time, it moves into a private `BookmarkService.attachUserTags(ctx, bmId, rawTags, createSource)`:

1. Guard `Array.isArray(rawTags)`, keep string entries, apply `normalizeTagName`, drop empties, dedupe. Non-string entries and names that normalize to empty are logged with counts only (never raw values), then dropped.
2. `bookmarkData.updateUserTagsDisplay(userId, names, true, createSource)` — resolve names to ids, create missing words with the given source, revive hidden words.
3. `bookmarkData.upsertBookmarkTags(bmId, userId, tags, 'user')` and `bookmarkData.touchUserTagsLastUsed(userId, ids)`.
4. Any thrown error is logged and swallowed so the bookmark save still succeeds.

## Source choice

- `add_url` / CLI and `/add` tags are typed by the user, so new words are created as `mine` (same as the manual tag endpoints).
- Imported words keep `auto` on both import branches, matching the existing import comment: they only become the user's tag after confirmation on the tags page. Name normalization applies to both sources; only the vocabulary source differs.

## Placement

- `createUrlBookmark()` / `createInlineBookmark()`: after `createBookmarkBase()` succeeds and admission is confirmed, before the cached-success branch, so every outcome (queued parse, cached success, shortcut) receives the tags.
- `addUrlBookmark()` / `addBookmark()` Reader-link branch: after `forkService.admit()` / `fork()` resolves, using `result.bookmark_id`. `already_saved` is included on purpose: saving a link to a bookmark the user already owns should still apply the supplied tags.
- `addUrlBookmarkItem()`: both the Reader-link branch and the normal URL branch, so imports use the same normalization and failure isolation as user-supplied tags.

## Risks

- Tag writes add one extra database round trip (two statements) per save only when `tags` is non-empty.
- Failure isolation means a tag write error never blocks saving; the error is logged with the bookmark id.
