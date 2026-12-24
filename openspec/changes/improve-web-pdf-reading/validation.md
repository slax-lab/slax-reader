# Web PDF reading validation

Worktree branch `feat/improve-web-pdf-reading` initially used `5cef342f` and was updated to `bd78b9ee` before submission. The requester approved implementation for desktop Web and explicitly excluded historical data repair. Existing explicit duplicate-save behavior remains available. No backfill, private production data access, package version change or deployment was performed.

## Requested outcomes

| Outcome | Result | Evidence and limits |
| --- | --- | --- |
| Newly saved files show a meaningful title | Partial | Both extraction paths produced all seven expected titles in the generated PDF corpus. The separate short Chinese heading passed in synthetic geometry. A page without selectable text fell back. This small synthetic sample cannot establish real-world accuracy. Existing title aliases and legacy content reads are covered by tests. Live list, sync, search and share projections remain unverified. |
| Avoid long waits and blank opening frames | Partial | Vue tests held back the descriptor and reader import, verified a continuous status and retry, and exercised HTML hydration. Viewer tests delayed a draw, kept offscreen paints from signaling readiness, and verified failure and retry. Real PDF.js rendered first and last pages in Node. No browser latency or frame target has been established. |
| Avoid jumping or flashing during multiline desktop drags | Partial | Native mouse selection kept separate bands on the reported paragraph in Chrome. The custom endpoint prototype failed two-column testing and was removed. No exhaustive frame or cross-browser claim. |
| Leave historical records alone | Verified in tested paths | Reads rechecked authorization and made no metadata or storage writes. Old extraction records and partial geometry were accepted. A new object records its title strategy to prevent an explicit duplicate save from reinstating an export label. No migration or repair job was introduced. |
| Browser coverage | Partial | Earlier agent runs used Node canvas. Subsequent Chrome and requester checks are recorded below. |

## Initial checks before the desktop comparison

- API Vitest ran nine suites with two workers, source and test aliases, decorators enabled, configuration loading disabled and Vite environment loading disabled. All 201 tests passed. The suites covered `pdf`, `pdfTitle`, `pdfReadingCorpus`, `pdfBookmarks`, `pdfMarks`, `pdfPaper`, `contentPdf`, `contentDetail` and `layerArchitecture`. This included 45 architecture checks. PDF.js logged a font-data warning on synthetic files and the invalid-file test logged its expected extraction failure.
- The API tests used real PDF parsing, handler entry points and range handling with isolated repositories, R2 objects, identity providers and network responses. Public identifier matching, failures and upload privacy were exercised with stubbed responses. No real registry, account or external document was used.
- Web ran `vitest run` in the Nuxt project with two workers for PDF components, file proxy, article loading, hydration, local-first adapters and Dweb article selection. All 110 tests in 13 suites passed. A subsequent isolated rerun of the nine PDF suites with two additional gesture cases passed 67 tests. These test counts overlap. The Web tests used happy-dom, simulated layout and page views, and real PDF.js viewport conversion.
- `tsc --project tsconfig.json --noEmit --incremental false` in API, `tsc --noEmit` in contracts including consumer fixtures, the selection package build, Nuxt prepare and `vue-tsc --noEmit -p .nuxt/tsconfig.app.json` passed. The standalone Nuxt server config omits the Worker globals. It reports four diagnostics for HTMLRewriter and its callbacks in unchanged `server/utils/webArticleBody.ts`. Checking the same server project with the checked-in `apps/web/worker-configuration.d.ts` included produced zero diagnostics.
- The aggregate API generator encountered an IPC permission error in the tsx CLI. Prisma model generation and the cron, consumer, router and DI scripts were run separately using the repository scripts and Node's tsx loader. No generated changes resulted. Wrangler runtime type generation still failed with a loopback listen permission error after an elevated retry. The existing Worker declarations were left in place.
- `node --check apps/web/tests/fixtures/pdf-reading/baseline.mjs`, `git diff --check` and `openspec validate --all --strict` passed. Strict validation covered 191 items.
- Local review followed REVIEW.md for the matching PDF capability and checked layer ownership, public lookup restrictions, request authentication, response headers, stale draws, alias preservation, selection ownership, compatibility and scope. Fixes included explicit authorization precedence, private errors, retaining accepted titles on repeated saves, a column-entry buffer and late page sizes. No proposal archive or pull request was created.

## Running component evidence

A small-model agent ran the synthetic PDF generator with Node 22.22.3, PDF.js 6.4.299 and @napi-rs/canvas 1.0.10. The first and last page text included the expected page numbers and four text runs in each case.

| Pages | Bytes | Non-white pixels on first and last pages |
| --- | --- | --- |
| 2 | 1,092 | 3,302 and 3,322 |
| 500 | 197,529 | 3,302 and 3,448 |
| 2 | 50,328,725 | 3,302 and 3,322 |

The near-limit file contains an unreferenced padding stream. It tests file size only. In a separate in-memory operator-list experiment a 1.27 MB document needed 20 requests at 64 KiB versus 5 at 256 KiB. A sparse 2.40 MB document needed two requests at both sizes but consumed 108,401 versus 305,009 bytes. The initial cutovers of 512 KiB for streaming and 2 MiB for smaller range chunks are provisional. No network or user-perceived speedup is inferred from these observations.

## Open verification

- The system Chrome process exited with SIGABRT. Playwright's browser download failed DNS resolution even after retry. The in-app browser disallowed the local file protocol. The environment denied loopback listeners. The isolated fixture and instructions are in `apps/web/tests/fixtures/pdf-reading/`.
- No matched cold-open runs, network P50/P75, frame recordings, screenshots or authenticated browser sessions were obtained. Chrome, Firefox, Safari, mobile devices, 320 px, 768 px and desktop widths in light, dark and e-ink are all unverified. Actual keyboard and touch selection, edge scrolling, clipboard, note restoration, AI quotes and panel-resize continuity still need live verification.
- Human acceptance and browser checks were pending at this stage. See the final verification below.

## Follow-up test run

- The concurrent API and Nuxt runs had two timeouts. The API 500-page extraction case took about 5.5 seconds against a 5-second limit. The Nuxt setup hook for DwebArticleSelection exceeded 30 seconds before its 26 tests ran. No timeout settings were changed.
- Repeating the nine API suites separately passed 201 of 201, including the 500-page case in 416 ms. Web passed 86 tests on the first run and the 26 remaining tests when run separately with one worker. This accounts for all 112 current Web cases across runs.
- A temporary Node harness used the worktree's InlinePdfViewer, ThemedPdfPageView, mouse selection and geometry modules, the actual PDF.js EventBus, PDFPageView and text layer, happy-dom and native canvas. It simulated layout and pointer events. A 500-page two-column fixture rendered page 1, jumped to 500, returned to 1 and zoomed to 150%. Both sampled pages had ink, the expected text and five mounted views. Initial visiblepaint followed pagerendered. The previous canvas remained attached immediately after the zoom request and the new render completed.
- Forward and reverse drags each sampled 60 animation callbacks with a 200 ms pause halfway. Both yielded the expected two left-column lines. There were zero missing or replaced overlay roots after the first highlight and zero samples containing the right column. This checks DOM state, without measuring browser compositing or visible flicker.
- The small-model browser runner retried the Playwright suite. System Chrome exited with SIGABRT before navigation. The local HTTP listener also failed with EPERM after an elevated retry. The small-model PDF.js canvas checks passed again for two pages, 500 pages and the padded near-limit fixture. Browser acceptance and network timings remain open.

## Authorized file delivery

All reads use the same-origin Web PDF route. An optional CloudFront relay with first-chunk racing was built and later removed at the requester's direction. No distribution was provisioned and no PDF was sent to an external host. The reader starts work on open. There is no save-time first-page package or historical rewrite.

### Storage and authorization

- The normal full and single-range GET paths used one mocked R2 GET with the real bucket client and bookmark service. The previous implementation issued HEAD and GET. HEAD requests and malformed ranges used metadata only. A rejected end beyond EOF exposed an empty 206 in an intermediate build. The fixed path rechecks size on R2 error 10039, retries a valid clipped interval and returns 416 for an unsatisfiable interval.
- A small-model comparison against the previous HEAD-first implementation matched 158 of 160 injected cases. The two differences required a working HEAD, failing GETs with an unclassified storage error and an offset beyond EOF. The previous version returned 416 before GET. The new version propagates that storage failure. Explicit range errors, missing files and authorization denials were checked separately.

### Paired component trials

The comparison changed only the transport. The control used the worktree's previous PDF.js URL loader with the same file size thresholds. The candidate used the new transfer module, starting the first and aligned final ranges concurrently. Both used one GET for small files. The harness ran PDF.js 6.4.299, InlinePdfViewer, the themed page view, happy-dom and native canvas with a simulated 50 ms delay per request and 20 Mbit/s shared capacity. A cancelled probe counted as a request. Bytes count delivered body data only. The grouped fixtures vary PDF object order and were generated solely for the study.

Five alternating runs per method and fixture yielded 90 trials after warm-up. Times in ms are the median and nearest-rank P75 at the page-one `visiblepaint` event. Requests and bytes are medians at the same event. Each pair lists control then candidate. This is a component event under simulated layout, with no browser compositor, TLS, live storage or real network.

| Generated fixture | File bytes | Median ms | P75 ms | Requests | Delivered bytes, both |
| --- | ---: | ---: | ---: | ---: | ---: |
| Small | 115,559 | 127 → 128 | 128 → 130 | 1 → 1 | 115,559 |
| Paper | 1,361,544 | 808 → 704 | 811 → 716 | 7 → 6 | 1,361,544 |
| Large front image | 1,161,960 | 954 → 815 | 957 → 831 | 5 → 4 | 1,161,960 |
| Large | 3,991,847 | 1,147 → 1,035 | 1,149 → 1,036 | 34 → 33 | 2,156,839 |
| Scan | 6,828,989 | 916 → 804 | 929 → 815 | 13 → 12 | 1,258,429 |
| 500 pages | 873,874 | 385 → 263 | 385 → 267 | 3 → 2 | 349,586 |
| Paper, grouped | 1,361,544 | 342 → 234 | 356 → 240 | 3 → 2 | 312,968 |
| Large, grouped | 3,991,847 | 439 → 321 | 445 → 323 | 5 → 4 | 256,295 |
| Scan, grouped | 6,828,989 | 706 → 581 | 709 → 583 | 5 → 4 | 734,141 |

Page-one pixel and text digests matched within each fixture. A separate zero-delay run included a 50,578,013-byte fixture. Through page two it issued 44 requests with the control and 43 with the candidate, with matching delivered bytes and page-one digests. A small file stayed at one request. The eight ranged fixtures above each saved one request. Some documents still needed every byte to render the first page.

### Fixed larger chunks

The same harness compared the current thresholds with 512 KiB chunks, 1 MiB chunks and one full GET for every file above 512 KiB. Three alternating runs per method and fixture were taken at 50 ms and 200 ms per request with 20 Mbit/s, and at 200 ms with 100 Mbit/s. Page-one pixel digests matched for every method. Median page-one `visiblepaint` in ms at 50 ms and 20 Mbit/s:

| Generated fixture | Current | 512 KiB | 1 MiB | Full GET |
| --- | ---: | ---: | ---: | ---: |
| Paper | 699 | 710 | 660 | 671 |
| Large front image | 766 | 722 | 669 | 673 |
| Large | 1,019 | 1,761 | 1,754 | 1,784 |
| Scan | 758 | 2,317 | 2,951 | 3,016 |
| 500 pages | 250 | 456 | 467 | 467 |
| Paper, grouped | 225 | 435 | 657 | 668 |
| Large, grouped | 308 | 440 | 865 | 1,786 |
| Scan, grouped | 541 | 648 | 796 | 3,034 |

1 MiB chunks helped only files between 1 and 2 MiB whose first page needs most of the bytes, by 40–100 ms at 50 ms and up to 400 ms at 200 ms. Files whose first page needs a small part of the bytes became slower, up to four times for the scan, because every miss fetched a whole aligned block. At 200 ms and 100 Mbit/s the large and scan fixtures were still 150–230 ms slower than the current thresholds. No fixed size was faster on every fixture, so the current thresholds stay.

### Follow-up checks and gaps

- Nine API suites passed 211 tests including the layer architecture check. Ten Web suites passed 97 tests. These are overlapping reruns of the affected suites. API TypeScript, Web app type checking, targeted lint checks and fixture syntax passed.
- Local review covered authorization on both routes, private no-store headers, range clipping, response validation, cancellation and transfer cost. Strict OpenSpec validation passed all 191 items. No generated source was hand-edited.
- In this environment Chrome still aborted before navigation and the environment denied local listeners, including the one needed by Wrangler for runtime type generation. Cold-open network timings against live R2, visible flicker and hands-on acceptance were unverified in that run.

### Desktop Chrome comparison on 2026-12-23

The local Nuxt preview used a temporary copy of the Web worktree, generated PDF fixtures, a local Range handler and in-memory mark actions. The preview displayed each reader's selected passage after release. The test compared the reader at 5cef342f, the working version and a temporary variant that disabled the custom mouse handler and retained the transparent line breaks, native selection and new loading path. The latter is a preview only.

- **Important — incorrect desktop selection.** In Chrome on macOS with the light theme, drag inside the left column of the three-page, 6,981-byte Chinese report from “讨论跨行选择” through “而不是跳到另一个文”. The working reader inserted the right-column line beginning “实验使用 PDF.js 6.4” before the third line. Both native variants kept the selection in the left column. Their whitespace differed. The temporary variant's mock comment quoted the same text as its selection preview.
- Moving the release point farther right into whitespace on the same short line made the custom reader drop the third line. In separate attempts ending in whitespace the native readers did not reliably open the action menu. All three displayed actions when the drag ended on text. These checks do not establish flicker-free dragging or frame timing.
- **Title gap.** The API metadata pass on the Chinese sample fell back to the filename. The parser reported a missing CMap URL and returned zero first-page items. Supplying the installed PDF.js character maps and standard fonts in a local diagnostic produced 68 items and the heading “年度研究报告”. The Web reader could render and select the text. The English Word export fixture yielded its full two-line heading.
- The focused API run passed 166 tests across eight suites. The isolated Web copy passed 88 tests across ten suites after Nuxt preparation and allowing Vite to resolve workspace dependencies. Counts overlap earlier runs. The mock returned 200 for the page and 206 for a 65,536-byte request.
- No production credentials or storage were required. The mock does not verify authenticated saving, live R2 timing, other browsers, theme and width coverage or human acceptance. Tasks 4.2, 4.3 and 5.4 remain open.

### Dense list selection on 2026-12-23

The public 20-page report *How Employment is Changing at Anthropic* (2,042,091 bytes) was opened in the Web article route in a local production build. The preview used the public visitor response and live PDF ranges without forwarding credentials. The default preview used native mouse selection with the updated reader. The worktree at that point still used the custom desktop handler, now removed.

- On page 2, the third list item under Key Findings has 11 pt text on 15 pt baselines. The comparison paragraph on page 3 has 18 pt baselines. On macOS Chrome at device scale 2, the scoped PDF.js border won the stylesheet cascade and left a 754 × 981 CSS pixel canvas under a 772 × 999 text layer. The native range measured 19 pixels high against 18.88 pixels between lines.
- With the reader page rule taking precedence, both layers measured 772 × 999. The first list line's horizontal error against the PDF coordinates fell from 3.72 to 0.01 CSS pixels. Clipping selection paint to the 13.88 pixel run box left about 5 pixels between lines.
- Dragging over five lines across the two list items in Chrome showed distinct bands, an aligned bullet and a Copy menu. Reversing the same drag selected identical text. The LAN build reproduced the same selected text without the local diagnostic display.
- The native preview used the light theme. The discarded mouse prototype and its SVG tests are excluded from the final counts.

## Submission verification on 2026-12-24

- **Hands-on acceptance completed before submission.** The requester tested the LAN article reader on December 23, 2026 and reported that the selection bands merged in the dense list. After the canvas alignment and text-run clipping fix, the requester personally repeated the drag on the corrected running page **before requesting this PR**. They confirmed on December 24 that the lines were separated and the result was acceptable. The separate Chrome replay below is additional evidence. The initial submission omitted the human retest. The requester clarified the timing and outcome during review. Task 5.4 remains open for the full theme and viewport matrix only.
- **Same-page comparison.** Chrome 159.0.8154.113 on macOS, light theme, 1440 × 960 viewport, device scale 2. Replayed the public article response and the original report through local HTTP interception in the article preview. The same five-line drag on page 2 selected 322 characters on each side. The old 754 × 981 canvas was smaller than the 772 × 999 text layer. With the correction they matched at 772 × 999 and the line bands had visible gaps. PR screenshots capture this state during the drag.
- **Chrome component runs.** Ran `apps/web/tests/fixtures/pdf-reading/baseline.mjs` with `SLAX_CHROME=1` and `SLAX_BYTES=1048576`, once against `SLAX_BASELINE=origin/dev`, once against this change and once with `SLAX_PAGES=500`. In the 1,045,651-byte two-page fixture the base made three requests and the new reader made two. Fulfilled lengths totaled 1,173,798 and 521,363 bytes respectively, including any canceled responses. Forward and reverse selected the same two lines without the adjacent column. Deliberate entry selected the next column. The 1,242,088-byte long fixture painted page 500 with its text layer, five mounted views and two canvases at the final observation. These isolated responses do not measure production latency.
- **Tests.** `pnpm api -- test test/domain/pdf test/flow/content/contentDetail.test.ts test/handler/http/contentPdf.test.ts test/script/layerArchitecture.test.ts` passed 211 tests. Web Vitest passed 79 tests across the Article PDF suites, article loading and the PDF route. Counts exclude removed prototype tests. API and contract TypeScript, selection build, Nuxt prepare, Web app type checking and Web ESLint passed. API ESLint reported warnings, no errors. Regenerated Prisma clients with placeholder database URLs. Worker runtime generation with the checked-in example configuration and repository formatting left no tracked diff. Strict OpenSpec validation passed 216 of 216 items after syncing dev.
- **Review.** Checked the diff against the PDF capability for bugs, security and compliance per REVIEW.md. The service authenticates and authorizes every range, repository code owns R2 operations, and the external lookup accepts only public identifiers with bounded responses. Reviewed alias precedence, legacy reads, the optional contract field, byte validation, cancellation, stale paint events, mounted view limits, native selection and annotation geometry. Removed the competing gesture implementation and excluded preview routes and temporary files. The existing application versions stay unchanged by agreement.
- **Gaps.** No authenticated end-to-end save, revocation or notes reload with live storage. R2 and the public registries were substituted in tests. No production cold-open P75, exhaustive flicker trace, native Safari, Firefox, touch device or complete theme and width matrix. Some Chinese PDFs with missing character maps still fall back to the filename. The original test stages above are chronological, and their checks overlap.

### Review follow-up on December 24

The requester confirmed the pre-submission retest described above, resolving the missing acceptance evidence. The second finding concerned the background color of pages created after a theme change. In PDF.js 6.4.299 the standalone `PDFPageView` constructor applies `pageColors.background` to the container's `--page-bg-color`. The inline reader supplies the live colors and a new slot as that container. A Chrome 159 run of the 500-page fixture with the actual themed page view switched to dark paper and jumped to page 500, then restored original colors and jumped back to page 1. All five new slots on pages 496–500 had `#141210`, and all five recreated slots on pages 1–5 had `#ffffff`. No extra style write was needed. This follow-up changes documentation only.
