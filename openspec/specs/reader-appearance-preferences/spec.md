# reader-appearance-preferences Specification

## Purpose
Let people adjust the text size of HTML article prose on Web and Mobile while preserving their reading context.

## Requirements

### Requirement: Readers can adjust typography from an open HTML article

Web and Mobile SHALL offer a localized, labeled size control in the HTML article reader, with the selected value exposed independently of color. Mobile SHALL label the control Body text size. Changes SHALL take effect on the open article without a reload or separate save step. Prose SHALL use its existing original typeface.

#### Scenario: Change article text size

- **WHEN** a reader opens Reading appearance on desktop Web, narrow Web, iOS, or Android
- **THEN** they can choose Small, Standard, or Large text
- **AND** Small and Large render smaller and larger prose than Standard, respectively.

#### Scenario: Resize the Mobile HTML overview excerpt

- **WHEN** a Mobile reader changes the body text size on an HTML article with an overview
- **THEN** the article-top overview excerpt changes its text size and line height with the prose
- **AND** the expanded overview retains its existing typography.

### Requirement: Appearance is a local preference with a reversible default

The reader SHALL remember the selected size across eligible articles and restarts within the current browser or device's preference scope. Standard SHALL preserve the existing original size. Restore defaults SHALL clear the size override.

#### Scenario: Open a second article and restart

- **WHEN** a reader selects Large text, then opens another eligible HTML article or restarts the same client
- **THEN** the new article and the controls reflect the saved size, including when reopening a cached article that the client already supports reading offline.

#### Scenario: Use an existing appearance preference

- **WHEN** an existing appearance preference contains a saved size and a legacy typeface
- **THEN** the reader uses the saved size with the original typeface.

#### Scenario: Restore defaults

- **WHEN** a reader restores defaults on an open article
- **THEN** the open article returns to its standard text size and the control indicates Standard
- **AND** the default size persists after reopening while unrelated preferences and marks retain their previous values.

### Requirement: Typography preserves reading context and content boundaries

The settings SHALL apply to the local view of prose in personal and shared HTML articles, including public Web articles, to the Mobile HTML overview excerpt, and to Web chat message text as defined by the Web chat requirement. The reader SHALL keep the current passage in view during reflow and keep existing annotations attached to the same text. Existing article colors, article and application chrome, chat code blocks and tables, chat chrome, images, third-party frames, and fixed-layout PDF pages SHALL retain their own presentation.

#### Scenario: Change text size on a public Web article

- **WHEN** a reader changes text size on a public article without signing in
- **THEN** the open article displays the selected size in that browser, including in an application-owned isolated article document when used
- **AND** the published content and other readers' views retain their previous typography.

#### Scenario: Reflow a marked passage

- **WHEN** a reader changes text size halfway through an article with a mark, a link, and a code sample
- **THEN** the same passage stays in view and the mark still identifies the same excerpt
- **AND** the link remains distinguishable and usable, code remains monospaced, and text selection remains usable.

#### Scenario: Leave the article or open a PDF

- **WHEN** a reader with a custom text size opens the library or a fixed-layout PDF
- **THEN** the library, PDF pages, and Mobile PDF overview retain their original appearance, and the PDF reader excludes the HTML text size control.

#### Scenario: Chat code, tables, and chrome keep their size

- **WHEN** a reader switches between Small, Standard, and Large while the chat shows an answer with a code block, a table, and related-question suggestions
- **THEN** the code block, the table, the suggestions, and the chat input keep the same text size at every setting.

### Requirement: Web chat message text follows the reader text size

On the Web personal and shared snapshot pages, the chat panel SHALL render user messages, their quoted excerpts, and assistant answer prose at the selected reader text size. Standard SHALL preserve the existing chat message sizes, and Small and Large SHALL scale them by the same factors as article prose. Headings in answers SHALL scale by the same factor as answer body text, keeping their existing size relationship to it at every size. When the open document offers no text size control, chat message text SHALL use the Standard size. Changes SHALL apply to the open chat, including a streaming answer, without a reload.

#### Scenario: Change size with an open chat

- **WHEN** a reader with the chat panel open switches Reading appearance from Standard to Large
- **THEN** both their own messages and the assistant answers grow with the article prose without a reload
- **AND** the chat scroll position keeps the same message in view.

#### Scenario: Default size for readers who never changed it

- **WHEN** a reader with no saved size opens the chat panel
- **THEN** chat message text renders at the same size as before this change.

#### Scenario: Open chat on a document without the size control

- **WHEN** a reader with a saved Large size opens the chat on a bookmark whose reader does not offer the text size control
- **THEN** chat message text renders at the Standard size.
