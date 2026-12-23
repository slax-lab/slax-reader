## Purpose

Make a shared language choice follow readers from Discover through Collections to public articles without changing account preferences, content access or ranking.

## ADDED Requirements

### Requirement: Explicit language and reader choice

Reader Web SHALL support English and Simplified Chinese at `/{lang}/discovery`, `/{lang}/c/{code}` and `/{lang}/b/{uuid}` for lang values `en` and `zh`. Explicit language SHALL win over stored and browser preferences on first render and after hydration. Bare URLs SHALL remain usable with automatic language selection. Visiting an explicit link SHALL NOT persist a preference.

#### Scenario: A shared link overrides a browser default
- **WHEN** a signed-in or anonymous Chinese-preferring reader opens an English link
- **THEN** the initial HTML, controls, dates, available translations and hydrated view are English
- **AND** returning to an automatic entry still uses the original preference

#### Scenario: Intentional switch
- **WHEN** a reader uses the keyboard or pointer to switch language on Discover or a public Collection
- **THEN** the accessible control reports the new language, the URL reflects it and the browser remembers it for subsequent automatic public visits
- **AND** search text, pagination, relevant query and fragment values and reading position survive the switch, and Back restores the previous view
- **AND** the account language is unchanged

#### Scenario: Links through the public journey
- **WHEN** a reader follows discovery cards, drawer actions, article links, pagination, sign-in return or a localized legacy Collection article redirect
- **THEN** the destination carries the chosen language, existing attribution, highlights and relevant return parameters
- **AND** share actions copy the localized URL, external shortcuts keep their actual destinations and existing unprefixed links still resolve

### Requirement: Localized display across Web

Authorized readers SHALL see available translations with per-field fallback to the effective original on Discover, Collection pages, subscription lists and feed, and public article titles. Existing translated excerpts MAY be used when available. Language choice SHALL preserve article order, identifiers, counts, eligibility, subscription state, paid access, attribution and personalization for the same reader and data.

#### Scenario: Search and preview
- **WHEN** a visitor searches in either language by Collection name, description or preview title
- **THEN** matching uses original and available translated values locally and the cards, lead stories, strips and drawer show the selected language
- **AND** missing translations show the original field without hiding the item

#### Scenario: Article and subscriber continuity
- **WHEN** a subscriber opens a localized title and subsequently changes language
- **THEN** the same publication and annotations remain accessible under the same permissions, including existing offline reopen and revocation behavior
- **AND** Reader displays the published title, Collection name and description in the selected language wherever each field appears, falling back to the original for each missing translation
- **AND** choosing a public language neither requests new translations nor changes the translation target or reading mode for article bodies or podcast transcripts

### Requirement: Localized publication and isolation

Indexable variants SHALL publish consistent language-specific canonical links, alternates including the automatic version, social metadata, structured data and sitemap entries where eligible. Server responses SHALL respect current access, host, theme and language boundaries, including anonymous caching and credential bypass.

#### Scenario: Search engine and preview
- **WHEN** a crawler requests a localized indexable page including a Collection page beyond page one
- **THEN** its HTML language, metadata, page number and public links agree with the requested variant
- **AND** a restricted item gains no new visibility or index entry

#### Scenario: Alternating visitors
- **WHEN** anonymous requests alternate explicit languages and automatic URLs on a warm cache, followed by an authenticated request
- **THEN** every response uses its own correct language, canonical URL and theme, and no authenticated content enters or comes from the anonymous cache
- **AND** a revoked article cannot be reopened through another language variant
