# Spec Delta

## ADDED Requirements

### Requirement: Open the reader before choosing an article

The public reader SHALL serve an open Collection at `/cp/{code}`, `/zh/cp/{code}` and `/en/cp/{code}` without choosing an article. It SHALL keep the original Collection list, article deep links and sitemap entries unchanged.

#### Scenario: Direct entry on desktop

- **WHEN** an anonymous visitor opens or reloads the reader with only a public Collection code
- **THEN** the page shows the localized Collection details and searchable public links on the left with no active article
- **AND** the right pane shows a small illustration and a localized prompt to select an article on the left, without article controls or a body
- **AND** the address stays on the directory and the initial response contains no article body

#### Scenario: Choosing an article and returning

- **WHEN** a visitor follows a directory link
- **THEN** the matching article replaces the prompt at its two-ID address with the same language prefix
- **AND** browser Back restores the unselected directory and the desktop hint, including after the sidebar was collapsed
- **AND** Forward reopens the chosen article

#### Scenario: Narrow entry

- **WHEN** the directory opens at 768 px or narrower
- **THEN** the directory is visible immediately without the desktop hint and selecting a row shows the article
- **AND** returning to the single-ID address shows the directory again

#### Scenario: Access and discovery

- **WHEN** a visitor requests a missing or closed Collection
- **THEN** the directory returns a non-indexable 404 without article links
- **AND** a temporary upstream failure returns a retryable server error
- **AND** directory-only links do not replace the existing article discovery URLs
