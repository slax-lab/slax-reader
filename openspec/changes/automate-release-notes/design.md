# Design

## Context

- `main` receives production promotions; Web deploys from it, and the Extension and CLI release workflows publish stable versions from it. Mobile builds are triggered from `dev` by `mobile-eas-build.yml` when `apps/mobile/package.json` increases `buildNumber`.
- slax-home stores the Reader changelog as `src/content/reader-changelog/<locale>/<date>-…md` with `version`, `date`, `platforms` frontmatter; entries with the same version and date render as one card with per-platform sub-sections. `platforms` allows `iOS`, `Android`, `Web`, `Extensions`; CLI is not supported.
- EAS already holds an App Store Connect API key: `eas submit:status --json` reports the live App Store build (1.0.38 / 813 on 2026-12-18), `eas metadata:push` writes App Store version text. EAS cannot write Google Play release notes or submit for App Review.
- `eas build --what-to-test` is sent as a submission changelog, which EAS accepts only on the Enterprise plan; builds 815 and 816 were rejected at iOS submission, so the `dev` trigger passes no notes.
- The App Store listing has `zh-Hans` and `en-US` localizations.
- Trials on 2026-12-18 showed that a single prompt mixes facts and wording, that answer-shaped examples leak results, and that validation rules can contradict each other.

## Goals / Non-Goals

**Goals:** deterministic ranges; rules enforced by code; human approval of site entries; separate iOS and Android text; no new external service.

**Non-Goals:** App Review submission, sending Play releases for review or rollout, CLI entries on slax-home, store screenshots or descriptions.

## Decisions

- **Baselines from published state.** Site baselines come from the newest slax-home entries (on `main` and on the open bot branch): the Extensions version maps to its `ext-v<version>` tag, the App version to the first-parent commit that set it in `apps/mobile/package.json`, and the Web label to whichever of those matches. App-store baselines come from the live App Store build number reported by EAS, mapped to the commit that set that `buildNumber`; the same baseline is used for Android because both stores are released together. Alternative: tags or state files written by the workflow, rejected because they drift when a changelog pull request is edited or abandoned.
- **Staged prompts.** Selection (facts and classification) → copy edit (wording only) → clarity review (items only, no pull requests) → translation → shortening. Selection is validated for facts and structure (sources, coverage, types, limits, platforms, keys) and copy editing additionally for wording; each stage has at most four attempts; a retry receives the errors and the previous reply and may not drop or reclassify an item to escape an error. Clarity problems after two review rounds become warnings in the site pull request body.
- **Inputs.** For each pull request: title, the `Change summary` section (or body), touched products, Mobile native/shared file counts, and the OpenSpec `What Changes` and requirement statements when the body names `OpenSpec: <id>`. Chinese feature names come from the Web UI strings (`apps/web/i18n/locales`) whose English labels appear in the inputs; fixed product terms live in the versioned prompts and the validator.
- **Model access.** Direct HTTPS calls to `https://api.deepseek.com/chat/completions` with `deepseek-flash` and JSON output, using `DEEPSEEK_API_KEY`. `RELEASE_NOTES_LLM_COMMAND` substitutes a local command (for example Kimi Code) for offline verification. Alternative: the gh-aw agent engine, rejected because these are single structured calls, not an agent task.
- **Rendering by code.** Item text comes from the model; file names, frontmatter, App opener and closers, locale coverage, and length limits are produced and checked by code.
- **Site publication through a token.** A fine-grained token with contents and pull-request write on slax-home pushes branch `bot/reader-changelog` and opens or updates its pull request. Alternative: a GitHub App, rejected by the change requester as unnecessary.
- **App Store version prepared on `main`, through EAS where possible.** When a promotion brings a new Mobile build number, the job pulls the store config with `eas metadata:pull`, replaces only `apple.version` and each localization's `releaseNotes`, and runs `eas metadata:push`, which creates the editable version (or renames the existing editable one) and writes the localizations (verified in the eas-cli 24.13.0 source). EAS has no command that attaches a build to an App Store version or submits for review. Build selection therefore calls `PATCH /v1/appStoreVersions/{id}/relationships/build` with the App Store Connect key that EAS stores for submissions, read with `EXPO_TOKEN` through the same eas-cli 24.13.0 modules that `eas submit:status` and `eas metadata` use, so no second key is created. Those modules are internal to eas-cli: an eas-cli upgrade must re-check them, and a failure only falls back to manual selection. Review submission stays manual. The job runs without an opt-in switch at the change requester's request; the first run should be checked in App Store Connect. Alternatives: writing App Store metadata at each `dev` build (rejected: a version would be prepared for builds that never reach production).
- **Google Play draft through the EAS-stored service account.** EAS cannot promote a build or write Play release notes, and re-submitting an uploaded version code fails. The job reads the service account EAS stores for submissions (the same `GoogleServiceAccountKeyQuery` that `eas submit` uses), and through the Android Publisher API opens an edit, checks the version code is on the internal track, adds a `draft` production release with release notes for the listing languages, keeps completed and staged releases, replaces an earlier draft, and commits. A draft is never sent for review; a human sends it from Play Console.
- **App notes end at the build's commit.** On `main`, the range ends at the `dev` first-parent commit that set the build number, not at `main`'s head, so Mobile changes merged after the build are not announced for it.

## Risks / Trade-offs

- Model output varies between runs; validation bounds the shape but not every choice of what is "worth writing". Human review of the site pull request remains the final gate.
- `eas metadata:push` sends the whole pulled configuration; its handling of unchanged screenshots and review details against the live listing is not verified, so the first run should be checked in App Store Connect.
- Pull request summaries that hide a feature inside a fix pull request can still be misclassified; a dedicated user-visible line in pull request bodies would improve inputs but is outside this change.
- Web-only releases reuse the current extension version label, so a card can share a version number with an earlier card on a different date.
