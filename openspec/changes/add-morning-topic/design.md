# Morning topic: design

Status: approved by the change requester on 2026-12-27, with the Web mockup. This change implements step 1 of "Order of work" only.

## Intent

The Inbox and Discover wait for the reader. Reader should act first: each morning it offers one piece of content worth reading today. A piece covers one topic, links several articles from different sources, and is chosen for the reader's interests.

Success means that a reader can open Reader, or one email, and find one topic they are glad to have read, without browsing a feed.

## Decided by the requester

- The home page offers one piece each morning.
- One piece holds several URLs. They are articles on the same topic, usually from different sources.
- AI selects the piece from the reader's interests. Each URL has a short description.
- The piece appears on the home page and in an opt-in morning email.
- The first version uses publisher Collections as its only source.

Everything else below is a proposal by the author of this design.

## Goals

- At most one piece per reader per day, with 2 to 5 articles from at least 2 sources.
- A visible reason for the choice, based on the reader's own saves.
- No piece when no topic fits. A missing piece is better than a poor one.
- A topic pool that can accept RSS sources later without a change to matching, the home page or the email.

## Non-goals for the first version

- RSS sources, web search, phone notifications, and the Mobile and Extension home screens.
- Changes to Discover, or a restart of the paused article feed.
- Ranking that learns from clicks or dismissals.

## Anti-goals

- An endless feed, streaks, unread counts, or email that a reader did not request.
- Invented links or claims that the source articles do not support.
- Sending one reader's saves or interests to a model or search provider to build a piece.

## Evidence

The public lists of all 58 production Collections were read on 2026-12-27. Each list returns only its newest 10 articles, so these numbers are a lower bound.

- 332 unique article URLs had a publication date in about the last 3 days.
- 343 list rows in that period came from 51 Collections and 81 hosts.
- A manual reading of titles, not of article text, found about 10 topics with several sources. Examples: memory chip prices, Tesla Cybercab, layoffs at an autonomous-driving supplier, the Adoptium key leak, AI short dramas and DeepSeek pricing.
- Some topics cross Collections. The Adoptium leak appears in both the outage and the supply-chain Collections.
- Coverage is uneven. Technology and business are strong. Psychology and animal articles each came from a single site in this sample, so those readers will often get no piece.
- The data needs filters. The sample contains publication dates in the future and titles such as "空白演示" (blank presentation).

## What the reader sees

The piece sits at the top of the signed-in Inbox at `/`, above the existing content. The Inbox stays in place below it.

    Sunday, December 27

    Memory chip prices: tight now, lower in 2028
    Two or three sentences: what happened and why it matters today.

    Article title                              Source A
    One or two sentences on what this article adds.

    Article title                              Source B
    One or two sentences on what this article adds.

    Because you saved "<title of a related save>"
    [Not for me]              [Email me this each morning]

- Article links use the same destinations as Discover.
- On a narrow screen, show the first two articles and a control that shows the rest.
- The reader can collapse the piece to one row with its title and article count. It starts expanded each morning, and stays collapsed for the rest of the day once collapsed.
- A piece lasts one day: from 07:00 to 07:00 the next day in the reader's time zone. It then disappears, even when no new piece follows. "Not for me" hides it earlier and records feedback.
- On a day with no piece, the home page shows the Inbox alone, with no empty state.
- A reader with no usable saves or preference sees the strongest topic of the day, labeled "Today's topic", with no personal reason. This reader gets no email on that basis.
- The text exists in Chinese and English and follows the interface language. Article titles keep their existing localized or original form.
- A reader with an English interface only gets topics with at least 2 English articles. A reader with a Chinese interface can get Chinese and English articles.

## How it works

1. **Collect.** Once a day, read the public members of eligible publisher Collections that were published in the last 72 hours. Reuse the publication and visibility rules of Discover. Drop future dates, placeholder titles, articles without readable text and duplicate URLs.
2. **Group.** Use the stored article vectors to propose groups. A model then confirms that the articles cover the same topic and removes the ones that do not. Keep groups with 2 to 5 articles from at least 2 sources. A source is the original site. Reader does not store the WeChat account reliably: the site name is the constant "微信". The first version therefore uses the stored byline to tell WeChat articles apart, and treats WeChat articles without a byline as one source. This can count two authors of one account as two sources. The trial records how often that happens, before any crawl or data change is considered.
3. **Write.** For each topic, a model writes the title, the summary and one description per article in both languages, from the stored article text. It refers to articles by the supplied identifiers, and the service adds the URLs. The model never supplies a URL. Output with an unknown identifier or a missing description is rejected.
4. **Match.** Compare each topic with the vectors of the reader's own saves from the last 90 days, at most the newest 100. A topic scores by its closest save, so one save about a new interest counts the next morning. Do not use the stored interest groups: normal saves do not refresh them. A reader with older saves only is matched by the stored average preference. Take the best topic above a minimum score. Skip topics that the reader already received and topics where the reader already saved most of the articles. Matching uses stored vectors and makes no model call per reader. Articles from subscribed Collections are allowed. Discover excludes them, but the piece adds the grouping and the summary, and these topics are often the closest to the reader.
5. **Explain.** Name the reader's own saved article that is closest to the topic. This is a fixed sentence, not generated text. Omit it when the match used the average preference.
6. **Deliver.** The piece is ready by 07:00 in the reader's time zone. Use Asia/Shanghai when the account has none. The email goes out at that time to readers who opted in.

Topic writing is shared, so its model cost depends on the number of topics, not on the number of readers. Check visibility again when the piece is shown and when the email is sent. If fewer than 2 sources remain, withhold the piece.

## Email

- Off by default. A reader turns it on from the piece or from settings.
- It carries the same content as the home page: one piece, no other promotion.
- Each email has a one-step unsubscribe link that works without sign-in, and the standard unsubscribe headers.
- At most one email per day. A retry must not send a second copy.
- Reuse the Resend account. The current helper sends plain text only and needs HTML and header support.

## Failure behavior

- If collection, grouping or writing fails, no new piece appears and no email is sent. Yesterday's piece is not shown as new.
- If a reader's save vectors or preference cannot be read, treat the day as having no piece. Do not show the cold-start topic as if it were personal.
- A failure here must not delay or break the Inbox.

## Order of work

1. **Topic trial, no interface.** Generate topics for 7 days and match them to a few internal accounts. The requester reviews the results. Continue only if the topics are good enough.
2. **Home page piece**, behind a Labs switch.
3. **Opt-in email**, after the home page piece is accepted.

Each step is a separate change and pull request.

## Proposed measures

- Trial: at least 5 good topics on a typical day, and no description that its article contradicts.
- Home page: the share of eligible readers who get a piece on at least 3 days a week, and the share of shown pieces with an opened article.
- Email: opt-in rate, opened articles and unsubscribe rate.

Set targets after the trial, because no baseline exists.

## Approaches considered

1. **Search the web for each reader.** Covers rare interests. Rejected for now: cost grows with each reader, quality is hard to check, and private interests go to a search provider.
2. **Shared topic pool from Collections and RSS, with web search to fill gaps.** Better coverage, but needs a chosen source list. This is the likely next step.
3. **Shared topic pool from publisher Collections only.** Chosen by the requester as the start. It is the fastest way to test topic quality. Its limit is uneven coverage.

## Existing rules that change

- `content-recommendation` approves the publisher Collections as an article pool for the Discover stream only. The change must approve this second use.
- `content-recommendation` forbids consumers from introducing "daily editions". The change must add a specific exception for this feature.
- The article feed stays paused with `no_public_candidates`. The topic pool is a separate product and does not feed that endpoint.
- The "calm software" position discourages notifications that pull readers back. Opt-in email, one piece per day and no streaks keep this feature within that intent.

## Left to the builder

- Grouping and matching thresholds, calibrated in the trial.
- Storage layout, job scheduling, and model choice among the providers already in use.
- Event names, following the existing first-party event pipeline.
