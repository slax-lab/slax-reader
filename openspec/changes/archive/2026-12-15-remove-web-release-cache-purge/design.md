# Design

## Context

`deployWeb` called `purgeCache` after `confirmDeployment`, posting `{hosts: [hostname]}` to the zone purge API. `releaseInputs` validated `CF_ZONE_ID` before any remote operation.

## Decisions

- Delete the purge call, the purge helper, the zone validation, and the fixed branch-to-hostname map. Nothing else used them.
- Keep publication, final deployment confirmation, asset retention, and cache headers unchanged.
- Remove the whole `web-release-cache-purge` capability. Its remaining requirement duplicates living specs: Environment selection by target branch is in `github-deployment-environment-selection`, and the build-profile mapping is in `web-pages-release`. Archive retires the emptied capability through `retire_capabilities: true` in `.openspec.yaml`.
- Replace the `web-local-sync` scenario about a purge failure after publication with one where the release succeeds without a purge. OpenSpec rejects a MODIFIED delta that drops a scenario, so the requirement is removed and re-added under a new name with otherwise identical text. The merged, unarchived changes `fix-deferred-reader-takeover` and `retain-web-pending-edits-on-reauth` also carry `web-local-sync` deltas for other requirements; archive this change after them.

## Risks / Trade-offs

- Responses already cached at the edge for the released hostname now expire by their own TTL instead of being evicted at release. Content-hashed `/_nuxt/` assets change path per build, and mutable PowerSync entries and indexes are served `no-cache`, so they are unaffected. Visitor share snapshots use a synthetic cache key outside the hostname and were never evicted by the hostname purge; they still expire after 600 seconds.
- If stale edge content is observed after a release, an operator can purge the hostname manually in the Cloudflare dashboard.
