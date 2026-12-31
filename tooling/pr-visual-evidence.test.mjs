import test from 'node:test'
import assert from 'node:assert/strict'
import { missingScopes, workflowPermissions } from './github-token-scopes.mjs'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { formatWaiverCommand, groupMarker, REGION_END, REGION_START, sectionFingerprint } from './pr-visuals-format.mjs'
import {
  allowedMediaUrl,
  assessPullRequest,
  checkName,
  githubClient,
  isExemptPair,
  isPresentationFile,
  isVisibleSurface,
  loadAsset,
  runFromEnv,
  runVisualEvidence,
  runWatchdog,
  waiverReasonPlaceholder, renderedAssetIds } from './pr-visual-evidence.mjs'

// js-yaml ships with rulesync; workflow-shape tests skip when it is absent.
const require = createRequire(import.meta.url)
let loadYaml
try {
  loadYaml = createRequire(require.resolve('rulesync'))('js-yaml').load
} catch {}

const repository = 'slax-lab/slax-reader'
const number = 42
const head = 'a'.repeat(40)
const otherHead = 'b'.repeat(40)
const ids = Array.from({ length: 6 }, (_, i) => `${String(i + 1).repeat(8)}-aaaa-4bbb-8ccc-${String(i + 1).repeat(12)}`)
const url = id => `https://github.com/user-attachments/assets/${id}`
const signed = id => `https://private-user-images.githubusercontent.com/1/2-${id}.png?jwt=x`
const limits = { maxBytes: 1024, timeoutMs: 1000, maxRedirects: 5, attempts: 2 }

const json = (body, status = 200) => new Response(body === undefined ? '' : JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

function managedBody(groups) {
  const lines = ['## Change summary', '', 'Change.', '', '## Key visuals', '', REGION_START]
  for (const g of groups) {
    lines.push(groupMarker(g), `**${g.id}** caption`, '')
    for (const [role, link] of Object.entries(g.media)) lines.push(`![${g.id} ${role}](${link})`)
  }
  lines.push(REGION_END, '', '## Test plan', '', 'Done.')
  return lines.join('\n')
}

function htmlFor(media) {
  return media.map(({ id, video }) => video
    ? `<video src="${url(id)}" data-canonical-src="${url(id)}" controls></video>`
    : `<p><img src="${signed(id)}" data-canonical-src="${url(id)}"></p>`).join('\n') || '<p>text</p>'
}

const changedGroup = (over = {}) => ({ id: 'reader', kind: 'changed', head, media: { before: url(ids[0]), after: url(ids[1]) }, ...over })
const motionGroup = (over = {}) => ({ id: 'motion', kind: 'motion', head, media: { recording: url(ids[2]) }, ...over })

function pullOf(over = {}) {
  return {
    number,
    state: 'open',
    draft: false,
    head: { sha: head, ref: 'feat/x', repo: { full_name: repository, fork: false } },
    base: { ref: 'dev', repo: { full_name: repository } },
    user: { login: 'author' },
    body: '',
    body_html: '',
    changed_files: 0,
    ...over
  }
}

// Fake GitHub plus a fake anonymous media host. pulls: answers for successive
// reads of the pull request (the last one repeats). assets: id -> response spec.
function make({ pulls, files = [], comments = [], permissions = {}, assets = {}, failPath, filePages } = {}) {
  const posts = []
  const requests = []
  let pullReads = 0
  let commentReads = 0
  const fetchImpl = async (input, init = {}) => {
    const u = new URL(input)
    const method = init.method ?? 'GET'
    requests.push({ method, path: u.pathname, auth: init.headers?.Authorization })
    if (failPath && u.pathname.includes(failPath)) return json({ message: 'boom' }, 502)
    if (method === 'POST' && u.pathname === `/repos/${repository}/check-runs`) {
      const body = JSON.parse(init.body)
      posts.push(body)
      return json({ id: posts.length, ...body })
    }
    if (u.pathname === `/repos/${repository}/pulls/${number}`) {
      const pull = pulls[Math.min(pullReads, pulls.length - 1)]
      pullReads++
      return json(pull)
    }
    if (u.pathname === `/repos/${repository}/pulls/${number}/files`) {
      const pages = filePages ?? [files]
      return json(pages[Number(u.searchParams.get('page')) - 1] ?? [])
    }
    if (u.pathname === `/repos/${repository}/issues/${number}/comments`) {
      // comments may be a list of snapshots, one per read, the last one repeating.
      const snapshot = Array.isArray(comments[0]) ? comments[Math.min(commentReads++, comments.length - 1)] : comments
      return json(Number(u.searchParams.get('page')) === 1 ? snapshot : [])
    }
    const perm = /\/collaborators\/([^/]+)\/permission$/.exec(u.pathname)
    if (perm) {
      const role = permissions[decodeURIComponent(perm[1])]
      return role ? json({ permission: role === 'maintain' ? 'write' : role, role_name: role }) : json({ message: 'Not Found' }, 404)
    }
    return json({ message: 'unexpected' }, 500)
  }
  const assetFetch = async (input, init = {}) => {
    const u = new URL(input)
    requests.push({ method: 'ASSET', host: u.host, path: u.pathname, auth: init.headers?.Authorization })
    const canonical = /^\/user-attachments\/assets\/([0-9a-f-]{36})$/.exec(u.pathname)
    if (u.host === 'github.com' && canonical) {
      const spec = assets[canonical[1]] ?? {}
      const location = spec.redirect ?? `https://github-production-user-asset-6210df.s3.amazonaws.com/1/${canonical[1]}.bin?X-Amz-Signature=s`
      return new Response(null, { status: 302, headers: { location } })
    }
    const id = (u.pathname.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/) ?? [])[0]
    const spec = assets[id] ?? {}
    if (spec.throws) throw new Error('network')
    if (spec.status) return new Response('nope', { status: spec.status })
    return new Response(new Uint8Array(spec.bytes ?? 16), { status: 200, headers: { 'content-type': spec.type ?? 'image/png' } })
  }
  return { fetchImpl, assetFetch, posts, requests, request: githubClient('token', fetchImpl) }
}

async function assess(options) {
  const f = make(options)
  const { result } = await assessPullRequest({ request: f.request, repository, number, assetFetch: f.assetFetch, limits })
  return { result, f }
}

async function run(options, extra = {}) {
  const f = make(options)
  const readiness = []
  const outcome = await runVisualEvidence({ repository, number, request: f.request, assetFetch: f.assetFetch, limits, requestReadiness: async args => { readiness.push(args) }, ...extra })
  return { outcome, f, readiness }
}

const uiFiles = [{ filename: 'apps/web/app/components/Reader.vue' }]
const managedPull = (groups, media, over = {}) => pullOf({ body: managedBody(groups), body_html: htmlFor(media), changed_files: uiFiles.length, ...over })
const fullMedia = [{ id: ids[0] }, { id: ids[1] }, { id: ids[2], video: true }]
const videoAsset = { [ids[2]]: { type: 'video/mp4' } }

// --- applicability (task 3.1) ---

test('visible surface: every shipped file under the three apps, by default', () => {
  for (const path of ['apps/web/app/components/A.vue', 'apps/web/app/utils/a.ts', 'apps/extension/src/entrypoints/popup/index.html', 'apps/mobile/ios/SlaxShare/ShareViewController.swift', 'apps/mobile/android/app/src/main/java/com/slax/reader/MainActivity.kt', 'apps/mobile/android/app/src/main/res/layout/main.xml', 'apps/web/open_docs/en/privacy.md', 'apps/web/i18n/locales/en.json', 'apps/web/nuxt.config.ts']) {
    assert.equal(isVisibleSurface(path), true, path)
  }
  for (const path of ['apps/api/src/x.vue', 'packages/ui/a.vue', 'docs/a.png', 'apps/web/tests/unit/A.spec.ts', 'apps/web/tests/fixtures/a.png', 'apps/web/app/components/A.spec.tsx', 'apps/web/app/components/A.stories.tsx', 'apps/web/README.md', 'apps/web/AGENTS.md', 'apps/web/.eslintrc.cjs', 'apps/web/tsconfig.json', 'apps/web/vitest.config.ts']) {
    assert.equal(isVisibleSurface(path), false, path)
  }
})

test('an n/a claim is questioned only by user interface files', () => {
  for (const path of ['apps/web/app/components/A.vue', 'apps/mobile/ios/A.swift', 'apps/mobile/android/app/src/main/res/layout/main.xml', 'apps/web/open_docs/en/terms.md', 'apps/web/i18n/locales/en.json']) {
    assert.equal(isPresentationFile(path), true, path)
  }
  for (const path of ['apps/web/app/utils/a.ts', 'apps/web/nuxt.config.ts', 'apps/web/tests/A.vue']) {
    assert.equal(isPresentationFile(path), false, path)
  }
})

test('exempt only for same-repository promotion and sync-back pairs', () => {
  const same = (headRef, baseRef) => ({ headRef, baseRef, headRepo: repository, baseRepo: repository })
  for (const [h, b] of [['dev', 'beta'], ['beta', 'main'], ['main', 'beta'], ['beta', 'dev']]) assert.equal(isExemptPair(same(h, b)), true)
  assert.equal(isExemptPair(same('hotfix/x', 'main')), false)
  assert.equal(isExemptPair(same('hotfix/x', 'dev')), false)
  assert.equal(isExemptPair(same('main', 'dev')), false)
  assert.equal(isExemptPair({ headRef: 'beta', baseRef: 'dev', headRepo: 'someone/slax-reader', baseRepo: repository }), false)
  assert.equal(isExemptPair({ headRef: 'beta', baseRef: 'dev', headRepo: null, baseRepo: repository }), false)
})

test('a real sync-back is exempt and reports success without reading files', async () => {
  const { outcome, f } = await run({ pulls: [pullOf({ head: { sha: head, ref: 'beta', repo: { full_name: repository } }, changed_files: 500 })] })
  assert.equal(f.posts.length, 1)
  assert.equal(f.posts[0].conclusion, 'success')
  assert.equal(f.posts[0].output.title, 'Exempt: promotion/sync-back')
  assert.equal(f.requests.some(r => r.path.endsWith('/files')), false)
  assert.equal(outcome.state, 'exempt')
})

test('a fork branch named dev or beta is a task pull request', async () => {
  for (const [ref, base] of [['beta', 'dev'], ['dev', 'beta']]) {
    const { result } = await assess({ pulls: [pullOf({ head: { sha: head, ref, repo: { full_name: 'someone/slax-reader', fork: true } }, base: { ref: base, repo: { full_name: repository } }, changed_files: 1 })], files: uiFiles })
    assert.match(result.title, /^Not ready for review: key visuals missing/, ref)
  }
})

test('a hotfix is a task pull request', async () => {
  const { result } = await assess({ pulls: [pullOf({ head: { sha: head, ref: 'hotfix/x', repo: { full_name: repository } }, base: { ref: 'main', repo: { full_name: repository } }, changed_files: 1 })], files: uiFiles })
  assert.equal(result.state, 'not-ready')
})

test('no visible surface reports success even without a Key visuals section', async () => {
  const { outcome, f } = await run({ pulls: [pullOf({ changed_files: 2 })], files: [{ filename: 'tooling/a.mjs' }, { filename: 'apps/api/src/a.ts' }] })
  assert.equal(f.posts[0].conclusion, 'success')
  assert.equal(f.posts[0].output.title, 'No visible surface changed')
  assert.equal(outcome.posted, true)
})

test('a justified n/a with a nonvisual diff is not applicable', async () => {
  const body = '## Key visuals\n\n<!-- guidance -->\nn/a: API-only change, no user-visible surface.\n\n## Test plan\n'
  const { result } = await assess({ pulls: [pullOf({ body, body_html: '<p>n/a</p>', changed_files: 1 })], files: [{ filename: 'apps/api/src/a.ts' }] })
  assert.equal(result.conclusion, 'success')
  assert.equal(result.state, 'not-applicable')
})

test('an n/a that conflicts with visible files needs clarification and lists up to ten', async () => {
  const files = Array.from({ length: 12 }, (_, i) => ({ filename: `apps/web/app/components/C${String(i).padStart(2, '0')}.vue` }))
  const body = '## Key visuals\n\nn/a: only a refactor of the reader component.\n'
  const { outcome, f } = await run({ pulls: [pullOf({ body, body_html: '<p>n/a</p>', changed_files: files.length })], files })
  const post = f.posts[0]
  assert.equal(post.conclusion, 'failure')
  assert.equal(post.output.title, 'Not ready for review: needs clarification')
  assert.match(post.output.summary, /C00\.vue/)
  assert.doesNotMatch(post.output.summary, /C10\.vue/)
  assert.match(post.output.summary, /and 2 more/)
  assert.match(post.output.summary, /Author:/)
  assert.equal(outcome.state, 'not-ready')
})

test('an n/a without a reason does not count', async () => {
  const { result } = await assess({ pulls: [pullOf({ body: '## Key visuals\n\nn/a\n', body_html: '<p>n/a</p>', changed_files: 1 })], files: uiFiles })
  assert.match(result.title, /key visuals missing/)
})

test('renames count both names', async () => {
  const files = [{ filename: 'packages/legacy/Reader.vue', previous_filename: 'apps/web/app/components/Reader.vue' }]
  const body = '## Key visuals\n\nn/a: moved a file between packages only.\n'
  const { result } = await assess({ pulls: [pullOf({ body, body_html: '<p>n/a</p>', changed_files: 1 })], files })
  assert.equal(result.title, 'Not ready for review: needs clarification')
  assert.deepEqual(result.findings[0].files, ['apps/web/app/components/Reader.vue'])
})

test('every page of a long changed-file list is read', async () => {
  const page1 = Array.from({ length: 100 }, (_, i) => ({ filename: `tooling/f${i}.mjs` }))
  const page2 = [{ filename: 'apps/web/app/components/Late.vue' }]
  const { result, f } = await assess({ pulls: [pullOf({ changed_files: 101 })], filePages: [page1, page2] })
  assert.equal(result.state, 'not-ready')
  assert.deepEqual(result.findings[0].files, ['apps/web/app/components/Late.vue'])
  assert.equal(f.requests.filter(r => r.path.endsWith('/files')).length, 2)
})

test('a truncated changed-file list is a check error, never success', async () => {
  const { outcome, f } = await run({ pulls: [pullOf({ changed_files: 5 })], files: [{ filename: 'tooling/a.mjs' }] })
  assert.equal(f.posts[0].conclusion, 'failure')
  assert.match(f.posts[0].output.title, /^Check error/)
  assert.match(f.posts[0].output.summary, /incomplete \(1 of 5 files\)/)
  assert.match(f.posts[0].output.summary, /pr=42/)
  assert.equal(outcome.state, 'error')
})

test('missing visuals fail with the owner and the exact waiver command', async () => {
  const body = '## Change summary\n\nx\n'
  const { f } = await run({ pulls: [pullOf({ body, body_html: '<p>x</p>', changed_files: 1 })], files: uiFiles })
  const post = f.posts[0]
  assert.equal(post.name, checkName)
  assert.equal(post.head_sha, head)
  assert.equal(post.status, 'completed')
  assert.equal(post.output.title, 'Not ready for review: key visuals missing')
  assert.match(post.output.summary, /no Key visuals section/)
  assert.match(post.output.summary, /Author: publish the missing groups with `pnpm pr:visuals`/)
  assert.match(post.output.summary, /Maintainer:/)
  const fp = sectionFingerprint(body)
  assert.ok(post.output.summary.includes(formatWaiverCommand({ head, fingerprint: fp, groups: 'all', reason: waiverReasonPlaceholder })))
  assert.equal(post.external_id, `pr:${number}:fp:${fp}`)
})

// --- managed region ---

test('a complete managed region is verified after anonymous loads, then readiness is requested', async () => {
  const groups = [changedGroup(), motionGroup()]
  const { outcome, f, readiness } = await run({ pulls: [managedPull(groups, fullMedia)], files: uiFiles, assets: videoAsset })
  assert.equal(f.posts[0].conclusion, 'success')
  assert.equal(f.posts[0].output.title, 'Verified: 2 groups')
  assert.equal(f.posts[0].external_id, `pr:${number}:fp:${sectionFingerprint(managedBody(groups))}`)
  const assetCalls = f.requests.filter(r => r.method === 'ASSET')
  assert.equal(assetCalls.length, 6)
  assert.ok(assetCalls.every(r => r.auth === undefined), 'media probes carry no credentials')
  assert.equal(outcome.posted, true)
  assert.deepEqual(readiness.map(r => [r.repository, r.prNumber]), [[repository, number]])
  assert.equal(typeof readiness[0].request, 'function')
})

test('a group published for another head is stale', async () => {
  const groups = [changedGroup({ head: otherHead }), motionGroup()]
  const { result } = await assess({ pulls: [managedPull(groups, fullMedia)], files: uiFiles, assets: videoAsset })
  assert.equal(result.title, 'Not ready for review: visuals are stale for reader')
  assert.deepEqual(result.verified.map(g => g.id), ['motion'])
})

test('an asset GitHub does not render is missing', async () => {
  const { result } = await assess({ pulls: [managedPull([changedGroup()], [{ id: ids[0] }])], files: uiFiles })
  assert.equal(result.title, 'Not ready for review: key visuals missing for reader')
  assert.match(result.findings[0].detail, /after is not rendered/)
})

test('a marker whose media is not referenced in the section is missing', async () => {
  const body = managedBody([changedGroup()]).replace(`![reader after](${url(ids[1])})`, '')
  const { result } = await assess({ pulls: [pullOf({ body, body_html: htmlFor([{ id: ids[0] }, { id: ids[1] }]), changed_files: 1 })], files: uiFiles })
  assert.match(result.findings[0].detail, /after is not referenced/)
})

test('a recording rendered only as an image is missing', async () => {
  const { result } = await assess({ pulls: [managedPull([motionGroup()], [{ id: ids[2] }])], files: uiFiles })
  assert.match(result.title, /missing for motion/)
})

test('broken media: 404, non-media type, oversize and redirects to a disallowed host', async () => {
  const cases = [
    [{ status: 404 }, /HTTP 404/],
    [{ type: 'text/html' }, /not an image or video/],
    [{ bytes: 4096 }, /larger than 10 MB/],
    [{ redirect: 'https://evil.example.com/x.png' }, /not allowed/],
    [{ redirect: 'http://github-production-user-asset-1.s3.amazonaws.com/x.png' }, /not allowed/]
  ]
  for (const [spec, reason] of cases) {
    const { result } = await assess({ pulls: [managedPull([changedGroup()], [{ id: ids[0] }, { id: ids[1] }])], files: uiFiles, assets: { [ids[1]]: spec } })
    assert.equal(result.title, 'Not ready for review: visuals do not load for reader', JSON.stringify(spec))
    assert.match(result.findings[0].detail, reason)
  }
})

test('a recording served as an image is broken', async () => {
  const { result } = await assess({ pulls: [managedPull([motionGroup()], [{ id: ids[2], video: true }])], files: uiFiles })
  assert.match(result.findings[0].detail, /served as image, expected video/)
})

test('a temporary media failure is a check error, not missing media', async () => {
  for (const spec of [{ status: 503 }, { throws: true }]) {
    const { f } = await run({ pulls: [managedPull([changedGroup()], [{ id: ids[0] }, { id: ids[1] }])], files: uiFiles, assets: { [ids[0]]: spec } })
    assert.match(f.posts[0].output.title, /^Check error/)
  }
})

test('repeated managed region markers fail as missing', async () => {
  const body = ['## Key visuals', '', REGION_START, REGION_START, REGION_END, ''].join('\n')
  const { result } = await assess({ pulls: [pullOf({ body, body_html: '<p></p>', changed_files: 1 })], files: uiFiles })
  assert.equal(result.title, 'Not ready for review: key visuals missing')
  assert.equal(result.findings[0].problem, 'malformed')
})

test('the redirect host allowlist', () => {
  assert.equal(allowedMediaUrl(new URL('https://github.com/x')), true)
  assert.equal(allowedMediaUrl(new URL('https://private-user-images.githubusercontent.com/x')), true)
  assert.equal(allowedMediaUrl(new URL('https://github-production-user-asset-6210df.s3.amazonaws.com/x')), true)
  assert.equal(allowedMediaUrl(new URL('https://githubusercontent.com.evil.com/x')), false)
  assert.equal(allowedMediaUrl(new URL('https://a.b.githubusercontent.com/x')), false)
  assert.equal(allowedMediaUrl(new URL('https://github.com:8443/x')), false)
  assert.equal(allowedMediaUrl(new URL('https://other-bucket.s3.amazonaws.com/x')), false)
})

test('too many redirects is broken', async () => {
  const fetchImpl = async () => new Response(null, { status: 302, headers: { location: 'https://github.com/loop' } })
  const result = await loadAsset(ids[0], { fetchImpl, limits })
  assert.deepEqual([result.ok, result.reason], [false, 'too many redirects'])
})

// --- media outside the managed region ---

test('hand-pasted attachments are not accepted without the managed region', async () => {
  const body = '## Key visuals\n\nCaption.\n\n![Before](' + url(ids[0]) + ')\n![After](' + url(ids[1]) + ')\n'
  const html = '<h2>Key visuals</h2>' + htmlFor([{ id: ids[0] }, { id: ids[1] }])
  const { result } = await assess({ pulls: [pullOf({ body, body_html: html, changed_files: 1 })], files: uiFiles })
  assert.equal(result.conclusion, 'failure')
  assert.equal(result.title, 'Not ready for review: key visuals not published with pnpm pr:visuals')
  assert.equal(result.findings[0].problem, 'unmanaged')
})

test('attachments only inside comments or code do not count', async () => {
  const body = '## Key visuals\n\n<!-- ![x](' + url(ids[0]) + ') -->\n`' + url(ids[1]) + '`\n'
  const { result } = await assess({ pulls: [pullOf({ body, body_html: htmlFor([{ id: ids[0] }, { id: ids[1] }]), changed_files: 1 })], files: uiFiles })
  assert.equal(result.title, 'Not ready for review: key visuals missing')
})

test('hand-pasted attachments can still be waived by a maintainer', async () => {
  const body = '## Key visuals\n\n![Before](' + url(ids[0]) + ')\n'
  const pull = pullOf({ body, body_html: '<h2>Key visuals</h2>' + htmlFor([{ id: ids[0] }]), changed_files: 1 })
  const fingerprint = sectionFingerprint(pull.body)
  const { result } = await assess({ pulls: [pull], files: uiFiles, permissions: roles, comments: [waiverComment({ login: 'admin', fingerprint, groups: 'all' })] })
  assert.equal(result.state, 'waived')
})

test('an image pasted outside Key visuals does not count as unmanaged media there', async () => {
  const body = '## Change summary\n\n![x](' + url(ids[0]) + ')\n\n## Key visuals\n\nCaptions only.\n'
  const html = '<h2>Change summary</h2>' + htmlFor([{ id: ids[0] }]) + '<h2>Key visuals</h2><p>Captions only.</p>'
  const { result } = await assess({ pulls: [pullOf({ body, body_html: html, changed_files: 1 })], files: uiFiles })
  assert.equal(result.findings[0].problem, 'missing')
})

// --- waivers (task 3.2) ---

function waiverComment({ login = 'maint', groups = ['reader'], headSha = head, fingerprint, reason = 'the fork upload is blocked today', created = '2026-12-31T01:00:00Z', updated, type = 'User', id = 1, body } = {}) {
  return {
    id,
    user: { login, type },
    created_at: created,
    updated_at: updated ?? created,
    html_url: `https://github.com/${repository}/pull/${number}#issuecomment-${id}`,
    body: body ?? formatWaiverCommand({ head: headSha, fingerprint, groups, reason })
  }
}

const roles = { maint: 'maintain', admin: 'admin', writer: 'write', author: 'admin' }

function waiverCase(comments, { groups = [changedGroup({ head: otherHead }), motionGroup()] } = {}) {
  const pull = managedPull(groups, fullMedia)
  const fingerprint = sectionFingerprint(pull.body)
  return { pulls: [pull], files: uiFiles, assets: videoAsset, permissions: roles, comments: comments(fingerprint) }
}

test('a valid scoped waiver from a maintainer covers its group and names the approver', async () => {
  const { f } = await run(waiverCase(fp => [waiverComment({ fingerprint: fp })]))
  const post = f.posts[0]
  assert.equal(post.conclusion, 'success')
  assert.equal(post.output.title, 'Waived: reader by @maint')
  assert.match(post.output.summary, /@maint waived reader: the fork upload is blocked today/)
  assert.match(post.output.summary, /issuecomment-1/)
  assert.match(post.output.summary, /\| motion \| motion \| verified/)
})

test('a partial waiver still checks every other group', async () => {
  const groups = [changedGroup({ head: otherHead }), motionGroup({ head: otherHead })]
  const { result } = await assess(waiverCase(fp => [waiverComment({ fingerprint: fp })], { groups }))
  assert.equal(result.conclusion, 'failure')
  assert.equal(result.title, 'Not ready for review: visuals are stale for motion')
  assert.equal(result.findings.find(f => f.id === 'reader').waivedBy.login, 'maint')
})

test('a waiver for all groups covers a section without media', async () => {
  const pull = pullOf({ body: '## Key visuals\n\nCaptions only.\n', body_html: '<p>c</p>', changed_files: 1 })
  const fingerprint = sectionFingerprint(pull.body)
  const { result } = await assess({ pulls: [pull], files: uiFiles, permissions: roles, comments: [waiverComment({ login: 'admin', fingerprint, groups: 'all' })] })
  assert.equal(result.state, 'waived')
})

test('waivers that do not count', async () => {
  const cases = {
    'wrong role': fp => [waiverComment({ login: 'writer', fingerprint: fp })],
    'not a collaborator': fp => [waiverComment({ login: 'stranger', fingerprint: fp })],
    'self-grant by the author': fp => [waiverComment({ login: 'author', fingerprint: fp })],
    'bot account type': fp => [waiverComment({ type: 'Bot', fingerprint: fp })],
    'bot login': fp => [waiverComment({ login: 'helper[bot]', fingerprint: fp })],
    'ordinary approval': () => [waiverComment({ body: 'LGTM, approved' })],
    'different scope': fp => [waiverComment({ fingerprint: fp, groups: ['other'] })],
    'changed head': fp => [waiverComment({ fingerprint: fp, headSha: otherHead })],
    'changed body': () => [waiverComment({ fingerprint: '0123456789abcdef' })],
    'edited comment': fp => [waiverComment({ fingerprint: fp, updated: '2026-12-31T02:00:00Z' })],
    'placeholder reason': fp => [waiverComment({ fingerprint: fp, reason: waiverReasonPlaceholder })],
    'explicit revocation': fp => [waiverComment({ fingerprint: fp }), waiverComment({ id: 2, login: 'admin', created: '2026-12-31T03:00:00Z', body: '/visuals revoke' })],
    'deleted comment': () => []
  }
  for (const [name, comments] of Object.entries(cases)) {
    const { result } = await assess(waiverCase(comments))
    assert.equal(result.conclusion, 'failure', name)
    assert.equal(result.title, 'Not ready for review: visuals are stale for reader', name)
  }
})

test('a revocation by a non-maintainer does not cancel a waiver', async () => {
  const { result } = await assess(waiverCase(fp => [waiverComment({ fingerprint: fp }), waiverComment({ id: 2, login: 'writer', created: '2026-12-31T03:00:00Z', body: '/visuals revoke' })]))
  assert.equal(result.state, 'waived')
})

test('a new waiver after a revocation counts again', async () => {
  const { result } = await assess(waiverCase(fp => [
    waiverComment({ fingerprint: fp }),
    waiverComment({ id: 2, login: 'admin', created: '2026-12-31T03:00:00Z', body: '/visuals revoke' }),
    waiverComment({ id: 3, login: 'admin', created: '2026-12-31T04:00:00Z', fingerprint: fp })
  ]))
  assert.equal(result.title, 'Waived: reader by @admin')
})

test('a permission lookup failure is a check error', async () => {
  const { f } = await run({ ...waiverCase(fp => [waiverComment({ fingerprint: fp })]), failPath: '/collaborators/' })
  assert.match(f.posts[0].output.title, /^Check error/)
})

// --- reporting, race guard and event ordering (tasks 3.3, 3.4) ---

test('an API error reports Check error on the event head, distinct from missing media', async () => {
  const { outcome, f } = await run({ pulls: [pullOf()], failPath: `/pulls/${number}` }, { eventHeadSha: head })
  assert.equal(f.posts.length, 1)
  assert.equal(f.posts[0].head_sha, head)
  assert.equal(f.posts[0].conclusion, 'failure')
  assert.equal(f.posts[0].output.title, 'Check error: could not assess visual evidence')
  assert.match(f.posts[0].output.summary, /check error, not a finding about the media/)
  assert.equal(f.posts[0].external_id, `pr:${number}:fp:unknown`)
  assert.equal(outcome.state, 'error')
})

test('an unreadable pull request with no event head posts nothing and fails the job', async () => {
  const { outcome, f } = await run({ pulls: [pullOf()], failPath: `/pulls/${number}` })
  assert.deepEqual([outcome.posted, outcome.reason, f.posts.length], [false, 'no-head', 0])
})

test('the head changing mid-run posts nothing', async () => {
  const before = pullOf({ changed_files: 1 })
  const after = pullOf({ changed_files: 1, head: { sha: otherHead, ref: 'feat/x', repo: { full_name: repository } } })
  const { outcome, f, readiness } = await run({ pulls: [before, after], files: [{ filename: 'tooling/a.mjs' }] })
  assert.deepEqual(outcome, { posted: false, reason: 'superseded' })
  assert.equal(f.posts.length, 0)
  assert.equal(readiness.length, 0)
})

test('a same-head Key visuals edit mid-run posts nothing; an edit elsewhere still reports', async () => {
  const before = pullOf({ changed_files: 1, body: '## Key visuals\n\nn/a: tooling-only change here.\n', body_html: '<p>x</p>' })
  const edited = { ...before, body: '## Key visuals\n\nn/a: tooling-only change, edited.\n' }
  const { outcome } = await run({ pulls: [before, edited], files: [{ filename: 'tooling/a.mjs' }] })
  assert.equal(outcome.reason, 'superseded')
  const elsewhere = { ...before, body: before.body + '\n## Test plan\n\nmore\n' }
  const { outcome: second, f } = await run({ pulls: [before, elsewhere], files: [{ filename: 'tooling/a.mjs' }] })
  assert.equal(second.posted, true)
  assert.equal(f.posts[0].output.title, 'Not applicable')
})

test('a closed pull request is left alone, including one closed mid-run', async () => {
  const { outcome, f } = await run({ pulls: [pullOf({ state: 'closed' })] })
  assert.deepEqual([outcome.posted, outcome.reason, f.posts.length], [false, 'closed', 0])
  const { outcome: mid, f: g } = await run({ pulls: [pullOf(), pullOf({ state: 'closed' })] })
  assert.deepEqual([mid.reason, g.posts.length], ['closed', 0])
})

test('drafts are assessed too, so draft transitions get a fresh result', async () => {
  const { f } = await run({ pulls: [pullOf({ draft: true, changed_files: 1 })], files: uiFiles })
  assert.equal(f.posts[0].conclusion, 'failure')
  assert.match(f.posts[0].output.summary, /, draft\./)
})

test('supplying the missing media recovers on the same head without a new commit', async () => {
  const first = await run({ pulls: [pullOf({ changed_files: 1, body: '## Key visuals\n\nCaption.\n', body_html: '<p>c</p>' })], files: uiFiles })
  assert.equal(first.f.posts[0].conclusion, 'failure')
  const second = await run({ pulls: [managedPull([changedGroup()], [{ id: ids[0] }, { id: ids[1] }])], files: uiFiles })
  assert.equal(second.f.posts[0].conclusion, 'success')
  assert.equal(second.f.posts[0].head_sha, first.f.posts[0].head_sha)
  assert.notEqual(second.f.posts[0].external_id, first.f.posts[0].external_id)
})

test('a readiness failure does not undo the reported check', async () => {
  const f = make({ pulls: [pullOf()] })
  const outcome = await runVisualEvidence({ repository, number, request: f.request, assetFetch: f.assetFetch, limits, requestReadiness: async () => { throw new Error('label api down') } })
  assert.equal(outcome.posted, true)
  assert.equal(outcome.readinessError, 'label api down')
  assert.equal(f.posts.length, 1)
})

test('summaries never echo raw author markup', async () => {
  const body = '## Key visuals\n\n**<img src=x onerror=alert(1)> [link](https://evil.example)** caption\n'
  const { f } = await run({ pulls: [pullOf({ body, body_html: '<p>x</p>', changed_files: 1 })], files: uiFiles })
  assert.doesNotMatch(f.posts[0].output.summary, /<img|evil\.example|\]\(https/)
})

test('runFromEnv validates input and fails the job only when nothing could be reported', async () => {
  const quiet = { log: () => {}, errorLog: () => {} }
  assert.equal(await runFromEnv({ REPO: 'bad', GH_TOKEN: 't', PR_NUMBER: '1' }, 'assess', quiet), 1)
  assert.equal(await runFromEnv({ REPO: repository, GH_TOKEN: 't', PR_NUMBER: 'x' }, 'assess', quiet), 1)
  const f = make({ pulls: [pullOf()] })
  const rules = []
  const code = await runFromEnv({ REPO: repository, GH_TOKEN: 't', PR_NUMBER: String(number), GITHUB_RUN_ID: '7' }, 'assess', { fetchImpl: f.fetchImpl, assetFetch: f.assetFetch, requestReadiness: async a => { rules.push(a.prNumber) }, ...quiet })
  assert.equal(code, 0)
  assert.deepEqual(rules, [number])
  assert.equal(f.posts[0].details_url, `https://github.com/${repository}/actions/runs/7`)
  const broken = make({ pulls: [pullOf()], failPath: '/check-runs' })
  assert.equal(await runFromEnv({ REPO: repository, GH_TOKEN: 't', PR_NUMBER: String(number) }, 'assess', { fetchImpl: broken.fetchImpl, requestReadiness: async () => {}, ...quiet }), 1)
})

// --- watchdog (task 3.5) ---

function watchdogFixture({ pulls, runsBySha = {}, commitDate = '2026-12-31T00:00:00Z', failSha, edits = {} } = {}) {
  const posts = []
  const fetchImpl = async (input, init = {}) => {
    const u = new URL(input)
    const method = init.method ?? 'GET'
    if (method === 'POST' && u.pathname.endsWith('/check-runs')) { const body = JSON.parse(init.body); posts.push(body); return json({ id: 1, ...body }) }
    if (u.pathname === `/repos/${repository}/pulls`) return json(Number(u.searchParams.get('page')) === 1 ? pulls : [])
    const runs = /\/commits\/([0-9a-f]{40})\/check-runs$/.exec(u.pathname)
    if (runs) {
      assert.equal(u.searchParams.get('check_name'), checkName)
      if (runs[1] === failSha) return json({ message: 'x' }, 500)
      return json({ total_count: 0, check_runs: runsBySha[runs[1]] ?? [] })
    }
    if (/\/commits\/[0-9a-f]{40}$/.test(u.pathname)) return json({ commit: { committer: { date: commitDate } } })
    if (method === 'POST' && u.pathname === '/graphql') {
      const { variables } = JSON.parse(init.body)
      const e = edits[variables.number] ?? {}
      return json({ data: { repository: { pullRequest: { lastEditedAt: e.body ?? null, timelineItems: { nodes: e.base ? [{ createdAt: e.base }] : [] } } } } })
    }
    return json({ message: 'unexpected' }, 500)
  }
  return { posts, request: githubClient('t', fetchImpl) }
}

const listed = (n, over = {}) => ({ number: n, state: 'open', draft: false, created_at: '2026-12-30T00:00:00Z', head: { sha: String(n % 10).repeat(40), repo: { fork: false } }, body: '', ...over })
const now = Date.parse('2026-12-31T01:00:00Z')

test('watchdog fails a head that never got a result, forks included, with the recovery action', async () => {
  const f = watchdogFixture({ pulls: [listed(1), listed(2, { head: { sha: '2'.repeat(40), repo: { fork: true } } })] })
  const outcome = await runWatchdog({ repository, request: f.request, now, requestReadiness: async () => {} })
  assert.deepEqual(outcome.posted.map(p => p.number), [1, 2])
  for (const post of f.posts) {
    assert.equal(post.name, checkName)
    assert.equal(post.conclusion, 'failure')
    assert.match(post.output.title, /^Not ready for review/)
    assert.match(post.output.summary, /workflow_dispatch with pr=\d/)
  }
})

test('watchdog leaves drafts, closed, reported and young heads alone', async () => {
  const f = watchdogFixture({
    pulls: [listed(1, { draft: true }), listed(2), listed(3, { created_at: '2026-12-31T00:40:00Z' }), listed(4, { state: 'closed' })],
    runsBySha: { ['2'.repeat(40)]: [{ name: checkName, app: { slug: 'github-actions' }, status: 'completed', external_id: `pr:2:fp:${sectionFingerprint('')}` }] }
  })
  const outcome = await runWatchdog({ repository, request: f.request, now, requestReadiness: async () => {} })
  assert.equal(f.posts.length, 0)
  assert.deepEqual(outcome.skipped.map(s => s.reason), ['draft', 'reported', 'young', 'closed'])
})

test('watchdog ignores a same-named check from another app, honours dry runs and keeps going after an error', async () => {
  const f = watchdogFixture({ pulls: [listed(1), listed(2)], runsBySha: { ['1'.repeat(40)]: [{ name: checkName, app: { slug: 'impostor' } }] }, failSha: '2'.repeat(40) })
  const outcome = await runWatchdog({ repository, request: f.request, now, dryRun: true, requestReadiness: async () => {} })
  assert.deepEqual(outcome.posted, [{ number: 1, dryRun: true }])
  assert.equal(f.posts.length, 0)
  assert.equal(outcome.errors.length, 1)
})

// --- workflows ---

const readWorkflow = name => readFileSync(new URL(`../.github/workflows/${name}`, import.meta.url), 'utf8')
const defaultBranchRef = '${{ github.event.repository.default_branch }}'

test('the check workflow runs trusted default-branch code with minimal permissions and no secrets', { skip: !loadYaml && 'js-yaml is not installed' }, () => {
  const raw = readWorkflow('pr-visual-evidence.yml')
  const workflow = loadYaml(raw)
  assert.deepEqual(workflow.on.pull_request_target.types, ['opened', 'reopened', 'synchronize', 'edited', 'ready_for_review', 'converted_to_draft'])
  assert.deepEqual(workflow.on.issue_comment.types, ['created', 'edited', 'deleted'])
  assert.ok(workflow.on.workflow_dispatch.inputs.pr)
  assert.deepEqual(workflow.permissions, { contents: 'read', checks: 'write', 'pull-requests': 'read', issues: 'read', actions: 'write' })
  // Job-level, so a comment run skipped by the job if: never joins the group.
  assert.equal(workflow.concurrency, undefined)
  assert.equal(workflow.jobs.assess.concurrency['cancel-in-progress'], false)
  const steps = workflow.jobs.assess.steps
  const checkouts = steps.filter(s => String(s.uses).startsWith('actions/checkout'))
  assert.equal(checkouts.length, 1)
  assert.equal(checkouts[0].with.ref, defaultBranchRef)
  assert.equal(checkouts[0].with['persist-credentials'], false)
  assert.equal(steps.find(s => String(s.uses).startsWith('actions/setup-node')).with['node-version'], '22.22.2')
  assert.equal(steps.at(-1).run, 'node tooling/pr-visual-evidence.mjs')
  assert.equal(steps.at(-1).env.READINESS_RULE, undefined, 'the check never decides the label')
  assert.doesNotMatch(raw, /secrets\./)
  assert.match(workflow.jobs.assess.if, /contains\(github\.event\.comment\.body, '\/visuals'\)/)
})

test('the watchdog keeps the review-gate scan and adds a job-scoped visual evidence job', { skip: !loadYaml && 'js-yaml is not installed' }, () => {
  const workflow = loadYaml(readWorkflow('pr-review-gate-watchdog.yml'))
  assert.deepEqual(workflow.permissions, { actions: 'read', contents: 'read', 'pull-requests': 'read', statuses: 'write' })
  assert.equal(workflow.jobs.scan.if, "vars.PR_REVIEW_ENABLED != 'false'")
  const job = workflow.jobs['visual-evidence']
  assert.equal(job.if, undefined)
  assert.deepEqual(job.permissions, { contents: 'read', checks: 'write', 'pull-requests': 'read', actions: 'write' })
  assert.equal(job.steps.at(-1).env.READINESS_RULE, undefined)
  assert.equal(job.steps.at(-1).run, 'node tooling/pr-visual-evidence.mjs watchdog')
})

// --- historical replay (task 6.1, sanitized fixtures) ---

function replay(n) {
  const fx = JSON.parse(readFileSync(new URL(`./fixtures/pr-visual-evidence/pr-${n}.json`, import.meta.url), 'utf8'))
  const pull = pullOf({
    head: { sha: head, ref: fx.headRef, repo: { full_name: fx.fork ? 'contributor/slax-reader' : repository, fork: fx.fork } },
    base: { ref: fx.baseRef, repo: { full_name: repository } },
    body: fx.body,
    body_html: htmlFor(fx.renderedMedia.map(m => ({ id: m.id, video: m.tag === 'video' }))),
    changed_files: fx.files.length
  })
  return assess({ pulls: [pull], files: fx.files })
}

test('replay: #934 hand-pasted before/after is asked to republish with pnpm pr:visuals', async () => {
  const { result } = await replay(934)
  assert.equal(result.conclusion, 'failure')
  assert.equal(result.title, 'Not ready for review: key visuals not published with pnpm pr:visuals')
})

for (const n of [939, 937, 898, 833]) {
  test(`replay: #${n} reports missing key visuals`, async () => {
    const { result } = await replay(n)
    assert.equal(result.conclusion, 'failure')
    assert.equal(result.title, 'Not ready for review: key visuals missing')
    assert.ok(result.findings[0].files.length > 0)
  })
}

test('replay: #939 names the two described groups it never showed', async () => {
  const { result } = await replay(939)
  assert.deepEqual(result.findings[0].described.map(d => d.split(',')[0]), ['Continue reading', 'Reading calendar'])
})

test('watchdog does not accept an old result after the Key visuals section changed', async () => {
  const oldBody = '## Key visuals\n\n![a](https://github.com/user-attachments/assets/11111111-2222-4333-8444-555555555555)\n'
  const newBody = '## Key visuals\n\nnothing here now\n'
  const stale = [{ name: checkName, app: { slug: 'github-actions' }, status: 'completed', conclusion: 'success', external_id: `pr:1:fp:${sectionFingerprint(oldBody)}` }]
  const f = watchdogFixture({ pulls: [listed(1, { body: newBody })], runsBySha: { ['1'.repeat(40)]: stale }, timeline: { 1: [{ event: 'edited', created_at: '2026-12-31T00:00:00Z' }] } })
  const outcome = await runWatchdog({ repository, request: f.request, now, requestReadiness: async () => {} })
  assert.deepEqual(outcome.posted.map(p => p.number), [1])
  assert.equal(f.posts[0].external_id, `pr:1:fp:${sectionFingerprint(newBody)}`)
})

test('watchdog gives an edited body the grace period before failing it', async () => {
  const stale = [{ name: checkName, app: { slug: 'github-actions' }, status: 'completed', external_id: 'pr:1:fp:0000000000000000' }]
  const f = watchdogFixture({ pulls: [listed(1, { body: '## Key visuals\n\nnew\n' })], runsBySha: { ['1'.repeat(40)]: stale }, edits: { 1: { body: '2026-12-31T00:50:00Z' } } })
  const outcome = await runWatchdog({ repository, request: f.request, now, requestReadiness: async () => {} })
  assert.equal(f.posts.length, 0)
  assert.deepEqual(outcome.skipped.map(s => s.reason), ['young'])
})

test('an attachment reused by two groups marks both broken when it fails', async () => {
  const groups = [changedGroup(), changedGroup({ id: 'second', media: { before: url(ids[0]), after: url(ids[1]) } })]
  const { result } = await assess({ pulls: [managedPull(groups, fullMedia)], files: uiFiles, assets: { [ids[0]]: { status: 404 } } })
  assert.equal(result.conclusion, 'failure')
  const broken = result.findings.filter(f => f.problem === 'broken').map(f => f.id).sort()
  assert.deepEqual(broken, ['reader', 'second'])
})

test('a waiver revoked while the run was in flight reports nothing', async () => {
  const c = waiverCase(fp => [[waiverComment({ fingerprint: fp })], []])
  const { outcome, f } = await run(c)
  assert.equal(outcome.posted, false)
  assert.equal(outcome.reason, 'superseded')
  assert.equal(f.posts.length, 0)
})

test('a waiver that still holds at the re-read is reported', async () => {
  const c = waiverCase(fp => [[waiverComment({ fingerprint: fp })], [waiverComment({ fingerprint: fp })]])
  const { outcome } = await run(c)
  assert.equal(outcome.posted, true)
  assert.equal(outcome.conclusion, 'success')
})

test('a managed group is not verified by an image rendered in another section', async () => {
  const pull = managedPull([changedGroup()], [])
  const html = '<h2>Change summary</h2>' + [ids[0], ids[1]].map(id => `<p><img src="${signed(id)}" data-canonical-src="${url(id)}"></p>`).join('') + '<h2>Key visuals</h2><p>links only</p><h2>Test plan</h2>'
  const { result } = await assess({ pulls: [{ ...pull, body_html: html }], files: uiFiles })
  assert.equal(result.conclusion, 'failure')
  assert.match(result.findings.find(f => f.id === 'reader').detail, /not rendered by GitHub/)
})

test('watchdog grace restarts on a body edit even without an earlier result', async () => {
  const f = watchdogFixture({ pulls: [listed(1)], edits: { 1: { body: '2026-12-31T00:50:00Z' } } })
  const outcome = await runWatchdog({ repository, request: f.request, now, requestReadiness: async () => {} })
  assert.deepEqual(outcome.skipped.map(s => s.reason), ['young'])
})

test('watchdog grace restarts on a base edit even without an earlier result', async () => {
  const f = watchdogFixture({ pulls: [listed(1)], edits: { 1: { base: '2026-12-31T00:50:00Z' } } })
  const outcome = await runWatchdog({ repository, request: f.request, now, requestReadiness: async () => {} })
  assert.deepEqual(outcome.skipped.map(s => s.reason), ['young'])
})

test('watchdog ignores ordinary activity when measuring grace', async () => {
  const f = watchdogFixture({ pulls: [listed(1, { updated_at: '2026-12-31T00:59:00Z' })] })
  const outcome = await runWatchdog({ repository, request: f.request, now, requestReadiness: async () => {} })
  assert.deepEqual(outcome.posted.map(p => p.number), [1])
})

test('watchdog failure also asks for readiness so a stale label is cleared', async () => {
  const calls = []
  const f = watchdogFixture({ pulls: [listed(1)] })
  await runWatchdog({ repository, request: f.request, now, requestReadiness: async a => { calls.push(a.prNumber) } })
  assert.deepEqual(calls, [1])
})

test('a retarget during the assessment reports nothing', async () => {
  const moved = managedPull([changedGroup()], fullMedia, { base: { ref: 'beta', repo: { full_name: repository } } })
  const { outcome, f } = await run({ pulls: [managedPull([changedGroup()], fullMedia), moved], files: uiFiles })
  assert.equal(outcome.posted, false)
  assert.equal(outcome.reason, 'superseded')
  assert.equal(f.posts.length, 0)
})

test('rendered media counts only from GitHub attachment hosts', () => {
  const A = '11111111-2222-4333-8444-555555555555'
  const external = `<p><img src="https://camo.githubusercontent.com/x" data-canonical-src="https://evil.example/${A}.png"></p>`
  assert.equal(renderedAssetIds(external).images.size, 0)
  const lookalike = `<p><img src="https://github.com/evil/${A}.png"></p>`
  assert.equal(renderedAssetIds(lookalike).images.size, 0)
  const real = `<p><img src="https://private-user-images.githubusercontent.com/1/2-${A}.png?jwt=x&amp;y=1" data-canonical-src="https://github.com/user-attachments/assets/${A}"></p>`
  assert.deepEqual([...renderedAssetIds(real).images], [A])
})

test('a justified n/a passes for logic-only app files, and conflicts with a published region', async () => {
  const na = '## Key visuals\n\nn/a: internal caching change, nothing on screen changes\n'
  const logic = [{ filename: 'apps/web/app/utils/cache.ts' }]
  const { result } = await assess({ pulls: [pullOf({ body: na, body_html: '<p>n/a</p>', changed_files: 1 })], files: logic })
  assert.equal(result.state, 'not-applicable')
  const both = managedBody([changedGroup()]).replace('## Key visuals\n', '## Key visuals\n\nn/a: internal caching change, nothing on screen changes\n')
  const conflict = await assess({ pulls: [pullOf({ body: both, body_html: htmlFor(fullMedia), changed_files: 1 })], files: uiFiles })
  assert.equal(conflict.result.conclusion, 'failure')
})

test('a changed group whose before and after are one attachment is malformed', async () => {
  const same = changedGroup({ media: { before: url(ids[0]), after: url(ids[0]) } })
  const { result } = await assess({ pulls: [managedPull([same], fullMedia)], files: uiFiles })
  assert.equal(result.conclusion, 'failure')
  assert.ok(result.findings.some(f => f.problem === 'malformed' && /same attachment/.test(f.detail)))
})

test('the check and watchdog workflows grant every scope they use', async () => {
  const calls = []
  const record = request => async (path, init = {}) => { calls.push([init.method ?? 'GET', path]); return request(path, init) }
  for (const options of [
    waiverCase(fp => [waiverComment({ fingerprint: fp })]),
    { pulls: [managedPull([changedGroup(), motionGroup()], fullMedia)], files: uiFiles, assets: videoAsset },
    { pulls: [pullOf()], files: uiFiles }
  ]) {
    const f = make(options)
    await runVisualEvidence({ repository, number, request: record(f.request), assetFetch: f.assetFetch, limits, requestReadiness: async ({ request }) => { await request(`/repos/${repository}`).catch(() => {}); calls.push(['POST', `/repos/${repository}/actions/workflows/pr-readiness.yml/dispatches`]) } })
  }
  assert.deepEqual(missingScopes(calls, workflowPermissions('pr-visual-evidence.yml')), [])
  calls.length = 0
  const w = watchdogFixture({ pulls: [listed(1)], edits: { 1: { body: '2026-12-30T00:00:00Z' } } })
  await runWatchdog({ repository, request: record(w.request), now, requestReadiness: async () => { calls.push(['POST', `/repos/${repository}/actions/workflows/pr-readiness.yml/dispatches`]) } })
  assert.ok(calls.some(([, p]) => p === '/graphql'))
  assert.deepEqual(missingScopes(calls, workflowPermissions('pr-review-gate-watchdog.yml', 'visual-evidence')), [])
})

test('rendered media must use the exact attachment URL shapes', () => {
  const A = '11111111-2222-4333-8444-555555555555'
  const html = [
    `<img src="https://github.com/user-attachments/assets/junk/${A}.png">`,
    `<img src="https://private-user-images.githubusercontent.com/x/${A}">`,
    `<img src="https://private-user-images.githubusercontent.com/1/2-${A}.png/extra">`
  ].join('')
  assert.equal(renderedAssetIds(html).images.size, 0)
  assert.deepEqual([...renderedAssetIds(`<video src="https://private-user-images.githubusercontent.com/7/8-${A}.mp4?jwt=x"></video>`).videos], [A])
})

test('dot directories and story directories are not a visible surface', () => {
  for (const path of ['apps/web/.storybook/preview.ts', 'apps/web/app/__stories__/A.vue', 'apps/extension/.output/x.html']) assert.equal(isVisibleSurface(path), false, path)
})

test('watchdog does not take a result of another pull request on the same head as its own', async () => {
  const shared = [{ name: checkName, app: { slug: 'github-actions' }, status: 'completed', conclusion: 'success', external_id: `pr:2:fp:${sectionFingerprint('')}` }]
  const f = watchdogFixture({ pulls: [listed(1, { head: { sha: '2'.repeat(40), repo: { fork: false } } })], runsBySha: { ['2'.repeat(40)]: shared } })
  const outcome = await runWatchdog({ repository, request: f.request, now, requestReadiness: async () => {} })
  assert.deepEqual(outcome.posted.map(p => p.number), [1])
  assert.equal(f.posts[0].external_id, `pr:1:fp:${sectionFingerprint('')}`)
})

test('media probes stop at the total budget and report a check error', async () => {
  const groups = [changedGroup(), motionGroup()]
  const f = make({ pulls: [managedPull(groups, fullMedia)], files: uiFiles, assets: videoAsset })
  const outcome = await runVisualEvidence({ repository, number, request: f.request, assetFetch: f.assetFetch, limits: { ...limits, totalMs: -1 }, requestReadiness: async () => {} })
  assert.equal(outcome.state, 'error')
  assert.match(f.posts[0].output.summary, /took too long/)
})
