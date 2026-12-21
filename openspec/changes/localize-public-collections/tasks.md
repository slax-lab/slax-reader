# Tasks

## 1. Reader publication contract

- [x] 1.1 Add optional Collection and owner-bookmark translation storage and generated outputs. Exercise migrations against existing untranslated records and verify generated files are current.
- [x] 1.2 Implement exact publisher API operations, ownership checks, validation, read coverage and source-aware merging. Test ordinary keys, cross-owner IDs, invalid locales, duplicate submissions, stale sources and alias changes.
- [x] 1.3 Extend authorized Collection, discovery, article and subscribed Web projections. Compare old and new fixture IDs, ranking, counts and subscription eligibility. Test closed and deleted cases and compatibility with missing fields.

## 2. Companion collector change

- [x] 2.1 Work on a separate collector branch. Add reviewed Collection copy and a bounded title translator with tests for same-language, mixed-language, names, numbers, empty and malformed output.
- [x] 2.2 Connect verified HTML, URL and PDF publication. Exercise the reader delivery tests with timeout, old API, replay, recapture, pending visibility, delayed star, beta, Reader-only and Telegram paths. Confirm no duplicate publication or send.
- [x] 2.3 Add scoped backfill and dry run. On isolated fixtures verify preview performs no model calls or writes, interruption resumes, repeat runs skip current values and both outbox configurations preserve delivery state.

## 3. Reader Web

- [x] 3.1 Add scoped language routes, preference resolution and public access matching. Test explicit versus automatic language, anonymous and signed-in visits, exit to private pages, agreement routes, legacy redirects and external shortcuts.
- [x] 3.2 Add accessible Discover and Collection controls and localized display fields. Test keyboard switching, bilingual filtering, missing fields, drawer, lead and strip cards, subscription feed and reader title on narrow and wide layouts.
- [x] 3.3 Propagate the public language across links, sharing, pagination and return paths. Test Back, scroll, selection anchors, payment return, subscription, login and event attribution. Preserve existing body translation behavior and permissions.
- [x] 3.4 Update SSR, metadata, sitemap and both sides of cache handling. Extend discoveryCache and shareCacheIsolation tests for explicit and automatic routes, theme, credentials, stale titles, revocation and offline reopening.

## 4. Integration and review

- [x] 4.1 Run affected builds, type checks, generation checks, automated suites and openspec validate --all --strict. Record versions, commands and outcomes for both repositories.
- [x] 4.2 Run a collector-to-Reader publication against isolated services. Compare multilingual and legacy journeys with a pre-change fixture baseline, including failure and rollback. Record observed results and gaps in validation.md per docs/DEFINITION-OF-DONE.md.
- [x] 4.3 Prepare a live Web environment with both languages and test themes and responsive layouts per DESIGN.md. Obtain and record human hands-on acceptance of the implementation and reverify adjustments before opening the PR.
- [x] 4.4 Assess indirect package impacts and ask about versions for affected apps before commit, push or handoff. Complete all REVIEW.md passes, resolve Important findings and verify the Reader PR targets dev with the change ID, test evidence and companion revision.
