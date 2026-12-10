# Proposal

## Why

Every Web release currently ends by purging the released hostname's Cloudflare edge cache. The operator no longer wants this step: it couples Web publication to a zone-scoped credential and a Cache Purge permission, and a purge failure fails an otherwise successful release.

## What Changes

- **BREAKING** (operator-facing): a successful Pages deployment no longer submits a Cloudflare cache purge. The release finishes after Pages confirms the final deployment.
- The Web release no longer reads or validates `CF_ZONE_ID`, and the publication step no longer receives it. `CLOUDFLARE_API_TOKEN` needs only Pages permission for Web releases.
- Remove the purge helper, its tests, and the purge sections of `docs/web/deployment.md`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-release-cache-purge`: all requirements are removed. Branch-to-Environment selection remains owned by `github-deployment-environment-selection`, and the build-profile mapping by `web-pages-release`.
- `web-local-sync`: the historical-recovery requirement is replaced by an identical one without the purge-failure scenario, renamed to "Historical recovery failures warn without blocking a release". OpenSpec does not let a MODIFIED delta drop a scenario.

## Impact

Changes `tooling/web-pages-deploy.mjs`, `.github/workflows/web-deploy.yml`, their tests, and the Web deployment documentation. No dependency, cache header, Service Worker, API deployment, or cloud configuration changes. The `CF_ZONE_ID` Environment Secret stays in place because API deployment still uses it.
