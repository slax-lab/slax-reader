# web-reading-heatmap Specification

## Purpose
Show readers how their archived bookmarks are distributed across days and months in a Web library calendar, with month navigation and an account-scoped visibility preference.

## Requirements

### Requirement: Archived bookmarks in the library calendar

The Web library SHALL display a five-level reading heatmap by default below the expanded desktop navigation at 921 CSS px or wider when the current account's local bookmarks are readable after initial synchronization. Each non-deleted bookmark with a valid archive timestamp SHALL contribute one count to its current local calendar date. The five daily intensity levels SHALL represent zero, one, two, three, and four or more archived bookmarks.

#### Scenario: Opening the library

- **WHEN** a signed-in reader opens the desktop library with the heatmap enabled and readable local bookmarks
- **THEN** the calendar opens on the current month, including when the readable cache has zero archived bookmarks

#### Scenario: Local bookmark availability changes

- **WHEN** Local First is disabled, the current account has not completed its first synchronization, or the calendar cannot read the local bookmark cache
- **THEN** the calendar and its month subscription are absent
- **WHEN** the sync connection drops and the same account's previously synchronized local bookmarks remain readable
- **THEN** the calendar continues to display local data

#### Scenario: Switching library tabs

- **WHEN** the reader changes tabs while the current account's local bookmark cache remains readable
- **THEN** the calendar keeps its selected month and expanded or collapsed state

#### Scenario: Moving a bookmark out of the archive

- **WHEN** the local archive date is cleared for a bookmark in the displayed month
- **THEN** the corresponding day loses that bookmark without reloading the page

### Requirement: Date navigation and visibility

The library SHALL support selecting a day to see its count. The text-only 14 px month label SHALL open an anchored picker with 12 color-coded month totals and year navigation. Readers SHALL be able to collapse the calendar and control visibility in Preferences per account on the current browser.

#### Scenario: Folding the Reading calendar module

- **WHEN** the reader collapses Reading calendar
- **THEN** the heading matches the other desktop navigation rows in height, text colors, and hover background
- **AND** the calendar glyph is 16 px within the aligned desktop navigation icon slot
- **WHEN** the reader expands Reading calendar
- **THEN** the heading and calendar appear on one shared surface
- **AND** hovering the heading button leaves the shared surface background unchanged

#### Scenario: Comparing months

- **WHEN** the reader opens the month picker or changes its year
- **THEN** the picker displays that year's month totals as individual color-coded cells
- **AND** selecting a month closes the picker and opens that month in the calendar

#### Scenario: Reading the archive count under the grid

- **WHEN** the displayed month has loaded and no date is selected
- **THEN** the calendar shows the sum of that month's daily archive counts when it is greater than zero
- **AND** a zero monthly total has no label
- **WHEN** the reader selects a date
- **THEN** the calendar shows only that day's count, including a count of zero

#### Scenario: Hiding the heatmap

- **WHEN** the reader disables the heatmap in Preferences
- **THEN** its sidebar entry and data subscriptions are absent
- **AND** the setting persists for that account in the browser

### Requirement: Calendar interaction measurement

The Web library SHALL emit the registered Q9 click events on genuine activations. Events SHALL exclude archive counts, bookmark identifiers, and selected dates.

#### Scenario: Pointer rests on a date cell

- **WHEN** a reader points at a date cell without activating it
- **THEN** the calendar emits no Q9 event
