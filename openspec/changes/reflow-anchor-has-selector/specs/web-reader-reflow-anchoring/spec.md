## ADDED Requirements

### Requirement: Reflow anchoring does not require CSS :has() support

The Web reader SHALL select the blocks used when anchoring text reflow without passing a CSS `:has()` selector to `querySelectorAll`. Browsers that reject `:has()` selectors SHALL keep the existing anchoring behavior and SHALL NOT emit selector syntax errors while scrolling. The selected block elements SHALL remain equivalent to selecting paragraphs, list items, headings, quotes, code, figures, table cells, divs without article-block descendants, and (for width changes) media and embeds.

#### Scenario: Scroll on a browser without :has()

- **WHEN** a reader scrolls an article in a browser whose CSS implementation does not support `:has()` and the reading line falls on an image or gap
- **THEN** the reader captures a block anchor without a selector error
- **AND** scrolling no longer emits a `SyntaxError` for each scroll step

#### Scenario: Text reflow on a browser without :has()

- **WHEN** the article column changes width in a browser without `:has()` support
- **THEN** the passage at the reading line stays in place as it did in supporting browsers

#### Scenario: Nested containers are not chosen as blocks

- **WHEN** the article contains wrappers with nested paragraphs, list items, tables, figures, or media
- **THEN** the reader selects inner content blocks and leaf divs using the same boundary as before
- **AND** ordinary text, media, and leaf text blocks remain eligible anchors
