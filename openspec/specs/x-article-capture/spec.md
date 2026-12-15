# x-article-capture Specification

## Purpose
Save the full body of an X Article when a user saves its status link, including posts whose introductory text accompanies the article link.

## Requirements

### Requirement: Article discovery permits introductory text

The system SHALL recognize article links on x.com and twitter.com in expanded tweet URL entities or tweet text, including when prose accompanies the link. It SHALL resolve t.co destinations only when an expanded destination is unavailable, with a bounded number of attempts. Unrelated URLs MUST NOT trigger article retrieval.

#### Scenario: Reported article with introductory text

- **WHEN** status `2100956349601624464` contains introductory text and a URL entity expanded to `https://x.com/i/article/2100948109664866305`
- **THEN** the system attempts full article retrieval instead of immediately saving the introductory tweet

#### Scenario: Missing URL entities

- **WHEN** tweet text contains an article URL or a t.co link resolving to an article alongside introductory text
- **THEN** the system recognizes the article without requiring the whole tweet to equal that URL

#### Scenario: Unrelated or misleading URL

- **WHEN** a tweet contains an ordinary website URL, an external URL with an article-shaped path, or a lookalike X hostname
- **THEN** the system retains ordinary tweet behavior

### Requirement: Article capture uses valid content and identifiers

The system SHALL prefer article content from the existing embed provider and fall back to the article API when the embed request fails or contains no usable article body. Requests to an API requiring a tweet ID MUST use a status ID and MUST NOT substitute an internal `/i/article/` ID. When the initial status lookup returns a successful but empty tweet collection, the system SHALL attempt the existing embed provider and then the article API with the original status ID before declaring capture failure. When initial status data is available and neither article provider yields usable content, the system SHALL preserve the original tweet.

#### Scenario: Embed contains only preview metadata

- **WHEN** the embed provider returns HTTP 200 with metadata or a preview but no article body
- **THEN** the system attempts the article API with the associated status ID

#### Scenario: Provider fallback preserves the reported status ID

- **WHEN** the reported status references internal article ID `2100948109664866305` and embed retrieval fails
- **THEN** the article API receives tweet ID `2100956349601624464`

#### Scenario: Initial status lookup returns no tweets

- **WHEN** the initial status provider reports success with an empty tweet collection for a saved status URL
- **THEN** the system attempts the embed provider with the original status URL and, if necessary, the article API with the same status ID instead of immediately failing the capture

#### Scenario: Empty initial lookup has no usable fallback content

- **WHEN** the initial status provider returns an empty tweet collection and neither the embed provider nor the article API yields usable content
- **THEN** the system reports article retrieval failure without inventing tweet metadata or substituting an internal article ID

#### Scenario: Both providers are unavailable

- **WHEN** initial status data is available and both article providers fail or return unusable content
- **THEN** the original tweet, including its links and existing media behavior, can still be saved

#### Scenario: Direct internal article URL has no known status ID

- **WHEN** a direct `/i/article/` URL fails embed retrieval and no associated status ID is known
- **THEN** the system reports article retrieval failure without submitting the internal article ID as a tweet ID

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

### Requirement: Known cover dimensions survive capture

The FxEmbed X article capture path SHALL preserve the validated positive intrinsic dimension pair for the exactly matched cover source before proxy rewriting when both dimension attributes are absent. It SHALL preserve authored dimensions, unrelated images, body text, identifiers and source order. No network dimension discovery or mutation of existing snapshots is required.

#### Scenario: Unsized matching cover
- **WHEN** FxEmbed supplies an exact cover source and valid positive width/height and the corresponding article image has neither dimension attribute
- **THEN** the saved image retains that intrinsic pair through proxy rewriting and article construction

#### Scenario: Missing metadata or authored sizing
- **WHEN** the pair is absent or invalid, the source does not match, or either dimension attribute is already authored
- **THEN** capture leaves the image's dimensions and existing layout intent unchanged
