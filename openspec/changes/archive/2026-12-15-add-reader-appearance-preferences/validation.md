# Reader appearance verification

## Automated checks

- The Web typecheck, targeted Vitest suite and production build use synthetic public configuration. The targeted suite covers defaults, persistent and independent values, reset, PDF and photo eligibility, stable marked DOM, and typography in the service worker's cached HTML. It passed 27 tests.
- The Mobile appearance, composition, bridge, performance lifecycle and mounted-screen suites passed 32 tests. These include the initial preferences, rapid Android changes before committed scroll layout, stable page identity, shrinking document height, and existing position persistence.
- `pnpm mobile -- check` passed with 1,391 passes, zero failures and three skips. The final run used the official Kotlin 2.3.0 compiler on the verification session's `PATH` and included both PDF browser suites.
- The Mobile Expo bundle exported both iOS and Android. The generated reader embedding matched its source.
- OpenSpec strict validation passed all 200 items. The diff passed Git whitespace checks.

## Running verification

The built Web application ran in workerd with synthetic article and share data. Chromium exercised the signed-out public route and a share URL that redirected to a second article. The dialog worked at 320, 768 and 1200 px under light, dark and e-ink themes. Tests exercised keyboard opening, selected values, Escape and focus return, independent immediate changes, stable text and code styling, the same visible passage, reload, and restore defaults. The same test confirmed that opening the dialog no longer scrolled the page to the top.

The actual Mobile HTML composer and document bridge ran in local Chromium with both platform configurations and mixed Chinese and English prose. Small, Standard and Large rendered nested prose at 14, 16 and 18 CSS px. Both configurations preserved color, the original text node and selection, and monospaced code. The iOS-configured document kept the selected passage in view. The Android-configured document returned the position adjustment and a smaller content height after reset even when the viewport retained its previously expanded height. The mounted Android host test separately exercised the native scroll owner's callback boundary.

### Native verification on December 1, 2026

- After device permissions were restored, the isolated development clients built, installed and ran on an iPhone 17e simulator with iOS 26.5 and an arm64 Android 15 emulator. Both rendered the existing mixed-script article from the fixture cache. The Android fixture setup awaited its marker write and used the native canonical path for its own cache root. These temporary adjustments stayed in the isolated fixture, with the reader implementation sourced from this change.
- On iOS, XCTest used native taps to open the More menu, choose Large/Serif, Small/Serif, Small/Sans serif, Standard/Sans serif and restore Standard/Original. The same `Alpha` word remained in the original passage and moved at most 4 points vertically per transition. Its original frame was restored. A native tap on the cross-paragraph highlight after reset opened the exact quote `bold end.Second` with the comment `A fixed comment. 固定评论内容。`. With the system appearance set to dark, XCTest also confirmed the same passage, quote and comment while Small/Sans serif was selected.
- On Android, ADB native taps exercised the same five transitions. The second paragraph and outline heading stayed visible at the reading position. Through the sequence they stayed within 44 device pixels of their Large/Serif positions. Read-only WebView measurements confirmed 14, 16 and 18 CSS px, the matching font family and the same highlighted text segments. The cross-paragraph highlight opened the exact quote and comment in both Standard/Original and Large/Sans serif. For the second run, the fixture started at article top under the dark system setting, so the marked text was clear of the fixed native header. Native taps changed both preferences and opened the highlight. The marked line moved less than four device pixels.
- The native clients use development fixtures with synthetic connectivity and in-memory preferences. These runs verify the cached article surface and native control interaction. Production preference persistence after a cold process reopen and behavior with device networking disabled remain verification gaps. The shipped Mobile configuration fixes the app appearance to light even when the device system appearance is dark.

## Review and acceptance

A read-only subagent reviewed naming, file placement, call direction, layer responsibilities and implementation scope. The review identified prose inheritance, Android height shrink and non-paragraph anchors. A separate Claude Code review invoked with `--model claude-opus-5.5` identified Android position drift during rapid choices, code descendant styling, and the Web display-serif stack. The fixes use the ordinary reader roots, keep code in its monospace styling, and serialize reflow through the existing document bridge. The Mobile renderer is keyed by document identity and receives the initial preference before composing each replacement page.

On December 1, 2026, the requester approved implementation and chose to retain Mobile version 1.0.36. The requester later confirmed hands-on acceptance of the running Web preview. No adjustments were requested in that acceptance. Native verification is tracked above.

The local pre-push review checked bugs, security and OpenSpec compliance. It confirmed that the two stored choices are enumerated, updated through the existing preference stores, and applied without replacing the article or mark nodes during reflow. The change adds no network requests or data synchronization. No Important findings remained.
