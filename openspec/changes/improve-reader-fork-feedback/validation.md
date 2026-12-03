# Verification

The sections before the December 3 desktop demo and scheduled receipt revision record earlier iterations. Tests of the temporary receipt table, its migration and its revocation cleanup are superseded by the asynchronous workflow without receipt storage.

## Automated checks

- OpenSpec strict validation passed for all 195 items.
- API and contracts type checks passed. The 55 Fork domain tests and 45 layer architecture tests passed.
- A dedicated PostgreSQL fixture applied the historical migrations and the additive receipt migration. The receipt regression test used the real repository and delivery service with a captured Resend request. It exercised publication and receipt atomicity, the 503-to-success retry using the same key, replay after acceptance, viewer isolation and a later publication that must not surface the previous email.
- Web type checking passed using generated Nuxt types. The 42 focused Web tests for Fork, login continuation and login modal passed.
- Prisma and the Core DI registration were regenerated. The umbrella generation command hit a local filesystem error during Worker types cleanup. The Worker binding interface has no changes.

## Running environment

- Chromium ran the actual Web Fork component and composable in a fixture using the repository's locales, icon registry and theme styles. Checked 320px, 390px, 768px, 769px and 1120px in Chinese and English and in light, dark and e-ink. Exercised keyboard entry, progress, save success, deferred email acceptance, mail failure, copy failure and retry, panel coexistence, bookmark navigation, revisits, sign-in cancellation and continuation, and ownership. The browser fixture has a deterministic API and a simulated login boundary. The production page's complete PDF and podcast surfaces were not exercised in the browser fixture.
- The local Edge/Core HTTP and Workflow fixture exercised marked saves across three distinct sources. The captured provider accepted all three. PostgreSQL contained three sent rows, and public anonymous metadata omitted receipt state. Later portions of the broad HTTP harness timed out on the existing media path while reporting missing Vector maintenance bindings. The complete PostgreSQL integration suite also reported one existing account-deletion fixture failure for a missing Vector maintenance Workflow. The focused receipt integration and all new assertions passed.
- The running component fixture is available at http://localhost:4206/. For final human hands-on acceptance, see the dated record below.

## Review

- A Codex subagent performed the requested quick review against the repository naming, file placement, dependency and design rules. Its important findings were fixed and rechecked.
- Claude Code reported model usage as `claude-opus-5-5` for the edge-case review. Fixed border-box and safe-area spacing, continued recovery after a resumed save times out, desktop feedback dismissal, mobile focus restoration and email title handling. The final review's missing-symbol finding was closed by checking the actual page declarations for `accountGeneration`, `activePanel` and `onUserPanelChange`; the reviewed input was a diff. E-ink uses the existing global animation reset.
- Browser/API runtime outputs were kept local. No production email or deployment was triggered.
- Web and API are the affected applications. The optional shared contract fields compile away, and existing CLI, Extension and Mobile request paths do not supply the new marker or use the new viewer-only field. No packaged client version decision is required.

## Visual refinement on 2026-11-27

- The GPT-6.2 Astra pass refined the production Fork component and kept the approved flow in place. The ready action remains filled. The paper card uses a small state ribbon, and successful desktop feedback leads with the bookmarks link and adds the email line when available.
- Chromium repeated the five-width, two-locale, three-theme interaction matrix on the revised component. An additional 320px English success check verified the receipt sentence and bookmarks action fit without overlap or horizontal scrolling. At 769px the desktop popover retained the bookmarks link and receipt without a second success heading.
- Escape restored focus to the desktop action. Reduced motion and e-ink stopped the spinner animation. The three-state captures and live fixture use the production Vue component with deterministic save and email responses.
- The revised component compiled, both locale files parsed, Web type checking passed and strict OpenSpec validation passed all 195 items. The parallel Nuxt suite run timed out in setup. A serial rerun of the targeted Fork suite with an extended setup timeout passed all 14 tests.

## Motion and spacing refinement

- GPT-6.2 Astra refined the Web component after reviewing the native Continue Reading banner. Additional references were [Apple HIG Motion](https://developer.apple.com/design/human-interface-guidelines/motion) and the [Material standard bottom sheet](https://developer.android.com/reference/kotlin/androidx/compose/material3/BottomSheetScaffold.composable).
- Chromium sampled intermediate mobile entrance and exit frames and verified both position and opacity change. The leaving dock became inert immediately. The background gradient stayed pointer-transparent and the card passed a 24px simulated bottom safe-area check.
- The narrow English success card fit at 320px with separate text and CTA regions. The painted loading circle had at least 5px of clearance on each side. The desktop popover measured a 13.5px settled gap under the header rule and Escape restored focus to the save action.
- The five-width, two-locale, three-theme browser matrix passed. Reduced motion and e-ink suppressed the spinner animation. Web type checking and the 14-test Fork suite passed. Human hands-on acceptance of this revision is pending.

## Gradient, artwork and desktop layout refinement

- GPT-6.2 Astra designed the overlapping paper artwork and the new desktop action and confirmation layout. The desktop result keeps the receipt in the summary and gives the bookmarks link a separate row.
- Chromium captured the same article at the same scroll position with the previous fade and the current fade. A paint probe 35px above the card was unchanged by the previous gradient and visibly mixed with the reader background in the current one. The reader layout reserves the full fade reach for scrolling clear of the dock. The browser fixture also verified the last paragraph could reach the clear region.
- The five-width, two-locale, three-theme interaction matrix passed. The narrow English receipt and action fit at 320px. The desktop popover retained the header gap and Escape restored focus. Web type checking and the 14 focused Fork tests passed.

## Bookmark icon refinement

- Chromium rendered the folded bookmark variant in the production Vue component fixture. It captured ready, working and saved at a 390px viewport, including dark and e-ink confirmation. The illustration remains decorative and fits its viewBox.
- The 32px icon and English receipt fit at 320px. The spinner ran with standard motion and stopped under reduced motion and e-ink. The same run rechecked the mobile dock motion and safe area and the desktop popover gap and Escape focus.
- Web type checking, the 14 focused Fork tests and strict OpenSpec validation for all 195 items passed.

## Backdrop visibility refinement

- Chromium rendered the mobile component at the same 390px viewport and scroll position with the previous fade, the revised fade and the backdrop disabled. Pixel sampling confirmed the revised gradient begins affecting text in the 28px band above the previous reach. The backdrop remained pointer-transparent, used the dark reading background and was absent on desktop and in e-ink.
- The mobile interaction run verified the 24px simulated safe area, dock entrance and exit, focus, and the narrow English success state. Web type checking, the 14 focused Fork tests, and strict OpenSpec validation for all 195 items passed.

## Final human hands-on acceptance

- On 2026-11-27, the change requester confirmed in the Codex chat that they clicked the save action, saw the success feedback in the running Web component preview, and accepted the current result. The accepted revision includes the folded-corner bookmark and the longer mobile backdrop that makes the background fade visible.

## Pre-push verification

- The final Bugs, Security and Compliance review followed `REVIEW.md`. It identified that account revocation left Fork receipt rows behind. The existing account transaction now removes them. A red/green account test and the PostgreSQL regression cover this path. The review also prompted direct assertions for both receipt locales, title-free wording and accounts without a deliverable address.
- API and contracts type checks passed. Focused API suites passed 150 tests. A disposable PostgreSQL database applied all 61 migrations and passed all 72 Fork publication and account revocation tests. The account-deletion integration fixture now supplies the existing Vector maintenance binding.
- Web type checking passed and 121 Fork, authentication and modal tests passed. Strict OpenSpec validation and the icon registry check passed.
- Claude Code reported `claude-opus-5-5` for the final edge-case review. Its confirmed issue was an unprompted failure message when opening a source with a previously failed same-URL copy. The component now opens failure feedback only for the current attempt or an explicit error. Chromium exercised the normal entry, a fresh failure and successful retry at 390px and 1120px.
- Both viewer status and pending delivery reads now use the same cache bypass as the existing receipt status query. This follows the documented Hyperdrive behavior for stable SQL expressions. PostgreSQL verified state transitions and revocation with the final queries. [Cloudflare Hyperdrive query caching](https://developers.cloudflare.com/hyperdrive/concepts/query-caching/)
- The same mock article at 1120px and 390px supplied the key visual captures for the PR. The desktop before image renders the target branch's Fork action in the same fixture. The mobile images cover the final ready state with the expanded backdrop and the saved state after simulated provider acceptance.

## Read-later copy and action emphasis

- Chromium exercised the revised copy at 320px, 390px, 768px, 769px and 1120px in Chinese and English across light, dark and e-ink. It verified the saved text with an accepted, delayed, absent or failed receipt, a readable 44px minimum hit area for the secondary link, keyboard navigation to the mobile destination, and Escape focus restoration on desktop.
- Web type checking and component lint passed. All 121 focused Web tests and 195 OpenSpec items passed. The local preview uses the production component with fixture responses.

## Conversational Simplified Chinese copy

- Chromium verified the “稍后再看” action and revised progress, confirmation and email feedback across the same five widths and three themes. The secondary navigation retained its 44px target and keyboard access.
- Fifteen focused Web tests, 58 API Fork tests and all 195 OpenSpec items passed. The API tests captured both titled and untitled Simplified Chinese receipts and checked the updated wording and the Slax Reader link.

- Chromium repeated the five-width browser check after removing the in-progress supporting sentence. The progress title remained visible and the action remained busy and unavailable for duplicate activation before confirmation.

## Compact desktop progress

- Chromium verified the compact desktop popover at 769px, 1120px and 1320px, across both locales and all three themes. The icon, title and close control aligned vertically. The tested popovers were 62px tall, retained the 44px close hit area and held a 13.5px gap below the header. The browser run also verified the direct confirmation title, receipt feedback and mobile navigation.

## Automatic save after sign-in

- Browser verification at 390px and 1120px used the current save component with simulated sign-in. Cancelling restored the original save action. Completing sign-in advanced through publication and confirmation on the source without a second save click.
- The mounted Google and Apple callbacks and email-code modal used the real save continuation with fixture credentials. Tests verified one authenticated save request for the same source before returning, plus the one-time feedback marker. The existing email-link and cancelled continuation tests also passed. The API owner regression verified an existing source returns without publishing a copy or qualifying for a receipt.
- All 47 focused Web tests, 59 API Fork tests and 195 OpenSpec items passed.

## Follow-up submission

- The change requester reviewed the running preview and requested more conversational copy, secondary navigation, a compact desktop progress row and direct confirmation wording. The updated PR visuals show the final copy and layout.
- The pre-push review checked Bugs, Security and OpenSpec Compliance against the existing change. The follow-up adjusts presentation, localized receipt copy and verification of automatic continuation. Only the Web and API applications are affected.
- Fresh runs passed the affected lint and type checks, 63 focused Web tests, 59 Fork domain tests and all 195 OpenSpec items. Chromium repeated cancellation and automatic save after simulated sign-in at 390px and 1120px.

## Desktop demo and scheduled receipt revision (2026-12-03)

- The local Reader preview mounted the production save component against fixture responses. Chromium exercised 320px, 390px, 768px, 769px and 1120px, both locales, and light, dark and e-ink treatments. It verified the saved-articles tooltip, six-second email toast, long-address wrapping, cached and generic copy, simulated login continuation, failure, and a successful save without the receipt marker. The publication request count stopped changing once the article was saved. A separate browser check confirmed that the tooltip stays readable when the pointer moves onto it and that Escape dismisses it while preserving button focus.
- Passed 53 focused Web tests, 125 API tests including all 45 architecture checks, 46 disposable PostgreSQL integration tests, Web and API type checks, changed-file lint, and strict validation of all 195 OpenSpec items. The integration tests exercised a successful replay of the same saved copy, a new save after deletion, verified-address selection, provider retry keys and account deletion. The local quick review checked Bugs, Security, and Compliance. It led to the post-publication duplicate guard, fresh login-binding lookup, and tooltip keyboard and hover fixes.
- The full isolated HTTP smoke exercised the Fork admission, publication and duplicate request cases. Its later supplemental media write recovery assertion at `forkSmoke.ts:661` observed `failed` where the fixture expected `success`. A focused run with the same Edge/Core, Workflow, PostgreSQL, R2 and mocked Resend provider passed. Three qualifying articles returned `queued_generic` and produced three distinct accepted messages. Repeated marked saves of those live copies returned without scheduling additional mail.
- The requester exercised this earlier preview and requested further mobile adjustments. See the later hands-on acceptance for the implemented revision.
- Claude Opus 5.5 was requested for a separate edge-case pass. The configured gateway returned HTTP 503 with no available channel on both attempts, so it produced no review. A subsequent bounded attempt for the mobile follow-up also ended without a result. The local review and executable checks above remain the available evidence.

## Compact mobile follow-up (2026-12-03)

- Chromium exercised the real save component at 320px e-ink, 390px light, 768px dark and 1120px desktop. The mobile card measured 280px, 350px and 400px respectively, preserved a 44px save hit area and showed text only after confirmation. The Chinese save button uses “稍后再读” on both layouts. The email line and font fit at mobile widths. Keyboard focus moved to the mobile confirmation when its focused save button was removed. There was no horizontal overflow.
- The 54 focused Web tests passed, including the Teleport DOM focus regression. Changed-file lint, Web type checking and strict OpenSpec validation were rerun for this revision.

## Timed mobile confirmation follow-up (2026-12-03)

- Chromium exercised 320px dark, 390px light, and 768px e-ink with reduced motion in the running reader fixture. At 390px, the card measured 350px before saving and 256px with the sample email. At 320px, a long address wrapped inside the available 280px without horizontal overflow. The generic message fit in 248px at the mobile breakpoint.
- The confirmed card automatically left after the six-second display period. Browser frame sampling observed downward movement and fading together, and the notes position was held until the card left. Reduced motion removed the visual animation. Keyboard focus moved from the departing confirmation to the saved header status without scrolling.
- The 54 focused Web tests passed, including the timer and focus regression. Changed-file lint, Web type checking and strict OpenSpec validation passed.
- Local review reproduced a page-end scroll jump during dismissal. The reader now retains the article clearance while releasing the moving controls. Chromium verified the same scroll position before and after dismissal, as well as the success card displaying after the notes panel closes.
- The requester exercised and accepted the updated running preview on 2026-12-03 after requesting a narrower mobile confirmation and a timed slide-down and fade. Only Web and API behavior is affected.
