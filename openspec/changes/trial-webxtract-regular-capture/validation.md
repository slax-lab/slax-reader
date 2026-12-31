# Verification — 2026-12-31

## Requested outcome

Verified locally: private regular saves by authenticated Beta members use the Slax Webxtract fork at `30490421b3f5bb283a71f0577dea7a210b3846c9`. No Reader comparison, scoring or fallback runs for those saves. The change requester explicitly excluded dedicated sources such as Twitter/X and expects Go's Further Reading section to be removed.

## Running capture and readback

Used a temporary extension of the local HTTP smoke harness with two isolated signed accounts, Edge, Core, the real Crawl Workflow, disposable PostgreSQL, D1 and local R2. Only the first account matched `WHITE_EMAILS`. Fetched the following public pages with curl and submitted their HTML to `/v1/bookmark/add`. Polled the stored capture status, then independently read the owner HTML through `/v1/bookmark/content` and checked the paired R2 objects. PDF probes, external moderation, vector and validation admission were local fixtures. Validation admission recorded the presence and source of a score. Removed the temporary harness changes after the exercise.

- [MDN Closures, zh-CN](https://developer.mozilla.org/zh-CN/docs/Web/JavaScript/Guide/Closures): Beta saved 10,861 text characters, 25 links and all 28 code blocks. Compared each block to the original ignoring whitespace; the definition, first heading, `init()` and final paragraph survived. This caught the old input regex removing `type="text"` in an escaped code example. The trial now sanitizes the extracted HTML instead. The control account independently saved the same URL with Defuddle selected, 11,773 characters and a different bookmark and object key. Opposite trial flags submitted by the clients had no effect.
- [Go Slices](https://go.dev/blog/slices-intro): 9,724 text characters, 26 code blocks, five images and the closing exercise. Further Reading was excluded as requested.
- [How to Do Great Work](https://www.paulgraham.com/greatwork.html): 67,190 text characters, 29 links and one image. Opening, middle and ending markers were present in both HTML and text.
- Empty inline HTML reached `failed` with neither body key published. An `/add_url` request with a fixture provider returning a JavaScript notice then a rendered page saved the recovered article. Every successful Beta capture reached validation admission without a quality review.

## RSS dispatch follow-up

Verified the review finding on `7a7dcb19`: a pending RSS save had no trial decision. The existing job query now returns the current account email and private owner in the same round trip. Dispatch checks each job with the Beta allowlist and passes only the decision to the Workflow. The deterministic RSS Workflow ID and acknowledgement path still apply.

- A temporary local HTTP probe seeded one RSS entry for MDN Closures and two subscribed, RSS-enabled accounts. Both called `POST /v1/rss/entries/:id/save` with opposite client flags. The captured Workflow inputs showed `true` for the Beta owner and `false` for the control, with no email field. Validation admission observed no score for the Beta owner and Defuddle for the control. Both owners read 28 code blocks through `/v1/bookmark/content`; the Beta body retained the definition, first heading and `init()` example. Repeating each save returned the original UUID and `already_saved`.
- Seeded two more pending RSS jobs and invoked the scheduled dispatch path together without a request identity. Both reached success with the same per-owner decisions and the outbox emptied. The local Workers, PostgreSQL, D1 and R2 were real. The provider fixture replayed freshly fetched MDN HTML; PDF probes, moderation, vector and validation admission were fixtures. Removed the temporary probe before the final suite.
- The three new or extended RSS checks failed before the fix and passed afterward. The focused RSS, dispatch, parser and layer suites passed 157 tests. Repeated API generation, typecheck, lint, build and strict OpenSpec validation passed.

## Checks

- Frozen installation for the API, contracts and workspace root passed. Installed browser and Node bundle Git blob IDs matched the fork. `pnpm api -- gen:all` produced no tracked generated changes.
- `pnpm api -- typecheck`, `pnpm api -- lint` (0 errors, 316 warnings), `pnpm api -- build` (six dry runs) and `pnpm exec openspec validate --all --strict` passed. Only Core included `webxtract/dist/browser.js` in the Worker build metadata.
- `pnpm api -- test --silent`: 5,009 passed, 190 skipped, including all layer checks. The targeted dispatch, Workflow and parser suites cover missing membership and context, owner mismatch, imports, older jobs, inline and remote saves, browser recovery, unsafe markup, fragments, empty input, exceptions, and dedicated X routing. Tests spy on candidate selection, legacy extraction and completeness scoring; all three stay at zero on trial success and failure. The sync dispatch test checks forwarding of the authenticated context.
- `pnpm api -- test:http` passed with the Wrangler update banner suppressed in the isolated subprocess environment after its network request delayed D1 shutdown. The standard historical migrations ran.
- `pnpm api -- test:integration:local`: nine checks passed; `collectionReadPagination.integration` failed with `this.readableCollectionBookmarks is not a function` at `dbBookmark.ts:1217`. Reproduced independently on clean base `6e9b4ccd`. Its fixture uses `Object.create(BookmarkRepo.prototype)` and skips the instance field initializer. This is separate from regular capture.
