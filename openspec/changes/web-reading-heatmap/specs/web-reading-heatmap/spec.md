## ADDED Requirements

### Requirement: Archived bookmarks in the library calendar

The Web library SHALL display a five-level reading heatmap by default below the expanded desktop navigation. Each non-deleted bookmark with a valid archive timestamp SHALL contribute one count to its current local calendar date. The five daily intensity levels SHALL represent zero, one, two, three, and four or more archived bookmarks.

#### Scenario: Opening the library

- **WHEN** a signed-in reader opens the library with the heatmap enabled
- **THEN** the calendar opens on the current month and waits for the current account's local data before displaying counts

#### Scenario: Moving a bookmark out of the archive

- **WHEN** the local archive date is cleared for a bookmark in the displayed month
- **THEN** the corresponding day loses that bookmark without reloading the page

### Requirement: Date navigation and visibility

The library SHALL support selecting a day to see its count. Selecting the displayed month label SHALL open an anchored picker with 12 color-coded month totals and year navigation. Readers SHALL be able to collapse the calendar and control visibility in Preferences per account on the current browser.

#### Scenario: Folding the Reading calendar module

- **WHEN** the reader collapses Reading calendar
- **THEN** the heading matches the other desktop navigation rows in height
- **WHEN** the reader expands Reading calendar
- **THEN** the heading and calendar appear on one shared surface
- **AND** hovering the heading button tints the entire surface
- **AND** moving the pointer off the heading button restores the normal surface, including when it moves into the calendar

#### Scenario: Comparing months

- **WHEN** the reader opens the month picker or changes its year
- **THEN** the picker displays that year's month totals as individual color-coded cells
- **AND** selecting a month closes the picker and opens that month in the calendar

#### Scenario: Hiding the heatmap

- **WHEN** the reader disables the heatmap in Preferences
- **THEN** its sidebar entry and data subscriptions are absent
- **AND** the setting persists for that account in the browser

### Requirement: Calendar interaction measurement

The Web library SHALL emit the registered Q9 click events on genuine activations. It SHALL emit at most one grid hover event per account per list entry after 300 milliseconds of continuous mouse presence on a loaded visible date grid. Events SHALL exclude archive counts, bookmark identifiers, and selected dates.

#### Scenario: Brief pointer crossing

- **WHEN** a mouse pointer leaves the date grid before 300 milliseconds or the grid becomes unavailable
- **THEN** the pending hover is cancelled
