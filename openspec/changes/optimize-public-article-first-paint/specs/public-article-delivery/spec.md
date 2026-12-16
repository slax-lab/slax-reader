## ADDED Requirements

### Requirement: Article formula styles follow the rendered content

Web article first paint SHALL load math-specific styles only when the article body contains formula markup that needs them. A server-rendered formula SHALL have its required styles at first paint. Client navigation or article replacement SHALL make those styles available when an article with formulas appears.

#### Scenario: A reader opens an article without formulas

- **WHEN** a reader opens a server-rendered Web article without formula markup
- **THEN** the title and body are readable without fetching a math-only stylesheet
- **AND** the article retains its content, links and layout

#### Scenario: A reader opens an article with saved formulas

- **WHEN** a reader opens a Web article with saved formula markup
- **THEN** formulas are styled on first paint even with JavaScript disabled
- **AND** formula text remains available to assistive technology

#### Scenario: Client navigation introduces formula markup

- **WHEN** a reader navigates from an article without formulas to an article with formulas without a document reload
- **THEN** the reader loads the required styles and renders the formulas
- **AND** the semantic and visual copies are never both visible

#### Scenario: An outline or chat response contains math

- **WHEN** a reader opens an outline or receives a chat response with a formula
- **THEN** the formula uses the shared stylesheet and displays one copy
- **AND** a plain text response does not cause an additional math stylesheet request

#### Scenario: A client stylesheet is unavailable

- **WHEN** the stylesheet request fails or stalls during navigation to an article with semantic MathML
- **THEN** the reader can read the article and its native math without waiting indefinitely
