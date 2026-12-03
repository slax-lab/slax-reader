# Design

## Context

The current X flow throws immediately when the initial status provider returns no tweets, although the existing embed and article API paths can still return usable content. Direct Zhihu answers use only the answer-detail endpoint, while the parent-question endpoint already provides a bounded answer-list path. Weixin already has ordered provider fallbacks, but the final `ZYTE_TIMEOUT` hides the distinct provider failures.

API clients can submit a YouTube `/watch` URL without `v`, which bypasses YouTube routing and reaches the generic save flow. The API has no early invariant rejecting that malformed watch URL, and the `/add` catch does not consistently expose a safe error category in Workers logs.

GA4 currently reads the response body without checking `res.ok` and catches without retaining the exception. The change must lower log severity without leaking the `api_secret` embedded in the request URL.

## Goals / Non-Goals

**Goals:**

- Reuse existing capture providers and preserve current API contracts, retry boundaries, and successful-save behavior.
- Make the smallest coherent changes in the owning capture, controller, Extension metadata, and GA4 modules.
- Exercise every new branch with focused tests and exercise the resulting save/log behavior in a running local environment.
- Keep all diagnostic output credential- and content-safe.

**Non-Goals:**

- No new provider, runtime dependency, generic fallback framework, retry framework, or broad refactor.
- No guarantee that deleted, protected, login-walled, or globally unavailable third-party content can always be captured.
- No production replay, migration, deployment, or changes to CDN, PowerSync, RSS, vector maintenance, or unrelated telemetry.
- No visible UI redesign; existing error presentation remains in place.

## Decisions

### X empty initial lookup

Catch only the explicit empty-tweet outcome in the X status flow, then call the existing embed/article-provider path with the original status URL and status ID. Transport and non-OK failures retain their existing retry behavior. If fallback yields no usable content, preserve the original explicit capture failure rather than fabricating tweet metadata.

Alternative considered: manufacture a minimal tweet from embed HTML. Rejected because it would mix article and ordinary-tweet contracts and could corrupt downstream rendering.

### Zhihu direct answers

Reuse the existing parent-question answer-list request in the direct-answer branch and select the requested answer by ID. Preserve the existing answer-detail-first order, bounded retries, and terminal behavior when the answer is absent. The fallback is limited to URLs that contain both question and answer IDs.

Alternative considered: add a new HTML/provider fallback. Rejected because the existing provider already exposes the required content path and no new provider evidence or dependency is needed.

### Weixin diagnostics

Keep the current provider order and business-terminal semantics. Preserve compact, sanitized provider failure categories through the existing failure path instead of replacing the final result with a global framework or exposing raw provider payloads.

Alternative considered: add another direct-fetch fallback. Rejected for this change because the demonstrated requirement is accurate diagnosis of the existing exhausted fallbacks, not unbounded provider expansion.

### YouTube source validation

The API will enforce the watch-URL invariant before any repository write and return the existing parameter error. This defense does not affect non-watch YouTube pages and applies to both `/add` and `/add_url`.

The `/add` and `/add_url` catches will log a compact sanitized exception name/category. They will not log the target URL, query string, title, HTML, authorization data, or raw error message when that message may contain a URL or credentials.

Alternative considered: recover a canonical URL in the Extension. Rejected because backend-only validation covers every client without requiring an Extension release; clients that need canonical recovery can be handled separately.

### GA4 logging

Check `res.ok` before treating delivery as successful. Use `console.log` for both HTTP and thrown failures. Include HTTP status when available and an error name plus a bounded, URL-redacted message for thrown errors. Continue consuming/cancelling responses without logging raw bodies, and never fail the originating request because analytics delivery failed.

Alternative considered: log the raw error object. Rejected because Workers network errors may include the full GA4 URL and its `api_secret` query parameter.

## Risks / Trade-offs

- X fallback can still return no content → Keep the explicit failure and test both recovery and exhaustion rather than claiming universal capture.
- Parent-question fallback may not contain the requested answer in its bounded list → Return the existing failure and do not paginate or expand scope.
- Provider diagnostics may contain URLs or credentials → Allow only compact known categories and apply URL/secret redaction before logging.
- Early YouTube rejection changes malformed-input behavior → Limit it to `/watch` without a valid ID and test non-watch pages and both save entry points.
- Additional provider attempts add latency → Use only existing bounded paths and preserve their current retry limits.

## Migration Plan

No data or configuration migration is required. Ship through the normal task PR and deployment pipeline. Rollback is a normal code revert; the change creates no persisted schema or new saved-state format. No Extension code or version metadata changes are included.
