# Reader appearance preferences

## Purpose

Let people adjust the text size and typeface of HTML article prose on Web and Mobile while preserving their reading context.

## ADDED Requirements

### Requirement: Readers can adjust typography from an open HTML article

Web and Mobile SHALL offer localized, labeled text-size and typeface controls in the HTML article reader. Each group SHALL expose its selected value independently of color. Changes SHALL take effect on the open article without a reload or separate save step.

#### Scenario: Change text size and typeface independently

- **WHEN** a reader opens Reading appearance on desktop Web, narrow Web, iOS or Android
- **THEN** they can choose Small, Standard or Large text and Original, Serif or Sans serif type
- **AND** Small and Large render smaller and larger prose than Standard, respectively
- **AND** changing either choice preserves the other.

### Requirement: Appearance is a local preference with a reversible default

The reader SHALL remember the two choices across eligible articles and restarts within the current browser or device's preference scope. Standard and Original SHALL preserve the existing size and typeface. Restore defaults SHALL clear only the two appearance overrides.

#### Scenario: Open a second article and restart

- **WHEN** a reader selects Large text and Serif type, then opens another eligible HTML article or restarts the same client
- **THEN** the new article and the controls reflect those choices, including when reopening a cached article that the client already supports reading offline.

#### Scenario: Restore defaults

- **WHEN** a reader restores defaults on an open article
- **THEN** the open article returns to its standard text size and original typeface, and the controls indicate Standard and Original
- **AND** the default choices persist after reopening while unrelated preferences and marks retain their previous values.

### Requirement: Typography preserves reading context and content boundaries

The settings SHALL apply to the local view of prose in personal and shared HTML articles, including public Web articles. The reader SHALL keep the current passage in view during reflow and keep existing annotations attached to the same text. Existing article colors, article and application chrome, images, third-party frames, and fixed-layout PDF pages SHALL retain their own presentation.

#### Scenario: Change typography on a public Web article

- **WHEN** a reader changes typography on a public article without signing in
- **THEN** the open article displays the selected typography in that browser, including in an application-owned isolated article document when used
- **AND** the published content and other readers' views retain their previous typography.

#### Scenario: Reflow a marked passage

- **WHEN** a reader changes text size or typeface halfway through an article with a mark, a link and a code sample
- **THEN** the same passage stays in view and the mark still identifies the same excerpt
- **AND** the link remains distinguishable and usable, code remains monospaced, and text selection remains usable.

#### Scenario: Leave the article or open a PDF

- **WHEN** a reader with custom typography opens the library or a fixed-layout PDF
- **THEN** the library and PDF pages retain their original appearance, and the PDF reader excludes the HTML typography controls.
