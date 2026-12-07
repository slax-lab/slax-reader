# Verification

## Backend login completion refactor

On 2026-12-03 the change requester narrowed the immediate implementation to the backend login completion refactor and asked to preserve analytics inputs. The Web shortcut was still at the proposal review stage at that time.

- `pnpm api -- test test/domain/userEmailLink.test.ts test/domain/collectionAuthAttribution.test.ts test/script/layerArchitecture.test.ts` passed all 116 tests. The Passkey regression exercised real session completion with a substituted credential-verification result and captured both analytics outputs. The API response, first-party login event, and GA4 event retained the `passkey` value. It also checked that the Passkey branch did not call the email code verifier or account creation path.
- `pnpm api -- test` passed 4,695 tests with 171 skipped by the default environment.
- `pnpm api -- typecheck` and `pnpm api -- lint` passed. The lint command reported warnings and zero errors.
- `pnpm api -- gen:all` passed using the public config template and placeholder local database URLs. The tracked generated files were identical.
- `openspec validate --all --strict` passed all 213 items.

### Running-environment smoke

`EMAIL_AUTH_HTTP_SMOKE=1 pnpm api -- test:http` passed using local Workers, disposable PostgreSQL, and a temporary Redis 7.2.17 process behind the fixture REST adapter. The smoke exercised OTP and email-link sessions, registered and used an ES256 software-authenticator Passkey, asserted `login_type: passkey` and a session for the existing account, and rejected replayed proofs. Email delivery was captured locally. Google and Apple OAuth and external analytics delivery were covered by substituted providers or sinks in the automated tests rather than live services.

## Web shortcut implementation

The change requester approved the revised icon and login-page behavior on 2026-12-04. The approved icon was added through the Web icon registry. The change requester completed hands-on testing of the implemented Web shortcut on 2026-12-04 and confirmed that it matched their expectations. The acceptance applies to the agreed shortcut placement, visibility rule, system credential flow, and account-and-key graphic. No further adjustments were requested during acceptance.

- The full API suite passed 4,703 tests with 171 skipped by its default environment. Focused API Passkey, email-link, login-attribution and layer checks passed 160 tests. They cover existing mailbox proof payloads, mode mismatches, owner lookup, missing user handles, expired or consumed challenges, and deleted accounts or credentials.
- `EMAIL_AUTH_HTTP_SMOKE=1 pnpm api -- test:http` passed in local Workers with disposable PostgreSQL, D1 and Redis. It registered discoverable credentials for two separate existing accounts, authenticated the second account with its direct assertion and confirmed its identity by independently requesting user info with the issued session. It also exercised the old mailbox proof, invalid direct handles, and replay rejection. Email delivery was captured locally.
- The full Web suite passed 3,526 tests with 3 skipped. Focused Web login-page, modal and session tests passed 99 tests. API and Web type checks, API generation and lint, Web icon registry checks, and OpenSpec strict validation passed. Targeted Web lint reported zero errors. The full Web lint reported errors in files outside the changed surface.
- A running Nuxt development server and Chrome virtual authenticator exercised the real Web login card. The browser showed the inline path before any remembered address, performed OTP sign-in against a local fixture to seed the cache, showed the last shortcut with that cache, canceled a pending direct attempt by switching to email, displayed and recovered from a substituted API failure, then signed an assertion and followed the return URL with a Web session cookie. Neither direct request sent the remembered email. Desktop light, 768 px dark and 320 px e-ink rendered without horizontal overflow, and the shortcut target was at least 44 px tall.
- The browser run used a loopback fixture API with the real SimpleWebAuthn verifier and a synthetic account. The Workers HTTP run exercised the real backend independently. Live Google/Apple accounts and the physical-device credential picker were outside automated verification.
- A local hands-on preview is available at `http://localhost:4319/`. It can create a credential for the disposable fixture account, clear the preview session without clearing the remembered email, and open the running Web page at `http://localhost:4318/login`.

### Local review

The review checked mode separation at both HTTP entry points, atomic one-use challenges, account and RP ownership, selection of the credential's account instead of the cached account, compatibility of the mobile and Web mailbox payloads, and the unchanged Passkey API and analytics labels. The new request carries no cached mailbox. The Web icon comes from the reviewed original artwork and passes the existing registry validator. The changed call paths stay within the existing Web component and API transport, domain, and repository layers. No Important findings remain in the changed surface.

The independent boundary review on 2026-12-04 reproduced an Important visibility issue with whitespace-only cached data. The optional email control also accepted an address without a dotted domain. The shared cache reader now validates the browser-normalized value against the app's email-domain requirement. Both regression cases failed before the fix and passed afterward. The reviewer reran all 41 login-view tests and found no remaining Important issues. A fresh browser check verified both invalid values kept Passkey inside the email form and a valid value exposed the shortcut.

## Web login layout refinement

On 2026-12-04 the requester approved the revised demo. The running Nuxt login page was exercised in Chromium with a loopback fixture API, a synthetic mailbox, and a Chrome virtual WebAuthn authenticator. Desktop light, 768 px dark, and 320 px e-ink all showed the divided row with targets at least 44 px tall and no horizontal overflow. Opening email sign-in removed the main methods from keyboard and accessibility navigation, focused the mailbox field, and showed the icon on the only active Passkey action. Cancel restored the main methods and email-button focus. Intermediate animation frames confirmed both fading and the movement of the form in each direction. Under reduced motion and in e-ink, the method list collapsed immediately.

The running page also exercised the full-width email path with empty storage, resumed the code-only form after reload, completed OTP against the fixture and cached the mailbox, canceled a pending shortcut request by opening email, and completed a discoverable assertion without sending the cached email. The returned session navigated to the original target. The fixture substituted external identity and mail services. Live Google/Apple authentication and the physical system credential chooser were outside this local run.

The focused Web login, modal, and auth unit suites passed 103 tests. The full Web suite passed 3,530 tests with 3 skipped. Web application typechecking, lint on the changed Vue and test files, and strict OpenSpec validation passed. The requester exercised the refined running page in the local preview.

On 2026-12-07 the requester shortened the shared Chinese Apple sign-in label. Chromium verified the rendered accessible name “Apple 登录” and the 44 px minimum button height on the running login page at desktop light, 768 px dark, and 320 px e-ink. The English page rendered “Sign in with Apple”. The Web login modal uses the same Apple button and translation.

The requester approved the card-height refinement on 2026-12-07. A Chromium frame-level regression check failed before the change because the desktop card jumped from 468 px to 495 px as the email form mounted. After the change, it passed for both directions: the card, title, and terms passed through intermediate positions without overshoot as the form continued its slide and fade. The running page also verified keyboard focus and layout at 768 px dark and 320 px light, immediate switching and focus at 320 px e-ink and desktop reduced motion, and cancellation after resuming a stored code step. The browser used a synthetic mailbox and pending code record. The three focused Web suites passed 103 tests. Web app typechecking, targeted lint, and OpenSpec strict validation passed. A desktop light recording shows both directions. The change requester exercised the latest running login page on 2026-12-07 and approved the final transition and its synchronized card resizing for delivery in PR #787. The approved implementation includes the split shortcuts, the shared Passkey icon in the email form, and the shortened Chinese Apple label.

### Web refinement pre-push review

The final full Web suite passed 3,530 tests with 3 skipped. Web application typechecking, targeted lint, and all 213 OpenSpec validations passed.

Reviewed the final Web refinement against the login layout scenarios in `add-direct-passkey-login`. The review covered remembered-email and capability gates, provider cancellation, inactive-layer interaction, focus, challenge restoration, and the reduced-motion and e-ink paths. The refinement adds no request data, dependencies, or authentication endpoints. The recorded running-page exercise and requester acceptance cover the updated layout and both directions of the transition. No Important findings in the refinement.
