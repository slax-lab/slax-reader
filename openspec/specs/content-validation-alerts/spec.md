# content-validation-alerts Specification

## Purpose
Report Content Validation outcomes to the operations group with a concise card that keeps the signals operators act on.

## Requirements

### Requirement: Concise validation result card

The Content Validation result card SHALL contain the bookmark title, URL, AI issue type, AI description, a one-line parse quality summary, and the screenshot preview link. It SHALL NOT include the AI confidence or the AI evidence list.

#### Scenario: Validation completes without issues

- **WHEN** AI validation completes and reports issue type `none`
- **THEN** the card contains the title, URL, `none`, the AI description, the one-line parse quality summary, and the screenshot preview link

#### Scenario: Validation finds an issue

- **WHEN** AI validation reports an issue with high confidence
- **THEN** the card contains the same fields and reports the issue type and AI description

### Requirement: One-line parse quality summary

The parse quality summary SHALL show the overall completeness percentage and, when a parser was selected, the parser name in the format `综合完整度 <percent>% （来自<parser>）`. When no score is available, the card SHALL keep the existing unavailable-score explanation instead.

#### Scenario: Scored parse quality

- **WHEN** the quality review has a score and a selected parser
- **THEN** the summary shows `综合完整度 <percent>% （来自<parser>）`

#### Scenario: Score unavailable

- **WHEN** the quality review has no comparable source HTML or no score
- **THEN** the summary shows the existing unavailable-score explanation

### Requirement: Publisher exemption from capture quality validation

Reader SHALL skip post-capture content quality validation for a save by an account whose user ID exactly matches a trimmed entry in the configured publisher allowlist.

#### Scenario: Publisher saves an otherwise eligible article

- **WHEN** an allowlisted account saves an article that would normally trigger quality validation
- **THEN** the capture proceeds without scheduling a quality check, generating its screenshot, or sending its validation result card

#### Scenario: Other account saves an otherwise eligible article

- **WHEN** the saving account has no matching allowlist entry, including when the allowlist is empty
- **THEN** Reader schedules the usual quality validation for that save

### Requirement: Validation screenshots are short-lived artifacts

Each Content Validation screenshot SHALL be stored as a JPEG under the `screenshot/` prefix of the content bucket, in a key derived only from the validated content key, for every content key family the capture flow produces. A screenshot MUST NOT be stored beside article content or under any other content prefix. The bucket SHALL expire objects under `screenshot/` three days after creation, so the card's screenshot preview link stays valid for at least three days and then stops resolving. A repeated validation of the same content key SHALL overwrite the same screenshot key.

#### Scenario: A regular capture is validated
- **WHEN** Content Validation screenshots content stored at `html/body/<uuid>.html`
- **THEN** the screenshot is stored at `screenshot/body/<uuid>.jpg` and the card links to that key

#### Scenario: A legacy parse key is validated
- **WHEN** Content Validation screenshots content stored at `html/parse/<name>.html`
- **THEN** the screenshot is stored at `screenshot/parse/<name>.jpg`

#### Scenario: A screenshot ages out
- **WHEN** more than three days pass after a screenshot is stored
- **THEN** the bucket removes it and the preview link no longer resolves, while the article content is unaffected

#### Scenario: Screenshot rendering times out after storing
- **WHEN** the screenshot request fails after the JPEG was stored
- **THEN** validation finds the stored screenshot at its derived key and continues with it
