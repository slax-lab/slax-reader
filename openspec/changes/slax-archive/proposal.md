# Slax Archive: save and share a link without an account

**Status: awaiting human review.** No implementation starts before the change requester approves this proposal.

## Why

A visitor without an account cannot use Slax Reader. The Web root sends an anonymous visitor to `/login`, and every save route needs a session. The capture, YouTube article, podcast article, public snapshot and Fork abilities exist, but only account owners can start them. The change requester wants an entry that gives the basic result at once and then leads a part of those visitors to sign up.

## What Changes

- Add Slax Archive, a sub-project of Slax Reader, at `/archive` on the Reader Web origin. An anonymous visitor pastes one link: a web page, a YouTube video or a podcast episode.
- Add an anonymous save route. It stores a public copy under a Slax-owned archive account and returns the copy id. The copy opens in the existing public reader `/b/<id>`; that address is the share link.
- One link has one copy for each article language (English, Chinese). A second visitor who pastes the same link gets the stored copy at once.
- A guest gets one new save for each device in a UTC day. A stored copy opens without limit. Every limit leads to the existing sign-in modal.
- The public copy shows while the original page is live. The system refuses private targets, links that carry credentials, pages that declare `noarchive`, pages that declare paid content, and blocked links.
- The public reader shows an archive copy with a source bar (saved date, original link, removal request), a copy-link control and a control for the next link. It shows a processing state until the capture completes.
- YouTube and podcast copies show the full article. The existing detail presentation is reused without a new layout.
- The entry page and the new controls support English and Chinese and follow the existing Web visual contract.
- A removal tool hides a copy and blocks the link from later saves.
- The system records save, result, share and sign-in prompt events with the existing device identity.

Not in this change:

- Fallback lookups in external archives (Wayback Machine, Common Crawl) for a dead page.
- Refresh of a stored archive copy, and multiple dated copies of one link.
- Import of the device list into a new account, a "notify me when ready" sign-in offer, highlight-before-share, and an open counter.
- Audio transcription for a YouTube video without captions.
- Changes to the sign-in modal copy, the account model, or the media generation rules of account owners.

## Capabilities

### New Capabilities

- `slax-archive`: anonymous save of a link into a public archive copy, its limits, refusal rules, public presentation, removal, languages and measurement.

### Modified Capabilities

None. Section "Decisions" of `design.md` records why `youtube-ai-article`, `podcast-article`, `bookmark-fork`, `signup-acquisition-attribution` and `public-page-startup` keep their current requirements.

## Impact

- `apps/api`: one new anonymous route and its controller; a guest save service; two new tables (guest saves, blocked links) with an additive migration; a refusal check in the capture flow for archive accounts; one removal script; one account bootstrap script; new runtime keys registered in `script/deploy/runtimeKeys.ts` and `script/generate-worker-types.ts`; the auth whitelist and the rate-limited route list.
- `apps/web`: one new public page `/archive`; additions to `app/pages/b/[id].vue` for archive copies (source bar, controls, processing state); the auth route whitelist; English and Chinese locale strings; the share cache rule for copies that are not complete.
- `packages/contracts`: one new request/response pair, one optional field on the snapshot metadata, and the new event names. The field is additive.
- Data: two Slax-owned archive accounts (one for each article language) in each environment.
- Cost: each new guest save can start one fetch. A new media save can start one caption or transcription job and one article generation. `design.md` gives the limits that bound this cost.
- Package versions: the contract additions are optional fields. Before the task pull request, the human decides whether the CLI, Extension or Mobile versions increment (`docs/release/VERSIONING.md`).

Source material: the change requester's decisions of December 1, 2026 (product name, address under the Reader origin, one free save, podcasts for guests, full text on public media pages, English and Chinese, existing visual contract, reuse of the content detail page, public copies of live pages except private or paid content).
