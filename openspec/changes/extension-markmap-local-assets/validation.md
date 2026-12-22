# Validation

## Requested outcomes

| Outcome | Result | Evidence |
| --- | --- | --- |
| Local formula and code rendering | Verified | Chromium installed the final ZIP and opened a fixture bookmark in the native Extension sidebar. The packaged fonts loaded, inline and display math rendered, syntax tokens had a different color from plain code, and anchor and zoom controls worked. The browser blocked remote script, stylesheet and font requests and observed none. |
| Remove the Markmap remote script path | Verified | The production ZIP excludes the Markmap CDN script paths, script insertion call, and unused script preloader that appear in earlier builds. The Chromium fixture blocked external assets by policy and reported zero external requests and zero CSP violations while rendering the map. |
| Remove the PDF.js CDN worker and remote WASM paths and preserve PDF saves | Verified | Chromium installed the rebuilt 1.17.12 ZIP. The PDF title appeared during upload and after save, the fixture received the original basename and every original byte exactly once, and the popup opened the returned snapshot URL. The run observed zero HTTP(S) script or WASM requests. |
| Check other remote executable paths in the ZIP | Verified by static inspection | Reviewed all packaged JavaScript and HTML entry points, executable references, dynamic imports, worker creation, manifest permissions and resource declarations. No reachable remote script or WASM load was identified in the inspected extension paths. Chrome Web Store review has yet to run on the corrected build. |
| Measure download-size impact | Verified | Both builds used the production release command with the same synthetic public configuration and dependency versions. |

## Commands and browser exercise

The change requester approved the Extension version increase from 1.17.11 to 1.17.12.

- `pnpm --filter @apps/slax-reader-extensions compile` and ESLint on the changed Extension files passed.
- `pnpm extension -- test` passed with 184 tests, including the three new parser regressions. Six existing tests were skipped.
- `pnpm --filter @apps/slax-reader-extensions build:vendor` and a Chrome development build using the generated vendor bundle passed.
- `pnpm --filter @slax-reader/contracts typecheck` and `pnpm --filter @slax-reader/selection typecheck` passed.
- `pnpm test:extension-tooling` passed all 18 tests.
- `tooling/extension-release.mjs` produced and validated the production ZIP from an isolated copy with synthetic public URLs and no production session. The isolated copy avoided a local filesystem restriction on cleaning the release scratch directory under the checkout.
- Chromium rendered inline math, a display fraction, highlighted JavaScript, and escaped unknown-language source at 620 px and 360 px in the Extension's dark profile. The fixture used the compiled Vue component and stylesheet extracted from the ZIP, with browser API stubs and local Markdown in place of the account and AI services. Clicking the anchor emitted `anchor_1`, and zoom changed the scale from 0.687 to 1.030 at the narrow width. The runtime used local renderer assets exclusively.
- Installed the final ZIP for a second smoke test in Chromium. The native sidebar used a stubbed offscreen bridge transport to locate a fixture bookmark and fetched its summary through an intercepted API request. Verified the visible formulas, local KaTeX font loads, highlighted code, anchor, zoom and layout at 1440 px and 768 px. The fixture observed no external scripts, stylesheets or fonts. Live services were outside this fixture.
- Captured the target branch baseline and corrected release with the same fixture summary in the fixed-dark Extension profile at 1440 px. Chromium blocked the baseline KaTeX and Highlight.js script insertions with CSP. The corrected build rendered both formulas and highlighted JavaScript without those insertions.

## PDF browser verification

- Installed the unpacked 1.17.12 ZIP after removing the remote WASM paths in Chrome for Testing 152.0.7977.42. Opened `archive-title-test.pdf` through the browser and saved it via the native toolbar popup. A synthetic session cookie and mocked Web/API endpoints isolated account and backend behavior. While upload was paused and after the acknowledgement, the title was `Extension PDF metadata title`. The fixture received a single upload with the original filename and identical bytes, and the popup opened the returned snapshot URL. The browser recorded zero external script or WASM requests.
- The complete `apps/extension/tests/pdf-browser.mjs` suite passed in an isolated checkout with the normal bundled content script and a real Chromium extension runtime. Runs from the development checkout with the locally generated vendor bundle reached the successful title and save assertions, then failed the final file-permission re-enable scenario at content-script injection. The production archive does not use the development vendor bundle.
- Validated the ZIP integrity with `unzip -tq` and inspected all 12 HTML and JavaScript entries. Its SHA-256 is `011c4f31e60323ff821045bdcd59bb643e9641349ae536549c4aa64c2b42a64c`.

## ZIP review

- The Markmap CDN script paths, script insertion code, and script preloader are absent. The Markmap URL builder still contains jsDelivr and unpkg provider strings. Those strings do not cause the shipped mind-map renderer to load executable code.
- All 12 HTML script references and JavaScript module imports point to packaged files. The PDF.js chunk keeps the embedded worker handler. The CDN wrapper, external worker creation, `qcms_bg.wasm` loader, public WASM URL resolution, and WASM case in the binary data factory are absent.
- The PDF.js chunk still has local PostScript-to-WASM compilation for PDF rendering. The WebAssembly constructor receives locally generated bytes. The embedded image decoder stubs retain WASM filenames as strings and have no fetch or dynamic import call for those files.
- HTTP requests used by the existing Web bridge, application APIs, analytics and content capture were checked separately from executable loads. This change keeps those interfaces and the extension-page script policy.

## Package size

| Production build | ZIP bytes |
| --- | ---: |
| Baseline at `origin/dev` commit `38d954c97` | 1,455,293 |
| Fixed 1.17.12 | 1,684,949 |
| Increase | 229,656 bytes (224.27 KiB, 15.78%) |

The stylesheet contains 20 WOFF2 fonts. Its compressed ZIP entry increased by 265,523 bytes, while the content JavaScript entry decreased by 34,710 bytes. The current minimum browser supports WOFF2. Removing the remote WASM routes reduced the ZIP by 771 bytes compared with the previous 1.17.12 build.

## Watch-mode integration and additional RHC review

- Ran the real WXT development server on port 3001 and loaded its unpacked MV3 1.17.12 build in a disposable Chrome for Testing 152.0.7977.42 profile. A loopback Web page hosted the test bridge, a loopback API served the summary and accepted PDF bytes, and a separate local origin served the bookmarked article. The local Docker daemon was unavailable. The fixture substituted account, Web, API and PowerSync data for this exercise.
- Verified the native sidebar with inline and display formulas, visible syntax highlighting, installed KaTeX fonts, an anchor and zoom. The native toolbar displayed `Slax PDF Embedded Title` for `slax-pdf-title-fixture.pdf`, sent identical bytes in one upload, and opened the returned snapshot. The smoke test reported zero external executable asset requests and zero page errors.
- WXT watch mode puts localhost Vite module imports into the popup, PDF save and offscreen HTML and enables the HMR WebSocket. The development manifest permits the localhost server in its CSP. These entries create a remote-code submission risk if someone uploads the watch-mode artifacts. The release ZIP has only local HTML script references, packaged module imports and an extension-page script policy of `'self'`.
- The default Vite dependency optimizer prebundles the original `unpdf` worker helpers for dev. A temporary local configuration that excluded dependency optimization and normalized dev module query suffixes verified that the Vite server can serve the pruned module, but its PDF popup did not reach upload in the browser. The running dev service was restored to the standard prebundling configuration for the demonstrated smoke path. The production ZIP and its separately verified installed PDF flow both use the pruned module. The dev vendor bundle can also contain the unused Markmap script preloader. The production build excludes that vendor bundle and drops the preloader.
- The watch-mode review identified the dormant `qcms_bg.wasm` URL loader in the earlier production ZIP. The rebuilt 1.17.12 ZIP removes that loader and the WASM URL and binary fetch routes.
- The offscreen Web Bridge loads the configured site's `/x/ext-bridge` in a separate-origin iframe. Its receiver verifies the iframe window and origin. The store's isolated-context exception is conditional on the source being isolated from Extension APIs and the interaction remaining reviewable. API and analytics traffic carry data, and the tested `scripting.executeScript` sites use bundled scripts or local functions.

## Hands-on acceptance environment

- Built 1.17.12 in WXT preview mode with the loopback Web and API fixtures. The unpacked build uses the same PDF.js transformation as the release ZIP. Static inspection verified the embedded PDF parser and no HMR script references, CDN Worker, or remote WASM loader.
- The automated Chromium smoke test passed on this preview build. The native sidebar rendered inline and display formulas with local fonts and highlighted JavaScript. The PDF popup showed the embedded title, uploaded the original bytes and filename once, and opened the snapshot returned by the fixture API. No external script, WASM, stylesheet, or font requests were observed.
- On 2026-12-22, the change requester accepted the running 1.17.12 preview after confirming that Markmap formulas and syntax highlighting rendered correctly and that the Extension read the PDF's embedded title and saved the PDF successfully. The requester asked for no further adjustments and approved opening the pull request.
