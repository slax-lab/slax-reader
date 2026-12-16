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

## Model reviews

- **DeepSeek Flash**, quick change review. No Important findings reported. Generated route and provider registration were checked against existing generator output and the per-request provider pattern. Matching now uses source content and occurrence. The partial status remains the expected UI for locally unmatched text.
- **Claude Opus 5.5**, boundary review. Kept full account language tags, bounded model concurrency and timing, and moved alternate markup parsing into an inert template until selected. Source matching now survives shifted paragraph ordinals. Verified the repository's Prisma cascade in PostgreSQL and added a guarded write against the live bookmark row. This repository uses Prisma-managed relations. The route returns NDJSON and the client clears an old match count when its source changes.
