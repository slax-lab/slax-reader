# web-reader-line-breaks Specification

## Purpose
Defines how the Web reader renders line breaks in article text so that it matches the source page and stays stable when the reader adds marks.

## Requirements

### Requirement: Source newlines in article paragraphs render as spaces

The Web reader SHALL render newline characters inside ordinary article paragraphs as collapsible whitespace, as a browser does for the saved HTML by default. Line breaks authored as `<br>` elements SHALL render as line breaks. Preformatted blocks SHALL keep their line breaks and indentation.

#### Scenario: Hard-wrapped prose

- **WHEN** a saved paragraph contains source newlines that wrap the text at a fixed width
- **THEN** the reader shows the paragraph as flowing text that wraps at the reader width, without line breaks at the source newlines

#### Scenario: Authored line break

- **WHEN** a saved paragraph separates lines with `<br>` elements
- **THEN** the reader shows a line break at each `<br>`

#### Scenario: Preformatted code

- **WHEN** a saved article contains a preformatted code block
- **THEN** the reader keeps its line breaks and indentation

### Requirement: Inline elements follow the line-break rendering of their container

Inline elements in article text, including links, emphasis, and reader marks, SHALL render line breaks the same way as the text that contains them. Content whose container preserves line breaks, such as tweet text, SHALL show those line breaks inside nested inline elements too.

#### Scenario: Stroking text across a visible line break

- **WHEN** a paragraph shows visible line breaks and the reader strokes or comments a range that spans one of them
- **THEN** the paragraph layout is unchanged after the mark is added

#### Scenario: Stroking across lines in a code block

- **WHEN** the reader strokes a range that spans several lines of a preformatted code block
- **THEN** the code block keeps its line breaks and height after the mark is added

#### Scenario: Link inside tweet text

- **WHEN** tweet text contains a link whose text includes a line break
- **THEN** the line break inside the link is shown as in the surrounding tweet text
