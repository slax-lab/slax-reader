# Proposal

## Why

A maintainer currently downloads a production ZIP from GitHub, uploads it to the Chrome Web Store and separates extension changes from repository-wide release notes. The change requester wants the verified package waiting in the store as a draft, with the decision to submit it for review left to a person.

## What Changes

- Offer a separate opt-in read-only check on the first run of a merged `main` push, including one without a version increase. Check the real federated identity and item before enabling uploads. Conflicting modes must never upload.
- Once enabled, upload the exact production ZIP to the existing Chrome Web Store item **only after** an eligible `main` release has published its tag, ZIP and checksum on GitHub. Keep the existing merged-PR and version-increase rules. Leave `dev` and `beta` on GitHub only.
- Replace repository-wide generated notes for new stable extension Releases with a copyable summary of extension changes since the previous stable extension tag. Show the same summary in GitHub Actions, including when the store step fails.
- Stop after uploading the draft. The maintainer reviews the package, edits or pastes the summary into the store listing as appropriate, and submits it manually. No store listing edits, submission, scheduled publishing or automatic rollout are part of this change.
- Report conflicts and uncertain uploads separately from GitHub publication. Preserve the published assets, avoid blind retries and point the maintainer to the Developer Dashboard for reconciliation.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `extension-release`: Narrow the existing browser-store prohibition to allow only a production draft upload after GitHub publication. Define stable extension notes, authorization boundaries, upload outcomes and recovery.

## Impact

- The extension release workflow, release tooling, focused tooling tests and [release guide](../../../docs/extension/RELEASE.md) will change. The extension runtime, version policy, ZIP contents, other products and distribution channels are unaffected.
- An operator must enable the [Chrome Web Store API](https://developer.chrome.com/docs/webstore/using-api), authorize a dedicated Google service account for the existing publisher and configure production-only CI access before activation. No publishing credentials belong in the build.
- The API accepts a package, not release-note text. [Store listing changes](https://developer.chrome.com/docs/webstore/cws-dashboard-listing) remain a manual dashboard operation. An uploaded draft does not update installed extensions.
