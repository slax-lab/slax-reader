## ADDED Requirements

### Requirement: Discover header language switch

Discover SHALL group the language switch with the right-side account action. The logo and theme switcher remain on the left.

#### Scenario: Switching language from the header

- **WHEN** an anonymous or signed-in reader views Discover in either language above 320 CSS pixels
- **THEN** the switch appears immediately before Sign in or My Inbox
- **AND** a decorative outlined globe precedes the target language in the same accessible button
- **AND** the globe and language label use the Inbox label color at rest
- **AND** the controls remain usable without horizontal scrolling on narrow screens

#### Scenario: Expanded theme picker

- **WHEN** the viewport exceeds 320 CSS pixels but the expanded theme picker leaves insufficient space for the language label
- **THEN** the globe remains available with its accessible name and the label returns when space permits

#### Scenario: Compact Discover header

- **WHEN** the viewport is 320 CSS pixels wide or narrower
- **THEN** the language switch is hidden and excluded from keyboard navigation
- **AND** the logo, horizontal theme switcher and account action remain available

## MODIFIED Requirements

### Requirement: Featured story text limits

The Discover carousel SHALL limit each headline to two lines and the combined headline and summary to four lines, with or without cover art. Overflowing text ends with an ellipsis and short text retains its natural height.

#### Scenario: Featured headline fits on one line

- **WHEN** a headline fits on one line, including after a resize
- **THEN** its summary can occupy up to three lines

#### Scenario: Featured headline wraps

- **WHEN** a headline occupies two lines, including after a resize
- **THEN** its summary occupies at most two lines

#### Scenario: Multiple featured stories

- **WHEN** the carousel displays its position controls
- **THEN** each bar is 24 CSS pixels wide, with 8 pixels between bars and a 32-pixel-high button
