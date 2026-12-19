# web-continue-reading Specification

## Purpose
Give Reader Web users a zero-input way back to their own partially read bookmarks from the top of the Inbox, using local reading progress.

## Requirements

### Requirement: Inbox shows a Continue reading strip for partially read bookmarks

Reader Web SHALL show a "Continue reading" strip at the top of the Inbox list, above the subscribed-collection avatar row when that row is present. The strip SHALL list bookmarks from the reader's own library whose locally saved reading progress is above 0% and below 95%, that were last read within the past 14 days, and that are neither archived nor in the trash. It SHALL order them by last-read time, most recent first, and SHALL show at most three. The strip SHALL NOT include articles from subscribed collections that are not saved in the reader's own library.

#### Scenario: Recently read bookmarks qualify

- **GIVEN** the reader opened five Inbox bookmarks in the past 14 days and stopped each between 10% and 80%
- **WHEN** the reader opens the Inbox
- **THEN** the strip shows the three most recently read of them, most recent first

#### Scenario: Finished, stale, or unopened bookmarks do not qualify

- **GIVEN** a bookmark read to 97%, a bookmark last read 20 days ago, and a bookmark that was never scrolled
- **WHEN** the reader opens the Inbox
- **THEN** none of them appears in the strip

#### Scenario: Archived and trashed bookmarks do not qualify

- **GIVEN** a partially read bookmark is archived or moved to the trash on any device
- **WHEN** the change syncs to the browser
- **THEN** the bookmark leaves the strip

#### Scenario: Collection articles outside the library are not shown

- **GIVEN** the reader read half of an article in a subscribed collection without saving it
- **WHEN** the reader opens the Inbox
- **THEN** the article does not appear in the strip

### Requirement: The strip is global to the Inbox and hidden when it has nothing to resume

The strip SHALL keep the same content whichever subscribed-collection avatar is selected. It SHALL NOT render, and SHALL leave no reserved space, when no bookmark qualifies, while a search is active, while a source filter is applied, outside the Inbox view, or when local-first storage is unavailable.

#### Scenario: Switching to a subscribed collection

- **GIVEN** the strip shows three bookmarks
- **WHEN** the reader selects a subscribed collection avatar
- **THEN** the strip still shows the same three bookmarks above the avatar row

#### Scenario: Nothing to resume

- **GIVEN** no bookmark qualifies
- **WHEN** the reader opens the Inbox
- **THEN** no strip, heading, or placeholder is shown

#### Scenario: Searching

- **WHEN** the reader enters a search query
- **THEN** the strip is not shown until the search is cleared

### Requirement: Cards identify the article and resume reading

Each card SHALL show the bookmark's display title (the reader's custom title when set) on at most two lines, truncated with an ellipsis when it does not fit, and below it a progress bar with the read percentage as text to its right. The card SHALL NOT show the site or the last-read time. The full display title SHALL remain available as the card's tooltip and in its accessible name together with the read percentage. The title SHALL keep clear of the card's More control, and its line breaks SHALL NOT change when the control appears. Activating a card by pointer or keyboard SHALL open the article and restore the saved reading position under the existing restoration rules.

#### Scenario: Card content

- **GIVEN** a qualifying bookmark read to 42% whose title is longer than the card width
- **WHEN** the reader opens the Inbox
- **THEN** its card shows the title on two lines ending in an ellipsis, a progress bar, and "42% read", and no site or time

#### Scenario: Full title on hover

- **GIVEN** a card with a truncated title
- **WHEN** the reader hovers the card
- **THEN** the full title is shown as a tooltip and the More control appears without overlapping the title text

#### Scenario: Resume from a card

- **GIVEN** a card shows a bookmark read to 42%
- **WHEN** the reader clicks the card or focuses it and presses Enter
- **THEN** the article opens at the saved position

### Requirement: Cards offer remove, archive, and delete

Each card SHALL expose a "More" control when hovered or focused. Its menu SHALL offer Remove from Continue reading, Archive, and Delete. Each action SHALL take effect immediately, remove the card, let the next qualifying bookmark fill the slot, and show a success notice, matching the Inbox list's archive and delete behavior. Remove SHALL NOT change the bookmark's library state or its saved reading position. A removed bookmark SHALL qualify again after its reading progress is next updated.

#### Scenario: Remove a bookmark from the strip

- **GIVEN** the strip shows a bookmark the reader no longer intends to finish
- **WHEN** the reader chooses Remove from Continue reading
- **THEN** the card disappears, the bookmark stays in the Inbox, and reopening it still restores its position

#### Scenario: Removed bookmark is read again

- **GIVEN** the reader removed a bookmark from the strip
- **WHEN** the reader later opens it and scrolls further
- **THEN** the bookmark qualifies for the strip again

#### Scenario: Archive from the strip

- **WHEN** the reader chooses Archive on a card
- **THEN** the bookmark leaves the Inbox and the strip, and appears in Archive

#### Scenario: Delete from the strip

- **WHEN** the reader chooses Delete on a card
- **THEN** the bookmark moves to the trash and the next qualifying bookmark appears in the strip

#### Scenario: Keyboard access to the menu

- **WHEN** the reader tabs to a card's More control and activates it
- **THEN** the menu opens, its items are reachable by keyboard, and Escape closes it

### Requirement: The strip follows Web themes and responsive widths

The strip SHALL use Web semantic theme tokens and render correctly in light, dark, and e-ink modes. At widths below 768px it SHALL scroll horizontally instead of compressing cards.

#### Scenario: Narrow width

- **GIVEN** a viewport 375px wide with three qualifying bookmarks
- **WHEN** the reader opens the Inbox
- **THEN** the cards keep a readable width and scroll horizontally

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
