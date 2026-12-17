# Web reader sentence selection delta

## ADDED Requirements

### Requirement: Sentence boundaries follow paragraphs, not line layout

Sentence detection for key-assisted selection and for Chat sentence context SHALL operate on the text as the reader renders it, not on raw source text. A sentence SHALL end only at closing punctuation, at a nested block boundary, or at two or more consecutive line breaks. Collapsible whitespace, including source line breaks that render as spaces, and a single line break, whether a `<br>` or a newline preserved by `white-space`, SHALL NOT end a sentence. Text in hidden elements SHALL NOT count.

#### Scenario: Source line breaks inside a sentence

- **WHEN** a sentence contains source line breaks that render as spaces and the reader holds the key and clicks inside it
- **THEN** the whole sentence through its closing punctuation is selected

#### Scenario: Hard-wrapped sentence in a pre-line paragraph

- **WHEN** a paragraph renders its source line breaks as visible line breaks and a sentence continues across them
- **THEN** a key-assisted click selects the whole sentence across those lines

#### Scenario: Lines separated by a blank line

- **WHEN** a line without closing punctuation is followed by `<br><br>` or a blank line, as with a date line above the first paragraph
- **THEN** a key-assisted click selects that line alone
