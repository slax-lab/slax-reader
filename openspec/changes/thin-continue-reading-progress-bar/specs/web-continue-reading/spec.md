# Spec Delta

## MODIFIED Requirements

### Requirement: Cards identify the article and resume reading

Each card SHALL show the bookmark's display title (the reader's custom title when set) on at most two lines, truncated with an ellipsis when it does not fit, and below it a progress bar with the read percentage as text to its right. The progress bar SHALL be 3px tall, and the space between the bar and the percentage text SHALL be 16px. The bar SHALL fill the width that remains after that space and the percentage text. The card SHALL NOT show the site or the last-read time. The full display title SHALL remain available as the card's tooltip and in its accessible name together with the read percentage. The title SHALL keep clear of the card's More control, and its line breaks SHALL NOT change when the control appears. Activating a card by pointer or keyboard SHALL open the article and restore the saved reading position under the existing restoration rules.

#### Scenario: Card content

- **GIVEN** a qualifying bookmark read to 42% whose title is longer than the card width
- **WHEN** the reader opens the Inbox
- **THEN** its card shows the title on two lines ending in an ellipsis, a 3px progress bar, and "42% read" 16px to the right of the bar, and no site or time

#### Scenario: Full title on hover

- **GIVEN** a card with a truncated title
- **WHEN** the reader hovers the card
- **THEN** the full title is shown as a tooltip and the More control appears without overlapping the title text

#### Scenario: Resume from a card

- **GIVEN** a card shows a bookmark read to 42%
- **WHEN** the reader clicks the card or focuses it and presses Enter
- **THEN** the article opens at the saved position
