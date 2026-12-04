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
