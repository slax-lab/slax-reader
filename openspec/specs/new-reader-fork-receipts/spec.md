# new-reader-fork-receipts Specification

## Purpose
Help new readers find a successfully saved personal copy again from their email.

## Requirements

### Requirement: First-day receipts follow successful personal copies

The system SHALL send one confirmation per qualifying successful save of a source article through the public reader action by an account aged less than 24 hours at authenticated admission. Eligibility SHALL use the stored registration time and server time. Delivery SHALL follow successful publication to the acting account and use the first deliverable identity from verified bound email, Google, and Apple in that order. A synthetic Apple address SHALL be ineligible.

#### Scenario: Three articles saved during the first day

- **WHEN** an eligible account successfully saves three different shared articles
- **THEN** each article gets its own receipt, including when the reader closes the page before publication

#### Scenario: Admission crosses the boundary during copying

- **WHEN** admission occurs just before the account reaches 24 hours and publication occurs afterward
- **THEN** the article is eligible
- **WHEN** admission occurs at or after exactly 24 hours
- **THEN** no receipt is sent

#### Scenario: Retries and updates

- **WHEN** a request is repeated, a workflow replays, or an already-saved article is viewed
- **THEN** the same save schedules at most one receipt
- **WHEN** a previous attempt failed and a qualifying retry first succeeds, including reuse of an existing personal bookmark
- **THEN** the successful save is eligible
- **WHEN** the reader later makes another explicit save that newly publishes the copy within the eligibility window
- **THEN** that save can schedule its own receipt

#### Scenario: Other operations

- **WHEN** publication has not succeeded, the article is the viewer's own, the account has no deliverable address, or the save originated from an ordinary add or import
- **THEN** the operation produces no receipt

#### Scenario: Reader closes the account

- **WHEN** a reader's account is marked deleted
- **THEN** the background sender skips the receipt

### Requirement: Localized receipt and scheduled-mail feedback

The receipt SHALL confirm Fork success in the recipient's supported language, identify the saved article when a title is available, and provide a plainly labeled link to https://r.slax.com/. The public reader SHALL show the email message after successful publication when admission scheduled a receipt, using the current account’s cached profile email or generic wording. A mail failure SHALL preserve the successful copy.

#### Scenario: Titled or untitled receipt

- **WHEN** the recipient opens the confirmation
- **THEN** they can identify the completed save and navigate to Slax Reader using the link
- **WHEN** the article has no usable title
- **THEN** the message refers naturally to the article without empty quotation marks

#### Scenario: Scheduled mail and incomplete profile cache

- **WHEN** the save succeeds and admission included the receipt marker
- **THEN** the reader shows the localized email message with the existing cached account email if usable, or generic wording otherwise
- **WHEN** admission omits the marker
- **THEN** the reader shows only the saved feedback
- **WHEN** a provider fails after a save succeeds
- **THEN** the article remains saved and the UI does not poll for delivery status
