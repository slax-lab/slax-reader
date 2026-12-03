# Verification

- The mounted regressions initially failed with the prior `Add Link` and Share labels. After the fix, 103 mounted tests passed across Library startup, the add dialog and PDF import, and Reader navigation, toolbar, and lifecycle. The tests exercise opening the existing dialog and toolbar.
- The app-owned English and Chinese catalogs now supply Add content and More actions. The Share action keeps its existing translation. Swift UI-test selectors for the English Library button were updated during independent review.
- The Android and iOS JavaScript bundles exported successfully. There are no native, package version, handler, or layout changes. The requester chose to keep Mobile at 1.0.36 build 811.
- A direct check of the shipping translator passed for Add content, More actions, and Share in both locales. Both Swift control sources passed syntax checking. OpenSpec strict validation passed 199 items.
- `pnpm mobile -- check` passed its static checks and typecheck. The full native host test run timed out in several Swift and Kotlin subprocesses, and a Reader bridge assertion failed under concurrent builds. A serial rerun of every file containing a failure passed 30 tests with one skip for missing OkHttp/Okio dependencies. The 103 affected mounted tests passed independently.
- A synthetic Mobile fixture built and ran on a dedicated iPhone 17 Pro simulator with iOS 26.5. XCTest found the Chinese Add content button by its accessibility label and opened the add dialog. It then opened a synthetic article, asserted that the header button was labeled More actions in Chinese, and tapped it to reveal the separately labeled Share action. The native run passed one test with zero failures.

On December 1, 2026, the requester confirmed that they had personally tested and accepted P2-10, the Mobile Library and Reader accessibility labels. No further adjustments were requested. This confirmation did not specify a platform or locale.
