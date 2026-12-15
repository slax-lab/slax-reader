## ADDED Requirements

### Requirement: Historical recovery failures warn without blocking a release

Historical discovery/recovery failures SHALL NOT block publication of an otherwise valid current build. This includes unavailable or incomplete history listings, inaccessible snapshots/indexes, unsupported legacy inventory extraction, missing resources, HTML in place of executable content, and invalid historical digests or identities. Invalid candidates SHALL NOT be shipped. CI SHALL emit warning annotations and a release summary describing known gaps or unknown coverage, with affected historical runtime/resource and safe reason when known. Warnings alone SHALL NOT fail the release or require a manual override.

#### Scenario: A historical resource cannot be recovered
- **WHEN** a historical JS or WASM file within the target window is unavailable or invalid and current resources pass validation
- **THEN** the file is skipped with a warning and publication proceeds
- **AND** the release summary identifies the affected coverage without claiming complete retention

#### Scenario: All historical discovery is unavailable
- **WHEN** history listing or access fails so no historical set can be established, while existing release prerequisites and current resource validation pass
- **THEN** publication proceeds with the valid current resources
- **AND** CI reports unknown historical coverage rather than a verified empty history

#### Scenario: Legacy inventory extraction is unsupported
- **WHEN** an old runtime has no generated index and its exact original dependencies cannot be established by supported extraction or an available original artifact
- **THEN** CI records the recovery gap and continues publication of a valid current build
- **AND** waiting for that artifact is not a release prerequisite

#### Scenario: A release with historical warnings is published
- **WHEN** a release is published with historical warnings and Pages confirms the deployment
- **THEN** the job succeeds without a cache purge step
- **AND** future retention still accounts for the published runtime

#### Scenario: An older application is republished as a rollback
- **WHEN** an authorized rollback uses the normal retention-aware publication procedure
- **THEN** the rollback build's own resource defects block publication
- **AND** verified historical dependencies are merged while historical gaps warn and continue under the same policy

## REMOVED Requirements

### Requirement: Historical recovery failures warn without blocking publication

**Reason**: Its "Deployment succeeds but purge fails" scenario describes a purge step the release no longer has. The rest of the requirement is unchanged and re-added as "Historical recovery failures warn without blocking a release".
**Migration**: None.
