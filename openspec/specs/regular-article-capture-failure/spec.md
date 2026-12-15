# regular-article-capture-failure Specification

## Purpose
Keep missing source pages out of successful regular article snapshots and let the saved link's owner recover from the Web library or reader.

## Requirements

### Requirement: Missing regular article origins fail capture

A regular server-side URL capture SHALL fail when a provider explicitly reports that the origin returned HTTP 404 or 410. The capture SHALL retain the saved URL and SHALL NOT publish the returned error body as article content. A provider request error SHALL retain the existing fallback behavior.

#### Scenario: Primary provider reports a missing source

- **WHEN** a primary raw or browser-rendered fetch reports an origin 404 or 410
- **THEN** the current capture settles as failed and publishes no error body
- **AND** the owner can still find the saved URL in the library

#### Scenario: Fallback reports a missing source

- **WHEN** the primary provider request fails and the fallback reports an origin 404 or 410 with a readable-looking body
- **THEN** the current capture settles as failed without publishing that body

#### Scenario: Provider request fails while the origin is available

- **WHEN** the primary provider's API returns an error and the fallback fetches a valid source article
- **THEN** the valid article can still be saved as a successful snapshot

#### Scenario: A refresh cannot replace a previously published article with an error page

- **WHEN** the owner retries a capture with an existing article body and the new origin response is 404 or 410
- **THEN** the missing-source response publishes no new article body and the earlier stored body is preserved

### Requirement: Web owners can see and retry failed article captures

The Web library and an authorized reader revisit SHALL present a settled failed capture as unavailable and let the owner manually retry its saved URL. Retrying the same URL SHALL reuse the existing owner bookmark. A viewer without access SHALL receive the existing public unavailable response.

#### Scenario: First capture fails and the owner revisits

- **WHEN** the owner returns to the library or opens the reader URL after a regular article capture has failed
- **THEN** Web presents the capture failure and an actionable retry for the saved URL

#### Scenario: The source becomes available on retry

- **WHEN** the owner retries a failed capture and the source now returns a valid article
- **THEN** the same owner bookmark becomes readable without creating a duplicate

#### Scenario: A viewer cannot access the failed bookmark

- **WHEN** another viewer opens the reader URL for a failed private capture
- **THEN** the existing access boundary hides the saved source and the retry action
