# Tasks

## 1. Providers

- [x] 1.1 Add the TikHub tweet detail types in `apps/api/src/const/moreapi/twitter.ts`, recorded from a live `/api/v1/twitter/web/fetch_tweet_detail` response.
- [x] 1.2 In `apps/api/src/infra/external/socialMedia.ts`, implement `fetchTwitter` through TikHub and map the response into `TweetInfo` (text, author defaults, counts, links, photos, MP4 variants ordered by bitrate, quoted post); implement `fetchTwitterArticle` from the same lookup's `article` object as title, cover and text paragraphs. Remove the twitterapi.io tweet and article requests.

## 2. Capture fallback

- [x] 2.1 In `apps/api/src/domain/crawl.ts`, give any failed status lookup one FxEmbed attempt: a titled article body is saved as an article, otherwise the embed's metadata becomes the tweet, otherwise the lookup error stands. Share the FxEmbed article classification with `fetchTwitterArticleFromProviders`.
- [x] 2.2 Add `tweetFromFxEmbed` in `apps/api/src/utils/parserUtils/processTwitterArticle.ts`, and save a tweet without a valid creation time without a publication date.

## 3. Verification and delivery

- [x] 3.1 Add `test/infra/tikhubTweet.test.ts` and update `test/flow/addUrl/14-twitterArticleCapture.test.ts` for the any-failure fallback, the metadata tweet and the exhausted case.
- [x] 3.2 Run the new capture code against live TikHub for the 39 bookmarks that failed after 2026-12-19 and the reference status, with FxEmbed unavailable locally; record the result in `validation.md`.
- [x] 3.3 Run `pnpm api -- typecheck`, `pnpm api -- lint`, `pnpm api -- test`, `pnpm api -- test test/script/layerArchitecture.test.ts` and `openspec validate --all --strict`.
- [ ] 3.4 Confirm that the production `TIKHUB_TOKEN` includes the Twitter Web API scope (operator).
- [ ] 3.5 After the dev deployment, save an ordinary tweet, a multi-photo or video tweet and an X Article status on dev and confirm the reader content; record it in `validation.md`.
- [x] 3.6 Run the `REVIEW.md` local pre-push review, resolve Important findings, open the PR to `dev`, and close the review loop.
