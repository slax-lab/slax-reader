## ADDED Requirements

### Requirement: Inline subscriptions on Discover articles

The collection name beside a Discover article SHALL have a borderless subscription action. The wall keeps an outlined button, while the drawer and standalone Collection controls retain their existing presentation.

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
- **AND** in light and dark themes a fixed 1px black border at 3% opacity follows the rounded inside edge before, during and after zoom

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

#### Scenario: Signed-in reader returns to the Inbox

- **WHEN** a signed-in reader views Discover
- **THEN** the Inbox link retains its 14px label, 1px border and right alignment with 12px horizontal padding and a minimum height of 32px, or 40px for a coarse pointer
- **AND** keyboard focus highlights the existing border without shifting the header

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

Above 900px, the pictured lead SHALL start its text column 28px below the cover's top edge, regardless of the amount of copy. After subtracting the 36px gap, the cover SHALL occupy 40% of the available width and the text SHALL occupy 60%. The cover SHALL retain its 16:10 aspect ratio.

#### Scenario: Pictured article at full shell width

- **WHEN** the lead has a usable cover and the content area is 1144px wide
- **THEN** the cover is approximately 443px by 277px and the text column is approximately 665px wide

#### Scenario: Switching from a long summary to a short one

- **WHEN** the active pictured story changes on a desktop
- **THEN** the cover and collection row keep their respective top positions
- **AND** the headline, summary and metadata flow down in order with unused space below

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

In the recent article strip, all titles SHALL show one line with ellipsis when needed. The strip SHALL keep its native horizontal scrolling and use a light thumb matching the inactive carousel bars, with a 3px visible height where custom scrollbar sizing is supported.

#### Scenario: Scroll the strip

- **WHEN** the reader scrolls horizontally
- **THEN** the thumb appears on the divider above the collection wall and hides 800ms after the last scroll event without changing layout
- **AND** the thumb is transparent at rest and does not appear on hover alone

#### Scenario: Indicate additional articles at either edge

- **WHEN** recent articles extend beyond one or both sides of the visible strip
- **THEN** only the sides with more content fade toward the edge
- **AND** the fades update after scrolling and resizing, disappear when all articles fit, and do not intercept input

#### Scenario: Inspect a truncated headline

- **WHEN** a reader hovers or keyboard-focuses a title that exceeds one line
- **THEN** the title shows up to two lines in the space reserved for the title and metadata, hiding that article's metadata without moving the strip
- **AND** leaving the title and moving focus away restores its original layout

#### Scenario: Inspect a short headline

- **WHEN** the title fits on one line
- **THEN** the metadata stays visible on hover and focus

## MODIFIED Requirements

### Requirement: Front page and Collection wall

Discover SHALL open with a front page: a masthead with the date and the number of articles added this week, summed over the eligible Collections' weekly counts, a lead article with a cover, up to three further articles with covers from Collections other than the lead's, and the remaining stream articles. When a front-page cover turns out unusable in the browser, its slot SHALL pass to the next article with a cover. When no article has a usable cover, the lead SHALL be set without an image. Each remaining article SHALL reserve a 16:10 cover frame with the Collection chip, article title and metadata below. A pending, missing or unusable cover in this strip SHALL have a deep navy placeholder that pulses while visible, with a static alternative for reduced motion and e-ink. A usable cover SHALL replace the placeholder without moving the text. Below it, Discover SHALL show every eligible Collection as a cover that displays an image from its newest covered article or its mark, its name, its newest article title, its article count, and a badge with the recommendation, the week's count or its last update. Each Collection SHALL keep one artwork color from a fixed palette and SHALL show its avatar, the publisher account's picture as on the Collection page and in the Inbox, beside its name, in its panel and where an article has no usable cover; a Collection without a loadable avatar SHALL show its first character on its color instead.

Selecting a Collection's cover or chip SHALL open a dialog with its description, counts, subscribe action, up to six newest articles loaded from its public Collection page when the dialog opens, and a link to that page, without leaving Discover. Labels such as 今天更新 SHALL count calendar days in the reader's time zone and SHALL be rendered in the browser. Escape or the backdrop SHALL close the dialog and return focus to the control that opened it.

A visitor SHALL be able to filter the wall by text matched against Collection names, descriptions and preview titles without a network request. The page SHALL support light, dark and e-ink themes and remain usable without horizontal scrolling from 320px to desktop widths.

#### Scenario: Lead without a duplicated Collection

- **WHEN** the two newest articles with covers come from the same Collection
- **THEN** the first leads and the second moves to the strip of remaining articles, while the secondary slots take covered articles from other Collections

#### Scenario: Site icon as the newest cover

- **WHEN** the newest article's cover is a 64×64 site icon and the next article's cover is 1280×544
- **THEN** the icon is never shown enlarged, the next article leads, and the newest article appears in the strip with a placeholder above its title

#### Scenario: Preview a Collection before subscribing

- **WHEN** a visitor selects a Collection cover
- **THEN** a dialog loads and lists that Collection's six newest articles with a subscribe action, and closing it returns focus to the cover

#### Scenario: Filter matches nothing

- **WHEN** a visitor types a term that matches no Collection
- **THEN** the wall shows a no-match message and clearing the term restores every Collection

#### Scenario: Narrow viewport

- **WHEN** Discover is opened at a 320px viewport in dark theme
- **THEN** stories stack in one column, the wall uses two columns, text and controls remain readable, and nothing overflows horizontally

#### Scenario: Missing or loading cover in the strip

- **WHEN** a recent article has no cover, its cover is pending or its image fails validation
- **THEN** its linked placeholder occupies the same space as the neighboring covers, with a single linked title below the collection name
- **AND** adjacent placeholders pulse 0.6s apart on a 2.4s cycle and the pulse stops when the placeholder leaves the viewport or a valid image loads

#### Scenario: Collection wall below the recent article strip

- **WHEN** the recent article strip is present
- **THEN** a single thin rule spans the content width between the strip and the wall
- **AND** the wall heading starts 40px below the rule, matching the gap above the recent articles heading
- **AND** without a strip the wall receives no additional separator

#### Scenario: Consistent Collection panels

- **WHEN** the wall shows several Collections
- **THEN** their lower panels share the theme’s solid surface, subtle border, primary title, muted supporting text and outlined subscription control
- **AND** the cover artwork and its badge retain their own colors
- **AND** in light and dark themes, supported browsers blur only the artwork behind the badge, keeping its text sharp. E-ink retains an opaque badge without blur.
