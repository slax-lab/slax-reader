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
- [ ] 4.3 Prepare the running environment for the change requester's hands-on acceptance and record it before opening the pull request.

## 5. Hands-on acceptance feedback, round 1

- [x] 5.1 Widen the Collection panel on wide screens.
- [x] 5.2 Give the sign-in action the app's primary button treatment.
- [x] 5.3 Remove the masthead description and the Collection count from the dateline.
- [x] 5.4 Add the topic-suggestion section with the email link and the feedback form, with tests.
- [x] 5.5 Exercise the changes in the local environment at desktop and mobile widths and record them in `validation.md`.
