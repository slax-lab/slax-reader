# Proposal

## Why

Reviewers often meet a UI pull request without its key visuals. [PR #937](https://github.com/slax-lab/slax-reader/pull/937), [#898](https://github.com/slax-lab/slax-reader/pull/898) and [#833](https://github.com/slax-lab/slax-reader/pull/833) described their groups in text only, and [#934](https://github.com/slax-lab/slax-reader/pull/934) pasted images by hand, so nothing ties an image to its group, role or head commit.

Authors today publish with `gh pr edit --attach`. A sandbox trial ([validation.md](validation.md) section 1.6) shows that it leaves a video reference inside Key visuals as a local path and appends the video at the end of the body, and that it writes the whole body itself. A project command that owns one managed region of Key visuals fixes both, and gives a later `PR visual evidence` check one format to read.

This is the first of two changes. It adds the format and a preview that never writes. The second change, `publish-pr-visuals`, adds upload, the body edit and read-back. Splitting keeps each pull request near 500 lines and ships the part with no side effects first.

## What Changes

- Add `pnpm pr:visuals --pr <n> --manifest <file>`. It reads a local manifest of one to three groups (kinds `changed`, `added`, `removed`, `motion`) with captions and files, validates every file, reads the pull request, and prints the Key visuals region it would write.
- It makes no upload and no edit. `--publish` is refused with a message that publishing is not available yet.
- Define the managed region and group marker format in one module that the publisher and the later check both import.
- Record the GitHub behavior trial that the rebuild depends on in [validation.md](validation.md).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `change-verification`: add the Key visuals region format and a preview command that checks a manifest without writing.

## Non-goals

No upload, no body edit, no read-back (change `publish-pr-visuals`). No check, waiver, readiness label, fork upload or workflow. No change to the PR template or `docs/DEFINITION-OF-DONE.md` yet: authors keep using `gh --attach` until publishing ships. No change to what evidence is required.

## Impact

New `tooling/pr-visuals*.mjs` modules and tests and a root `pr:visuals` script. The command reads the pull request through the author's own `gh` session. It is new code. The [#984](https://github.com/slax-lab/slax-reader/pull/984) branch is a reference for edge cases only.
