# Proposal

## Why

The tweet provider, twitterapi.io, permanently discontinued its API on 2026-12-19. Since 2026-12-19 08:59 UTC every saved `x.com/…/status/…` link has failed: 39 bookmarks from 13 users through 2026-12-21, all still in their libraries with status `failed` and no body. Saving had succeeded 19-40 times a day before. No fallback ran: `fetchTwitter` throws `FetchThreePartyError()` ("Unknown error") on the provider's non-2xx answer, and `fetchTwitterData` tries the embed provider only when the error ends with `Failed to fetch tweet`, which marks an empty lookup. Production logs show no FxEmbed request after the outage began.

TikHub already supplies Xiaohongshu, WeChat, Weibo, Reddit, Toutiao and YouTube captions through the existing `TIKHUB_TOKEN`. Its `/api/v1/twitter/web/fetch_tweet_detail` returned all 39 failed tweets plus the reference status `2100956349601624464` in a local run: full text (including long posts), author, creation time, counts, all photos, MP4 variants by bitrate, the quoted post and expanded links. For the 26 of them that share an X Article it also returned an `article` object with title, preview, plain full text and cover. TikHub has no separate X Article endpoint, and its full text carries no inline images.

## What Changes

- Ordinary tweets read the status from TikHub `fetch_tweet_detail` and map it into the existing tweet structure, so tweet rendering, article discovery, quote handling and media proxying stay unchanged.
- Any failure of that lookup falls back to the existing FxEmbed provider once. A usable embedded article body is saved as an article; otherwise the embed's Open Graph metadata (author, text, image or video) is saved as a tweet. Capture fails only when both yield nothing.
- X Articles keep FxEmbed as the first source. The article API fallback, previously twitterapi.io, now reads the `article` object from the same TikHub status lookup and saves its title, cover and text paragraphs.
- A tweet without a known creation time is saved without a publication date instead of an invalid one.

The change requester chose TikHub plus the FxEmbed fallback for ordinary tweets and FxEmbed for articles in the conversation on 2026-12-21, with both sources tried once by default. The local run then showed that TikHub does return article text, so articles also use it after FxEmbed.

Not in scope: the X GraphQL `web_v2` endpoint (the local token lacks its scope); recapturing the 39 failed bookmarks, which is a production write that needs separate authorization; the disabled mention monitor (`bookmarkJob.ts` keeps it commented out) and its twitterapi.io client; rendering quoted posts from TikHub data instead of FxEmbed.

## Capabilities

### New Capabilities

- `tweet-capture`: Which providers supply an ordinary saved tweet and how capture falls back between them.

### Modified Capabilities

- `x-article-capture`: The article API fallback is TikHub's status lookup, and any failed initial lookup, not only an empty one, falls back to the embed provider.

## Impact

- Code: `apps/api/src/infra/external/socialMedia.ts`, `apps/api/src/domain/crawl.ts`, `apps/api/src/utils/parserUtils/processTwitterArticle.ts`, a new `apps/api/src/const/moreapi/twitter.ts`, and tests under `apps/api/test`.
- Configuration: production `TIKHUB_TOKEN` must include the Twitter Web API scope. Without it TikHub returns 403 and every tweet uses the FxEmbed fallback.
- Cost: TikHub bills about US$0.001 per request; 736 tweets were saved in the 30 days before the outage, so the expected cost is a few US dollars a month.
- Sequencing: no unarchived change carries a delta for `x-article-capture`; `tweet-capture` is new.
- Versions: API only. No CLI, Extension or Mobile package output changes.
