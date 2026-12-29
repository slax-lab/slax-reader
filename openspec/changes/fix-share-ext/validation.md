# Native share validation, 2026-12-29

## Requested outcome

**Partial.** Both native receivers extracted the article URL from a title and a link separated by a space or newline. The tests used controlled senders and a loopback service. Feedly, the operating systems' share sheets, and a bookmark read back from a real account remain unverified because the fixtures do not include Feedly or a signed-in service. No production service was contacted for collection.

## Running exercises

- On a new Android 16 (API 36) emulator, a temporary APK packaged the production ShareActivity, diagnostics and transport with an isolated manifest, synthetic preferences and a loopback endpoint. Each cold ACTION_SEND with a title on the same line, a title on a preceding line, a bare URL, or a malformed candidate followed by two links produced exactly one `/v1/bookmark/add_url` request. The receiver preserved the query, encoded value and fragment. Only a separate subject populated `target_title`. A title alone produced no request and showed the existing missing-URL message.
- Android JVM host checks also passed for a non-String CharSequence, HTTP and a trailing caption. The host used cached OkHttp 4.9.2 and Okio 2.9.0 and an interceptor that answered 204.
- On an isolated iPhone 16 simulator with iOS 27.3, a Swift host exercised the extension's three extraction methods, NSItemProvider and NSExtensionItem, the production ShareCollector, diagnostics and URLSession. The host supplied the extension context, preferences, Safari dictionary, result handlers and a loopback server returning 204. All nine scenarios passed. Titled text, a separate subject, a raw link, UTF-8 data, attributed text, a later usable item, Safari over text and an explicit URL over both yielded eight exact requests. Prose alone produced none. The raw string was collected via text on iOS and via the URL representation in a separate macOS host check. The iOS fixture's expected diagnostic source for this case was corrected after observing that difference.
- The requester approved Mobile 1.0.41 (816), previous source build 815. Expo prebuild regenerated the native version metadata. The release comparison, seven native version files and both generated Swift copies were checked. The emulator fixture used a disposable test signature. No distribution signing or release was performed.

## Automated checks

- 34 focused tests passed on Android intent processing, Swift page selection, sign-out, diagnostic export, the share plugin, diagnostics, handoff, preferences and writer. Both diagnostic filters retain the fixed text source and strip raw prose. The standalone Swift collector suite passed all 38 tests.
- `pnpm api -- test test/utils/feedbackRequest.test.ts` passed 75 tests. `pnpm mobile -- typecheck`, `pnpm mobile -- bundle` (Android and iOS), `pnpm mobile -- test:native-resources` (Kotlin and Swift hosts), `pnpm exec openspec validate --all --strict` and `git diff --check` passed.
- Compiled the Android share module against SDK 36 and linked all generated SlaxShare Swift sources as an iOS simulator library targeting iOS 16.4.
- `pnpm mobile -- check` passed 1,440 of 1,441 tests with no skips on rerun. The sole failure, `tests/reader/pdf-cross-interop.test.mjs:286`, also failed with the same missing space between two lines on the PDF sources and test from `origin/dev` (6bf951b6) using the same dependencies and PDF assets.
- Xcode built the standalone `SlaxShare.appex` for the arm64 simulator with signing disabled. Whole-app builds are unverified. `pnpm mobile -- build:ios` lacked `Pods-SlaxReader.debug.xcconfig` during the CocoaPods install. `pnpm mobile -- build:android` had downloaded Gradle 9.4.1 and was still configuring the project at the time of this check.
