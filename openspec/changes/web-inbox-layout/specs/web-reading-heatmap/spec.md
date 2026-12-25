## MODIFIED Requirements

### Requirement: Archived bookmarks in the library calendar

The Web library SHALL display a reading calendar by default below the expanded desktop navigation at 921 CSS px or wider when the current account's local bookmarks are readable after initial synchronization. Each non-deleted bookmark with a valid archive timestamp SHALL contribute one count to its current local calendar date. Days with one, two, three, and four or more archived bookmarks SHALL use four increasing accent levels; days with none SHALL have no background, and today SHALL be marked by a centered 16px-wide, 2px-high rounded line at 50% opacity below the day number instead of a frame. The month title SHALL use 14px type and the subtitle SHALL use 90% of the 12px tag size (10.8px).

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

#### Scenario: Today gains reading activity

- **WHEN** the first archive for today appears
- **THEN** today's cell gains its activity fill and retains the line below its number
