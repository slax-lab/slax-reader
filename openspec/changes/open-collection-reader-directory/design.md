# Design

## Context

The reader and the anonymous-path matcher require two identifiers. The Web server can already read the complete public directory through the internal Collection service.

## Goals / Non-Goals

Use the same directory and URL-driven selection for both states. Keep article access checks and discovery unchanged. Avoid a second reader page, separate client state or any request for a default article.

## Decisions

- Make the last route parameter optional, including localized SSR and anonymous access. The absence of an ID represents a directory until a link is followed. Rendering the existing sidebar preserves search, subscription and language handling.
- Reuse the Web Collection endpoint for a reader directory request. Fetch the public projection only. Requesting a paginated list would omit later entries and can expose different rows for the owner.
- Hide the article pane and collapse controls during directory entry. Give the directory the full width on narrow screens. Keep directory-only responses out of the search index while allowing links to be followed.

## Risks / Trade-offs

Browser navigation can retain collapsed or stale state. Exercise returning from a collapsed article and navigating forward. Keep a failed directory distinct from a successful blank pane so access failures retain their HTTP status and recovery behavior.
