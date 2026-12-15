# Verification

## Scope and outcome

The change requester approved a fix scoped to the FxEmbed X Article capture path on 2026-12-08. The existing capture helper omits a lead `h1` only if its text matches the FxEmbed metadata title after whitespace normalization. Existing structured API fallback, ordinary tweets and the legacy FxEmbed thread-preview format retain their capture paths.

Verified with a fresh save of `https://x.com/yifanxu_ephai/status/2125852583998742662` in a disposable local account. The real Slax Edge endpoint `POST /v1/bookmark/add_url` returned HTTP 200. The crawl used the local FxEmbed main build `0ac52206` and finished with a successful PostgreSQL bookmark and an 8,415-byte local R2 HTML object. Independent reads of PostgreSQL and R2 verified the correct title and original URL, the absence of the duplicated body heading, and preservation of the byline, cover and conclusion.

The real Slax Web reader used the saved metadata and R2 body through a local preview adapter as a visitor. In the light theme at 962 × 865 CSS pixels, the browser displayed one heading matching the full title, a separate author byline, a loaded cover, and the final authored paragraph followed by the normal sharing footer. The provider author card was absent. The desktop header and ending screenshots are attached to the chat and excluded from Git. With the same article recaptured using the FxEmbed byline follow-up, Chromium also verified one heading and a visible source label at 962px, 768px, and 320px in light, dark, and e-ink.

The direct X guest activation request succeeded, and the article query returned HTTP 404. The runtime exercise replayed the real article fetched through the public FxTwitter API into the local FxEmbed worker and substituted the commercial tweet lookup for the same status with its known article URL. The local save and snapshot storage ran normally. Live X direct capture and unrelated moderation were outside the verified path. The isolated moderation step had no configured API key. Existing stored snapshots were outside the exercise.

## Automated checks

- The new focused regression first reproduced both the duplicate lead heading and acceptance of a title-only embed as content.
- `pnpm --dir apps/api exec vitest run test/flow/addUrl/14-twitterArticleCapture.test.ts test/domain/crawlContent.test.ts` passed all 85 tests.
- `pnpm --dir apps/api exec eslint src/utils/parserUtils/processTwitterArticle.ts` passed.
- `pnpm --dir apps/api exec tsc --project tsconfig.json --noEmit` passed with the PostgreSQL Prisma client generated from the worktree schema.
- `openspec validate --all --strict` passed all 221 items on `origin/dev` at `3a9bb97f`.

## Local review and handoff

- Bugs: The matcher compares only the lead heading and preserves different or later headings. The title-only regression exercises the existing fallback. The saved source, title, byline, cover and article ending passed the runtime check.
- Security: The change removes an existing node before storage without adding network calls, permissions or HTML interpolation.
- Compliance: The title change follows the approved X Article capture delta. No Important findings in the local implementation review.
- The change requester exercised the local reader preview on 2026-12-08 and confirmed that the test result was acceptable. They separately asked to remove the standalone author byline, which was implemented in FxEmbed PR #1. The Slax title change remained scoped to the matching lead heading.

## Desktop Saved state

- The change requester confirmed the revised behavior on 2026-12-08. The desktop header uses a disabled Saved control after a confirmed save and on revisit. The existing email receipt notice appears for the eligible save and disappears on its existing timer.
- The baseline browser preview reproduced the destination tooltip and navigation. The revised preview mounted the production Web component and composable with simulated save admission, copy status and receipt responses. The desktop article stayed in place after a pointer click. Focus and reverse tab navigation skipped Saved. The destination tooltip was absent on hover, after the receipt timed out, and on revisit. A save without a receipt marker showed no email notice.
- Chromium exercised the desktop states at 1120px and 769px in light, dark and e-ink, using the English and Simplified Chinese labels. At 768px and 320px the mobile confirmation retained its receipt line and disappeared on schedule. The isolated preview sends no mail.
- The focused Fork composable and attribution suites passed all 22 tests. The runnable workspace used a local-only Vitest filesystem allow list for its linked dependencies. Web application type checking passed. ESLint reported zero errors and two existing explicit-any warnings in the test fixture. Strict OpenSpec validation passed all 221 items.
- The local Bugs, Security and Compliance review verified the native desktop disabled state, the mobile focus target, and the existing receipt state and timing. On 2026-12-08, the change requester accepted the local desktop preview and authorized opening the combined PR for review. The accepted adjustment disables the Saved control, removes the saved-articles tooltip and retains the email notice.
