## MODIFIED Requirements

### Requirement: Detect and retry a short JavaScript notice

For regular remote bookmark saves, the system SHALL recognize explicit English and Chinese JavaScript enablement instructions when the selected body has at most 120 characters after whitespace normalization. It SHALL also recognize an otherwise empty document with a short explicit JavaScript requirement in its source notice or an unpopulated primary article frame. These conditions SHALL share one eligible browser recovery request for the parent URL. Reader SHALL NOT issue a separate request to the frame URL or repeat recovery. A remaining notice or unresolved primary document shell after rendering SHALL fail capture before publication. Diagnostic events SHALL contain the hostname, normalized text length and outcome.

#### Scenario: Browser rendering recovers the article

- **WHEN** the raw response is a short JavaScript notice and browser rendering returns an article
- **THEN** only the rendered article is published and the recovery is logged

#### Scenario: The viewer creates its frame only after JavaScript runs

- **WHEN** a raw document has an empty application root and a short notice such as “this shared artifact needs JavaScript to show”, but no iframe yet, with or without viewer controls
- **THEN** an eligible save renders the parent once and publishes the readable article from its primary frame when supplied

#### Scenario: A bare shell contains a source notice ineligible for recovery

- **WHEN** a source has no article content or media apart from viewer controls, has no identified primary document frame, and contains a JavaScript-related noscript fallback outside the permitted recovery patterns or length
- **THEN** the capture fails before publication without making a browser recovery request

#### Scenario: The initial page already identifies a document frame

- **WHEN** the outer article region only identifies a primary document frame and the raw response lacks the article
- **THEN** an eligible save uses the same single recovery opportunity, even if the page also has a JavaScript notice
- **AND** a rendered response containing only another frame shell fails without a further request or a successful body write

#### Scenario: Browser rendering still returns the notice or fails

- **WHEN** the one browser request fails or returns another short JavaScript notice
- **THEN** the capture fails, the outcome is logged, and the workflow does not repeat the browser request

#### Scenario: The site already used Zyte browser mode

- **WHEN** the initial capture already attempted browser mode and produces a short JavaScript notice or an unresolved primary document shell
- **THEN** the workflow records the outcome and makes no additional browser request

#### Scenario: A raw fallback supplies the notice after a browser error

- **WHEN** Zyte browser rendering fails and the raw fallback returns a JavaScript notice or unresolved primary document shell
- **THEN** the workflow records that the browser was unavailable and makes no second browser request

#### Scenario: The fallback reports a target error

- **WHEN** the fallback reports an unsuccessful target HTTP status
- **THEN** a matching notice or document shell fails without a browser retry and a readable article remains eligible for regular publication

#### Scenario: A recovered notice reaches bookmark telemetry

- **WHEN** the browser retry succeeds
- **THEN** fetch and parse success are visible in bookmark step telemetry, and the initial notice does not emit a bookmark save failure

#### Scenario: Ordinary content

- **WHEN** the body exceeds the limit, includes substantive editorial media, or lacks both a bare JavaScript notice shell and a primary document shell
- **THEN** normal bookmark processing continues without an extra request
- **AND** a hidden JavaScript notice beside actual article content does not trigger recovery
