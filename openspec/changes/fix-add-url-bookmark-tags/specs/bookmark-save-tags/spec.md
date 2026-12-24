# Spec Delta

## Purpose

Persist caller-supplied tags when a bookmark is saved through `POST /v1/bookmark/add_url`, for both a newly created bookmark and an existing Reader bookmark link, so tags echoed in the response are actually stored and readable from bookmark metadata.

## ADDED Requirements

### Requirement: add_url persists caller-supplied tags

When a bookmark is saved through `POST /v1/bookmark/add_url` or `POST /v1/bookmark/add` with a non-empty tag list, the server SHALL attach those tags to the saved bookmark as user tags (`source = 'user'`), including Reader bookmark links. Tag names SHALL be normalized (trimmed, inner whitespace collapsed, full-width ASCII folded), empty entries dropped and duplicates removed on every save path, including batch imports. New tag words SHALL be created in the user's vocabulary with source `mine` when the caller supplied tags explicitly, and with source `auto` for batch imports. Hidden words SHALL be revived. `last_used_at` SHALL be touched for the attached tags. When tags are empty or absent, no tag writes SHALL occur. Non-string tag entries SHALL be dropped and logged with counts only, without logging raw values. If writing tags fails, the failure SHALL be logged and the bookmark save SHALL still succeed.

#### Scenario: Save a new URL with tags
- **WHEN** a client saves a new URL with `tags: ["穿搭", "clitest"]`
- **THEN** the bookmark is created and both tags are attached with `source = 'user'`
- **AND** bookmark metadata returns `tags` containing both names

#### Scenario: Save an existing Reader bookmark link with tags
- **WHEN** a client saves `https://r.slax.com/b/<uuid>` with tags
- **THEN** the tags are attached to the resolved bookmark for `created`, `updated` and `already_saved` fork results, including the callback `fork` path

#### Scenario: Save a bookmark through the add path
- **WHEN** a client saves content through `POST /v1/bookmark/add` with `tag: ["  标签 ", "标签"]`
- **THEN** the single normalized tag is attached with `source = 'user'`

#### Scenario: Batch imports normalize tag names too
- **WHEN** a batch import supplies duplicate, padded or full-width tag names
- **THEN** names are normalized and deduped before being written
- **AND** newly created vocabulary words keep source `auto`

#### Scenario: Empty or missing tags
- **WHEN** the request omits tags or sends an empty array
- **THEN** no tag rows are written and the save behaves as before

#### Scenario: Invalid tag entries
- **WHEN** the tag list contains non-strings or names that normalize to empty
- **THEN** those entries are dropped and logged with counts only
- **AND** valid tags are still attached

#### Scenario: Tag write failure
- **WHEN** writing tags throws an error
- **THEN** the error is logged and the bookmark save still succeeds without attached tags
