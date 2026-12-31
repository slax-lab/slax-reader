# Design

## Context

`CrawlService.createWorkflow` already has the snapshot owner and, for interactive and synced saves, the authenticated request context. `CrawlWorkflow` reconstructs its context with an empty email. Regular pages reach `parseAndSaveContent` after source routing; `createBestParseRes` runs two parsers and scores both.

## Goals / Non-Goals

**Goals:** Make one server-side eligibility decision and keep the regular capture pipeline around a single unscored extraction.

**Non-Goals:** Changing dedicated providers, client-side assistant extraction, imports, model training, or the shared Beta access list.

## Decisions

1. At dispatch, check the authenticated account against the private owner and job user, exclude imports, and use `isWhiteEmail` with the authenticated email. Carry only an optional `useWebxtract` boolean into the job. Missing identity or flag means standard behavior. This avoids an additional user query, a second list and persisting email in the payload.
2. In the regular branch after frame preparation, bypass candidate selection for eligible jobs. Dynamically load the main export from `slax-lab/webxtract` at `30490421b3f5bb283a71f0577dea7a210b3846c9`. The browser build embeds the Chinese weights and returns rich content. The public npm release with the same version lacks this integration. Dynamic import keeps asynchronous initialization in the Worker request.
3. Request HTML and text together with the resolved URL. Reuse `sanitizeArticleBody` and wrap cleaned siblings under one article root: the snapshot writer serializes only `documentElement.outerHTML`. Preserve title policy, byline, date, image replacement and text consistent with the safe body. Accept readable short pages even if the article classifier is negative. Propagate extraction failures and reject empty results before publication. Keep notice checks and downstream validation independent.

## Risks / Trade-offs

- Trial failures are deliberate and must be visible to the owner. Verify the [MDN Closures page](https://developer.mozilla.org/zh-CN/docs/Web/JavaScript/Guide/Closures) retains the definition and all 28 code blocks, and [Go Slices](https://go.dev/blog/slices-intro) retains its last exercise while excluding Further Reading.
- The Worker bundle grows even with lazy initialization. Check the actual Core build and run extraction under workerd.

## Migration Plan

The optional field lets existing jobs continue on the standard path. Roll back the API change to end the trial independently of Beta access. No snapshot migration is required.
