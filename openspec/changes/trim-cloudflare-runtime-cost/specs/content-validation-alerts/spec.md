## ADDED Requirements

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
