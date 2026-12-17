# web-settings-sections Specification

## Purpose
Keep Web settings entries in their designated sections with deduplicated navigation, and align reader typography controls across Web and Mobile.

## Requirements

### Requirement: Settings entries appear once in their designated section

The signed-in Web settings page SHALL place Subscription preferences under Account and Skills + CLI, API Key, and Third-party binding under Connections. The Account and Connections section links SHALL lead to their respective groups.

#### Scenario: Open signed-in settings

- **WHEN** a signed-in user opens Web settings
- **THEN** Subscription preferences appears once in Account
- **AND** Skills + CLI, API Key, and Third-party binding each appear once in Connections.

#### Scenario: Open a section directly

- **WHEN** a signed-in user opens `/user#account` or `/user#connections`
- **THEN** settings selects and navigates to the requested section and shows that section's own entries.

### Requirement: Desktop settings navigation has an open sidebar

Above the Web settings mobile breakpoint, the left navigation on `/user` SHALL sit directly on the page background with no enclosing background, border, or rounded frame. Adjacent links SHALL have the same vertical spacing as the bookmarks sidebar. The active section link SHALL retain its visible highlight and keyboard focus SHALL remain visible.

#### Scenario: Open settings on desktop

- **WHEN** a user opens `/user` at a desktop width
- **THEN** the sidebar links and heading appear directly on the page background
- **AND** adjacent links such as Account and Preferences have a 4px vertical gap
- **AND** the current section link remains highlighted
