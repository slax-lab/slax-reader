# Validation

## Scope

Worktree `.local/worktrees/tikhub-tweet-capture`, branch `fix/tikhub-tweet-capture`, cut from `origin/dev` at `550e73c2`. The change requester asked for a PR in which ordinary tweets use TikHub with the FxEmbed fallback, articles use FxEmbed, both sources are tried once by default, and the change is tested locally first.

Requested outcomes:

- Saving an ordinary tweet works again: **partial**. The new code captured every affected tweet against live TikHub locally; production depends on the deployed `TIKHUB_TOKEN` scope and was not exercised.
- X Articles keep FxEmbed first: **verified in tests**, live FxEmbed not exercised (it is the Worker service binding `SlaxTwitterFxembed`, unreachable outside Cloudflare).
- Both sources tried once: **verified in tests** for both orders.

## Evidence that motivated the change

Read-only production queries on 2026-12-21: from 2026-12-19 08:59 UTC every `twitter_fetching` step failed with `Unknown error` (135 attempts, 39 bookmarks, 13 users, all `status = failed`); `reader-core` logged twitterapi.io `service_discontinued` 135 times; no FxEmbed log line after 08:59 UTC, against 11 in the preceding 2.5 days.

## Live provider check

Real TikHub, credentials loaded with Node's `--env-file` from `deploy/local/.dev.vars`; no value was printed. FxEmbed was replaced by a binding that always fails, so the run exercised TikHub alone and the article path's TikHub fallback.

- Endpoint scope: `/api/v1/twitter/web/fetch_tweet_detail` answered 200; `/api/v1/twitter/web_v2/fetch_tweet_detail` answered 403 "API Token lacks required permissions" for the local token, so this change uses the `web` endpoint.
- `CrawlService.fetchTwitterData` with the new code on the 39 failed status IDs: 39 captured, 0 failed. 14 became tweets (text up to 2,048 characters for a long post; up to 20 photos; one with two videos and a quoted post; another with a quoted post; every one with a creation time and no `"undefined"` attribute in `HtmlBuilder.buildTweet` output). 25 became articles from TikHub article data, each with a title, a cover and 25-387 paragraphs.
- The reference status `2100956349601624464` failed once in that run with TikHub's generic HTTP 400 "Request failed. Please retry" and succeeded in three immediate retries with article data. In production that first failure falls back to FxEmbed and the Workflow step retries.
- TikHub returns the same HTTP 400 message for nonexistent IDs, so a deleted tweet is indistinguishable from a transient error and takes the FxEmbed fallback.

## Automated checks

- `pnpm api -- test test/infra/tikhubTweet.test.ts`: 7 passed. Request path and parameter; mapping of text, author defaults, counts, links, photo order, MP4 ordering without the HLS variant, quoted post; built HTML with every photo, the highest MP4, the full text, the expanded link and no `undefined`; empty data; non-200 body code; article title, cover and non-blank paragraphs; missing article.
- `pnpm api -- test test/flow/addUrl/14-twitterArticleCapture.test.ts`: passed, including the new cases: a provider error falls back to FxEmbed once without calling the article API; an unavailable embed keeps the provider error; metadata-only embed saves an undated tweet (`published_at` absent); an embed with neither keeps the provider error; an empty lookup with an unavailable embed keeps `Failed to fetch tweet`.
- `pnpm api -- typecheck`: passed.
- `pnpm api -- lint`: 0 errors, 317 existing warnings.
- `pnpm api -- test test/script/layerArchitecture.test.ts`: 45 passed.
- `pnpm api -- test`: 300 files passed, 21 skipped; 4,891 tests passed, 171 skipped, 0 failed.
- `openspec validate --all --strict`: 208 passed.

Substituted dependencies: Prisma clients generated with synthetic database URLs; FxEmbed as a failing stub in the live run and as fixtures in tests.

## Running environment

Not verified, because it needs a deployment and the production token:

- Production `TIKHUB_TOKEN` scope for the Twitter Web API (task 3.4). Without it every tweet takes the FxEmbed fallback.
- Live FxEmbed responses for ordinary tweets through the service binding on dev (task 3.5).
- Recapturing the 39 failed bookmarks, a production write outside this change.

## Review

Local `REVIEW.md` pre-push review, change-id `tikhub-tweet-capture`:

- Bugs: no Important findings. The fallback no longer repeats the status provider, so an empty lookup no longer reaches the article API; the delta spec states this. Long posts keep legacy entity indices, which address the shared prefix of the full text, and `renderTweetText` already skips out-of-range segments. Workflow step retries still apply on a thrown error.
- Security: no Important findings. No new credential, dependency or log of provider secrets; TikHub failures log the existing response text. Author fields are still interpolated into `tweet-header` attributes unescaped by `HtmlBuilder.buildTweet`, as they were with twitterapi.io data; this change does not alter that behavior.
- Compliance: the diff matches the proposal and both delta specs. No UI surface. API only; no CLI, Extension or Mobile version bump.
