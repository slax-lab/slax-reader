# Proposal

## Why

Slax Reader now publishes several dozen editorially curated Collections, but nobody can browse them. The Discover work in pull request #675 only serves signed-in readers who enabled a Labs flag and already have a preference vector. A new or lapsed reader sees a cold-start message instead of content. The change requester wants a public Discover page that lets anyone find interesting Collections and articles, subscribe from either, and that brings lapsed readers back with recommendations ranked first.

## What Changes

- Add a public, server-rendered `/discovery` page on Reader Web. Anonymous visitors and search engines can read it without signing in.
- Limit the page to Collections owned by the operator's publisher accounts (`PUBLISHER_USER_IDS`). Hide Collections with fewer than five readable articles or with no article added in the last 90 days.
- Lay the page out as a newspaper-style front page above a wall of Collection covers. The front page shows a lead article and up to three secondary articles from other Collections, followed by a strip of further new articles. Each article names its Collection and offers that Collection's subscribe action. Each cover shows the newest article's image in the Collection's own color. Selecting a cover opens a panel with the Collection's six newest articles and its subscribe action. The wall can be filtered by text.
- Rank Collections for every visitor by the members added this week, freshness and subscriber count, then diversify the order with the existing Collection MMR over mean-member vectors. The weekly count lives next to the existing member count in `sr_user_collection_stats` and is maintained by the same triggers; a handful of subscribers adds only a small bonus.
- Return each article's cover through the existing signed image proxy, with its excerpt and decoded title.
- For a signed-in reader with a preference vector, blend their similarity to each Collection into that score, label the top unsubscribed Collections as recommended, and rank articles by similarity to their saved articles. Subscribed Collections are marked and moved after the others. The page still works when vectors are unavailable.
- Reuse the existing subscribe action. An anonymous visitor who subscribes signs in through the existing modal and returns to `/discovery`, where the subscription completes automatically. Subscribing on Discover keeps the reader on the page instead of opening the Inbox.
- Add a Discover entry to the Web library sidebar for every signed-in reader, with no Labs flag. List `/discovery` in the sitemap.
- End the page with an invitation to suggest Collection topics, by email or through the existing feedback form. The form requires sign-in, so an anonymous visitor signs in first.
- Pull request #675 is superseded. Its Labs flag, topic word list and card-dedup layout are not carried forward.

## Capabilities

### New Capabilities

- `collection-discovery` defines the public Discover page, its Collection pool, ranking, personalization and subscribe flow.

### Modified Capabilities

- `content-recommendation` allows the publisher-account Collections defined by `collection-discovery` to supply the Discover article stream. The `/v1/recommendations/articles` endpoint keeps returning `no_public_candidates`, and ordinary readers' Collections still supply no public pool.

## Impact

- API: a read-only, anonymously accessible `GET /v1/recommendations/discovery` route on the AI Worker's existing recommendation controller, a new ranking method on the existing recommendation service, one index-bounded read query, one subscription lookup for signed-in readers, shared response types and an Upstash Redis copy of the anonymous page.
- Database: an additive migration adds `last_weekly_count` and `last_weekly_at` to `sr_user_collection_stats`, updates the three member-count trigger functions to maintain them, adds `sr_collection_week_start()` and backfills the current week for open Collections. The AI Worker newly reads three existing secrets, `IMAGER_CHECK_DIGST_SALT` to sign covers and `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` for the cache; `RedisClient` now reads the Upstash credentials explicitly, so the release precondition asks for them on every Worker that uses Redis.
- Web: the new page, a Nitro proxy route, route, auth and sitemap rules, the sidebar entry, optional Discover props on the existing subscribe button, a topic-suggestion section that reuses the existing feedback form, and English and Chinese strings.
- The existing subscribe button now loads the reader's profile before resuming a pending subscription. Email and passkey sign-in return without a loaded profile, so the documented resumption after sign-in previously did not run for them, on `/c/<code>` as well as on Discover.
- Mobile, Extension and CLI are not affected. No Labs entry is added.

## Design checkpoint

The change requester first asked for the complete feature in one long-running task, so the first implementation was built without the requirements-discovery demo described in `DESIGN.md` §10.1. After reviewing it locally on December 7, 2026, the change requester rejected its appearance and asked to see real data in a redesigned page.

Two clickable static demos were then built from production data: 44 publisher Collections, the 20 newest articles of each, and their public covers and excerpts. Direction A was a wall of Collection covers with a detail panel. Direction B was a newspaper-style front page with a Collection directory. Both covered desktop and 390px widths in the light theme. The demos exposed three requirement changes, now part of this proposal: activity must use publication time, because a same-day republication made every Collection look fresh; small subscriber counts must not decide the order; and stored titles need entity decoding.

The change requester approved direction A as the main layout combined with B's front page and asked for a pull request. The demos covered only the light theme; dark and e-ink were checked on the implementation. Text categories for the wall were left out until Collections carry a category field. The approval authorizes implementation. The change requester's hands-on acceptance of the implemented page (`DESIGN.md` §10.2) is still required before the pull request leaves draft.
