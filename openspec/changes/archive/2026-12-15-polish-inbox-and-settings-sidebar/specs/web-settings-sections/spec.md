# Web settings sections

## ADDED Requirements

### Requirement: Desktop settings navigation has an open sidebar

Above the Web settings mobile breakpoint, the left navigation on `/user` SHALL sit directly on the page background with no enclosing background, border, or rounded frame. Adjacent links SHALL have the same vertical spacing as the bookmarks sidebar. The active section link SHALL retain its visible highlight and keyboard focus SHALL remain visible.

#### Scenario: Open settings on desktop

- **WHEN** a user opens `/user` at a desktop width
- **THEN** the sidebar links and heading appear directly on the page background
- **AND** adjacent links such as Account and Preferences have a 4px vertical gap
- **AND** the current section link remains highlighted
