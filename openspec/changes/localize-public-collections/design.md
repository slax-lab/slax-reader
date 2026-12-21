# Design

## Context

Reader baseline 550e73c2 uses unprefixed Nuxt i18n. Discover builds previews from the alias or captured title in contentRecommendation.ts. Anonymous HTML varies by host, language and theme. Public article HTML uses a UUID visitor key with a fresh snapshot check. Subscription views read local Collection metadata. The existing AI snapshot work is on a separate branch at inspection time.

Collector master 1407a6e matches its remote. In local/curation/reader_delivery.py, save_article submits HTML, captures URLs and uploads PDFs through three different APIs. URL capture discovers the saved ID later. The delivery loop verifies owner and content before starring, then polls for public visibility and star confirmation. Recent changes include independent delivery retries, URL normalization and delayed star visibility. A change confined to bookmark/add would miss two paths.

## Goals / Non-Goals

Support an additive publisher contract and consistent Web presentation without a coordinated cutover. Keep the existing account, sharing, pricing, telemetry, ranking, Telegram copy, capture and body-translation policies. Keep other clients compatible with absent or additional data. No production backfill or deployment is part of PR verification.

## Decisions

1. **Use the verified publication as the unit of work.** After capture checks, before the first star, translate the effective Reader headline under a short timeout using the collector's configured model client. Include available editorial context only when needed, keep names, numbers and qualifications, and validate the output as plain text. A rejected or unavailable result leaves the original usable. Retries use the current Reader result to skip completed work. Do not add a blocking delivery stage. Use the same operation for missing translations on already published records. Preserve both outbox backends, Reader-only mode, beta routing and the Telegram pause. Group historical work in bounded batches rather than waiting for a live batch to fill.

2. **Keep copy scoped to the owner.** Add nullable JSON translation fields to sr_user_collection and sr_user_bookmark via the repository migration process. Store per-field source and values for en and zh. Bind each title to the same effective alias or title used for display, with consistent entity decoding. On a mismatch, ignore only that field. Keep base columns and snapshot HTML intact. Avoid URL-wide storage because owners can choose different titles. Use reviewed Collection configuration keyed by public code and preserve source branding by default.

3. **Expose narrow publisher writes.** Add exact POST operations for Collection copy by code and title copy by owner bookmark UUID under the publisher API. Use existing API-key authentication, configured publisher membership and owner checks. Validate supported locales, lengths and current source before merging supplied fields. Return current translation coverage on authorized publisher reads for replay and backfill. Regenerate affected routes and contracts. Expose only effective optional translations alongside existing read fields. Reuse existing gated subscription projections and local reads for Web. Do not expand subscription membership or lookup scope.

4. **Scope routing to public pages.** Reuse existing pages for explicit en and zh aliases, including /{lang}/c/{code}/{cid}. Keep global no_prefix and embedded agreement routes. Use one parser and link builder for SSR, client navigation, auth allowlisting, session recovery, share actions, analytics and offline matching. Preserve query, hash, page, click behavior and existing external redirects. For public pages use the explicit language, then a browser-local public switch choice, existing locale preference, supported browser language, then English. An explicit visit must not write the global language cookie. Scope the override to public presentation and restore normal language on exit. Keep filter and scroll state across switching and navigation history. Use existing accessible Web controls beside theme or page actions.

5. **Keep ranking language-independent.** Attach optional copy to the existing authorized pool and select at display time. Include original and localized values in local filtering. Apply the same resolver to the feed, article title and page metadata. The collector publishes translated titles and reviewed Collection names and descriptions. Reader selects the published value for each field or falls back to its original. Public language selection leaves article body and podcast translation settings, targets and controls unchanged.

6. **Match HTML to its URL.** Use the same locale resolution in SSR and both cache directions. Version Discover keys and include route variant, host, language and theme. Separate article variants and include effective display metadata in freshness decisions. Maintain credential bypass, fresh authorization, revocation and offline rules. Emit self canonical, reciprocal hreflang, x-default, localized social and structured metadata, and page-aware pagination. Include eligible variants through the existing sitemap policy.

## Risks / Trade-offs

- Additional publication latency → bound live translation time, record misses and repair separately. Never convert a translation error into a failed capture.
- Reader and collector can roll out separately → old payloads remain valid and missing APIs degrade to source copy.
- Shared public pages have several path checks → test actual SSR, hydration, redirect, offline and cache behavior together, including unprefixed routes.
- Existing unarchived cache, article and Collection work → preserve the merged behavior, keep the two additive capabilities independent and recheck the latest dev before review.

## Migration Plan

Deploy nullable storage and Reader compatibility first. Enable publisher configuration on a test Collection, then enable collector writes. Compare preview counts before a separately authorized historical run. Resume by current coverage. Roll back by disabling collector writes first and using original fields in Reader. Invalidate affected HTML variants, retain optional data and keep already distributed language links routable.
