# Proposal

## Why

`POST /v1/bookmark/add_url` accepts a `tags` array, and `reader-cli add <url> --tags "a,b"` sends it, but the server never persists it on the single-bookmark save path. The endpoint returns `ok: true` and echoes the submitted tags, yet the saved bookmark's metadata `tags` is always empty. The same gap affects two paths:

- New bookmark creation (`createUrlBookmark` in `apps/api/src/domain/bookmark.ts`) reads `target_title` and `description` but never `req.tags`. Only the batch import path (`addUrlBookmarkItem`) and the fork path attached tags.
- Saving a Reader bookmark link (`https://r.slax.com/b/<uuid>`) goes through `addUrlBookmark`'s `forkService.admit` / `fork` branch, which returned before applying `req.tags`. Saving an already-saved bookmark (`disposition: already_saved`) therefore could not add tags either.

Reported in #856. Users lose the tags they explicitly typed on save, silently.

## What Changes

- Extract the existing tag-attachment sequence (normalize names, revive hidden words, create the bookmark-tag link as `source = 'user'`, touch `last_used_at`) into a private `attachUserTags(ctx, bmId, rawTags, createSource)` helper.
- Call it from `createUrlBookmark()` after the bookmark is created, with `createSource = 'mine'` because the caller supplied the tags explicitly (CLI / `add_url`).
- Call it from the Reader-link branch of `addUrlBookmark()` for the resolved bookmark id, covering `created`, `updated` and `already_saved` fork results and both the `admit` and callback `fork` paths.
- Keep the batch import path's behavior unchanged: imported words still create `'auto'` tags, now through the same helper.
- Tag write failures are logged and never fail the bookmark save; empty or missing tags write nothing.
- Out of scope: `is_archive` is also not forwarded by `createUrlBookmark`; that is tracked separately.

## Capabilities

### New Capabilities

- `bookmark-save-tags`: persisting caller-supplied tags when a bookmark is saved through `/v1/bookmark/add_url`.

### Modified Capabilities

None.

## Impact

- `apps/api/src/domain/bookmark.ts` only; no schema, migration, dependency, CLI, Web, Extension, or Mobile change.
- No new secrets or environment variables.
