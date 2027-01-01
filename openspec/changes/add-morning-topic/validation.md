# Validation

Scope so far: steps 1 to 6 of the implementation plan. The 7-day trial has not started.

## Requested outcome

| Outcome | Result | Limit |
| --- | --- | --- |
| An operator can build topics and match internal accounts without a user-visible change | verified | Exercised locally with a substituted vector index and model |
| Topics are good enough to build the home page piece | unverified | Needs the 7-day trial on beta and the change requester's decision |

## Automated checks (2026-12-27)

| Command | Result |
| --- | --- |
| `pnpm --dir apps/api test --shard=N/3` for the 3 shards, after the review corrections | 5071 passed, 1 failed, 194 skipped. The failure is local and not related to this change: `devPortGuard.test.ts` copies the Node binary, and the copy of a Homebrew Node cannot always load `libnode`. A repeat failed the same way in `rootDeployment.test.ts` instead. Both files pass alone, and this change does not touch them |
| `FORK_TEST_DATABASE_URL=… pnpm --dir apps/api test test/infra/dbMorningTopic.test.ts` | 4 passed on a temporary PostgreSQL server with all repository migrations. The three database tests are skipped without the variable |
| `pnpm --dir apps/api typecheck` | passed |
| `pnpm --dir apps/api lint` | 0 errors |
| `pnpm exec openspec validate --all --strict` | 226 passed |

`EXPLAIN ANALYZE` of the candidate query with 60 Collections and 120,000 members used `sr_user_bookmark_collection_visible_created_at_idx` and took 9.6 ms.

## Running environment (2026-12-27)

The real Edge and AI Workers ran in `wrangler dev --local`, with real PostgreSQL and local R2. The fixtures held the text of 4 public articles about memory chips, 2 unrelated articles, 1 future article, 1 article older than 72 hours and 1 article without a vector.

Substituted: Vectorize (fixture directions) and Gemini (a reply that quotes the article text it received). Core was a stub, because neither request uses it. The exercise ran again after the review corrections with the same results.

| Exercise | Result |
| --- | --- |
| `build` without the secret, `match` with a wrong secret | 401 |
| `build` with the secret | 200, `Cache-Control: private, no-store`. 7 candidates, 1 without a vector, 2 groups, 1 topic, 1 declined. The future and old articles were absent |
| Links in the topic | Equal to the 4 stored URLs |
| Model requests | Held no saved title and no account address |
| `match` for an internal account | The memory topic, with the account's closest save |
| `match` for an account that is not on the internal list | Refused; the report shows the failure and the other accounts |
| `match` for an account without history | The topic with the most sources |
| The script again on the same date | No request; files unchanged |
| The script on the next date | The delivered topic was not offered again |
| Database before and after all requests | Same row checksum of accounts, articles and saves; same insert, update and delete counters |
| Operator secret in the report files | Not found |

## Review corrections (2026-12-27)

A fresh review of the branch found two matching defects. Each correction has a test that failed first.

- One strong new interest did not match beside many other saves, because the score was the mean of the 3 closest saves. The score is now the closest save.
- An article was offered again when another Collection supplied it. Delivered articles are now compared by URL, not by the UUID of one Collection's copy.
- A build in which every topic fails no longer closes the date.

The pull request review added four small corrections: the candidate query uses the build's clock, `match` rejects a topic with fewer than 2 articles or sources, the model timeout keeps a full build inside the script timeout, and the database tests use the existing `FORK_TEST_DATABASE_URL`. A second review round made the report directory and files readable only by the operator.

Known limits that stay for the trial: an article is lost when the copy that is kept has no vector and another copy has one, one story with more than 8 articles can become two topics, and a mobile host counts as a different source.

## Not verified

- Topics against their article text with the real model. The local environment has no model credential. The trial checks every description.
- The similarity thresholds with real vectors. They are first guesses, and the trial adjusts them.
- How often two WeChat bylines belong to one account.
- Object storage writes were not measured. The code only reads from it.
