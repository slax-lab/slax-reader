# Release notes automation

## Scope and change policy

- **Owns:** how end-user release notes are generated for the slax.com changelog and the app stores, their wording rules, configuration, and the manual steps that remain.
- **Does not own:** the normative behavior (`openspec/specs/product-release-notes/spec.md`), the Mobile build trigger (`docs/CI.md`, `docs/mobile/release.md`), or CLI release descriptions (`docs/cli/RELEASE.md`).
- **Intake:** wording rules, terminology, prompt changes, configuration, and troubleshooting.
- **Outflow:** a rule that becomes normative moves to the spec; workflow mechanics move to `docs/CI.md`.

## What runs when

| Trigger | Workflow | Output |
| --- | --- | --- |
| Push to `main` (production promotion or hotfix), or manual run | `release-notes.yml`, `site` job | slax-home changelog files for 11 locales as an artifact; with `SLAX_HOME_TOKEN`, a commit on the single open slax-home pull request (branch `bot/reader-changelog`), created when none is open. A manual run publishes only with the `publish` input; by default it is a dry run |
| Mobile build-number bump on `dev` | `mobile-eas-build.yml`, `notes` job | iOS and Android App texts; the iOS Simplified Chinese text becomes the TestFlight "What to Test"; Google Play texts appear in the job summary and artifact |
| Push to `main` that changes the Mobile build number, or manual run with `app_store` (for example after TestFlight processing finished late) | `release-notes.yml`, `app-store` job | If the build is valid in TestFlight and newer than the live build: App notes for that build, the App Store version created or updated with `eas metadata:pull` / `eas metadata:push` and the release notes filled in every App Store localization that has a generated locale (others keep their text and are listed in the summary), and the build attached with the App Store Connect key stored in EAS; a Google Play draft production release for the same version code with release notes in each listing language, using the service account stored in EAS. Neither is submitted for review |

Ranges are computed by `tooling/release-notes.mjs`, not by the model:

- Site sections start from the newest slax-home entry of each group on `main` and on the open bot branch. Generated entries carry a `source` frontmatter field with the slax-reader commit they cover, and the next run starts from it; for hand-written entries without it, Extensions maps to the `ext-v<version>` tag, App to the commit that set that version in `apps/mobile/package.json`, and Web to whichever of the two matches its version label. Set the repository variable `RELEASE_NOTES_WEB_BASE` to a commit when a Web label matches neither, then rerun the workflow.
- App texts start from the build that is live on the App Store (`eas submit:status`), mapped to the commit that set that `buildNumber`. On `main` they end at the `dev` commit that set the new build's `buildNumber`, so later unbuilt changes are not announced. Google Play uses the same baseline because both stores are released together.
- A pull request is placed on a platform by the files it changes; promotion and sync-back merges and documentation files are ignored.

## Generation stages

1. **Select** (`prompts/select.md`): choose items, classify them as `feature`, `experience`, or `fix`, cite sources, and mark App items with `platforms`.
2. **Copy edit** (`prompts/copyedit.md`): rewrite wording only.
3. **Review** (`prompts/review.md`): an "ordinary user" judges each item without the pull requests; unclear items go back to copy editing, and after two rounds they are listed under "Needs human review".
4. **Translate** (`prompts/translate.md`) into zh-Hant, ja, ko, de, fr, es, pt-BR, id, and vi.
5. **Shorten** (`prompts/shorten.md`) any Google Play locale over 500 characters.

Selection, copy editing, and translation are validated by `tooling/release-notes/lib.mjs`; a failure is returned to the model with the errors, at most four failed attempts per stage, and the run fails without publishing when errors remain. Clarity review rounds are counted separately from these failures. Shortening has three attempts; after each one the en and zh-Hans text must pass every wording check, the translations the translation checks, and the Google Play text the length limit. Review replies are advisory: unclear items go back to copy editing. Prompts contain only general rules and fictional examples; never add a real item or an expected answer to a prompt.

## Wording rules

- Features are named, not narrated: they start with 新增 or 支持. Polish merges into one experience item and fixes into one generic fix item per list (per platform for the App).
- Terms: Slax Reader, Inbox, AI Chat, App, Passkey, 合集 / Collection, 收藏 / save, and the slax.com names for the browser extension (浏览器扩展, 瀏覽器擴充功能, ブラウザ拡張, 브라우저 확장 프로그램, Browser-Erweiterung, extension navigateur, extensión de navegador, extensão de navegador, ekstensi browser, tiện ích trình duyệt). Never call a location "Reader" or "阅读器".
- Site entries are formal and name no platform inside an item; the section heading does.
- Google Play texts open with `Ciallo～(∠・ω< )⌒☆`; App Store and TestFlight texts open with `Ciallo～(∠・ω＜ )⌒`, because App Store Connect rejects `☆`, `★`, `✧` ("can't contain the following character(s)") and treats `<` as markup. Both end with the fixed line in `tooling/release-notes/app-lines.json` (iOS 吃了碗南宁老友粉, Android 吃了碗柳州螺蛳粉).

## Configuration

| Name | Kind | Used for |
| --- | --- | --- |
| `DEEPSEEK_API_KEY` | secret | `deepseek-flash` calls (shared with PR review) |
| `EXPO_TOKEN` | secret | `eas submit:status`, the build trigger, EAS Metadata, build selection, and the Google Play draft; they use the App Store Connect key and Google Play service account stored in EAS |
| `SLAX_HOME_TOKEN` | secret | fine-grained token with Contents and Pull requests write on `slax-lab/slax-home`; without it the site run only uploads the artifact |
| `RELEASE_NOTES_WEB_BASE` | optional variable | Web baseline commit, only when the newest Web entry's version label maps to no commit |
| `SLAX_HOME_REVIEWERS` | optional variable | overrides the default reviewer, the `reader-core` team, with GitHub users or `team:<slug>` entries |

Run locally with a substitute model command, for example:

```sh
GITHUB_TOKEN=$(gh auth token) RELEASE_NOTES_LLM_COMMAND="kimi -m slax/deepseek-flash --output-format text -p" \
  node tooling/release-notes.mjs site --head origin/main --out .local/release-notes/site
```

`RELEASE_NOTES_LLM_CWD` chooses the directory the command runs in; a local agent CLI records a session there for each call.

## Manual steps that remain

- Once: in Play Console > Users and permissions, give the EAS submission service account (`slax-reader-play-uploader@slaxreader-435402.iam.gserviceaccount.com`) permission to release to production. Without it Google Play refuses to commit the production draft (403) and the summary says so.

- Review and merge the slax-home pull request; edits on its branch are kept, and later runs add new files to it.
- Paste the Google Play text from the `notes` job summary when promoting the internal release.
- Review the prepared App Store version and submit it for review; select the build only when the run summary says selection failed. In Play Console, review the draft production release and send it for review; create it by hand only when the summary says the draft failed.
- Build selection and the Google Play draft read the EAS-stored credentials through eas-cli internals pinned to 24.13.0. When upgrading `eas-version`, check that `select-build` and `play-draft` still work.
- After the first `app-store` run, confirm in App Store Connect that only the version, release notes, and build changed: `eas metadata:push` sends the whole pulled store configuration. Keep the review notes current in App Store Connect, because each push sends them back unchanged.
