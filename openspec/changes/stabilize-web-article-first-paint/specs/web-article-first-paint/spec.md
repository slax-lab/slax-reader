## ADDED Requirements

### Requirement: Stable leading WeChat metadata

The Web reader SHALL hide qualifying WeChat header metadata on the first rendered article frame and keep it hidden through hydration and client navigation, preserving the source and readable opening content.

#### Scenario: Leading WeChat metadata precedes the article

- **WHEN** the chosen WeChat marker belongs to a metadata paragraph without direct non-whitespace text that is the first element at every level of the article wrappers
- **THEN** the reader reserves no visible space for that paragraph even before JavaScript runs

#### Scenario: Header evidence is absent or does not qualify

- **WHEN** the source is unrelated, the marker is absent, or the selected marker is outside the leading paragraph chain
- **THEN** the reader leaves the opening paragraph visible

#### Scenario: An opening paragraph mixes prose and a marker

- **WHEN** the opening paragraph contains non-whitespace text directly beside a metadata element
- **THEN** the full paragraph remains visible before and after hydration

#### Scenario: Multiple markers are present

- **WHEN** the article contains multiple candidate markers
- **THEN** the reader gives the metadata marker precedence over the profile marker and then the copyright marker, without hiding other paragraphs

### Requirement: Readable styles at initial paint

The Web reader SHALL keep visible text, formulas, media and immediately visible reader prompts styled when first displayed.

#### Scenario: A reader opens text with or without a prompt

- **WHEN** a visitor opens an article
- **THEN** the article and any immediately visible prompts retain their intended styling and remain usable through hydration
