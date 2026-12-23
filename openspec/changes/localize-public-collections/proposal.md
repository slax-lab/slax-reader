## Why

Readers can open a curated article only after they understand its headline. Today a shared Discover or Collection URL cannot promise the same language to its recipient, and the publisher delivers one title even when the reader would prefer another.

## What Changes

- Give Discover and public Collections an English and Simplified Chinese switcher for visitors and members. Support explicit `/en` and `/zh` paths through Discover, Collection pagination, legacy article redirects and public article reading. Keep all existing links and account preferences working.
- Render translated Collection names, descriptions and headlines wherever these publications appear on Web, including the subscription feed. Search Discover in either language. Keep the same ranking, items, subscriptions, access checks and original titles.
- Let configured publishers supply reviewed Collection copy and automatically translate final display titles during publication, including URL captures and PDFs. Allow resumable historical backfill. Missing translations fall back per field and never prevent publication.
- Localize server HTML, social previews and search metadata. Keep cached responses separate across languages. Do not translate bodies on page load or change existing translation entitlements.

## Capabilities

### New Capabilities

- `publisher-localization`: Publisher-only localized copy, publication-time translation and recovery for existing items.
- `public-content-language`: Language-explicit public URLs, switching and consistent presentation across Web discovery, subscriptions and public reading.

### Modified Capabilities

None. The language variants add a shared behavior across surfaces. Existing unprefixed routes, ranking, subscription rules, article access and synchronization scope retain their contracts.

## Impact

Reader Web, API, publisher authorization, additive storage and response data, subscribed Web reads, route handling, caches, sitemap and tests. The companion change in slax-collector supplies translations through the Reader API. The two repositories ship independently, Reader first. No new general-purpose publishing permissions, native app UI, localized slugs, automated summary translation or body translation service.
