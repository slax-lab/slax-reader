// Human-review readiness label (OpenSpec change deliver-pr-visual-evidence, tasks 4.1–4.5).
//
// One writer. Only .github/workflows/pr-readiness.yml changes the label: it runs
// this module on pull request state changes, and the PR review gate, the PR
// visual evidence check and its watchdog dispatch it (requestReadiness) after
// they report. Its runs are serialized per pull request and each one decides
// from the live state, so the last run sees every earlier change.
//
// Two rules, chosen by the READINESS_RULE repository variable:
// - "legacy" (default, today's behaviour): label `ready-for-human-review` when
//   the gate passes on the current head of an open, non-draft, same-repository
//   pull request.
// - "visual": label `review-ready` when the gate passes AND the visual
//   evidence check passes for the current head and body; forks included, where
//   the gate result is its passing skip. The old label is never written.
import { resultId, resultPrefix, sectionFingerprint } from './pr-visuals-format.mjs'

export const LEGACY_LABEL = 'ready-for-human-review'
export const READY_LABEL = 'review-ready'
export const GATE_CONTEXT = 'PR review gate'
export const VISUAL_CHECK = 'PR visual evidence'

export function readinessRule(value) {
  return value === 'visual' ? 'visual' : 'legacy'
}

/**
 * The gate state for the current head. A status posted before the pull request
 * last became reviewable is 'stale:<state>': a draft's automatic run is declined
 * and still reports a passing skip, which must not count once a same-repository
 * draft is marked ready, because its real review has not finished. The state is
 * kept so a stale failure can never pass for a skip.
 */
function gateState(combined, reviewableSince) {
  const statuses = Array.isArray(combined?.statuses) ? combined.statuses : []
  const status = statuses.find((s) => s?.context === GATE_CONTEXT)
  if (!status) return undefined
  const at = String(status.updated_at ?? status.created_at ?? '')
  if (reviewableSince && (!at || at < reviewableSince)) return `stale:${status.state}`
  return status.state
}

/** When the pull request last became reviewable (ready_for_review or reopened). */
async function lastReviewableAt(request, repository, prNumber) {
  let latest = ''
  for (let page = 1; ; page++) {
    const batch = await request(`/repos/${repository}/issues/${prNumber}/events?per_page=100&page=${page}`)
    if (!Array.isArray(batch)) throw new Error('GitHub API returned an unexpected events response')
    for (const e of batch) {
      if ((e?.event === 'ready_for_review' || e?.event === 'reopened') && String(e.created_at ?? '') > latest) latest = String(e.created_at)
    }
    if (batch.length < 100) return latest || undefined
  }
}

/**
 * Every PR visual evidence run on a commit. filter=all, because the default
 * (latest) returns one run per name, which may belong to another pull request
 * on the same head.
 */
async function allCheckRuns(request, repository, sha) {
  const runs = []
  for (let page = 1; page <= 10; page++) {
    const batch = await request(`/repos/${repository}/commits/${sha}/check-runs?check_name=${encodeURIComponent(VISUAL_CHECK)}&filter=all&per_page=100&page=${page}`)
    const list = Array.isArray(batch?.check_runs) ? batch.check_runs : []
    runs.push(...list)
    if (list.length < 100) break
  }
  return { check_runs: runs }
}

/** The newest completed visual evidence check run of this pull request, or undefined. */
function latestVisualRun(checkRuns, prNumber) {
  // Only the repository's own Actions may report this check; another app with
  // checks: write could otherwise post a passing run.
  const runs = (checkRuns?.check_runs ?? []).filter((r) => r?.name === VISUAL_CHECK && r?.status === 'completed' && r?.app?.slug === 'github-actions' && String(r?.external_id ?? '').startsWith(resultPrefix(prNumber)))
  runs.sort((a, b) => String(b.completed_at ?? '').localeCompare(String(a.completed_at ?? '')) || (b.id ?? 0) - (a.id ?? 0))
  return runs[0]
}

/**
 * Pure decision. Returns { label, ready, reason, fork } where label is the
 * label this rule manages.
 */
export function decideReadiness({ rule, repository, prNumber, pull, gate, visual }) {
  const number = prNumber ?? pull?.number
  const fork = pull?.head?.repo?.full_name !== repository
  const open = pull?.state === 'open' && pull?.draft !== true
  if (readinessRule(rule) === 'legacy') {
    const ready = open && !fork && gate === 'success'
    return { label: LEGACY_LABEL, ready, fork, reason: ready ? 'gate passed' : !open ? 'not open or draft' : fork ? 'fork pull request' : `gate ${gate ?? 'missing'}` }
  }
  if (!open) return { label: READY_LABEL, ready: false, fork, reason: 'not open or draft' }
  // A fork gets no AI review. A first-time contributor's PR Review run waits for
  // "Approve workflows to run", so no gate status may exist yet; that, or a
  // passing skip posted before the last ready or reopen, counts as the skip.
  // Any failing or pending gate status, stale or not, still blocks.
  const gatePassed = gate === 'success' || (fork && (gate === undefined || gate === 'stale:success'))
  if (!gatePassed) return { label: READY_LABEL, ready: false, fork, reason: `gate ${gate ?? 'missing'}` }
  if (!visual) return { label: READY_LABEL, ready: false, fork, reason: 'visual evidence missing' }
  if (visual.conclusion !== 'success') return { label: READY_LABEL, ready: false, fork, reason: `visual evidence ${visual.conclusion}` }
  const expected = resultId({ number, fingerprint: sectionFingerprint(pull.body) })
  if (visual.external_id !== expected) return { label: READY_LABEL, ready: false, fork, reason: 'visual evidence is for an older body' }
  return { label: READY_LABEL, ready: true, fork, reason: fork ? 'visual evidence passed; AI review did not run (fork)' : 'gate and visual evidence passed' }
}

async function tryDelete(request, path) {
  try { await request(path, { method: 'DELETE' }) } catch {}
}

/**
 * Re-read the live state and add or remove the managed label. Labels for the
 * other rule are removed too, so switching rules never leaves a stale label.
 * Never throws for label writes; a later evaluation heals.
 */
export async function evaluateReadiness({ repository, prNumber, request, rule, log = () => {} }) {
  const pull = await request(`/repos/${repository}/pulls/${prNumber}`)
  const sha = pull?.head?.sha
  if (!sha) throw new Error('pull request has no head sha')
  const [combined, checks, reviewableSince] = await Promise.all([
    request(`/repos/${repository}/commits/${sha}/status?per_page=100`),
    allCheckRuns(request, repository, sha),
    lastReviewableAt(request, repository, prNumber),
  ])
  const decision = decideReadiness({ rule, repository, prNumber, pull, gate: gateState(combined, reviewableSince), visual: latestVisualRun(checks, prNumber) })
  // No re-read here: runs are serialized per pull request, and any change after
  // these reads (a push, an edit, a new result) queues another run behind this one.
  const other = decision.label === READY_LABEL ? LEGACY_LABEL : READY_LABEL
  await tryDelete(request, `/repos/${repository}/issues/${prNumber}/labels/${other}`)
  if (decision.ready) {
    try {
      await request(`/repos/${repository}/labels`, { method: 'POST', body: { name: decision.label, color: '0e8a16', description: 'A human review can start now' } })
    } catch {}
    try {
      await request(`/repos/${repository}/issues/${prNumber}/labels`, { method: 'POST', body: { labels: [decision.label] } })
    } catch (error) {
      // A failed label write must not fail the reporter after its result is posted;
      // the next evaluation adds the label.
      log(`#${prNumber}: adding ${decision.label} failed (${error?.message ?? error}); the next evaluation retries`)
      return { action: 'label-failed', ...decision }
    }
  } else {
    await tryDelete(request, `/repos/${repository}/issues/${prNumber}/labels/${decision.label}`)
  }
  log(`#${prNumber}: ${decision.label} ${decision.ready ? 'added' : 'removed'} (${decision.reason})`)
  return { action: decision.ready ? 'labelled' : 'unlabelled', ...decision }
}

export const READINESS_WORKFLOW = 'pr-readiness.yml'

/**
 * Ask the readiness workflow to re-evaluate one pull request. Reporters call
 * this after posting a result instead of writing the label themselves.
 * workflow_dispatch is one of the events GITHUB_TOKEN may trigger.
 */
export async function requestReadiness({ repository, prNumber, request, log = () => {} }) {
  const repo = await request(`/repos/${repository}`)
  const ref = repo?.default_branch
  if (!ref) throw new Error('repository has no default branch')
  await request(`/repos/${repository}/actions/workflows/${READINESS_WORKFLOW}/dispatches`, { method: 'POST', body: { ref, inputs: { pr: String(prNumber) } } })
  log(`#${prNumber}: readiness evaluation requested`)
}

/** Workflow entry for pr-readiness.yml. Returns a process exit code. */
export async function readinessFromEnv(env = process.env, { fetchImpl = fetch, log = console.log, errorLog = console.error } = {}) {
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(env.REPO ?? '')) { errorLog('Missing or invalid REPO'); return 1 }
  if (!env.GH_TOKEN) { errorLog('Missing GH_TOKEN'); return 1 }
  if (!/^[1-9][0-9]*$/.test(String(env.PR_NUMBER ?? ''))) { errorLog('Missing or invalid PR_NUMBER'); return 1 }
  const { githubClient } = await import('./pr-visual-evidence.mjs')
  try {
    const outcome = await evaluateReadiness({ repository: env.REPO, prNumber: Number(env.PR_NUMBER), request: githubClient(env.GH_TOKEN, fetchImpl), rule: env.READINESS_RULE, log })
    if (outcome.action === 'label-failed') log('::warning::the label write failed; the next evaluation retries')
    return 0
  } catch (error) {
    // A readiness failure must not fail the pull request's checks; the next
    // event or dispatch evaluates again.
    log(`::warning::readiness evaluation failed: ${error?.message ?? error}`)
    return 0
  }
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  process.exitCode = await readinessFromEnv()
}
