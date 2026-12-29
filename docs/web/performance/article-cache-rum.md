# Article HTML cache and LCP reporting

`slax-article-cache` in the article document's Server-Timing header describes
the Web application's HTML cache for that response. Cloudflare CDN cache status
and browser cache reuse are separate. A rejected entry required validation and
fresh rendering, so retain that group separately from a cache miss. Browser
reuse and unsupported or ambiguous markers report `unknown`.

## Verify a release

Confirm that the API Edge receiver is deployed before measuring the new Web
build. Open an approved public canary from the release origin in a normal
browser. Compare a cold load and a repeat load in the same region and variant.
Check the main document's status, `x-bcache` and Server-Timing. After the winning
LCP element paints, interact with the page or leave it. Verify that exactly one
`POST /rum/article-navigation` returns 204 and that its event has the same cache
marker and Web build. A 204 alone does not prove that Workers Logs retained the
event. Exclude any release smoke observations from the analysis window.

## Export the cohort

In Cloudflare Workers Observability, select the production API Edge Worker,
filter the structured field `event` to `article.cache_rum`, and filter `version`
and `build` to the release scope. Preview an event before capturing data. Use
UTC windows after rollout and save aggregates within the account's log retention.
If the Events view reaches a result limit, split the time range or paginate
without duplicate time boundaries. Use the aggregate count to check that the
export is complete. See the [Query Builder](https://developers.cloudflare.com/workers/observability/query-builder/)
and [telemetry REST API](https://developers.cloudflare.com/api/observability/telemetry/methods/query/).

The tool accepts newline-delimited structured payloads. For an Events API JSON
response, the payload is in `source`. Retain only the structured event and avoid
exporting request metadata into the report:

```sh
jq -c '.result.events.events[] | .source | select(.event == "article.cache_rum")' events.json > article-rum.ndjson
node tooling/article-cache-rum-report.mjs article-rum.ndjson > article-rum-summary.json
```

Confirm the effective sample interval with an aggregate query for the same
window and scope. If every event is independently verified to have the same
interval, add that value as `sample_interval` to each normalized row. If sampling
varies, use exact per-event weights when available or report unweighted observed
rows and the limitation. An aggregate average interval alone cannot reweight
individual observations. Compare ingested counts with the closest article-only
browser analytics aggregate using the same browser and time scope. Each tool has
its own browser, delivery and sampling coverage. Early abandonment before the
collector runs and cached HTML from a prior Web build can reduce ingestion.
Record the coverage for each window. Treat browsers without pre-setup visibility
history as having an additional background-navigation measurement limit.

## Read the result

- Compare mean, P75 and P90 TTFB and LCP for each cache group. The slow and poor
  thresholds are LCP above 2,500 ms and 4,000 ms respectively. Report both the
  within-group slow rate and the share of all observed slow loads.
- Report how many visits have LCP and how many LCP visits have complete phases.
  A phase share uses the sum of its time divided by the sum of LCP on those
  same complete observations. Check the slow-only phases and the text/image
  split before ranking work. Report sparse groups explicitly.
- Compare hit and miss within overlapping public canary, device, browser,
  region and build strata. Use this as a composition check. Ranking should
  reflect the number of slow visits affected and the phase time that an
  intervention can plausibly reduce.
- If TTFB dominates the slow hit group, profile snapshot validation. If it
  dominates slow misses, profile uncached metadata and render calls. If a late
  image dominates, compare discovery versus download and inspect the winning
  resource's proxy timings. If the element render phase dominates, use paint
  traces to isolate CSS, fonts or main-thread work.
