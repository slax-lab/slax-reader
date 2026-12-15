# Verification

## Agent checks on 2026-12-15

Unit tests: `tests/unit/utils/initialPanel.spec.ts` (5 tests, new), `useSidePanelPreference.spec.ts` and `readerStartup.spec.ts` passed (24 tests). The Web type check (`pnpm typecheck`) passed. ESLint passed on the touched files after its import-order autofix, which also moved two existing out-of-order imports in `pages/b/[id].vue`.

Running environment: the opt-in reader-startup Nuxt layer (`apps/web/tests/fixtures/reader-startup`) served the real `/b/:id` page, router, account store and renderer at 1440x900 with synthetic content and API replies. The fixture now gives a uuid containing `youtube` a `<youtube-player>` with two cues. `browser_initial_panel_check.mjs` opened each case in a fresh headless Chromium context with no stored panel preference and read the side panel's active tab 6.5 s after mount, which also covers the 5 s fallback:

| Case | Before the change | After the change |
|---|---|---|
| Owner, YouTube, with a highlight and comment | Transcript | Comments |
| Subscribed owner, YouTube, no notes | Transcript | AI |
| Visitor, YouTube with cues, no notes or outline | Transcript | No panel; clicking the Transcript tab opens it |
| Owner, ordinary article, with notes | Comments | Comments |

The "before" column ran the same script against the unchanged page from `origin/dev`, so the check distinguishes the two behaviors.

Not covered: production data, a real YouTube embed, the narrow-screen and stored-preference gates (unchanged code, covered by `useSidePanelPreference.spec.ts`), and the pending or failed subscription case in the browser (covered by the unit test).

## Pull request acceptance

On 2026-12-15, the change requester completed hands-on acceptance in the reader-startup lab (owner YouTube with notes, subscribed owner YouTube without notes, visitor YouTube without notes or outline) and authorized opening the pull request. No adjustments were requested.
