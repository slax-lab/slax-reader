# Design

## Context

The existing public list loads ten items per request. Each row points to `/b/{uuid}`, which deliberately uses `noindex`. The legacy `/c/{code}/{cid}` converts a Collection bookmark ID into a redirect. The new route can use the public code and the same user-bookmark UUID as the standalone article.

## Goals / Non-Goals

Keep deep links, neighboring navigation and search independent of the old pagination. Preserve existing Web typography, article processing, account actions, language preferences and hosting rules. Avoid a new store, persisted reading history, additional translation work, database migrations, a new HTML cache or changes to old entry points.

## Decisions

- Use one public route with the existing optional language prefix and register it for anonymous navigation and deployed SSR. Let the URL select the document. Use normal links with client navigation, a stable directory and article-specific data. Keep scrolling on the document so reader text reflow and browser history can use the existing Web behavior.
- Reuse the public Collection and article access checks. A compact directory read can select identifiers, localized titles, dates and sources in publication order. Avoid serial scans of ten-item pages and fetching every article body. Resolve public membership before exposing the selected article. Keep private account controls separate from the public projection.
- Reuse the HTML reader, its server processors, Web tokens and existing controls. Match the approved two-column desktop and use an accessible drawer through 768px. Keep the content in the same document for reading and search. A standalone iframe would introduce a second toolbar and hide the article from the parent document.
- Give each valid language variant its own clean canonical address, localized metadata and alternates. Use the existing sitemap source to seed eligible Collections with a public article and ordinary article links for traversal. This keeps discovery bounded without enumerating every saved bookmark in one sitemap response. Keep errors out of the index and retain site-wide environment controls.

## Risks / Trade-offs

- Stale, closed or mismatched links → Resolve membership on entry and on selection and use public access for the document even if a reader has a privileged account.
- Large Collections → Transfer only directory fields and the selected body. Keep the initial article and links readable without JavaScript.
- Slow or absent article content → Separate unavailable articles from service errors and let the reader retry. Never fall back to a different article at the requested URL.
- Google selects its own canonical and indexing outcome → Verify discoverability, response status, directives and document text locally. No production submission is part of this change.

## Migration Plan

Deploy any additive internal read support before the Web route. Roll back the Web entry and sitemap additions first. No data migration is required.
