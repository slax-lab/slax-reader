## ADDED Requirements

### Requirement: Readers can hide the Continue reading strip

The Continue reading heading SHALL offer a text close control. Activating it SHALL hide the strip immediately, without a confirmation step, and SHALL show a notice stating that the strip can be turned back on in Settings, with an action that opens Settings and briefly highlights the Continue reading setting. The hidden state SHALL be stored per account in the current browser and SHALL persist across reloads. While hidden, the strip SHALL NOT render and SHALL leave no reserved space.

#### Scenario: Close the strip

- **GIVEN** the strip shows partially read bookmarks
- **WHEN** the reader activates the close control in its heading
- **THEN** the strip disappears and a notice offers a way to Settings

#### Scenario: Hidden state persists

- **GIVEN** the reader closed the strip
- **WHEN** the reader reloads the Inbox or reads more articles partway
- **THEN** the strip stays hidden

#### Scenario: Another account in the same browser

- **GIVEN** one account closed the strip
- **WHEN** a different account signs in on the same browser
- **THEN** that account sees the strip under its own preference

### Requirement: Settings control Continue reading visibility

The Web settings page SHALL show a "Show Continue reading" switch with a one-line description for signed-in readers, directly below the Reading calendar switch, reflecting the stored preference. Turning it on SHALL make the strip show again under its existing qualification rules; turning it off SHALL hide it as the close control does.

#### Scenario: Turn the strip back on

- **GIVEN** the reader closed the strip
- **WHEN** the reader turns the Continue reading switch on in Settings and returns to the Inbox
- **THEN** the strip shows again if any bookmark qualifies

### Requirement: Continue reading usage is tracked

Opening an article from a strip card SHALL report `bookmark_opened` with `opened_from=continue_reading`. Remove, Archive, and Delete SHALL each report one `element_clicked` with `screen_name=bookmarks` and `element_id` `continue_reading_remove_menu_item`, `continue_reading_archive_menu_item`, or `continue_reading_delete_menu_item`. The heading close control SHALL report `continue_reading_hide_button` on `bookmarks`. The settings switch SHALL report `continue_reading_show_toggle` when turned on and `continue_reading_hide_toggle` when turned off, both on `settings`. Opening or closing the More menu and moving focus SHALL NOT report events. No exposure event SHALL be reported.

#### Scenario: Open from a card

- **WHEN** the reader opens an article from a strip card
- **THEN** one `bookmark_opened` with `opened_from=continue_reading` is reported

#### Scenario: Menu action

- **WHEN** the reader chooses Archive from a card menu
- **THEN** one `element_clicked` with `element_id=continue_reading_archive_menu_item` is reported, and opening the menu reported nothing

#### Scenario: Settings switch

- **WHEN** the reader turns the switch off and then on
- **THEN** `continue_reading_hide_toggle` and then `continue_reading_show_toggle` are reported once each
