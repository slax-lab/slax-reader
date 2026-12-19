## ADDED Requirements

### Requirement: Preserve successful saves when clearing import failures

Clearing entries from the import-failure list SHALL remove only bookmarks that still have a failed import result for the current account and task and are still in a failed fetch state.

#### Scenario: Clear a mixed import task

- **WHEN** the reader clears all failures from a task with successful and failed saves
- **THEN** only the failed bookmarks are removed from the library and search

#### Scenario: A retry has recovered a bookmark

- **WHEN** a bookmark from the failure list succeeds before cleanup
- **THEN** the bookmark remains in the library and search

#### Scenario: A submitted bookmark is outside the failed list

- **WHEN** a selected deletion includes a bookmark outside the current account and task's failed rows
- **THEN** the selection is rejected
