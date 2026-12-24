# Spec Delta

## MODIFIED Requirements

### Requirement: Explicit toolbar actions

The Extension SHALL open a native action popup from the toolbar and its action shortcut for a signed-in user. The popup SHALL offer saving the current page and opening Inbox, in that order.

#### Scenario: Open without saving

- **WHEN** a signed-in user invokes the toolbar action or its shortcut
- **THEN** the popup opens without submitting a save

#### Scenario: Invoke the toolbar action while signed out

- **WHEN** a signed-out user invokes the toolbar action or its shortcut
- **THEN** the Extension opens or focuses the existing Slax sign-in destination

#### Scenario: Choose a popup action after the session expires

- **WHEN** the user chooses Save, Inbox, or a notification from a popup with an expired session, or that action reports a current-session authorization failure
- **THEN** the Extension opens or focuses the sign-in destination
- **AND** a passive background authorization failure clears the session without opening a sign-in tab

#### Scenario: Choose an action

- **WHEN** the user chooses Save current page or Open Inbox
- **THEN** Save uses the existing page or PDF collector, and Open Inbox opens the Web home route (`/`) in a new tab

#### Scenario: Click the webpage outside the popup

- **WHEN** the user clicks the webpage outside the action popup
- **THEN** the browser closes the popup

#### Scenario: Save an ordinary webpage from the popup

- **WHEN** the user saves an ordinary unsaved webpage
- **THEN** the disabled button displays a colorful beam around its dark surface, with three white loading dots and the existing localized saving label while the request is pending
- **AND** the beam and dots stay visible and still when the user prefers reduced motion
- **AND** after the server acknowledges the save, the disabled button shows the muted Already saved label in the saved state style, without a completion icon, and the beam ends with the saving state
- **AND** while the acknowledged save remains unreadable, the button shows only the muted Already saved label without the snapshot action or its divider
- **AND** after the current bookmark becomes readable in local sync, the button becomes an action that opens its reader detail page and shows the muted Already saved label, a divider and the localized Open snapshot label, followed by the same gray chevron shape as Inbox
- **AND** the saving-to-saved and saved-to-readable transitions fade the primary content out and in unless the user prefers reduced motion
- **AND** after acknowledgement, the dark Save current page treatment and label stay absent throughout successful processing and the transition to Open snapshot

#### Scenario: Reopen the popup before processing completes

- **WHEN** the user reopens the popup on a page whose save was accepted in the same browser session but remains unreadable
- **THEN** the popup shows the disabled saved label until the reader action becomes available

#### Scenario: Save submission fails

- **WHEN** the save request fails without an acknowledgement
- **THEN** the popup shows actionable feedback and enables retry, or uses the sign-in handoff on authorization failure
- **AND** an ordinary save failure identifies saving the current page as the action to retry
- **AND** a Labs rejection shows the existing localized reason and a link to the Labs settings

#### Scenario: Save a page blocked by the save policy

- **WHEN** the save service rejects the page URL as unsupported
- **THEN** the popup states that the page cannot be saved

#### Scenario: Processing ends in failure after acknowledgement

- **WHEN** the current unreadable bookmark reaches the failed processing state
- **THEN** the popup enables the save action again so the user can retry through the existing collector

#### Scenario: The saved source URL is normalized

- **WHEN** a save is stored under the API's normalized source URL
- **THEN** the popup recognizes the synchronized bookmark from the original source tab and can open its reader after processing

#### Scenario: Display the current page and its actions

- **WHEN** the signed-in popup opens with one eligible reminder
- **THEN** the 360 by 260 CSS pixel light surface displays the brand above a white card with the active tab title, a dark Save button, and an outlined Inbox button in that order
- **AND** both buttons are 40 CSS pixels high and separated by eight CSS pixels
- **AND** a single centered reminder below the card displays a dot, the subject and status, and a chevron
- **AND** keyboard users can focus each available action in visual order

#### Scenario: The current tab already displays the saved reader

- **WHEN** the current Slax Reader page identifies the same readable bookmark as the Open snapshot destination
- **THEN** the primary area displays a disabled Already saved label using the saved state style, with the toolbar saved check still visible
- **AND** Inbox stays available inside the card even when there are no notifications
- **AND** a different reader destination remains available through Open snapshot

#### Scenario: Resolve the initial bookmark state

- **WHEN** the popup opens without a confirmed bookmark state for the current tab, URL and account, and the lookup has not completed
- **THEN** the popup displays a centered loading indicator and exposes the loading status to assistive technology in the reserved 40 CSS pixel primary slot
- **AND** the status is non-interactive and the indicator remains visible with reduced motion
- **AND** notification and Inbox actions remain available during the lookup
- **AND** the primary slot renders the resolved action or status once the lookup completes
- **AND** when an initial lookup fails or cannot determine the bookmark state, the loading indicator is replaced by a retry action labelled Check save status again in English that can resume the existing sign-in flow if the session has expired

#### Scenario: Open on a page with a confirmed bookmark state

- **WHEN** the popup opens on a tab whose bookmark state was already confirmed in the same browser session for the current URL and account
- **THEN** the primary slot shows the matching action or status when the popup content first becomes visible, without a loading indicator
- **AND** the popup confirms the state in the background and replaces the action or status when the result differs
- **AND** a failed or inconclusive background check leaves the displayed action or status in place

#### Scenario: A confirmed state belongs to another page or account

- **WHEN** the tab has moved to another URL, or the account has changed, since the state was confirmed
- **THEN** the popup does not use that state

#### Scenario: Reopen on a page with a recent PDF operation

- **WHEN** the popup opens on a tab that has a retained PDF save operation for the current URL and account
- **THEN** the popup shows the loading indicator until the PDF state is restored, even if a bookmark state was already confirmed

#### Scenario: Reopen on a page with a save in progress

- **WHEN** the popup opens while a save for the current page is in progress or was acknowledged
- **THEN** an earlier unsaved state does not make Save current page available

#### Scenario: Reminders refresh during the initial lookup

- **WHEN** the reminder data refreshes while the bookmark lookup is running
- **THEN** the primary slot renders the result of the running lookup when it completes
- **AND** a later check can update the action or status
