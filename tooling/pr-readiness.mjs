// Human-review readiness label (OpenSpec change deliver-pr-visual-evidence, tasks 4.1–4.5).
//
// One decision, shared by the PR review gate and the PR visual evidence check.
// Both call evaluateReadiness after they report; it re-reads the live pull
// request and both results, so whichever finishes last converges the label.
//
// Two rules, chosen by the READINESS_RULE repository variable:
// - "legacy" (default, today's behaviour): label `ready-for-human-review` when
//   the gate passes on the current head of an open, non-draft, same-repository
//   pull request.
// - "visual": label `review-ready` when the gate passes AND the visual
//   evidence check passes for the current head and body; forks included, where
//   the gate result is its passing skip. The old label is never written.
import { sectionFingerprint } from './pr-visuals-format.mjs'

export const LEGACY_LABEL = 'ready-for-human-review'
export const READY_LABEL = 'review-ready'
export const GATE_CONTEXT = 'PR review gate'
export const VISUAL_CHECK = 'PR visual evidence'

export function readinessRule(value) {
  return value === 'visual' ? 'visual' : 'legacy'
}

/**
 * The gate state for the current head, or 'stale' when it was posted before the
 * pull request last became reviewable. A draft's automatic run is declined and
 * still reports a passing skip; that status must not count once the draft is
 * marked ready, because the real review for the same head has not finished.
 */
function gateState(combined, reviewableSince) {
  const statuses = Array.isArray(combined?.statuses) ? combined.statuses : []
  const status = statuses.find((s) => s?.context === GATE_CONTEXT)
  if (!status) return undefined
  const at = String(status.updated_at ?? status.created_at ?? '')
  if (reviewableSince && (!at || at < reviewableSince)) return 'stale'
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

/** The newest completed visual evidence check run, or undefined. */
function latestVisualRun(checkRuns) {
  // Only the repository's own Actions may report this check; another app with
  // checks: write could otherwise post a passing run.
  const runs = (checkRuns?.check_runs ?? []).filter((r) => r?.name === VISUAL_CHECK && r?.status === 'completed' && r?.app?.slug === 'github-actions')
  runs.sort((a, b) => String(b.completed_at ?? '').localeCompare(String(a.completed_at ?? '')) || (b.id ?? 0) - (a.id ?? 0))
  return runs[0]
}

/**
 * Pure decision. Returns { label, ready, reason, fork } where label is the
 * label this rule manages.
 */
export function decideReadiness({ rule, repository, pull, gate, visual }) {
  const fork = pull?.head?.repo?.full_name !== repository
  const open = pull?.state === 'open' && pull?.draft !== true
  if (readinessRule(rule) === 'legacy') {
    const ready = open && !fork && gate === 'success'
    return { label: LEGACY_LABEL, ready, fork, reason: ready ? 'gate passed' : !open ? 'not open or draft' : fork ? 'fork pull request' : `gate ${gate ?? 'missing'}` }
  }
  if (!open) return { label: READY_LABEL, ready: false, fork, reason: 'not open or draft' }
  // A fork gets no AI review. A first-time contributor's PR Review run waits for
  // "Approve workflows to run", so no gate status may exist yet; treat that like
  // the gate's passing skip. A reported failure or pending gate still blocks.
  const gatePassed = gate === 'success' || (fork && (gate === undefined || gate === 'stale'))
  if (!gatePassed) return { label: READY_LABEL, ready: false, fork, reason: `gate ${gate ?? 'missing'}` }
  if (!visual) return { label: READY_LABEL, ready: false, fork, reason: 'visual evidence missing' }
  if (visual.conclusion !== 'success') return { label: READY_LABEL, ready: false, fork, reason: `visual evidence ${visual.conclusion}` }
  const expected = `fp:${sectionFingerprint(pull.body)}`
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
    request(`/repos/${repository}/commits/${sha}/check-runs?check_name=${encodeURIComponent(VISUAL_CHECK)}&per_page=100`),
    lastReviewableAt(request, repository, prNumber),
  ])
  const decision = decideReadiness({ rule, repository, pull, gate: gateState(combined, reviewableSince), visual: latestVisualRun(checks) })
  // Re-read: a push, a body edit, a close or a draft conversion during this
  // evaluation makes the decision stale.
  const again = await request(`/repos/${repository}/pulls/${prNumber}`)
  if (again?.head?.sha !== sha || sectionFingerprint(again?.body) !== sectionFingerprint(pull.body) || again?.state !== pull.state || (again?.draft === true) !== (pull.draft === true)) {
    log(`#${prNumber}: head, body, state or draft changed during evaluation; leaving labels to the next run`)
    return { action: 'superseded', ...decision }
  }
  // Re-read both results too: a concurrent evaluation may have seen a newer
  // gate status or visual run. Write nothing unless they still agree.
  const [combined2, checks2] = await Promise.all([
    request(`/repos/${repository}/commits/${sha}/status?per_page=100`),
    request(`/repos/${repository}/commits/${sha}/check-runs?check_name=${encodeURIComponent(VISUAL_CHECK)}&per_page=100`),
  ])
  const recheck = decideReadiness({ rule, repository, pull: again, gate: gateState(combined2, reviewableSince), visual: latestVisualRun(checks2) })
  if (recheck.ready !== decision.ready) {
    log(`#${prNumber}: results changed during evaluation; leaving labels to the next run`)
    return { action: 'superseded', ...decision }
  }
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
