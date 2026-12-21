# Spec Delta

## MODIFIED Requirements

### Requirement: Article capture uses valid content and identifiers

The system SHALL prefer article content from the existing embed provider and fall back to the article data returned by the status-detail provider when the embed request fails or contains no usable article body. Requests to the status-detail provider MUST use a status ID and MUST NOT substitute an internal `/i/article/` ID. Article data from that provider SHALL be saved with its title, cover and text paragraphs; its body carries no inline images. When the initial status lookup fails or returns no tweet, the system SHALL attempt the existing embed provider with the original status URL once before declaring capture failure, without repeating the status-detail lookup. When initial status data is available and neither article source yields usable content, the system SHALL preserve the original tweet.

#### Scenario: Embed contains only preview metadata

- **WHEN** the embed provider returns HTTP 200 with metadata or a preview but no article body
- **THEN** the system uses the status-detail provider's article data for the associated status ID

#### Scenario: Provider fallback preserves the reported status ID

- **WHEN** the reported status references internal article ID `2100948109664866305` and embed retrieval fails
- **THEN** the status-detail provider receives tweet ID `2100956349601624464`

#### Scenario: Initial status lookup returns no tweets

- **WHEN** the status-detail provider returns no tweet for a saved status URL
- **THEN** the system attempts the embed provider with the original status URL once, without repeating the status-detail lookup, instead of immediately failing the capture

#### Scenario: Initial status lookup fails

- **WHEN** the status-detail provider answers with an error or cannot be reached for a saved status URL
- **THEN** the system attempts the embed provider with the original status URL instead of immediately failing the capture

#### Scenario: Empty initial lookup has no usable fallback content

- **WHEN** the initial status lookup fails or returns no tweet and the embed provider yields neither an article body nor tweet metadata
- **THEN** the system reports the original retrieval failure without inventing tweet metadata or substituting an internal article ID

#### Scenario: Both providers are unavailable

- **WHEN** initial status data is available and both article sources fail or return unusable content
- **THEN** the original tweet, including its links and existing media behavior, can still be saved

#### Scenario: Direct internal article URL has no known status ID

- **WHEN** a direct `/i/article/` URL fails embed retrieval and no associated status ID is known
- **THEN** the system reports article retrieval failure without submitting the internal article ID as a tweet ID
