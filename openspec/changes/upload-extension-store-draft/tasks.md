# Tasks

## 1. Stable extension notes

- [x] 1.1 Select the previous stable extension tag and render versioned, copyable notes from extension changes. Use Git fixtures to verify numeric ordering, ancestry, preview and current tag exclusion, mixed commits, first release, version-only changes, unsafe text and incomplete history.
- [x] 1.2 Bind the notes and comparison to the build artifact outside the ZIP. Verify that mismatched notes, baseline or source stop new publication, and that the original ZIP and checksum remain the only release assets.
- [x] 1.3 Write identical notes to new stable GitHub Release bodies and the Actions publication summary. Test that preview behavior, manually edited bodies, tag identity and global Latest selection survive retries.

## 2. Production draft upload

- [x] 2.1 Verify the original build against the production profile, current main version, exact tag and remote Release assets. Test that a wrong ID, moved tag, duplicate or missing asset, changed bytes or superseded version prevents upload, while unrelated later merges do not.
- [x] 2.2 Implement the store status check for the production item. Use recorded synthetic responses to prove that an outstanding prior release, active processing, pending review, staged submission, equal or newer version, and unknown state all stop the write.
- [x] 2.3 Upload the verified ZIP once and bound asynchronous status polling. Test immediate success, delayed completion, stale or missing status, rejection, mismatched identity and lost responses. Assert exact request bytes and that the client never calls a listing, submission, publication or cancellation endpoint.
- [x] 2.4 Report the result and manual next step in the run summary. Verify that reruns cannot repeat an upload, uncertain outcomes direct the maintainer to the dashboard, and neither output nor errors expose tokens or raw responses.

## 3. Workflow and operator setup

- [x] 3.1 Add the disabled-by-default draft job after successful build and GitHub publication. Test canonical repository, main push, first-attempt write, immutable artifact selection and dependency gates, including zero store access for skipped, failed, disabled and preview runs.
- [x] 3.2 Configure short-lived Google authentication only in the protected store job. Update the workflow tests to verify minimal job permissions, isolated configuration, pinned authentication action, no credential file and no dependency installation in that job. Test missing configuration and authentication failures without affecting published assets.
- [x] 3.3 Include new tooling and tests in the existing tooling CI scope. Confirm that changed release files select the suite and that `pnpm test:extension-tooling` executes the new tests.
- [x] 3.4 Update `docs/extension/RELEASE.md` with the switch, trust restrictions, service-account setup, ZIP eligibility, single-uploader rule, prior-version check, notes location, manual submission and recovery. Walk through activation, a skipped version, an uncertain upload and disabling the job using the guide.

## 4. Integration verification

- [x] 4.1 Exercise the release commands with a real locally built production-profile ZIP, synthetic public configuration and local GitHub and Chrome API stand-ins. Record the matching digests, copyable notes, draft-only request sequence and failure recovery in `validation.md`. Identify every substitute and any unverified live behavior; do not upload to the real store during local verification.
- [x] 4.2 Run `pnpm test:extension-tooling` and `openspec validate --all --strict`, record results and remaining gaps, and complete the Bugs, Security and Compliance review in `REVIEW.md` before delivery. Verify that no Important findings remain unresolved.

## 5. Read-only connection check

- [x] 5.1 Add mutually exclusive store modes and verify merged main provenance without requiring a version increase. Test branch, event, attempt, conflict and skipped-release gates.
- [x] 5.2 Isolate read-only federation and status reporting. Test one GET, no artifact access or writes, validated results and sanitized failures.
- [x] 5.3 Document operator steps, exercise the command with synthetic responses, rerun checks and record the remaining protected main validation in validation.md.
