## MODIFIED Requirements

### Requirement: Cards identify the article and resume reading

Each card SHALL show the bookmark's display title (the reader's custom title when set) with an ellipsis when it exceeds the layout’s line limit, and below it a progress bar with the read percentage as text to its right. The progress label SHALL use the Web light text token while the progress fill retains the accent color. The card SHALL NOT show the site or the last-read time. The full display title SHALL remain available as the card's tooltip and in its accessible name together with the read percentage. The title SHALL keep clear of the card's More control, and its line breaks SHALL NOT change when the control appears. Activating a card by pointer or keyboard SHALL open the article and restore the saved reading position under the existing restoration rules.

#### Scenario: Card content

- **GIVEN** three qualifying bookmarks, including one read to 42% whose title exceeds two lines
- **WHEN** the reader opens the Inbox
- **THEN** its card shows the title on two lines ending in an ellipsis, a progress bar, and "42% read", and no site or time

#### Scenario: Full title on hover

- **GIVEN** a card with a truncated title
- **WHEN** the reader hovers the card
- **THEN** the full title is shown as a tooltip and the More control appears without overlapping the title text

#### Scenario: Resume from a card

- **GIVEN** a card shows a bookmark read to 42%
- **WHEN** the reader clicks the card or focuses it and presses Enter
- **THEN** the article opens at the saved position

## ADDED Requirements

### Requirement: Desktop cards adapt to the visible count

At viewport widths of at least 768px, the Web Inbox SHALL use two equal columns for one or two Continue reading cards and three equal columns for three cards. Titles SHALL occupy one line with an ellipsis on overflow in the two-column layout and retain their two-line allowance in the three-column layout.

#### Scenario: One card

- **WHEN** only one bookmark qualifies on desktop
- **THEN** the card occupies the left column at the same width as it would with two cards

#### Scenario: A third card appears

- **WHEN** the desktop strip grows from two cards to three
- **THEN** the three cards share one row equally and allow up to two title lines

#### Scenario: A card leaves

- **WHEN** two cards remain after a desktop card is removed
- **THEN** the cards split the available row equally after the gap and truncate long titles on the first line

#### Scenario: Narrow viewport

- **WHEN** the viewport is narrower than 768px
- **THEN** the strip keeps its horizontal scrolling layout and two-line title allowance for all card counts
