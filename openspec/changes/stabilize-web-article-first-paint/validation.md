# Verification

The change requester approved the December 20, 2026 plan in conversation. This record covers Web only. The image timing handler and document observations belong to the separate diagnose-public-article-lcp worktree. The production reference is #890. Web implementation started at dev 550e73c2f. All browser experiments use local responses and isolated data. No release or cache purge was performed.

## A. Text paint

Compare separate production-profile archives of #890, unchanged dev and a dev experiment using async imports for GetSubscribeModal, UpdateNotice and InAppBrowserTip in the default layout and promotion host. These builds exclude the WeChat patch. No-script coverage found zero used bytes in all three sheets on all three paragraph fixtures. JavaScript-enabled baseline traces also found no matching rules from them. Entry and reader appearance rules were used.

The test rebuilt visitor content from eight public responses and 15 image assets, removed generated wrappers, markers, image hints and injected challenge scripts, and added a synthetic formula control. The Nuxt Pages builds ran in workerd with substitute metadata and isolated R2. Record the first visitor store and next hit separately, then replay compressed responses and images on two loopback origins. Block external traffic and service workers. Each timed visit used a fresh Chrome mobile context at 390 × 844, DPR 2, CPU 4× slowdown, 150 ms latency and 200,000/90,000 bytes/s download/upload. Match warm visitor HTML and alternate baseline and variant after warm-up. Observe until one second after hydration. Cold and warm traces across all three builds were collected separately.

All times below are milliseconds. The two medians in each column run from document first byte to the last blocking sheet or to the final LCP. A positive paired difference means the experiment was faster. The first two pairs for 03b702e6 overlapped a type check ending at 13:00:25 local time. Their observed times were 906/924 and 921/880. Exclude both by timestamp before collecting replacement pairs. Use pairs 3–7 for this page and pairs 1–5 for each other page.

| Fixture | Last CSS, dev → trial | Final paragraph, dev → trial | Median paired improvement | Faster pairs | Settled height |
| --- | --- | --- | ---: | ---: | ---: |
| 03b702e6 | 553 → 513 | 870 → 866 | −43.8 | 2/5 | 3,384 px |
| 76eecb79 | 561 → 511 | 870 → 876 | 49.5 | 3/5 | 8,082 px |
| 754e56b3 | 551 → 498 | 785 → 730 | 50.8 | 4/5 | 5,312 px |

**Decision.** Discard the experiment. It reduced the blocking set from 13 to 10 sheets and from 43,778 to 40,163 gzip bytes. No page achieved a 150 ms median improvement. All 30 included visits kept the same winning paragraph by tag, index and text, hydrated successfully and had no page errors. DotLoading finished last in all 30. There was one large pre-LCP layout on the first fixture. Independently inlining either entry or reader appearance still showed a single large layout. These observations do not identify a rule that causes repeated full layouts. No CSS or async component change ships.

The simulated WeChat browser displayed a styled 366 px prompt on its first visible frame and could dismiss it in both builds. No-script controls retained 3,384 px article height on the first fixture and a single visible formula with 1 px absolute MathML and 94 px visible math. After rejection, one additional matched run per control retained final content and article height on the title, long text, podcast, Mole, image and synthetic formula fixtures. These functional checks could overlap builds and do not establish a speedup. The experiment did not exercise a live promotion, restored account position or update flow.

## B. WeChat layout

The public db7206ff response contains a leading metadata paragraph below two wrappers. The original page occupied 207 px there before the client hid the paragraph. The change reuses the parsed article tree, preserves the paragraph and annotates the eligible opening in the rendered copy. It keeps source content intact. A no-script browser probe reproduced ordinary inline display overriding the hidden attribute. The first implementation used a scoped style. Claude Opus 5.5 identified a remaining inline important override, which also bypassed the older client fix when the hidden attribute was present.

The local browser used the same public fixture across releases. On #890, the no-script header was 207 px tall and the loaded image moved from y=564 to y=357 after hydration. On unchanged dev it was 30 px tall and the image moved from y=387 to y=357. The intervening line-break handling changed before this patch. Only the residual movement belongs to the comparison against dev.

The first build also left an already hidden paragraph with an inline block display visible. Both failing controls occupied 30 px before and after hydration in the production-profile local replay. The revised logic preserves the original style attribute and appends a fixed final display declaration in the rendered copy when needed. The client also handles old HTML, including content with an existing hidden attribute. The direct text guard is now explicit in the delta spec.

The mobile browser uses Chrome at 390 × 844, DPR 2, fresh contexts and blocked service workers. The local production-profile Cloudflare Pages bundle runs in workerd. The test reconstructs the body and visitor metadata from a public response, stripping the presentation wrapper, loading hints and generated markers. A local R2 bucket and metadata service replace production dependencies. The image server uses downloaded public fixture bytes. The fixture lacks production analytics bindings. Visit tracking and authenticated account operations are outside this replay.

**Verified on the original fixture in the revised production build.** In five store/hit pairs at native local speed, the first measured and final frame kept the paragraph at zero height and the loaded image at y=357 with height 202 px. All ten returned 200, retained the same IMG candidate and high priority, hydrated without a page exception and reported zero layout shifts. Disabling JavaScript also gave zero metadata height. The article remained readable after a forced 404 image response. The test opened the image preview. A synthetic saved range in the first real section was drawn, cleared and redrawn through the actual Web selection renderer without changing visible text. This verifies local rendering only. Light, dark and e-ink theme attributes at 320, 768 and 1,200 px kept the metadata hidden and the following section visible.

The local worker also served seven synthetic scenarios with JavaScript disabled and enabled, for 14 checks. The inline important, existing hidden plus unquoted display, ordinary block display and copyright fallback cases each yielded zero header height. The mixed prose, unrelated lookalike host and conflicting marker cases each retained 30 px of visible opening text. The same first build had failed both important and existing hidden cases.

**Slow image limitation.** Adding 1,100 ms to image responses separately caused a 0.1044 shift as the image grew from zero to 202 px. Header height remained zero. Three extra delayed replays reproduced the shift. Three diagnostic replays reserving the known aspect ratio with CSS reduced the largest shift to 0.00073 but switched the final candidate from SECTION (268–572 ms) to IMG (1,224–2,200 ms). These are local sensitivity checks with an artificial delay. The ratio variant is excluded because it changes the winning content and worsens observed LCP under that condition. The 0.10 goal is met on all normal runs and missed on the delayed image. Investigate image wait before revisiting reservation.

## Checks

- The six Web suites for hydration, article loading, WeChat headers, images, image priority and BookmarkArticle passed 210 tests with one worker after the review fix. Run from `apps/web` after Nuxt preparation with `pnpm exec vitest run --maxWorkers=1 --hookTimeout=120000 tests/unit/components/Article/article-hydration.spec.ts tests/unit/components/Article/article-loading.spec.ts tests/unit/components/Article/processors/wechat-header.processor.spec.ts tests/unit/components/Article/processors/image.processor.spec.ts tests/unit/utils/articleImageLoading.spec.ts tests/integration/components/Article/BookmarkArticle.spec.ts`. Four suites had timed out during concurrent builds. The earlier run is excluded.
- The Miniflare HTMLRewriter and restored-markup checks passed six cases including the public fixture. ESLint passed for seven changed files and the Web app passed vue-tsc.

- `node config/nuxt-command.mjs build` with production profile, isolated bindings and local placeholder URLs passed. `pnpm exec vue-tsc --noEmit -p .nuxt/tsconfig.app.json`, changed-file ESLint, `git diff --check` and `pnpm exec openspec validate --all --strict` passed.

## Review

Two independent read-only Claude Code sessions reported model `claude-opus-5.5`. The boundary review found the inline display regression in the first implementation. It also requested an explicit mixed-prose scenario and consistent API evidence. The revised implementation addresses the regression and the mixed prose rule is recorded in the Web delta. The API verification distinguishes the initial and final test counts and states the timing boundaries. The fast review of the resulting runtime and test diff found no Important issues in Bugs, Security or Compliance. Its task-tracking note is handled by recording the control results before closing task 1.2.

The local review used `stabilize-web-article-first-paint` for Web and `diagnose-public-article-lcp` for the API. The rendering code inserts fixed text at parsed offsets, preserving saved sources, visible prose and access controls. The diagnostic retains the existing image I/O and response handling. It exposes no additional client headers or request contents. The review found no new dependencies or unreviewed delivery changes.

## Hands-on acceptance

On December 20, 2026, the change requester exercised the local Web comparison and confirmed acceptance in conversation before the draft pull request. The first playback showed a network error because the loopback replay lacked a response for the anonymous highlights request. The local fixture now returns an empty highlights list for the sample articles and acknowledges analytics without forwarding it. The replay harness adjustment is local only. Chrome verified clean initial navigation and playback across the release, dev and fixed builds, reproduced the same toast by failing just the highlights request, and confirmed recovery when the request was restored. The requester then confirmed the replay looked correct. The comparison and image preview were rechecked after the harness adjustment.

## Scope

The requested WeChat first-paint layout is verified in the local public article replay and accepted by the requester. The original production LCP and CLS targets require a released build, convergence and sufficient natural traffic. Field gains and live authenticated flows remain unverified.
