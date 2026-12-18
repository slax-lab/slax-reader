## ADDED Requirements

### Requirement: Font-size reflow works without CSS :has() support

Web and Mobile SHALL adjust HTML article font size while preserving the current passage on browsers that do not support CSS `:has()`. The reflow selection SHALL use DOM traversal rather than a `:has()` selector, and SHALL apply the requested appearance even when no anchor block is found.

#### Scenario: Change Web font size on a browser without :has()

- **WHEN** a reader changes text size in the middle of a Web HTML article in a browser without `:has()` support
- **THEN** the text size changes and the current passage stays in view
- **AND** no selector syntax error is raised

#### Scenario: Change Mobile font size on a browser without :has()

- **WHEN** a reader changes text size in the Mobile embedded HTML reader on a browser without `:has()` support
- **THEN** the appearance command succeeds and applies the selected size
- **AND** no selector syntax error is raised
- **AND** the passage at the reading line remains in view

#### Scenario: No eligible block at the reading line

- **WHEN** the reading line is at the top of the article or no eligible block spans it
- **THEN** the requested font size still applies and the reader leaves scroll position unchanged
