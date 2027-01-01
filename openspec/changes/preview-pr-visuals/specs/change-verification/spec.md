# Spec Delta

## ADDED Requirements

### Requirement: Key visuals can be previewed with the project command

`pnpm pr:visuals` SHALL read a local manifest of one to three key visual groups, or more when the manifest states why the change spans more independent surfaces, validate every file, and print the managed Key visuals region it would write to the named pull request. The preview MUST NOT upload a file or edit the pull request. The region format SHALL be defined once and shared by every tool that writes or reads it.

#### Scenario: Preview makes no writes

- **WHEN** the author runs the command with a valid manifest
- **THEN** it prints the planned region and which groups it would create or replace, and it makes no upload and no edit

#### Scenario: Invalid input is refused before any read

- **WHEN** the manifest names a missing, oversized or unsupported file, a path outside its directory, the same file as before and after, or a group without its required roles, or has more than three groups without a stated reason
- **THEN** the command lists every problem and stops before reading the pull request

#### Scenario: Ambiguous region is refused

- **WHEN** the pull request body has no Key visuals heading, or has a repeated, unpaired or misplaced region marker
- **THEN** the command stops and says what to fix

#### Scenario: Publishing is not available yet

- **WHEN** the author passes `--publish`
- **THEN** the command refuses and makes no write
