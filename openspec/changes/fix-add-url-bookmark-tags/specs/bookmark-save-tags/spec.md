# Spec Delta

## Purpose

Persist caller-supplied tags when a bookmark is saved through `POST /v1/bookmark/add_url`, for both a newly created bookmark and an existing Reader bookmark link, so tags echoed in the response are actually stored and readable from bookmark metadata.

## ADDED Requirements

### Requirement: add_url persists caller-supplied tags

When a bookmark is saved through `POST /v1/bookmark/add_url` with a non-empty `tags` list, the server SHALL attach those tags to the saved bookmark as user tags (`source = 'user'`). Tag names SHALL be normalized (trimmed, inner whitespace collapsed, full-width ASCII folded), empty entries dropped and duplicates removed. New tag words SHALL be created in the user's vocabulary with source `mine`; hidden words SHALL be revived. `last_used_at` SHALL be touched for the attached tags. When `tags` is empty or absent, no tag writes SHALL occur. If writing tags fails, the failure SHALL be logged and the bookmark save SHALL still succeed. Batch imports (`addUrlBookmarkItem`) SHALL keep creating new words with source `auto`.

#### Scenario: Save a new URL with tags
- **WHEN** a client saves a new URL with `tags: ["穿搭", "clitest"]`
- **THEN** the bookmark is created and both tags are attached with `source = 'user'`
- **AND** bookmark metadata returns `tags` containing both names

#### Scenario: Save an existing Reader bookmark link with tags
- **WHEN** a client saves `https://r.slax.com/b/<uuid>` with tags
- **THEN** the tags are attached to the resolved bookmark for `created`, `updated` and `already_saved` fork results, including the callback `fork` path

#### Scenario: Empty or missing tags
- **WHEN** the request omits `tags` or sends an empty array
- **THEN** no tag rows are written and the save behaves as before

#### Scenario: Tag write failure
- **WHEN** writing tags throws an error
- **THEN** the error is logged and the bookmark save still succeeds without attached tags
