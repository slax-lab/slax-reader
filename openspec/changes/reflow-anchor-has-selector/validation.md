# Validation: reflow-anchor-has-selector

## Baseline reproduction (2026-12-18)

- `git show f01d2372` introduced the Web reflow selector in `useReflowAnchor.ts:102`; `git blame` showed the Mobile host selector came from `6bc1517a4` (2026-12-01). The reflow file was identical to `origin/dev` before this change.
- Chrome 109 (existing puppeteer Chromium 109.0.5412.0) launched with `--disable-blink-features=CSSPseudoHas` reported `CSS.supports('selector(:has(*))') === false`. Running the unmodified real `useReflowAnchor` and BookmarkArticle watcher in a real page in that browser: 0 errors on text-area scroll, 8/8 errors on scrolling an image/gap, 1 watcher error on font-size change, 0 errors after unmount. The error was `SyntaxError: ... is not a valid selector` at the `:has()` block selector.
- In the same old browser, `setAppearance` rejected on both iOS and Android simulation after scrolling and left the size unchanged; at the top it still fulfilled. The Mobile bridge catches rejection, matching the reported silent failure. Modern Chrome 158 had `:has` and no errors in the same cases.

## Post-fix verification

- **Web real browser**: Chrome 109 with `--disable-blink-features=CSSPseudoHas` (`CSS.supports` false) and modern Chrome 158 control both had 0 runtime errors while scrolling text and image/gap areas. With real `useReflowAnchor` plus the BookmarkArticle watcher, font-size changed to `large`, `scrollY` moved from 600 to 1125, watcher errors 0, after unmount errors 0, both browsers. A same-page control using the prior selector compares the new helper's selected ids identically on Chrome 109 (when :has is supported) and modern Chrome.
- **Mobile real browser**: Chromium 109 with CSSPseudoHas disabled: both platforms fulfilled top `small` and scrolled `large`; the browser scrolls/delta compensated (iOS delta 373, drift 0.2 px; Android delta 216, drift ~0). The actual generated `readerAssets.nativeHostJs` was injected, not a copy.
- **Web unit** (`pnpm --filter @apps/slax-reader-dweb exec vitest run tests/unit/composables/useReflowAnchor.spec.ts tests/unit/components/Article/article-loading.spec.ts tests/unit/components/Article/bookmark-article-local-first-adapters.spec.ts --reporter=dot`): 3 files, 25 tests passed. `useReflowAnchor.spec.ts` includes a selector shim that throws for any selector containing `:has()` and verifies selected block ids and image block capture without the API.
- **Web checks**: `pnpm --filter @apps/slax-reader-dweb typecheck` passed. ESLint on the three changed Web source/test files passed. `pnpm --filter @apps/slax-reader-dweb typecheck` with missing local application env emitted expected development config warnings but no type errors.
- **Mobile checks**: `node --experimental-strip-types --test` for `appearance.test.mjs`, `assets.test.mjs`, `appearance-browser.test.mjs`, `document-composition.test.mjs`: 6 tests passed. `appearance-browser.test.mjs` monkeypatch-rejects `:has()` in `querySelectorAll` and compares normal and simulated-legacy runs of the current host on both platforms (with extra length so scrolling is real); the independent baseline reproduction above records the failure of the unmodified behavior. `pnpm --filter ./apps/mobile typecheck` passed. `node apps/mobile/src/reader/generate-assets.mjs --check` passed after the generator rewrote `embedded.generated.ts`.
- **Mobile version metadata**: The requester approved Mobile `1.0.38 (813)` → `1.0.39 (814)` with `previousBuildNumber: 813`; Extension `1.17.9` → `1.17.10` in its separate branch. Expo prebuild regenerated Android/iOS main/share/runtime version strings; only the expected generated version lines and the release-document record changed. No signing, upload or store publication was performed.
- **Full Mobile check.** The initial `pnpm mobile -- check` reached its test phase after the architecture, generation and type checks. Two existing Kotlin share-native tests then failed because `kotlinc` was unavailable (`spawnSync kotlinc ENOENT`). The related JavaScript appearance tests passed separately. The Android development client subsequently built for the hands-on check below.
- `git diff --check` and `openspec validate reflow-anchor-has-selector --strict` passed.

## Requester hands-on verification (2026-12-18)

- **Web.** The change requester exercised the local Web acceptance page on 2026-12-18 and reported a selector error count of `0`. The page ran the Reader article component with a compatibility shim that rejects selectors containing `:has()`. The Web report did not request adjustments.
- **Android.** On 2026-12-18, the change requester exercised the article reader and its body text size controls in a Pixel 7 emulator running Android 15 (API 35) and reported that the test passed. No adjustments were requested during this session. The development client ran the PR's native reader and generated host with an isolated mixed-content article and synthetic account data. Fixture-only storage setup used the emulator's canonical cache path.
- **iOS.** On 2026-12-18, the change requester exercised the native reader in the iPhone 17e simulator running iOS 26.5 and confirmed it worked as expected. The development client opened the isolated mixed-content article and its body text size controls using the generated reader host from this PR. No adjustments were requested during this session.

The Web, Android and iOS hands-on checks took place after PR #877 opened.

## Limits

- Chromium 109 with `:has()` disabled covered legacy selector compatibility on both platform configurations. The native tests covered scrolling and the appearance controls in the Android 15 and iOS 26.5 simulators. The reported Android 13 Xiaomi environment and physical iOS hardware remain unverified.
- The unchanged CSS `:has()` rules and the pre-existing `span.processor.ts` selector remain outside this change; unsupported CSS rules are ignored by the browser, but the separate one-off processor console error is still present on old browsers.

## Review

- An independent subagent review found no Important findings. Its two Nits were documentation drift (the helper name and the scope of automated versus browser tests); the design, task, and validation wording was corrected to match the executed checks. It reproduced the generator check, OpenSpec validation, Web unit test, and Mobile appearance browser test.
- The requested Claude Opus 5.5 boundary review was attempted after the change. The `claude` CLI returned HTTP 403 `user period allowance exhausted` for both `claude-opus-5.5` and `opus`; no review result was produced.
- After the requester explicitly authorized another independent model, a second delegated reviewer (`deepseek-flash`) reviewed the final diff including the version metadata. It found no Important findings; its Nits were stale Mobile release-version documentation, this validation's pending-review wording, and an overstated description of the automated baseline check. All were corrected. The reviewer verified selector equivalence/media asymmetry, old-WebView APIs, generated host sync, and Mobile version consistency. This is recorded as a substitute review, not as a Claude Opus 5.5 result.
