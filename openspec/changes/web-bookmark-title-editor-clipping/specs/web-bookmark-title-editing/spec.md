# Web bookmark title editing delta

## ADDED Requirements

### Requirement: Keep the library title editor in view

The Web library SHALL keep the inline title input within the bookmark row at supported widths. Opening the editor SHALL focus the input and show the beginning of the current title. The full title SHALL remain editable with the native scrolling behavior of a single-line text field.

#### Scenario: Open a title wider than the row

- **WHEN** the reader selects Edit title for a bookmark whose title is wider than the available space
- **THEN** the focused input fits within the row and the beginning of the title is visible

#### Scenario: Edit the end of a long title

- **WHEN** the reader moves the caret to the end of a long title and changes it
- **THEN** the end is visible while editing, the input remains within the row, and the existing confirmation flow saves the edited title
