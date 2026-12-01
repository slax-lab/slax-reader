# Design

## Context

See `proposal.md` for the motivation. The facts below were read from the `dev` branch on December 1, 2026.

- Every capture step assumes an owner account. `POST /v1/bookmark/add_url` is not in the auth whitelist (`apps/api/src/middleware/auth.ts`). `createUrlBookmark` sets `private_user = ctx.getUserId()` (`apps/api/src/domain/bookmark.ts`). `sr_bookmark` is unique on `(target_url, private_user)`. `CrawlWorkflow` stops when the `(bookmark, user)` relation is absent.
- A service can act for a known account. The Telegram callback and the queue consumer call `ctx.setUserInfo(userId, enUserId, '', lang)` and then use the ordinary save path.
- A special account is already configured by a runtime key: `PUBLISHER_USER_IDS` with `isPublisherUser` (`apps/api/src/utils/publishedTime.ts`).
- A visitor can read a snapshot when the owner has `snapshot_sharing` true and no share row disables it (`apps/api/src/utils/bookmarkAccess.ts`). A bookmark with `moderation_result > 0` is unreadable to every non-owner.
- The media article language comes from the owner account (`YoutubeArticleService.languageOf`). A visitor without a session gets the owner's language.
- The living specs `youtube-ai-article` and `podcast-article` require "Generation without business caps": the media flows must not reject or defer work for duration, cost or daily counts.
- Outbound safety helpers exist: `publicTarget` (`apps/api/src/utils/publicTargetPolicy.ts`), `URLPolicie` and `processTargetUrl` (`apps/api/src/utils/urlPolicie.ts`), `turnstileAuth` (`apps/api/src/utils/turnstile.ts`), and the `BOOKMARK_ADD_RATE_LIMITER` binding in `apps/api/src/middleware/rateLimit.ts`.
- The Web auth middleware has a public path whitelist (`apps/web/app/middleware/auth.global.ts`). `/b/` is on it; `/archive` is not.
- The public reader already shows the article introduction, sections, contents list, time links and the transcript toggle (`apps/web/app/components/Snapshot/YoutubeAiArticle.vue`). It has no language switch.
- The existing Fork flow saves a public snapshot into a new account after sign-in (`apps/web/app/composables/bookmark/useBookmarkFork.ts`, change `snapshot-save-auto-resume`).

Not verified in code: what `/b/<id>` shows today for a capture that is not complete, and which HTTP status information the third-party fetchers return to the capture flow. Tasks 3.1 and 4.1 settle both before dependent work.

## Goals / Non-Goals

**Goals:**

- Reuse the capture, media article, public reader and Fork code paths without a second implementation.
- Keep every new rule at the admission boundary, so the capture and media flows stay as they are for account owners.
- Bound the cost of anonymous use with rules that need no change to the media specs.

**Non-Goals:**

- An ownerless storage model for public copies.
- A language switch, a two-language view, or progressive article display.
- A per-guest shadow account or any change to sign-in.

## Decisions

### D1. Archive accounts own guest copies

Guest copies belong to Slax-owned archive accounts: ordinary `sr_user` rows with `snapshot_sharing` true and the `youtube_article` and `podcast` Labs features enabled. A runtime key `GUEST_ARCHIVE_USER_IDS` (for example `en:101,zh:102`) names them, registered the same way as `PUBLISHER_USER_IDS`. An idempotent script creates the rows in each environment. The accounts have no sign-in method.

Why: the save route calls `ctx.setUserInfo` for the archive account and then `BookmarkAddOrchestrator.addByUrl` and `kickoffWorkflow`. Capture, moderation, media generation, public read access and Fork then run unchanged. The unique key `(target_url, private_user)` gives one copy for each link.

Alternatives:

- Ownerless public snapshot table. It needs a second branch in the capture workflow, the media flows, the public reader and Fork. Rejected for the amount of new code and the permanent second path.
- One shadow account for each device, promoted at sign-up. Each guest would store a separate copy, and the account table would fill with anonymous rows. Rejected.

### D2. One archive account for each article language

There are two archive accounts, `en` and `zh`. The save route selects the account from the request language (the Web locale, limited to `en` and `zh`, default `en`).

Why: the media flows read the article language from the owner account. One account for each language gives a Chinese visitor a Chinese article with no change to `languageOf` or to the pinned media variants. A copy address then always shows one language, which is what a shared link needs.

Cost: a web page that guests save in both languages would be captured two times. To prevent this, the lookup for a non-media link also accepts a readable copy that the other archive account owns.

Alternative: one account plus a language parameter through the capture and media flows. Rejected: it changes the media generation rules that `private-bookmark-snapshots` and `youtube-ai-article` specify.

### D3. Anonymous save route

`POST /v1/guest_archive/save`, added to the auth whitelist and to the rate-limited route list. The name avoids the existing bookmark `archive_status` meaning.

Request: `target_url`, `lang`, `turnstile_token`. The device identity comes from the existing `X-Device-ID` header.

Response: `{ bookmark_uuid, result: 'existing' | 'created' }`, or a typed failure: `refused` with a reason code, `limit_reached` with the limit kind, `verification_failed`.

Order of checks, cheapest first, with no outbound request before step 6:

1. Parse the link and apply `publicTarget`.
2. Refuse credential-like parameters (D5).
3. Build the canonical link (D4) and apply `URLPolicie` and the block list (D8).
4. Look up a stored copy (D2). When one exists, return it. This path needs no verification token and no allowance.
5. Verify the Turnstile token, then check the limits (D6) inside one transaction that also inserts the guest save row.
6. Act as the archive account: `addByUrl`, then `kickoffWorkflow`. Return the user-bookmark UUID.

A signed-in user on `/archive` uses the existing `add_url` route from the page; the guest route is not called.

### D4. Canonical link

`publicTarget` (lower-case host, no fragment, no port, no user info), then `processTargetUrl`, then removal of tracking parameters: `utm_*`, `fbclid`, `gclid`, `mc_cid`, `mc_eid`, `ref_src`. Scheme and `www.` variants stay distinct, because the system cannot know that they name the same page.

### D5. Refusal of private and paid content

At admission: `publicTarget` failure; a parameter named `token`, `access_token`, `auth`, `key`, `apikey`, `session`, `sid`, `sig`, `signature`, `password`, or a name that starts with `X-Amz-` or `X-Goog-`; a block list match.

After the fetch, for archive accounts only: a robots `noarchive` directive (meta tag or `X-Robots-Tag`), JSON-LD with `isAccessibleForFree` false, or an origin status 401, 402 or 403 when the fetcher reports it. The capture then ends as failed with a refusal reason, stores no body, and the guest save row is marked refused so the allowance returns.

The check sits in the capture flow behind `isGuestArchiveUser(env, userId)`. Captures of personal accounts do not run it.

Known limit: a soft paywall without markup passes. The block list (D8) is the remedy.

### D6. Limits at admission only

A new table `sr_guest_save` holds one row for each created guest capture: bookmark id, device id, a keyed hash of the network address, link kind (`web`, `youtube`, `podcast`), language, state (`active`, `failed`, `refused`), creation time.

Limits are counts over the current UTC day of rows that are not `failed` or `refused`:

- device: 1 (the change requester's decision);
- network address: 10 (design default, runtime key);
- all guests, media kinds only: 50 (design default, runtime key).

A transaction-level advisory lock on the device id serializes the count and the insert.

Why counts and not duration or spend: the media specs forbid rejection or deferral for duration, cost or daily starts. A count at admission bounds the cost without a change to those flows. The worst case for a day is 50 new media items; at the code price of $0.17 for each transcribed hour plus the article model cost, 50 two-hour podcasts cost about $22.

The earlier discussion draft proposed a 3-hour and 2-hour duration limit and a $10 daily budget. This design replaces them with the media count for the reason above.

### D7. Archive copy in the public reader

The snapshot metadata gets one optional boolean, `guest_archive`, true when the owner is an archive account. The public reader uses it to show the source bar and controls and to hide the owner identity. No other field changes.

Processing state: the metadata already carries the bookmark status. For an archive copy that is not complete, the page shows the processing state and requests the metadata again at an interval until a terminal status. Task 4.1 first records the current behavior of `/b/<id>` for a pending capture. The share cache middleware (`apps/web/server/middleware/share-cache.ts`) must not store a response for a copy that is not complete.

Failed state: the page links to the Wayback Machine and archive.today lookups for the link. The system makes no request to either site.

### D8. Removal and block list

A new table `sr_guest_block` holds exact canonical links and hosts. The save route reads it at step 3. A script `script/guest-archive-takedown.ts <link|host> --apply` adds the entry and sets `moderation_result` on matching archive bookmarks, which makes them unreadable through the existing access rule. Without `--apply` the script only reports.

The removal-request control is a link to the existing contact channel with the copy address in the message. The address of that channel is an open question below.

### D9. Entry page

`apps/web/app/pages/archive.vue`, added to the auth whitelist. The lower part shows the device list ("Saved on this device", browser storage only, newest first, at most 20). For a first visit it shows the examples named in the application configuration; with no configured example the section is absent.

The page is a Web application shell surface: light, dark and e-ink themes (`DESIGN.md` §6), tokens from the Web profile, and the widths of §5.5.

`/archive` keeps the normal application startup. It is not added to the anonymous database bypass of `public-page-startup`; that would change that capability's route list.

### D10. Measurement without a new attribution contract

New client and server events use the existing event intake and the existing device identity. Sign-ups that follow the save action on a copy already carry the snapshot attribution with `source_bookmark_id`. A sign-up from the limit prompt is linked through the existing device alias only.

`signup-acquisition-attribution` has a closed contract for one source and forbids visitor stitching for its count. This change does not extend it.

### D11. Living specs that stay unchanged

- `youtube-ai-article`, `podcast-article`: generation still starts only for an owner with the Labs feature after a save. The owner is the archive account. No cap is added inside the flows (D6).
- `bookmark-fork`: an archive copy is a public snapshot like any other.
- `private-bookmark-snapshots`: archive accounts are ordinary owners.
- `web-login-modal`: the modal copy is unchanged.

## Risks / Trade-offs

- [Abuse of anonymous capture for cost] → Turnstile on each new save, the device, address and site media limits, and the existing route rate limit.
- [Harmful or illegal content under the Reader origin] → the copy is extracted article content without page scripts; the existing moderation step hides flagged captures; copies stay `noindex`; the removal tool blocks repeat saves. The volume can be higher than for account shares.
- [Full text of third-party video and podcast content on a public page] → accepted by the change requester; the removal tool and the existing YouTube takedown script are the response to a complaint.
- [A guest clears cookies to reset the device limit] → the network address limit applies.
- [Shared network address (office, school)] → the address limit is ten times the device limit and is a runtime key.
- [Two archive accounts appear in user counts and reports] → the bootstrap script records their ids; the data reports exclude `GUEST_ARCHIVE_USER_IDS`. Task 8.3 covers this.
- [Vector indexing and other owner-only post-processing run for archive accounts without a reader] → accepted for the first release to keep the capture flow unchanged; measured in task 8.2 before any exclusion is designed.
- [Processing state cached at the edge] → D7 excludes copies that are not complete from the share cache; task 4.3 tests it.

## Migration Plan

1. Deploy the additive migration (`sr_guest_save`, `sr_guest_block`). Both are new tables; code that serves production does not read them.
2. Run the bootstrap script in each environment and set `GUEST_ARCHIVE_USER_IDS` and the limit keys.
3. Deploy API, then Web. Without `GUEST_ARCHIVE_USER_IDS` the route answers unavailable and the entry page shows that state, so the order is safe.
4. Rollback: remove `GUEST_ARCHIVE_USER_IDS`. The route closes; stored copies stay readable; no data is deleted.

## Open Questions

- The address of the removal-request channel (an email address or the existing contact page).
- The example copies for the first-visit state of the entry page. The page works with none.
