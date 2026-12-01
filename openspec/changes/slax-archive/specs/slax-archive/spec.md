# Spec Delta

## Purpose

Let a visitor without an account save a public link as a readable archive copy, share that copy by its address, and reach sign-up when the visitor wants more than the free allowance.

## ADDED Requirements

### Requirement: Public entry page

The Web application SHALL serve Slax Archive at `/archive` on the Reader Web origin to a visitor without a session. The page SHALL show the product name Slax Archive, one link input, one save action, a statement that saved pages are public to anyone with the link, and a sign-in control. A request to `/archive?url=<link>` SHALL fill the input with that link and SHALL NOT start a save before the visitor activates the save action. The anonymous Web root SHALL keep its current redirect to sign-in.

#### Scenario: Anonymous visitor opens the entry
- **WHEN** a visitor without a session opens `/archive`
- **THEN** the page shows the input, the save action and the public-copy statement, and no redirect to sign-in occurs

#### Scenario: Entry opened with a link
- **WHEN** a visitor opens `/archive?url=https://example.com/a`
- **THEN** the input contains `https://example.com/a` and no save request is sent until the visitor activates the save action

#### Scenario: Signed-in user saves from the entry
- **WHEN** a signed-in user submits a link on `/archive`
- **THEN** the link is saved to that user's own library through the existing save flow, and no guest allowance is used

### Requirement: Anonymous save into an archive copy

The system SHALL accept a save request for one `http` or `https` link from a visitor without a session, after a successful human-verification check. It SHALL store the capture under a Slax-owned archive account, never under a personal account, and SHALL return the identifier of the copy. The copy SHALL be readable at `/b/<id>` by any visitor without a session. The capture SHALL use no account cookie or user credential of any site.

#### Scenario: New web page
- **WHEN** a visitor submits a public web page link that has no stored copy
- **THEN** the system returns a copy identifier, and `/b/<id>` shows the readable page after the capture completes

#### Scenario: New YouTube video with captions
- **WHEN** a visitor submits a YouTube link whose video has captions
- **THEN** the copy shows the full article in the visitor's interface language after generation completes

#### Scenario: New podcast episode
- **WHEN** a visitor submits a supported podcast episode link
- **THEN** the copy shows the player at once and the full article after generation completes

#### Scenario: Human verification fails
- **WHEN** the save request has no valid human-verification result
- **THEN** the system creates no copy, starts no capture and uses no allowance

### Requirement: One copy for each link and language

The system SHALL compare links in a canonical form: lower-case host, no fragment, and no tracking parameters. It SHALL keep at most one archive copy for each canonical link and article language (`en` or `zh`). A save request for a link that has a readable or in-progress copy in the visitor's language SHALL return that copy and SHALL NOT start a new capture. For a link that is not a YouTube video or a podcast episode, a readable copy in the other language SHALL also satisfy the request.

#### Scenario: Second visitor pastes the same link
- **WHEN** a second visitor submits a link that has a readable copy in that visitor's language
- **THEN** the system returns the stored copy identifier without a new capture and without use of the allowance

#### Scenario: Tracking parameters differ
- **WHEN** a visitor submits a stored link with an added `utm_source` parameter or a fragment
- **THEN** the system returns the stored copy

#### Scenario: Media link in another language
- **WHEN** a visitor with a Chinese interface submits a YouTube link that has a copy only in English
- **THEN** the system creates a Chinese copy, subject to the allowance

### Requirement: Refused links

The system SHALL refuse a save, and SHALL publish no copy, when any of these is true: the target is not a public internet host; the link carries a credential, token, session or signature parameter; the link or its host is on the block list; the page declares `noarchive`; the page declares paid content with `isAccessibleForFree` false; or the origin answers that authentication or payment is required. The response or the copy page SHALL name the refusal reason. A refused save SHALL NOT use the allowance.

#### Scenario: Private network target
- **WHEN** a visitor submits `http://192.168.1.10/admin` or `http://localhost/`
- **THEN** the system refuses the request before any outbound fetch

#### Scenario: Link with a credential parameter
- **WHEN** a visitor submits a link that contains `token=`, `access_token=`, `session=` or a signature parameter
- **THEN** the system refuses the request and names the reason

#### Scenario: Page declares noarchive
- **WHEN** the fetched page carries a robots `noarchive` directive
- **THEN** no copy content is stored or shown, the copy page names the reason, and the visitor's allowance is restored

#### Scenario: Page declares paid content
- **WHEN** the fetched page declares `isAccessibleForFree` false in its structured data
- **THEN** no copy content is stored or shown, the copy page names the reason, and the visitor's allowance is restored

#### Scenario: Blocked link
- **WHEN** a visitor submits a link that the block list contains
- **THEN** the system refuses the request before any outbound fetch

### Requirement: Guest allowance

A visitor without a session SHALL get one new archive save for each device in a UTC day. Web pages, YouTube videos and podcast episodes SHALL share this one allowance. A request that returns a stored copy, a refused save and a failed capture SHALL NOT use the allowance. The system SHALL also bound new saves for each network address in a UTC day and new media saves for all guests in a UTC day. When any limit is reached, the system SHALL create no copy and SHALL report that sign-in is required. A signed-in user SHALL have no guest limit.

#### Scenario: Second new link on the same day
- **WHEN** a device that has one new archive save today submits another new link
- **THEN** the system creates no copy and the page opens the existing sign-in modal

#### Scenario: Stored copy after the allowance is used
- **WHEN** a device that has used its allowance submits a link that has a stored copy
- **THEN** the system returns the stored copy

#### Scenario: Failed capture
- **WHEN** a guest capture ends in failure
- **THEN** that device can start one new save on the same day

#### Scenario: Site media limit reached
- **WHEN** the count of new guest media saves in the UTC day equals the configured site limit and a visitor submits a new YouTube or podcast link
- **THEN** the system creates no copy and reports that sign-in is required, while a new web page link is still accepted

#### Scenario: New day
- **WHEN** a device that used its allowance on one UTC day submits a new link on the next UTC day
- **THEN** the system accepts the save

### Requirement: Archive copy presentation

The public reader SHALL show an archive copy with a source bar that states that the page is a saved copy, the capture date, the original link and a removal-request control. It SHALL show a copy-link control and a control that opens `/archive` for the next link. It SHALL NOT show a personal owner name or avatar for an archive copy. The existing save action, highlight sign-in prompt, article, contents list, time links and player of the public reader SHALL keep their current behavior. A copy that is not an archive copy SHALL show none of the new elements. The copy SHALL keep `noindex` and the canonical link to the original page.

#### Scenario: Visitor opens an archive copy
- **WHEN** a visitor without a session opens a complete archive copy
- **THEN** the page shows the source bar with the capture date and original link, the copy-link control and the next-link control, and no owner identity

#### Scenario: Visitor copies the link
- **WHEN** a visitor activates the copy-link control
- **THEN** the page address is placed on the clipboard and the page confirms it

#### Scenario: Visitor saves an archive copy
- **WHEN** a visitor activates the existing save action on an archive copy and completes sign-in
- **THEN** the copy is saved to the new library once, as the existing Fork flow does for any public snapshot

#### Scenario: Ordinary shared snapshot
- **WHEN** a visitor opens a public snapshot that a personal account owns
- **THEN** the page shows no source bar and no archive controls

### Requirement: Processing and failure states

The public reader SHALL show an archive copy that is not complete with its link, a processing statement and, when known, its title. It SHALL replace this state with the readable copy when the capture completes, without a manual reload. For a failed or refused capture it SHALL show the reason and a control that returns to `/archive`. A response for a copy that is not complete SHALL NOT be served from a shared cache after the copy completes.

#### Scenario: Capture in progress
- **WHEN** a visitor opens a copy whose capture is in progress
- **THEN** the page shows the processing state, and the readable copy appears after completion without a manual reload

#### Scenario: Capture failed
- **WHEN** the origin is unreachable and the capture fails
- **THEN** the page states that the page was not saved, links to external archive lookups for that link, and offers the return control

#### Scenario: Another visitor opens the link after completion
- **WHEN** a second visitor opens the copy address after the capture completed
- **THEN** the second visitor gets the readable copy, not a cached processing state

### Requirement: Removal and block list

An operator SHALL be able to remove an archive copy and block its link or its host with one documented tool. After removal the copy SHALL be unreadable to every visitor, and a later save request for a blocked link or host SHALL be refused. The removal-request control on the copy SHALL open the documented contact channel with the copy address included.

#### Scenario: Operator removes a copy
- **WHEN** an operator runs the removal tool for a link
- **THEN** the copy address answers not found for a visitor and a new save request for that link is refused

#### Scenario: Operator blocks a host
- **WHEN** an operator adds a host to the block list
- **THEN** every later guest save request for a link on that host is refused

### Requirement: Interface languages and themes

The entry page and every new archive element SHALL be available in English and Simplified Chinese through the existing Web locale selection, with no untranslated key in either language. They SHALL use the Web design contract tokens and SHALL be readable in the light, dark and e-ink themes at desktop width, at the 768px transition and at 320px.

#### Scenario: Chinese visitor
- **WHEN** a visitor whose Web locale is Simplified Chinese opens `/archive` and an archive copy
- **THEN** every new string is Chinese and a new media copy is generated in Chinese

#### Scenario: Narrow dark screen
- **WHEN** the entry page is shown at 320px width in the dark theme
- **THEN** the input, the save action and the public-copy statement are readable and reachable without horizontal scroll

### Requirement: Archive measurement

The system SHALL record an event for each save request with its link kind and its result (stored copy returned, created, refused, limit reached), for each capture result, for each use of the copy-link control and for each sign-in prompt with its trigger. Each event SHALL carry the existing device identity and SHALL NOT carry the full link, an address of the visitor or an email address. The existing visit event of the public reader SHALL continue to cover archive copies.

#### Scenario: Limit prompts sign-in
- **WHEN** a visitor reaches the allowance and the sign-in modal opens
- **THEN** one sign-in prompt event with the trigger `limit` and the device identity is recorded

#### Scenario: Stored copy returned
- **WHEN** a save request returns a stored copy
- **THEN** one save request event with the result `existing` is recorded and it contains no full link
