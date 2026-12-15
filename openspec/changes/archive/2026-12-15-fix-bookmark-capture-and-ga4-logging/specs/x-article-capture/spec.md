# Spec Delta

## MODIFIED Requirements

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
