# Tasks

A separate design document is intentionally omitted: the change wraps one existing call in a bounded retry with no new mechanism, schema or dependency.

## 1. Retry

- [x] 1.1 Retry `generateOverviewTag` in `UrlParserHandler`'s overview and tags callback only when the error has `status === 429`, waiting 5 s then 20 s. Verify with post-processing tests for retry-then-success, persistent 429 and a non-429 failure.

## 2. Verification

- [x] 2.1 Run the addUrl flow tests, the layer architecture test, the API typecheck, ESLint and Prettier.
- [x] 2.2 Exercise a real `VertexAIClient` and `AigcService` against a local server that returns Vertex's 429 body, through the post-processing callback, and record the result in `validation.md`.
