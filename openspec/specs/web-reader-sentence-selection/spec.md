# web-reader-sentence-selection Specification

## Purpose
Lets Web reader users select whole sentences without character-precise dragging and gives Chat the sentence that surrounds a quoted selection, while keeping the selected text identifiable to the model.

## Requirements

### Requirement: Chat quotes carry sentence context
When the reader sends a text selection from the article to Chat, the system SHALL attach the full sentence or sentences that contain the selection as context. A sentence ends at its closing punctuation, including a trailing closing quotation mark. When the selection already starts and ends on sentence boundaries, the system SHALL attach no context. Image selections SHALL attach no context. The article selection and the stroke, copy, and comment actions SHALL be unaffected.

#### Scenario: Partial selection gains its sentence
- **WHEN** the reader selects a phrase inside a sentence and chooses Chat
- **THEN** the Chat quote shows the whole sentence, at most two lines, with the selected phrase marked by a tint and the rest muted, and no additional explanatory line

#### Scenario: Selection spanning sentences
- **WHEN** the selection starts inside one sentence and ends inside a later sentence
- **THEN** the context runs from the start of the first sentence to the end of the last sentence

#### Scenario: Whole sentence selected
- **WHEN** the selection already covers whole sentences
- **THEN** the Chat quote shows the selection alone, as today

#### Scenario: Article selection unchanged
- **WHEN** the reader chooses stroke, copy, or comment
- **THEN** the action uses exactly the selected range, as today

### Requirement: Chat composer shows no shortcut text
The Chat composer on the Web reader SHALL show a short question prompt as the input placeholder and SHALL NOT show line-break shortcut text. Enter sends; Shift+Enter, and Cmd+Enter on macOS or Ctrl+Enter elsewhere, insert a line break as before.

#### Scenario: Empty composer
- **WHEN** the reader opens the Chat composer with an empty input
- **THEN** the placeholder reads as a question prompt and no shortcut text appears in the composer

#### Scenario: Line break still available
- **WHEN** the reader presses Shift+Enter in the composer
- **THEN** a line break is inserted and the message is not sent

### Requirement: The model can tell the selection from its context
The chat request SHALL carry the selected text and the sentence context as separate data. When context is present, the system SHALL instruct the model that the selected text is the subject of the question and the sentence is surrounding context. A request without context SHALL produce the same model input as before this change.

#### Scenario: Question about a phrase
- **WHEN** the reader sends a question with a quote that has sentence context
- **THEN** the model input identifies the selected text and, separately, the sentence it appears in

#### Scenario: Client without context support
- **WHEN** a client sends a quote without context
- **THEN** the model input is unchanged from the current behavior

### Requirement: Key-assisted sentence selection
On the Web article reader with a pointer, holding Alt (Option on macOS) and pressing inside article text SHALL select the whole sentence under the pointer, including its closing punctuation, instead of starting a character selection. Dragging while the key is held SHALL extend the selection by whole sentences from the anchor sentence to the sentence under the pointer, in either direction and across paragraphs. Releasing the pointer SHALL open the floating toolbar for the selection.

#### Scenario: Click selects one sentence
- **WHEN** the reader holds the key and clicks anywhere inside a sentence
- **THEN** that whole sentence, including its closing punctuation, is selected and the toolbar opens

#### Scenario: Drag selects several sentences
- **WHEN** the reader holds the key, presses inside one sentence, and releases inside a later sentence
- **THEN** every sentence from the first through the last is selected in full

#### Scenario: Backward drag
- **WHEN** the reader drags with the key toward an earlier sentence
- **THEN** the selection runs from the start of the earlier sentence to the end of the anchor sentence

#### Scenario: Cross-paragraph drag
- **WHEN** the drag ends in a sentence in another paragraph
- **THEN** the selection covers whole sentences across both paragraphs

#### Scenario: Ordinary drag unchanged
- **WHEN** the reader drags without the key
- **THEN** the browser's character selection behaves as today

### Requirement: Sentence preview while the key is held
While the key is held and no button is pressed, the system SHALL show a preview of the sentence under the pointer and a pointer cursor over article text. The preview SHALL be a light tint with a dashed box in a hue distinct from highlights, comments, and the text selection, and SHALL NOT use an underline; in the e-ink theme it SHALL be a dashed box without a tint. The preview SHALL disappear when the key is released, the window loses focus, or a key-assisted drag starts.

#### Scenario: Hover preview
- **WHEN** the reader holds the key and moves the pointer over a sentence
- **THEN** that sentence is previewed and the preview follows the pointer between sentences

#### Scenario: Preview is not mistaken for a highlight
- **WHEN** the previewed sentence is next to a highlighted or commented passage
- **THEN** the preview shows a tinted dashed box while highlights and comments keep their underlines

#### Scenario: Key released
- **WHEN** the reader releases the key
- **THEN** the preview disappears

### Requirement: Key-assisted selection hint
After an ordinary drag selection that covers more than one word opens the floating toolbar, the system SHALL show a hint attached below the toolbar that names the platform key and states that clicking selects a sentence and dragging selects several. The hint SHALL be visually distinct from article text in light, dark, and e-ink themes and SHALL be announced to assistive technology as a status. The hint SHALL stop appearing in that browser after it has been shown three times, after the first key-assisted selection, or after the reader dismisses it.

#### Scenario: Multi-word drag shows the hint
- **WHEN** the reader drags across two or more words without the key and the hint limit is not reached
- **THEN** the hint appears below the toolbar

#### Scenario: Single word does not show the hint
- **WHEN** the selection covers a single word
- **THEN** no hint appears

#### Scenario: Hint retires after use
- **WHEN** the reader has made a key-assisted selection or dismissed the hint
- **THEN** later drag selections show no hint

#### Scenario: Hint retires after three displays
- **WHEN** the hint has been shown three times
- **THEN** later drag selections show no hint

#### Scenario: Platform key name
- **WHEN** the hint appears on macOS
- **THEN** it names Option; on other platforms it names Alt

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

### Requirement: Sentence gestures follow the visible text during translation

In the Web HTML snapshot reader, Alt (Option on macOS) SHALL preview and select whole sentences on the visible source or translation while translation is enabled. Source and translation SHALL be separate sentence boundaries. Dragging SHALL select one continuous range in visible reading order, including text in either language between the two endpoint sentences.

#### Scenario: Preview and click either language

- **WHEN** the reader holds the key and moves from a source sentence to a translated sentence
- **THEN** the existing dashed preview and pointer cursor follow the sentence under the pointer without also previewing its counterpart
- **AND** clicking either sentence selects only that complete sentence, including closing punctuation, and opens one selection toolbar on release

#### Scenario: Select across paragraphs in either direction

- **GIVEN** the reader sees source A, translation A, source B and translation B in that order, each one sentence long
- **WHEN** the reader holds the key and drags from inside source A to inside source B or in reverse
- **THEN** the selection contains source A, translation A and source B in that order, with neither omitted text nor translation B

#### Scenario: Change targets, turn translation off and re-enable it

- **WHEN** the reader translates an English snapshot into Simplified Chinese, switches the target to English, turns translation off and enables it again
- **THEN** preview, click and drag work on the visible text at every step, including when no translated line is shown for the English target
- **AND** no preview or menu from the previous view remains and one gesture opens only one toolbar

#### Scenario: Translations arrive during reading

- **WHEN** a pending paragraph receives its translation while the key is held
- **THEN** the reader can preview and select the newly visible sentence without toggling translation
- **AND** no preview remains over displaced text and loading or retry controls are not sentence targets

### Requirement: Bilingual sentence gestures preserve selection actions

In bilingual reading, a key-assisted selection SHALL offer the same actions as an ordinary selection of the same visible range for the same reader. The gesture SHALL NOT change the location or ownership of existing annotations.

#### Scenario: Select one or more sentences within a mappable source block

- **WHEN** an owner selects complete source sentences that map exactly to one original annotation block
- **THEN** the existing highlight and comment actions apply to the corresponding original text, subject to existing mark state
- **AND** those annotations remain attached to that text after translation is turned off

#### Scenario: Select translated, mixed or unmappable text

- **WHEN** an owner selects only translation, any mixture of source and translation, or source that cannot be mapped safely to a single original block
- **THEN** the toolbar offers Copy and Chat but no highlight or comment action
- **AND** Copy and Chat use the selected visible text and its line breaks without substituting the original
- **AND** this also applies when both endpoints are source text but a translation falls between them

#### Scenario: Use a link or existing annotation

- **WHEN** a key-assisted click selects a sentence on linked or previously marked text
- **THEN** the click neither activates or downloads the link nor opens the annotation
- **AND** ordinary clicks retain their existing behavior and dragging without the key still selects by character
