# Validation

## Integration with dev at cdd772d7

- The merge preserves the size-only Reader preference and the size-aware HTML overview excerpt from the merged settings change. The Reader and overview retain the Mobile palette, and the generated Mobile embed includes both the size command and the night-mode command. The portable bridge is unchanged.
- All 64 focused Reader tests passed. They include changing palette while Android size reflow is in flight, retaining the viewport and the open WebView document, and keeping the PDF overview at its original size. All 24 targeted Web theme and embedded agreement tests passed. Strict OpenSpec validation passed all 213 items.
- `pnpm mobile -- check` passed with 1,419 tests passing, zero failing, and three skipped because the local Android HTTP dependencies were unavailable. `pnpm mobile -- bundle --max-workers 1` exported both Android and iOS Hermes bundles.
- The merged JavaScript rendered the mixed article and its overview in the installed iOS simulator fixture. The fixture binary pins the system interface to Light, so this run confirms the Day rendering and does not establish a new native Follow System or Night acceptance result. The mounted Reader tests cover the merged palette changes.

## Sources and coverage

- The first preview covered sign-in, saved articles and HTML Reader. The approved revision adds one Settings selector and extends the palette to the Mobile-owned shell and content. This record separates the revised previews from the original native packages.
- The coverage audit found light surfaces in the agreement and privacy documents, search input and tag filtering, Settings account forms, RSS, tag editing, Outline Markdown, the account-deletion notice, Feedback, About, Subscription, startup recovery, diagnostics and PDF chrome. PDF page pixels, images, video and third-party embeds are left to their own renderer.
- Reader typography PR #766 was merged into `dev`. The night branch was aligned to `60ff35c6` on December 2, 2026. The merged Reader retains global appearance and both typography controls. The coverage pass checked the typography sheet, comment authors and local timestamps, the Add Content link to Labs, iOS Share resume surfaces, and updated Library and Reader labels. The search glyph now uses the active foreground. The night sidebar corrects the source opacity of the Settings and About glyphs while preserving their size.
- The Mobile-owned `react-native-host.js` supplies the Reader palette command. The portable `packages/reader-embed/assets/js/webview-bridge.js` matches `origin/dev` byte for byte. The Mobile embed was regenerated from the combined inputs.

## Automated evidence

- The Mobile architecture, baseline assets, fixture manifest, RSS verification and TypeScript checks passed.
- `pnpm mobile -- test --test-concurrency=2` completed with 1,401 passing, 3 skipped and 0 failures. Earlier compilation and browser timeouts occurred while two native compilations and a Hermes export were running concurrently. This bounded-concurrency run replaced that attempt.
- `pnpm mobile -- bundle --max-workers 1` exported iOS and Android Hermes bundles. The separate JavaScript-only export passed as well.
- The generated Mobile Reader embed matched its generator inputs.
- `node --test apps/mobile/tests/data/night-mode.test.mjs` passed the first-use default, explicit selection persistence and system appearance resolution cases.
- `node --test apps/mobile/tests/data/runtime-context.test.mjs` passed all three mounted cases, including switching the device appearance while in Follow System and observing that explicit choices remain authoritative.
- Focused mounted tests exercised the Settings selector, save failure, search filters, agreement content, and preservation of active Reader and Outline documents. Reader DOM fixtures exercised existing cross-paragraph annotations and their comment threads through palette changes on both platform scroll owners.
- `pnpm exec openspec validate --all --strict` passed all 203 items after the revised specifications were written.
- After alignment, `pnpm mobile -- check` passed with 1,416 tests passing and three Android Kotlin transport/cache tests skipped because the expected local OkHttp JVM artifact was unavailable. Strict OpenSpec validation passed all 209 items. TypeScript, whitespace and the Reader asset generator checks passed. Targeted mounted tests covered the search glyph, drawer, Labs and iOS Share restoration.

## Running preview

- An isolated preview instance on the physical RMX3841 rendered the revised Settings screen, initially showing Follow System. The device reported that system night mode was on and the app used its night status-bar style. Native taps selected Day, then Night, then Follow System, with the matching selection and app status-bar style after each change.
- On the physical iPhone 12, the first revised Settings smoke used the previous native shell and showed Follow System with the light palette. Invoking the mounted Settings actions selected Night and the same running app switched to the night status-bar style. This development fixture stores device appearance inside its own sandbox. The same selection carried into sign-in agreements and the Reader. The outline and tag sheet rendered with the night palette.
- Xcode built and signed the revised iPhone package. Its package ID, version metadata and Automatic interface style were verified before the in-place install on the physical iPhone 12. The first cold launch was blocked by the lock screen. A later cold launch succeeded and loaded the current development bundle. The mounted Settings picker selected Day, Follow System and Night with the matching status-bar style.
- Both previews used synthetic data and local development app identifiers. The Mobile production package version and build were retained at 1.0.36 (811).
- Gradle built the revised Android APK. Its package ID and version metadata were verified before an in-place install of the isolated preview on the physical RMX3841. It launched. Native taps selected Day, a cold relaunch preserved Day, and selecting Follow System restored the device's night palette.
- With the aligned development bundle, the physical Android preview rendered the Search input and sidebar in night mode. The Settings and About glyphs matched the brightness of the surrounding menu glyphs. On both phones, the same fixture Reader document stayed at its restored position after selecting Large and Serif and continued to open its existing annotation thread. The device smoke used the installed night preview shells and current JavaScript. The upstream native iOS Share handoff change was not rebuilt or exercised through the system share sheet in this pass.

## Review and acceptance

- A scoped subagent review identified reachable contrast gaps in the account-deletion notice, photo-topic text and fixed-page PDF navigation chrome. The implementation now gives each Mobile-owned surface its own readable colors while leaving the PDF render and media pixels intact.
- A separate Claude Opus 5.5 review checked device-local preference lifetime, native configuration, embedded document boundaries, reader identity and typography. System appearance support is included in the native preview configuration. OTA publication was outside this change.
- On December 2, 2026, the requester exercised the Mobile preview and reported iPhone Day icons, the Search placeholder, and the Reader menu order. After those adjustments were implemented and verified on the connected devices, the requester accepted the result and asked to open the pull request.

## Web handoff and About follow-up

- Android RMX3841 and iPhone 12 rendered the About page with the dark backplate around the existing brand artwork in their isolated Mobile previews.
- The Mobile check reported 1,416 passed and three Android Kotlin tests skipped because the expected OkHttp JVM artifact was unavailable. Production Hermes exports succeeded for both mobile platforms.
- The Web type check and 46 targeted Web tests passed. The tests covered the appearance route policy, existing authorization middleware and localized agreement rendering.
- The Web production build succeeded. A separate Chromium run served all eight built agreement pages from the output directory and verified their localized content, emitted theme, text contrast and lack of Nuxt hydration.
- Chromium verified eight localized agreement variants, readable dark text, forced day or night in server HTML, in-place changes, the deletion notice's language selection and scroll position, and preservation of an existing e-ink cookie in standalone Web. The subscription used local mocked account and order responses and emitted the existing native purchase message. An unauthenticated subscription still redirects to login and releases the embedded theme. No real payment was made.

## iPhone icon and search follow-up

- The physical iPhone 12 reproduced blue Library icons after opening Library in Night, switching to Day in Settings, and returning to the same Library screen. With the fix, the menu, sort, add and bookmark-status icons recovered their original artwork. Recreating only the affected iOS image node lets the system apply the rendering mode when the image loads.
- In Chinese Search on the same phone, the center of the placeholder's visible text moved from 4.5 points below the field center to 0.5 points below it. The field kept the same height.
- The Reader menu listed Reading appearance before Feedback and Delete on the iPhone 12 and Android RMX3841 previews. The Mobile targeted suite passed all 125 tests.
- The full Mobile check reported 1,416 passed, three skipped for the missing local OkHttp JVM artifact and one Kotlin compiler timeout. The seven-case native PDF profile file passed on isolated retry, including the timed-out policy case. Both production Hermes bundle exports succeeded, and strict OpenSpec validation passed all 209 items.

## Pre-push review and checks

- The Bugs review identified that an in-place palette change through router navigation could reset the deletion notice's read gate on Android. The Web client now updates the resolved theme value in place while the read gate, URL, history and Web preference are preserved. The reviewer rechecked the fix and reported no outstanding Important findings.
- `pnpm mobile -- test --test-concurrency=2` passed 1,417 cases with zero failures and three dependency-related skips. The Web type check and all 47 targeted tests passed, including the no-navigation regression. Chromium rechecked the stable notice and subscription URLs, preserved notice scroll and language, the unauthenticated subscription redirect, the mocked purchase bridge and the independent e-ink preference.
- The final Web production build and strict OpenSpec validation passed.
