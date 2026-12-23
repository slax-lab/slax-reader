# Spec Delta

## Purpose

Keep mathematical notation and source code readable in Extension AI summary mind maps without relying on externally hosted renderer assets.

## ADDED Requirements

### Requirement: Extension mind maps use packaged renderer assets

The Extension SHALL render supported inline and display formulas and syntax-highlighted fenced code in AI summary mind maps using assets supplied by the installed Extension. The mind-map renderer MUST NOT load or execute remotely hosted JavaScript.

#### Scenario: Formula assets are available without CDN access

- **WHEN** an available AI summary contains inline and display formulas and the user opens its mind map with renderer CDN access blocked
- **THEN** the formulas are typeset using packaged fonts and styles
- **AND** the renderer makes no requests for externally hosted script, stylesheet, or font assets

#### Scenario: Code highlighting is available without CDN access

- **WHEN** an available AI summary contains fenced code and the user opens its mind map with renderer CDN access blocked
- **THEN** recognized code syntax receives visible token highlighting
- **AND** the code stays readable when a fence has no recognized language
- **AND** the renderer makes no requests for externally hosted script, stylesheet, or font assets

#### Scenario: Production Extension includes the local renderer

- **WHEN** the Chrome release ZIP is built
- **THEN** the packaged mind-map renderer includes its styles and fonts and excludes the Markmap code that inserts remote scripts
