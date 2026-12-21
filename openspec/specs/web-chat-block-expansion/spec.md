# web-chat-block-expansion Specification

## Purpose
Let Web readers inspect chat-answer code blocks and tables that are wider than the snapshot chat panel, without leaving the article.

## Requirements

### Requirement: Overflowing chat code blocks and tables can be expanded

On the Web snapshot chat panel, an assistant answer's code block or table whose content is wider than the panel SHALL show a localized, labeled Expand control. Blocks that fit SHALL NOT show the control. The control SHALL remain clearly visible against the block in light, dark, and E-ink themes, and SHALL be reachable and operable by keyboard. The control SHALL NOT appear on a block while its answer is still streaming. Mermaid diagrams SHALL keep their existing full-view overlay instead.

#### Scenario: Wide block shows the control

- **WHEN** a completed answer contains a code block with lines wider than the chat panel
- **THEN** the block shows an Expand control and its content remains horizontally scrollable in place.

#### Scenario: Narrow block has no control

- **WHEN** a completed answer contains a table that fits within the chat panel
- **THEN** no Expand control appears on that table.

#### Scenario: Panel resize changes overflow

- **WHEN** a reader widens the chat panel until a previously overflowing block fits
- **THEN** the Expand control on that block disappears, and it reappears if the panel narrows again.

### Requirement: Expanded blocks open in a centered dismissible overlay

Activating Expand SHALL open a modal overlay that shows the full block horizontally centered, keeps code monospaced with its highlighting, and scrolls when the block is still larger than the overlay. The overlay SHALL follow the current theme, be dismissible by a Close control, the Escape key, and a click outside the content, and SHALL return focus to the Expand control that opened it.

#### Scenario: Inspect a wide table

- **WHEN** a reader activates Expand on an overflowing table
- **THEN** an overlay shows the whole table centered horizontally at a readable size
- **AND** pressing Escape closes the overlay and focus returns to that Expand control.

#### Scenario: Very wide code in the overlay

- **WHEN** an expanded code block is wider than the overlay
- **THEN** the overlay content fills the available width and scrolls horizontally instead of clipping.
