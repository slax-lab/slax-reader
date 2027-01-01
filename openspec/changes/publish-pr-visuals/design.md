# Design

## Context

See [proposal](proposal.md), the format in `preview-pr-visuals` and the [trial record](../archive/2027-01-01-preview-pr-visuals/validation.md). New code; #984 is a reference for edge cases only.

## Decisions

### 1. Upload through the attachments endpoint directly

The command calls `POST uploads.github.com/user-attachments/assets?repository_id=<upstream id>` through `gh api`. The trial returned 201 for a maintainer with the upstream id. `gh pr edit --attach` is not used: it misplaces videos and writes the body itself. One adapter holds the endpoint, so a GitHub change breaks one place.

### 2. Push access first

Before any upload the command reads the author's permission on `slax-lab/slax-reader`. Without push access it stops. The trial showed that an outsider gets 404 with the upstream id, so trying would only fail later.

### 3. Body edit without clobbering

The command re-reads the body just before the edit and stops if it changed since the plan. It then sends one `PATCH` with the new body. A very short window between that read and the write remains; closing it would need a lock GitHub does not offer, and a concurrent edit in those seconds is rare. The read-back below catches a lost region.

### 4. Read back before success

After the edit the command re-reads the pull request and matches asset ids in the raw body and in the rendered HTML. Only the shapes seen in the trial count: `github.com/user-attachments/assets/<id>` in the body and `private-user-images.githubusercontent.com/<user id>/<n>-<id>.<ext>` in `<img>` or `<video>`. It then fetches each asset without credentials and follows one redirect to `github-production-user-asset-6210df.s3.amazonaws.com` only. It checks the status, the content type and the SHA-256 of the bytes against the local file. The trial saw a 404 for about 20 s after upload, so the probe retries for up to about 60 s before it reports failure.

### 5. Safe retries

Upload results are saved locally outside Git, keyed by head, repository and file hash, so a rerun reuses them. An asset that failed read-back is uploaded again; every reused asset is read back again. A failure reports the group and role and says not to request review.

### 6. Edge cases taken from #984

Tests cover: an external image whose URL contains an attachment id does not count as rendered; one failing asset used by several groups marks every group; a cached upload that failed read-back is uploaded again; signed URLs and tokens never appear in output.
