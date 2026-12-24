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

### Requirement: List only actionable import failures

The import-failure list SHALL return only distinct bookmarks with a failed import row for the signed-in account and requested task, a failed fetch status and a saved relation for that account. Filtering and deduplication SHALL precede pagination in ascending bookmark ID order.

#### Scenario: A retry succeeds

- **WHEN** a bookmark recovers while its import result still says failed
- **THEN** it is absent from subsequent lists both before and after cleanup

#### Scenario: Multiple tasks share a save

- **WHEN** clearing one task removes a save shared with another failed import
- **THEN** neither task lists it, even if another account still has a save
- **AND** the other task's historical import row is preserved

#### Scenario: Stale and duplicate rows precede eligible saves

- **WHEN** historical failures or repeated rows would otherwise fill a page
- **THEN** only distinct eligible saves consume page slots and later failures remain reachable
