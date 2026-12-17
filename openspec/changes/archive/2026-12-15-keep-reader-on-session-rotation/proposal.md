# Proposal

## Why

A signed-in owner who opens a server-rendered bookmark reader page (`/b/:id`) sometimes sees the whole page go blank after first paint: the article, highlights, toolbars and side panel disappear and only the page background remains until the content is fetched again. A recording of the report shows 14 seconds of blank page while the API was slow.

The reader page scopes its data to the account context generation. That generation also advances for the same account: when the daily token refresh replaces the session token, and when a `/v1/user/me` identity check fails for an unchanged token. Each advance makes the page hide its server-rendered data, clear it, and fetch `/api/content/:id` again. One token rotation advanced the generation seven times in production and eight times in the local reader lab, so the page issued seven to nine content requests and stayed blank until the last one finished, then requested marks seven times at once. The AI and Chat panels, keyed by the same generation, were also remounted.

The data does not depend on which token of the same account fetched it, so discarding it is not required for account isolation.

## What Changes

- The reader page scopes its account data to the signed-in account (the local account key) instead of the context generation. A same-account token rotation or identity re-check keeps the displayed article, marks, panels and local-first state, and does not refetch them.
- Login, logout and account switches keep the existing behavior: prior privileged detail is cleared immediately, late responses cannot populate the new context, and the page reloads its detail for the new context.
- Server-rendered detail records the account key it was rendered for, so hydration does not expose detail rendered for another account.
- The reader regression lab's synthetic API answers the token-refresh endpoint, so the daily rotation can be exercised locally.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `account-context`: account-scoped page data persists across same-account context generations.

## Impact

- `apps/web/app/composables/useAccountContext.ts`: a small helper that yields a generation advancing only on account-key changes.
- `apps/web/app/pages/b/[id].vue`: page data, guards and remount keys use that account-scoped generation.
- `apps/web/tests/unit/account/accountContext.spec.ts` and the reader-startup fixture API.
- Web only. No API contract, cookie, storage, dependency or package-version changes. Account-context generation semantics for other consumers are unchanged.

## Review

This proposal was written together with the investigation and fix at the change requester's request. On 2026-12-10, after reading the investigation summary, the change requester asked to open the task pull request. Hands-on acceptance of the reader page (`DESIGN.md` §10.2) has not been recorded yet, so the pull request opens as a draft until it is.
