# Proposal

## Why

`preview-pr-visuals` adds the Key visuals region format and a preview. Authors still publish with `gh pr edit --attach`, which misplaces videos and edits the whole body ([trial record](../archive/2027-01-01-preview-pr-visuals/validation.md) section 1.6). This change makes the command publish.

## What Changes

- `pnpm pr:visuals --publish` uploads each file, replaces only the managed region, re-reads the pull request, and checks that every group renders and every asset loads for an anonymous reader. It never requests review or marks the pull request ready.
- It applies to authors who can push to `slax-lab/slax-reader`. An author without push access gets a refusal that names the reason. Fork publishing is a later change.
- The PR template, `docs/DEFINITION-OF-DONE.md`, `docs/LOCAL-SETUP.md` and the verification spec name `pnpm pr:visuals` for authors with push access. A fork author states in Key visuals that fork publishing is not supported yet; the text record rules do not change.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `change-verification`: authors with push access publish key visuals with the project command, and the command reads them back before it reports success.

## Sequencing

Both changes modify `change-verification`. This change merges only after `preview-pr-visuals` is merged and archived; its delta is rebased on the archived spec before review.

## Non-goals

No check, waiver, readiness label, fork upload or workflow. No change to what evidence is required.

## Impact

Publisher modules and tests under `tooling/`, the PR template and two docs. The command depends on `uploads.github.com/user-attachments/assets`, which `gh --attach` also uses but the GitHub REST description does not list. It writes only to the pull request the author names.
