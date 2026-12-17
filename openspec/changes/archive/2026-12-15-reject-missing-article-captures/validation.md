# Verification

## Capture and recovery

- The pre-fix workflow regression failed for a primary origin 404, a fallback origin 410, and a browser retry origin 404. Provider API errors followed by readable 200 or 403 responses passed both before and after the fix.
- API tests exercise the complete regular fetch workflow with controlled provider responses, authenticated retry admission by existing UUID, preservation of an unnormalized stored URL, the failed-revision write guard, concurrent admission, and Reader metadata for an owner and an unauthorized visitor. Persistence and provider calls use test doubles.
- The normal Weixin legacy fallback still accepts readable content from the second provider after the first returns an origin 404. Expected origin failures take the existing failed-status path and skip the operational alert that carries the source URL.
- Mounted Web tests cover library retry, a rejected session, sync advancing the row while the request is active, and unchanged controls for successful, pending, subscribed, trashed, and PDF rows.

## Running environment

- A local Nuxt server with synthetic bindings rendered the owner-only failure label and retry control for a direct Reader visit. Headless Chrome confirmed the UUID retry request and acknowledgement, another failed capture on revisit, a recovered article, pending state, public reading, and 404 responses for an unauthorized and an unknown reader URL. The Reader recovery control passed nine combinations of theme and width. Separate checks through `/api/content` confirmed recovery under the original UUID.
- Headless Chrome exercised the actual Vue recovery component, locale dictionaries, and theme tokens against a controlled HTTP response. It posted the expected bookmark UUID, showed the request acknowledgement in English and Chinese, and removed the recovery control when the fixture entered pending. The control stayed within the viewport at 320, 768, and 1200 pixels in light, dark, and e-ink themes.
- The synthetic session produced a development hydration warning. Real PostgreSQL, PowerSync delivery, production providers, and a signed-in account remain unverified. No production data was changed.

## Automated checks

- The focused API run passed 495 tests in 21 files, including the 45 layer architecture checks. API typecheck and regeneration passed, and the changed API sources passed lint with existing warnings. The broad API run reported hook, child-process, and test timeouts under concurrent native builds. A serial rerun of all ten affected files passed 307 tests.
- The focused Web run passed 56 tests in two files. Web typecheck and lint on the touched sources and test passed.
- `pnpm exec openspec validate --all --strict` passed 199 items. `git diff --check` passed.

## Regression review

An independent review found and the patch corrected a Weixin fallback crossover, a false retry acknowledgement after session rejection, an action lock surviving component removal, a duplicate created by URL normalization, complete source URLs flowing into alerts, and a retry path that could treat a failed Fork as an ordinary capture. The owner-only retry leaves previously published bodies intact. Historical shared bookmarks stay on their existing path and may still display a library retry control because the synchronized row does not expose capture ownership. The server rejects those retries without mutating the row. Fork owners use the existing Fork recovery flow.

On December 1, 2026, the requester confirmed that they had personally tested and accepted P0-6, the Web failed-capture state and retry control. Before the confirmation, the actual Vue control was also made available with a synthetic retry response, and the agent verified the failure and acknowledgement states there. The requester did not specify the environment used. No further adjustments were requested.
