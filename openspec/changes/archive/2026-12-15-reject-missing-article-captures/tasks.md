# Tasks

## 1. Regular URL capture

- [x] 1.1 After proposal approval, reproduce a false success with provider fixtures for origin 404 and 410. Verify the regression fails against the current workflow and retain a provider API error followed by a valid fallback as a control.
- [x] 1.2 Preserve the origin status through the provider adapters and finish the owned capture revision as failed before parsing. Verify both providers, raw and browser retries, ordinary 200 and readable 403 fallback bodies, and preservation of an earlier revision and body.

## 2. Web failure and recovery

- [x] 2.1 Surface the failed state for the saved item in the Web library and on an authorized reader revisit. Verify the pending and successful states, owner access, inaccessible and unknown reader URLs, and localized status feedback.
- [x] 2.2 Connect manual retry to existing capture admission. Verify a valid response on retry publishes to the original owner bookmark and a still-missing source continues to show failure.

## 3. Verification

- [x] 3.1 Run affected API and Web checks and exercise the missing, retry-success, valid, and inaccessible cases in a running environment with controlled source responses. Record commands, outcomes, and gaps in `validation.md`.
- [x] 3.2 Complete the Web verification matrix and obtain the change requester's hands-on acceptance before the task pull request. Record the acceptance in `validation.md`, run `pnpm exec openspec validate --all --strict`, and complete the repository review passes.
