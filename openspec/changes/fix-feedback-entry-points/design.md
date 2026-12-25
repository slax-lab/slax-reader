# Design

## Context

The report endpoint accepts only `inbox` without a bookmark. The Mobile reader already passes the UUID and URL when opening Feedback.

## Goals / Non-Goals

**Goals:** Correct the three invalid callers using the established API contract.

**Non-Goals:** No changes to form layout, API validation, analytics, consent or attachment handling.

## Decisions

Use `inbox` at both Web call sites instead of adding server aliases. Use `bookmark_detail` for both Mobile reader actions and remove `detail_error` from the reader port type. A global fallback to `inbox` would discard the bookmark association and hide future caller errors.

## Risks / Trade-offs

General reports do not distinguish settings from onboarding, by design. Existing Mobile binaries retain the old value until updated. Verify the document event separately from the already-working toolbar.
