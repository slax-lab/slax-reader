# Verification

## Automated checks

- The eight focused Web Vitest files passed all 83 tests. They cover settings navigation and grouping, subscription and API key components, existing appearance preferences, article rendering, the offline reader, and theme tokens.
- ESLint on the edited Web TypeScript and Vue files completed with zero errors and one existing `no-explicit-any` warning in `UserRelatedInfoSection.spec.ts`.
- The repository Web typecheck (Nuxt prepare and application vue-tsc) passed. Testing the Nuxt CLI typecheck directly also checked unrelated server and shared configurations and reported existing Cloudflare globals and type-resolution errors.
- The focused Mobile reader run passed 82 tests across appearance persistence, overview rendering, Android scroll positioning, PDF, the document bridge, and embedded assets. Mobile TypeScript passed.
- `openspec validate --all --strict` passed all 209 items.
- A broader Web run in the initial temporary checkout passed 3,351 tests, with five failures and 155 skips. Four failures timed out and the remaining assertion matched the temporary checkout's `/private/tmp` path. A broader Mobile run passed 1,394 tests, with 11 failures and four skips. The failed checks involved the local Kotlin compiler, Swift file-store fixture setup, and Chrome Headless.
- The repository's generated Mobile reader assets were regenerated and the focused asset test checked the output.

## Running environments

### Web

The implemented Web UI ran with a synthetic account and synthetic articles on loopback. Direct visits to `/user#account` and `/user#connections` selected the respective navigation links and showed the four settings in their designated groups with one occurrence each. The HTML reader exposed three size choices and rendered prose at 14, 16, and 18 CSS pixels. Restore defaults returned it to 16 CSS pixels, and the computed font family stayed the same. A repeat browser run passed at 1280 and 390 CSS pixels in Light, Dark, and E-ink for both settings and the anonymous HTML reader. The target-branch settings preview reproduced both copies of all four entries. The baseline and fixed previews used the same synthetic account and article.

### Mobile

The updated iOS bundle ran in the existing iPhone simulator development fixture with a synthetic Chinese-language article. XCTest opened the article and its appearance sheet, found the Body text size label in Chinese, and tapped Small. A simulator capture showed the overview and prose after that selection. The follow-up accessibility hit test for the visible excerpt did not complete, so this run does not establish the full three-size interaction on iOS. The Android arm64 debug build compiled and ran in an API 35 emulator. A disposable preview copy awaited the fixture marker write introduced by Expo 58 and supplied the synthetic article through an in-memory fixture cache after the native fixture cache rejected the seeded path. The preview used the implemented reader screen and native WebView. Native controls exposed exactly three size choices and rendered the article overview. The agent selected Small and Large on the same article. The overview text bounds grew from 92 to 180 device pixels at the same screen width, with the text rewrapping. Automated checks cover PDF overview sizing and rapid Android changes followed by delayed native header layout. Production Android cache paths and an iOS end-to-end size cycle were outside the runtime evidence.

## Hands-on acceptance

- Web: the requester confirmed the running Web preview on December 3, 2026. No adjustment was requested.
- Mobile: the requester exercised Small and Large in the prepared Android emulator on December 3, 2026 and confirmed that the overview and prose resized together. No adjustment was requested.

## Local review

- Bugs: checked exact section grouping, saved-size compatibility in the live and offline browser readers, the PDF presentation boundary, and Android scroll restoration before or after native header measurement. The Android and PDF issues raised in review are covered by focused regression tests.
- Security: checked the changed storage, rendering, and settings paths. The implementation only removes appearance choices, applies an existing size scale, and routes existing settings sections. The diff adds no dependencies or external calls.
- Compliance: reviewed the change against `deduplicate-web-settings` and the confirmed version decision. The requester completed hands-on acceptance for Web and Mobile before the pull request.
