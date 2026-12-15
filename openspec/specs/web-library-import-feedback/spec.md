# web-library-import-feedback Specification

## Purpose
Tell Web library users whether an import is still finalizing or finished and why an unsupported file was rejected.

## Requirements

### Requirement: Distinguish processed rows from a completed import

The Web experience SHALL use a finalizing label when all rows are accounted for and the task is active. Only a confirmed terminal status may indicate completion.

#### Scenario: All rows accounted for

- **WHEN** the active task reports one processed row out of one
- **THEN** the reader sees finalizing and the counts, without a claim that the task has completed

#### Scenario: Last fraction

- **WHEN** an active task has 199 of 200 rows processed
- **THEN** the progress display still distinguishes it from a fully processed batch

#### Scenario: Terminal update

- **WHEN** a later refresh or reopened modal receives complete or failed status
- **THEN** the matching terminal state replaces finalizing and retains the reported counts

### Requirement: Explain an unsupported import file type

The Web experience SHALL name the unsupported format and list the selected importer's accepted types. Keep the file picker available for immediate correction.

#### Scenario: Wrong extension

- **WHEN** a reader selects notes.txt for Pinboard
- **THEN** the page names the unsupported type, lists JSON, HTML/HTM and XML, and can reopen the picker

#### Scenario: Corrected selection

- **WHEN** a supported valid export is chosen immediately afterward
- **THEN** the format error clears and the preview opens

#### Scenario: Cancelled selection

- **WHEN** the picker is closed without choosing a file
- **THEN** no format or missing-file error is added
