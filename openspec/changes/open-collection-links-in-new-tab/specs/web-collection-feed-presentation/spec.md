## ADDED Requirements

### Requirement: Collection page opens in a new tab from the Inbox header

When a subscribed collection is selected in the Inbox, its header "View collection" action SHALL be a link to that collection's public page that opens in a new browser tab. The Inbox page SHALL keep its selected collection, list, and scroll position. The opened page SHALL attribute the visit to the Inbox entry. The opened tab SHALL NOT be able to control the Inbox page through `window.opener`. When Reader Web runs as an installed app, a plain click SHALL open the collection page in the same app window instead of a separate browser window; modified and middle clicks keep native link behavior.

#### Scenario: Open the collection page from the Inbox

- **WHEN** a reader viewing a subscribed collection in the Inbox activates "View collection"
- **THEN** the collection's public page opens in a new tab and records the Inbox as its entry
- **AND** the original tab still shows the same Inbox collection and scroll position

#### Scenario: Standard link gestures

- **WHEN** the reader middle-clicks, modifier-clicks, or copies the address of "View collection"
- **THEN** the browser treats it as a link to the collection's public page

#### Scenario: Expired subscription renewal is unchanged

- **WHEN** the selected subscription has expired and the reader activates Renew
- **THEN** the collection page opens in the current tab as before

#### Scenario: Installed app window

- **WHEN** Reader Web runs as an installed app and the reader plainly clicks "View collection"
- **THEN** the collection page opens in the same app window
