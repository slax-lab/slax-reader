## ADDED Requirements

### Requirement: Compact article strip labels

Discover SHALL reserve space for the subscription action and prioritize the source over the update date in each recent article card.

#### Scenario: Narrow article strip

- **WHEN** the viewport is at most 768 CSS pixels wide and there are more cards to scroll to
- **THEN** English and Chinese use the same column width, the smaller of 240 CSS pixels and 72% of the strip
- **AND** at 320 CSS pixels the start of the next card remains visible
- **AND** subscribing leaves room for the collection name on the same row

#### Scenario: Long collection name

- **WHEN** the collection name cannot fit beside the subscription control
- **THEN** the name ends with an ellipsis and the control remains to its right on the same line

#### Scenario: Limited space for metadata

- **WHEN** there is not enough space for the source and update label on the same line
- **THEN** the update label and its separator are omitted together
- **AND** the source is ellipsized only if it still exceeds the space beside the recommendation
- **AND** the full update label returns when there is enough space
- **AND** interest recommendations use “与你收藏相似” in Chinese

#### Scenario: Missing source or date

- **WHEN** the source or update date is missing
- **THEN** the remaining value appears without a dangling separator

### Requirement: Featured story text limits

The Discover carousel SHALL limit the headline and summary independently to two lines, with or without cover art.

#### Scenario: Featured text overflows

- **WHEN** a headline or summary would occupy more than two lines
- **THEN** it ends with an ellipsis on its second line while short text retains its natural height

#### Scenario: Multiple featured stories

- **WHEN** the carousel displays its position controls
- **THEN** each bar is 24 CSS pixels wide, with 8 pixels between bars and a 32-pixel-high button

### Requirement: Collection wall text limits

Each Discover collection card SHALL show at most two lines of its name and at most three lines of text across its name and latest article preview. Overflowing text ends with an ellipsis.

#### Scenario: Collection name wraps

- **WHEN** the collection name occupies two lines
- **THEN** its preview occupies at most one line

#### Scenario: Collection name fits on one line

- **WHEN** the collection name fits on one line, including after a resize
- **THEN** its preview can occupy up to two lines
