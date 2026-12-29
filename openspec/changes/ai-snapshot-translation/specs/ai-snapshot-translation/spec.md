## ADDED Requirements

### Requirement: Translate visible paragraphs in an owned HTML snapshot

The Web reader SHALL offer Simplified Chinese and English translation to current Pro owners of ordinary HTML snapshots. Translation uses the selected language and displayed body version.

#### Scenario: Choose a target language

- **WHEN** a reader opens the header translation menu
- **THEN** Chinese comes first for a Chinese browser preference and English comes first for an English browser preference
- **AND** other preferences list Chinese first
- **AND** adjacent menu choices have visible spacing
- **AND** translation begins only after the reader selects a target

#### Scenario: Translate as the reader scrolls

- **WHEN** eligible prose enters the visible reading area after a language is selected
- **THEN** the browser SHALL submit bounded batches of visible paragraphs to the translation service
- **AND** pending paragraphs SHALL show local progress while their source is visible, followed by validated translations beneath their original text
- **AND** offscreen paragraphs SHALL remain original until they enter the reading area

#### Scenario: Translate known English or Japanese paragraphs into Simplified Chinese

- **WHEN** a visible eligible paragraph is confidently identified as English or Japanese and the reader selects Simplified Chinese
- **THEN** the service SHALL apply the source-specific phrasing instructions in one model pass
- **AND** English translations SHALL prefer natural Chinese word order and preserve scope and degree
- **AND** Japanese translations SHALL preserve the function and tone of openings, such as a shift in topic, hesitation, or surprise
- **AND** other source languages, uncertain source text, and English output SHALL use the existing general instructions

#### Scenario: The snapshot has no eligible paragraphs

- **WHEN** the reader selects a target and the entire snapshot has zero eligible translation units
- **THEN** the reader SHALL continue displaying the original, explain that the snapshot has no paragraphs to translate, and send no translation request
- **AND** an empty viewport with eligible units elsewhere in the snapshot SHALL keep viewport translation available

#### Scenario: Return to the original or change languages

- **WHEN** the reader turns translation off or selects the other language
- **THEN** the reader SHALL retain the source paragraph even when only its translation is in view
- **AND** a response for an inactive language SHALL update only that language’s state
- **AND** switching back SHALL reuse its pending request or validated results
- **AND** the reader SHALL offer the original and paragraph bilingual views

#### Scenario: Discover AI translation without Pro

- **WHEN** an eligible non-Pro owner selects the header entry
- **THEN** the reader SHALL open the existing Pro subscription dialog

#### Scenario: Reject an ineligible translation

- **WHEN** a request is unauthorized, incompatible with the snapshot kind, or references an outdated body version
- **THEN** the translation endpoint SHALL reject it before model generation

### Requirement: Preserve source anchors and rich text

The browser SHALL keep source annotations independent of translated display nodes.

#### Scenario: Translate a paragraph with an existing annotation

- **WHEN** an annotated paragraph contains nested links, emphasis, or protected code
- **THEN** the browser SHALL extract the clean snapshot paragraph independently of annotation wrappers
- **AND** translated markup SHALL be reconstructed from validated rich-text markers and local nodes

#### Scenario: A source container includes its own prose and nested blocks

- **WHEN** a source container has direct text or inline markup beside nested blocks
- **THEN** each eligible direct text run SHALL be translated independently of its nested blocks
- **AND** safely mapped source text SHALL retain its existing highlights, comment jumps, and annotation actions in bilingual mode

#### Scenario: A video separates source text

- **WHEN** the original reader replaces a video with a placeholder, including a video embedded in a paragraph or heading
- **THEN** the original and bilingual readers SHALL split the surrounding text at the same video boundary
- **AND** if inline formatting wraps the video, text on either side SHALL retain its applicable formatting and remain eligible for translation
- **AND** block elements inside the video's fallback content SHALL have no effect on the surrounding source text boundaries
- **AND** a linked video and a visible nested block in the same link SHALL leave the surrounding direct text eligible for translation and source annotations
- **AND** highlights and comment jumps SHALL stay on their source text

#### Scenario: Video fallback repeats annotated content

- **WHEN** hidden video fallback contains the same code, table content or image as an annotated source block
- **THEN** the reader SHALL exclude fallback nodes from annotation matching
- **AND** the existing comment SHALL appear on its visible source and jump there without leaving bilingual mode

#### Scenario: An article link targets an inline element split around a video

- **WHEN** a reader follows a same-page link to an inline element split by the bilingual reader
- **THEN** the link SHALL scroll to the first fragment below the reader toolbar, and that fragment SHALL retain the element's sole anchor in the bilingual article
- **AND** percent-encoded links to that element SHALL resolve to the same fragment
- **AND** legacy named anchors SHALL resolve on the bilingual surface without opening a new tab

#### Scenario: A source selection crosses an inline video within one annotation block

- **WHEN** a bilingual selection spans visible text on both sides of a video within one code block or table cell
- **THEN** the reader SHALL use the visible text, excluding video fallback, to map the selection
- **AND** it SHALL allow annotation when the corresponding original range exactly matches that text
- **AND** a saved bilingual annotation SHALL exclude any images that are part of native video fallback

#### Scenario: An inline code annotation is present when a translation arrives

- **WHEN** a source annotation covers inline code preserved by the translation
- **THEN** only the original code SHALL show the annotation, and the translated code SHALL retain its text and formatting

#### Scenario: Open or edit a source annotation during translation

- **WHEN** a reader opens, adds, or removes a source annotation while a batch is pending
- **THEN** the reader SHALL use the original annotation identity and positioning
- **AND** an existing comment with a mapped highlight SHALL jump to the bilingual source line
- **AND** a translation result SHALL update only the associated translated content

#### Scenario: Switch views in an article with images

- **WHEN** a reader switches between Original and bilingual views of the same snapshot
- **THEN** corresponding source images SHALL retain the original reader’s sizing and layout behavior
- **AND** existing image comments SHALL remain attached to their original source images
- **AND** an existing image annotation’s visual mark SHALL appear on the corresponding bilingual source image and open the same annotation

#### Scenario: Translate text around a standalone image inside a paragraph

- **WHEN** a source paragraph interleaves text and standalone images on authored lines and its media consists of images
- **THEN** visible text on either side SHALL be eligible for translation using the existing limits
- **AND** the image SHALL appear once in its source position, with line breaks separating it from prose kept on the source side
- **AND** the source paragraph SHALL retain its existing marks, annotation mapping, and reading anchor
- **AND** selecting both source and translation SHALL continue to offer Copy and Chat

#### Scenario: Switch reading modes with a standalone image on the reading line

- **WHEN** the reader changes the translation language or switches between Original and bilingual while the reading line intersects a standalone image in a source paragraph
- **THEN** the reader SHALL restore its relative position within the matching image
- **AND** the reader SHALL use the source paragraph as the fallback anchor if the image cannot be matched

#### Scenario: An oversized source paragraph contains authored blank lines

- **WHEN** an ordinary paragraph or its image-adjacent text run exceeds a translation unit limit and has safe blank-line separators
- **THEN** the reader SHALL translate eligible visible subparagraphs once each through the existing viewport scheduler
- **AND** keep authored blank-line separators in the source and retain single breaks within source runs
- **AND** preserve source highlight projection, comment jumps and the reading position when returning to the original view

#### Scenario: Select text in a source paragraph containing an inline image

- **WHEN** the reader selects text in an original paragraph that remains untranslated in bilingual mode
- **THEN** safely mapped source text SHALL keep the original highlight and comment actions

#### Scenario: Read and annotate a source table in bilingual mode

- **WHEN** the reader displays a source table in bilingual mode
- **THEN** the table SHALL stay in the original language and retain its highlights and comment links
- **AND** selecting safely mapped text within an individual cell SHALL offer the original highlight and comment actions

#### Scenario: Save reading position around media

- **WHEN** a top-level image or code block is visible above a source paragraph in bilingual mode
- **THEN** saving reading position SHALL use the visible source paragraph when it maps to Original
- **AND** when no visible paragraph maps, a matching top-level source block SHALL provide the fallback anchor

#### Scenario: Switch views in an article with authored line breaks and embeds

- **WHEN** the reader switches between Original and bilingual views
- **THEN** source whitespace and authored line breaks SHALL follow the Web reader line-break rules
- **AND** source disclosure blocks and iframe widths SHALL follow the existing original reader behavior
- **AND** SVG and empty-span presentation, hidden WeChat metadata, and WeChat and social card rendering SHALL follow the existing original reader behavior

#### Scenario: Switch views in an article with a photo carousel

- **WHEN** the reader opens or reopens a photo carousel in bilingual mode
- **THEN** the carousel SHALL retain its page indicators and mouse drag behavior
- **AND** switching modes SHALL NOT duplicate the indicators or their handlers

#### Scenario: Follow the article table of contents in bilingual mode

- **WHEN** the reader opens the article info card or chooses a section in bilingual mode
- **THEN** the card SHALL use original heading labels and use the visible heading positions for the current section and jumps

#### Scenario: Annotate a preformatted source code block

- **WHEN** the reader selects code in a preformatted source block or opens an existing mark on that block in bilingual mode
- **THEN** the reader SHALL preserve the original mark and comment actions, code layout, and jumps to the visible source mark

#### Scenario: Change translation with only a tall source image in view

- **WHEN** the reader changes the translation language or toggles translation while a matching top-level image fills the reading area
- **THEN** the reader SHALL preserve the relative position inside that image across the layout change

#### Scenario: Copy or quote the visible selection

- **WHEN** a selection contains translated text or both source and translated text
- **THEN** Copy and Chat SHALL use the selected visible text and its line breaks

#### Scenario: Hover a selection menu action

- **WHEN** a reader hovers an action in the selection menu
- **THEN** the hover background SHALL leave a gap to the adjacent divider equal to the menu’s horizontal inset

### Requirement: Reuse validated paragraphs as the reader revisits a snapshot

The service SHALL persist validated results by owned bookmark, version, language and paragraph identity.

#### Scenario: Read a previously translated window

- **WHEN** the reader revisits paragraphs in the same snapshot and selected language
- **THEN** the reader SHALL reuse in-page translations or request cached results for the visible units
- **AND** only missing eligible units SHALL require generation

#### Scenario: A visible batch repeats a missing paragraph fingerprint

- **WHEN** multiple requested units share a fingerprint and have no cached result
- **THEN** the service SHALL send one representative per fingerprint to the model in each attempt
- **AND** it SHALL return the validated result under every matching unit ID and occurrence
- **AND** if generation fails for that fingerprint, every matching unit SHALL retain the existing retry behavior

#### Scenario: Two devices translate the same snapshot concurrently

- **WHEN** two requests save validated paragraphs for the same bookmark, version and language
- **THEN** their successful units SHALL merge without losing previously stored units
- **AND** cache writes SHALL respect permanent deletion and the snapshot version

#### Scenario: A generated paragraph cannot be cached

- **WHEN** validated translations exceed the cache row capacity or a cache write fails
- **THEN** the service SHALL return the validated translations for this request and record the respective cache outcome without article text

#### Scenario: Another tab is translating visible prose

- **WHEN** the service returns busy for visible paragraphs
- **THEN** the browser SHALL recheck each still-visible missing paragraph at most twice automatically
- **AND** paragraphs outside the viewport SHALL hide their loading feedback and wait until they are visible again, preserving their recheck count
- **AND** when both rechecks return busy the browser SHALL offer manual retry

#### Scenario: A visible batch fails

- **WHEN** a model batch fails or its output cannot be validated
- **THEN** the service SHALL retry failed work at most twice
- **AND** validated results SHALL remain readable and reusable
- **AND** unrecovered paragraphs SHALL retain their source text and offer retry

### Requirement: Keep confidently same-language text in the original

The browser SHALL detect confident same-language matches before sending a paragraph.

#### Scenario: Load the detector independently

- **WHEN** an eligible Pro reader opens a snapshot
- **THEN** the browser SHALL load the language detector asynchronously without blocking the original article
- **AND** detection SHALL run off the main thread

#### Scenario: The visible range contains same-language and foreign passages

- **WHEN** some visible blocks confidently match the chosen language and script and others include a foreign phrase, script difference or uncertainty
- **THEN** the reader SHALL skip confidently matching blocks and preserve model eligibility for the other visible blocks
- **AND** intentional skips and unseen blocks SHALL NOT count as translation failures

#### Scenario: Visit a different window or switch target languages

- **WHEN** the visible source paragraphs or chosen language change
- **THEN** the same-language message SHALL appear only when the current window contains eligible source paragraphs and every one of them is a confident match for that language

#### Scenario: A foreign phrase occurs in an English sentence

- **WHEN** the target is English and the detector finds strong evidence of an unmarked foreign phrase at the start, middle, or end of a sentence
- **THEN** the paragraph SHALL remain eligible for translation
- **AND** short sentences and capitalized phrases at sentence edges SHALL remain eligible when the same strong two-language evidence is present


### Requirement: Handle release and input boundaries

The translation flow SHALL preserve eligible content and isolate its model credential across supported clients and rolling releases.

#### Scenario: A previous application version permanently deletes a relation

- **WHEN** an older deployment permanently deletes a user bookmark after a newer deployment writes translations
- **THEN** PostgreSQL SHALL remove that relation's stored translations for all languages and body versions

#### Scenario: A visible paragraph cannot enter a batch

- **WHEN** a paragraph exceeds the shared marker limit or contains an invalid link
- **THEN** the browser SHALL keep the source readable and send only eligible units
- **AND** other eligible paragraphs SHALL remain translatable

#### Scenario: Comment on a different source mark

- **WHEN** a reader comments on an existing source mark after interacting with a different selection
- **THEN** the saved excerpt SHALL describe the comment's own source mark

#### Scenario: Reject an oversized request stream

- **WHEN** a translation request exceeds 128 KiB as received
- **THEN** the endpoint SHALL reject it before parsing the JSON or invoking the model

#### Scenario: Use the translation provider credential

- **WHEN** a deployed AI Worker generates a missing translation
- **THEN** it SHALL use the dedicated translation credential
- **AND** a missing credential or a provider quota rejection SHALL NOT fall back to the shared model credential
