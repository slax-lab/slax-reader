## ADDED Requirements

### Requirement: Capture a primary document frame as a readable article

For a regular article save where the outer page supplies only viewer controls and a single dominant direct iframe supplies the article, Reader SHALL use the available rendered article as static content. It SHALL keep the outer bookmark URL and title, retain corresponding text and HTML, and resolve relative article links and images against the child document. The snapshot SHALL NOT depend on loading the viewer or its scripts.

#### Scenario: Save the reported cross-origin document from the Extension

- **WHEN** the user saves the rendered Open Artifacts document from a permitted tab with its visible primary document on a different origin
- **THEN** the snapshot contains the article's headings, opening and closing paragraphs and nonempty text even when embedding the editor is forbidden
- **AND** neither the original page nor its frame is replaced in the user's tab

#### Scenario: Same-origin document contains relative resources and another frame

- **WHEN** the only primary frame contains article paragraphs, relative links and images, controls and a nested iframe
- **THEN** links and images point at the child's resources, while scripts, form controls and the nested frame are absent from the extracted article
- **AND** Reader does not follow the nested frame, even if it refers back to the original page

#### Scenario: A normal article or an unrelated embed

- **WHEN** the parent has its own article, including a short note or photo essay, or the frame is hidden, incidental, a player, a sign-in or payment form, or one of several ambiguous candidates
- **THEN** Reader does not promote any child to article content or replace the ordinary capture behavior

#### Scenario: Viewer controls and tracking pixels surround the primary frame

- **WHEN** an explicit Extension save finds an eligible primary frame surrounded only by viewer controls or dimensioned tracking pixels
- **THEN** Reader attempts collection on the detached copy and marks a missing child body as an unresolved shell

### Requirement: Limit collection to the requested document

The Extension SHALL only collect a frame body during an active save, from the uniquely identified, permitted document in the initiating tab. It SHALL NOT upload unrelated frame bodies. Reader SHALL reject a recognized unresolved document shell before publishing a snapshot, regardless of title or completeness score.

#### Scenario: Passive or duplicate actions

- **WHEN** the Extension checks bookmark status or opens without a save
- **THEN** it collects no frame body
- **AND** repeated submissions during the same in-flight collection do not start duplicate captures

#### Scenario: The frame cannot supply the article

- **WHEN** an identified document viewer yields only its embed or controls because the frame is inaccessible, changed, empty or contains only another viewer
- **THEN** Reader does not substitute another document, mark the empty result successful or overwrite an existing body with the shell
- **AND** an admitted, unresolved capture settles through the existing failure path, retaining the saved URL
