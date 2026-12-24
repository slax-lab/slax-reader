# Verification

Requested outcome: valid general reports from Web settings and onboarding, and bookmark reports from Mobile document feedback. **Partially verified** with local submissions; no live user reports were sent.

## Web

- After `pnpm --dir apps/web exec nuxt prepare`, ran `pnpm --dir apps/web exec vitest run tests/unit/pages/{user,onboarding,discovery}.spec.ts tests/unit/components/Modal/Feedback.spec.ts`: 59 passed. The mounted pages check the exact modal parameters.
- Chrome/Playwright ran a local Vite harness with both page feedback callbacks and the real feedback modal. Both submissions targeted `/v1/user/report` with `entry_point: inbox`, no bookmark keys and the entered content. The modal closed after a simulated success. The harness substituted account, Nuxt helpers, modal launcher and transport; it did not test production persistence or full authenticated navigation.

## Mobile

- The change requester approved a Mobile version increment. `pnpm mobile -- prebuild` regenerated 1.0.40 (815), previous build 814. Compared the generated Android, iOS, share and runtime version values with the base; no other native changes retained.
- `pnpm mobile -- check` with Kotlin 2.3.0: 1,436 passed, 0 failed, 5 unrelated Kotlin host tests skipped for missing cached network/JSON libraries. Reader host tests exercised both document and toolbar navigation with bookmark UUID and URL. Mounted feedback tests checked plain and diagnostic request bodies and successful responses with a simulated transport and synthetic storage. Host platform profiles do not establish device behavior.
- `pnpm mobile -- bundle` exported Android and iOS bundles. `pnpm mobile -- test:native-resources` passed with Kotlin and Swift host fixtures and explicit OkHttp/Okio classpaths.
- `pnpm mobile -- pods --deployment` stopped before the simulator build because CocoaPods reported an additional ExpoSystemUI dependency relative to the committed lock. No lockfile update was included. iOS device submission was not verified.
- `pnpm mobile -- build:android --max-workers=3` reached `:app:validateSigningDebug` but the isolated worktree lacked the debug keystore. Android device submission was not verified. No signing material was copied or changed.
- `pnpm exec openspec validate --all --strict`: 216 passed. `git diff --check` passed.

## Human acceptance

On 2026-12-24 the change requester accepted the interactive Web feedback preview and requested PR submission with the native verification limitations disclosed above. No adjustments were requested. This does not establish Mobile device or production submission results.
