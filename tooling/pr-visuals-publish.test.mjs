import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { publish, githubDeps, DEPENDENCIES, probeAsset, probeWithRetry, renderedMedia, parseUploadResponse, uploadUrl, sanitize, MEDIA_HOST, RENDER_HOST } from './pr-visuals-publish.mjs'
import { publishFromManifest } from './pr-visuals.mjs'
import { readRegion, START, END } from './pr-visuals-format.mjs'

// Shapes recorded in the sandbox trial (preview-pr-visuals validation.md 1.6).
const UPSTREAM_ID = 1520077843
const UPLOADER = 4317474
const head = 'e'.repeat(40)
const template = '## Change summary\n\nIntro.\n\n## Key visuals\n\n<!-- guidance -->\n\n## Test plan\n\nKept.\n'
const temp = []
test.after(() => { for (const d of temp) rmSync(d, { recursive: true, force: true }) })

const PNG = n => Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from('png-' + n)])
const MP4 = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypisom'), Buffer.alloc(8)])
const sha = b => createHash('sha256').update(b).digest('hex')
const cap = { surface: 'Inbox', state: 'empty', theme: 'light', width: '1280px', change: 'New empty state.' }

function setup(files = { 'before.png': PNG(1), 'after.png': PNG(2), 'drag.mp4': MP4 }) {
  const dir = mkdtempSync(join(tmpdir(), 'pr-visuals-publish-'))
  temp.push(dir)
  for (const [n, b] of Object.entries(files)) writeFileSync(join(dir, n), b)
  const manifest = { groups: [
    { id: 'inbox-empty', kind: 'changed', caption: cap, files: { before: 'before.png', after: 'after.png' } },
    { id: 'drag', kind: 'motion', caption: { ...cap, change: 'Watch the card follow the pointer.' }, files: { recording: 'drag.mp4' } },
  ] }
  writeFileSync(join(dir, 'visuals.json'), JSON.stringify(manifest))
  return { dir, manifestPath: join(dir, 'visuals.json'), statePath: join(dir, 'state', 'pr.json'), files }
}

/**
 * A fake GitHub that behaves like the sandbox: uploads return canonical URLs,
 * the rendered body turns them into private-user-images <img>/<video>, and the
 * anonymous asset URL redirects once to the S3 media host.
 */
function fakeGithub({ body = template, push = true, files, ...opts } = {}) {
  let n = 0
  const store = new Map() // assetId -> { bytes, type }
  const calls = []
  const pull = { state: 'open', headSha: head, body }
  const gh = {
    calls, pull, store,
    async readRepo(repo) { calls.push(['readRepo', repo]); return { id: UPSTREAM_ID, push } },
    async readPull(repo, pr) {
      calls.push(['readPull'])
      const p = structuredClone(pull)
      opts.onReadPull?.(pull, calls.filter(c => c[0] === 'readPull').length)
      return p
    },
    async uploadAsset({ path, contentType, repositoryId }) {
      calls.push(['upload', repositoryId])
      if (opts.failUpload?.(n)) throw new Error('HTTP 502 from https://uploads.github.com/user-attachments/assets?name=x&token=SECRET')
      const assetId = '00000000-0000-4000-8000-' + String(++n).padStart(12, '0')
      store.set(assetId, { bytes: readFileSync(path), type: contentType })
      return { url: 'https://github.com/user-attachments/assets/' + assetId }
    },
    async patchBody(repo, pr, next) { calls.push(['patch']); if (opts.failPatch) throw new Error('HTTP 422'); pull.body = opts.rewrite ? opts.rewrite(next) : next },
    async readPullFull() {
      calls.push(['readPullFull'])
      const html = pull.body.replace(/https:\/\/github\.com\/user-attachments\/assets\/([0-9a-f-]{36})/g, (m, id) => {
        const a = store.get(id)
        if (!a || opts.unrendered?.has(id)) return m
        const tag = a.type.startsWith('video/') ? 'video' : 'img'
        return '<' + tag + ' src="https://' + RENDER_HOST + '/' + UPLOADER + '/7682' + id.slice(-5) + '-' + id + '.' + (tag === 'video' ? 'mp4' : 'png') + '?jwt=SIGNED">'
      })
      return { headSha: pull.headSha, body: pull.body, bodyHtml: html }
    },
    async fetch(url) {
      calls.push(['fetch', url])
      const u = new URL(url)
      if (u.hostname === 'github.com') {
        const id = u.pathname.split('/').pop()
        const a = store.get(id)
        if (!a || opts.missing?.(id)) return new Response('Not Found', { status: 404, headers: { 'content-type': 'text/plain' } })
        const host = opts.redirectHost ?? MEDIA_HOST
        return new Response(null, { status: 302, headers: { location: 'https://' + host + '/' + UPLOADER + '/x-' + id + '.bin?X-Amz-Signature=SIG' } })
      }
      const id = u.pathname.split('-').slice(-5).join('-').replace(/\.bin$/, '')
      const a = store.get(id)
      const type = opts.serveType ?? a.type
      return new Response(opts.serveBytes ?? a.bytes, { status: 200, headers: { 'content-type': type } })
    },
    sleep: async () => {},
  }
  return gh
}

const run = (s, gh, extra = {}) => publishFromManifest({ repo: 'o/r', pr: 7, manifestPath: s.manifestPath }, { ...gh, statePath: s.statePath, delays: [1, 1, 1], ...extra })

test('publishes into the region, keeps every other byte, renders and loads each asset', async () => {
  const s = setup()
  const gh = fakeGithub()
  const r = await run(s, gh)
  assert.equal(r.exitCode, 0, JSON.stringify(r.report))
  assert.equal(r.report.status, 'published')
  assert.equal(r.report.uploads, 3)
  assert.deepEqual(gh.calls.filter(c => c[0] === 'upload').map(c => c[1]), [UPSTREAM_ID, UPSTREAM_ID, UPSTREAM_ID])
  const body = gh.pull.body
  const region = body.slice(body.indexOf(START), body.indexOf(END) + END.length)
  // Byte for byte: the text before the region, minus the one separator line the
  // create path adds, is a prefix of the template, and the text after it a suffix.
  const before = body.slice(0, body.indexOf(START))
  const after = body.slice(body.indexOf(END) + END.length)
  assert.ok(before.endsWith('\n\n'))
  assert.ok(template.startsWith(before.slice(0, -1)), JSON.stringify(before))
  assert.ok(after.startsWith('\n\n'))
  assert.ok(template.endsWith(after.slice(1)), JSON.stringify(after))
  assert.equal(before.length - 1 + after.length - 1, template.length)
  assert.deepEqual(readRegion(body).groups.map(g => [g.id, g.head]), [['inbox-empty', head], ['drag', head]])
  // The recording URL sits inside the region, unlike gh --attach (validation 1.6).
  const rec = [...gh.store.entries()].find(([, a]) => a.type === 'video/mp4')[0]
  assert.ok(region.includes('https://github.com/user-attachments/assets/' + rec))
  assert.equal(gh.calls.filter(c => c[0] === 'patch').length, 1)
})

test('an invalid manifest reaches GitHub not at all', async () => {
  const s = setup({ 'before.png': PNG(1), 'after.png': PNG(1), 'drag.mp4': MP4 })
  const gh = fakeGithub()
  const r = await run(s, gh)
  assert.equal(r.exitCode, 1)
  assert.match(r.report.errors.join(), /same image/)
  assert.deepEqual(gh.calls, [])
})

test('an author without push access is refused before any upload', async () => {
  const s = setup()
  const gh = fakeGithub({ push: false })
  const r = await run(s, gh)
  assert.equal(r.report.status, 'refused')
  assert.match(r.report.errors[0], /fork publishing is not supported yet/)
  assert.deepEqual(gh.calls.map(c => c[0]), ['readRepo'])
})

test('an ambiguous body is refused before any upload', async () => {
  const s = setup()
  const gh = fakeGithub({ body: template.replace('<!-- guidance -->', START) })
  const r = await run(s, gh)
  assert.equal(r.report.status, 'refused')
  assert.equal(gh.calls.some(c => c[0] === 'upload'), false)
})

test('a body edited during publishing stops before the edit', async () => {
  const s = setup()
  const gh = fakeGithub({ onReadPull: (pull, n) => { if (n === 1) pull.body = pull.body.replace('Intro.', 'Intro, edited meanwhile.') } })
  const r = await run(s, gh)
  assert.equal(r.report.status, 'failed')
  assert.equal(r.report.stage, 'reread')
  assert.equal(gh.calls.some(c => c[0] === 'patch'), false)
  assert.match(gh.pull.body, /edited meanwhile/)
})

test('a head that moves during publishing stops before the edit', async () => {
  const s = setup()
  const gh = fakeGithub({ onReadPull: (pull, n) => { if (n === 1) pull.headSha = 'f'.repeat(40) } })
  const r = await run(s, gh)
  assert.equal(r.report.stage, 'reread')
  assert.equal(gh.calls.some(c => c[0] === 'patch'), false)
})

test('an upload failure leaves the body alone and a rerun reuses finished uploads', async () => {
  const s = setup()
  const gh = fakeGithub({ failUpload: n => n === 1 })
  const first = await run(s, gh)
  assert.equal(first.report.stage, 'upload')
  assert.equal(gh.calls.some(c => c[0] === 'patch'), false)
  assert.equal(first.report.message.includes('SECRET'), false)
  // A fresh fake for the rerun; the local upload state is what carries the finished upload.
  const r = await run(s, fakeGithub())
  assert.equal(r.report.reused, 1)
  assert.equal(r.report.uploads, 2)
})

test('a rerun after success reuses every verified upload', async () => {
  const s = setup()
  const gh = fakeGithub()
  await run(s, gh)
  const before = gh.calls.filter(c => c[0] === 'upload').length
  const r = await run(s, gh)
  assert.equal(r.exitCode, 0, JSON.stringify(r.report))
  assert.equal(r.report.region, 'replace')
  assert.deepEqual(r.report.groups, [{ id: 'inbox-empty', kind: 'changed', change: 'replace' }, { id: 'drag', kind: 'motion', change: 'replace' }])
  assert.equal(r.report.reused, 3)
  assert.equal(gh.calls.filter(c => c[0] === 'upload').length, before)
})

test('an asset that stays missing for an anonymous reader fails read-back and is uploaded again next time', async () => {
  const s = setup()
  let bad
  const gh = fakeGithub({ missing: id => id === bad })
  const orig = gh.uploadAsset
  gh.uploadAsset = async a => { const r = await orig(a); if (!bad) bad = r.url.split('/').pop(); return r }
  const r = await run(s, gh)
  assert.equal(r.report.status, 'failed')
  assert.equal(r.report.stage, 'read-back')
  assert.deepEqual(r.report.problems.map(p => [p.group, p.role]), [['inbox-empty', 'before']])
  assert.match(r.report.next, /Do not request review/)
  const state = JSON.parse(readFileSync(s.statePath, 'utf8'))
  assert.equal(Object.values(state.assets).filter(a => a.status === 'failed').length, 1)
  const n = gh.calls.filter(c => c[0] === 'upload').length
  const again = await run(s, gh)
  assert.equal(gh.calls.filter(c => c[0] === 'upload').length, n + 1)
  assert.equal(again.report.reused, 2)
})

test('a delayed 404 recovers within the retry window', async () => {
  let misses = 2
  const f = async url => url.includes('github.com/user-attachments') && misses-- > 0
    ? new Response('', { status: 404 })
    : url.includes('github.com/') ? new Response(null, { status: 302, headers: { location: 'https://' + MEDIA_HOST + '/1/x.png' } })
    : new Response(PNG(1), { status: 200, headers: { 'content-type': 'image/png' } })
  const slept = []
  const r = await probeWithRetry({ assetId: '00000000-0000-4000-8000-000000000001', media: 'image', sha256: sha(PNG(1)) }, { fetch: f, sleep: async ms => slept.push(ms) })
  assert.equal(r, 'ok')
  assert.equal(slept.length, 2)
})

test('the default retry window covers the 20 s delay seen in the sandbox', async () => {
  const { PROBE_DELAYS } = await import('./pr-visuals-publish.mjs')
  assert.ok(PROBE_DELAYS.reduce((a, b) => a + b, 0) >= 45000)
  assert.ok(PROBE_DELAYS.reduce((a, b) => a + b, 0) <= 90000)
})

for (const [name, opts, pattern] of [
  ['a redirect to another host', { redirectHost: 'evil.example' }, /host that is not allowed/],
  ['a non-media response', { serveType: 'text/html' }, /not image content/],
  ['content that differs from the local file', { serveBytes: PNG(99) }, /differs/],
]) {
  test('read-back rejects ' + name, async () => {
    const s = setup()
    const r = await run(s, fakeGithub(opts))
    assert.equal(r.report.stage, 'read-back')
    assert.ok(r.report.problems.some(p => pattern.test(p.problem)), JSON.stringify(r.report.problems))
  })
}

test('an asset GitHub did not render fails read-back', async () => {
  const s = setup()
  const gh = fakeGithub()
  const orig = gh.uploadAsset
  let first
  gh.uploadAsset = async a => { const r = await orig(a); first ??= r.url.split('/').pop(); return r }
  const ghUnrendered = { ...gh, readPullFull: async () => { const x = await gh.readPullFull(); x.bodyHtml = x.bodyHtml.replace(new RegExp('<img[^>]*' + first + '[^>]*>'), ''); return x } }
  const r = await run(s, ghUnrendered)
  assert.ok(r.report.problems.some(p => /did not render/.test(p.problem)))
})

test('one failing asset used by several groups marks every group', async () => {
  const s = setup()
  const manifest = JSON.parse(readFileSync(s.manifestPath, 'utf8'))
  manifest.groups.push({ id: 'second', kind: 'added', caption: cap, files: { after: 'after.png' } })
  writeFileSync(s.manifestPath, JSON.stringify(manifest))
  const gh = fakeGithub({ missing: id => gh.store.get(id)?.bytes.equals(PNG(2)) })
  const r = await run(s, gh)
  assert.deepEqual(r.report.problems.map(p => p.group + '/' + p.role).sort(), ['inbox-empty/after', 'second/after'])
  assert.equal(gh.calls.filter(c => c[0] === 'upload').length, 3)
})

test('renderedMedia counts only private-user-images sources of the recorded shape', () => {
  const id = '78637fdc-e692-43f7-af1e-b24fae67795c'
  const html = [
    '<img src="https://' + RENDER_HOST + '/4317474/768265168-' + id + '.png?jwt=x" alt="after">',
    '<img src="https://camo.example/' + id + '.png">',
    '<img src="http://' + RENDER_HOST + '/1/2-00000000-0000-4000-8000-000000000009.png">',
    '<video src="https://' + RENDER_HOST + '/4317474/768265177-aadcfbbc-0797-4caa-ac77-c16a729a3b99.mp4?jwt=y" controls>',
  ].join('\n')
  const m = renderedMedia(html)
  assert.deepEqual([...m.keys()], [id, 'aadcfbbc-0797-4caa-ac77-c16a729a3b99'])
  assert.deepEqual([...m.get(id)], ['img'])
})

test('upload request and response follow the recorded endpoint', () => {
  assert.equal(uploadUrl({ name: 'a.png', contentType: 'image/png', repositoryId: UPSTREAM_ID }), 'https://uploads.github.com/user-attachments/assets?name=a.png&content_type=image%2Fpng&repository_id=1520077843')
  assert.throws(() => uploadUrl({ name: 'a', contentType: 'image/png', repositoryId: 0 }))
  assert.deepEqual(parseUploadResponse({ url: 'https://github.com/user-attachments/assets/d44c0be7-dab1-42fd-b91b-ec14be5cd37a' }), { url: 'https://github.com/user-attachments/assets/d44c0be7-dab1-42fd-b91b-ec14be5cd37a', assetId: 'd44c0be7-dab1-42fd-b91b-ec14be5cd37a' })
  for (const bad of [{}, { url: 'https://evil.example/user-attachments/assets/d44c0be7-dab1-42fd-b91b-ec14be5cd37a' }, { url: 'https://github.com/user-attachments/assets/x' }]) assert.throws(() => parseUploadResponse(bad))
})

test('sanitize drops URL queries, where signatures and tokens live', () => {
  assert.equal(sanitize('GET https://' + MEDIA_HOST + '/1/x.png?X-Amz-Signature=abc failed\nstack'), 'GET https://' + MEDIA_HOST + '/1/x.png?… failed')
})

test('a failed body edit reports and leaves uploads reusable', async () => {
  const s = setup()
  const gh = fakeGithub({ failPatch: true })
  const r = await run(s, gh)
  assert.equal(r.report.stage, 'edit')
  assert.match(r.report.next, /Do not request review/)
  assert.ok(existsSync(s.statePath))
})

test('nothing in the publisher requests review or changes draft state', () => {
  const src = readFileSync(new URL('./pr-visuals-publish.mjs', import.meta.url), 'utf8')
  for (const word of ['requested_reviewers', 'ready_for_review', 'markPullRequestReadyForReview', 'draft', '/labels']) assert.equal(src.includes(word), false, word)
})
test('the real gh-backed dependencies provide everything publish() calls', () => {
  const deps = githubDeps(async () => { throw new Error('no gh in this test') })
  assert.deepEqual(DEPENDENCIES.filter(k => typeof deps[k] !== 'function'), [])
})

test('the fake used by these tests provides the same dependencies', () => {
  const gh = fakeGithub()
  assert.deepEqual(DEPENDENCIES.filter(k => typeof gh[k] !== 'function'), [])
})
test('the gh-backed dependencies send the recorded arguments', async () => {
  const calls = []
  const exec = async (bin, args) => {
    calls.push([bin, ...args])
    if (args.includes('--input')) return { stdout: JSON.stringify({ url: 'https://github.com/user-attachments/assets/d44c0be7-dab1-42fd-b91b-ec14be5cd37a' }) }
    if (args.includes('PATCH')) {
      const file = args[args.indexOf('-F') + 1].slice('body='.length + 1)
      assert.equal(readFileSync(file, 'utf8'), 'new body')
      return { stdout: '' }
    }
    if (args[1] === 'repos/o/r') return { stdout: JSON.stringify({ id: 1, permissions: { push: true } }) }
    return { stdout: JSON.stringify({ state: 'open', head: { sha: head }, body: 'b', body_html: '<p>b</p>' }) }
  }
  const d = githubDeps(exec)
  assert.deepEqual(await d.readRepo('o/r'), { id: 1, push: true })
  assert.deepEqual(await d.readPull('o/r', 7), { state: 'open', headSha: head, body: 'b' })
  assert.deepEqual(await d.readPullFull('o/r', 7), { headSha: head, body: 'b', bodyHtml: '<p>b</p>' })
  await d.uploadAsset({ path: '/abs/a.png', name: 'g-after.png', contentType: 'image/png', repositoryId: 1 })
  await d.patchBody('o/r', 7, 'new body')
  assert.deepEqual(calls.map(c => c.slice(1)), [
    ['api', 'repos/o/r'],
    ['api', 'repos/o/r/pulls/7'],
    ['api', '-H', 'Accept: application/vnd.github.full+json', 'repos/o/r/pulls/7'],
    ['api', '--method', 'POST', '-H', 'Content-Type: image/png', '--input', '/abs/a.png', 'https://uploads.github.com/user-attachments/assets?name=g-after.png&content_type=image%2Fpng&repository_id=1'],
    ['api', '--method', 'PATCH', '--silent', 'repos/o/r/pulls/7', '-F', calls[4][7]],
  ])
  assert.match(calls[4][7], /^body=@.+body\.md$/)
  assert.ok(calls.every(c => c[0] === 'gh'))
})

test('a corrupt state file is ignored, not fatal', async () => {
  const s = setup()
  for (const bad of ['{"assets": null}', '{"assets": []}', 'not json']) {
    mkdirSync(join(s.dir, 'state'), { recursive: true })
    writeFileSync(s.statePath, bad)
    const r = await run(s, fakeGithub())
    assert.equal(r.exitCode, 0, bad + ' ' + JSON.stringify(r.report))
  }
})

test('sanitize keeps the reason gh printed after the command line', () => {
  assert.equal(sanitize('Command failed: gh api repos/nope-x/nope-y\ngh: Not Found (HTTP 404)\n'), 'gh failed: gh: Not Found (HTTP 404)')
  assert.equal(sanitize('upload of g/after failed: Command failed: gh api x\ngh: HTTP 502'), 'upload of g/after failed: gh failed: gh: HTTP 502')
})

test('groups that leave the region are reported as removed', async () => {
  const s = setup()
  const gh = fakeGithub()
  await run(s, gh)
  const manifest = JSON.parse(readFileSync(s.manifestPath, 'utf8'))
  manifest.groups = [manifest.groups[0]]
  writeFileSync(s.manifestPath, JSON.stringify(manifest))
  const r = await run(s, gh)
  assert.deepEqual(r.report.groups, [{ id: 'inbox-empty', kind: 'changed', change: 'replace' }, { id: 'drag', kind: 'motion', change: 'remove' }])
  assert.deepEqual(readRegion(gh.pull.body).groups.map(g => g.id), ['inbox-empty'])
})

test('a failed read-back after the edit reports and keeps the next-step guidance', async () => {
  const s = setup()
  const gh = fakeGithub()
  const r = await run(s, { ...gh, readPullFull: async () => { throw new Error('Command failed: gh api x\ngh: HTTP 502') } })
  assert.equal(r.exitCode, 1)
  assert.equal(r.report.stage, 'read-back')
  assert.match(r.report.message, /HTTP 502/)
  assert.match(r.report.next, /Do not request review/)
})

test('a transient 5xx or 429 is retried; a 4xx other than 404 is not', async () => {
  for (const [status, expected, tries] of [[503, 'ok', 2], [429, 'ok', 2], [400, 'unexpected status 400', 1]]) {
    let n = 0
    const f = async url => {
      if (url.includes('github.com/user-attachments')) { n++; return n === 1 ? new Response('', { status }) : new Response(null, { status: 302, headers: { location: 'https://' + MEDIA_HOST + '/1/x.png' } }) }
      return new Response(PNG(1), { status: 200, headers: { 'content-type': 'image/png' } })
    }
    const r = await probeWithRetry({ assetId: '00000000-0000-4000-8000-000000000001', media: 'image', sha256: sha(PNG(1)) }, { fetch: f, sleep: async () => {}, delays: [1, 1] })
    assert.equal(r, expected, String(status))
    assert.equal(n, tries, String(status))
  }
})

test('a failed re-read before the edit reports without editing', async () => {
  const s = setup()
  const gh = fakeGithub()
  let reads = 0
  const r = await run(s, { ...gh, readPull: async (...a) => { if (++reads === 2) throw new Error('Command failed: gh api x\ngh: HTTP 502'); return gh.readPull(...a) } })
  assert.equal(r.report.stage, 'reread')
  assert.match(r.report.next, /body was not edited/)
  assert.equal(gh.calls.some(c => c[0] === 'patch'), false)
})
