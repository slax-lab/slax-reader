# Design

## Context

The notice spans both layouts and three client plugins. Two of the plugins also handle independent responsibilities: recovering failed navigations and preventing automatic reloads on Service Worker activation. See the [proposal](proposal.md) for the reported refresh sequence.

## Goals / Non-Goals

**Goals:** Remove the complete notification path, including its network activity, while keeping those two responsibilities explicit and testable.

**Non-Goals:** Adding any refresh, reload or replacement behavior, extending failed-route-chunk recovery, or changing precaching, PowerSync recovery or installation UI.

## Decisions

- Delete the shared state and its producers together. Hiding the component alone would leave build checks running. Set `checkOutdatedBuildInterval` to `false` explicitly and remove the custom visibility listener and timer.
- Keep `emitRouteChunkError: 'manual'`. A focused client plugin clears the set of chunk errors before navigation and calls `reloadNuxtApp` with the base-prefixed destination and `persistState: true` only for a matching router error. Restoring framework defaults would also permit a deployment-triggered reload.
- Retain custom PWA registration and a no-op `onNeedReload`. Omitting the callback lets `vite-plugin-pwa` reload the document in `autoUpdate` mode. Checking the build ID instead would retain a request with no consumer.
- Remove the PowerSync notice lookup and reports from both attempt and final errors. Keep the existing recovery and diagnostics paths; the version-skew helper has no other runtime caller.

## Risks / Trade-offs

- A stale page loses the advisory refresh action → retain browser refresh and automatic recovery for a failed route import.
- Deleting the entire plugin could strand a reader on a failed navigation → preserve tests for matched, unrelated and previous-navigation errors, and exercise failure against a running build.
