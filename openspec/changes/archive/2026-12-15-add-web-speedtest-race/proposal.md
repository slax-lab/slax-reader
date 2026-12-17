# Proposal

## Why

Mainland users reach the Web assets through Cloudflare, which routes China Mobile to Seattle. A CloudFront mirror of the same assets, `r-aws.slax.com` (origin `r.slax.com`, HTML still served only by Cloudflare), was measured overnight on 2026-12-09/10 from mainland probes: for China Mobile, connection plus first byte took a median 280 ms on CloudFront against 663 ms on Cloudflare (CloudFront faster in 115 of 123 cold pairs), and full downloads from about 90 itdog nodes took 734–988 ms against 1690–2158 ms. China Unicom and China Telecom were close, and the per-node winner changed between runs. Those probes measure single files; they do not show what a real browser gets when every first-screen file is fetched from both hosts at once and the faster copy is used.

The change requester wants that measured in a real browser on production with the smallest possible change, before any decision about routing assets for normal pages.

## What Changes

- Add a public `/speedtest` page, prerendered like `/login`. Only this page races its assets: its first-screen scripts and styles are fetched from the page origin and from the mirror at the same time, each file uses whichever copy finishes downloading first, and the other request is cancelled. The application then starts from the winning copies.
- The page shows, per file, which host won and how long each host took (or that it was cancelled or failed), the time until all first-screen files were ready, how many files each host won, which host later chunks load from, and which page-origin files came from the browser cache (the browser hides this for the mirror's cross-origin responses).
- The mirror is configured only for the `production` environment profile (`https://r-aws.slax.com`), overridable for local builds. Without a mirror the page loads normally and says the race is not enabled.
- The local database (PowerSync) does not start on `/speedtest`, because its workers cannot start from the mirror's origin and its startup would compete with the measurement.

Non-goals: no change to how any other page loads; no cookie or stored preference; no telemetry beyond what the page displays; no routing by network or carrier.

## Capabilities

### New Capabilities

- `web-asset-speedtest`: a public Web page that loads its own first-screen assets by racing the page origin against a configured asset mirror and reports the result.

### Modified Capabilities

None.

## Impact

- Web only: `apps/web/nuxt.config.ts` (environment profile, runtime config, route rule), a Nitro `render:html` plugin and its helper, the `/speedtest` page, the auth middleware allowlist, the PowerSync client plugin, and English and Chinese strings.
- No API, contract, Extension, Mobile, or CLI change. Web carries no package version (`docs/release/VERSIONING.md`).
- Design checkpoint: the page is a standalone, unlinked diagnostic surface. The change requester asked for the implementation directly, so no requirements-discovery demo was made (`DESIGN.md` §10.1).
