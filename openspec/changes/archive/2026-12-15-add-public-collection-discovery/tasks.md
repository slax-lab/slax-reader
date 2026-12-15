# Tasks

## 1. API

- [x] 1.1 Add the Discover response types to `packages/contracts/src/collections.ts`.
- [x] 1.2 Add the publisher Collection pool and member queries to `ContentRecommendationRepo`, with PGlite tests for eligibility, visibility, subscription state and viewer exclusions.
- [x] 1.3 Add the base score, personalization, ordering and article-stream functions in `utils/discoveryRanking.ts`, with unit tests for every ranking scenario in the delta spec.
- [x] 1.4 Add `ContentRecommendationService.discovery` with the vector-failure fallback, and the anonymous `GET /v1/recommendations/discovery` route on the AI Worker. Regenerate DI and routers and run the layer and vector architecture tests.

## 2. Web

- [x] 2.1 Add the `/api/discovery` Nitro route with the anonymous retry, the `/discovery` route, auth, Pages and sitemap rules.
- [x] 2.2 Add `stay-on-page`, `compact` and `source` options to `SubscribeCollectionButton`, preserving its current behavior on `/c/<code>`.
- [x] 2.3 Build `pages/discovery.vue` with the featured row, article stream, filtered directory, shared subscription state, empty and error states, SEO metadata and English and Chinese strings.
- [x] 2.4 Add the Discover entry to the library sidebar and update the sidebar tests.
- [x] 2.5 Add unit tests for the page and the button options.

## 3. Redesign with production data

- [x] 3.1 Build two clickable demos from production Collections and record the chosen direction in `proposal.md`.
- [x] 3.2 Rank by publication time, cap the subscriber bonus, decode titles, return signed covers, excerpts and week counts, and cover them with tests.
- [x] 3.3 Implement the front page, the Collection cover wall and the Collection panel, with palette tokens for light, dark and e-ink, and update the page tests.
- [x] 3.4 Import the production Collections into the local database and exercise the page at 320px, 390px, 768px and desktop in light, dark and e-ink.

## 4. Verification

- [x] 4.1 Run the API and Web type checks, lint, tests and `openspec validate --all --strict`.
- [x] 4.2 Exercise anonymous browsing, anonymous subscribe with sign-in and return, signed-in personalized order and subscribed state, the filter, and light, dark and e-ink at 320px, 390px, 768px and desktop in the local environment. Record the evidence in `validation.md`.
- [x] 4.3 Prepare the running environment for the change requester's hands-on acceptance and record it before opening the pull request.

## 5. Hands-on acceptance feedback, round 1

- [x] 5.1 Widen the Collection panel on wide screens.
- [x] 5.2 Give the sign-in action the app's primary button treatment.
- [x] 5.3 Remove the masthead description and the Collection count from the dateline.
- [x] 5.4 Add the topic-suggestion section with the email link and the feedback form, with tests.
- [x] 5.5 Exercise the changes in the local environment at desktop and mobile widths and record them in `validation.md`.

## 6. Hands-on acceptance feedback, round 2, and request cost

- [x] 6.1 Remove the masthead kicker, rename the masthead to Daily Reader and remove the suggestion description.
- [x] 6.2 Merge the three Discover reads into one query.
- [x] 6.3 Serve anonymous visitors from an Upstash Redis copy rebuilt about every 10 minutes, and compute signed-in pages per request.
- [x] 6.4 Run the checks, exercise both paths locally and record them in `validation.md`.
- [x] 6.5 Label the signed-in top-bar link My Inbox.

## 7. Index-bounded reads and a trigger-maintained weekly count

- [x] 7.1 Add `last_weekly_count` and `last_weekly_at` to `sr_user_collection_stats`, maintain them in the three member-count trigger functions and backfill the current week, with PGlite tests over the real migration.
- [x] 7.2 Replace the Discover read with one query over the stored statistics and each Collection's newest members through the Collection list index, and read signed-in subscriptions separately.
- [x] 7.3 Load the Collection panel's articles from the public Collection route when it opens, and render relative day labels in the browser.
- [x] 7.4 Exercise anonymous, signed-in and panel paths locally at desktop and mobile widths, with query plans, and record them in `validation.md`.
- [x] 7.5 Show each Collection's avatar in its chip, panel and cover fallback, with the first character when it is missing.

## 8. Hands-on acceptance feedback, round 3: cover quality

- [x] 8.1 Treat icon-sized covers, and covers whose file name names a favicon, logo, icon, badge or avatar, as unusable, and keep every cover hidden until it passes.
- [x] 8.2 Read each Collection's 20 newest members and prefer members with a cover for its stream articles, with tests.
- [x] 8.3 Give a front-page slot whose cover fails to the next article with a cover, set the lead in type when none has one, and show strip articles without a cover as title cards, with tests.
- [x] 8.4 Exercise the front page with production data at desktop and mobile widths and record it in `validation.md`.

## 9. Automated review fixes

- [x] 9.1 Offer the subscribe action on strip articles, judge freshness by the original WeChat minute and retry the avatar when the Collection changes, with tests.
- [x] 9.2 Record the change requester's acceptance and the review fixes in `validation.md`.
