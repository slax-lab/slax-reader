# bookmark-overview-generation Specification

## Purpose
Generate bookmark overviews and tags at save time and retry transient provider rate limits without losing the paid generation step.

## Requirements

### Requirement: Save-time overview and tags survive a transient provider rate limit

When a bookmark saved by a subscribed account is post-processed, a provider rate-limit failure (HTTP 429) of the overview and tag generation SHALL be retried at most twice, after waits of 5 and 20 seconds, within the existing post-processing step. A generation that succeeds on a retry SHALL be written exactly as a first-attempt success. Any other failure, or a rate limit on the final attempt, SHALL be recorded as a failed `generate_overview_and_tags` step and alerted as before, without further retries.

#### Scenario: Rate limit clears on retry
- **WHEN** the first generation attempt returns HTTP 429 and a retry succeeds
- **THEN** the overview and tags are written and the step is recorded as successful

#### Scenario: Rate limit persists
- **WHEN** the generation returns HTTP 429 on the first attempt and on both retries
- **THEN** no overview is written, the step is recorded as failed and the operator alert is sent

#### Scenario: Other provider failure
- **WHEN** the generation fails with a status other than 429
- **THEN** it is not retried, and the step is recorded as failed and alerted as before
