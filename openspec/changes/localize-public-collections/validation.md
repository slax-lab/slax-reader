# Verification on 2026-12-21

## Requested outcome

**Partial in an isolated environment.** The requester asked for publisher-managed
Collection copy and publication-time headline translation, with language URLs,
switching and existing sharing and delivery behavior preserved. The running
Reader showed localized pages and real stored coverage from the companion
collector. The live model, production credentials, production data and outbound
delivery were deliberately excluded.

The requester personally exercised the implementation on 2026-12-21 and
accepted it before PR creation. On local Nuxt port 3523 they searched for
Field Notes in Chinese Discover, switched to English, opened the English
Collection on page two, switched back to Chinese, opened an article and checked
sharing. No adjustments were requested. The optional discovery demo was
declined. The requester chose to retain the Extension version for the shared
Reader URL parser. CLI and Mobile do not consume this parser.

## Running checks

- Reader base `550e73c2`. Applied the previous schema to isolated PostgreSQL 17,
  inserted untranslated data, generated the nullable JSONB migration with
  `pnpm api -- gen:diff --name publisher_localization` and ran
  `pnpm api -- migration:local` with local configuration. Existing originals
  remained readable with null translations. No production migration was run.
- Companion `slax-collector` branch `feat/localize-public-collections` at
  `32955f94722705e86f4d6e3e97c7961a762afb9c`, verified on the SSH remote.
  On local outbox fixtures, preview reported 14 missing headlines and two
  Collection fields. Applied deterministic translations through the Reader
  service to PostgreSQL. A repeat found 14 current titles. Checked SQLite
  and PostgreSQL outbox state without resending a publication. The HTTP
  fixture supplied publisher identity and called the actual service and
  repositories. Model output, external capture, Telegram and storage bindings
  were test doubles. The queue tests cover the pre-star call, replay,
  unavailable API, timeout and recovery. This was not a live crawl.
- Served Nuxt with 14 fixture articles, local Collection and Discover reads,
  synthetic visitor metadata, article body, account and recommendation inputs.
  Compared 12 HTTP responses across bare, English and Chinese Discover,
  Collection pages one and two, and article routes with conflicting cookies.
  Checked rendered titles, document language and canonical URLs. The
  unprefixed article retained its upstream canonical. The explicit pages
  kept their own canonicals.
- Ran Chromium in a disposable container with external page requests blocked.
  Compared the Discover page from the base revision against Chinese Discover
  on the same fixture, 1280 px and light theme. The lead and strip changed
  language while the publication IDs and count stayed the same. Enter on
  the switch preserved the Field Notes query. Back restored Chinese. A
  subsequent bare Collection loaded in English with the ordinary locale
  cookie still Chinese. Switched page two back to Chinese and verified the
  canonical kept page two and article links used the Chinese prefix.
- Checked the three public surfaces at 1280, 768, 375 and 320 px in light,
  dark and e-ink. No horizontal document overflow in 36 checks. Direct
  narrow article loads showed a Vue hydration warning for the existing
  responsive layout class `h5-mode` on both bare and prefixed URLs. Titles
  and document languages matched after hydration. No changes to the
  separate snapshot layout or its breakpoint behavior.
- Local review covered bugs, security and OpenSpec compliance. Corrected
  source matching for encoded titles, isolation of the locale restored on
  exit, and a client canonical override that dropped pagination. Repeated
  the affected checks. Reviewed exact publisher authorization, ownership,
  source validation, credential bypass, anonymous cache freshness, offline
  eviction and additive migration compatibility. No outstanding Important
  findings identified locally.

## Automated checks

Node 24.24.0, pnpm 11.25.0, OpenSpec 1.13.1 and Python 3.12.14.

- `pnpm api -- typecheck` passed. Targeted `pnpm api -- test` passed 160
  tests in 10 suites covering publisher copy, discovery, recommendation,
  access, API keys, URL recognition, layering, PowerSync and ordering,
  including real PostgreSQL read pagination with `RUN_COLLECTION_READ_SQL=1`.
  `pnpm api -- build` passed Worker dry runs.
- `pnpm api -- gen:all` hit a filesystem permission error removing its
  Worker scratch directory. Ran the remaining cron, consumer, router and
  DI generators and formatting separately. Regenerated Worker types with
  the same generator in a temporary directory and compared the formatted
  output byte-for-byte. Repeated router generation with no drift.
- Web targeted `pnpm test` passed 274 tests in 21 suites including routing,
  auth, local subscriptions, Discover, Collection, cache isolation, offline
  reader, PDF, share and analytics. `pnpm exec vue-tsc --noEmit -p
  .nuxt/lpc/tsconfig.app.json` and `pnpm build --extends ../../.local/build`
  passed using isolated Nuxt build and output directories due to workspace
  cleanup restrictions. Changed-file ESLint reported warnings and no errors.
- Extension `pnpm test` passed 181 tests with 6 skipped. No package release.
- Collector `python -m unittest local.test_reader_localization
  local.test_reader_telegram local.test_reader_markup` passed 17 tests.
  Pytest publication configuration and sidecar storage suites passed 45
  tests with local keychain lookup stubbed out.
- `openspec validate --all --strict` passed all 208 items. Both staged
  diffs passed `git diff --cached --check`.

## Limits and rollout

No paid translation quality or latency check, real login, checkout, live
subscription sync, installed Extension, deployed CDN, actual offline device
or production rollback was exercised. Login, subscription, failure, cache,
revocation and offline behavior have automated or fixture coverage only.
The public language choice does not grant or initiate body translation.
Apply the nullable migration, deploy Reader and its sync projection first,
then deploy the collector. Preview reviewed Collection copy and historical
titles separately before authorizing writes. Stop collector attempts first
for rollback and retain the original fields and public URLs.

## Follow-up checks on the subscription fallback

The initial full Web run found a stale Inbox link expectation. Tracing this
route also revealed that the REST fallback dropped Collection copy and
returned the storage form of headline translations. Corrected both mappings
and the public article URL. Preserved the original list ID, membership
checks and entry attribution. Rechecked bugs, authorization and compliance
before pushing. This implements the same accepted behavior with local
synchronization disabled.

- Web `pnpm test` passed 3,763 tests with three skipped after the correction.
  The Inbox integration case now checks an English name from a Chinese source
  and the English Collection link. Web type checking passed again.
- In a rolled-back local PostgreSQL transaction an active subscriber received
  the Chinese Collection name and description and 14 articles with effective
  headline values. Deactivating the subscription returned no articles.
- API type checking and the 11 targeted suites including Collection policy
  passed 171 tests. The broader local run passed 4,793 tests, skipped 174
  and failed 90 across seven setup, tool environment and command suites.
  Filesystem permission errors affected temporary fixtures and the local
  configuration differed from CI. The initial GitHub API job passed its full
  generation, lint, type check and test steps. Check the current PR head
  separately for the final CI result.

## Review of bd8a8500

The first automated review's Important subscription finding is addressed by
`6445cc8c`, including the REST data and integration checks above. All six CI
gates and configuration checks passed on that revision. The review also
identified three smaller issues. The fork attribution link now keeps the
active language, Discover searches the original object for each displayed
Collection, and whitespace-only aliases fall back to the bookmark title for
both source comparison and publication. After these adjustments the API
and Web type checks, 171 API tests, 97 affected Web tests and 12 local
server-rendered variants passed. Rechecked link destinations, alias fallback,
filtering and the authorization boundary in the three local review passes.

Frontend CI on eae74251 caught an additional integration expectation for the
source link inside BookmarkArticle. Its i18n mock returned a plain object
where the template expects a Vue ref. Updated the test double and expected
English link. All 21 tests in the article and attribution pair passed. This
follow-up changes tests and evidence only. The displayed implementation is
unchanged.

## Review of the follow-up

Commit 36be006b addressed the Important CI evidence finding from the second
review. The complete local Web rerun passed 3,763 tests with three skipped,
and all six GitHub application gates passed on that revision. Addressed the
remaining two review notes by keeping original REST data reactive to locale
changes and carrying the locale through owner sharing in Collection management
and the starred prompt. Rechecked the cached Inbox from English to Chinese,
including its target URL, and both owner share actions in the component
harness. All 95 affected tests, the Web type check and a further full local
Web run (3,763 passed, three skipped) passed. No real owner account or
production publishing session was used. Local review of the follow-up found
no change to authorization, subscription eligibility or source copy.

## Review of b04bfb37

The Important cache finding was reproduced by comparing a bare visit with
a manual preference equal to the browser default. Both render the same
language but only one restores a previous locale. Shared the override
resolver with the route middleware and included the restoration state in
both cache keys. Added regression tests on bare Discover and article URLs.
The current snapshot contract also describes the translation fields, legacy
localized redirects suppress the in-app browser tip, and offline records
resolve the headline at reopen time.

Web rerun after the correction passed 3,768 tests with three skipped,
including the new cache, offline and redirect cases. Contract and Vue type
checks, the Web build, changed-file lint (one warning), and all 12 HTTP
variants passed. Also served both matching-preference cases from a fresh
Nuxt process. Local review covered cache reads and writes, untrusted cookie
values, old offline records and the accepted language behavior. No unresolved
Important finding identified locally. The collector writes fields serially.
Concurrent independent writers to the same JSON column can still lose a
partial update. Rerun coverage repair to recover missing values.

## Review of 23b8a5d8

Reproduced the subscription filter issue with a failing BookmarkCell test.
The REST row included an English translation but the card showed the source
alias. The filtered list now resolves its headline and accessible link name
from the selected language, with the existing alias and title fallback.
The editor and ordinary bookmarks still use the original data.

On 2026-12-21, ran Nuxt with a temporary fixture mounting BookmarkListContent
and two synthetic REST rows. In Chromium at 1280 and 375 px, switched the
virtualized subscription list between English and Chinese, checked both
link names, verified fallback for a missing English title and switched the
same rows to Inbox. At 1280 px the editor opened with the original alias.
The 375 px server-rendered fixture warned about the responsive text-mode
class during hydration. Both titles and labels passed after mount. No live
subscriber login or production sync was exercised.

All 56 BookmarkCell tests passed. The full Web suite passed 3,770 tests
with three skipped. Changed-file ESLint, Vue type checking and all 208
strict OpenSpec checks passed. Local Bugs, Security and Compliance review
confirmed the display-only change is scoped to subscription rows and
renders plain text without changing eligibility, writes or navigation.

Two review findings were assessed without changing versions.

- The Web plugin passes AppSchema to PowerSync. The installed SDK calls
  updateSchema during initialization, which executes powersync_replace_schema
  before readiness. A local data version bump would call disconnectAndClear
  and risk losing pending writes. This was checked in source, without a
  device upgrade test.
- The requester accepts original copy while older Discover entries refresh.
  Missing translations are optional. The first request after ten minutes
  can still serve cached data while scheduling a refresh. Redis retains
  entries for up to 24 hours.
