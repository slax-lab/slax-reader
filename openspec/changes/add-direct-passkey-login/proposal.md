# Direct Passkey Sign-in on Web

## Why

Readers who already have a Slax Reader passkey currently open email sign-in and enter a mailbox before asking the browser to use it. A shortcut on the Web login page lets readers on a browser with a remembered sign-in address go straight to system credential selection.

## What Changes

- Add “通过通行密钥登录” / “Sign in with a passkey” as the final sign-in option on Web `/login`, after email, when the browser supports Passkey sign-in and has a valid remembered sign-in email from the current site. Readers without a remembered address continue through the email form to use Passkeys.
- Open the browser or operating-system credential chooser on activation. Complete sign-in as the account owning the selected credential and continue to the original destination without requesting an email address or sending a code.
- Return to usable sign-in options when the reader cancels. Provide localized recovery guidance when the browser or server reports a failure that can be distinguished from cancellation.
- Retain the existing email and provider options, the mailbox-first passkey path, and the Web sign-in modal flow.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `passkey-authentication` adds direct discoverable-credential sign-in from the Web login page.

## Impact

Web login UI and localization, passkey proof validation and account lookup in the API, and passkey request contracts. Native Mobile, extension UI, credential enrollment and management, and database schema are outside the scope. The earlier merged `add-passkey-auth` change establishes the baseline for this follow-up. Archive the changes in sequence or together under the repository's same-capability rule.

## Requirements-discovery review

On 2026-12-03 the change requester selected Web first and review of a static demonstration. After the first demonstration, the change requester revised visibility to reuse the existing remembered sign-in email as the shortcut condition and keep the email form path when the address is absent. The revised demonstration compares both login-page states and shows the expanded email form. The original flow demonstration covers the login page, system picker, successful continuation, waiting, cancellation, an unavailable or failed credential, and a browser without Passkey support. It includes desktop, 768 px and a narrow 320 px mockup in light, dark and e-ink. The system picker illustrates the selection step and its actual appearance belongs to the browser and device.

On 2026-12-04 the change requester accepted the overall login-page layout and visibility demo and requested a refinement to the shortcut icon. After viewing the Solar line key, the change requester asked for a redesign. The updated preview uses an original account outline and a compact vertical key. On 2026-12-04 the change requester approved the updated static demonstration and authorized implementation, including the 20 px account-and-key icon, the cached-email visibility rule, and the existing inline email alternative. The reviewed flow includes shortcut activation, system verification, completion, cancellation, failure and unavailable states, and the documented Web viewport and theme variants. Hands-on acceptance of the running implementation follows separately.
