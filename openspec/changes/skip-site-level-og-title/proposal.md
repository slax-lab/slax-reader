# Skip a site-level og:title when the page title is more specific

## Why

ReadFriends article pages are a single-page app. On every page, the server HTML keeps `og:title` set to the site slogan, `ReadFriends — 值得长期跟踪的英文专栏`. After the page loads, its script sets `document.title` to `<article title> · ReadFriends`. The extension sends the rendered HTML, so the saved `<title>` contains the article title. The title parser always prefers `og:title`, so the bookmark title becomes the slogan. The reported example is `https://readfriends.com/watching/art_bc2d8f119b6a40d05f`, whose article title is "Who Killed the AI Trade?".

## What Changes

- Treat `og:title` as site-level when `og:site_name` is present and `og:title` equals the site name, or starts with the site name followed by a title separator.
- For a site-level `og:title`, use the existing fallback order (`meta[name="title"]`, `<title>`, the raw document title, the supplied title). Remove a trailing separator and site name from that fallback. If no fallback remains, keep `og:title`.
- Keep the current behavior for every other page. Suffix removal does not apply to an ordinary `og:title` or to pages without `og:site_name`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `dynamic-article-capture` — The parser does not save a site-level `og:title` when the page has a more specific title.

## Impact

The change is limited to `titleParserHandle` in `apps/api/src/utils/parserUtils/index.ts`. All regular parse paths call this function. Stored bookmarks are not migrated. A recapture of an affected page gets the corrected title. A comparison over 120 live pages from 103 sites changed only the ReadFriends page.

A separate gap stays out of scope: the client-parse path in `urlParser.ts` passes an empty supplied title instead of the queued `targetTitle`.

## Approval

The change requester reviewed this approach in conversation on 2026-12-17, including the comparison over live pages. They asked for the fix and the test run.
