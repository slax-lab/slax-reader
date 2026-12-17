# Design

## Context

Zyte returns the origin status in its response body. Its adapter currently throws the same error type for service HTTP errors and origin HTTP errors. ScrapingBot already forwards its reported origin error status alongside the body. The regular workflow uses this value for browser retry decisions but still passes that body to the parser.

A controlled fixture on `origin/dev` at `f83bb7b9` sent a Zyte origin 404 followed by a ScrapingBot origin 404 with an `Example Domain` body. The actual regular fetch and parser passed that title to the capture writer once. The providers and persistence were stubbed for this reproduction.

The existing capture revision guard can transition a capture to `failed`. Web already receives that status in its bookmark list. The Web reader uses a separate content endpoint and must preserve its current owner and sharing checks when presenting a failed capture.

## Goals / Non-Goals

Keep the provider status boundary explicit and use the shared failed capture state. The change targets regular server-side URL capture and Web recovery. It leaves specialized routes, client-supplied article bodies, and content moderation under their current contracts.

## Decisions

- Preserve the distinction between an origin response and a provider request failure at the adapter boundary. Treat origin 404 and 410 as terminal before parsing, including on the browser-render retry path. Service failures retain their existing fallback behavior. The existing test that accepts readable fallback HTML carrying a reported 403 establishes a narrower compatibility boundary than rejecting every 4xx.
- Use the guarded failed transition for the current capture revision. Leave the saved relation and any previously published body intact. Use the settled capture state for failure feedback so a successful add request can still acknowledge that the URL was saved before the capture finishes.
- Use the existing status for Web presentation. The wording describes a failed capture and offers a manual retry without guessing the HTTP status for other failures. On a direct Reader revisit, distinguish an authorized failed capture from an unknown or inaccessible bookmark before rendering an owner-only recovery action.
- Use the existing add-URL endpoint and workflow dispatch for a retry identified by the owner bookmark UUID. The admission advances the existing private article's revision with a guarded update. This preserves the exact stored URL, including URLs saved by PowerSync before REST normalization. The admission leaves shared historical records and Fork copies under their existing ownership rules.

## Risks / Trade-offs

- A provider's own 404 can resemble an origin 404 in logs. Preserve a structured distinction and exercise both cases with response fixtures.
- A short placeholder can look like valid prose. Restrict this change to explicit origin status and cover a successful response with similar text as a regression control.
- A retry or competing capture can supersede an earlier attempt. Verify the existing revision guard, retry identity, and preservation of an already published body.
- PowerSync can publish the retry's pending state before the HTTP response arrives. The row must release its retry lock if that update removes the recovery control.
