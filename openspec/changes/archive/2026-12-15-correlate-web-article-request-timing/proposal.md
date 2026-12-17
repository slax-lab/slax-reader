# Correlate Web article request timing

## Why

Three production mobile article requests spent 1.55–2.13 seconds waiting on the origin in Cloudflare traces. PR #696 records Edge and Core metadata timings, but Web starts the internal metadata request without the document Ray ID, so those timings cannot explain an individual slow article visit.

## What Changes

- Carry the Cloudflare document Ray ID into the existing metadata service binding on both anonymous HTML cache validation and initial server-side article rendering.
- Emit one bounded server-side timing summary per eligible article document. Record the Web time before response handling, the cache path, and the measured cache, metadata and body-read phases.
- Preserve the original document Ray ID through Edge and Core, reusing the `content.timing` logs from #696. Verify the complete chain against production HTTP logs and a slow public article request after authorized deployment.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `content-request-diagnostics` — Extend the metadata diagnostics introduced by #696 to cover the parent Web article document and its two metadata paths.

## Impact

The proposed change touches Web request handling and the API's named content service binding. The only planned API change makes log correlation use the same Ray at both boundaries when the binding also has a platform Ray. The proposal adds no dependency, shared package, caller-visible header, or UI behavior.

The predecessor `stabilize-audio-player-layout` has merged as #696 and still owns the unarchived delta for this capability in the reviewed `origin/dev` revision. The follow-up starts on the #764 archive branch, which contains the living specification. Keep the implementation on its own branch and reconcile it with dev after the archive lands.

## Non-goals

The runtime work is limited to attribution. Cache eligibility, authorization and revocation checks, metadata shape, database queries, response buffering, public timing headers and deployment settings are outside its scope.

Preparing these planning artifacts is exempt from running-environment verification. The proposed logging behavior has separate running-environment and production acceptance tasks.

## Approval

On November 30, 2026, the change requester approved implementation with local and test-environment verification first. The requester then authorized starting directly from the #764 archive branch before its merge. Production deployment remains outside this approval.
