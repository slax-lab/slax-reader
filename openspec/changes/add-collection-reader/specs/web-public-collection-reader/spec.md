# Spec Delta

## Purpose

Let visitors open a public article at a stable Collection address and continue reading other articles without losing their place in the directory.

## ADDED Requirements

### Requirement: Public Collection article addresses

Reader Web SHALL serve `/cp/{code}/{uuid}` for a publicly readable article in the identified open Collection. Direct entry and reload SHALL select that article even when it lies beyond the first page of the old list. The existing `/c/{code}`, `/c/{code}/{cid}`, standalone reader, Discover and Inbox links SHALL retain their behavior.

#### Scenario: A visitor follows a deep link
- **WHEN** a visitor opens a link to the eleventh public article in an open Collection
- **THEN** the response shows the requested article and identifies its current directory entry
- **AND** the visitor can read without an account or a prior visit to the list

#### Scenario: The address is not public
- **WHEN** a Collection is missing, closed or empty, or the article is private, removed, moderated, deleted or belongs to another Collection
- **THEN** the address returns a non-indexable 404 without disclosing the unavailable article in its response or preview
- **AND** opening the link with an owner session does not publish privileged content

#### Scenario: Loading fails
- **WHEN** an upstream read fails temporarily
- **THEN** a direct request returns a non-indexable server error and the reader offers a retry
- **AND** switching articles never presents an earlier article as the newly requested one

### Requirement: Reading with a Collection directory

The desktop reader SHALL pair a collapsible, independently scrollable directory with the current article. It SHALL show available Collection details, ordered article links, title or source lookup, current selection and neighboring article navigation. The reading view SHALL retain source access, localized share links, text size, theme, and applicable save and subscription actions under their current account rules.

#### Scenario: Switching and returning
- **WHEN** the reader selects an article by link, keyboard or adjacent control
- **THEN** a normal selection opens it in place at the start, with the matching address, title, content and active row
- **AND** the directory keeps its position unless the new selection must be revealed
- **AND** browser Back and Forward restore the selected article and standard link gestures remain available

#### Scenario: Search and boundaries
- **WHEN** the reader looks for an article by title or source
- **THEN** matching entries remain selectable and an empty result can be cleared without changing the article
- **AND** previous and next controls do not wrap beyond the ends of the directory

#### Scenario: Narrow or keyboard-driven reading
- **WHEN** the viewport is 768px wide or narrower
- **THEN** the article appears first and a labelled control opens the Collection directory with keyboard focus inside it
- **AND** choosing an article closes the directory, while dismissal leaves the current article in place
- **AND** keyboard focus and current selection remain distinguishable in light, dark and e-ink with reduced motion supported

### Requirement: Localized, discoverable article documents

Reader Web SHALL support the automatic address and explicit `/zh/cp/{code}/{uuid}` and `/en/cp/{code}/{uuid}`. It SHALL use the requested language for controls, dates, available translated fields and metadata, with independent fallback to the original values and no automatic translation of the article body.

#### Scenario: A reader selects or shares a language
- **WHEN** an explicit URL is opened with a different browser preference, or the visitor switches language
- **THEN** the article and Collection identities remain unchanged, the requested language survives hydration and subsequent navigation, and sharing preserves the language
- **AND** long English titles, Chinese text and missing translations remain usable

#### Scenario: A crawler requests a qualifying article
- **WHEN** a public article is served on an indexable site
- **THEN** the initial successful HTML includes the selected heading, readable body, crawlable Collection article links, descriptive title, description, canonical article URL and corresponding language alternates
- **AND** discovery through sitemap entries and article links preserves public visibility and the existing site-wide indexing policy
- **AND** the standalone article's indexing rules remain unchanged
