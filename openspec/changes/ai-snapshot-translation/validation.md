# Validation

## Automated checks

- API typecheck and focused Vitest suites cover translation, provider protocol in Node and Workerd, generated routing, and the layer architecture. The final focused API run passed 102 tests.
- Web typecheck and targeted lint passed. All 34 focused Web tests covering content loader responses, subscription gating, and reader mark handover passed.
- `openspec validate --all --strict` passed all 230 items.
- Generated and inspected the additive PostgreSQL migration. Applied local migrations and regenerated API models and registrations.

## Running behavior

### Translation, retries, and persistence

Two previously captured public HTML bodies ran through the implemented controller, orchestrator, marker validation, and the existing DeepSeek client. The smoke harness used a local bridge to the authorized DeepSeek gateway and a real isolated PostgreSQL database. It supplied the owner profile, R2 objects, and Redis lock through fixtures. The live model accepted every initial batch. The next request for each body read PostgreSQL and made zero additional model calls.

| Public snapshot | First batch from HTTP stream | Complete and cached | Passed batches | Model input tokens | Model output tokens |
| --- | ---: | ---: | ---: | ---: | ---: |
| MDN Details | 1.559 s | 3.080 s | 7/7 | 3,190 | 1,847 |
| Go Maps | 1.334 s | 3.839 s | 6/6 | 3,357 | 1,866 |

A forced validation failure used the production round runner with a substituted provider. The initial model calls were numbered `1, 2, 3`. Only batch 2 was sent in repair. A successful repair wrote the complete row. A forced persistent failure produced attempts `1, 2, 3` for batch 2, retained the other batches, and left the cache empty. Start/end logs included identifiers and attempt numbers, success, elapsed model time, and reported tokens.

An independent PostgreSQL read verified the JSONB result and the bookmark, language, and version key. The existing Prisma hard-delete path removed its related row. A subsequent attempt to save against the deleted bookmark returned false. The database and object data were isolated from production.

### Web reader

Playwright exercised the real Web bookmark route from a fresh authenticated SSR request with fixture account, snapshot, marks, and streaming API responses. At 320 px the reader opened the validated translation, preserved the nested link and bold inline code, the literal marker-like text, image, original code block, and table, and indicated an incomplete batch. Switching back kept the test paragraph at y=326 px. Clicking its comment while reading the translation restored the original and brought its saved highlight into view. A visitor received the article without a translation control. An earlier hydration failure was reproduced against the change and fixed by preserving the existing single child of the body tools ClientOnly boundary. Fresh authenticated hydration passed after that fix. Light at 320 px, dark at 768 px, and e-ink at 1366 px were captured and checked for horizontal overflow.

Production Cloudflare bindings, session data, and production PostgreSQL are unverified. The final human acceptance is recorded below.

## Two-mode preview after scope clarification

The local acceptance preview exercised both layouts with the same fixture snapshot and deterministic translation stream. Playwright verified 14 paragraph pairs at 320 px and 375 px, rich-text links and inline code, one copy of the image and block code, and one translation request through both mode changes. From both layouts, the existing comment opened the original and brought its stored highlight into view. The resume action restored the previous translated layout.

At the requirements-discovery stage, the bilingual preview was supplied by a local fixture layer.

## Implemented two-mode Web reader

The running Web worktree uses the actual reader components for both layouts. Its local fixture supplies the account, snapshot, existing annotation, and deterministic translation stream. The preview layer adds the narrow viewport and sample data.

- At 320 px and 375 px, the first batch exposed both translated modes while the original stayed selected. The bilingual view showed a source followed by its verified translation. A pending paragraph appeared once in original form, then received its translation in the existing layout.
- Switching between Original, Translation only, and Paragraph bilingual used one HTTP translation request. The same mid-paragraph position remained under the toolbar after switching. At the document end, the browser’s scroll limit kept the corresponding paragraph visible.
- From each translated mode, selecting the existing comment opened the original and scrolled to the existing highlight. The resume action returned to the previous mode and reading position.
- The light theme at both narrow widths, dark at 768 px, and e-ink at 1366 px rendered the controls, paired rich text, and shared assets without horizontal viewport overflow. The image and block code each appeared once.
- Web typecheck, targeted ESLint, 35 focused Web tests, and OpenSpec strict validation passed. The added regression test pairs only the verified occurrence of duplicate source text and checks protected inline code and link preservation.

The requester approved implementation from the requirements-discovery preview. The final human acceptance is recorded below.

### Toolbar and bilingual typography revision

- At 320 px, the source paragraph uses the original paragraph's computed typeface, size, weight, color, and line height. Its inline link, bold text, and code are present.
- At 320 px, the segmented control measures 224 px in Chinese and 284 px in English. Each mode has a touch target of at least 44 × 44 px. Playwright verified retry after an injected failure, the first-batch progress message, and keyboard activation of the bilingual mode. Light, dark, and e-ink renders fit the viewport. The control ends after the last button in the desktop reader as well.
- The local preview retains both translated layouts and the original comment jump and resume flow. It uses the running Web components and a deterministic translation stream.

### Toolbar icon and transition polish

- The translation entry uses a language glyph with a sparkle. Each reading mode has its own icon. Desktop and narrow-screen inspection confirmed added space around the divider and between the mode buttons.
- At 320 px, all three mode buttons and their icons fit on one row in Chinese and English, with touch targets of at least 44 × 44 px. The narrow English layout hides the shared leading glyph and divider to preserve the three labelled controls.
- Browser checks observed the entry fade out and the mode control expand and fade in on first-batch readiness. The transition was skipped in e-ink and with the system reduced-motion preference. The existing reading-position and comment-jump checks also passed.

### Translated selection menu

Verified in the running worktree on the direct Web bookmark route, without the preview's selection script. The fixture supplied a Pro owner, a saved HTML snapshot with an existing highlight and comment, and a deterministic two-batch translation stream. The Web reader, selection menu, browser clipboard, and Chat composer ran as implemented.

- Chrome touch emulation at 320 px in light, 375 px in dark, and 768 px in e-ink, plus Chrome desktop at 1366 px, showed only Copy and Chat in both translated modes. Both actions fit the viewport and the touch buttons met the 44 px minimum. E-ink rendered the menu without a shadow.
- Verified the exact browser selection against the clipboard and Chat draft. The translation-only selection crossed two Chinese paragraphs and preserved two line breaks. The bilingual selection crossed English and Chinese text in adjacent paragraphs and preserved four line breaks. A reverse selection produced the same text. Chat kept the mode and the draft, displayed line breaks, and made no Chat request.
- Switching to Original removed the translated selection menu. The saved highlight kept its identifier, tapping it opened its comment, and selecting that comment scrolled back to the highlight. An existing comment jump from each translated mode still opened Original with the highlight in view, and resume restored the preceding mode. A desktop mouse drag in Original still exposed Highlight and Comment and opened the existing comment composer.
- Web typecheck, ESLint for the five affected Web files, the focused translation-body and original-selection suites (27 tests), and strict OpenSpec validation (230 items) passed. These browser checks used Chrome emulation for touch and did not exercise native iOS or Android selection handles.
- On 2026-12-15, the change requester reported that their hands-on test of the implemented Copy and Chat flow passed. That acceptance covers the two translated selection menus.

### Header entry and bilingual highlights

The running Web worktree used the actual header, subscription dialog, translation renderer, and comment panel. The development fixture supplied owner accounts, an HTML snapshot and saved comment, and a deterministic two-batch translation stream. The clickable preview supplied viewport and account controls.

- At 320 px in light, 375 px in dark, 768 px in e-ink, and 1366 px on desktop, the non-Pro trigger measured 34 × 34 px, with the same top edge as Share and More. It showed an icon and opened the existing subscription dialog with translation-specific copy, without making a translation request.
- The first usable Pro batch opened Paragraph bilingual. At 320 px, selecting Original before the stream completed kept Original selected through the remaining batch. The three choices appeared in the specified order, and changing modes reused the same translation request. Chrome touch emulation exercised tapping, and desktop hover reached the popup through the gap below its trigger.
- An injected first-batch failure left Original visible and exposed the retry action. Retrying opened Paragraph bilingual. Reduced motion disabled the spinner animation. The keyboard could open the modes, Tab to the first option, and Escape back to the trigger.
- A bilingual highlight used the same identifier as the original annotation. Activating it opened the saved comment, and selecting the comment returned to the source highlight while staying in Paragraph bilingual. From Translation only the same comment jumped to Original and offered resume. Mixed source and translated selections retained their exact clipboard and Chat draft text, including line breaks.
- The projection regression exercised duplicate paragraphs, rich-text mark segments, unchanged original marks, and an ambiguous occurrence count. The subscription, bookmark, translation-body, and original-selection suites passed all 80 focused tests. Web typecheck, targeted ESLint, and strict OpenSpec validation passed.

Native iOS and Android gestures and production bindings were outside these fixture checks. The final human acceptance is recorded below.

### Non-Pro accent and plan wording

In the running worktree, the non-Pro icon used the warm theme accent in light and dark and the monochrome accent in e-ink. Its transparent resting background and 34 px alignment with Share and More were verified at 320, 375, 768, and 1366 px. A Pro owner kept the standard icon treatment. The existing subscription dialog displayed the Pro card name and the AI translation benefit in Chinese and English. The benefit remained visible when changing the billing cycle, and opening the dialog made no translation request. Web typecheck, targeted ESLint, and strict OpenSpec validation passed.

### Human acceptance

On 2026-12-15, the change requester tested the implemented selection actions in the preview and reported that they passed. They then reviewed the implemented header and bilingual reader, requested the warmer non-Pro entry and the Pro name and AI translation benefit in the subscription dialog, and authorized opening the task pull request after those adjustments.

### Verification after rebasing onto dev

- Web and API typechecks passed. Focused Vitest runs passed 111 Web tests and 79 API tests. They covered article selection, subscription, reading reflow, sidebar startup, content sessions, translation batch validation and repair, provider requests in Node and Workerd, phase routing, and layer boundaries.
- Targeted Web ESLint passed. Targeted API ESLint reported zero errors and three existing explicit-any warnings on unchanged lines. Strict OpenSpec validation passed all 191 items on the rebased branch, and the diff passed the whitespace check.
- The running Web worktree passed the fixture-based header, upgrade, first-batch, mode selection, bilingual highlight, comment jump, resume, and mixed-selection checks at 320, 375, 768, and 1366 px after the rebase. A visual check confirmed the paid card renders the requested Pro casing and shows the translation benefit. Reader screenshots use the fixture snapshot and a fixture account.
- Reviewed the final diff for behavior, security, and OpenSpec compliance. The translation request checks ownership and entitlement before the content read, validates the version and model output, and records only complete translations in the additive PostgreSQL table. Production bindings and native mobile selection gestures remain unverified.

### Chat verification after merging dev

- Merged `origin/dev` through `580acda4`. The Chat panel renders the upstream sentence context for anchored Original quotes and preserves line breaks for plain-text quotes from the translated reader.
- In the running Web reader at 320, 375, 768, and 1366 px, Chrome verified both draft and sent quote rendering in light, dark, and e-ink themes. Original kept the selected phrase tinted and sent the full sentence as a separate `quote_context` field. Paragraph bilingual preserved the exact mixed selection and all line breaks through the draft, sent bubble, and outbound request. It sent the selected text alone and stayed in Paragraph bilingual.
- The reader, selector, composer, and request writer ran from this branch. The snapshot, account, and translation stream came from a loopback fixture. A local Chat response stub captured the outbound request. Live model responses, production bindings, and native touch handles were outside this check.
- The five focused Web suites passed 136 tests. Web type checking, targeted ESLint, the staged whitespace check, and strict OpenSpec validation passed. Pre-push review checked behavior compatibility, the data included in each Chat request, and the two applicable OpenSpec changes.
- On 2026-12-16, the requester accepted the worktree preview using the same merged Chat panel and authorized the update to pull request #838 after Original and Paragraph bilingual Chat verification.

### AI translation copy

On 2026-12-16, the requester approved AI translation as the feature name, Translate article as the action, and Translate saved articles with AI as the Pro benefit. The upgrade description now refers to the reader's AI response language and paragraph comparison.

Chrome verified the matching tooltip and accessible name, the locked entry and both upgrade strings, and the working first-batch flow in Chinese and English. Checks used 375, 390, 768, and 1120 px across light, dark, and e-ink. The fixture substituted for the account and translation service. The refreshed PR visuals cover the 390 px bilingual reader and the 1120 px Pro dialog in the light theme. The three focused Web suites passed 17 tests and strict OpenSpec validation passed 193 items.

### Reader merge with on-demand KaTeX styles

Merged `origin/dev` through `00f30c1e` and kept both the translation mode and the upstream KaTeX stylesheet loader in the article component. Chrome fixture checks confirmed that an ordinary snapshot loaded no KaTeX stylesheet in Original or Paragraph bilingual. A snapshot with saved formula markup received its stylesheet in the server-rendered HTML and showed one formula after switching to Paragraph bilingual. The Original and Paragraph bilingual Chat checks passed at 320, 375, 768, and 1366 px using a loopback response stub. Five focused Web suites passed 121 tests. Web type checking, targeted ESLint, staged whitespace checks, and strict OpenSpec validation passed.

### PR #838 review fixes

- Exercised the actual translation controller and ContextManager in local Workerd with the model orchestrator substituted. The normal response sent both NDJSON events before cleanup. Request cancellation, reader cancellation, and the run deadline each released a blocked stream writer and completed deferred cleanup. The Node regression also verifies Redis lock release.
- Applied the PostgreSQL migration history to a disposable PostgreSQL 17.12 database. Single deletion, bulk permanent deletion, and the account bookmark cleanup removed all target languages and versions. An unrelated reader's three translations were retained. A guarded save after deletion returned false. Before the fix, holding the bookmark lock during save let both bulk and account deletion leave one translation row behind. With the fix, the same schedule ended with zero rows in both paths. The PostgreSQL integration suite retains the bulk race as a regression test.
- The API tests exercised the 2,400 and 2,401 character boundaries, unsupported inline text, standalone assets, the whole-article limit, a locale with a Unicode extension, complete cache hits, and overlapping requests. Forced failures ran the whole initial pass before repairing only the failed batch. An eventually successful repair used one extra attempt and 100 fixture input tokens and 50 fixture output tokens. A persistent failure stopped after two extra attempts with 200 input tokens and 100 output tokens across those attempts. Structured logs exposed attempt outcomes and elapsed time; the persistent failure's usable units stayed outside the complete cache.
- Ran the actual controller, orchestrator, and repository against the previously captured Mole product and MCP essays, a memory R2 binding and Redis fixture, and the disposable PostgreSQL database. A deterministic model stub took 35 ms per call and returned the source text in the required format. First batch and complete times were 77/179 ms for 67 units across nine batches and 45/92 ms for 60 units across eight batches. Both wrote a complete cache row and used zero model calls on repeat. Two other captures returned unavailable and made zero model calls. These are local application measurements with substituted model latency and contain no live token or translation quality measurements.
- The Playwright reader at 320 px light, 375 px dark, 768 px e-ink, and 1366 px light exercised multiline source text, source class isolation, blank sections, images, links, tables, and embedded markup. In both derived modes the reading position mapped to the same original block. Bilingual outline and comment jumps stayed in bilingual. Translation-only outline jumps opened Original and offered resume. The existing bilingual highlight and exact mixed-selection clipboard and Chat quote continued to work. A Chinese partial result followed by a French partial retry left only French translated nodes.
- Seeded one fixture bookmark in the real local PowerSync SQLite database, scrolled in bilingual, independently queried the saved original child index and ratio, then reopened Original and verified the same paragraph was beneath the toolbar. The account, article, outline, marks, and NDJSON model results in the browser came from a loopback fixture.
- Reviewed behavior, data and security boundaries, and OpenSpec compliance. The targeted suites passed 118 API tests including PostgreSQL and the layer architecture, and 209 Web tests. API and Web type checks, generated registration, targeted lint with four existing API warnings, strict OpenSpec validation, and the whitespace check passed.
- Live DeepSeek was not repeated because no model credentials were available to this run. Production bindings and native mobile gestures remain unverified.

### Second review follow-up

- The API preserved overlap rejection, complete-cache hits, and the initial pass plus up to two repair rounds. After an overlapping request was rejected, eleven sequential runs on an incomplete fixture each reached the model stub. The endpoint has no account allowance check.
- The implemented HTTP stream used fixture R2, Redis, and model responses with an isolated PostgreSQL database. Direct text and bold text outside a nested child list both produced a partial result without a complete-cache row. A structural parent produced a complete row and a second request reused it without model calls. The automated cases also kept hidden text, inline code, and prose already covered by a child paragraph outside the omitted-text classification.
- The PostgreSQL integration suite held the bookmark row lock inside the actual translation repository before starting permanent deletion. The test observed the single and bulk delete statements waiting on that row, then released the write. In both routes the translation write succeeded, the bookmark was removed, and the independent lookup found no remaining translation.
- Chrome at 320, 375, 768, and 1366 px exercised the real reader and the local PowerSync SQLite schema with fixture session, HTML, and translation stream. The twelve practice paragraphs shared one source container, with translations for the first six. Leaving through same-document browser Back preserved the recorded source paragraph. Opening the detail again in Original returned to paragraph seven from both translated layouts. Legacy progress and a saved anchor for a different body version restored using the original top-level fallback. The fixture showed the untranslated parent item, translated child, and partial status in the running reader.
- The targeted suites passed 124 API tests and 216 Web tests. API and Web type checks, generated registrations, targeted lint, strict OpenSpec validation, and the whitespace check passed. Targeted API lint reports two existing warnings in the Redis repository.
- On 2026-12-16, the change requester approved updating PR #838 after receiving the running acceptance preview for reading-position restoration and nested-list fallback. The preview used a local Pro session and deterministic translation fixtures.

### Integration with Inbox Continue reading

- Merged `dev` through `ddbab059`. The local reading state retains both the translation paragraph anchor and the Inbox dismissal field. Translated progress is estimated from the original prose order, so multiple paragraphs in one wrapper still produce a usable Inbox percentage.
- Chrome at 390 px in the light theme recorded progress from the bilingual fixture in actual local PowerSync SQLite. The new Inbox card displayed the stored progress percentage, and opening the card in a new tab restored Original at the same saved source paragraph. The account, snapshot, and translation stream used local fixtures.
- After resolving the merge, the API and Web focused suites passed 124 and 221 tests, including Continue reading selection and PostgreSQL deletion. Web type checking, targeted ESLint, the whitespace check, and strict OpenSpec validation passed. The local Bugs, Security, and Compliance review covered the shared reading schema, source anchor and percentage, and translation cache behavior.

### Third review follow-up

- In the actual translation HTTP path with fixture R2, Redis and model responses, direct text under `div`, `main`, and `blockquote` produced partial results. Isolated PostgreSQL contained zero complete rows for those fixtures, and repeat requests took the generation path. Wrappers whose prose was entirely covered and snapshots with protected code or tables still wrote complete rows and made no model calls on repeat. The release branches do not contain the affected cache format implementation. The current format stays in place for this follow-up.
- Chrome at 320 px light, 375 px dark, 768 px e-ink, and 1366 px light exercised the running reader, the Inbox Continue reading strip, and actual local PowerSync SQLite using a fixture account and translation stream. At the bottom, the saved scroll percentage reached 100% and the article left Continue reading. In Translation only, a tall trailing element with no mappable prose still recorded completion, preserving the prior source paragraph anchor. The untranslated wrapper text, translated paragraph, and partial status were visible in the fixture.
- In the running reader, automatic bilingual entry took place 771 ms after a positive Original restore. The browser trace showed that none of the pending startup corrections used the hidden original after that switch.
- The full API test command passed 4,919 tests with 121 skipped, including the formerly failing Edge/Core Workerd route test. The Workerd fixture stubs the unrelated translation orchestrator and still exercises the existing authorization routes. The focused Web suite passed 241 tests. API and Web type checks, generated registrations, targeted lint, strict OpenSpec validation, and whitespace checks passed.
- On 2026-12-16, the requester accepted the running preview and authorized updating PR #838. The preview exercised uncovered prose, rapid translation mode switching, and scroll completion using a local Pro session and deterministic translation responses.
- After merging `dev` through `b7c7ccf7`, 42 focused Web tests, targeted lint, whitespace checks, and strict OpenSpec validation passed. The running browser rechecked uncovered prose and Inbox removal after scroll completion at 320 px and 375 px, including the unmapped tail with a retained anchor. The merged `dev` delta left the API and contracts unchanged.

### Media fallback follow-up

- The actual translation HTTP handler and persistence repository ran against isolated PostgreSQL with fixture R2, a local lock, and deterministic model replies. Before the fix, each of the standalone video, audio, and script fallback fixtures reported `partial` and repeated the model call. After the fix, each reported `complete` on both requests, wrote one cache row, and made zero additional model calls on the second request. A snapshot with both media fallback and uncovered visible wrapper text still reported `partial / unsupported_prose`, with retry disabled and no cache row. Tests also covered fallback markup containing a paragraph and visible captions outside the media elements.
- The running Web reader used the same translation HTTP handler and PostgreSQL repository. Chrome exercised touch at 320 px light and 375 px dark, and pointer at 768 px e-ink and 1366 px light. It verified automatic bilingual display, translated captions, preserved media and code, switching to Translation only and Original without another model call, and the partial notice only for the snapshot with uncovered visible prose. A fresh request for the complete snapshot reused the cached result. The preview substitutes the account, snapshot, lock, and model responses. Production service bindings, DeepSeek usage, and physical-device gestures were outside this local run. Requester hands-on acceptance is pending.
- The full API suite passed 4,872 tests with 173 skipped, including the Edge/Core Workerd route, and the focused Web Article and Snapshot suites passed 475 tests. API and contracts type checking, strict OpenSpec validation, and the whitespace check passed.
- Existing incomplete-result persistence and account access rules are unchanged. The current `bookmark_translation_run_end` event describes model work before the final source and cache checks. A final outcome field could support aggregate counts by result among generated runs, but per-snapshot repeat counts would also need a stable correlation key. This follow-up adds no telemetry or cache policy changes.

### Partial translation resume

- Claude Opus 5.5 reviewed the design using the current orchestrator, controller, repository, and stream consumer. The review confirmed the complete-first lookup, shared lock, and source matching. It identified the model cutoff, abort handling, guarded checkpoint upsert, and merged status calculation as implementation requirements. Partial lookups now use current extraction on the pinned snapshot, so no extraction revision is stored.
- The running translation HTTP handler used the real PostgreSQL repository with fixture R2, a local lock, and a deterministic model. Three batches produced five model attempts while the middle batch timed out. A fresh request replayed the two retained units, called the model once for the middle batch, and promoted the result to the complete cache. The next request made zero model calls. Switching the target language or the body version generated fresh results.
- A seeded checkpoint from an earlier extraction retained a later occurrence of identical source text. Current extraction translated only the newly eligible earlier occurrence and kept the saved translation on its original element. An article with visible wrapper text outside current extraction remained partial on both requests, with zero model calls on the second request.
- Chrome at 320 px light, 375 px dark, 768 px e-ink, and 1366 px light used the running Web reader and the real HTTP handler backed by isolated PostgreSQL. The 320 px run reopened after a partial response, replayed the two saved units, and received only the middle unit from the model. The other widths reused the promoted complete entry. Each width exercised Translation only and the non-retryable partial notice. The preview substitutes the account, R2, lock, and model.
- On 2026-12-17, the requester tried the running continuation preview, reported that it worked, and authorized updating PR #838. The requester did not request a change to the continuation flow in that feedback.
- The API and PostgreSQL focused run passed 89 tests. It covered checkpoint updates, prevention of a late checkpoint after completion, deletion races, the model-work cutoff with a blocked stream writer, mixed timeout and extraction outcomes, and the existing two repair rounds. The focused Web composition and renderer run passed five tests, including removing stale paragraph IDs and restoring original rich text. Both application type checks and strict OpenSpec validation were run locally. Production Cloudflare bindings, actual DeepSeek replies, and physical-device gestures were outside this run.
- The full API rerun passed 4,877 tests with 174 skipped, including the Edge/Core Workerd route. Earlier runs hit a Vitest worker reporting timeout and a Newsletter database setup timeout. The Newsletter tests passed in isolation, and the final full run passed with reduced worker concurrency, silent output, and an explicit local hook timeout. No test configuration changed.

### Same-language translation follow-up

- The running local AI Worker loaded ELD Extrasmall and the actual orchestrator with fixture storage and a deterministic model. All 72 annotated mixed paragraphs across 10 real English snapshots that included Spanish or French reached the model stub. The first pass used 25 requests on those snapshots, compared with 53 before filtering. The two snapshots with existing extraction omissions kept their non-retryable partial outcome. The existing 24-batch limit still stopped the longer stress sample before model work. Four additional MDN captures or language targets exercised matching Simplified Chinese and Traditional Chinese, script conversion, and a Japanese page with Chinese-looking short text. The Traditional-to-Simplified case kept all five model batches and the Japanese-to-Simplified case kept all seven. The same-entry Wrangler dry run measured 2,417.34 KiB gzip against a 2,113.36 KiB baseline.
- The running reader used the actual HTTP controller, orchestrator and PostgreSQL repository with fixture R2, locking, account and model. Entirely English prose with an English target stayed in Original, displayed the same-language message, called the model zero times, and wrote zero rows. The mixed fixture sent only its Spanish/French paragraphs, opened Paragraph bilingual, and retained unchanged English prose once in both derived layouts. The Traditional-to-Simplified case displayed a translation. Genuine unsupported visible wrapper text still showed the partial notice and no retry action. Chrome exercised these paths at 320 px light, 375 px dark, 768 px e-ink and 1366 px light.
- The resume fixture failed one batch through all three allowed attempts. The next HTTP request replayed the already validated unit, sent only the missing unit, and promoted the result to the complete cache. The following request made no model calls. The unrelated same-language units were never submitted and never counted as incomplete. The renderer regression covers exact source echoes and deliberately skipped rows with matching existing marks. It checks a single original line, the comment click, and removing projected marks when switching to Translation only through a hidden reader state. Chrome at 320 and 1366 px verified that the intentionally skipped row shows a visible underline and opens the existing comment while remaining in Paragraph bilingual.
- API tests passed 107 checks across orchestrator, detector, layer architecture and Workerd authorization. The focused Web renderer and stream tests passed seven checks. The broader Article, Snapshot and stream rerun passed 478 tests across 49 files with two Vitest workers and a 90-second setup deadline. The initial broader run reached the default Nuxt setup deadline. API and Web type checks, targeted lint, strict OpenSpec validation and whitespace checks were exercised. The API generators completed using local fixture configuration and left no tracked generated changes.
- The Codex change review caught apostrophes inside single-quoted French, short foreign text in Simplified Chinese, unexpected Chinese script tags, and retention of source marks in bilingual. The selected Claude CLI review used `claude-opus-5-5`. Its response envelope reported `claude-opus-5.5` and the billing metadata grouped it under canonical `claude-opus-5`. The follow-up review confirmed the completion stream, exact source echoes, original neighbor context and partial persistence. The renderer retains its existing mark ownership and now projects eligible marks onto unchanged rows in bilingual.
- On 2026-12-17, the requester tried the reopened local preview, accepted the same-language and partial-resume behavior, and authorized updating PR #838. No changes were requested during acceptance. The preview used an isolated Pro account, simulated R2 and locking, and deterministic model output. Production bindings, live provider outputs, billing and physical-device gestures were not exercised.

## Model reviews

- **DeepSeek Flash**, quick change review. No Important findings reported. Generated route and provider registration were checked against existing generator output and the per-request provider pattern. Matching now uses source content and occurrence. The partial status remains the expected UI for locally unmatched text.
- **Claude Opus 5.5**, boundary review. Kept full account language tags, bounded model concurrency and timing, and moved alternate markup parsing into an inert template until selected. Source matching now survives shifted paragraph ordinals. Verified the repository's Prisma cascade in PostgreSQL and added a guarded write against the live bookmark row. This repository uses Prisma-managed relations. The route returns NDJSON and the client clears an old match count when its source changes.
