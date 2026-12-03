# Verification

## P0-9 iOS paywall

On December 2, 2026, the agent ran the real Apple subscription service with local repository fixtures for an unsubscribed account with a trial and an unsubscribed account without a trial. A local browser run loaded the current Vue paywall component and repository styles, then returned each generated service response to the paywall. The revised note appeared in both states, the existing benefits list included AI chat and AI outline, and the trial and standard purchase labels and terms matched their respective service responses.

At widths of 320, 390, and 768 CSS pixels, the trial case kept the full note within the viewport and rendered the purchase button. The light iPhone-width trial case used matching state, theme, and dimensions for the before and after screenshots.

The fixture uses a substituted account store and browser request handler. The live backend, native WebView, and App Store transactions were outside this local exercise. The purchase code paths are unchanged.

### Automated checks

- `pnpm api -- test test/domain/subscriptionAppleSecurity.test.ts test/domain/subscriptionTelemetry.test.ts test/script/layerArchitecture.test.ts` passed all 114 tests. The two new cases failed against the previous note and passed with the approved note.
- `pnpm api -- typecheck` passed after resolving this worktree's dependencies against its own workspace sources and the missing lockfile versions.
- Focused API ESLint reported zero errors and existing warnings. Prettier passed for the source and test files.
- `pnpm api -- gen:all` completed with the public example configuration and placeholder database URLs. No tracked generated files changed.
- `openspec validate --all --strict` and `git diff --check` passed.

### Human acceptance

On December 2, 2026, the change requester confirmed hands-on acceptance of the implemented subscription page with the revised AI chat note. The earlier copy preview was approved separately.

## P0-2 Extension page collection

On December 2, 2026, an isolated Chromium profile loaded the built Extension against loopback Web and API fixtures. The real toolbar action on an HTML page opened the sign-in tab. After the original page finished a same-URL reload held for five seconds during sign-in, the Extension sent one authorized collection request for the original URL and displayed its existing “Collected” feedback there. Leaving the Web origin during sign-in and returning for completion preserved the save. Replacing the session cookie issued no second save. Navigating away, closing the source tab, closing the sign-in tab before authentication, and leaving the sign-in tab on an unrelated origin produced no save after a later sign-in.

- Chromium MV3 build and Extension typecheck passed.
- The Extension Vitest suite passed all 137 tests with a 15-second per-test limit. The 16 focused tests passed again after listener cleanup. Coverage includes same-URL reload, original-tab and login-tab closure, expiry, and duplicate session notifications. The PDF dispatcher and signed-in collection remain covered by the existing Extension tests.
- Independent Chrome review reproduced multiple collectors in one document. After adding a shared resume claim, a real toolbar action with two collector instances issued exactly one bookmark POST. The final build passed the same check.
- The 1280×720 before and after screenshots compare the original HTML tab after the same test sign-in, using a build from the branch base and the final build.
- The test account, pages, and API responses were fixtures. External identity providers and production API calls were outside this exercise.
- Extension package version remains `1.16.4`, as confirmed by the change requester on December 2, 2026.
- On December 2, 2026, the change requester confirmed hands-on acceptance of the Extension sign-in and resumed collection flow.

## P2-1 Web registration language

On December 2, 2026, an English-browser Chromium profile opened the Chinese public share in a local Nuxt deployment, selected the reader's Save action and email sign-in, and completed registration against the running API using a synthetic mailbox. The auth request sent `X-CLIENT-LOCALE: zh` and `Accept-Language: en-US`, the API identified a newly created user and returned `lang: zh` on the authenticated profile, and the settings page rendered Chinese without prompting to change the account language.

- `EMAIL_AUTH_HTTP_SMOKE=1 pnpm api -- test:http` passed against isolated PostgreSQL and Redis. It exercised Chinese email-code registration, an email link opened from a different locale, ordered browser fallback, and returning accounts with an existing language.
- The real Redis email challenge suite passed all 18 tests. The API and Web typechecks passed. The focused Web sign-in suite passed 88 tests, including per-attempt Google and Apple locale forwarding, missing or unsupported locale fallback, and the returning-account language offer.
- The full API suite passed 4,681 tests with 169 opt-in tests skipped. API generation completed without tracked generator drift.
- The fixture used a synthetic article and mailbox. Live Google and Apple identity-provider sign-in were outside this exercise.
- The matching 1280×900 settings captures compare the actual Chinese result with a simulated pre-fix result produced by setting the test signup locale to English on the same Chinese share flow.
- On December 2, 2026, the change requester confirmed hands-on acceptance of the Chinese share registration flow and the retained account language.

## Local review

The independent reviewer checked behavior, security, and alignment with the approved requirements. Review led to discarding a pending save when a still-open sign-in tab is on an unrelated origin, claiming the resume ID once per document, and carrying the Web registration locale in each provider attempt. The final Chromium and Web rechecks passed.
