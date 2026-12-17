# Design

## Context

`useAccountContext().sync()` advances the shared generation whenever the token fingerprint differs from the version observed by that composable instance. Every live instance keeps its own observed version, so one rotation advances the generation once per instance that later calls `sync()`. `invalidateServerUser()` also advances it for an unchanged token. The generation is the right signal for consumers that must re-verify server identity, such as the subscription check.

`/b/[id].vue` used the same generation for its data. `pageData` hid stored detail whose generation differed, a synchronous watcher called `clearContent()` and `refreshContent()` on every advance, and the AI panel, Chat panel, Fork button and late local-detail loader were keyed by it. Nuxt resolves a deduplicated (cancelled) refresh with the newest pending request, so all queued `refreshContent().then(initializeClientDetail)` callbacks ran when the last request finished, each loading marks.

Running evidence on production (`r.slax.com`, owner session, forced daily refresh): `/v1/user/refresh` at 2834 ms, `/api/auth/session` at 3149 ms, `.bookmark-detail` removed at 3502 ms, generation 0 to 7, seven `/api/content` requests, detail restored at 6744 ms, then seven `mark_list` requests. Reloading within 24 hours of a refresh kept generation 0 and showed no blank.

## Decisions

### Scope page data to the account key

`useAccountScopeGeneration()` returns the context's account key and a page-local generation that advances in a synchronous watcher only when that key changes. The page keeps its existing generation guards, watcher and keys but feeds them this generation. Stored detail also records the account key it was fetched for, and `pageData` requires both to match. The key check covers hydration: the context may adopt the browser's account key before the page creates its scope, and the counter alone would not see that change.

Alternatives considered:
- Stop advancing the context generation on same-account rotation, or share the observed token version across instances. That changes account-context semantics that the subscription check and promotion flow rely on, and still leaves `invalidateServerUser()` advancing it for an unchanged token.
- Keep the old detail visible while refetching on every generation. That still remounts panels and refetches content and marks once per advance, with no data that could differ for the same account.

### Undecodable tokens

The account key is derived from the token's identity claim. Tokens without one have no key, as today, and are treated as no account by the account context. Two such tokens would share the same page scope; issued session tokens always carry an identity claim, so no extra token-fingerprint fallback is added.

## Risks

- Same-account rotation no longer resets local-first takeover state on the reader page. The takeover already checks the token owner against the database owner, and the account is unchanged.
- The multiplied context generation (one advance per instance) remains for other consumers. It is outside this change; it no longer affects the reader page.
