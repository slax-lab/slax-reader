# Spec Delta

## MODIFIED Requirements

### Requirement: GitHub receives the validated archive from the merged source

Publication SHALL occur only after the exact ZIP has passed archive, manifest, profile and checksum validation. Each Release SHALL provide the installable extension ZIP and SHA256SUMS, and its tag SHALL resolve to the validated merged commit. GitHub publication SHALL use the GitHub workflow token. The only permitted browser-store write SHALL be the separate Chrome Web Store draft upload defined below, after successful stable GitHub publication. The release system MUST NOT publish to npm or distribute a store update to users. Extension Releases MUST NOT replace the monorepo's global Latest selection.

#### Scenario: Validated archive is published
- **WHEN** an eligible channel build completes package validation
- **THEN** its exact ZIP and checksum are attached to the matching source tag's GitHub Release

#### Scenario: Package validation fails
- **WHEN** the archive is corrupt or its manifest, profile or checksum differs from the expected release
- **THEN** publication stops before creating or modifying distribution outputs

## ADDED Requirements

### Requirement: Stable releases provide copyable extension change notes

Each new stable extension GitHub Release and its Actions summary SHALL contain the same copyable versioned list of extension changes, available independently of store upload. The comparison SHALL use the highest lower stable `ext-v` version in the merged revision's ancestry, excluding preview tags, other products, the current tag and unrelated histories. Notes MUST exclude unrelated application changes and promotion summaries. Retries MUST preserve existing Release descriptions, including manual edits.

#### Scenario: A promotion includes multiple applications and preview releases
- **WHEN** `ext-v1.17.11` follows stable `ext-v1.17.9` with intervening preview tags, extension fixes and Web-only work
- **THEN** the Release and run summary identify the stable comparison and include the extension fixes without the Web-only work or promotion title

#### Scenario: Only the extension version changes
- **WHEN** the only net extension change is a version increase
- **THEN** the notes identify the version update without claiming a feature or bug fix

#### Scenario: No stable predecessor exists
- **WHEN** complete history contains no eligible prior stable tag
- **THEN** the notes identify the first stable release without using a repository-wide comparison

#### Scenario: A release is resumed
- **WHEN** a maintainer has edited the GitHub Release body and a job is rerun
- **THEN** the existing body remains intact and the original comparison does not use the current release as its baseline

### Requirement: An explicit connection check can read production status without a release

The store check SHALL require a verified merged main push in the canonical repository, first attempt, explicit check enablement and explicitly disabled uploads. It SHALL use only read-only authorization for a single status request on the production item and report only validated item identity, version and submission status or a sanitized error. It MUST NOT require a version increase, access a ZIP, change release eligibility, or write to the store. An ambiguous or conflicting mode MUST NOT authorize a store write.

#### Scenario: A main merge keeps the same version
- **WHEN** the operator selects only the connection check and an eligible merged main push keeps the extension version
- **THEN** the first attempt reads status once without packaging, publishing or uploading

#### Scenario: A release is eligible during a check
- **WHEN** a qualifying main merge also increases the version in check mode
- **THEN** the GitHub release proceeds independently and no store write occurs

#### Scenario: Conflicting switches, reruns or untrusted events
- **WHEN** both modes are enabled, a run is retried, or the check lacks verified main merge provenance
- **THEN** neither store authentication nor a store request occurs

#### Scenario: Connection cannot be confirmed
- **WHEN** authorization, item identity or status validation fails
- **THEN** the check fails without exposing raw responses or credentials and without falling back to upload

### Requirement: Only the stable production package can become a Chrome Web Store draft

When enabled, the release system SHALL automatically upload the validated ZIP from a successfully published, eligible `main` release to the existing production item `gdnhaajlomjkhahnmiijphnodkcfikfd` after the store safety checks pass. The ZIP SHALL be byte-identical to the GitHub asset. Store write authorization MUST be confined to the production upload job; read-only check authorization SHALL be isolated. Credentials MUST NOT appear in builds, logs, summaries or assets. Automation MUST NOT change store listing text, submit for review, publish immediately or later, cancel a submission, or change rollout settings.

#### Scenario: A new production version is ready
- **WHEN** the merged `main` version increases, the stable Release is complete, upload is enabled and the store is ready for the update
- **THEN** the production item receives the same ZIP once as a draft and the summary directs the maintainer to check the package, copy the notes and submit manually
- **AND** the live version and store listing remain unchanged

#### Scenario: A release does not qualify for store access
- **WHEN** a build is for `dev` or `beta`, release detection skips, GitHub publication fails, or store upload is disabled
- **THEN** the draft job makes no store authorization or API request and the usual GitHub release behavior for that channel is retained; only the separately authorized read-only check may read status

#### Scenario: The package or release cannot be verified
- **WHEN** the source tag, assets, checksum, production ID, profile or version do not match the validated build
- **THEN** the store job stops before uploading and reports the mismatch without replacing any asset

### Requirement: Draft outcomes and retries protect manual release decisions

The release system SHALL distinguish draft upload, pending processing, failure, and an uncertain result from review or publication. It MUST NOT automatically retry a potentially successful write or replace a known outstanding draft. It SHALL stop on conflicting, stale or unverifiable release state, report a safe recovery action, and preserve GitHub publication if the store step fails.

#### Scenario: The store processes an upload asynchronously
- **WHEN** the store accepts the ZIP for processing
- **THEN** the workflow checks status for a bounded time without another upload and reports success only after the store confirms completion for that item
- **AND** the summary distinguishes a confirmed upload from independent verification of the draft version

#### Scenario: The previous release has not cleared the store
- **WHEN** the previous stable GitHub version is newer than the published store version, or another upload, review or staged submission is outstanding
- **THEN** no package is sent and the maintainer is directed to reconcile the earlier release in the Developer Dashboard

#### Scenario: The version is already submitted, published or superseded
- **WHEN** an equal or newer version is submitted or published, or a newer production version has already reached `main`
- **THEN** the release does not upload or modify the store item and the summary explains why

#### Scenario: A response is lost or a job is rerun
- **WHEN** an upload times out, its outcome cannot be established, or the workflow is rerun after a possible upload
- **THEN** no further automatic upload is attempted for that run, and the summary identifies the version, GitHub Release and manual dashboard check needed before recovery

#### Scenario: Store configuration, authorization or upload fails
- **WHEN** enabled store access is misconfigured, authorization fails or the store rejects the upload
- **THEN** the store job reports a sanitized failure with a recovery step while the GitHub Release, notes and checksums remain available
