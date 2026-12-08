## ADDED Requirements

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
- **THEN** the button shows three loading dots in the same muted color as the disabled saving label while the request is pending, using Saving in English
- **AND** the dots stay visible and still when the user prefers reduced motion
- **AND** after the server acknowledges the save, the completion icon and disabled saved label use the primary accent color, with Saved as the English label
- **AND** both disabled states sit directly on the paper background, and clickable actions use the filled primary style
- **AND** after the current bookmark becomes readable in local sync, the button becomes an action that opens its reader detail page
- **AND** the saving-to-saved and saved-to-readable transitions fade the primary content out and in unless the user prefers reduced motion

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

#### Scenario: Distinguish the main action, notification list, and Inbox

- **WHEN** the popup opens in its native frame on a page with an available primary action
- **THEN** Save is the 52 CSS pixel filled primary action above a full-width divider that starts the notification and Inbox navigation area
- **AND** the 320 CSS pixel panel uses the Web Inbox light background, with a shared light warm surface across notifications and Inbox below the divider
- **AND** each notification has a 30 CSS pixel full-row hit area, and a text-aligned divider separates two rows within a 65 CSS pixel group
- **AND** the Inbox icon and label are centered together in the full-width 44 CSS pixel action below the notifications
- **AND** the rows use line icons to distinguish followed collections from completed saves
- **AND** the Save action and notification group sit 16 CSS pixels from both popup sides, and keyboard focus remains visible within the controls

#### Scenario: The current tab already displays the saved reader

- **WHEN** the current Slax Reader page identifies the same readable bookmark as the View details destination
- **THEN** the primary area displays a disabled Already saved label in English using the saved state style, with its divider and the toolbar saved check still visible
- **AND** the notification and Inbox surface stays below the divider, with Inbox available when there are no notifications
- **AND** a different reader destination remains available through View details

#### Scenario: Resolve the initial bookmark state

- **WHEN** the popup opens before the current tab's bookmark lookup completes
- **THEN** the popup reserves the 52 CSS pixel primary slot without showing a provisional action
- **AND** notification and Inbox actions remain available during the lookup
- **AND** the primary slot renders the resolved action or status once the lookup completes
- **AND** when an initial lookup fails or cannot determine the bookmark state, the empty slot becomes a retry action labelled Check save status again in English that can resume the existing sign-in flow if the session has expired

### Requirement: Popup usage observation

The Extension SHALL report signed-in Popup usage through its first-party product event endpoint using `screen_name=toolbar_popup`.

#### Scenario: View the native popup

- **WHEN** the Popup content first becomes visible for a confirmed signed-in account
- **THEN** the Extension emits one `screen_viewed` per opening
- **AND** refreshing the bookmark or notifications while it remains open does not emit another view

#### Scenario: Activate a registered control

- **WHEN** the signed-in user activates Save current page, View details, Open Inbox, or a notification row
- **THEN** the Extension emits `element_clicked` with the registered control ID and the interaction time
- **AND** the telemetry request does not delay the action or transmit details of the page or notification

### Requirement: Local account reminders

The popup SHALL derive at most two current-account notifications from the existing PowerSync data. Subscriptions SHALL use the existing unread meaning and omit counts. When both kinds are eligible, the popup SHALL show the highest-ranked subscription first and the highest-ranked readable save second. When only one kind is eligible, the popup SHALL display up to two from that kind in its existing order.

#### Scenario: Both notification kinds are available

- **WHEN** two subscriptions and two readable saves have eligible notifications
- **THEN** the popup displays only the highest-ranked subscription and highest-ranked save, with the subscription first

#### Scenario: One notification kind is available

- **WHEN** notifications are available only for subscriptions or only for readable saves
- **THEN** the popup displays up to two from that kind in its existing order

#### Scenario: Display reminder subjects and statuses

- **WHEN** the popup displays a collection name or bookmark title
- **THEN** the popup shows the subject and its full localized status on the same line
- **AND** a subject that exceeds the remaining width uses a middle ellipsis and keeps its beginning and end
- **AND** the clickable row exposes the complete subject and status to assistive technology

#### Scenario: Save completes after an Inbox visit

- **WHEN** the main Inbox displays a local snapshot while a bookmark is still processing
- **THEN** its subsequent readable state can produce a reminder after reopening the popup

#### Scenario: Inbox clears readable saves

- **WHEN** the main Inbox displays a usable current-account snapshot
- **THEN** all eligible readable save reminders in that snapshot are cleared in that browser and subscription unread cursors are unaffected

#### Scenario: Open a reminder

- **WHEN** a user selects a reminder
- **THEN** the popup hides it and opens the main Inbox for a completed save or selects the matching subscribed collection in Inbox after the corresponding local dismissal or cursor write
- **AND** the popup opens `/` for a completed save or `/?filter=inbox&sub_code=<collection-code>` for a subscription
- **AND** Inbox consumes the subscription code once its subscription list is ready, removes the code from the URL, and keeps later collection switches on the same page
- **AND** entering the collection preserves save reminders and any subscription updates newer than the clicked reminder
- **AND** Inbox consumes the code and displays its main list if the subscription list fails to load or contains no match

#### Scenario: Data temporarily unavailable

- **WHEN** the current account or a usable local snapshot cannot be confirmed
- **THEN** the popup hides the notification section without exposing a previous account's reminders

#### Scenario: The current page finishes processing outside the two notification slots

- **WHEN** an open popup receives a data refresh and the current page becomes readable while the two displayed reminders remain the same
- **THEN** the current page action becomes available for opening its reader

#### Scenario: No unread reminders

- **WHEN** the notification list has no rows
- **THEN** the Inbox action follows directly below the divider

### Requirement: Toolbar unread dot

The Extension SHALL show one red dot on the toolbar icon when the current account has unread content in a subscribed collection that has not been acknowledged by opening the Popup. The dot SHALL update through the existing local sync watch. A tab with a saved page SHALL show a brown outline check, including when the red dot is visible.

#### Scenario: A subscribed collection has unread content

- **WHEN** PowerSync exposes a followed collection with unacknowledged unread content
- **THEN** the red dot appears, including when the subscription is outside the display slots
- **AND** the dot clears when no eligible unacknowledged subscriptions remain or the account signs out

#### Scenario: A save becomes readable

- **WHEN** PowerSync exposes a newly readable save
- **THEN** the save remains eligible for the Popup notification list under its existing rules
- **AND** the save does not affect the toolbar dot

#### Scenario: Open the native Popup

- **WHEN** the signed-in Popup becomes visible
- **THEN** the eligible subscriptions in the current snapshot are acknowledged locally for that account and the dot clears
- **AND** the Popup keeps its reminders and existing dismissal and read rules
- **AND** repeating the same snapshot or moving an already acknowledged reminder into a visible slot keeps the dot off
- **AND** a later subscription update can light the dot again

#### Scenario: Open before the first notification snapshot

- **WHEN** the signed-in Popup opens without a ready candidate list
- **THEN** the Popup acknowledges the first available candidate list for the opening account while it remains open
- **AND** if the Popup closes before receiving that list, the first available subscription reminders can light the dot
- **AND** subsequent subscription updates can light the dot again
