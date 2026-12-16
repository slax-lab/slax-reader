## Why

The operator comparing the same assets on two delivery paths also needs a live Discovery request on each path. The browser cannot currently read the public Discovery response from the comparison site. The requester reviewed the anonymous-only, single-origin option in conversation on 2026-12-16 and requested a PR for this change.

## What Changes

- Allow a credential-free GET from `https://global.fakeoai.me` to read the public response and resource timing of `/api/discovery`.
- Keep session responses, personalized results, errors and other routes outside the grant. Preserve the existing private, no-store behavior.

## Impact

Only the Web server handler for Discovery and its tests change. The separate benchmark is deployed outside this repository. No UI, deployment setting, app contract or sign-in change is required.
