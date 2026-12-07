# Direct Passkey Sign-in on Web

## ADDED Requirements

### Requirement: Web login offers direct Passkey sign-in

The Web login page SHALL offer a localized Passkey sign-in action alongside the email entry in a divided row below the configured providers when the browser supports Passkeys and has a valid remembered sign-in email for the current site. It SHALL start an interactive system credential selection only after the reader activates the action.

#### Scenario: A supported browser has a remembered sign-in address

- **WHEN** an unauthenticated reader visits Web `/login` in a compatible browser with a valid remembered sign-in email for the current site
- **THEN** “邮箱登录” and “通行证登录” in Chinese or “Email” and “Passkey” in English appear side by side, with a vertical divider
- **AND** the page waits for activation before opening the system credential chooser

#### Scenario: A supported browser has no usable remembered sign-in address

- **WHEN** an unauthenticated reader visits Web `/login` in a compatible browser with an absent, invalid or inaccessible remembered sign-in email
- **THEN** the shortcut is absent from the main list of sign-in methods
- **AND** opening email sign-in keeps its existing Passkey action available

#### Scenario: A browser lacks Passkey support

- **WHEN** the browser does not support Passkey sign-in
- **THEN** the shortcut is absent and available email and provider sign-in methods remain usable

#### Scenario: A reader opens and closes the email form

- **WHEN** the reader opens email sign-in
- **THEN** the main method list fades and collapses while the email form moves into its space and the card smoothly adjusts to the form’s height
- **AND** the inactive methods cannot receive focus or be activated and the supported email-entry Passkey action uses the shared icon
- **AND** cancelling closes the form, reverses the transition and restores focus to the email action
- **AND** switching is immediate under reduced motion or the e-ink theme

#### Scenario: A reader resumes an email code challenge

- **WHEN** Web `/login` restores an issued email code challenge
- **THEN** it shows only the email code panel, leaving other sign-in methods available on cancellation

#### Scenario: A reader cancels or cannot complete sign-in

- **WHEN** the reader dismisses system selection, has no usable credential, or the request fails
- **THEN** the page makes the existing sign-in options usable and permits another attempt
- **AND** distinguishable failures have localized recovery guidance and cancellation remains quiet

### Requirement: A discoverable assertion signs in its credential owner

The system SHALL authenticate the active verified-mailbox account that owns the credential selected in the interactive system ceremony. It SHALL require a valid assertion for the configured relying party and a single-use challenge issued to the direct sign-in flow.

#### Scenario: A reader selects an existing credential

- **WHEN** the reader activates the shortcut, selects a stored Slax Reader Passkey, and completes the required system verification
- **THEN** the system signs the reader in to that credential's existing account and continues to the original destination
- **AND** the reader is never asked to enter an email address or obtain an email code

#### Scenario: Multiple accounts have credentials in the browser

- **WHEN** the system presents saved Passkeys from multiple accounts and the reader chooses one
- **THEN** a successful sign-in adopts the selected credential's account even if the remembered sign-in address belongs to another account

#### Scenario: The assertion cannot authenticate the credential owner

- **WHEN** the challenge is expired, replayed, or issued for a different sign-in mode, or the assertion, registered credential, account, or verified mailbox is invalid for direct sign-in
- **THEN** no session or account is created and the available sign-in options become usable

#### Scenario: The reader leaves or switches sign-in methods

- **WHEN** the reader leaves the page or changes sign-in methods during the shortcut attempt
- **THEN** a late shortcut response cannot replace the active sign-in or navigate the reader
