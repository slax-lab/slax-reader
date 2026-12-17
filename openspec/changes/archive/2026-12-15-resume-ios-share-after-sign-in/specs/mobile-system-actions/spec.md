# Spec Delta

## ADDED Requirements

### Requirement: iOS Share can defer a link until sign-in

The iOS Share extension SHALL offer localized guidance when a shared link cannot be saved because sign-in is required. The user SHALL be able to keep the validated HTTP(S) URL and optional title on the device for later confirmation. The extension SHALL explain how to open Slax Reader and distinguish a pending link from a confirmed save. After sign-in, Mobile SHALL offer one confirmation for distinct pending Share links. Signed-in shares SHALL continue to use the standalone extension flow.

#### Scenario: The extension previews the retained link
- **WHEN** the iOS Share extension presents the option to keep a web link
- **THEN** a distinct preview shows the page title supplied by Safari or the sharing app, with the original URL as the fallback
- **AND** the panel emphasizes opening Slax Reader and signing in, and explains that the user confirms the save afterward
- **AND** the panel uses the Mobile brand green with white labels on its primary buttons

#### Scenario: A signed-out user keeps a link
- **WHEN** the user shares a valid URL while signed out and chooses to keep it
- **THEN** the link and optional title remain available after the extension closes
- **AND** the link is offered for confirmation once a verified account is ready in Slax Reader
- **AND** an authenticated save is dispatched only after that user confirms

#### Scenario: A user retains repeated and distinct Share links
- **WHEN** multiple retained Share links are ready for confirmation in the app
- **THEN** a single dialog shows one row per distinct validated URL in a scrollable list, using the page title when available and the URL otherwise
- **AND** repeated shares keep their original position and can supply a missing title
- **AND** confirming binds the displayed links to the presented account and dispatches each distinct save sequentially, with progress and disabled actions during the batch
- **AND** an empty batch presents no confirmation and the existing individual Shortcuts confirmation remains available

#### Scenario: Some links fail after a batch is confirmed
- **WHEN** one or more requests in the confirmed batch fail
- **THEN** each remaining link is still attempted for the same admitted account
- **AND** the retry dialog only lists failures and allows retry or discard of those items
- **AND** successful links are not resubmitted on retry

#### Scenario: A share is rejected because the session has expired
- **WHEN** the share request definitively receives an authentication rejection
- **THEN** the extension offers the same localized handoff and avoids another request under the expired session
- **AND** a still-current rejected session must sign in again before the app offers to confirm the pending link

#### Scenario: A user cancels the handoff
- **WHEN** the user declines to keep the link or discards it in Slax Reader
- **THEN** the link cannot cause a later authenticated save

#### Scenario: An existing signed-in share succeeds
- **WHEN** a valid authenticated share is accepted while Slax Reader is closed
- **THEN** the extension reports the save directly and creates no pending confirmation
