# Proposal

## Why

Release notes are written by hand, late, and inconsistently: the App Store and Google Play pages for 1.0.38 say only "Improved the user experience", and the slax.com changelog needed a 22-entry catch-up pull request. The change requester wants every release to produce accurate, short, end-user notes automatically, with a human approving the public site entry.

## What Changes

- Add a release-notes generator that collects the merged pull requests of a release from Git history, the pull request bodies, and their OpenSpec requirements, and asks DeepSeek to select and word end-user notes. Code, not the model, decides release ranges, platforms, limits, terminology, and validity; invalid output is sent back with the errors and never published.
- Generation runs in stages: selection, copy editing, an "ordinary user" clarity review, translation into the 11 site locales, and shortening when a store limit is exceeded. Feature items name the feature; polish merges into one experience item and bug fixes into one generic fix item per list.
- Site notes: after a production merge to `main`, generate the slax-home changelog entry for the Web, API-visible, Browser Extension, and App changes not yet on the site, in the existing slax-home file layout (one file per platform section, 11 locales, formal tone), and open or update one slax-home pull request for team review. Without the slax-home token the workflow only produces the files as an artifact.
- App notes: when the Mobile release workflow triggers EAS builds, generate separate iOS and Android notes covering everything since the live App Store version. Both start with `Ciallo～(∠・ω< )⌒☆` and end with a fixed platform line (iOS "吃了碗南宁老友粉", Android "吃了碗柳州螺蛳粉"). They are generated when the build reaches `main` (see App Store draft); the `dev` build trigger carries no notes.
- App Store draft: when a promotion brings a new Mobile build to `main`, create or update the App Store version through EAS Metadata, fill in its release notes, and attach the build with the App Store Connect key EAS already stores. Create a Google Play draft production release for the same build with its release notes, using the service account EAS stores. Neither store is submitted for review; a human submits both.
- Document configuration, secrets, and the manual steps that remain (App Review submission, Play promotion).

## Capabilities

### New Capabilities

- `product-release-notes`: generation, validation, and publication of end-user release notes for the slax.com changelog and the app stores.

### Modified Capabilities

- `mobile-eas-cloud-delivery`: the EAS trigger carries no submission changelog; no release notes or App Store metadata are written from `dev`.

## Impact

- New `tooling/release-notes.mjs`, `tooling/release-notes/` (prompts, validation and rendering library, fixed App lines), and tests; new `.github/workflows/release-notes.yml`.
- Uses the existing `DEEPSEEK_API_KEY` and `EXPO_TOKEN` secrets; a new `SLAX_HOME_TOKEN` secret (contents and pull-request write on `slax-lab/slax-home`) is the only new configuration; the site pull request requests the `reader-core` team by default (optional `SLAX_HOME_REVIEWERS` override); the App Store draft needs no switch; build selection reuses the key stored in EAS, so no new App Store Connect key is needed.
- No shipped application code, package output, or runtime dependency changes.

## Review record

The change requester reviewed the rules in conversation on 2026-12-18 against generated trials of the 2026-11-17 to 2026-12-17 history: terminology (Inbox, App, Passkey, 合集 / Collection, localized 浏览器扩展 names, no "Reader"/"阅读器" for a location), formal site tone with platform sections, App-only opener and platform closers, iOS/Android separation, prompts that never contain answers, and Android notes delivered through the workflow result, and App Store versions prepared on `main` with EAS doing as much as it can and review submitted by hand.

On 2026-12-30 the change requester asked to drop the TestFlight "What to Test" text after EAS rejected the iOS submissions of builds 815 and 816 ("Changelog submission is currently available for Enterprise plan only"); App Store versions, release notes and build selection stay on `main`.
