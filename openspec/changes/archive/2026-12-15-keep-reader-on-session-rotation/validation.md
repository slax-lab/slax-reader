# Validation

## Scope

- Change: `keep-reader-on-session-rotation`.
- Worktree `.local/worktrees/ssr-b-flash`, branch `feat/keep-reader-on-session-rotation`, cut from `origin/dev` at `d2c53b79`.
- Runtime scope: the reader page's account data scope and one helper in `useAccountContext.ts`. Account-context generation semantics, cookies, API contracts and storage are unchanged.
- Web only, so no application version increment is asked for (the package-version rule covers CLI, Extension and Mobile).

## Report analysis

The reported 34.9 s recording (1920x1080, 30 fps) was decomposed frame by frame. `r.slax.com/b/df260dce-…` painted complete server-rendered content at 2.72 s, the AI side panel opened automatically at 4.02 s, and from 4.49 s to 18.80 s (426 frames) every page element was gone and only the page background gradient (`body::before`) remained. At 18.80 s the content returned and DevTools Network showed one `overview` POST and seven `mark_list` GETs issued at the same instant, each taking 5.7 to 11.8 s.

## Running-environment evidence

### Production, owner session (before the fix)

Chrome with the change requester's signed-in session, bookmark `df260dce-a34d-4b69-a3e2-8a69593e4545`. A document-start `MutationObserver` recorded `.bookmark-detail` presence and `account-context.generation`; Resource Timing recorded requests.

| Load | Observed |
| --- | --- |
| First open of the day | `/v1/user/refresh` 2510 ms, `/api/auth/session` 2898 ms, seven `/api/content` requests within 5 ms from 3147 ms, the last finishing at 6226 ms, then seven `mark_list` requests at 6309 to 6325 ms. Generation 0 to 7. |
| Reload within 24 h | No token refresh, generation stayed 0, one `mark_list`, no blank. |
| `lastRefreshTokenDate` set to 0, reload | Refresh 2834 ms, session cookie 3149 ms, `.bookmark-detail` removed at 3502 ms (generation 1, then 7), restored at 6744 ms (3.24 s blank), seven `/api/content` and seven `mark_list` requests. |

The forced refresh is the same daily rotation the page performs on its own; it issued a new session token for the same account.

### Reader-startup lab (synthetic API, fresh browser context)

Started as documented in `tests/fixtures/reader-startup/README.md` on port 3218; headless Chrome via DevTools protocol, fresh isolated context per run, cookie for synthetic account `id=1`, highlights enabled. A fresh context has no `lastRefreshTokenDate`, so the page rotates the token on load.

| Case | Before the fix (`origin/dev` page) | After the fix |
| --- | --- | --- |
| Same-account token rotation on load | `.bookmark-detail` removed at 2315 ms, restored at 2567 ms, highlights redrawn at 2622 ms; generation 0 to 8; nine `/api/content`, seven `mark_list`. | Token rotated, generation 0 to 8; `.bookmark-detail` and highlights present throughout; one `mark_list`; one `/api/content` from the existing PowerSync rejected-credential refresh, which keeps data while it loads. Re-run with the final extracted helper: same result. |
| Same-token `/v1/user/me` failure (HTTP 503) | Not run on the baseline. | Generation 37 to 38; detail and highlights untouched; zero content or mark requests. |
| Switch to account `id=2` | Not run on the baseline. | `.bookmark-detail` removed immediately and restored 39 ms later after one `/api/content`; new account key in context. |
| Logout | Not run on the baseline. | Detail removed immediately and reloaded as a visitor (no owner toolbar). |

Not exercised in a browser: hydration when the browser's account differs from the server-rendered account. The path is covered by the account-key check in `pageData` and the existing `initializeClientDetail` reload of missing detail.

## Automated evidence

| Check | Result |
| --- | --- |
| `vitest run tests/unit/account/accountContext.spec.ts` | 4 passed, including the new scope test. |
| `pnpm web -- typecheck` | Passed. |
| `pnpm web -- test` | 292 files passed, 1 skipped; 3614 tests passed, 3 skipped. |
| `pnpm web -- build` (documented placeholder development configuration) | Passed. |
| ESLint on changed files | One `simple-import-sort/imports` error in `app/pages/b/[id].vue`, also present on unmodified `origin/dev`; not changed here. |
| `openspec validate keep-reader-on-session-rotation --strict` | Valid. |

## Local pre-push review (`REVIEW.md`)

Change-id: `keep-reader-on-session-rotation` (the only change this diff implements).

- Bugs: no Important findings. Same-account generation advances no longer reset the page's marks, local-first takeover state or panels; account-key changes still run the existing clear-and-reload path, verified above. Nit: `useAccountContext()` still advances the shared generation once per live instance for a single token change; other consumers re-check more often than needed. Out of scope here.
- Security: no Important findings. The stored detail adds the opaque `acct_…` key that the account-context state already serializes; anonymous shared-cache HTML carries `null`. No dependency, network or file access added outside the opt-in test fixture. Tokens without an identity claim derive no account key and share one page scope, as described in `design.md`.
- Compliance: the implementation matches the proposal, design and delta spec, and completed tasks are implemented. Important: hands-on acceptance of the reader page (`DESIGN.md` §10.2) is not recorded yet; the pull request opens as a draft until it is.

## Open items

- Human hands-on acceptance of the reader page (`DESIGN.md` §10.2): who, when, and any adjustments.
