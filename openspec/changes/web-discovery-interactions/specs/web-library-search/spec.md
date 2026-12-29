## ADDED Requirements

### Requirement: Shared Web search field

The Web library and Discover SHALL reuse one search field with the existing Web magnifier and clear icons, a single focus border and accessible input and clear labels.

#### Scenario: Search the library

- **WHEN** the reader types in the library field
- **THEN** typing alone does not submit a search and Enter submits the trimmed query
- **AND** clearing resets the search and restores focus to the input

#### Scenario: Open compact search

- **WHEN** the reader opens compact library search
- **THEN** the same field accepts input between the existing cancel and submit controls and dismissal restores focus to the opener
