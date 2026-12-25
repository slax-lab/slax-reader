# Design

## Context

The Web reader embeds PDF.js 6.4.299 page views in the article scroll. Stored marks identify the immutable file by SHA-256 and use one-based pages and PDF-space quadrilaterals. The same-origin route currently calls the full content orchestrator for every byte request. The viewer constructs a page view for every page, hides loading on `pagesinit` and schedules drawing afterward.

The current extractor accepts any normalized metadata string. Local fixtures reproduced an XMP value of “Untitled” masking a meaningful Info title, a rejected four-character Chinese heading and a missing final “AI” line. A test with the installed PDF.js returned one text item for a 51-character title line. The browser does not receive individual character boxes from that item.

## Goals / Non-Goals

Keep one Web reading surface, the current notes and permissions model, and independent readiness for visible paper, selectable text and AI text. Preserve the browser’s native mouse, keyboard and touch selection. See the proposal for exclusions.

## Decisions

### 1. Resolve titles at new acquisition

Share a deterministic candidate evaluator between the API metadata and full extraction paths. Keep normalization separate from quality checks so the shared utility can still clean short text fragments and author names. Pass acquisition context explicitly from the existing capture and upload paths. Preserve the legacy explicit re-save contract. Opening or synchronizing an old document never triggers discovery.

1. Normalize XMP and Info separately. Discard exact placeholders and recognize filename-like IDs or export labels as weak evidence. Keep legitimate short titles, including numeric titles backed by independent evidence.
2. Use the existing bounded, rotation-aware first-page pass. Form aligned blocks before length checks. Compare visual prominence, position, whitespace and body style across the block, with script-aware joining. Exclude author lines, publication headers, margin identifiers and body text. Keep strong metadata precedence when the heading is ambiguous.
3. For a public paper URL with inconclusive local evidence, allow one bounded exact-ID lookup through an API infrastructure adapter. Restrict candidates to arXiv or DOI identifiers parsed from the recognized public source itself. Send only the identifier to the corresponding fixed metadata service, require an exact match and fall back locally on failure. Never derive a lookup from an upload, a citation in the body, a private URL or a query token. Avoid any lookup on the reader path.
4. Publish the chosen base title through existing bookmark persistence. A background extraction must preserve a stronger accepted upload title when its own evidence is incomplete. Verify list, detail, search and share projections, including local-first synchronization. Manual aliases always win.

A client-only label fix would leave conflicting persisted titles. A general external document recognition service would expose private material and add availability dependencies.

### 2. Separate file delivery from detail enrichment

Keep the public Web URL and same-origin session semantics. Add an internal content route delegated through the existing Core content handler to the authorized PDF read operation in `BookmarkService.getPdfResponse`. Forward method, owner or visitor credentials, UUID and single Range. Stream the response through Web. Reuse current read-access checks on every request, including revocation and media access. Preserve status, length, disposition, range, private cache and error headers. Avoid loading trace, tags, outline, collection, fork or extraction state in this path. Keep storage operations in their owning infrastructure layer. Avoid public object links and application-level permission caches.

Ordinary GETs use a single R2 read for metadata and body, including valid ranges. HEAD and rejected ranges can use a metadata read. Use the existing document hash as a strong ETag when available.

For new files, collect width, height and rotation during the existing text extraction walk. Use optional compact, bounded page geometry in the extraction state, available only through authorized reader detail. Keep large geometry out of list, SSR and byte responses. A document lacking geometry uses the first viewport estimate and refines it as each page is loaded. Existing descriptors remain readable without modification.

### 3. Prioritize the visible page

Start loading the PDF runtime when the hydrated preview identifies a PDF, in parallel with the authorized descriptor request. PDF.js viewer module evaluation still follows core initialization. Keep the title and reserved status region mounted across the async component boundary in both bookmark and share previews. Defer optional author supplementation and mark processing from the first paint path. Keep title/type-only SSR.

Keep all reading optimizations on the open path. No preview files, precomputed byte packs or additional extraction jobs. Use one GET up to 512 KiB, 256 KiB chunks through 2 MiB and 64 KiB chunks above that. When the size is known, start the first and aligned last chunks together and reuse them through PDFDataRangeTransport. Preserve native URL loading for unknown lengths.

All reads use the same-origin Web route. Reject a response whose interval, length or ETag does not match the expected file. Authority denials stop the transfer. A secondary delivery route was evaluated and dropped at the requester's direction.

Use a page-size index and leading/trailing spacers in normal document flow. Materialize only the viewport and bounded neighbors. Prioritize the current visible target over obsolete queued work after jumps. Maintain the six live page canvas budget, reserving capacity for the visible canvas during replacement. Preserve page number and normalized passage offset when estimates change. On resize or zoom, keep the previous painting scaled until its replacement is ready and release the old resources promptly.

Keep loading feedback until the current document's first visible successful canvas render reaches a paint opportunity. Ignore stale, canceled, CSS-only and offscreen events. A visible failure exposes retry without blocking on an absent text layer. A scan is readable once painted. Allow text actions when the local layer is ready and gate AI independently. A generic iframe would introduce separate scrolling and duplicate controls.

### 4. Preserve native selection and align its geometry

The requester narrowed the goal after testing a prototype that computed its own drag endpoints. It selected text from the neighboring column and sometimes dropped the last line. Remove that path. Keep browser text selection, copy, word selection and scrolling, including the existing PDF.js text layer and the release menu. Do not introduce a custom clipboard or an overlay.

Make the reader page rule take precedence over the PDF.js page border so that the canvas and the text layer share the same dimensions. Clip the native highlight to each text run and keep line breaks transparent. Apply the same bounds to PDF annotation rectangles. Preserve word boundaries when joining text fragments for the release menu. Keep stored marks in the existing PDF coordinate format. Selection across mounted pages follows native behavior. Selection through arbitrary page eviction is outside the requested fix.

### 5. Verify one release

Freeze a labeled corpus before implementation, covering short CJK and mixed titles, multiline papers, conflicting metadata, scans, mixed sizes, rotations, columns and long documents. Count correct normalized titles over all cases labeled recoverable, including failures. Report ambiguous fallbacks separately. The proposed quality target is at least 95% on recoverable cases, with no alias overwrite or read-triggered write.

Use the same machine, browser versions, authenticated local stack, data, network profile and cleared browser cache before and after. Run at least 20 cold opens per ordinary fixture and report P50/P75 from navigation to visible paint and separately to selectable text, along with file request counts, bytes and peak live views. The proposed ordinary-file P75 target is 1.5 seconds for 1–3 MiB selectable files at 20 Mbps and 50 ms RTT. Report long-file results separately, including a 500-page case and a file near the 50 MiB limit. Measure actual visible frames and record controlled delays to expose blank intervals.

Replay slow forward and reverse drags across gaps, columns and pages in Chrome, Firefox and Safari. Inspect frame sequences and selected text, then copy, save, reload and navigate through notes. Record browser versions, themes, widths, failed runs and unavailable environments. WebKit emulation and DOM tests alone cannot establish Safari or native gesture behavior.

## Risks / Trade-offs

- **Weak title evidence** → Preserve readable fallbacks and score false positives separately.
- **Irregular glyphs and two-column layouts** → Check real documents with ligatures, CJK, whitespace and rotated text against expected text and positions. Check both the native selection and the saved rectangles.
- **Resource limits during navigation** → Check resident resources and passage stability during distant jumps, scaling and long drags.
- **Shared API responses** → Exercise older consumers, anonymous sharing and revoked access alongside owner flows.

## Migration Plan

Ship the compatible internal file endpoint and optional metadata support before activating the Web changes in the same release. Roll back Web first if necessary. Older readers can ignore added state. No historical data migration, file rewrite or annotation conversion is required.
