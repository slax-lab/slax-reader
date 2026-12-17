## ADDED Requirements

### Requirement: Translate an owned HTML snapshot

Slax Reader SHALL offer on-demand DeepSeek Flash translation of an owned ordinary HTML snapshot to a Web reader with a current Pro entitlement. It SHALL use the reader's AI response language and the version of the displayed body.

#### Scenario: Open a translation

- **WHEN** an eligible reader requests translation of their current snapshot
- **THEN** the original stays visible until the first locally matched, validated batch opens Paragraph bilingual
- **AND** later batches preserve the reader's selected mode

#### Scenario: Discover AI translation as a non-Pro owner

- **WHEN** a confirmed non-Pro owner opens an otherwise eligible snapshot
- **THEN** a compact translation icon appears beside Share, matching the adjacent controls in size and using the theme's accent color and an accessible name
- **AND** activation opens the existing subscription dialog, where the Pro plan lists AI translation for ordinary snapshots, without starting translation

#### Scenario: Reject an ineligible request

- **WHEN** a visitor, an ineligible reader, or a request for a stale version, PDF, YouTube, or podcast reaches the translation route
- **THEN** the service SHALL send no article content to the model

### Requirement: Preserve paragraph structure and original anchors

Slax Reader SHALL offer Original, Translation only, and Paragraph bilingual display modes. Both translated modes SHALL use the same validated source mapping and translation data.
Both SHALL preserve links, emphasis, code, and literal marker-like text.

#### Scenario: Open the translation display choices

- **WHEN** a reader hovers over the header translation icon on desktop or activates it by touch or keyboard after a readable batch
- **THEN** the popover SHALL offer Original, Paragraph bilingual, and Translation only in that order and keep the choices reachable from the trigger

#### Scenario: Switch between translation display modes

- **WHEN** the reader switches among available display modes while reading or receiving more translations
- **THEN** the reader SHALL restore the corresponding source paragraph and SHALL reuse the current translation without starting a new model request

#### Scenario: Read a partially translated snapshot in paragraph bilingual mode

- **WHEN** only some source blocks have a usable translation
- **THEN** each matched translation SHALL appear directly under its original in one column, the original SHALL retain its article styling, and pending, failed, or unmatched blocks and shared assets SHALL appear once in original form

#### Scenario: Translate rich text and return to a note

- **WHEN** a reader selects an existing comment in Translation only or for a highlight that cannot be shown in Paragraph bilingual
- **THEN** the reader SHALL open the original at the existing mark
- **AND** a resume action SHALL return to the previous translated mode and reading paragraph

#### Scenario: Open and return to an existing highlight in Paragraph bilingual

- **WHEN** an existing text highlight has an exact position in the visible source text
- **THEN** the reader SHALL display that highlight on the bilingual source line and open its existing comment on activation
- **AND** selecting the comment SHALL return to the highlight with Paragraph bilingual still active

### Requirement: Copy or quote selected text in translated modes

When a nonempty text selection is contained in Translation only or Paragraph bilingual, the reader SHALL offer Copy and the existing authorized Chat action. Highlight and comment actions SHALL remain available in Original according to the existing rules.

#### Scenario: Copy or quote a cross-paragraph selection

- **WHEN** the reader copies or quotes a selection in either translated mode, including a selection spanning source text and translations in Paragraph bilingual
- **THEN** the clipboard or Chat draft SHALL contain the exact selected text, with line breaks and order preserved
- **AND** Chat SHALL open a draft in the current reading mode without sending a message or assigning an annotation anchor

### Requirement: Retry failed batches and cache complete results

Slax Reader SHALL publish only validated batches, retry only batches still failing after the entire initial pass, and perform at most two retry rounds. It SHALL record outcomes, timing, and reported token use for each attempt.

#### Scenario: A batch fails twice during repair

- **WHEN** a batch still fails after the second retry round
- **THEN** already validated batches SHALL stay readable and affected paragraphs SHALL remain in the original language
- **AND** the service SHALL persist validated units as progress separately from complete results

#### Scenario: Continue a partial translation on a later request

- **WHEN** an eligible reader requests the same bookmark body and target language after model attempts exhausted their retries
- **THEN** the service SHALL stream already validated units that match the current source and send only missing units to the model
- **AND** the service SHALL promote the combined result to the complete cache when all eligible prose has been translated

#### Scenario: The model budget expires during a run

- **WHEN** the model-work cutoff is reached before all batches finish
- **THEN** the service SHALL stop starting model calls and attempt to save the validated progress within the existing request lifetime

#### Scenario: A later extraction recognizes previously omitted text

- **WHEN** a reader requests an incomplete translation and the current extraction recognizes an additional source unit
- **THEN** the service SHALL reuse validated units that still match the same source location and translate only missing units
- **AND** complete entries in the existing cache format SHALL retain their cache hits

#### Scenario: Open a complete cached translation

- **WHEN** an eligible reader requests the same bookmark version, language, and format after a successful run
- **THEN** the service SHALL reuse the result without calling DeepSeek

#### Scenario: Some eligible prose exceeds the supported structure or size

- **WHEN** some prose cannot be sent in a supported unit but other passages are translated
- **THEN** the reader SHALL keep the unprocessed prose in its original form and indicate that the result is incomplete
- **AND** the service SHALL skip complete-cache persistence and SHALL NOT suggest retrying unless a sent batch failed

#### Scenario: A nested list item contains its own unsupported prose

- **WHEN** a parent list item's own prose stays untranslated while its child items receive translations
- **THEN** the reader SHALL show the parent prose in the original language and report a partial translation
- **AND** the service SHALL keep the result outside the complete translation cache

#### Scenario: An unsupported wrapper contains visible prose

- **WHEN** a heading or paragraph is translated but visible prose outside the supported units remains untranslated
- **THEN** the reader SHALL keep that prose in the original language and indicate a partial result
- **AND** the service SHALL keep the result outside the complete translation cache

#### Scenario: A snapshot contains browser fallback content

- **WHEN** an ordinary snapshot contains fallback text inside `audio`, `video`, or `noscript`
- **THEN** the service SHALL exclude that fallback from translation and prose coverage
- **AND** eligible visible captions SHALL still count toward coverage
- **AND** the service SHALL cache the result as complete when all eligible prose is translated

#### Scenario: Retry after changing the AI response language

- **WHEN** the server confirms a different target language for a retry
- **THEN** the reader SHALL discard previous translations and render only translations in the new language

#### Scenario: Resume ordinary reading after using a translated layout

- **WHEN** the reader leaves a translated layout and reopens the same snapshot body
- **THEN** saved reading progress SHALL resolve at the corresponding original paragraph even when several paragraphs share one top-level container

#### Scenario: Finish reading in a translated layout

- **WHEN** the reader reaches the bottom in either translated layout
- **THEN** the bookmark SHALL stop qualifying for Continue reading
- **AND** when the viewport has no mappable prose, the existing source paragraph position SHALL remain available for restore

#### Scenario: Change mode before startup restoration settles

- **WHEN** the reader changes translation mode while corrections for the startup reading position are pending
- **THEN** the reader SHALL use the mode switch paragraph anchor and cancel the pending corrections

#### Scenario: Follow an outline reference from a translated layout

- **WHEN** the reader selects an AI outline reference
- **THEN** the reader SHALL locate visible original text
- **AND** the reader SHALL be able to resume the prior translated layout when the jump opens Original

### Requirement: Keep confidently same-language text in the original

The service SHALL leave a supported, confidently same-language paragraph in the original when there is no matching validated translation. The service SHALL keep short or uncertain paragraphs, paragraphs containing recognizable foreign phrases, and paragraphs requiring a simplified or traditional Chinese change eligible for model translation.

#### Scenario: An English snapshot includes a short foreign phrase

- **WHEN** an English-language target is selected for a snapshot that includes both confidently English prose and an English paragraph containing a detected Spanish or French phrase
- **THEN** the service SHALL only send the paragraph needing translation and any other missing eligible paragraphs to the model
- **AND** the reader SHALL show the skipped English paragraphs once, with their original content and matching source highlights in Paragraph bilingual

#### Scenario: All covered prose already matches the target language

- **WHEN** all supported paragraphs confidently match the target language and script and the snapshot has no uncovered prose
- **THEN** the service SHALL complete without calling the model
- **AND** the reader SHALL stay in Original and show the same-language result without offering translated layouts

#### Scenario: Resume with validated translations and intentionally skipped text

- **WHEN** a reader resumes a partial snapshot that contains matching validated units, same-language prose, and a block still needing translation
- **THEN** the service SHALL replay the validated units and only translate the remaining eligible blocks
- **AND** intentional skips SHALL NOT count as missing prose, while actual extraction omissions SHALL retain their existing partial or unavailable outcome
