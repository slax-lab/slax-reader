# Tasks

## 1. Passkey contract and verification

- [x] 1.1 Extend the existing login challenge and proof parsers with the discoverable variant. Verify that old Web and Mobile mailbox payloads remain valid and challenges cannot be used across modes.
- [x] 1.2 Resolve the credential's active owner within the configured RP and reuse assertion verification, account checks, and session issuance. Run focused Passkey domain and HTTP tests covering successful discovery, another selected account, missing or mismatched handles, expiry, replay, and deleted credentials or accounts. Run applicable API generation and layer checks.

## 2. Web login shortcut

- [x] 2.1 Add the localized direct action to Web `/login` using existing controls and tokens. Verify provider and email ordering, browser capability, invitation gating, and valid, absent, invalid and inaccessible remembered-email cases. Check that the existing email form still offers Passkey sign-in on compatible browsers.
- [x] 2.2 Connect manual WebAuthn, cancellation, and the existing auth continuation. Verify the request contains no email, a credential for an account other than the remembered email still receives its own session, the original target and attribution survive, and errors or late responses leave the relevant sign-in controls usable.

## 3. Verification and handoff

- [x] 3.1 Exercise direct sign-in with registered discoverable credentials in a running environment, plus cancel, no usable key, and email/provider smoke flows with and without a remembered address. Record the evidence and any agent-verification gaps in `validation.md`.
- [x] 3.2 Check the required Web themes, interaction states, and viewport widths. Prepare hands-on acceptance for the change requester and record the outcome before opening a PR.
- [x] 3.3 Run the affected application checks, `openspec validate --all --strict`, and the required local review. Resolve Important findings before delivery.

## 4. Web login layout refinement

- [x] 4.1 Group email and direct Passkey sign-in in a divided row. Animate the Web login page and its card height between the methods and email form, reuse the Passkey icon inside the form, and preserve the modal and email code flow.
- [x] 4.2 Verify the running layout, transition, keyboard focus, reduced motion, and themed viewport matrix. Record the evidence and run the affected checks.
- [x] 4.3 Record the requester’s hands-on acceptance of the refined login page.
