# Web collection feed presentation

## ADDED Requirements

### Requirement: Space before the subscribed personal Inbox text list

Reader Web SHALL leave 16px of space at the top of the personal Inbox text list when the subscribed avatar row is directly above it. The spacing SHALL apply when a reader chooses Text view or uses a narrow screen that automatically shows the text layout.

#### Scenario: Read a populated personal Inbox below subscribed avatars

- **WHEN** the personal Inbox displays a text list immediately below the subscribed avatar row
- **THEN** the list has 16px of space at the top
- **AND** the update timestamp stays hidden

#### Scenario: Open a different list or toolbar state

- **WHEN** the reader uses Card view, has no subscribed avatar row, is viewing a subscribed collection, or has a source-filter row between the avatars and the list
- **THEN** that state keeps its existing list spacing
