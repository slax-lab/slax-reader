# Validation

## Production inputs and mobile replay

The production baseline from 2026-12-07 16:15 through 2026-12-14 16:15 Asia/Shanghai was 440/660 Good LCP and 2,840 ms P75 for `r.slax.com/b/` with bots excluded. The production samples informed the choice of articles and were not measurements of this branch.

On 2026-12-16, Chrome 158 replayed fixed public HTML and same-origin static assets for three URLs using fresh browser contexts, a 390×844 viewport, 4× CPU slowdown, 150 ms network latency, 200 KB/s down and 90 KB/s up. Each article had one warm-up run and five measured pairs with alternating variant order. The local replay blocked cross-origin requests and did not reproduce production cache latency. Both variants used the same SSR and application scripts. The experimental response removed 250 KaTeX rules and font declarations from the shared stylesheet. It went from 123,636 to 94,090 decoded bytes and from 21,438 to 13,016 gzip bytes.

| Fixture | LCP element | LCP P75 original → stripped | Median paired LCP improvement after document first byte | Pairs improved after document first byte |
| --- | --- | ---: | ---: | ---: |
| Short text `db497a79` | Title | 1,212 → 1,204 ms | −21 ms | 2/5 |
| High-traffic text `e55a0121` | Body paragraph | 1,980 → 1,624 ms | 73 ms | 3/5 |
| Original podcast `ea02a6ad` | Intro paragraph | 1,868 → 1,664 ms | 209 ms | 4/5 |

The paired LCP element was the same on every case. Differences for the high-traffic article varied from −293 to +672 ms. The short and high-traffic text results were inconclusive. The podcast had the clearest repeated benefit and supported testing a conditional stylesheet in the actual build. The sample supports the local implementation decision. A production lift still requires the existing field-cohort acceptance window.

## Matched production builds

On December 16, the same production profile, placeholder public configuration and loopback origins were used to build Web from clean dev at `9063c1b66` and from this branch. In a fresh 390 × 844 Chrome context with service workers blocked, the same plain visitor article loaded 69 JavaScript and 13 CSS assets in each build. We collected unique same-origin JS and CSS responses with status 200 through 1.2 seconds after the Vue app was available. We gzipped each corresponding build file individually and summed the sizes.

| Loaded assets | dev | Branch | Difference |
| --- | ---: | ---: | ---: |
| JavaScript | 445,647 B | 445,647 B | 0 B |
| CSS | 51,704 B | 43,322 B | −8,382 B |

Both sets of loaded scripts contained the parse5 marker `unexpected-null-character`. The existing article image processor already imports parse5. These local asset totals are separate from the stripped-CSS experiment above. They do not measure CPU or field LCP.

The client manifest provides the published filename for SSR and disables the speculative KaTeX preload. The initial plain HTML contained neither a KaTeX link nor a preload hint. A formula document linked the stylesheet on both the first cache store and a validated hit. CSS and a referenced WOFF2 font returned HTTP 200.

## Image follow-up

A fresh mobile-sized Chrome context in HKG used Network CDP to read the selected image's response despite cross-origin Resource Timing restrictions. Each document contained one matching eager, high-priority image.

| Article | Image response wait after request send | First to last byte | Content length |
| --- | ---: | ---: | ---: |
| `d12e0a26` | 251 ms | 40 ms | 85,047 B |
| `3bc84c05` | 68 ms | 34 ms | 86,178 B |
| `9e57e546` | 36 ms | 35 ms | 33,510 B |

The HTTP probe did not reproduce the original multi-second waits. All three replied with `HIT-SLAX-CACHE: 1`, which is shared by cacheable branches. Image Cache API, R2 and upstream attribution still needs a branch-specific observation.

## Document first-byte follow-up

The December 15 natural desktop document Ray `a6a5b765f83a278a-PRG` measured 2,003 ms in Cloudflare HTTP origin timing and 1,490 ms inside Pages. Its cold SSR metadata request took 788 ms and the subsequent R2 object lookup took 675 ms. Nested within metadata, `core-fetch` took 686 ms and Core itself measured 337 ms. Two natural mobile samples measured 2,318 and 1,770 ms of HTTP origin time while their `core-fetch` durations were 372 and 219 ms. Both mobile samples missed the Pages live capture. The document investigation needs natural mobile requests with complete Web, Edge and Core timings for a cache hit and a cache miss before assigning a bottleneck.

## December 16 review and recovery on 9063c1b66

The initial checks tested eventual visibility. They missed both a transient duplicate on navigation and an existing spacing problem. With a 600 ms delay on newly requested CSS, the same 390 px synthetic article showed zero duplicate frames on dev and 26 in the recovered implementation. The desktop AI outline showed 39 unstyled frames. The settled screenshots of the superscript spacing issue were byte-identical across the two builds.

The fix retains the loaded sheet for the document. A production-profile Pages build with synthetic metadata, local R2, the real SSR and cache paths, and Chrome showed zero duplicate frames in the delayed article comparison and zero unstyled frames for the delayed outline. The first client formula had a 1 px clipped MathML box. The inline expression measured 94 px after font loading and its operators and superscripts no longer overlapped. The browser regression test compares settled formula widths after the fonts are ready on both hydrated and client-navigated articles.

A separate development fixture mounted the real SnapshotChatPanel and MarkdownText together in Chrome with a simulated two-part SSE response from the chat endpoint. When the stylesheet was delayed 600 ms, the first chat frame displayed native math only (72 px MathML, 0 px visual copy). The final frame displayed styled math (1 px MathML, 87 px visual copy). No frame displayed both. The two panels shared one additional CSS request. The development server had injected two asset requests at startup. Initial request counts for public articles are checked in the production build only.

The legacy `ChatBot.vue` stream has unit coverage only. The owner and local-first reader paths were inspected without an authenticated session. Both use the same article body from page data, with local title and alias overrides. The test fixture only exercised visitor articles.

**Partial for field LCP.** The original replay logs give median FCP of 1,180 → 1,044 ms for short text, 1,156 → 1,088 ms for high-traffic text and 1,276 → 1,204 ms for the podcast. The implementation decision was based on the podcast pairs. The 70% Good targets require post-release samples for each family. No real authenticated chat, generation, billing, highlights, comments or Extension bridge were exercised because the fixture has no live account or backend. No production performance claim follows from these local checks.

`node apps/web/tests/fixtures/article-loading/katex-browser-harness.mjs` passed using the local production-profile build. Delayed (600 ms), aborted, stalled, outline and hydrated navigation cases each made one CSS request with no duplicate frames. During both failure cases native math was visible (84 px) while the duplicate was hidden (0 px). The stalled request was then released and styles took effect. The fixture checks the relative horizontal positions of the first variable and operator on all three no-JavaScript layouts. The CSS and font were fetched from the built assets, and the initial plain document had no KaTeX request. Visit logging failed in the local fixture without analytics services.

## Local pre-push review

- Bugs. Navigation waits for the sheet up to one second. A failed request leaves native MathML visible, suppresses repeat requests from Markdown chunks in this document and allows the next formula article to retry. A loader test exercises this sequence. The two chat components guard browser APIs during SSR.
- Security. Article content only selects whether to include a fixed build asset. The stylesheet URL contains no article data, account data or credentials.
- Compliance. The behavior matches the approved public article proposal. The browser fixture exercises the built reader, and gaps are recorded here. Claude Opus 5.5 requested the build comparison above, updated verification records and hands-on acceptance. Its follow-up review found no remaining Important issues. The existing ChatBot test setup calls `vi.clearAllMocks()` before each case, including the new loader mock.

## Hands-on acceptance

On December 16, 2026, the requester personally exercised the local production-profile preview and confirmed that the formula displayed correctly. The preview exposed the plain-to-formula client transition with the KaTeX response delayed by 600 ms. The fix before acceptance removed the duplicate formula and restored inline spacing and superscript positioning. The requester authorized a draft PR after review.

## Final checks

- The default Web suite had one timeout while importing Nuxt auto-imports in useSlaxRoutes.spec.ts. All six tests in that file passed in isolation at the default timeout. During two simultaneous production builds, setup hooks also timed out in a focused run of the span processor and offline reader suites. The seven focused suites passed all 157 tests with two workers and default timeouts. `pnpm --filter @apps/slax-reader-dweb exec vitest run --maxWorkers=5 --testTimeout=30000` passed 3,706 tests with three skipped. No repository test limits were changed. The run logged the existing happy-dom teardown warning.
- Web `vue-tsc --noEmit -p .nuxt/tsconfig.app.json` passed. Targeted ESLint on changed Vue, TypeScript and browser harness files reported zero errors and 46 warnings in existing chat code and tests. An unscoped lint invocation also reported unrelated repository errors. Strict OpenSpec validation passed 193 items.
- `SLAX_ENV=production pnpm web -- build` used loopback origins and placeholder public configuration. The saved-text offline check passed with the emitted production service worker. A local Worker RPC stub resolved two synthetic share codes. Both returned 302 to the canonical article and 200 for the article. Only the math article linked the stylesheet. Direct navigation into the legacy share Vue page via a synthetic client router call did not produce a body in the fixture, so that path remains unverified.
