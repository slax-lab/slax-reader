# Regular article extraction

## Purpose

Give Beta readers direct access to the trial extractor for ordinary private saves while preserving the standard capture behavior for other readers and sources.

## ADDED Requirements

### Requirement: Limit trial extraction to the Beta owner

Reader SHALL use the existing Beta email allowlist at save dispatch for authenticated owners saving ordinary web pages. The decision SHALL apply to supplied HTML, fetched pages and their browser recovery, and SHALL NOT be selectable by client input.

#### Scenario: Two accounts save the same URL

- **WHEN** a Beta owner and a nonmember independently save the same ordinary URL
- **THEN** only the Beta owner's capture uses the trial extractor and the other capture uses the usual scored selection
- **AND** each owner receives their own snapshot

#### Scenario: Missing or untrusted eligibility

- **WHEN** the list is empty, the owner email is missing, the dispatch identity does not match the private owner, or a job has no trial decision
- **THEN** Reader uses the standard capture path even if the submitted page or request claims eligibility

#### Scenario: Dedicated or imported content

- **WHEN** a Beta member saves a Twitter/X post, another dedicated source, a publisher-supplied article handled directly, or a bulk import
- **THEN** Reader retains the source's normal capture and assembly behavior without trial extraction

### Requirement: Direct trial extraction without completeness scoring

For an eligible capture Reader SHALL use only the trial extractor. Reader MUST skip the standard parsers, ranking and completeness scoring on both success and failure. Existing source rejection, browser recovery and moderation rules SHALL still apply.

#### Scenario: Multi-block article

- **WHEN** the trial extractor returns several usable sibling blocks including prose, an image and a final paragraph
- **THEN** Reader publishes the safe blocks in order and corresponding text, without losing trailing blocks or computing a score

#### Scenario: Extraction fails or yields no usable body

- **WHEN** the trial extractor throws or returns no usable article body
- **THEN** the capture fails without publishing a replacement snapshot, trying another parser or computing a score

#### Scenario: Browser recovery

- **WHEN** an eligible remote page triggers the existing JavaScript-notice recovery
- **THEN** the rendered document uses the same trial decision and an unresolved notice is never published as a successful article
