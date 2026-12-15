# Validation

The change was implemented on branch `fix/collection-feed-order` (`ec1eef6c`, pull request #805) and merged into `feat/discovery-collections` (pull request #802) on December 9, 2026 at the change requester's request. This record covers the running-environment check and the hands-on acceptance.

## Requested outcomes

| Outcome | Result | Limits |
| --- | --- | --- |
| Collection articles are ordered, grouped and dated by publication time | verified | Local data from the production publisher Collections |
| The feed switcher puts the Collection with the newest published article first, without the reader opening it | verified | REST path; the local-first PowerSync path was covered by unit tests only |

## Automated checks

The checks recorded on #805 (`tasks.md` 2.1) passed on `ec1eef6c`. After the merge, on `feat/discovery-collections`, `pnpm api -- test`, `pnpm web -- test` and `pnpm exec openspec validate --all --strict` passed; see the pull request's Test plan for the counts.

## Running environment

Local API Workers (`localhost:8787`) and the Web dev server against local PostgreSQL with the 44 imported publisher Collections. A new reader signed in by email code and subscribed through `POST /v1/collection/subscribe` to SlaxHackerTube, SlaxSmallShops and SlaxJobsLayoffs, whose newest articles were published on November 18, December 7 08:46 and December 7 11:39 (UTC).

- `GET /v1/collection/subscribed_list` returned SlaxJobsLayoffs, SlaxSmallShops, SlaxHackerTube.
- An article published now was starred into SlaxHackerTube. Without opening it (`last_read_at` stayed empty), the list returned SlaxHackerTube, SlaxJobsLayoffs, SlaxSmallShops.
- An article published on June 15, 2025 was starred into SlaxJobsLayoffs today. The list order did not change, and `/api/collection/SlaxJobsLayoffs` returned it last of 15, after the July 2026 article. On `/c/SlaxJobsLayoffs` page 2 it appeared under 2025 年 6 月, dated 2025-06-15, after the 2026 年 7 月 group.

The two test articles and the subscriptions were removed afterwards; the Collections' `starred_count` and weekly counts returned to their earlier values.

## Not verified

- The local-first feed switcher (`SUBSCRIBED_SQL` over PowerSync) in a running environment; the local stack had no PowerSync service. `tests/unit/composables/bookmark/subscribedCollectionsOrder.spec.ts` covers the query.

## Hands-on acceptance

The change requester reviewed the collection article and feed switcher order and accepted it on December 9, 2026, after #805 had opened, and asked for the change to ship with #802. No adjustments were requested.
