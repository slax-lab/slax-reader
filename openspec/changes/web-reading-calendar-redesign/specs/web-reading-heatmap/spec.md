## MODIFIED Requirements

### Requirement: Archived bookmarks in the library calendar

The Web library SHALL display a reading calendar by default below the expanded desktop navigation at 921 CSS px or wider when the current account's local bookmarks are readable after initial synchronization. Each non-deleted bookmark with a valid archive timestamp SHALL contribute one count to its current local calendar date. Days with one, two, three, and four or more archived bookmarks SHALL use four increasing accent levels; days with none SHALL have no background, and today SHALL be outlined when it has none.

#### Scenario: Opening the library

- **WHEN** a signed-in reader opens the desktop library with the calendar enabled and readable local bookmarks
- **THEN** the calendar opens on the current month, including when the readable cache has zero archived bookmarks

#### Scenario: Local bookmark availability changes

- **WHEN** Local First is disabled, the current account has not completed its first synchronization, or the calendar cannot read the local bookmark cache
- **THEN** the calendar and its month subscription are absent
- **WHEN** the sync connection drops and the same account's previously synchronized local bookmarks remain readable
- **THEN** the calendar continues to display local data

#### Scenario: Switching library tabs

- **WHEN** the reader changes tabs while the current account's local bookmark cache remains readable
- **THEN** the calendar keeps its selected month

#### Scenario: Moving a bookmark out of the archive

- **WHEN** the local archive date is cleared for a bookmark in the displayed month
- **THEN** the corresponding day loses that bookmark and the subtitle count updates without reloading the page

### Requirement: Calendar interaction measurement

The Web library SHALL emit the registered Q9 click events on genuine activations, including `reading_heatmap_hide_button` for the close control, and SHALL NOT emit expand or collapse events. Events SHALL exclude archive counts, bookmark identifiers, and selected dates.

#### Scenario: Pointer rests on a date cell

- **WHEN** a reader points at a date cell without activating it
- **THEN** the calendar emits no Q9 event

#### Scenario: Closing the calendar is measured

- **WHEN** the reader activates the close control
- **THEN** the library emits one `element_clicked` event with `screen_name=bookmarks` and `element_id=reading_heatmap_hide_button`
## ADDED Requirements

### Requirement: Calendar header, navigation, and visibility

The calendar header SHALL have a title showing the displayed month and year, which opens an anchored month picker with year navigation, and a subtitle stating the count as a sentence using "读完" / "finished". Neither header line SHALL wrap at the sidebar width. Readers SHALL be able to select a day to see its count, close the calendar from its header, and control visibility in Preferences per account on the current browser.

#### Scenario: Reading the month count

- **WHEN** the displayed month has loaded and no date is selected
- **THEN** the subtitle states that month's total, such as "读完 4 篇" / "4 finished", including a total of zero for a past month
- **WHEN** the displayed month is the current month and its total is zero
- **THEN** the subtitle reads "读完一篇，今天就会亮起来" / "Finish one and today lights up"

#### Scenario: Selecting a date

- **WHEN** the reader selects a date
- **THEN** the subtitle states that day's count, such as "13 日读完 2 篇" / "2 finished on Dec 13", including a count of zero
- **WHEN** the reader selects the same date again
- **THEN** the selection clears and the subtitle returns to the month count

#### Scenario: Comparing months

- **WHEN** the reader opens the month picker or changes its year
- **THEN** each available month shows its total as a number
- **AND** selecting a month closes the picker and opens that month in the calendar
- **WHEN** the reader clicks anywhere outside the open picker
- **THEN** the picker closes

#### Scenario: Revealing the close control

- **WHEN** the pointer is outside the calendar and keyboard focus is not inside it
- **THEN** the header's text close control is not visible and keeps its space, so the header does not shift
- **WHEN** the pointer moves over the calendar or keyboard focus enters it, or the device has no hover capability
- **THEN** the close control is visible

#### Scenario: Closing the calendar

- **WHEN** the reader activates the header's text close control
- **THEN** the calendar is hidden immediately without confirmation and the setting persists for that account in the browser
- **AND** the shared top notice states that the calendar can be turned back on in Settings, with an action that opens Settings and briefly highlights the Reading calendar row

#### Scenario: Hiding the calendar in Preferences

- **WHEN** the reader disables the calendar in Preferences
- **THEN** its sidebar entry and data subscriptions are absent
- **AND** the setting persists for that account in the browser

## REMOVED Requirements

### Requirement: Date navigation and visibility

**Reason**: The collapsible heading and the count line under the grid are replaced by a two-line header with a close control.

**Migration**: See "Calendar header, navigation, and visibility". Collapsing is replaced by closing; the Preferences switch and month picker behavior carry over.
