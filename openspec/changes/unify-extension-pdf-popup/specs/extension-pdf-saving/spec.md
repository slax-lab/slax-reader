# Spec Delta

## MODIFIED Requirements

### Requirement: Existing save actions support PDF viewer tabs without regressing HTML

The extension SHALL support saving from Chrome built-in PDF viewer tabs by selecting Save current page in the action popup opened from the toolbar or Alt+Y, and through its existing page context-menu action where the browser exposes that menu. HTTP(S) tabs with a working HTML collector SHALL retain normal collection. After a bounded collector-readiness wait, a confirmed PDF save SHALL report progress and results in the native popup for toolbar and shortcut saves, and in the source overlay for context-menu saves. If injection is unavailable, the native action surface SHALL show the existing recovery feedback. Normal PDF save feedback MUST NOT open a new tab or separate browser window. URL suffixes and path hints MUST NOT authoritatively classify a document as PDF, bypass a working HTML collector, or trigger PDF Labs rejection.

#### Scenario: Online PDF viewer has no content script
- **WHEN** a user invokes an existing save action on an online PDF viewer whose collector is initially unavailable and can be injected
- **THEN** the extension saves the original URL once and reports progress in the initiating surface without serializing viewer HTML

#### Scenario: Extensionless viewer URL
- **WHEN** a user selects Save current page after opening the action popup on an HTTP(S) PDF viewer URL without a `.pdf` suffix whose collector is ready or can be injected
- **THEN** the existing online PDF flow submits the original URL, including any query string

#### Scenario: Online source injection is unavailable
- **WHEN** an online PDF source cannot host the collector after the bounded wait
- **THEN** the native action surface offers recovery and does not claim that a save was submitted

#### Scenario: HTML at a PDF-looking URL
- **WHEN** a normal HTML page at a `.pdf`-looking URL has a working collector
- **THEN** its existing HTML collection flow remains in use without a PDF-specific gate based on the URL

#### Scenario: Collector becomes ready within the bounded wait
- **WHEN** the HTML collector acknowledges readiness while a save action is waiting
- **THEN** the normal HTML flow for the initiating action runs and no fallback submission is created

#### Scenario: Unsupported scheme
- **WHEN** a save action targets a browser-internal, other-extension, data, or blob URL
- **THEN** the extension shows an unsupported-source explanation and does not submit that URL or use it as a privileged fetch target

### Requirement: Online saves preserve the source and report acceptance honestly

The extension SHALL submit the original HTTP(S) source URL, preserving its query, to the existing URL-save API without viewer HTML or source-site cookies. The backend SHALL remain authoritative for PDF response detection and acquisition. A URL-save acceptance without a bookmark UID SHALL be presented as submitted for processing. The extension MUST NOT claim readability or completed processing. It SHALL provide navigation to the bookmark list without inventing a detail identifier. It SHALL explain the public-fetch limitation and explain that protected PDFs can be downloaded, opened in Chrome, and saved through the local flow.

#### Scenario: PDF URL contains query parameters
- **WHEN** a PDF source has a query required to retrieve the file
- **THEN** URL submission retains that query and does not replace it with a browser viewer or extension-page URL

#### Scenario: URL accepted without a bookmark identifier
- **WHEN** the URL-save response contains an empty `bmId`
- **THEN** the initiating surface reports submission for processing and offers the bookmark list, without claiming successful PDF processing or constructing a detail URL

#### Scenario: Login-protected online download
- **WHEN** the source requires browser login cookies unavailable to the server
- **THEN** the extension explains that server capture may fail, explains how to open a downloaded PDF in Chrome and invoke the local save flow, and never forwards source-site cookies or silently downloads with those credentials

#### Scenario: Server rejects URL submission
- **WHEN** the URL API returns an authentication, Labs, network, or validation error
- **THEN** the initiating surface exposes the corresponding safe error and recovery action without claiming that the bookmark was saved

### Requirement: Save operations remain bound to their initiating source

A save operation SHALL remain bound to the initiating tab and navigation across login, settings and focus changes. Repeated actions on the same source and account SHALL share one active operation across entry points. Dismissing the toolbar popup MUST NOT cancel preparation, URL submission or upload, transfer ownership, or start another request. Source changes before submission SHALL invalidate the operation. After submission, results MUST NOT update another navigation's bookmark state or mark a viewer/collection overlay as a ready HTML collector. Worker restarts SHALL not silently replay a submission. Operation metadata SHALL be session-only, bounded, and expired. File bytes and tokens MUST NOT be persisted.

#### Scenario: Focus changes to another tab
- **WHEN** the user switches tabs while login, settings, or file work is pending
- **THEN** retry still targets the pinned original source rather than the newly active tab

#### Scenario: Source navigates or closes before submission
- **WHEN** the source tab changes navigation or closes before reading/submitting completes
- **THEN** the extension stops with source-changed feedback and does not submit the replacement page or file

#### Scenario: Source navigates after submission
- **WHEN** a submitted save completes after the source tab navigates
- **THEN** the result remains attached to its original operation and does not update the replacement page's saved indicator

#### Scenario: Rapid repeated actions
- **WHEN** toolbar, Alt+Y, or context-menu save is invoked repeatedly for the same active source operation
- **THEN** the original operation continues with at most one active upload or URL submission and its initiating feedback surface is preserved

#### Scenario: Reuse a local upload from the context menu
- **WHEN** the same account invokes the context menu on the same document while the toolbar's confirmed local receipt is valid
- **THEN** the overlay shows the saved result for that UID without reading or uploading the file again or extending the receipt lifetime

#### Scenario: Dismiss during preparation or local upload
- **WHEN** the user closes the popup or switches tabs after choosing Save during permission or eligibility checks, file reading or upload
- **AND** the original document, account, access and eligibility remain valid
- **THEN** work continues to its actual result without requiring the popup to reopen
- **AND** a successful attempt sends exactly one upload containing the original bytes

#### Scenario: Dismiss during online submission
- **WHEN** the user closes the popup after choosing Save while the online PDF request is pending
- **THEN** the request continues once for the original URL and the outcome remains available on return within the operation lifetime

#### Scenario: Worker restart or abandoned operation
- **WHEN** the worker restarts, the execution context is lost or an operation expires
- **THEN** surviving operation identity is reconciled without automatic replay, interrupted work requires explicit retry, and stale metadata/file references are released

### Requirement: Privileged acquisition protects file paths and credentials

The extension MUST accept privileged PDF operation messages only from its own verified save document bound to an existing operation. Extension ID alone SHALL NOT authorize content-script senders. Messages MUST NOT accept arbitrary fetch URLs or substitute caller-provided source identities. Full local paths and file URLs MUST NOT be sent to the API, analytics, logs, page URLs, or persistent storage. The bounded session metadata required to address the selected source SHALL remain restricted to trusted extension contexts. PDF binary data SHALL only be transmitted to the configured Slax upload endpoint during an explicit eligible save, with existing private-file access semantics unchanged.

#### Scenario: Website or content script attempts a forged operation
- **WHEN** an untrusted sender submits an operation ID, source URL, or tab ID to a privileged handler
- **THEN** the extension rejects it without reading a file, making a fetch, or exposing operation metadata

#### Scenario: Save page identity is invalid
- **WHEN** a different extension page, unbound save-frame identity, missing operation, or expired operation requests access
- **THEN** the request is rejected without privileged side effects

#### Scenario: Control from the toolbar
- **WHEN** the user checks progress, cancels, retries or opens a local result through the toolbar
- **THEN** only the verified popup can issue these toolbar commands for its current source and account
- **AND** a stale or copied operation identifier alone grants no access to the result, acquisition or controls

#### Scenario: Local-path privacy
- **WHEN** a local save succeeds or fails
- **THEN** outbound requests contain only the permitted basename and raw PDF bytes, and logs/analytics/page URLs contain no local URL, directory path, raw binary, session token, or source-site cookie

### Requirement: Feedback, cancellation, and retries remain visible and accessible

The toolbar popup and context-menu overlay SHALL provide localized preparing, permission, authentication, submitting, queued, saved, cancelled, and error states as applicable. Controls SHALL have accessible names and visible keyboard focus, status changes SHALL be announced, and layout SHALL remain usable with long filenames and narrow windows in the existing compact collection-feedback presentation documented in DESIGN.md. The context-menu overlay SHALL remain visible across focus changes. The toolbar popup SHALL follow normal browser dismissal behavior, offer an explicit Cancel action during active work and explain returning to the source after permission changes. Retry SHALL be explicit and revalidate source, permissions, session, and eligibility. Cancellation SHALL release local resources and abort outstanding work where possible without falsely promising rollback of a server-accepted save.

#### Scenario: User cancels during upload
- **WHEN** the user cancels an in-flight upload
- **THEN** the extension aborts the client operation where possible, releases retained bytes, and explains that an already accepted server save may still finish

#### Scenario: Network failure and retry
- **WHEN** an upload or URL request fails in transit and the user chooses retry
- **THEN** the extension revalidates the operation, starts at most one new request, and distinguishes an uncertain previous outcome from confirmed success

#### Scenario: Keyboard and localized feedback
- **WHEN** either feedback surface is operated by keyboard in either supported locale at a narrow window width
- **THEN** status and recovery controls remain readable, labelled, focus-visible, and usable without relying on hover or color alone

#### Scenario: One action starts saving
- **WHEN** a user explicitly selects Save in the toolbar popup or invokes the save context-menu action on an eligible PDF
- **THEN** the extension calls the existing backend save flow, reports progress and its actual result, and does not require another Save click or open a full-page save tab

#### Scenario: Settings illustration explains the required permission
- **WHEN** file URL access is disabled for a local source
- **THEN** the popup includes a code-drawn illustration of the Allow access to file URLs switch with a locale-appropriate label and descriptive accessible name, localized instructions to enable it, and an action opening this extension's details

#### Scenario: Permission guidance has a clear visual hierarchy
- **WHEN** the permission bubble appears in either supported locale
- **THEN** it shows one heading, concise numbered setup steps with the switch illustration under the step that uses it, a prominent settings button and a secondary retry action, with visible keyboard focus and guidance to return to the original PDF after enabling access

#### Scenario: Original PDF page hosts the collection feedback
- **WHEN** a new online or file-access-enabled local PDF save starts from the context menu on an injectable page
- **THEN** the existing injected source-page overlay reports progress and results, no separate tab or window is created, and inline success feedback closes after the normal two-second interval

#### Scenario: Overlay enters and leaves with the page-save motion
- **WHEN** the injected collection overlay opens or closes on a PDF page
- **THEN** it fades and slides in from above and out again over 250 milliseconds like the page-save popup, ignores pointer input while leaving, may be replaced by a new overlay during that exit, and is removed immediately when the user prefers reduced motion or the page is torn down

#### Scenario: Feedback text is readable
- **WHEN** any PDF save state is displayed
- **THEN** status and action text reach at least 4.5:1 contrast against their backgrounds, the toolbar keeps its 40 CSS pixel primary and Inbox buttons, the overlay retains its roughly 32 pixel controls and the page-save palette stays unchanged

#### Scenario: A website copies a visible operation ID
- **WHEN** a website embeds its own copy of the save document with that operation ID
- **THEN** the sibling frame cannot claim or submit because only the isolated source controller can confirm the actual collection iframe

### Requirement: Confirmed uploads retain success and metadata titles

The extension SHALL accept the existing numeric bookmark ID and nonempty bookmark UID as a confirmed local upload result. It SHALL NOT replace confirmed success with uncertain-request feedback solely because subsequent extension state synchronization fails. Local collection display SHALL prefer normalized XMP dc:title, then document-info Title, then a confident first-page heading resolved by the backend, then the filename without its PDF suffix. Filename upload metadata SHALL remain the original safe basename. The backend SHALL persist and return the metadata title before acknowledging a new local upload, with full text extraction remaining asynchronous and user aliases unchanged. Metadata failures SHALL fall back without blocking valid-file saving.

#### Scenario: Backend returns its numeric bookmark ID
- **WHEN** a local upload returns a positive numeric bookmark ID and nonempty bookmark UID
- **THEN** the initiating surface reports saved and offers the reader for that UID

#### Scenario: Synchronization fails after confirmed upload
- **WHEN** upload has been confirmed and the extension completion message fails
- **THEN** the operation retains the saved result without issuing another upload

#### Scenario: Metadata title differs from the filename
- **WHEN** a local PDF contains a nonempty normalized XMP or document-info title
- **THEN** collection displays that title, upload sends the original basename, and the saved list title is persisted before acknowledgement

#### Scenario: Metadata cannot be read
- **WHEN** a valid signature-bearing file has unavailable or empty title metadata and no confident first-page heading
- **THEN** collection and initial saved title fall back to the filename without its PDF suffix while file saving remains available

An explicit repeat upload of identical bytes also repairs a legacy filename-derived stored title when embedded metadata is available, without replacing the original file, resetting extraction state, or touching the user alias. No bulk backfill is performed.
