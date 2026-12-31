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

/** The latest status for a context on a commit, from the combined status API. */
function gateState(combined) {
  const statuses = Array.isArray(combined?.statuses) ? combined.statuses : []
  return statuses.find((s) => s?.context === GATE_CONTEXT)?.state
}

/** The newest completed visual evidence check run, or undefined. */
function latestVisualRun(checkRuns) {
  const runs = (checkRuns?.check_runs ?? []).filter((r) => r?.name === VISUAL_CHECK && r?.status === 'completed')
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
  if (gate !== 'success') return { label: READY_LABEL, ready: false, fork, reason: `gate ${gate ?? 'missing'}` }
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
  const [combined, checks] = await Promise.all([
    request(`/repos/${repository}/commits/${sha}/status?per_page=100`),
    request(`/repos/${repository}/commits/${sha}/check-runs?check_name=${encodeURIComponent(VISUAL_CHECK)}&per_page=100`),
  ])
  const decision = decideReadiness({ rule, repository, pull, gate: gateState(combined), visual: latestVisualRun(checks) })
  // Re-read the head: a push during this evaluation makes the decision stale.
  const again = await request(`/repos/${repository}/pulls/${prNumber}`)
  if (again?.head?.sha !== sha || sectionFingerprint(again?.body) !== sectionFingerprint(pull.body)) {
    log(`#${prNumber}: head or body changed during evaluation; leaving labels to the next run`)
    return { action: 'superseded', ...decision }
  }
  const other = decision.label === READY_LABEL ? LEGACY_LABEL : READY_LABEL
  await tryDelete(request, `/repos/${repository}/issues/${prNumber}/labels/${other}`)
  if (decision.ready) {
    try {
      await request(`/repos/${repository}/labels`, { method: 'POST', body: { name: decision.label, color: '0e8a16', description: 'A human review can start now' } })
    } catch {}
    await request(`/repos/${repository}/issues/${prNumber}/labels`, { method: 'POST', body: { labels: [decision.label] } })
  } else {
    await tryDelete(request, `/repos/${repository}/issues/${prNumber}/labels/${decision.label}`)
  }
  log(`#${prNumber}: ${decision.label} ${decision.ready ? 'added' : 'removed'} (${decision.reason})`)
  return { action: decision.ready ? 'labelled' : 'unlabelled', ...decision }
}
