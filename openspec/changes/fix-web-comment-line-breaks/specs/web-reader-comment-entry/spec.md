# Spec Delta

## ADDED Requirements

### Requirement: Preserve top-level comment line breaks

The Web reader SHALL display stored line breaks, blank lines and indentation in top-level comments on bookmark and shared detail pages while allowing ordinary text to wrap to the panel width.

#### Scenario: Multiline comment after submission

- **WHEN** a reader posts a top-level comment with two lines followed by a blank line and an indented paragraph on a bookmark
- **THEN** the comment panel shows the separate lines, blank line and indentation both immediately and after reload

#### Scenario: Existing comment on a shared page

- **WHEN** a reader opens a shared page with a top-level comment containing a long sentence followed by a manual line break
- **THEN** the sentence wraps at the available width and the text after the break starts on a new line
