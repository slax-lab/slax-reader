# Proposal

## Why

A visitor entering a public article has to leave it to browse other writing in the same Collection. A dedicated address can keep the curator's directory beside the article and let search engines discover public articles without changing existing Collection links.

## What Changes

- Add `/cp/<collection-code>/<bookmark-uuid>` and the existing Web language variants `/zh/cp/…` and `/en/cp/…`. Use the public Collection code and the article identifier already used in `/b`. Keep `/c`, its legacy redirect, Inbox, Discover and the existing `/b` indexing policy unchanged.
- Show Collection details and a searchable, independently scrollable directory beside the article. Support an active link, preceding and following articles, a collapsible directory, ordinary browser history and a narrow-screen drawer. Preserve the source, reading preferences, subscription, save and share actions with existing Web controls.
- Serve the current public article, directory links and localized search metadata in the initial HTML. Use ordinary links and the existing sitemap infrastructure for discovery. Only current public members of an open Collection qualify. Unavailable content and errors do not become indexable pages.
- The requester chose to retain the existing sitemap eligibility rules. Add a single unprefixed reader entry for the newest readable article in each qualifying Collection and expose the remaining articles through ordinary directory links.

## Capabilities

### New Capabilities

- `web-public-collection-reader` covers this additional public reading route, its selection and navigation model, bilingual rendering, public access and indexability.

### Modified Capabilities

None. The existing public list, standalone reader and subscription contracts retain their behavior.

## Impact

Reader Web routing, localized messages, public reading components and search discovery. A narrow internal content read can supply the public directory beyond the first ten entries and reuse the existing public access policy. No schema migration, new dependency, new authentication flow or app release is planned.

## Requirements demo approval

On 2026-12-30 the change requester, acting as product owner, approved implementation of the clickable local sample. The requester had clarified that the old list stays intact and a separate `/cp` article should be discoverable by Google. The sample opened on the third of twelve entries. It showed the curator, description, subscription, title/source lookup, current article, adjacent links, collapse and restore, reading settings, source link, save and sharing. On narrow screens, the article opens first and choosing a row closes the directory.

The sample covered illustrated and text-only entries, selection, empty, unavailable, loading, retry and disabled boundaries, including day, night and e-ink on desktop, the 768px transition and down to 320px. It used fictional data and simulated account actions. The requester approved that structure with no visual revisions and required a minimal implementation, thorough testing and English and Simplified Chinese compatibility. These conditions are reflected in the scope and verification tasks. This approval authorized implementation. The separate hands-on acceptance is recorded in `validation.md`.
