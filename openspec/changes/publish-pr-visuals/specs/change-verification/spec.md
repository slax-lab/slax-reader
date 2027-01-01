# Spec Delta

## MODIFIED Requirements

### Requirement: Media evidence stays out of git history

Screenshots and recordings produced as verification evidence SHALL be uploaded as GitHub pull request attachments and MUST NOT be committed to the git repository. An author who can push to the repository SHALL publish key visuals with `pnpm pr:visuals`. An author without push access SHALL state in Key visuals that fork publishing is not supported yet. The text record (`validation.md` and the Test plan) MUST stand alone: it stays complete and reviewable without the media, because the automated review evaluates text only and the record outlives the attachment links.

#### Scenario: UI verification attaches media without committing it

- **WHEN** a change includes UI verification with screenshots or recordings
- **THEN** the media appears as GitHub attachment links in the pull request body and no media files appear in the diff

#### Scenario: Text record survives dead links

- **WHEN** an attachment link in an old pull request becomes unavailable
- **THEN** `validation.md` and the Test plan still describe what was verified and what the result was

### Requirement: Key visuals can be previewed with the project command

`pnpm pr:visuals` SHALL read a local manifest of one to three key visual groups, or more when the manifest states why the change spans more independent surfaces, validate every file, and print the managed Key visuals region it would write to the named pull request. Without `--publish` the command MUST NOT upload a file or edit the pull request. The region format SHALL be defined once and shared by every tool that writes or reads it.

#### Scenario: Preview makes no writes

- **WHEN** the author runs the command with a valid manifest and without `--publish`
- **THEN** it prints the planned region and which groups it would create or replace, and it makes no upload and no edit

#### Scenario: Invalid input is refused before any read

- **WHEN** the manifest names a missing, oversized or unsupported file, a path outside its directory, the same file as before and after, or a group without its required roles, or has more than three groups without a stated reason
- **THEN** the command lists every problem and stops before reading the pull request

#### Scenario: Ambiguous region is refused

- **WHEN** the pull request body has no Key visuals heading, or has a repeated, unpaired or misplaced region marker
- **THEN** the command stops and says what to fix

#### Scenario: Publishing is not available yet

- **WHEN** the author passes `--publish`
- **THEN** the command no longer refuses: it publishes as "Key visuals are published and read back before review" requires, and without `--publish` it still makes no write

## ADDED Requirements

### Requirement: Key visuals are published and read back before review

With `--publish`, `pnpm pr:visuals` SHALL upload the files, replace only the managed Key visuals region, and report success only after the pull request renders every group and every asset loads for an anonymous reader. It MUST NOT request review or mark the pull request ready.

#### Scenario: Only the managed region changes

- **WHEN** the command publishes to a pull request whose body has other sections
- **THEN** every byte outside the region is unchanged, images and a recording render inside the region, and the report names groups it added, replaced or removed

#### Scenario: Body changed during publishing

- **WHEN** the body changed between planning and the edit
- **THEN** the command stops before editing and asks the author to rerun

#### Scenario: Read-back fails

- **WHEN** an asset does not render, or does not load for an anonymous reader after bounded retries
- **THEN** the command reports failure with every affected group and role, and says not to request review

#### Scenario: Rerun reuses uploads

- **WHEN** the author reruns the command with the same files for the same head
- **THEN** earlier uploads that did not fail read-back are reused, read back again, and not uploaded twice

#### Scenario: Author without push access

- **WHEN** the author cannot push to the upstream repository
- **THEN** the command stops before any upload and says fork publishing is not supported yet