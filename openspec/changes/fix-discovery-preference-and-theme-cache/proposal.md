# Fix Discover preference reads and the theme-blind HTML edge copy

## Why

The `dev` → `beta` promotion pull request #824 carries two Important review findings against the `tune-discovery-speed-and-engagement` change:

- `discoveryPreference` in `apps/api/src/domain/contentRecommendation.ts` reads the saved-article and Collection preference vectors in one `Promise.all`. When the Collection read fails, the saved-article vector that was read successfully is discarded and the signed-in page loses personalization. Before that change the Collection read ran only when no saved-article vector existed, so it could not cause this.
- The anonymous `/discovery` HTML edge copy is keyed by host and language only. `@nuxtjs/color-mode` uses cookie storage (`slax-color-mode`), and the server copies the cookie's preference into the page payload. On hydration the client plugin takes the payload preference, sets its color-mode state to it and writes it to the visitor's `slax-color-mode` cookie, until `app:mounted` restores the visitor's own value. A visitor served another theme's copy therefore has their stored theme preference overwritten for that window (about 0.3 to 0.6 seconds in a local dev server), and anything reading the color-mode state during hydration sees the wrong theme. The painted page stays in the visitor's theme, because the inline color-mode script sets the `<html>` attributes from the cookie before hydration.

## What Changes

- The two preference vectors are still read concurrently, but each read fails on its own. The saved-article vector wins when usable; otherwise the Collection vector is used. The page reports a preference failure (base order, no cold-start indicator) only when a read failed and no usable vector remains.
- The edge-copy key adds the theme preference from the `slax-color-mode` cookie (`light` when absent, `dark`, `eink`, `system`). A request whose cookie holds any other value neither reads nor stores the copy.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `collection-discovery`: the edge copy is kept per theme preference as well, and the two preference vectors fail independently.

## Impact

- API: `apps/api/src/domain/contentRecommendation.ts` and its domain test.
- Web: `apps/web/server/utils/discoveryCache.ts`, the `discovery-cache` middleware and Nitro plugin, and their unit test.
- Existing edge copies are keyed without a theme and are no longer read; they expire within 60 seconds.
- No contract, data, Extension, or Mobile change. The rendered page does not change: in a browser, the painted theme was already correct before this fix.
