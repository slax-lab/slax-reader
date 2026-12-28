# Spec Delta

## ADDED Requirements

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
