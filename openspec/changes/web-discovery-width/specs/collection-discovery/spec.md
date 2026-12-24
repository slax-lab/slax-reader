## ADDED Requirements

### Requirement: Inline subscriptions on Discover articles

The collection name beside a Discover article SHALL have a borderless subscription action. Other collection subscription surfaces SHALL keep their existing presentation.

#### Scenario: Visitor can subscribe

- **WHEN** an article belongs to an unsubscribed collection
- **THEN** the action displays a decorative plus icon and the localized short Subscribe label in a muted color
- **AND** hovering changes only the icon and label to the accent color without shifting the action or adding a background

#### Scenario: Subscriber hovers or focuses the action

- **WHEN** the reader hovers or keyboard-focuses the borderless Subscribed label
- **THEN** the separator and Unsubscribe action appear to its right without a background or outer border or any movement of the collection name or Subscribed label

### Requirement: Discover article cover feedback

Discover SHALL apply the same hover effect to covers in the featured carousel and the recent article strip.

#### Scenario: Hovering an article cover

- **WHEN** a pointer hovers over a cover on a hover-capable device with motion enabled outside e-ink mode
- **THEN** the image scales to 104% within its existing frame over 200ms and returns to its original size when the pointer leaves
- **AND** the frame and surrounding text stay in place

### Requirement: Discover featured article carousel

Discover SHALL present the lead and up to three secondary articles in one shared lead layout, without a separate secondary row. For multiple stories the controls SHALL show only clickable position bars aligned with the left edge of the cover. Each bar SHALL retain its accessible position label. Hidden stories SHALL be inert. A single story SHALL have no rotation controls.

#### Scenario: Reading and resuming

- **WHEN** multiple stories are visible in the carousel and automatic playback is enabled
- **THEN** the active story advances every six seconds and wraps to the first
- **AND** hovering pauses rotation and leaving starts a fresh interval
- **AND** keyboard focus, an open collection panel and a hidden page suspend rotation

#### Scenario: Manual selection

- **WHEN** a reader selects a position
- **THEN** the corresponding story replaces the active story while the carousel height remains stable
- **AND** manual selection remains available when rotation is paused or reduced motion or e-ink mode is active

### Requirement: Discover aligns with the Inbox

The Discover header and main area SHALL share a centered 1200px maximum width including 28px padding on each side. At a fixed desktop viewport, the logo, brand and theme switcher SHALL keep their Inbox positions. The language control SHALL retain its position while the theme switcher initializes.

#### Scenario: Switching pages on a desktop

- **WHEN** a reader goes from the Inbox to Discover at a 1440px viewport without a reserved scrollbar
- **THEN** the header and main content start 148px from the left and span 1144px
- **AND** the shared brand and theme controls stay aligned
- **AND** the Daily Reader masthead uses a 54px font size for both populated and empty pages

#### Scenario: Narrow window

- **WHEN** the viewport is narrower than 1200px
- **THEN** the header and main content retain their 28px insets without page-level horizontal scrolling
- **AND** at 420px or below both headers show the logo without the wordmark, retain its accessible name and keep the theme switcher in the same position

### Requirement: Fluid Discover masthead

The Daily Reader masthead SHALL scale linearly from 32px at a viewport width of 320px to 54px at 1200px, retaining those limits outside the range.

#### Scenario: Resizing a populated or empty page

- **WHEN** the viewport shrinks from 1200px through 768px to 320px
- **THEN** the masthead decreases continuously from 54px through 43.2px to 32px

### Requirement: Discover lead story proportions

Above 900px, the pictured lead SHALL center the cover and text vertically. After subtracting the 36px gap, the cover SHALL occupy 40% of the available width and the text SHALL occupy 60%. The cover SHALL retain its 16:10 aspect ratio.

#### Scenario: Pictured article at full shell width

- **WHEN** the lead has a usable cover and the content area is 1144px wide
- **THEN** the cover is approximately 443px by 277px and the text column is approximately 665px wide

#### Scenario: Stacked or text-only article

- **WHEN** the viewport is 900px wide or narrower
- **THEN** the cover, if available, appears above the text
- **AND** when no article has a usable cover, no image space is reserved at any viewport width

### Requirement: Empty Discover invites topic suggestions

When no collections are available, Discover SHALL display the localized topic question as the secondary text below the empty heading. The existing suggestion and email actions SHALL appear together 32px below the question without a separate card.

#### Scenario: No collections are available

- **WHEN** the collection list is empty
- **THEN** the topic question appears once, followed by the feedback button and email link

#### Scenario: Suggestions below collections

- **WHEN** collections are available
- **THEN** the topic question and both actions remain centered below the collections without a surrounding border or background
- **AND** a single 1px divider spans the content width above the suggestion area

#### Scenario: A filter matches no collections

- **WHEN** the list contains collections but none match the filter
- **THEN** the page keeps its filter controls, no-match message and suggestion section with a top divider

### Requirement: Recent article titles and horizontal scrollbar

In the recent article strip, titles below pictures SHALL show one line with ellipsis when needed. The strip SHALL keep its native horizontal scrolling and use a light thumb matching the inactive carousel bars, with a 3px visible height where custom scrollbar sizing is supported.

#### Scenario: Inspect a truncated headline

- **WHEN** a reader hovers or keyboard-focuses a title that exceeds one line
- **THEN** the title shows up to two lines in the space reserved for the title and metadata, hiding that article's metadata without moving the strip
- **AND** leaving the title and moving focus away restores its original layout

#### Scenario: Inspect a short headline

- **WHEN** the title fits on one line
- **THEN** the metadata stays visible on hover and focus
