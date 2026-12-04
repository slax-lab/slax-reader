# Design

## Context

Production evidence, read with Wrangler from the billed account on 2026-12-03 (see proposal.md - Why):

- Vector maintenance retains about 2,900 production instances from 11-26 onward, about 400 a day. A typical article instance runs `article-write`, `article-visible`, `preference-write` and two `-visible` steps (owner preference and one owned Collection). Its step outputs are 0.2-0.8 KB; none of the sampled outputs carried a replaced vector. A second relation-mode instance follows about 75 seconds after each new capture and ends `empty`; its timing matches a client sync commit, so it is a real event and stays.
- CrawlWorkflow retains instances back to 11-19 and ContentValidationWorkflow back to 11-03, so retention is the account default of 30 days.
- Browser Run sessions are almost all Content Validation screenshots, about 100 a day. `SlaxBrowser` is reached through the `SlaxBrowser` service from Core; `ImportParseWorkflow` still tries it first and had no recent instances.
- `ScreenshotBrowser` (Objects) and `SlaxBrowser` (Browser) each pick one of five random object instances and arm a 60-second alarm whenever a browser is acquired, not when work ends. Both launch sessions with `keep_alive: 120000`.
- `deriveScreenshotKey` only rewrites `html/parse/`; current captures use `html/body/<uuid>.html`, so their screenshots are written to `html/body/<uuid>.jpg`. Snapshot cleanup only knows the `.html` and `.txt` members, so these files are never removed.
- The deployment copies Workflow rows into AI's configuration with `script_name` set to Core. Wrangler 4.127.1 rejects `default_retention` on such rows.

## Goals / Non-Goals

**Goals:** bounded instance retention, three-step article maintenance, one short-lived browser session per screenshot burst, and screenshots that the `screenshot-3d` bucket rule can expire.

**Non-Goals:** removing historical `html/body/*.jpg`; deleting instances from code; a D1 handoff for replaced vectors; changing CrawlWorkflow step outputs; changing relation-mode dispatch; changing the headless capture path beyond sharing the new idle handling.

## Decisions

### Retention lives in private configuration; the deploy script strips it from foreign bindings

Each `[[workflows]]` row gets `default_retention = { success_retention = "1 day", error_retention = "3 days" }`. `script/deploy/config.ts` removes `default_retention` when it rewrites a row for AI (the only target that keeps foreign Workflow bindings). `dev-local.ts` must accept the key on Core's local Crawl row.

- Alternative: pass `retention` on every `create`/`createBatch` call. Rejected: it spreads one operational value through eight call sites and misses instances created by future call sites.
- Alternative: delete instances from inside the Workflow or from a cron. Rejected: an instance cannot reliably delete itself before it finishes, and a cron adds a scheduler for at most one day of savings over the retention setting.

### Article maintenance folds visibility into neighbouring steps

The article path becomes:

1. `article-write` - unchanged.
2. `preference-write` - first calls `verifyVectorVisibility` on the article result and throws `vector_mutation_not_visible` before `applyArticle` when it is not visible; otherwise applies owner state as today.
3. For each failed publication, the existing `preference-<kind>-<id>-retry-write` step, unchanged.
4. `preference-visible` - verifies every publication result in order and throws on the first invisible one.

The visibility check inside step 2 is read-only, and `applyArticle` is idempotent by token, so a retry of step 2 cannot double-apply a contribution. Step 4 only reads, so its retry never repeats a write.

- Alternative: keep `article-visible` and only merge the preference checks (four steps). Rejected: it keeps a step whose only job is a read the next step can do first.
- Alternative: one step for write and visibility. Rejected: a visibility retry would repeat the Vectorize write.

Step names change. An instance that resumes on the new code after `article-visible` already ran replays `preference-write` with an extra read-only check; an instance that already completed per-publication `-visible` steps runs one new `preference-visible` read. Both outcomes are correct.

### One browser object, idle-closed after its last task

`remoteFetcher.screenshot` reads the HTML from R2 and posts it to the existing Browser `/screenshot` path through the `SlaxBrowser` service, receives `image/jpeg` bytes and writes them to R2 at the derived key. `SlaxBrowser.screenshotFunction` takes over the current `ScreenshotBrowser` page logic (reader CSS, disabled JavaScript, network idle wait, unavailable-image placeholders, full-page JPEG at quality 80) and returns bytes instead of base64 JSON. Browser's entry routes every request to `idFromName('main')`.

`SlaxBrowser` counts in-flight tasks. A task start deletes any pending alarm; a task end sets the alarm five seconds ahead when the count reaches zero; the alarm closes the browser only if the count is still zero. The alarm is no longer reset when a browser is acquired. Sessions launch without `keep_alive`, so an object evicted before its alarm leaves a session that the platform closes after its 60-second default.

- Alternative: keep `ScreenshotBrowser` and only fix its alarm. Rejected: two objects keep two browsers, and the Browser Worker already owns the binding and the capture path.
- Alternative: let Browser read and write R2. Rejected: the topology requirement keeps Browser free of storage bindings.

Objects exports `ScreenshotBrowser` from `entry/retired.ts`, so the namespace and its `objects-v1` migration history stay unchanged. Deleting the namespace is left for a later change.

### Screenshot keys mirror the content path under `screenshot/`

`deriveScreenshotKey` maps `html/<family>/<name>.html` to `screenshot/<family>/<name>.jpg` and rejects other key shapes. The fallback lookup in ContentValidationWorkflow uses the same function, so a timed-out request still finds its stored image.

## Risks / Trade-offs

- [Screenshot and headless capture share one browser; a crash fails both] → Volume is about 100 screenshots and near-zero headless captures a day; both callers already retry or fall back.
- [A five-second idle window launches a browser per screenshot when requests are sparse] → Launch is about 1-2 seconds and stays below the 20-second idle tail it replaces. Measure session duration after release and widen the window only if launches dominate.
- [JPEG bytes over a service binding instead of an R2 write in place] → Full-page JPEGs are a few hundred KB, well within request limits.
- [Retention shortens diagnosis time for completed instances to one day] → Errors keep three days; alerts and step events already go to the alert bot and logs.
- [Old screenshots under `html/body/*.jpg` stay] → A later cleanup script removes them; they no longer grow after release.

## Migration Plan

1. Merge the source change. Deploy as usual; Browser publishes before Objects and Core, so the new `/screenshot` contract exists before Core calls it.
2. Merge the private configuration change adding `default_retention`. It applies to instances created after the next deployment.
3. The `screenshot-3d` rule is already active on both accounts; it starts expiring screenshots as soon as new keys are written.

Rollback: revert the source change. Retention can be reverted independently; existing instances keep the retention they were created with.
