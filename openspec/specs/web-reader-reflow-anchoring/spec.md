# web-reader-reflow-anchoring Specification

## Purpose
Keep the reader on the passage they are reading when the HTML article column of the Web reader changes width, so that opening, closing, or resizing the side panel or the window rewraps the text without moving the reader to another part of the article.

## Requirements

### Requirement: Keep the top reading line in place across article width changes

When the column of an HTML article in the Web reader changes width, the reader SHALL keep the text at the top reading line at the same screen position. The top reading line is the line just below the reader's top bar, the same reference line that reading-position restore uses. Sources of a width change include the side panel opening, closing, or being resized and the browser window being resized. The text SHALL stay within 2 px of its previous screen position in every rendered frame of the width transition and after it ends, not only after the transition ends. When the article is scrolled to the very top, it SHALL remain at the top. PDF bookmarks and reader text-size changes keep their own passage-preserving behavior and are not governed by this requirement.

#### Scenario: Close the side panel to read with a wider column
- **WHEN** the reader is in the middle of an HTML article on a desktop layout where the open side panel narrows the article column, and the reader closes the panel
- **THEN** the article column widens and the text rewraps
- **AND** the text that was at the top reading line remains at the top reading line during and after the transition

#### Scenario: Open the side panel
- **WHEN** the reader is in the middle of an HTML article and opens the Analysis, Chat, or Comment panel, and the panel narrows the article column
- **THEN** the text that was at the top reading line remains at the top reading line during and after the transition

#### Scenario: Resize the side panel by dragging
- **WHEN** the reader drags the side panel edge so that the article column narrows or widens continuously
- **THEN** the text at the top reading line remains at the top reading line throughout the drag and after release

#### Scenario: Resize the browser window
- **WHEN** the browser window is resized or enters or leaves full screen so that the article column changes width
- **THEN** the text at the top reading line remains at the top reading line after each resize step

#### Scenario: Width changes without a rewrap
- **WHEN** the side panel opens or closes on a layout wide enough that the article column keeps its width
- **THEN** the scroll position does not change

#### Scenario: Reader at the top of the article
- **WHEN** the article is scrolled to the very top and the article column changes width
- **THEN** the article remains scrolled to the top

### Requirement: The reader's own scrolling takes precedence over anchoring

Keeping the reading line in place SHALL NOT override the reader's own scrolling or an explicit navigation, including one that happens while the article column is still changing width. When the reader scrolls with a wheel, trackpad, touch, scrollbar, or keyboard, or when the application navigates to a quote, mark, highlight link, outline heading, or saved reading position, the reader SHALL treat the resulting position as the new reference. The rest of the width change and later width changes SHALL keep that new position, and SHALL NOT return to the earlier position. A smooth navigation scroll SHALL NOT be interrupted by the width change; where it stops, the reader SHALL treat that position as the new reference.

#### Scenario: Scroll during a panel transition
- **WHEN** the reader scrolls while the article column is still changing width after the panel opens or closes
- **THEN** the page follows the reader's scroll without being pulled back
- **AND** the remainder of the width transition keeps the newly reached reading line in place

#### Scenario: Navigate to a quote, then change the width
- **WHEN** the reader jumps to a quoted passage from the Chat, Analysis, or Comment panel and then closes the panel
- **THEN** the passage reached by the jump remains at the top reading line after the panel closes

#### Scenario: Restore a saved reading position while the panel opens automatically
- **WHEN** an article opens with a saved reading position and the side panel opens automatically during startup
- **THEN** the article settles at the saved reading position, as it does without the panel opening

#### Scenario: Open a highlight link while the panel opens automatically
- **WHEN** an article opens from a link to one of its highlights and the side panel opens automatically during startup
- **THEN** the page scrolls to the highlight and stays there while the panel finishes opening
- **AND** the page is not pulled back to the position it had before the jump

#### Scenario: Smooth navigation during a width change
- **WHEN** a smooth scroll to a passage is in progress and the article column starts or continues changing width
- **THEN** the smooth scroll runs until the browser ends it, without being stopped by the width change
- **AND** any width change after it stops keeps the position it reached at the top reading line
