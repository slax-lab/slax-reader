# Design

## Reader flow

The existing content loader returns the original snapshot and its R2 body version. The ordinary article opens in Original. The header retains its existing compact control and subscription behavior. The Pro control offers Simplified Chinese and English, ordered by the browser's preferred language. A choice opens the existing bilingual surface. Keep a small gap between menu choices within the existing popover. Turning translation off returns to Original. The article's AI response setting is independent.

Reuse the existing unannotated browser parse and rich-text encoder in the bilingual surface. Each visible block maps to its clean source and occurrence. The reader observes source blocks in the actual scroll container, excludes the fixed header, groups currently visible units and keeps one request active per target language. Recheck visibility immediately before dispatch. An already dispatched request can finish when the reader selects a different language, with results kept in the original target language’s page state. Returning to Original or changing snapshots cancels outstanding requests. Reuse the source paragraph anchor when changing target languages, including when only its translation is in view.

Start the existing Extrasmall detector asynchronously in a dedicated browser worker after the article renders. Keep the Pro entry available after readiness, or allow translation if the detector is unavailable. Preserve the existing conservative short-fragment, sentence-edge and Chinese script rules. For otherwise English sentences, check short interior word windows for confident Spanish or French evidence. A confidently same-language unit stays in the source view with no API call or persisted result. Derive the same-language feedback from the currently visible paragraphs and selected target on every viewport or language change. Keep loading feedback visible only while the corresponding source paragraph is in view. Keep the loading line’s space until that pending state resolves. Removing the line during a scroll can move its source back into view and trigger a recheck. Its visibility does not change whether a request is active or how many busy rechecks have been used.

```mermaid
flowchart LR
    Original[Open original snapshot] --> Choose[Choose target language]
    Choose --> Visible[Identify visible source paragraphs in the browser]
    Visible --> Detect[Check language in the browser worker]
    Detect -->|Same language| Keep[Keep the original line]
    Detect -->|Translation needed| Cache[Look up the bounded batch]
    Cache -->|Miss| Model[Translate and validate missing units]
    Model --> Merge[Merge validated paragraphs]
    Cache -->|Hit| Render[Insert translation below the source]
    Merge --> Render
```

Use the original annotation tree and existing bilingual projection. Render translations and loading feedback outside the source line. Match source changes by annotation identity and translate from clean snapshot nodes. Preserve source-only annotation actions and projection during pending requests, and use existing Copy and Chat behavior for selections containing translated text.

## API and cache

The existing translation route accepts a bookmark UUID, body version, explicit target language and a bounded batch of source strings, rich-text marker definitions and short neighboring context. Validate input shape, IDs, source marker topology, ownership, subscription, eligible snapshot kind and R2 version. Read object metadata with R2 HEAD; use stored source information for media eligibility. Send strings and their IDs to the existing DeepSeek Flash adapter and reuse the marker validator. Stream cache hits and validated model results, with terminal state scoped to this batch. Attempt the batch initially, then retry only its failed work, at most twice.

Reuse the existing PostgreSQL row key with a new positive format for the viewport payload. The JSONB payload contains a map of successful paragraph results keyed by a server-derived fingerprint of the normalized source, marker structure, and bounded context supplied to the model. Capture the cache key before model work. After validation, reuse the existing live-bookmark row lock and merge only new validated entries into the latest payload in a short transaction. The first stored value for a fingerprint is retained. Model work is outside the transaction. Use the existing per-bookmark/version/language overlap lock for cache misses and recheck the cache after acquiring it. The browser gives a busy visible paragraph up to two delayed rechecks through the same route. Each recheck can return cached results or generate missing work once the lock is available. Recheck a deferred paragraph only while its source is visible. After the budget is exhausted, offer the existing manual retry. Bound the size of a row. The result remains private to the owning bookmark. Browser-submitted prose is untrusted; a cache identity does not prove provenance.

Set a PostgreSQL lock wait limit of 750 ms inside the translation-cache write transaction, before locking the bookmark row. Hyperdrive keeps the transaction on one database connection. PostgreSQL clears the setting when the transaction ends. A timed-out write follows the existing cache failure log and streams the validated result while the response is open.

A viewport row can grow from two to three paragraphs when a later screen overlaps an earlier one. If the first screen saves fingerprints `a` and `b` and the next screen requests `b` and `c`, the API returns `b` from the row, translates `c`, and merges it into the row. The stored JSONB becomes `{"units":{"a":"…","b":"…","c":"…"}}`. Run logs record model attempts, token counts, outcomes and elapsed time without including prose.

The runtime uses only the viewport paragraph cache (format version 3). Remove the unpublished whole-article and progress cache methods. Leave stored rows and the cache key unchanged. Extraction or language detection can make an additional paragraph eligible without invalidating existing keys. The browser keeps per-language results during the current page session. Reopening sends only visible units, and the API serves prior validated results when their keys match. Unseen, skipped, unsupported, and failed units have no cache entries. Preserve the existing permanent-deletion lifecycle.

Use the existing subscription-only profile service for the eligibility check before cache reads. Retain the existing entitlement and expiration rules. Save and load the optional source paragraph anchor in the existing local reading-state JSON without adding it to the PowerSync schema. Restore the paragraph only for a matching body version and retain the existing position fallback.


## Release hardening

The PostgreSQL migration adds a bookmark-relation delete trigger scoped to the translation table. It cleans every translation row for a permanently deleted relation, including when a previous production build deletes it while beta uses the newer cache. The trigger uses the migration owner's privileges with a fixed search path and a schema-qualified cache table. Runtime roles without translation table access can still remove bookmarks. The trigger owns translation cleanup, and the Prisma schema keeps the cache key without an emulated cascade. The writer still locks the live bookmark before writing its cache. Bulk and account deletion use the original bookmark predicates. A failed single delete rolls back its local bookmark changes and stops subsequent comment, search and snapshot cleanup.

Use the URL constructor supported by the Web browser baseline. An invalid link loses its `href` while the paragraph remains readable. Use the contract's marker ceiling when choosing observable paragraphs so an oversized unit remains in the source without poisoning neighboring units. Derive text-only comment excerpts from the target source carried by that write. Preserve excerpts for selections with images so the original captured URL survives any DOM changes made by rendering the mark.

Bound the actual translation request stream to 128 KiB before parsing. The translation adapter uses `DEEPSEEK_TRANSLATE_API_KEY`. In local development only, it can use the existing `DEEPSEEK_API_KEY` binding when the dedicated binding is absent. Cloud deployments use the dedicated secret and its provider-managed quota without falling back to the shared credential. No per-account quota is added by this change.


## Image presentation parity

Process the mounted bilingual article images with the original reader’s image processor, using the same article style and image preview. Release its layout observers when the bilingual body is hidden or rebuilt. Keep the original annotation DOM separate.


## Review fixes

Keep detached copies of protected inline nodes before applying source annotations. Report that translation is unavailable only when the entire extracted article has no units within the shared character and marker limits. Return the reader to Original and show the existing toast. An empty viewport may still have eligible content farther down.

Preserve the validated translation response when caching reaches capacity or a write fails. Record separate structured events for those cache outcomes with paragraph counts and the translation run ID. Keep the current cache key, capacity and provider limits.

## Source presentation and anchors

Use the Web reader's current whitespace rules on both surfaces. Reuse the reader's disclosure and iframe processors for the bilingual source DOM. Markable source text and translatable prose have separate eligibility. Map text selections within a source block by exact text and occurrence, whether or not that block can be sent for translation.

Reuse the reader's SVG, empty-span, WeChat and social presentation processors on the bilingual copy before extracting paragraphs. Run WeChat header detection before rewriting fragment IDs and run empty-span cleanup before creating translation wrappers. Initialize photo carousel controls on the mounted bilingual body and dispose of their indicators and listeners when hiding or rebuilding it.

Treat the video itself as the boundary on both surfaces. Ignore structural descendants inside its fallback content. When extracting a range splits an inline wrapper, retain the rewritten anchor ID on its first fragment in document order. Use the existing snapshot header height tokens as the fragment's scroll margin.

Apply the same video boundary to source-only annotation blocks and image matching. Fallback nodes do not count as occurrences of visible code, table content or images. If an annotated block contains a video, use the same visible text for the match and its offsets on both surfaces.

Match same-page anchors by their literal or decoded fragment, including legacy anchor names. Use a selector-safe bilingual ID for destinations whose authored IDs need CSS escaping, and keep the scroll offset for all fragment destinations. For an annotation selection spanning a video within one source block, compare the visible selection against the exact text of the mapped original range before enabling annotation. Exclude native fallback images from newly written bilingual annotations.

Split direct text at a video and at visible nested blocks when they share a link. Derive heading labels from source text only and exclude headings and text in video fallback.

When saving bilingual reading position, find the first visible source paragraph that maps back to Original across the visible area. If no paragraph maps, save the visible top-level block and its relative offset when the two layouts have matching top-level structure. Keep the existing scroll completion calculation.

The article info card follows the visible reading surface and displays its original heading labels. Jump directly to a bilingual heading so translation during a smooth scroll cannot shift the destination. Include preformatted source blocks in the same annotation mapping used for prose, without adding them to translation extraction. Reuse the matching top-level block fallback for language and mode switches when no source paragraph is visible. Use the existing shared page progress calculation for the info card and saved position.

## Prose around standalone images

A paragraph that contains standalone illustrations can supply several text ranges to the existing inline-range extractor. Use authored line breaks and paragraph edges to identify the image line, including images wrapped in inline formatting or links. Keep that image and contiguous line breaks before it in the source layout, along with the break ending the image line. Keep prose line breaks inside a translated run. The source paragraph remains the annotation and reading anchor. During language or mode switches, restore the position within the matching source image when it intersects the reading line. Match the image by source and occurrence within the mapped paragraph and fall back to the paragraph if the image cannot be matched. Ignore injected translation output when measuring source text for a projected mark. A selection that includes translation output continues to offer Copy and Chat.

Keep image boundaries independent of video fallback detection. Ordinary rich text, inline image handling, and code or table exclusions retain their existing eligibility. Reuse the existing viewport requests and cache fingerprints. The affected article may regenerate translations when its extracted units or their context change.

## Oversized paragraphs with authored blank lines

After standalone image extraction, split an oversized ordinary paragraph or its image-adjacent text run at authored sequences of two or more sibling breaks. Treat comments and collapsible whitespace as separators. Keep authored separators in the source and retain a single break inside its translation unit. Preserve protected inline elements, hidden content exclusions, the original annotation paragraph and existing fragment identities. Do not submit both a parent and its child runs.

Observe individual source runs in the existing viewport scheduler. Preserve the previous context and fingerprints for unaffected units. Keep selection and comment offsets anchored to the unmodified source paragraph. When switching modes, locate the corresponding position inside a split paragraph by its source offsets, with the existing image and paragraph anchors as fallbacks. Keep the persisted reading data, shared request limits and cache format unchanged.

## Source-specific Simplified Chinese phrasing

Reuse the browser's asynchronous Extrasmall worker to identify reliable English and Japanese source paragraphs for Simplified Chinese output. Ignore formatting tokens and protected payloads during detection. Use the general prompt for an uncertain result, an unsupported source, conflicting visible language hints, or another output language. The existing viewport scheduler groups currently visible paragraphs with the same selected source language and retains the current request, batch-size, and retry limits.

Carry the optional source language on the validated batch request. The server selects the existing general prompt or one of the two accepted single-pass prompt additions. The English instructions preserve the strength of expressions such as “many,” “few,” and “almost,” alongside the existing scope and long-subject instructions. The Japanese instructions use the role of the opening phrase to distinguish a topic shift from a genuine hesitation, stance, or surprise. Continue to send only the existing paragraph payload to DeepSeek Flash and validate its rich-text markers as before.

For the two specialized prompts, append a language-specific prompt revision to the paragraph fingerprint. Keep the same cache row format, lock scope, and existing fingerprints for the general prompt. A paragraph first seen under a specialized prompt generates on demand and can reuse that validated result on subsequent requests. Existing data needs no migration or cleanup.
