# web-pages-release Specification

## Purpose
Publish reviewed Web changes to three existing Cloudflare Pages projects using environment-scoped GitHub configuration while preserving the projects' runtime bindings and account separation.

## Requirements

### Requirement: Merged Web changes select one release environment

The release workflow SHALL publish only merged pull requests targeting `dev`, `beta`, or `main` in this repository. It SHALL map those branches to GitHub Environments `dev`, `beta`, and `prod`, and Web build profiles `preview`, `beta`, and `production`, respectively. It SHALL build the pull request's merged revision, not the contributor's head revision. Web source, its shared package dependencies, release/build tooling, and root dependency manifests SHALL be included in the release path scope; API-only, Extension-only, and documentation-only changes SHALL NOT trigger Web publication.

#### Scenario: A Web pull request is merged into dev

- **WHEN** an eligible Web pull request is merged into `dev`
- **THEN** the release uses only the `dev` environment's configured destination and the `preview` Web build profile
- **AND** the checked-out source is its merged revision

#### Scenario: Beta and production use their own destinations

- **WHEN** an eligible Web pull request is merged into `beta` or `main`
- **THEN** it selects `beta` with the `beta` profile or `prod` with the `production` profile respectively
- **AND** no other environment is published

#### Scenario: An unmerged or unrelated change occurs

- **WHEN** a pull request is opened, updated, or closed without merging, or contains only changes outside the Web release path scope
- **THEN** it does not publish Web or receive release credentials

### Requirement: Operators provide environment-scoped inputs

Each release SHALL read `CLOUDFLARE_ACCOUNT_ID`, `PAGES_PROJECT_NAME`, and `WEB_BUILD_CONFIG` from the selected GitHub Environment's Variables and `CLOUDFLARE_API_TOKEN` from its Secrets. `WEB_BUILD_CONFIG` SHALL be a JSON object restricted to documented public Web configuration keys. Required values SHALL be validated before publication; unknown keys, malformed values, and missing inputs SHALL fail without fallback to a different destination or a successful no-op. Credential values SHALL NOT enter the client build configuration or deployment artifacts.

#### Scenario: The operator has not filled an environment

- **WHEN** a required input is absent
- **THEN** the release fails before publishing and identifies the input name without printing its value

#### Scenario: A build configuration attempts to inject server credentials

- **WHEN** the build JSON contains an unknown key, including deployment credentials or process-control settings
- **THEN** validation rejects the configuration before invoking the build

### Requirement: Publication targets the existing project's primary deployment

The release SHALL verify the specified Pages project exists under the configured account and obtain its current production branch before publication. It SHALL target that branch even when its name differs from the repository branch. It SHALL NOT create projects, change their production branches, or alter domains. Required `BACKEND` service and `OSS` storage bindings SHALL be checked without mutating them; missing prerequisites SHALL stop publication. The release helper SHALL NOT reject compatibility dates or flags before invoking Wrangler; Wrangler/Cloudflare SHALL remain responsible for interpreting those settings and reporting deployment errors.

#### Scenario: Repository main deploys to a legacy master branch

- **WHEN** repository `main` is released to a project whose production branch is `master`
- **THEN** the uploaded source comes from the merged `main` revision and the Pages deployment branch is `master`

#### Scenario: A project or required binding is unavailable

- **WHEN** the project lookup fails, its production branch is invalid, or required bindings are missing
- **THEN** publication stops with a bounded diagnostic and does not create a replacement project or infer a different account

#### Scenario: Compatibility settings are delegated to the deployment platform

- **WHEN** a project passes the project and binding checks but its compatibility settings are absent, old, or use different flags
- **THEN** the helper proceeds to Wrangler without changing or rejecting those settings
- **AND** any Wrangler or Cloudflare deployment failure still fails the release

### Requirement: Existing runtime configuration and application output are preserved

The release SHALL publish the existing Pages application output, including its server bundle, static assets, routing, headers, and redirects, without uploading a Wrangler configuration that takes ownership of the project's runtime settings. It SHALL preserve existing runtime variables, secrets, and bindings, including bindings not consumed by the release helper. It SHALL NOT perform API deployment, database migration, runtime-secret upload, or cloud-resource provisioning. Configuration files, dotenv files, credentials, and release metadata SHALL NOT be exposed as static assets.

#### Scenario: A project contains additional runtime bindings

- **WHEN** the target project has extra bindings such as a content database
- **THEN** the release leaves those bindings intact rather than replacing them with the build-time template's bindings

#### Scenario: Nuxt produces a generated Wrangler configuration

- **WHEN** the Web build emits deployment configuration beside its Pages output
- **THEN** the publication input excludes that configuration while retaining the compiled application and routing files
- **AND** deployment cannot discover a tracked, generated, or redirected repository Wrangler configuration

### Requirement: Releases are ordered and report real outcomes

Releases SHALL serialize per destination environment without cancelling an in-progress upload. Before publication, the workflow SHALL skip an older revision if a newer change in the same Web release path scope has reached that branch; unrelated changes SHALL NOT invalidate it. A build, upload, or final deployment failure SHALL fail the job. Rerunning a release SHALL retain its original source revision and repeat freshness and prerequisite checks.

#### Scenario: An older release is superseded

- **WHEN** a newer Web revision has reached the target branch before an older job begins publication
- **THEN** the older job reports a superseded skip and does not publish

#### Scenario: A deployment fails

- **WHEN** Pages rejects the upload or reports a failed final deployment
- **THEN** the job reports failure rather than claiming success from a successful upload request alone

### Requirement: Public automation keeps credentials and settings safe

Credential values and raw project responses SHALL NOT appear in public logs, summaries, outputs, caches, or uploaded artifacts. Temporary metadata and release files SHALL be cleaned up after success or failure. Pull-request validation SHALL use synthetic fixtures without production credentials. Operator documentation SHALL enumerate Variables and Secrets, distinguish public browser configuration from server secrets, and explain first-run verification and duplicate-build prevention without embedding live infrastructure identifiers.

#### Scenario: Inspection or publication returns an error

- **WHEN** an external request fails
- **THEN** the job reports a stage and safe status or error category without dumping request headers, response bodies, or secret-bearing process state

#### Scenario: A contributor runs the release tests

- **WHEN** release regressions run in pull-request CI
- **THEN** they exercise destination selection, failure handling, artifact preparation, and deployment argument construction without making a real deployment

### Requirement: Releases retain recent build assets for open pages

A Web release SHALL include, besides its own build, the files under `/_nuxt/` emitted by each production deployment that the target project replaced within the last 7 days and by the deployment that was current when that 7-day window began, at their original paths and with their original bytes, so a page loaded from such a deployment can still load its chunks, stylesheets, fonts, images, Worker scripts, and WASM. Each build SHALL publish an index of the files it emitted under `/_nuxt/` with their digests, and recovery SHALL take only files listed in an earlier deployment's index whose bytes match the listed digest. A retained file SHALL NOT replace or conflict with a file of the current build. Files outside `/_nuxt/` SHALL NOT be retained. Recovery failures SHALL warn and SHALL NOT block publication of a valid current build.

#### Scenario: A page from the previous release loads a route chunk

- **WHEN** a page from deployment A is open, deployment B replaces A, and the page then loads a chunk that only A emitted
- **THEN** the chunk is served as JavaScript with A's original bytes

#### Scenario: Several releases follow within the window

- **WHEN** deployments B and C are published within 7 days of A being replaced
- **THEN** C still serves A's files under `/_nuxt/`

#### Scenario: An earlier file conflicts with the current build

- **WHEN** an earlier deployment's file has the same path as a current file but different bytes
- **THEN** the current file is published unchanged and the conflict is reported as a warning

#### Scenario: An earlier deployment cannot be read

- **WHEN** an earlier deployment's index or a listed file is unavailable, returns HTML, or fails its digest
- **THEN** that file is not published, the release warns with the deployment and path, and publication proceeds

#### Scenario: A file is older than the window

- **WHEN** a file was emitted only by deployments replaced more than 7 days ago, other than the deployment that was current when the window began
- **THEN** it is not retained, even if a later release had carried it

### Requirement: Release summaries report build asset retention

The release summary SHALL report, separately for the PowerSync Worker graph and for other `/_nuxt/` build assets, how many files and bytes the current build provides and how many were retained from earlier deployments, how many earlier deployments were fully recovered, and every recovery warning, so an operator can see whether open pages are covered.

#### Scenario: Retention succeeds

- **WHEN** every earlier deployment in the window is recovered
- **THEN** the summary reports their count as fully recovered and lists retained files and bytes

#### Scenario: Deployment addresses require authentication

- **WHEN** earlier deployment addresses answer with an authentication redirect
- **THEN** the summary reports unknown coverage and names the affected deployments rather than reporting an empty history

### Requirement: A missing build asset answers 404

A Web deployment SHALL answer a request for a path under `/_nuxt/` that it does not contain with status 404 and a response that is not stored by caches, instead of the application shell. Every file the deployment contains under `/_nuxt/`, including retained earlier-build files, SHALL keep its existing response, and paths outside `/_nuxt/` SHALL keep the existing single-page application fallback. The not-found page SHALL NOT be listed in the build asset index or recovered by release retention.

#### Scenario: A page requests a chunk removed by a release
- **WHEN** a page opened before a release requests a `/_nuxt/` chunk that neither the current build nor retention provides
- **THEN** the response is 404 and not cacheable, and Nuxt's chunk-error handling reloads the destination

#### Scenario: Missing build manifest
- **WHEN** a page requests `/_nuxt/builds/meta/<id>.json` for a build the deployment does not contain
- **THEN** the response is 404 instead of HTML with status 200

#### Scenario: Application routes and existing assets
- **WHEN** a client requests an existing `/_nuxt/` file, `/_nuxt/builds/latest.json`, or an application route such as `/bookmarks/<id>`
- **THEN** the response is unchanged from before this requirement
