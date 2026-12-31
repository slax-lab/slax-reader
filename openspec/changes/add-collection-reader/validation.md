# Validation

## Requested outcomes

| Outcome | Result and limits |
| --- | --- |
| Separate two-column public reader with convenient switching and unchanged old list | Verified locally on the running Web application, including hands-on acceptance. The new address uses the public Collection code and existing user-bookmark UUID. |
| English and Simplified Chinese | Verified locally for explicit and automatic paths, translations and fallbacks, sharing and the unchanged original document body. |
| Search discovery within the existing Collection scope | Verified in the compiled site for the requester's chosen scope of one unprefixed reader URL per eligible Collection with a readable article. Other public articles are linked in the directory. Actual Google indexing remains unverified because this change has not been deployed. |
| Subscription and saving | Partially verified. The controls, guest sign-in prompts, signed-in request bodies and resulting UI state were checked against local account fixtures. Real account and sync services were unavailable locally. |

## Environment and scope

Tested on 2026-12-30 in the task worktree based on `origin/dev` at `543a5406`. The checks exercised the Web application, its server endpoints, and the API directory and sitemap queries. No deployment or Google submission was performed.

- The API tests used PGlite for the actual PostgreSQL queries. They covered original publication order and the tie-breaker, more than ten articles, soft deletion, unstarred and moderated items, failed captures, non-article items, explicit sharing overrides in both directions, and the existing sitemap threshold. Domain cases exercised anonymous and owner views of open and closed Collections.
- The running Web application used Nuxt on port 3217 and the compiled production profile under local Cloudflare Pages on 3218. A local Worker supplied fictional Collection data, metadata and account states. It stored 15 document bodies in local R2. The live Web server, HTML projection, Vue article renderer, routing, preferences, and sitemap generation were exercised. The local Pages preview used explicit `BACKEND` and `OSS` bindings matching the generated configuration.
- In a separate integration run, a temporary local adapter forwarded directory requests from Pages to the real API content handler, Collection service and repository backed by PGlite. The test supplied Prisma lookup adapters and fixture document metadata. Five server renders exercised the live query, bilingual article 11, a stale translation, changed sharing and a closed Collection. Removing public access to articles 1 and 11 made article 2 the sitemap seed and article 11 a 404. Closing the Collection removed its seed and returned 404 for article 2.
- Headless desktop Chrome used independent anonymous profiles and a synthetic signed-in profile. Browser API responses for login, save, subscription and sync were substituted. No real accounts, external identity providers, payments, production database, production content storage, or third-party analytics were used. Signed-in checks covered request bodies and visible results against the fixture, not real synchronization or persisted production writes. Narrow widths used browser viewports, not physical phones.
- An empty sync token produced expected PowerSync sign-in diagnostics in the signed-in fixture. The local browser harness identified these separately and passed on rerun. Playwright blocked service workers for repeatability. Authenticated library, highlight, comment and Extension bridge smoke checks need a configured account and Extension, which were unavailable in this isolated environment.

## Runtime evidence

| Surface | Exercise and observed result |
| --- | --- |
| Server documents | Read HTML directly without executing JavaScript. Checked automatic, English and Chinese paths with both language preferences, including articles 1, 3, 8, 11 and 12. The body, selected heading, directory anchors, one canonical, localized metadata, language alternates and indexing directives were present. An untranslated headline fell back to the original independently of the Collection translation. |
| Responsive layout | Checked light, dark and e-ink at 1440, 1280, 1024, 769, 768, 600, 441, 390, 360 and 320 px plus 667 × 375 landscape. Long English words, missing fields, large headings and reduced motion were checked at representative widths. No horizontal overflow or overlapping toolbar targets remained. Reviewed screenshots of desktop reading, phone reading and the open drawer. |
| Interactive states | Repeated disabled navigation, empty search, clear, hover, keyboard focus, loading, selection and 404 and 502 states in Chinese at 1440 px and English at 390 px in all three themes. Checked the unchanged standalone snapshot header, body and footer in each case. |
| Visibility | Missing, closed, empty, mismatched, removed and body-less documents returned 404 and noindex without an article preview. An upstream failure returned 502 and noindex. The owner view used the visitor snapshot. Verified the absence of the private fixture tag and storage key. |
| Discovery | The compiled routing manifest included all three reader paths. Checked robots.txt, the sitemap index and the Collection XML. Each seeded Collection retained the three existing list URLs. One public reader URL was added for the eligible Collection and none for the empty Collection. The standalone snapshot retained its noindex meta rule, including on a cache hit. |
| Legacy navigation | Visited pages 1 and 2 of the old list for each language. They kept the ten-item pagination and standalone article links. The old Collection detail URL still returned 302 to the matching standalone URL with the query intact. |
| Navigation | Clicked directory entries, adjacent links and the article footer, reached both boundaries, collapsed and restored the directory, used Back and Forward, and reloaded. Verified the active link, heading, body, address, scroll position and metadata. With a 700 ms fixture delay, rapid selections from item 11 through 8 ended on 8 and the old body was absent during loading. A modified click opened another tab. |
| Search and keyboard | Searched by title and by source, cleared no results, tested composition and Enter, arrow keys, Home, End, Tab, Shift+Tab and Escape. At 768 px and below, tested focus entry and return, closing on selection, and retaining the article on dismissal. |
| Reader actions | Opened the original source, changed text size and theme, switched language without replacing the article body, copied a localized URL without tracking parameters, and restored defaults. Anonymous save and subscribe opened sign-in. A signed-in visitor subscribed and saved after switching articles. The request referenced the selected UUID, subscription persisted across the next switch, and saved state was scoped to the article. |
| Recovery | Simulated a failed read, retried successfully, then revoked the selected public article and verified that the unavailable state did not retain the previous article. |

## Automated checks and review

- `pnpm api -- gen:all` completed without generated drift. `pnpm api -- typecheck` and `pnpm api -- lint` passed. API lint reported 316 pre-existing warnings. The focused repository, authorization and layer architecture run passed all 76 tests.
- `pnpm --filter @slax-reader/selection typecheck`, `pnpm web -- typecheck` and `pnpm web -- build` passed. The four focused Web suites passed all 42 tests. `pnpm web -- test --maxWorkers=1` passed 3,944 tests with 3 skipped.
- ESLint passed on the changed Web TypeScript and Vue files. `pnpm web -- lint` reported 69 errors and 454 warnings. Cross-checking all 153 reported paths against the diff confirmed that every affected file was unchanged.
- Local production checks included 1,152 assertions across 61 HTTP requests, 1,962 responsive assertions across 111 browser configurations and 116 navigation and recovery assertions. Separate browser runs verified authenticated controls and slow navigation.
- `openspec validate --all --strict` passed all 230 items.
- The first application-wide API run exhausted local resources with multiple workers. Subsequent full runs used a single worker. The development port test copies the Node executable into a temporary directory where the Homebrew executable could not locate its shared library. With standalone Node 26.2.0, `pnpm api -- test --maxWorkers=1 --minWorkers=1` passed 4,991 tests with 190 skipped.

## Local review

- Bugs. Corrected overlapping toolbar targets and the signed-in cold start. Rechecked keyboard interactions, fast selection, language changes, deep links and the original list and snapshot.
- Security. Reviewed the visibility predicate, open Collection membership, visitor-only metadata, storage access order, response caching and source URLs. No new dependencies, migrations, credentials or external services were introduced.
- Compliance. Matched `add-collection-reader` against the proposal and scenarios. The internal content handler chooses the requested representation, the existing Collection service formats it, and the repository owns SQL shared by directory and sitemap. The shared predicate preserves the list and search callers. Checked placement, naming and scope. No unrelated edits or outstanding Important findings.

## Human acceptance

The requester approved the discovery sample before implementation. On 2026-12-30, the requester separately confirmed hands-on acceptance of the implemented local reader on port 3217 in the task conversation. The walkthrough covered switching articles, changing the language and opening the narrow-screen directory. The requester asked for no further adjustments.
