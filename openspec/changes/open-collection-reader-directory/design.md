# Design

## Context

The reader and the anonymous-path matcher require two identifiers. The Web server can already read the complete public directory through the internal Collection service.

## Goals / Non-Goals

Use the same directory and URL-driven selection for both states. Keep article access checks and discovery unchanged. Avoid a second reader page, separate client state or any request for a default article.

## Decisions

- Make the last route parameter optional, including localized SSR and anonymous access. The absence of an ID represents a directory until a link is followed. Rendering the existing sidebar preserves search, subscription and language handling.
- Reuse the Web Collection endpoint for a reader directory request. Fetch the public projection only. Requesting a paginated list would omit later entries and can expose different rows for the owner.
- Hide article controls and the collapse button during directory entry. Center a decorative book illustration above a short instruction to choose an article on the left. Show the existing empty or no-results message when there is nothing to choose. At 768 px and below the directory takes the full width and the desktop hint stays hidden.
- Keep directory-only responses out of the search index while allowing links to be followed.

## Risks / Trade-offs

Browser navigation can retain collapsed or stale state. Exercise returning from a collapsed article and navigating forward. Keep failures distinct from the unselected state so access errors retain their HTTP status and recovery behavior.
