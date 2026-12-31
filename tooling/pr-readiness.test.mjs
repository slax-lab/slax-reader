import { test } from 'node:test'
import assert from 'node:assert/strict'
import { missingScopes, workflowPermissions } from './github-token-scopes.mjs'
import { decideReadiness, evaluateReadiness, readinessFromEnv, readinessRule, requestReadiness, LEGACY_LABEL, READY_LABEL } from './pr-readiness.mjs'
import { sectionFingerprint } from './pr-visuals-format.mjs'

const repository = 'slax-lab/slax-reader'
const head = 'a'.repeat(40)
const body = '## Key visuals\n\nimages\n\n## Test plan\nx'
const fp = `pr:7:fp:${sectionFingerprint(body)}`
const pull = (o = {}) => ({ number: 7, state: 'open', draft: false, body, head: { sha: head, repo: { full_name: repository } }, ...o })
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

test('visual labels a first-time fork whose PR Review run awaits approval', () => {
  for (const gate of [undefined, 'stale:success']) {
    const d = decideReadiness({ rule: 'visual', repository, pull: forkPull(), gate, visual: visual() })
    assert.deepEqual([d.ready, d.fork], [true, true], String(gate))
  }
  assert.equal(decideReadiness({ rule: 'visual', repository, pull: pull(), gate: undefined, visual: visual() }).ready, false)
})

test('a gate failure stays a failure after a reopen or a ready transition', () => {
  for (const gate of ['failure', 'pending', 'stale:failure', 'stale:pending', 'stale:error']) {
    for (const p of [forkPull(), pull()]) {
      assert.equal(decideReadiness({ rule: 'visual', repository, pull: p, gate, visual: visual() }).ready, false, gate)
    }
  }
})

test('a fork that failed the gate and was reopened is not labelled', async () => {
  const g = github({ pulls: [forkPull()], gate: 'failure', gateAt: '2026-12-31T00:05:00Z', events: [{ event: 'reopened', created_at: '2026-12-31T00:06:00Z' }] })
  const r = await evaluateReadiness({ repository, prNumber: 7, request: g.request, rule: 'visual' })
  assert.equal(r.ready, false)
  assert.match(r.reason, /stale:failure/)
  assert.ok(!g.calls.some(([m, p]) => m === 'POST' && p.endsWith('/issues/7/labels')))
})

test('a reporter asks the readiness workflow on the default branch', async () => {
  const calls = []
  const request = async (path, init = {}) => {
    calls.push([init.method ?? 'GET', path, init.body])
    return path === `/repos/${repository}` ? { default_branch: 'dev' } : undefined
  }
  await requestReadiness({ repository, prNumber: 7, request })
  assert.deepEqual(calls.at(-1), ['POST', `/repos/${repository}/actions/workflows/pr-readiness.yml/dispatches`, { ref: 'dev', inputs: { pr: '7' } }])
})

test('the readiness entry validates input and never fails the run on an API error', async () => {
  const quiet = { log: () => {}, errorLog: () => {} }
  assert.equal(await readinessFromEnv({ REPO: 'bad', GH_TOKEN: 't', PR_NUMBER: '7' }, quiet), 1)
  assert.equal(await readinessFromEnv({ REPO: repository, GH_TOKEN: 't', PR_NUMBER: 'x' }, quiet), 1)
  const down = async () => new Response('{}', { status: 502 })
  assert.equal(await readinessFromEnv({ REPO: repository, GH_TOKEN: 't', PR_NUMBER: '7', READINESS_RULE: 'visual' }, { fetchImpl: down, ...quiet }), 0)
})

test('the readiness workflow grants every scope an evaluation uses', async () => {
  const calls = []
  for (const g of [github(), github({ runs: [visual({ conclusion: 'failure', completed_at: '2026-12-31T00:00:00Z' })] })]) {
    await evaluateReadiness({ repository, prNumber: 7, request: g.request, rule: 'visual' })
    calls.push(...g.calls.map(([m, p]) => [m, p]))
  }
  assert.deepEqual(missingScopes(calls, workflowPermissions('pr-readiness.yml')), [])
})

test('a result for another pull request on the same head does not count', async () => {
  const g = github({ runs: [visual({ external_id: `pr:8:fp:${sectionFingerprint(body)}`, completed_at: '2026-12-31T00:00:00Z' })] })
  const r = await evaluateReadiness({ repository, prNumber: 7, request: g.request, rule: 'visual' })
  assert.equal(r.reason, 'visual evidence missing')
  const legacyFp = github({ runs: [visual({ external_id: `fp:${sectionFingerprint(body)}`, completed_at: '2026-12-31T00:00:00Z' })] })
  assert.equal((await evaluateReadiness({ repository, prNumber: 7, request: legacyFp.request, rule: 'visual' })).ready, false)
})

test('readiness reads every visual run on the head, not only the latest per name', async () => {
  const g = github()
  await evaluateReadiness({ repository, prNumber: 7, request: g.request, rule: 'visual' })
  const query = g.calls.find(([, p]) => p.includes('/check-runs'))[1]
  assert.match(query, /[?&]filter=all(&|$)/)
  assert.match(query, /[?&]page=1(&|$)/)
})
