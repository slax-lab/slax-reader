# PDF bookmark reading

## MODIFIED Requirements

### Requirement: PDF title uses embedded metadata when available

For new captures and uploads, PDF extraction SHALL prefer a trustworthy XMP `dc:title`, then a trustworthy document-info `Title`, then a confidently identified selectable first-page heading. An exact public paper record MAY resolve an otherwise ambiguous title for a public paper URL. The filename SHALL remain the final fallback. A placeholder, an export label or a filename-like identifier alone SHALL NOT override a reliable title. Heading detection SHALL be bounded, exclude rotated margin identifiers, publication furniture and ordinary body paragraphs, and consider adjacent aligned lines together. User aliases SHALL remain unchanged and take display precedence.

The system SHALL preserve the current explicit cached-save behavior of refreshing discoverable titles from immutable bytes without replacing the file or modifying user aliases. It SHALL NOT apply the new title policy retroactively, run historical repair, or write a title on preview. It SHALL prefer XMP `dc:creator`, including author lists, then document-info `Author`, and save usable author text in the existing byline. Missing authors SHALL remain empty. Creation software SHALL NOT be substituted for an author. Metadata read failure SHALL NOT prevent preview or text extraction. The client MAY supplement missing author display from metadata of its already-loaded PDF without changing persisted data.

#### Scenario: Embedded title is available
- **WHEN** a PDF with a credible metadata title completes extraction
- **THEN** the bookmark base title uses the normalized metadata title instead of the filename

#### Scenario: PDF has no embedded title
- **WHEN** metadata is absent or unreadable and neither a confident heading nor an exact public paper title is available
- **THEN** the bookmark retains a filename-derived title and its normal extraction state

#### Scenario: Visible title exists without title metadata
- **WHEN** a selectable first-page title is prominent above body text but embedded title fields are empty
- **THEN** the bookmark uses the complete visible heading and excludes a rotated margin identifier

#### Scenario: An export label masks a real title
- **WHEN** a new document has an untitled XMP placeholder and a meaningful document-info title
- **THEN** the document-info title appears consistently after saving and opening the document

#### Scenario: A short or split heading is distinctive
- **WHEN** a new PDF has an identifier or export filename for metadata and a prominent short CJK heading or aligned multiline heading with a short final line
- **THEN** the complete heading wins and adjacent authors, abstracts and running headers remain excluded

#### Scenario: Recognition respects the source
- **WHEN** an eligible public paper URL provides an exact arXiv identifier or DOI and local title evidence is insufficient
- **THEN** only the public identifier may be used for a matching paper lookup and an unavailable or mismatched result leaves the local fallback usable
- **AND** uploaded files, their identifiers, filenames and extracted text never enter external title lookup

#### Scenario: Older bookmarks remain untouched
- **WHEN** an older bookmark is listed, opened, shared or searched after the reader upgrade
- **THEN** its existing title and alias remain unchanged without a repair job or a read-triggered rewrite

## ADDED Requirements

### Requirement: Web PDF opening gives continuous feedback

The Web reader SHALL retain the title and visible loading feedback from the initial preview until the first visible page is painted or an actionable error appears. Reading SHALL proceed independently of note loading, AI text availability and offscreen rendering. Long documents SHALL bound active page views, text layers and canvases to the reading vicinity, preserving scroll position and passage alignment.

#### Scenario: Delayed file or page rendering
- **WHEN** a bookmark or shared preview has loaded its title but the visible page has yet to paint
- **THEN** loading feedback remains visible through document setup and disappears when actual content appears without shifting the passage

#### Scenario: Independent file access
- **WHEN** an authorized reader requests part of a PDF while supplementary bookmark information is unavailable
- **THEN** the reader can still receive the correct bytes and a fresh request after sharing is revoked remains denied

#### Scenario: The first render fails
- **WHEN** the initial request or visible page render fails
- **THEN** a specific failure state replaces loading, the title stays visible and retry can restore rendering without duplicate pages or notes

#### Scenario: Long documents and mixed page sizes
- **WHEN** a reader opens a long document, jumps to a distant passage, changes zoom or resizes the notes panel
- **THEN** the visible target takes priority, the previous passage stays visible during resizing until its replacement is ready and annotations follow the correct page
- **AND** a document without previously saved page dimensions remains readable

### Requirement: Desktop PDF drags select stable passages

The Web reader SHALL preserve native drag endpoints, keep its text layer aligned with the rendered page and constrain selection paint to the selected lines. Preview, copy, highlight, comment and AI quotation SHALL agree on the selected passage. Keyboard selection, native touch handles, accessible text and the existing PDF annotation format SHALL remain supported.

#### Scenario: Drag across whitespace or between lines
- **WHEN** a reader slowly drags through the gap between two lines, pauses and reverses direction
- **THEN** the selection does not flash, disappear, include a stray colored strip or expand to unrelated text
- **AND** the action menu opens once after release

#### Scenario: Select text in a column
- **WHEN** a reader drags within one column beside text at the same height in another column
- **THEN** the visible selection and the resulting text exclude the neighboring column

#### Scenario: Continue a drag while scrolling
- **WHEN** a native drag reaches another mounted page while the reader scrolls
- **THEN** the release menu captures the selected text and page-specific positions of the mounted pages as one passage
- **AND** releasing outside the reader or losing focus leaves the next interaction usable

#### Scenario: Reuse mixed-language text
- **WHEN** the reader selects text that spans several fragments of a word or CJK phrase
- **THEN** copying, quoting and saving preserve the intended words and spaces without inserting spaces at arbitrary fragment boundaries

#### Scenario: Existing and new notes coexist
- **WHEN** the reader reopens a document containing older highlights and a newly created cross-page comment
- **THEN** all marks restore once at their original positions and the notes panel navigates to the correct passage
