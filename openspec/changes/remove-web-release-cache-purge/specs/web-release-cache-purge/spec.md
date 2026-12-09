## REMOVED Requirements

### Requirement: Web release environments match target branches

**Reason**: Duplicates `github-deployment-environment-selection`, which already requires Web deployments to select GitHub Environment `dev`, `beta`, or `main` from the merged target branch.
**Migration**: None. Environment selection behavior is unchanged.

### Requirement: Successful publication purges only its hostname

**Reason**: The Web release no longer purges the Cloudflare edge cache after deployment.
**Migration**: Cached edge responses expire by their own TTL. Purge the hostname manually in the Cloudflare dashboard if stale content must be cleared immediately.

### Requirement: Purge failures are visible

**Reason**: No purge request is made, so there is no purge failure to report.
**Migration**: None.
