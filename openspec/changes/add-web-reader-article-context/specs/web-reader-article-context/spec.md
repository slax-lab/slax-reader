# web-reader-article-context

## ADDED Requirements

### Requirement: Top bar shows the article title after it scrolls away

On the web snapshot reader at widths above 768px, the top bar SHALL show the article title as plain text once the in-article title has scrolled under the top bar, and SHALL hide it again when the in-article title is visible. At widths of 768px and below, the top bar MUST NOT show the article title.

#### Scenario: Reader scrolls past the title on desktop

- **WHEN** the reader, at a width above 768px, scrolls until the in-article title is under the top bar
- **THEN** the top bar shows the article title on one line, truncated with an ellipsis if it does not fit

#### Scenario: Reader returns to the top

- **WHEN** the in-article title becomes visible again
- **THEN** the top bar no longer shows the article title

#### Scenario: Narrow width

- **WHEN** the reader reads at a width of 768px or below
- **THEN** the top bar does not show the article title at any scroll position

### Requirement: Interacting with the top-bar title never moves the reading position

Clicking, double-clicking, or selecting the top-bar title MUST NOT scroll the page. The title text SHALL be selectable and copyable.

#### Scenario: Reader clicks the top-bar title

- **WHEN** the reader clicks the title shown in the top bar
- **THEN** the scroll position is unchanged

#### Scenario: Reader copies the top-bar title

- **WHEN** the reader selects the top-bar title and copies it
- **THEN** the copied text is the article title and the scroll position is unchanged

### Requirement: Article info card

The top bar SHALL show an article info button at every scroll position and width. Activating it SHALL open a card that shows the article source, the full article title, the current section, the read percentage, and a progress bar. The card SHALL close on a second activation of the button, on Escape, and on a click outside the card, and MUST NOT open on hover. Opening or closing the card MUST NOT scroll the page.

#### Scenario: Reader opens the card mid-article

- **WHEN** the reader activates the article info button while reading a section
- **THEN** the card shows the full title, that section as the current section, and a read percentage computed the same way as the Inbox Continue reading progress, and the scroll position is unchanged

#### Scenario: Percentage matches Continue reading

- **GIVEN** an own bookmark shown in the Inbox Continue reading strip as "23% read"
- **WHEN** the reader opens it from that card, the saved position is restored, and the reader opens the article info card without scrolling
- **THEN** the article info card shows 23% read

#### Scenario: Reader hovers the top bar

- **WHEN** the pointer rests on the top bar or the button without activating it
- **THEN** the card does not open

#### Scenario: Reader closes the card

- **WHEN** the card is open and the reader presses Escape
- **THEN** the card closes, focus returns to the article info button, and the scroll position is unchanged

### Requirement: Table of contents from body headings

The card SHALL list the article body's section headings in document order, mark the current section, and scroll to a section only when the reader chooses its entry. The table of contents MUST be built from headings in the rendered article body and MUST NOT use the AI outline. When the body has no section headings, the card SHALL omit the table of contents and still show the title and progress.

#### Scenario: Reader chooses a section

- **WHEN** the reader chooses a table-of-contents entry
- **THEN** the page scrolls so that heading sits just below the top bar, and the card closes

#### Scenario: Article without headings

- **WHEN** the reader opens the card on an article whose body has no section headings
- **THEN** the card shows the source, title, read percentage, and progress bar, and no table of contents

### Requirement: Article context supports all reading themes

The top-bar title, the article info button, and the card SHALL render in the light, dark, and e-ink themes. In e-ink they MUST NOT animate, blur, or use smooth scrolling.

#### Scenario: E-ink theme

- **WHEN** the reader uses the e-ink theme and opens the card or chooses a section
- **THEN** the card appears without transition and the page jumps to the section without smooth scrolling
