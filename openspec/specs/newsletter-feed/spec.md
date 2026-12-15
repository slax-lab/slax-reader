# newsletter-feed Specification

## Purpose
Enable private Newsletter delivery and reading through permanent account-derived addresses, safely combined with RSS in the Web Feed.

## Requirements

### Requirement: Permanent account-derived receiving address
The system SHALL provision a Newsletter address only for an authenticated active user with Newsletter enabled, configured receiving domain and explicit confirmation of the complete candidate address. The receiving local part SHALL be feed+ followed by the first validated account token of exactly 6–15 lowercase ASCII letters/digits. A newsletter platform binding SHALL retain only the fixed receiving name in both platform_id and user_name. Web SHALL display/copy the complete address composed of feed+, that stored name and the current configured domain. Name reservation and recipient lookup SHALL be independent of the domain, while the receiving service SHALL validate the envelope domain before binding lookup. GET and Labs enablement alone SHALL have no provisioning side effect. Confirmed creation SHALL use the existing setting-enable endpoint and match the confirmed address against the current candidate under the owner row lock, rejecting a stale account/domain rather than issuing an unconfirmed address. An issued receiving name SHALL remain stable after account changes and SHALL never be reassigned after user deletion. Changing the configured domain SHALL change the rendered address without changing the stored binding; setup copy SHALL distinguish the fixed receiving name from the configured domain. The system SHALL use the existing sr_user.deleted_at for account revocation, without adding a binding retirement field or custom binding trigger. Cleanup SHALL retain the ordinary Newsletter binding row as the address reservation.

#### Scenario: Provision and rename
- **WHEN** a user provisions an address and later changes account or display name
- **THEN** GET and repeated user-setting enable return the address built from the original bound name and current configured domain

#### Scenario: Missing, invalid or reserved account
- **WHEN** no address exists and the current account is missing, invalid or already reserved
- **THEN** provisioning returns an actionable error and Web allows setting a valid available account without inventing an address suffix

#### Scenario: Concurrent provisioning and deletion
- **WHEN** competing requests attempt the same prefix or a deleted user previously held it
- **THEN** at most one owner receives it and the reservation remains unavailable to others

#### Scenario: Fixed prefix and length boundary
- **WHEN** a user provisions with a 6–15-character lowercase alphanumeric account or an invalid first-configuration token
- **THEN** the former can create a confirmed address and the latter receives invalid_account without creating a binding; ordinary Reader account settings retain their existing format and requested spelling, and issued addresses retain their existing policy

#### Scenario: Existing stable receiving binding
- **WHEN** a receiving name is already bound and the user later renames
- **THEN** GET and repeated user-setting enable render feed+ followed by the original stored token, without replacing the issued binding

#### Scenario: Account deletion uses existing user state
- **WHEN** an owner is deleted through the existing user-deletion flow, including while an email is being processed
- **THEN** sr_user.deleted_at prevents address access, new admission and late publication, pending mail is cancelled, and the retained binding reserves the issued name without a separate retirement column or trigger

#### Scenario: Existing business mail service
- **WHEN** the account is daguang in the selected Newsletter subdomain
- **THEN** it can receive a prefixed Newsletter address without claiming daguang@slax.app, and root/foreign-domain mail cannot enter its Newsletter

#### Scenario: Receiving domain changes
- **WHEN** the service receiving domain changes after a name was bound
- **THEN** address reads and idempotent confirmation use the same name with the current domain, without updating the binding; confirmation of the old full address is rejected
- **AND** the receiver accepts only the current domain and looks up the extracted bound name, independent of the current Reader account

### Requirement: Bounded private incoming Newsletter
The Edge Worker SHALL accept email through a dedicated email handler. Ownership SHALL derive from the full SMTP envelope recipient, configured domain and active platform binding, never header To. Dispatch SHALL require feed+ and exactly one valid non-empty account token, accepting case variations but rejecting bare feed, unprefixed accounts, other prefixes and additional plus details before content storage. Newsletter Lab and active user SHALL be checked at admission and final commit. The system SHALL bound streamed raw mail to 25 MiB, retained content independently, MIME nesting, part count and headers, admit at most 200 sources per user and 200 new messages per UTC day, and preserve binary attachment metadata without storing attachment bytes. It SHALL not log private email data.

#### Scenario: Valid message and MIME variants
- **WHEN** an enabled user's bound envelope address receives HTML, plain text or multipart mail
- **THEN** one user-isolated sender source and a safe readable entry are created, independent of envelope bounce sender and header To

#### Scenario: Disabled, unknown or oversized delivery
- **WHEN** a routed message targets another domain, an unknown address, a disabled/deleted user, an exceeded quota or exceeds input bounds
- **THEN** it is rejected without publishing a Feed entry or disclosing address existence in the rejection

### Requirement: Durable idempotent publication
A new email delivery SHALL be acknowledged by application code only after final body storage and atomic publication complete. After body or database publication failures, pending mail rows SHALL resume only when a new incoming delivery or explicit EML replay supplies the message again. There SHALL be no scheduled Newsletter recovery or stored recovery payload. Message-ID deduplication SHALL be scoped to user and sender source, and fallback identity SHALL include stable body content. A duplicate SHALL preserve the existing entry and quota. R2 content SHALL exist before entry references are published. User deletion and Lab disable SHALL fence in-flight final commits.

#### Scenario: Concurrent duplicates
- **WHEN** the same email is delivered concurrently or retried with revised payload but the same Message-ID
- **THEN** exactly one entry is published and one daily slot is consumed

#### Scenario: Publication failure after admission
- **WHEN** R2 body publication or entry commit fails after message admission
- **THEN** the message stays pending and the failure propagates; a new delivery can publish one entry without consuming another daily slot, with no automatic background retry

#### Scenario: Disable or delete while processing
- **WHEN** a user disables Newsletter or deletes the account while an accepted message is processing
- **THEN** processing cannot publish new entries for that user

### Requirement: Safe retained Newsletter body
The system SHALL sanitize email HTML, escape plain text, remove unsafe embeds and relative image references, resolve referenced CID raster images as bounded complete data URLs, use signed controlled URLs for remote images and preserve truncation metadata. Newsletter SHALL not be subject to RSS 30-day entry pruning. The first release SHALL NOT register a Newsletter-specific scheduled task or scan bodies for orphan collection. Known unpublished candidates SHALL retain immediate cleanup; interrupted or ambiguous writes MAY leave orphan objects until a later iteration. Newsletter ingestion SHALL not create Inbox bookmarks or trigger AI processing.

#### Scenario: Repeated inline-image references
- **WHEN** a bounded email repeatedly references a large CID image
- **THEN** embedding is bounded independently of the text budget, complete retained data URLs and surrounding text remain intact, and omitted oversized image references set the truncation indicator

#### Scenario: Shared Article typography for Newsletter preview
- **WHEN** received mail is opened in the Feed reader preview
- **THEN** headings, paragraphs, lists, blockquotes, tables, links and code use the existing Article base typography in light/dark/eink at desktop and narrow widths; native mail lists work without the full Article processing pipeline, and long code stays within a locally scrollable block
- **AND** existing stored mail receives these styles at render time while RSS preview presentation, HTML sanitization and signed image handling retain their current behavior

#### Scenario: Malicious email and image handling
- **WHEN** mail contains scripts, tracking images, event attributes, CID images or relative resource URLs
- **THEN** preview cannot execute active content or fetch remote images directly, and safe text remains readable

#### Scenario: RSS retention maintenance
- **WHEN** RSS pruning runs with old RSS and Newsletter entries present
- **THEN** expired RSS entries are removed and subscribed Newsletter entries remain

### Requirement: Unified independently authorized Feed
The system SHALL expose additive private no-store Feed read APIs returning an explicit RSS or Newsletter kind. Reads SHALL enforce active user ownership and each kind's Lab. Pagination SHALL bind user, selected source and effective kinds; an entry anchor SHALL belong to the requested source. Newsletter sources SHALL never trigger RSS polling, history fetches or favicon construction.

#### Scenario: Mixed kinds and independent switches
- **WHEN** both features are enabled and the user then disables only one
- **THEN** Feed shows both kinds initially and only the enabled kind afterwards without leaking disabled bodies or changing old RSS API contracts

#### Scenario: Cross-user or cross-source cursor
- **WHEN** a cursor or before anchor is reused by another user, source or effective-kind set
- **THEN** the request is rejected without revealing another user's content

### Requirement: Always-visible Web Feed and dev pilot
Web SHALL always show Feed in navigation, support stable address provisioning/copy with a first-time account form, and combine independently gated RSS and Newsletter from owned local tables with independent sync streams. RSS-only sessions SHALL retain existing local-first reads and REST fallback. Newsletter SHALL use a separate newsletter_v1 metadata stream, subscribed only for the admitted enabled owner; bodies and mutations SHALL use authenticated APIs. Mixed REST lists SHALL be limited to clients without owned local storage. Newsletter sender names SHALL use a local avatar fallback. It SHALL explain lazy remote image privacy and unsupported first-version actions. Local cache and body state SHALL follow account and per-kind enablement. Dev rollout SHALL use feed+account@newslettereader.slax.dev and one literal feed@newslettereader.slax.dev routing rule to reader-backend with Cloudflare Subaddressing enabled. The production address SHALL use feed+account@newslettereader.slax.com; beta/prod/legacy-main configuration SHALL omit NEWSLETTER_DOMAIN until dev validation is complete and a later rollout is approved. Setting the domain SHALL permit user-Lab provisioning after deployment but SHALL not configure Cloudflare receiving routes. Existing root-domain mail records, Catch-all rules and literal business forwarding SHALL be preserved.

#### Scenario: Both Labs disabled
- **WHEN** the user opens Feed with both features disabled
- **THEN** Feed remains visible with setup guidance and no disabled content

#### Scenario: Newsletter with healthy or pending local synchronization
- **WHEN** Newsletter is enabled and a local PowerSync database is healthy, pending or unavailable
- **THEN** owned cached lists are immediately readable and update through separate RSS/Newsletter streams; empty pending lists wait for first sync rather than switching the whole Feed to REST, and body reads remain authenticated

#### Scenario: Settled empty Feed during background updates
- **WHEN** an enabled owner's first synchronization and local reads have confirmed an empty Feed, and table notifications or Labs revalidation trigger background reads
- **THEN** the empty state remains visible without returning to initial-loading placeholders; new messages still appear, while ownership changes or re-enablement require fresh admission and first-sync readiness

#### Scenario: Switch independent local Feed projections
- **WHEN** Newsletter is enabled or disabled while RSS remains enabled
- **THEN** the Feed changes its enabled local projections and stream subscriptions, fences obsolete requests/previews/cursors, and never exposes stale local Newsletter rows as RSS

#### Scenario: Incoming metadata and retained local pages
- **WHEN** Newsletter content changes or its stream temporarily fails
- **THEN** local metadata updates automatically through the Newsletter stream, previously owned metadata remains readable offline, and bodies still require an authenticated network read unless already held in the current session

#### Scenario: Narrow and themed reading
- **WHEN** a user provisions and reads on narrow or wide Web in light, dark or eink theme
- **THEN** controls remain usable by keyboard, address text does not overflow and reader content follows existing tokens

#### Scenario: Dev activation and rollback
- **WHEN** an operator enables the dev literal feed route and Subaddressing after Worker readiness and later stops the pilot
- **THEN** registered enabled dev users receive mail without per-user routes, unknown feed+ details and the bare feed address are rejected by the Worker, and rollback disables/restores only the pilot feed route while preserving reservations and content

### Requirement: Independent first-release persistence
The system SHALL use existing newsletter platform bindings, without new binding columns or triggers, and one sr_newsletter_feed row per message, combining admission, pending/ready/cancelled deduplication and final content metadata. It SHALL NOT create sr_feed, sr_newsletter_receipt, Newsletter subscriptions or earlier schema compatibility. The unmerged initial migration SHALL be generated from Prisma through the existing script without RSS ALTER, mirror, backfill, trial cleanup migrations, new binding address uniqueness or handwritten CHECK constraints. Every message field SHALL have a Prisma documentation comment. Application Newsletter receiving-name reservation SHALL serialize its lookup/insert using an advisory transaction lock keyed by `newsletter:` followed by the stored receiving name, independently of the configured domain. The existing owner-row lock SHALL remain in place. Newsletter SHALL NOT write any sr_rss table. Existing RSS model, HTTP contracts, fetching/history/retention/save and synchronization SHALL remain unchanged.

#### Scenario: Independent receive and existing RSS writers
- **WHEN** Newsletter is received while existing RSS clients read, write or refresh
- **THEN** Newsletter uses only its own mail table/content and every RSS table/schema/behavior remains the same as before the feature migration

#### Scenario: Concurrent name reservation across domains
- **WHEN** different users concurrently provision the same receiving name using different configured receiving domains in the same database
- **THEN** the shared name-based advisory transaction lock serializes their reservation checks and inserts, exactly one owner obtains the name, and the other receives an address_reserved conflict

### Requirement: Synchronous processing and setup
New email delivery SHALL await content storage and atomic publication. Existing pending duplicates SHALL resume; ready or cancelled duplicates SHALL not publish. No original raw EML or separately stored ordinary attachment binary SHALL be retained for new mail. Referenced MIME raster images SHALL be resolved by Content-ID and embedded as base64 data URLs in final HTML, retained by preview and independent Inbox copying. Readability SHALL NOT run; HTML security sanitization and tracking-image filtering SHALL remain. Shared cron schedules SHALL remain, but no Newsletter recovery or body-collection handler, staged payload, GC cursor or recovery cursor SHALL exist. Only per-message states without processing leases SHALL remain for deduplication and cancellation. A configured domain and user Lab SHALL control admission without NEWSLETTER_ENABLED. Dev SHALL configure newslettereader.slax.dev; beta, prod and the legacy main copy SHALL omit the receiving domain during the dev pilot. The system SHALL NOT assume original-sender retries are guaranteed after Worker infrastructure failure. Automatic recovery is deferred to a later iteration.

#### Scenario: Account repair after enabling
- **WHEN** the user enables Newsletter with a missing, invalid or reserved initial account
- **THEN** the Lab remains enabled without issuing an address, and account repair followed by confirmed creation can provision once

### Requirement: Confirmed collapsible Newsletter setup
The setup card SHALL remember its disclosure preference locally per signed-in user, tolerate unavailable local storage and avoid carrying another user's address, draft, error or confirmation across sessions. Collapsed ready state SHALL retain the title, full address, fixed-name status and copy action. Unconfigured state SHALL retain an actionable setup summary. Expanded state SHALL emphasize the full current address and permanence of the receiving name, with privacy/attachment/management details in lower-emphasis supporting text, using existing Web semantic tokens in light/dark/e-ink at desktop, 768px and narrow widths. The disclosure control SHALL have symmetric 10px horizontal padding and visible keyboard focus.

#### Scenario: Confirm before first creation
- **WHEN** a user submits a valid candidate or presses Enter in the account field
- **THEN** a labelled modal shows the full candidate and explains that its receiving name (the part after feed+) cannot change, including after account rename, while the email domain is managed by service configuration; cancelling performs no writes, while confirmation submits the frozen candidate with pending/duplicate-submit protection

#### Scenario: Occupied account or reserved address
- **WHEN** account setting reports an occupied name or address creation reports a reservation conflict
- **THEN** Web retains the draft, expands the form, identifies the affected field with an announced actionable message and permits another name; infrastructure failure instead offers retry without exposing raw error text

#### Scenario: Disclosure preference and identity changes
- **WHEN** a user collapses the card, reloads, changes signed-in user or loses local-storage access
- **THEN** their available local preference is restored independently; no other user's sensitive state or in-flight confirmation is reused, and storage failure does not block setup/copy

#### Scenario: Disable then re-enable
- **WHEN** a message was pending before Newsletter was disabled and later re-enabled
- **THEN** its durable cancelled state prevents late publication

#### Scenario: Non-dev admission deferred during the dev pilot
- **WHEN** the reviewed beta/prod/legacy-main configuration omits NEWSLETTER_DOMAIN during dev validation
- **THEN** no new Newsletter address can be provisioned and email is not admitted in that installation; enabling Labs alone does not supply a receiving domain

### Requirement: Private content processing and EML diagnostics
Newsletter processing SHALL quietly parse the full bounded MIME body without Readability, preserve complete sanitized mail text and existing HTTP(S) links, resolve referenced CID raster images, and append safe metadata for ordinary attachments. Explicit 1x1/zero-sized or hidden tracking images SHALL be removed before sanitization without remote measurement. MIME subject/sender/date remain authoritative. Offline preview SHALL perform no network or storage calls; local EML replay SHALL preserve plus details and target localhost only.

#### Scenario: Attachment-only or multi-article mail
- **WHEN** mail contains only a binary attachment or multiple useful content sections
- **THEN** a readable metadata body or complete sanitized body remains, with no invented download URL or separately stored ordinary attachment binary

### Requirement: Independent Inbox copy
An authenticated live user with Newsletter enabled SHALL be able to save an owned ready mail without an article URL. Save SHALL copy received content to distinct standard bookmark HTML/text R2 keys, including the HTML snapshot marker, without fetching an original web URL. The owner-isolated bookmark and owner relation SHALL be published atomically. A new copy SHALL follow ordinary account-default sharing without creating a per-bookmark override. A successful response SHALL identify a committed ready bookmark. The system SHALL not assume private_user alone disables public reads.

#### Scenario: Save and repeat
- **WHEN** a user saves a mail, repeats or saves concurrently
- **THEN** one live private bookmark is published with copied content, repeats reuse it and no duplicate quota/bookmark/index rows or personal-state overwrite occur

#### Scenario: Save progress and retry
- **WHEN** a Save to Inbox request is pending in the mixed Feed list or reader preview
- **THEN** both surfaces show saving text and busy state for that entry, with a spinner respecting reduced-motion/eink settings, prevent duplicate activation, and leave other entries without a misleading spinner; completion shows the saved link and failure restores a retryable save action

#### Scenario: Trash restore and deliberate sharing
- **WHEN** a copied bookmark is restored by saving again
- **THEN** it returns to Inbox with marks/tags/star/title and any deliberate sharing choice preserved; a newly created copy follows the owner's current global sharing setting

#### Scenario: Standard Inbox source and sharing defaults
- **WHEN** a user opens a saved mail or changes the account's global sharing setting
- **THEN** the Inbox header reuses the standard Source module with localized Newsletter and sender metadata, no synthetic link/external arrow or implementation/privacy paragraph; absent a deliberate per-bookmark override, the ordinary sharing policy follows the current global setting

#### Scenario: Failure and independent lifetimes
- **WHEN** storage/index/commit fails, Newsletter is disabled, or one content copy is deleted
- **THEN** no referenced successful body is deleted, indeterminate commits are reconciled safely, ordinary indexing failure does not fail a committed save, and Feed/Inbox content lifetimes stay independent

#### Scenario: Internal snapshot and ordinary indexing
- **WHEN** an internal Newsletter bookmark enters generic acquisition/retry/import or sync-create paths, or its indexing fails
- **THEN** no network crawl or pending-state mutation occurs; sync create PUTs are rejected before the generic repository while personal PATCH/delete/restore remain usable. Newly copied content follows ordinary shared indexing/diagnostics; unchanged repeats/restores do not rebuild its content index

### Requirement: Privacy-safe receiving timings
Each email event SHALL emit one structured elapsed-time summary through cleanup for success, duplicate, cancelled, rejected or failed delivery. Summaries SHALL contain only an opaque event identity, byte count, numeric stage durations, outcome, total duration and a five-second slow flag; recipient/sender, subject, content, URLs, base64 and raw infrastructure errors SHALL NOT be logged. The observation target SHALL NOT impose a processing timeout or introduce asynchronous delivery.

#### Scenario: Slow or rejected event
- **WHEN** processing exceeds five seconds or rejects a message
- **THEN** its timing summary records the appropriate slow flag and outcome without sensitive mail data or changing admission semantics

### Requirement: Existing Mobile Inbox compatibility
Existing Mobile saved-mail bookmarks SHALL display a Newsletter source rather than the internal URI hostname. Original-navigation controls SHALL be absent when the bookmark has no HTTP(S) URL. A Mobile Newsletter Feed, setup flow and stream subscription SHALL remain deferred.

#### Scenario: Saved mail in Mobile search and Reader
- **WHEN** an existing Mobile user searches or opens a saved Newsletter bookmark
- **THEN** its source is recognizable and no nonfunctional original-navigation action is presented

### Requirement: Bounded streamed MIME intake
The receiver SHALL consume original MIME once with a 25 MiB raw-byte bound, hash all bytes and verify declared input length. Ordinary attachment bytes SHALL be drained without accumulation or binary storage, retaining attachment metadata. A splitter SHALL bound retained transfer-decoded HTML and plain text to 2 MiB each, CID raster candidates to 5 MiB collectively and structural bytes to 64 KiB before the existing retained-message parser. Aggregate headers SHALL remain bounded to 64 KiB, depth to 32 and MIME parts to 200. Text/CID excess SHALL preserve a readable prefix or omit a complete image with content_truncated. Referenced CID resolution SHALL preserve original first-match order even if the first candidate was omitted. A transport failure SHALL prevent publication and use sanitized infrastructure failure without explicit permanent rejection. No-ID deduplication SHALL include the full original streamed bytes, including discarded attachments.

#### Scenario: Large ordinary attachment
- **WHEN** an allowed-size message has a small readable body and an 8 MiB ordinary PDF
- **THEN** it is received with the body and attachment explanation, without accumulating the ordinary binary in retained content or storing it in R2

#### Scenario: Bounded or failed stream
- **WHEN** input crosses chunk/MIME boundaries, retained-content budgets, or fails before its declared EOF
- **THEN** valid retained content remains bounded and encoded images stay complete, and an input failure never publishes a partial message

### Requirement: Receive result survives resource cleanup
Cleanup SHALL be attempted and timed but SHALL NOT replace a receive success, policy result or original sanitized failure. The one private-data-free summary SHALL report cleanup_failed separately from the existing delivery outcome.

#### Scenario: Successful receive and failed disconnect
- **WHEN** durable publication succeeds and a database disconnect fails
- **THEN** the handler remains successful and the summary reports the successful outcome with cleanup_failed=true

#### Scenario: Receive and cleanup both fail
- **WHEN** receiving fails before completion and cleanup also fails
- **THEN** the original sanitized receive error propagates and cleanup contributes diagnostics only

### Requirement: Consistent Web originals and mixed ordering
Web original-navigation controls SHALL exist only for explicit HTTP(S) targets, following Mobile policy, while Newsletter bookmarks still open their internal Reader. Local and server mixed lists SHALL share the ordering contract of sort_at descending, RSS before Newsletter on a tie, then native ID descending with numeric Newsletter BIGINT comparison. Literal shared fixtures SHALL exercise both implementations and keyset pages.

#### Scenario: Internal mail original and tied pagination
- **WHEN** internal mail appears in list/detail/preview or mixed entries share a timestamp
- **THEN** no nonfunctional original link is shown and local/server entry sequences agree without duplicates or gaps

### Requirement: Readable Newsletter layout tables
Newsletter previews and saved Inbox details SHALL share table fitting behavior and borderless, square table presentation. Single-cell layout rows SHALL not cumulatively indent nested email content. Shared Article table processing SHALL hide whitespace-only tables without media while preserving table structure, annotations and media-only content. Ordinary article data-table styling SHALL remain unchanged.

#### Scenario: Nested email layout and empty spacers
- **WHEN** a Newsletter contains nested single-cell tables and whitespace-only spacer tables
- **THEN** Feed preview and Inbox detail stretch fitting rows, omit table frames and corners, and hide empty spacers without deleting DOM nodes

#### Scenario: Media-only and wide tables
- **WHEN** an Article or Newsletter table contains media or content wider than its reader
- **THEN** media-only tables remain visible and wide tables retain horizontal scrolling without disturbing annotation paths

### Requirement: Preserve mixed-column email layout
Newsletter intake SHALL preserve valid colspan (1–1000) and rowspan (0–65534) attributes on table cells while continuing to remove unsafe attributes; RSS sanitization SHALL retain its existing default. Newsletter rendering SHALL fill missing spans on single-cell rows to the width represented by the same table's rows, without counting nested table rows, replacing nodes or overriding explicit spans. Tables with row spans SHALL keep their original occupancy instead of inferring missing spans. Newsletter cells selected by Article zebra striping SHALL instead have transparent backgrounds, including cells inside nested tables under an outer even row.

#### Scenario: Previously received mixed-column email
- **WHEN** a Newsletter table mixes single-cell rows without span attributes and three-column rows
- **THEN** single-cell rows fill the three columns in both Feed preview and saved Inbox detail, and no alternating Article cell background remains

#### Scenario: Explicit table structure
- **WHEN** incoming mail contains valid spans, invalid attribute payloads or row-spanning cells
- **THEN** valid span semantics survive sanitization, unsafe attributes are removed, explicit spans and row-span occupancy are preserved, and RSS/ordinary Article behavior is unchanged
