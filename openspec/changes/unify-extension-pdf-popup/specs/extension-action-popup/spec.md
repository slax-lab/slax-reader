# Spec Delta

## ADDED Requirements

### Requirement: PDF saves stay in the toolbar action card

The Extension SHALL present online and local PDF saves in the existing native toolbar popup, including when opened with Alt+Y. The primary action SHALL reflect the current document and account. Inbox and eligible reminders SHALL remain available. Dismissing the popup SHALL leave the operation running.

#### Scenario: Start a toolbar PDF save

- **WHEN** a signed-in user opens the popup on an unsaved PDF
- **THEN** opening alone performs no file read, upload or URL submission
- **AND** choosing Save once keeps the popup open with the same disabled saving button, beam, dots and reduced-motion behavior as webpage saves
- **AND** the document receives no visible overlay or focus change from the save

#### Scenario: Online submission is queued

- **WHEN** the service accepts the original PDF URL and no readable bookmark is available
- **THEN** the card shows a disabled Submitted status and offers Inbox without a speculative reader link
- **AND** a matching readable bookmark enables View details for its reader
- **AND** a confirmed processing failure enables explicit retry

#### Scenario: Local upload succeeds

- **WHEN** a local upload returns a valid bookmark ID and UID
- **THEN** the card acknowledges Saved and enables View details for the returned UID without waiting for text extraction
- **AND** reopening on the same document and account while the session receipt is valid offers that reader without reading or uploading the file again

#### Scenario: Reopen during or after a save

- **WHEN** the user dismisses and reopens the popup on the same document and account during a valid operation
- **THEN** the popup restores progress, the latest result or recovery instructions without a provisional Save action or another request to save
- **AND** it follows later progress without requiring another open
- **AND** an unrelated tab, replacement document or different account cannot inherit that operation's progress, error or local reader link

#### Scenario: Permission or eligibility prevents collection

- **WHEN** a toolbar save lacks file access or PDF eligibility
- **THEN** the popup presents the applicable file access guide or Labs explanation with a settings action and explicit retry
- **AND** if eligibility cannot be determined the user can retry the check without uploading
- **AND** opening settings does not authorize a later automatic submission

#### Scenario: A failure occurs while the popup is closed

- **WHEN** a PDF save fails while the popup is closed and the user returns to that operation
- **THEN** the card presents localized recovery for the failure and an explicit retry when applicable
- **AND** a request with an uncertain outcome offers Inbox to check before retrying
- **AND** the popup never opens itself to show progress or results
