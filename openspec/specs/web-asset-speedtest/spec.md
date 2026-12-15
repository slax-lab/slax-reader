# web-asset-speedtest Specification

## Purpose
Let the team measure, in a real browser, whether loading Web assets by racing the page origin against an asset mirror is faster, without changing how any other page loads.

## Requirements

### Requirement: The speed test page races its first-screen assets

When an asset mirror is configured, the `/speedtest` page SHALL fetch each of its first-screen scripts and stylesheets from the page origin and from the mirror at the same time. For each file, the copy whose download completes first SHALL be used and the other request SHALL be cancelled. A file SHALL fall back to the page origin when both requests fail or neither completes within 10 seconds. The application SHALL start only after every first-screen file has been decided, and every module SHALL be loaded from exactly one URL, so a module is never instantiated twice. Chunks loaded later SHALL come from the host that won the majority of first-screen files.

#### Scenario: Each file uses the faster host

- **WHEN** the page loads and the mirror finishes some files first while the origin finishes others first
- **THEN** each file is used from the host that finished it first, the other request for that file is cancelled, and the page starts normally

#### Scenario: The mirror is unreachable

- **WHEN** every request to the mirror fails
- **THEN** every file is used from the page origin and the page starts normally

#### Scenario: Both hosts stall

- **WHEN** neither host completes a file within 10 seconds
- **THEN** that file is loaded from the page origin

### Requirement: Only the speed test page races

Pages other than `/speedtest` SHALL load their assets exactly as before.

#### Scenario: Another page is opened

- **WHEN** any page other than `/speedtest` is loaded
- **THEN** its HTML contains no race loader and its assets load from the page origin

### Requirement: The speed test page reports the race

The page SHALL show, for each first-screen file, the winning host and, per host, the completion time, or that the request was cancelled or failed. It SHALL show the time until all first-screen files were decided, how many files each host won, and which host later chunks load from. It SHALL mark page-origin files that the browser served from its cache, because their timings do not reflect the network; the browser does not expose this for the mirror's cross-origin responses, so the count is a lower bound. When no mirror is configured, the page SHALL state that the race is not enabled.

#### Scenario: A first visit

- **WHEN** the page finishes loading with the race enabled
- **THEN** it lists every first-screen file with its winner and per-host result, and the summary totals

#### Scenario: A repeat visit

- **WHEN** the files are already in the browser cache
- **THEN** the page marks the page-origin files served from the cache and states that at least that many files came from the cache

#### Scenario: No mirror is configured

- **WHEN** the page is built for an environment without a mirror
- **THEN** it loads normally and states that the race is not enabled

### Requirement: The speed test page needs no session and does not start the local database

The `/speedtest` page SHALL be reachable without signing in, and SHALL NOT start the local database, whether or not the visitor is signed in.

#### Scenario: A signed-out visitor

- **WHEN** a visitor without a session opens `/speedtest`
- **THEN** the page loads without redirecting to sign-in

#### Scenario: A signed-in visitor

- **WHEN** a signed-in visitor opens `/speedtest`
- **THEN** the local database is not created and no database worker is started

### Requirement: The mirror is configured per environment

The asset mirror SHALL be set only in the `production` environment profile, to `https://r-aws.slax.com`, and a local build MAY override it.

#### Scenario: A beta build

- **WHEN** the Web app is built for `beta`
- **THEN** `/speedtest` has no mirror and reports that the race is not enabled
