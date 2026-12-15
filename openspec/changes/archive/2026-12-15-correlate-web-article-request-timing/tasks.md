# Tasks

## 1. Sequence the diagnostics change

- [x] 1.1 Record proposal approval. Base the implementation on #764 at `fd651bea` and verify the predecessor is archived and `content-request-diagnostics` exists in the living specs on that branch. Reconcile with `origin/dev` once #764 lands, before opening an independent feature PR.

## 2. Propagate and log article document timing

- [x] 2.1 Add the Web request-local timing record and one article document response summary. Verify its field allowlist, valid and missing Ray behavior, public-header rejection, and exclusion of direct content or other route requests.
- [x] 2.2 Pass the Ray through cache validation and the SSR content loader. Record the existing cache and R2 phases at their boundaries. Extend the Web tests to prove accepted hits, misses, rejected candidates, credential bypass and access failures retain their existing behavior.
- [x] 2.3 Align Edge's forwarded Ray with its log precedence on the named metadata binding. Extend the existing Edge test to cover a distinct binding Ray, platform-only fallback, failure passthrough and the untouched production response.

## 3. Verify running behavior before delivery

- [x] 3.1 Exercise the actual Web document route, including Nitro's local SSR fetch, and the named Edge/Core bindings in a running production build or workerd-backed environment. Verify the complete Web/Edge/Core join on hit and render, and two grouped attempts for rejected cache fallback. Record the scenario results and any runtime limits in `validation.md`.
- [x] 3.2 Run the targeted Web and API tests, both typechecks and the affected build and lint checks. Run `pnpm exec openspec validate --all --strict` and the local review defined in `REVIEW.md`. Record results and evidence before task PR delivery.

## 4. Verify the shared test environment

- [ ] 4.1 After the independent feature PR merges to `dev` and the Web and API test deployments finish, repeat the cold-render and warm-cache Ray joins on `r.slax.dev`. Record the deployed versions and same-Ray Web, Edge and Core logs in `validation.md`.

## 5. Verify production after authorized rollout

- [ ] 5.1 Confirm the deployed Web and Edge versions. Capture a normal cache-hit and render control. Join the HTTP log row to one Web summary and the Edge and Core entry/response pairs by Ray, time and scope as specified in the design. Record their allowed phases in `validation.md`.
- [ ] 5.2 Capture and uniquely join at least one naturally slow production article document by the design threshold, preferably a mobile canary. Record the measured stages and any unexplained interval. Keep production acceptance open if a required log row or qualifying sample is missing.
