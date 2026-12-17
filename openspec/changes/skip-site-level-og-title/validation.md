# Verification

## Scope and outcome

Requested outcome: a saved ReadFriends article shows its article title instead of the site slogan. Result: partial. The parser returns the correct title for the reported page's real head and the rendered title. A full save through the extension and the local API was not exercised.

## Evidence

- Root cause: the live page `https://readfriends.com/watching/art_bc2d8f119b6a40d05f` serves `og:site_name` `ReadFriends` and `og:title` `ReadFriends — 值得长期跟踪的英文专栏`. Its `ReaderWorkbench` bundle sets `document.title` to `<article title> · ReadFriends`. The public share page of the saved bookmark shows the slogan as its title and "Who Killed the AI Trade?" as the first body heading.
- Before the fix, `ContentParser.parse` on the live head with the rendered `<title>` and the shared article body returned `ReadFriends — 值得长期跟踪的英文专栏`. After the fix, it returns `Who Killed the AI Trade?` (regression test `returns the parsed article title for a client-captured ReadFriends page`).
- Live-page comparison on 2026-12-17: 129 URLs from Hacker News, Lobsters, V2EX and other feeds plus 40 common sites (103 hosts). 120 pages returned usable HTML, and 62 of them had `og:site_name`. With the real `titleParserHandle`, only the ReadFriends page changed. These were server-fetched pages, not rendered extension captures, so ReadFriends changed to `ReadFriends` there. Applying suffix removal to every page would have changed 12 pages, including `Home - BBC News` to `Home`, so this change does not do that.

## Automated checks

- `pnpm --dir apps/api exec vitest run test/utils/titleParser.test.ts`: 4 of 9 tests failed before the fix and all 9 passed after it.
- `pnpm --dir apps/api exec vitest run --config vitest.config.ts`: 299 files passed and 21 were skipped. 4,845 tests passed and 171 were skipped. The Prisma clients were generated with the CI generation-only database URLs.
- `pnpm --dir apps/api typecheck` passed.
- `pnpm --dir apps/api exec eslint src/utils/parserUtils/index.ts` passed.

## Declared gaps

- The extension save flow against a local API, queue and storage was not exercised. Real dependencies: live ReadFriends HTML and the parser. Substituted: the rendered `<title>` was set from the site's script logic, and the body came from the existing public share page.
- Existing bookmarks keep their stored titles until a recapture.
