# Validation

## Requested outcomes

| Outcome | Result and limits |
| --- | --- |
| Open a public Collection with only its code and show an illustrated prompt until selection | Verified locally in a production Web build. The desktop reading area showed a small book and a localized instruction to choose an article on the left. There was no selected row, article toolbar or article body. On a narrow screen the directory filled the viewport and the prompt stayed hidden. Selection, Back, Forward and reload preserved the expected state. |
| Use the reported single-ID link on the test site | Partial. The pre-change build sent an anonymous visitor to sign-in, and the requester reported a 404. The exact path returned 200 locally with the public data from that Collection. The changed route has yet to be deployed to the test site. |
| Keep the old list, article links and discovery scope | Verified locally. List pagination, legacy redirects, localized article documents and the existing sitemap entries survived the change. External crawling and indexing are outside this check. |

## Running Web checks

On 2026-12-30, ran Nuxt in development and served the production build with Wrangler Pages. Chrome exercised the actual Web middleware, Vue page, routing, history and Web server handlers.

- **Reported input.** Read the public list and one public article anonymously from the test site. Replayed the returned Collection through an isolated local service binding and the matching article response through a browser route. With the reported code, the unprefixed path at 1440 px, English at 390 px and Simplified Chinese at 768 px returned 200. All 44 links appeared in order in the initial HTML and after hydration. No article was requested before selection. The selected article opened with a readable body and Back restored the directory. The replay held data in memory. The screenshots use a separate synthetic Collection.
- **Directory and history.** The main preview used a local Worker with synthetic metadata, local R2 bodies and a stub for legacy redirects. At 1440 px, chose an article, collapsed the sidebar, navigated Back to the open directory and went Forward to the same article. At 390 px, selection focused the reader and hid the directory. Both languages also worked without JavaScript for following a link to the twelfth article and returning. A simulated 502 recovered to an unselected directory on retry.
- **Appearance and input.** Checked light, dark and e-ink in both languages at 1440, 1280, 1024, 769, 768, 600, 440, 390, 360, 320 and 667 × 375 px. The 66 combinations passed 1,692 assertions including illustration alignment, text, decorative SVG accessibility, directory visibility, hit areas and overflow. The prompt gave way to the localized empty message for an empty Collection or a search with no matches. Exercised long and missing fields, an empty open Collection, no results, clearing search, keyboard selection, mobile drawer focus, language changes with a query, reload and reduced motion.
- **HTTP and discovery.** Across 115 local HTTP reads, 2,426 assertions covered the reported code and a short code, explicit and automatic languages, trailing slashes, query handling, localized links, HTML and payload without article bodies, private caching, owner display, missing and closed Collections, upstream failures, both list pages, legacy 302s, standalone snapshots, robots and sitemap XML. A directory uses `noindex, follow`. Opening an article restores its canonical URL and indexing rule even on client-side navigation. The sitemap still lists one unprefixed article link per eligible Collection.
- **Article regression.** The existing reader flows passed 116 browser assertions. Also exercised delayed responses, rapid switching, reload, opening a new tab, guest login prompts, share revocation and retry. With a simulated signed-in session, checked subscription from the directory, switching and returning with the subscription retained, original source links and per-article save behavior.
- **Navigation during loading.** With 700 ms service latency, pressed Back during an outstanding article request, used Forward and selected another article during a directory refresh. At 1280 px in Chinese and 375 px in English, the last selected title, URL, selection and body agreed. Captured three article requests and two directory refreshes per run. Both initial renders made zero client article requests. Neither route transition emitted a sign-in or standalone detail view to `/events`.

## Automated checks

- `pnpm install --frozen-lockfile --prefer-offline`, `pnpm --filter @apps/slax-reader-dweb type`, selection and contracts package type checks, `pnpm web -- typecheck`, the final Web `vue-tsc --noEmit -p .nuxt/tsconfig.app.json` and `pnpm web -- build` passed.
- The two affected Vitest files passed all 19 tests on the revised build. `pnpm web -- test --maxWorkers=2` passed 3,947 tests with three skipped. A happy-dom teardown logged an abort without failing the run.
- ESLint passed on all changed TypeScript and Vue files. `pnpm web -- lint` reported 69 errors and 454 warnings across 153 unchanged files. No reported path overlaps this diff.
- `pnpm icons:check` validated 61 entries, `pnpm icons:test` passed 17 tests, `openspec validate --all --strict` passed 232 items and `git diff --check` passed.

## Local review

- **Bugs** — Rechecked route matching, empty and unavailable states, responsive navigation and browser history. Fixed the canonical URL and stale robots directive when choosing an article from the directory. Rechecked the transition in both directions.
- **Security** — The directory uses the existing public reader projection and requires an open Collection. The new handler makes no article metadata or storage request. Checked a closed Collection as the owner, scoped route matching and private cache headers.
- **Compliance** — Matched the diff to `open-collection-reader-directory` and the four scenarios. The change follows the reader merged in #975. The old list, article membership rules and sitemap remain intact. No package, dependency, generated file or new runtime configuration changed.

## Limits

- **Deployment and discovery.** This task requests a pull request. Reaching the new route on the shared test site requires an approved merge and deployment. The existing anonymous route, a replay of the test site's public data and the built site's robots and sitemap outputs were checked. After deployment, repeat the single-ID request and follow a link on the test site. External indexing requires a crawl of a deployed, indexable site. No indexing request or deployment was made.
- **Accounts.** The requester explicitly approved verification of the public entry with simulated login on 2026-12-30. The local Web preview used test doubles for account, subscription and save responses. PowerSync stayed offline. These checks make no claims about real sign-in, persisted writes, personal library or Extension integration.
- **Devices.** Chrome covered portrait and landscape Web layouts and the 768 px breakpoint. The tests used desktop viewport emulation. Native hardware was unavailable to this Web preview. A connected test device would be needed to exercise physical insets.

## Hands-on acceptance

The change requester tried the implementation at `127.0.0.1:3228` on 2026-12-30 and asked to replace the blank reading area with a small illustration and selection guidance. Added the book drawing and localized instruction, then rechecked navigation and responsive states. On the same day the requester tried the revised build, accepted it and asked to open the PR with public access and simulated sign-in as the verification scope.
