# Design

## Context

See `proposal.md`. `/speedtest` is prerendered with `ssr: false`, like `/login`, so its HTML is a static file and the race loader is written into it at build time by a Nitro `render:html` plugin. The mirror `r-aws.slax.com` is a CloudFront distribution whose origin is `r.slax.com`; both send `access-control-allow-origin: *` and `cache-control: public, max-age=31536000, immutable` for `/_nuxt/` files, and the site sends no Content Security Policy.

## Decisions

### Rewrite the head of one prerendered page

For `/speedtest` only, the plugin removes Nuxt's import map, the first-screen `stylesheet` and `modulepreload` links, the entry module script, and the generic `prefetch` links, and puts an inline loader in their place with the list of removed files. If any expected part is missing (no import map, no entry, or an entry outside the build assets directory), the head is left untouched and the page loads normally. Other paths return before any work.

### Race whole downloads, then let the browser reuse them

Each file is fetched from both hosts with `fetch` in `cors` mode with `same-origin` credentials, which matches how `crossorigin` scripts and stylesheets are requested. The first response whose body finishes downloading wins and the other request is aborted. The winning body is then in the HTTP cache under the winner's URL (the files are immutable), so the stylesheet links, module preloads, and entry script the loader inserts next are served from the cache instead of downloaded again. Deciding on whole downloads rather than first response headers matters: the page origin's connection is already open from the HTML request, so its headers would almost always arrive first even when the mirror delivers the body sooner.

A 10-second timeout per file falls back to the page origin, so a stalled connection cannot keep the page from starting.

### One URL per module through an import map

Vite chunks import each other by relative URL, so a chunk loaded from the mirror would request its dependencies from the mirror. The loader writes an import map that maps each first-screen module, under both hosts, to its winning URL, maps `#entry` to the winning entry, and maps each host's build assets directory to the host that won most files. Every module therefore resolves to one URL whichever host its importer came from. The same majority host is set as `app.cdnURL` before the entry runs, so Nuxt's own preload links for later chunks agree with the import map.

### Keep the local database off this page

PowerSync creates its workers from chunk URLs. A worker cannot start from another origin, so with chunks on the mirror its startup would fail and fall back; it would also compete with the measurement. The PowerSync plugin returns its unavailable state on `/speedtest`, as it already does for the extension bridge page opened directly. The page has no navigation into the application.

## Risks

- A browser without import map support would load modules from mixed hosts; the supported browsers all support import maps.
- The winning copy is executed without comparing it with the origin's copy, so a misconfigured or compromised mirror could run code with the site's origin on this page. The mirror is a project-owned CloudFront distribution of `r.slax.com`, configured only for `production`, so this diagnostic page trusts it as-is; verifying bodies against build-time hashes is the hardening if the race is ever extended to other pages.
- Results from a warm browser cache are not network measurements; the page marks cached files instead of trying to bypass the cache, which would also defeat the reuse above.
