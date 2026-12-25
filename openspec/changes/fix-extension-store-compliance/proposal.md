# Proposal

## Why

The Chrome Web Store rejected Slax Reader 1.17.12 for declaring the unused `sidePanel` permission (Purple Potassium) and for an incomplete privacy policy (Purple Nickel). The released ZIP confirms the permission declaration, and the published store listing links to a generic Starry policy that omits the Extension's specific data practices.

## What Changes

- Remove `sidePanel` from the shipped Chrome manifest. Audit every remaining API permission, host permission, and content-script match against a shipped feature, and remove or narrow access where the existing flows still work.
- Update the English and Simplified Chinese Reader privacy documents with a Chrome Extension section based on the production build and its downstream processing. Describe data, triggers, purposes, storage, retention, deletion, and recipients, including third parties that receive the data.
- Prepare matching Chrome Web Store copy for the single purpose, permission justifications, data categories, Limited Use certification, privacy-policy URL, and any listing disclosure needed before installation. Verify the saved draft against the exact release candidate and publicly reachable policy before resubmission.

## Capabilities

### New Capabilities

- `extension-privacy-disclosure` covers the public Extension privacy policy and matching Chrome Web Store disclosures.

### Modified Capabilities

- `extension-release` adds the minimum-permission requirement for the production Chrome ZIP.

## Impact

The change affects the Extension manifest, Reader's existing public privacy documents, and the Chrome Web Store listing and Privacy practices settings. The in-page reading panel, sign-in, bookmark and annotation flows, and online and local PDF saving remain supported. The store policy URL will use the existing public Reader privacy page once the updated text is deployed.

The change requester approved the package version increase from `1.17.12` to `1.17.13` on December 24, 2026. The requester asked for local preparation of the store disclosures. An authorized store operator can apply them after the live policy and package are ready.
