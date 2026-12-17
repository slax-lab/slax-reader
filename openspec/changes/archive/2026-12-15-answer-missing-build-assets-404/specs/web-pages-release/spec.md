## ADDED Requirements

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
