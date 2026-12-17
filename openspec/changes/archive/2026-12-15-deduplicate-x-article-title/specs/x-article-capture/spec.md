## MODIFIED Requirements

### Requirement: Saved article content preserves the source

Successful capture SHALL persist the article body in both reader HTML and text used by downstream features. The bookmark SHALL retain the originally saved source URL. For the FxEmbed article format that supplies the article title in both metadata and the lead heading, a fresh capture SHALL retain the title as bookmark metadata and omit the matching lead title from the saved body. It SHALL preserve the author byline, cover and subsequent authored content.

#### Scenario: Full article captured through a status URL

- **WHEN** full article content is successfully retrieved for a saved status
- **THEN** its body is available in the reader and downstream text content, with the original status URL retained as the bookmark source

#### Scenario: Lead heading matches the article title

- **WHEN** a fresh capture or recapture receives a complete FxEmbed X Article whose lead heading matches the bookmark title, ignoring surrounding or repeated whitespace
- **THEN** the reader presents the title once in its page header and retains the author byline, cover, later headings and complete authored ending

#### Scenario: Authored heading differs or occurs later

- **WHEN** the first heading differs from the bookmark title or a matching heading appears later in the article
- **THEN** the saved body retains those authored headings
