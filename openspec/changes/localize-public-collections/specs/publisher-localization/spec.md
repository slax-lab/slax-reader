## Purpose

Allow official publishers to supply localized Collection copy and translated article titles while preserving the original publication and existing delivery outcomes.

## ADDED Requirements

### Requirement: Publisher ownership and source preservation

Reader SHALL accept English and Simplified Chinese Collection names, descriptions and article titles only from configured publishers for their own records. The source fields, aliases, ownership and other accounts' copies SHALL remain unchanged. Updates SHALL preserve other valid fields and languages.

#### Scenario: Independent copies
- **WHEN** a publisher supplies an English description and headline for its Collection and a member that another account also saved
- **THEN** the English versions appear on that publisher's authorized surfaces and the other account retains its own title
- **AND** a repeat submission leaves one effective result for each field

#### Scenario: Unauthorized or invalid write
- **WHEN** an ordinary account, a publisher targeting another owner, or a caller with an unsupported locale or malformed translation attempts a write
- **THEN** Reader rejects it without changing publication data

#### Scenario: Editorial change
- **WHEN** an alias replaces the original headline, or a source field changes after translation
- **THEN** the original translation of that field stops appearing on refreshed reads and stale submissions cannot replace the current copy
- **AND** unaffected fields retain their translations

### Requirement: Publication-time translation and recovery

The collector SHALL automatically request missing English and Simplified Chinese versions of the final display title for approved official publications, using a nonempty alias first. It SHALL preserve same-language text, original names and identifiers, existing capture checks, ordering, star confirmation, and Telegram delivery decisions. No reader visit SHALL invoke the title translator.

#### Scenario: Successful publication
- **WHEN** an approved HTML, URL or PDF item has a verified Reader title that differs from its initial candidate
- **THEN** the published translation uses the verified display title and is available with normal successful delivery
- **AND** rejected candidates do not enter translation

#### Scenario: Translation unavailable
- **WHEN** the translator times out, returns an invalid item, or the Reader deployment lacks translation writes
- **THEN** the affected item can still publish with its original title and remains eligible for later repair
- **AND** other items and existing retry and visibility checks continue independently

#### Scenario: Resuming historical backfill
- **WHEN** an operator previews, runs and resumes backfill for a selected official Collection
- **THEN** preview reports eligible items without writes or model calls and execution processes only missing or stale translations
- **AND** it preserves approved current copy, publication dates, order and membership without recapturing, starring or sending notifications
