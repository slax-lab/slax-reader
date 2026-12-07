# Direct Passkey Sign-in on Web

## Why

Readers who already have a Slax Reader passkey currently open email sign-in and enter a mailbox before asking the browser to use it. A shortcut on the Web login page lets readers on a browser with a remembered sign-in address go straight to system credential selection.

## What Changes

- On Web `/login`, show “邮箱登录” and “通行证登录” (“Email” and “Passkey” in English) side by side with a vertical divider when the browser supports Passkey sign-in and has a valid remembered sign-in email for the current site. Otherwise keep the full-width email action.
- Opening email sign-in collapses and fades the main method list and moves the email form into its space while the card smoothly adjusts to the active panel’s height. Cancel reverses the transition and returns focus to the email action. During email entry, the form offers the only Passkey action and uses the same icon. The dedicated login page switches immediately when reduced motion is requested or the e-ink theme is active.
- Shorten the shared Chinese Apple sign-in label to “Apple 登录” on the Web login page and in the Web login modal.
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

On 2026-12-04 the change requester approved the revised interactive demo for the dedicated Web login page. Their feedback replaces the stacked email and Passkey shortcuts with a split row beneath the providers, moves the email form up as the methods fade and collapse, and limits the expanded view to the form and its icon-bearing Passkey action. Cancel restores the methods and focus. The demo included valid and absent remembered addresses, the email and code steps, cancellation and shortcut activation, light, dark and e-ink themes, reduced motion, and desktop, 768 px and 320 px widths. The requester authorized implementation of this layout and transition.
