# Tasks

## 1. Gate before implementation

- [ ] 1.1 Get the change requester's approval of `proposal.md`, the delta spec and `design.md`; record the approval date at the top of `proposal.md`. Verify the record is present before any code edit.
- [ ] 1.2 Offer the optional requirements-discovery demo for the new entry page and the archive copy additions (`DESIGN.md` §10.1). When accepted, hold dependent work, update the artifacts from the feedback and record the approval in `proposal.md`. When declined, proceed with no record.
- [ ] 1.3 Read `DESIGN.md`, `apps/web/AGENTS.md` and `apps/api/AGENTS.md` before the first edit in each application; verify by naming the profile, renderer and token files used in the `validation.md` notes.

## 2. API: accounts, data and admission

- [ ] 2.1 Add `GUEST_ARCHIVE_USER_IDS` and the two limit keys to `script/deploy/runtimeKeys.ts`, `script/generate-worker-types.ts` and the API runtime documentation; add `isGuestArchiveUser` and the language-to-account lookup with unit tests for empty, malformed and valid values.
- [ ] 2.2 Add the additive Prisma migration for `sr_guest_save` and `sr_guest_block`; verify with the migration test suite that it applies on the historical schema and that no existing table changes.
- [ ] 2.3 Add the idempotent bootstrap script that creates the `en` and `zh` archive accounts with `snapshot_sharing` true and the `youtube_article` and `podcast` Labs features; verify that a second run changes nothing.
- [ ] 2.4 Implement the canonical link and the credential-parameter refusal (design D4, D5) with unit tests for: fragment, each tracking parameter, each refused parameter name, private IPv4 and IPv6, `localhost`, user info and port.
- [ ] 2.5 Implement the block list read and the stored-copy lookup, including the other-language lookup for non-media links; verify with repository tests for exact link, host match, media and non-media cases.
- [ ] 2.6 Implement the limit check and the guest save row insert in one transaction with the per-device lock; verify with an integration test that two concurrent requests from one device create one row, and that `failed` and `refused` rows restore the allowance.
- [ ] 2.7 Add `POST /v1/guest_archive/save` with the contracts in `packages/contracts`, the auth whitelist entry and the rate-limit entry; verify with handler tests for each response: `existing`, `created`, each refusal reason, each limit kind, `verification_failed`, and the unavailable state without `GUEST_ARCHIVE_USER_IDS`.
- [ ] 2.8 Confirm that the route creates nothing under a personal account and sends no outbound request before the Turnstile check; verify with a flow test that asserts the bookmark owner and the fetch mock call count.

## 3. API: capture refusal and removal

- [ ] 3.1 Record in `validation.md` which origin status and header information each fetcher returns to the capture flow; this decides which D5 signals are enforceable.
- [ ] 3.2 Add the post-fetch refusal for archive accounts (`noarchive`, `isAccessibleForFree` false, and the status signals that 3.1 found); verify with capture flow tests that no body is stored, the reason is recorded, the guest save row becomes `refused`, and a personal-account capture of the same page is unchanged.
- [ ] 3.3 Mark the guest save row `failed` when a guest capture ends in failure; verify with a flow test.
- [ ] 3.4 Add the optional `guest_archive` field to the snapshot metadata; verify with a content test that it is true only for archive owners and that the owner name and avatar are absent for them.
- [ ] 3.5 Add `script/guest-archive-takedown.ts` (report by default, `--apply` to change); verify with a script test that the copy becomes unreadable for a visitor and that a later save of the link and of its host is refused.

## 4. Web: archive copy in the public reader

- [ ] 4.1 Record in `validation.md` what `/b/<id>` shows today for a pending and for a failed capture, for a visitor without a session.
- [ ] 4.2 Add the processing and failure states for archive copies with the repeated metadata request; verify with a component test for pending, completed, failed and refused, and that the request stops at a terminal status.
- [ ] 4.3 Exclude copies that are not complete from the share cache; verify with a server middleware test that a pending response carries no shared-cache lifetime and a complete response keeps the current one.
- [ ] 4.4 Add the source bar, the copy-link control, the next-link control and the removal-request control, shown only when `guest_archive` is true; verify with component tests for archive and ordinary snapshots, keyboard focus and accessible names.
- [ ] 4.5 Confirm that the existing save action on an archive copy completes one Fork after sign-in; verify with the existing Fork tests plus one case whose source is an archive copy.

## 5. Web: entry page

- [ ] 5.1 Add `/archive` to the auth whitelist and create the page with the input, save action, public-copy statement and sign-in control; verify with a page test that an anonymous visit renders without redirect and that `?url=` fills the input and sends no request.
- [ ] 5.2 Integrate Turnstile and the save call; map each response to its state: navigate to `/b/<id>`, show the refusal reason, or open the existing sign-in modal for a limit. Verify with a page test for each response.
- [ ] 5.3 Route a signed-in user's submit to the existing save flow; verify with a page test that the guest route is not called.
- [ ] 5.4 Add the device list in browser storage (newest first, at most 20) and the configured examples for a first visit; verify with unit tests for add, order, limit and absent storage.
- [ ] 5.5 Add every new string to `i18n/locales/en.json` and `zh.json`; verify with the repository i18n coverage check that no key is missing in either language.
- [ ] 5.6 Send the save request, capture result, copy-link and sign-in prompt events through the existing event intake; verify with tests that each payload has the device identity and has no full link, network address or email address.

## 6. Automated checks

- [ ] 6.1 Run the API typecheck, lint and test suites and the HTTP smoke test documented in `docs/api/DEVELOPMENT-DOCUMENT-EN.md`; record commands and results in `validation.md`.
- [ ] 6.2 Run the Web typecheck, lint, unit and integration suites documented in `docs/web/development.md`; record commands and results in `validation.md`.
- [ ] 6.3 Run the `packages/contracts` checks and the repository `pnpm agent:check`; record results.
- [ ] 6.4 Run `openspec validate --all --strict`; it must pass.

## 7. Running-environment verification

- [ ] 7.1 Prepare the local environment per `docs/LOCAL-SETUP.md` with both archive accounts and test limits. Record the setup in `validation.md`.
- [ ] 7.2 Exercise every scenario of **Public entry page** and **Anonymous save into an archive copy** in a browser without a session: a web page, a YouTube video with captions and a podcast episode. Record what was observed for each.
- [ ] 7.3 Exercise **One copy for each link and language**: same link from a second browser profile, a link with tracking parameters, a media link in the other language.
- [ ] 7.4 Exercise **Refused links**: private address, credential parameter, a page with `noarchive`, a page with paid-content markup, a blocked link.
- [ ] 7.5 Exercise **Guest allowance**: second new link, stored copy after use, failed capture, the site media limit with a test value, and the next UTC day with a shifted clock or test data.
- [ ] 7.6 Exercise **Archive copy presentation** and **Processing and failure states**, including the Fork after sign-in and the second-visitor cache case.
- [ ] 7.7 Exercise **Removal and block list** with the takedown script.
- [ ] 7.8 Exercise **Interface languages and themes**: English and Chinese; light, dark and e-ink; desktop, 768px and 320px, for the entry page and the archive copy. Capture the visual groups that `docs/DEFINITION-OF-DONE.md` requires.
- [ ] 7.9 Exercise **Archive measurement**: read the recorded events for one full visit and confirm their fields.
- [ ] 7.10 Run the affected smoke flows for regression: an account save by URL, a personal public snapshot at `/b/<id>`, and the Fork flow. Record results and name every item that was not verified with its reason.

## 8. Delivery

- [ ] 8.1 Update `docs/web/development.md` and `docs/api/DEVELOPMENT-DOCUMENT-EN.md` with the new route, runtime keys, bootstrap script, takedown script and the archive smoke flow; verify that each link resolves.
- [ ] 8.2 Record in `validation.md` the post-processing steps that ran for one archive capture (tags, overview, vector indexing) and their cost signal, for the follow-up decision named in the design risks.
- [ ] 8.3 Tell the owner of the data reports the archive account ids so that user counts exclude them; record who was told and when.
- [ ] 8.4 Ask the human whether the CLI, Extension or Mobile package versions increment for the contract additions (`docs/release/VERSIONING.md`); record the answer.
- [ ] 8.5 Get the human's hands-on acceptance of the entry page and the archive copy in the prepared environment before the pull request (`DESIGN.md` §10.2); record who accepted, the date and what was adjusted.
- [ ] 8.6 Run the local pre-push review of `REVIEW.md` (Bugs, Security, Compliance) and resolve every Important finding; record the result.
- [ ] 8.7 Open the task pull request from `feat/slax-archive` to `dev` with the repository template, the line `OpenSpec: slax-archive`, the Test plan that links `validation.md`, and the key visuals.
