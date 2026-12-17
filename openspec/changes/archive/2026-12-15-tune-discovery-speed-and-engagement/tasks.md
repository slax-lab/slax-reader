# Tasks

## 1. Signed-in speed

- [x] 1.1 Split the viewer-independent Discover pool from page ordering, store the pool beside the anonymous page in Redis under environment-specific keys, and serve signed-in requests from it with concurrent subscription and preference reads, with tests.
- [x] 1.2 Add Server-Timing to the Discover API on non-production environments and forward it through the Nitro route, with tests.

## 2. Anonymous HTML cache

- [x] 2.1 Cache `/discovery` HTML for requests without credentials for 60 seconds per host and locale, store only when the rendered language matches, and bypass it for credentialed requests, with tests.

## 3. Engagement and attribution

- [x] 3.1 Record the Discover visit, section, scroll, strip, click, panel and filter events, with tests.
- [x] 3.2 Carry the entry hint on article and Collection-page links, and accept `discovery` as an `opened_from` value, with tests.
- [x] 3.3 Add the Discover sign-in attribution to the contracts, the login modal, the Google button, the `/auth` callback and the API parser, with tests.

## 4. Verification

- [x] 4.1 Run the API and Web type checks, lint, tests and `openspec validate --all --strict`.
- [x] 4.2 Exercise anonymous and signed-in requests with timing headers, the HTML cache per language and its bypass, and the events in a running environment; record them in `validation.md`.
- [ ] 4.3 Register the events and properties in the analytics repository's event dictionary and verify warehouse records after release.
