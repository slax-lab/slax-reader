## ADDED Requirements

### Requirement: Owner opens the public collection in a new tab

The "View collection" action on the owner's public-collection card on the Web starred-bookmark surface SHALL be a link to the owner's public collection page that opens in a new browser tab. The starred-bookmark surface SHALL remain in place in the original tab. The opened tab SHALL NOT be able to control the original page through `window.opener`. When Reader Web runs as an installed app, a plain click SHALL open the collection page in the same app window instead of a separate browser window; modified and middle clicks keep native link behavior.

#### Scenario: Owner views their collection

- **WHEN** an owner whose collection is public activates "View collection" on the starred-bookmark surface
- **THEN** the public collection page opens in a new tab
- **AND** the original tab still shows the starred-bookmark surface

#### Scenario: Installed app window

- **WHEN** Reader Web runs as an installed app and the reader plainly clicks "View collection"
- **THEN** the collection page opens in the same app window
