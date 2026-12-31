import { test } from 'node:test'
import assert from 'node:assert/strict'
import { decideReadiness, evaluateReadiness, readinessRule, LEGACY_LABEL, READY_LABEL } from './pr-readiness.mjs'
import { sectionFingerprint } from './pr-visuals-format.mjs'

const repository = 'slax-lab/slax-reader'
const head = 'a'.repeat(40)
const body = '## Key visuals\n\nimages\n\n## Test plan\nx'
const fp = `fp:${sectionFingerprint(body)}`
const pull = (o = {}) => ({ state: 'open', draft: false, body, head: { sha: head, repo: { full_name: repository } }, ...o })
const forkPull = (o = {}) => pull({ head: { sha: head, repo: { full_name: 'alice/slax-reader' } }, ...o })
const visual = (o = {}) => ({ conclusion: 'success', external_id: fp, status: 'completed', app: { slug: 'github-actions' }, ...o })

test('the rule defaults to legacy', () => {
  assert.equal(readinessRule(undefined), 'legacy')
  assert.equal(readinessRule('nonsense'), 'legacy')
  assert.equal(readinessRule('visual'), 'visual')
})

test('legacy keeps today: gate passes on a same-repo pull request', () => {
  assert.equal(decideReadiness({ rule: 'legacy', repository, pull: pull(), gate: 'success' }).ready, true)
  assert.equal(decideReadiness({ rule: 'legacy', repository, pull: forkPull(), gate: 'success' }).ready, false)
  assert.equal(decideReadiness({ rule: 'legacy', repository, pull: pull(), gate: 'success' }).label, LEGACY_LABEL)
})

test('visual needs the gate and visual evidence for the current body', () => {
  const ok = decideReadiness({ rule: 'visual', repository, pull: pull(), gate: 'success', visual: visual() })
  assert.deepEqual([ok.ready, ok.label], [true, READY_LABEL])
  assert.equal(decideReadiness({ rule: 'visual', repository, pull: pull(), gate: 'failure', visual: visual() }).ready, false)
  assert.equal(decideReadiness({ rule: 'visual', repository, pull: pull(), gate: 'success' }).reason, 'visual evidence missing')
  assert.equal(decideReadiness({ rule: 'visual', repository, pull: pull(), gate: 'success', visual: visual({ conclusion: 'failure' }) }).ready, false)
  assert.equal(decideReadiness({ rule: 'visual', repository, pull: pull({ body: body.replace('images', 'edited') }), gate: 'success', visual: visual() }).reason, 'visual evidence is for an older body')
})

test('visual labels a fork whose gate skipped and whose visuals passed', () => {
  const d = decideReadiness({ rule: 'visual', repository, pull: forkPull(), gate: 'success', visual: visual() })
  assert.deepEqual([d.ready, d.fork], [true, true])
  assert.match(d.reason, /AI review did not run/)
  assert.equal(decideReadiness({ rule: 'visual', repository, pull: forkPull(), gate: 'success', visual: visual({ conclusion: 'failure' }) }).ready, false)
})

test('drafts and closed pull requests are never ready under either rule', () => {
  for (const rule of ['legacy', 'visual']) {
    for (const p of [pull({ draft: true }), pull({ state: 'closed' })]) {
      assert.equal(decideReadiness({ rule, repository, pull: p, gate: 'success', visual: visual() }).ready, false)
    }
  }
})

function github({ pulls = [pull()], gate = 'success', gateAt = '2026-12-31T00:10:00Z', events = [], runs = [visual({ name: 'PR visual evidence', completed_at: '2026-12-31T00:00:00Z' })], runsLater } = {}) {
  let runReads = 0
  const calls = []
  let reads = 0
  const request = async (path, init = {}) => {
    const method = init.method ?? 'GET'
    calls.push([method, path, init.body])
    if (method === 'GET' && path.endsWith('/pulls/7')) return pulls[Math.min(reads++, pulls.length - 1)]
    if (path.includes('/status')) return { statuses: gate ? [{ context: 'PR review gate', state: gate, updated_at: gateAt }] : [] }
    if (path.includes('/issues/7/events')) return events
    if (path.includes('/check-runs')) { const list = runReads++ > 0 && runsLater ? runsLater : runs; return { check_runs: list.map((r) => ({ name: 'PR visual evidence', ...r })) } }
    if (method === 'POST' || method === 'DELETE') return {}
    throw new Error('unexpected ' + method + ' ' + path)
  }
  return { request, calls }
}

test('evaluate adds review-ready and removes the old label under the visual rule', async () => {
  const g = github()
  const r = await evaluateReadiness({ repository, prNumber: 7, request: g.request, rule: 'visual' })
  assert.equal(r.action, 'labelled')
  assert.ok(g.calls.some(([m, p, b]) => m === 'POST' && p.endsWith('/issues/7/labels') && b.labels[0] === READY_LABEL))
  assert.ok(g.calls.some(([m, p]) => m === 'DELETE' && p.endsWith('/labels/' + LEGACY_LABEL)))
  assert.ok(!g.calls.some(([m, , b]) => m === 'POST' && b?.labels?.includes(LEGACY_LABEL)))
})

test('evaluate removes the label when visuals fail', async () => {
  const g = github({ runs: [visual({ conclusion: 'failure', completed_at: '2026-12-31T00:00:00Z' })] })
  const r = await evaluateReadiness({ repository, prNumber: 7, request: g.request, rule: 'visual' })
  assert.equal(r.action, 'unlabelled')
  assert.ok(g.calls.some(([m, p]) => m === 'DELETE' && p.endsWith('/labels/' + READY_LABEL)))
})

test('the newest visual run wins', async () => {
  const g = github({ runs: [
    visual({ id: 1, conclusion: 'success', completed_at: '2026-12-31T00:00:00Z' }),
    visual({ id: 2, conclusion: 'failure', completed_at: '2026-12-31T01:00:00Z' }),
  ] })
  assert.equal((await evaluateReadiness({ repository, prNumber: 7, request: g.request, rule: 'visual' })).ready, false)
})

test('a push or body edit during evaluation leaves labels alone', async () => {
  for (const later of [pull({ head: { sha: 'b'.repeat(40), repo: { full_name: repository } } }), pull({ body: body.replace('images', 'gone') }), pull({ state: 'closed' }), pull({ draft: true })]) {
    const g = github({ pulls: [pull(), later] })
    const r = await evaluateReadiness({ repository, prNumber: 7, request: g.request, rule: 'visual' })
    assert.equal(r.action, 'superseded')
    assert.ok(!g.calls.some(([m]) => m === 'POST' || m === 'DELETE'))
  }
})

test('legacy evaluation keeps writing the old label and clears the new one', async () => {
  const g = github()
  const r = await evaluateReadiness({ repository, prNumber: 7, request: g.request, rule: undefined })
  assert.equal(r.label, LEGACY_LABEL)
  assert.ok(g.calls.some(([m, , b]) => m === 'POST' && b?.labels?.[0] === LEGACY_LABEL))
  assert.ok(g.calls.some(([m, p]) => m === 'DELETE' && p.endsWith('/labels/' + READY_LABEL)))
})

test('a passing skip posted while the pull request was a draft does not count after ready_for_review', async () => {
  for (const rule of ['legacy', 'visual']) {
    const g = github({ gateAt: '2026-12-31T00:05:00Z', events: [{ event: 'ready_for_review', created_at: '2026-12-31T00:06:00Z' }] })
    const r = await evaluateReadiness({ repository, prNumber: 7, request: g.request, rule })
    assert.equal(r.ready, false, rule)
    assert.match(r.reason, /gate stale/)
  }
})

test('a gate result posted after ready_for_review counts', async () => {
  const g = github({ gateAt: '2026-12-31T00:07:00Z', events: [{ event: 'ready_for_review', created_at: '2026-12-31T00:06:00Z' }] })
  assert.equal((await evaluateReadiness({ repository, prNumber: 7, request: g.request, rule: 'visual' })).ready, true)
})

test('a visual check run from another app is ignored', async () => {
  const g = github({ runs: [visual({ app: { slug: 'some-other-app' }, completed_at: '2026-12-31T00:00:00Z' })] })
  const r = await evaluateReadiness({ repository, prNumber: 7, request: g.request, rule: 'visual' })
  assert.equal(r.reason, 'visual evidence missing')
})

test('a failed label write is reported, not thrown', async () => {
  const g = github()
  const request = async (path, init = {}) => {
    if ((init.method ?? 'GET') === 'POST' && path.endsWith('/issues/7/labels')) throw new Error('HTTP 502')
    return g.request(path, init)
  }
  const r = await evaluateReadiness({ repository, prNumber: 7, request, rule: 'visual' })
  assert.equal(r.action, 'label-failed')
})

test('a visual failure posted during evaluation stops a stale label write', async () => {
  const g = github({ runsLater: [visual({ id: 9, conclusion: 'failure', completed_at: '2026-12-31T02:00:00Z' })] })
  const r = await evaluateReadiness({ repository, prNumber: 7, request: g.request, rule: 'visual' })
  assert.equal(r.action, 'superseded')
  assert.ok(!g.calls.some(([m, p]) => m === 'POST' && p.endsWith('/issues/7/labels')))
})

test('visual labels a first-time fork whose PR Review run awaits approval', () => {
  for (const gate of [undefined, 'stale']) {
    const d = decideReadiness({ rule: 'visual', repository, pull: forkPull(), gate, visual: visual() })
    assert.deepEqual([d.ready, d.fork], [true, true], String(gate))
  }
  for (const gate of ['failure', 'pending']) {
    assert.equal(decideReadiness({ rule: 'visual', repository, pull: forkPull(), gate, visual: visual() }).ready, false, gate)
  }
  assert.equal(decideReadiness({ rule: 'visual', repository, pull: pull(), gate: undefined, visual: visual() }).ready, false)
})
