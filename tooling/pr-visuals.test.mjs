import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, symlinkSync, mkdirSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { REGION_START, REGION_END, parseRegion, sectionFingerprint } from './pr-visuals-format.mjs'
import {
  validateManifest, selectTarget, checkPull, caption, renderGroup, renderRegion, planBody, compareBodies,
  groupChanges, verifyBody, renderedMediaIds, probeAsset, probeWithRetry, sanitize, findReusable, stateKey,
  emptyState, sha256, run, UPSTREAM, MAX_BYTES, uploadUrl, parseUploadResponse,
} from './pr-visuals-lib.mjs'

const H = 'a'.repeat(40)
const H2 = 'b'.repeat(40)
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
const png = (tag) => Buffer.concat([PNG, Buffer.from(`png-${tag}`)])
const mp4 = (tag) => Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from(`ftypisom....avc1-${tag}`)])
const jpg = (tag) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from(tag)])

const dirs = []
after(() => { for (const d of dirs) rmSync(d, { recursive: true, force: true }) })

function fixtures(extra = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'pr-visuals-test-'))
  dirs.push(dir)
  const files = { 'before.png': png('b'), 'after.png': png('a'), 'new.jpg': jpg('n'), 'clip.mp4': mp4('m'), ...extra }
  for (const [n, b] of Object.entries(files)) writeFileSync(join(dir, n), b)
  return dir
}

const base = { title: 'Continue reading', state: 'two bookmarks', theme: 'light', width: '932px', change: 'Cards gain a progress bar', publicClearance: true }
const changed = { id: 'continue', kind: 'changed', ...base, files: { before: 'before.png', after: 'after.png' } }
const added = { id: 'calendar', kind: 'added', ...base, title: 'Reading calendar', files: { after: 'new.jpg' } }
const motion = { id: 'drag', kind: 'motion', ...base, title: 'Drag to reorder', change: 'Watch the card follow the pointer.', files: { recording: 'clip.mp4' } }
const manifest = { groups: [changed, added, motion] }

const errorsOf = (m, dir) => validateManifest(m, { manifestDir: dir }).errors.join('\n')

// ---- manifest validation ----

test('a valid manifest yields file facts and no errors', () => {
  const dir = fixtures()
  const v = validateManifest(manifest, { manifestDir: dir })
  assert.deepEqual(v.errors, [])
  assert.equal(v.groups.length, 3)
  assert.equal(v.groups[0].files.before.contentType, 'image/png')
  assert.equal(v.groups[0].files.before.sha256, sha256(png('b')))
  assert.equal(v.groups[1].files.after.contentType, 'image/jpeg')
  assert.equal(v.groups[2].files.recording.contentType, 'video/mp4')
})

test('manifest rejects bad ids, duplicate ids, kinds and unknown keys', () => {
  const dir = fixtures()
  const e = errorsOf({ groups: [{ ...changed, id: 'Bad Id' }, added, { ...added }, { ...added, id: 'x', kind: 'zoom' }, { ...added, id: 'y', extra: 1 }], more: 1 }, dir)
  for (const re of [/id must match/, /duplicate id/, /kind must be one of/, /unknown key "extra"/, /unknown key "more"/]) assert.match(e, re)
  assert.match(errorsOf({ groups: [] }, dir), /non-empty/)
  assert.match(errorsOf([], dir), /JSON object/)
})

test('every kind needs exactly its roles', () => {
  const dir = fixtures()
  assert.match(errorsOf({ groups: [{ ...changed, files: { after: 'after.png' } }] }, dir), /missing before file/)
  assert.match(errorsOf({ groups: [{ ...added, files: { after: 'new.jpg', before: 'before.png' } }] }, dir), /role "before" does not belong/)
  assert.match(errorsOf({ groups: [{ ...motion, files: { after: 'after.png' } }] }, dir), /missing recording/)
  assert.match(errorsOf({ groups: [{ ...changed, id: 'r', kind: 'removed', files: { before: 'before.png' } }] }, dir), /^$/)
})

test('public clearance must be exactly true', () => {
  const dir = fixtures()
  for (const v of [undefined, false, 'true', 1]) assert.match(errorsOf({ groups: [{ ...changed, publicClearance: v }] }, dir), /publicClearance must be true/)
})

test('caption fields are required and may not carry markup', () => {
  const dir = fixtures()
  assert.match(errorsOf({ groups: [{ ...changed, theme: '' }] }, dir), /theme must be a non-empty string/)
  for (const bad of ['a <img src=x>', 'a | b', 'line\nbreak', '[link](x)', '**bold**', 'a --> b', '`code`'])
    assert.match(errorsOf({ groups: [{ ...changed, change: bad }] }, dir), /contains a line break/, bad)
  assert.match(errorsOf({ groups: [{ ...changed, title: 'x'.repeat(101) }] }, dir), /longer than/)
  assert.match(errorsOf({ groups: [{ ...added, beforeSource: 'v1.2' }] }, dir), /beforeSource applies only/)
  assert.equal(validateManifest({ groups: [{ ...changed, width: 390 }] }, { manifestDir: dir }).groups[0].width, '390px')
})

test('unsafe paths are refused: absolute, traversal, symlinks, directories', () => {
  const dir = fixtures()
  mkdirSync(join(dir, 'sub'))
  symlinkSync(join(dir, 'after.png'), join(dir, 'link.png'))
  const outside = fixtures()
  symlinkSync(outside, join(dir, 'out'))
  const cases = [[join(dir, 'after.png'), /relative/], ['../x.png', /\.\./], ['sub/../after.png', /\.\./], ['link.png', /symbolic/], ['out/after.png', /symbolic link/], ['sub', /regular file/], ['nope.png', /does not exist/], ['', /non-empty/]]
  for (const [p, re] of cases) assert.match(errorsOf({ groups: [{ ...added, files: { after: p } }] }, dir), re, p)
})

test('file types, roles, sizes and content are checked', () => {
  const big = Buffer.concat([PNG, Buffer.alloc(MAX_BYTES)])
  const dir = fixtures({ 'a.gif': png('g'), 'fake.png': Buffer.from('not a png'), 'empty.png': Buffer.alloc(0), 'big.png': big, 'vp9.mp4': Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypisomvp09')]) })
  const one = (f, g = added) => errorsOf({ groups: [{ ...g, files: f }] }, dir)
  assert.match(one({ after: 'a.gif' }), /unsupported file type/)
  assert.match(one({ after: 'clip.mp4' }), /must be a \.png or \.jpg/)
  assert.match(one({ recording: 'after.png' }, motion), /must be an \.mp4/)
  assert.match(one({ after: 'fake.png' }), /content is not image\/png/)
  assert.match(one({ after: 'empty.png' }), /empty file/)
  assert.match(one({ after: 'big.png' }), /larger than/)
  assert.match(one({ recording: 'vp9.mp4' }, motion), /H\.264/)
})

test('a pair whose two images are byte-identical is refused', () => {
  const dir = fixtures({ 'same.png': png('b') })
  assert.match(errorsOf({ groups: [{ ...changed, files: { before: 'before.png', after: 'same.png' } }] }, dir), /byte-identical/)
})

test('more than three groups is a warning, not an error', () => {
  const dir = fixtures()
  const g = (id) => ({ ...added, id })
  const v = validateManifest({ groups: [g('a'), g('b'), g('c'), g('d')] }, { manifestDir: dir })
  assert.deepEqual(v.errors, [])
  assert.match(v.warnings.join(), /stated reason/)
})

// ---- target selection ----

const upstream = { fullName: UPSTREAM, id: 100, visibility: 'public', isFork: false, viewerPermission: 'READ' }
const fork = { fullName: 'alice/slax-reader', id: 200, visibility: 'public', isFork: true, parentFullName: UPSTREAM, viewerPermission: 'ADMIN' }

test('upstream writers upload to upstream, whatever the head', () => {
  for (const p of ['ADMIN', 'MAINTAIN', 'WRITE']) {
    assert.deepEqual(selectTarget({ upstream: { ...upstream, viewerPermission: p }, head: fork }), { transport: 'upstream', repositoryId: 100, repo: UPSTREAM })
  }
})

test('a non-writer uses the writable public fork', () => {
  for (const p of ['ADMIN', 'MAINTAIN', 'WRITE']) {
    assert.deepEqual(selectTarget({ upstream, head: { ...fork, viewerPermission: p } }), { transport: 'fork', repositoryId: 200, repo: fork.fullName })
  }
})

test('no target without push rights, and the reason is named', () => {
  const cases = [
    [{ ...fork, viewerPermission: 'READ' }, /cannot push to alice/],
    [{ ...fork, viewerPermission: 'TRIAGE' }, /cannot push to alice/],
    [{ ...fork, visibility: 'private' }, /not public/],
    [{ ...fork, isFork: false }, /not a fork/],
    [{ ...fork, parentFullName: 'x/y' }, /not a fork/],
    [upstream, /head branch is on the upstream/],
    [undefined, /head repository could not be read/],
  ]
  for (const [head, re] of cases) {
    const r = selectTarget({ upstream, head })
    assert.equal(r.transport, undefined)
    assert.match(r.blocker, re)
    assert.match(r.blocker, /do not widen access/)
  }
  assert.match(selectTarget({ upstream: undefined, head: fork }).blocker, /gh auth status/)
  assert.match(selectTarget({ upstream: { ...upstream, viewerPermission: null }, head: { ...fork, viewerPermission: null } }).blocker, /no access/)
})

test('only an open draft on upstream is accepted unless --allow-ready', () => {
  const pull = { number: 7, baseRepo: UPSTREAM, state: 'open', draft: true, headSha: H }
  assert.deepEqual(checkPull(pull), [])
  assert.match(checkPull({ ...pull, draft: false }).join(), /not a draft/)
  assert.deepEqual(checkPull({ ...pull, draft: false }, { allowReady: true }), [])
  assert.match(checkPull({ ...pull, state: 'closed' }, { allowReady: true }).join(), /closed/)
  assert.match(checkPull({ ...pull, baseRepo: 'x/y' }).join(), /not on/)
})

// ---- rendering ----

const U = (n) => `https://github.com/user-attachments/assets/${String(n).repeat(8)}-0000-4000-8000-${String(n).repeat(12)}`

test('captions name the surface, state, theme, width, change and before source', () => {
  assert.equal(caption(base), '**Continue reading** two bookmarks, light, 932px. Cards gain a progress bar.')
  assert.equal(caption({ ...base, change: 'Done!', beforeSource: 'v1.4.0 build.' }), '**Continue reading** two bookmarks, light, 932px. Done! Before from v1.4.0 build.')
})

test('each kind renders its own layout after its marker', () => {
  const c = renderGroup(changed && { ...changed, ...base }, { before: U(1), after: U(2) }, H)
  assert.match(c, /^\*\*Continue reading\*\*.*\n\n<!-- pr-visuals:group id=continue kind=changed head=a{40} before=1{8}-[^ ]+ after=2{8}-[^ ]+ -->\n\n\| Before \| After \|\n\| --- \| --- \|\n\| !\[Continue reading before\]\(https:[^)]+\) \| !\[Continue reading after\]/)
  assert.match(renderGroup({ ...added }, { after: U(3) }, H), new RegExp(`kind=added[^\\n]*-->\\n\\n!\\[Reading calendar after\\]\\(${U(3)}\\)$`))
  assert.match(renderGroup({ ...changed, kind: 'removed' }, { before: U(4) }, H), /!\[Continue reading before\]\([^)]+\)$/)
  const m = renderGroup({ ...motion }, { recording: U(5) }, H)
  assert.ok(m.endsWith(`-->\n\n${U(5)}`), 'recording URL stands alone on its last line')
})

const tmpl = (section) => `## Change summary\n\nWhy.\n\n## Key visuals\n\n${section}\n\n## OpenSpec change\n\nOpenSpec: deliver-pr-visual-evidence\n\n## Test plan\n\nRan things.\n`
const groups3 = [{ ...changed }, { ...added }, { ...motion }]
const media3 = { continue: { before: U(1), after: U(2) }, calendar: { after: U(3) }, drag: { recording: U(5) } }

test('the region is inserted into the section and parses back to the same groups', () => {
  const region = renderRegion(groups3, media3, H)
  const body = tmpl('<!-- template guidance -->')
  const p = planBody(body, region)
  assert.deepEqual(p.blockers, [])
  assert.ok(p.newBody.includes('<!-- template guidance -->'))
  assert.ok(p.newBody.startsWith('## Change summary\n\nWhy.'))
  assert.ok(p.newBody.endsWith('## Test plan\n\nRan things.\n'))
  const parsed = parseRegion(p.newBody)
  assert.deepEqual(parsed.errors, [])
  assert.deepEqual(parsed.groups.map((g) => [g.id, g.kind, g.head]), [['continue', 'changed', H], ['calendar', 'added', H], ['drag', 'motion', H]])
})

test('replacing the region keeps unrelated edits, including inside the section', () => {
  const old = renderRegion([{ ...added }], { calendar: { after: U(7) } }, H)
  const body = tmpl(`Author note above.\n\n${old}\n\nAuthor note below.`).replace('Why.', 'Why, edited by a reviewer.')
  const p = planBody(body, renderRegion(groups3, media3, H2))
  assert.deepEqual(p.blockers, [])
  for (const s of ['Author note above.', 'Author note below.', 'Why, edited by a reviewer.', 'Ran things.']) assert.ok(p.newBody.includes(s), s)
  assert.ok(!p.newBody.includes(U(7)), 'the stale group is gone')
  assert.equal(p.newBody.split(REGION_START).length, 2)
})

test('a new head refreshes changed groups and reports what changed', () => {
  const oldMedia = { continue: { before: U(1), after: U(2) }, calendar: { after: U(3) }, gone: { after: U(6) } }
  const oldGroups = [{ ...changed }, { ...added }, { ...added, id: 'gone' }]
  const existing = parseRegion(tmpl(renderRegion(oldGroups, oldMedia, H))).groups
  assert.deepEqual(groupChanges(existing, groups3, media3, H), {
    groups: [{ id: 'continue', change: 'unchanged' }, { id: 'calendar', change: 'unchanged' }, { id: 'drag', change: 'added' }], dropped: ['gone'],
  })
  const moved = groupChanges(existing, groups3, media3, H2)
  assert.deepEqual(moved.groups.map((g) => g.change), ['replaced', 'replaced', 'added'])
  const newPic = groupChanges(existing, groups3, { ...media3, continue: { before: U(1), after: U(8) } }, H)
  assert.equal(newPic.groups[0].change, 'replaced')
})

test('ambiguous or unusable bodies are refused', () => {
  const region = renderRegion([{ ...added }], { calendar: { after: U(3) } }, H)
  assert.match(planBody('## Change summary\n', region).blockers.join(), /no "## Key visuals"/)
  assert.match(planBody(tmpl(REGION_START), region).blockers.join(), /ambiguous/)
  assert.match(planBody(tmpl(`${region}\n${region}`), region).blockers.join(), /ambiguous/)
  assert.match(planBody(tmpl(`${REGION_START}\n<!-- pr-visuals:group id=x -->\n${REGION_END}`), region).blockers.join(), /ambiguous/)
  assert.match(planBody(tmpl('n/a — API-only change with no visible surface'), region).blockers.join(), /n\/a/)
})

test('body comparison separates outside edits from region-only edits', () => {
  const a = tmpl(renderRegion([{ ...added }], { calendar: { after: U(3) } }, H))
  assert.equal(compareBodies(a, a), 'none')
  assert.equal(compareBodies(a, a.replace(U(3), U(4))), 'region')
  assert.equal(compareBodies(a, a.replace('Ran things.', 'Ran more.')), 'outside')
  assert.equal(compareBodies(a, a.replace('\n', '\r\n')), 'none')
})

// ---- read-back ----

const img = (id, host = 'private-user-images.githubusercontent.com') => `<a href="https://${host}/1/2-${id}.png?jwt=SECRET&amp;x=1"><img src="https://${host}/1/2-${id}.png?jwt=SECRET&amp;x=1" alt="x"></a>`
const vid = (id) => `<video src="https://private-user-images.githubusercontent.com/1/2-${id}.mp4?jwt=S" data-canonical-src="https://private-user-images.githubusercontent.com/1/2-${id}.mp4?jwt=S" controls></video>`
const idOf = (u) => u.split('/').pop()

test('rendered media ids come only from img/video elements on GitHub hosts', () => {
  const html = `${img(idOf(U(1)))}${vid(idOf(U(5)))}<p>${idOf(U(2))}</p><a href="${U(3)}">x</a>${img(idOf(U(4)), 'evil.example')}<!-- ${idOf(U(6))} --><code>&lt;img src="${U(7)}"&gt;</code>`
  const r = renderedMediaIds(html)
  assert.deepEqual([...r.images], [idOf(U(1))])
  assert.deepEqual([...r.videos], [idOf(U(5))])
})

function published(mediaMap = media3, head = H) {
  const body = planBody(tmpl(''), renderRegion(groups3, mediaMap, head)).newBody
  const expected = groups3.map((g) => ({ id: g.id, kind: g.kind, head, media: mediaMap[g.id] }))
  return { body, expected }
}
const htmlFor = (m) => img(idOf(m.continue.before)) + img(idOf(m.continue.after)) + img(idOf(m.calendar.after)) + vid(idOf(m.drag.recording))

test('read-back passes when every group is in the Markdown and rendered', () => {
  const { body, expected } = published()
  const r = verifyBody({ body, bodyHtml: htmlFor(media3), expected })
  assert.deepEqual(r.map((g) => [g.id, g.raw, g.rendered, g.problems]), [['continue', true, true, []], ['calendar', true, true, []], ['drag', true, true, []]])
})

test('read-back names broken, missing and rewritten groups', () => {
  const { body, expected } = published()
  const r = verifyBody({ body, bodyHtml: img(idOf(U(1))) + img(idOf(U(3))), expected })
  assert.deepEqual(r.map((g) => g.rendered), [false, true, false])
  assert.match(r[0].problems.join(), /after is not rendered as an image/)
  assert.match(r[2].problems.join(), /recording is not rendered as a video/)
  // A recording that GitHub rendered as a plain link does not count.
  const asLink = verifyBody({ body, bodyHtml: htmlFor(media3).replace(/<video[^>]*><\/video>/, `<a href="${U(5)}">${U(5)}</a>`), expected })
  assert.equal(asLink[2].rendered, false)
  // Someone rewrote a URL in the Markdown after publishing.
  const rewritten = verifyBody({ body: body.replace(`(${U(2)})`, '(https://evil.example/x.png)'), bodyHtml: htmlFor(media3), expected })
  assert.equal(rewritten[0].raw, false)
  assert.match(rewritten[0].problems.join(), /after URL is not in the Markdown/)
  // The region vanished.
  const gone = verifyBody({ body: tmpl(''), bodyHtml: '', expected })
  assert.ok(gone.every((g) => !g.raw && /managed region is missing/.test(g.problems.join())))
  // A stale head in the marker.
  const stale = verifyBody({ body: published(media3, H2).body, bodyHtml: htmlFor(media3), expected })
  assert.match(stale[0].problems.join(), /marker does not match/)
})

// ---- anonymous probe ----

const S3 = 'https://github-production-user-asset-6210df.s3.amazonaws.com/1/2-x.png?X-Amz-Signature=SECRET'
function hops(...responses) {
  const seen = []
  return { seen, fetchHop: async (url) => { seen.push(url); return responses.shift() } }
}

test('probe follows one reviewed redirect and accepts matching media', async () => {
  const f = hops({ code: 302, location: S3 }, { code: 200, contentType: 'image/png', size: 10, sha256: 'abc' })
  const r = await probeAsset({ url: U(1), media: 'image', fileSha: 'abc' }, f)
  assert.deepEqual(r, { status: 'ok', code: 200, contentType: 'image/png', host: 'github-production-user-asset-6210df.s3.amazonaws.com', retryable: false })
  assert.equal(f.seen.length, 2)
})

test('probe refuses unsafe destinations without fetching them', async () => {
  for (const location of ['https://evil.example/x.png', 'http://github-production-user-asset-6210df.s3.amazonaws.com/x', 'file:///etc/passwd', 'https://github.com/login']) {
    const f = hops({ code: 302, location })
    const r = await probeAsset({ url: U(1), media: 'image' }, f)
    assert.equal(r.status, 'unsafe-destination', location)
    assert.equal(f.seen.length, 1)
  }
  const f = hops()
  assert.equal((await probeAsset({ url: 'https://evil.example/a.png', media: 'image' }, f)).status, 'unsafe-destination')
  assert.equal(f.seen.length, 0)
})

test('probe classifies non-media, wrong media, mismatched bytes, missing and redirect loops', async () => {
  const p = (media, ...rs) => probeAsset({ url: U(1), media, fileSha: 'abc' }, hops(...rs))
  assert.equal((await p('image', { code: 200, contentType: 'text/html; charset=utf-8', size: 5, sha256: 'abc' })).status, 'non-media')
  assert.equal((await p('video', { code: 200, contentType: 'image/png', size: 5, sha256: 'abc' })).status, 'non-media')
  assert.equal((await p('image', { code: 200, contentType: 'image/png', size: 0, sha256: 'abc' })).status, 'empty')
  assert.equal((await p('image', { code: 200, contentType: 'image/png', size: 5, sha256: 'zzz' })).status, 'content-mismatch')
  assert.equal((await p('image', { code: 404 })).status, 'missing')
  assert.equal((await p('image', { code: 418 })).status, 'unexpected-status')
  assert.equal((await p('image', { error: true, curlExit: 63 })).status, 'too-large')
  const loop = Array.from({ length: 10 }, () => ({ code: 302, location: S3 }))
  assert.equal((await p('image', ...loop)).status, 'too-many-redirects')
})

test('only temporary failures are retried, a bounded number of times', async () => {
  const sleeps = []
  const sleep = async (ms) => { sleeps.push(ms) }
  const t = hops({ code: 503 }, { error: true }, { code: 502 })
  assert.equal((await probeWithRetry({ url: U(1), media: 'image' }, { ...t, sleep })).status, 'temporary')
  assert.equal(t.seen.length, 3)
  assert.deepEqual(sleeps, [2000, 5000])
  const ok = hops({ code: 429 }, { code: 200, contentType: 'image/png', size: 1, sha256: 'a' })
  assert.equal((await probeWithRetry({ url: U(1), media: 'image', fileSha: 'a' }, { ...ok, sleep })).status, 'ok')
  const miss = hops({ code: 404 })
  assert.equal((await probeWithRetry({ url: U(1), media: 'image' }, { ...miss, sleep })).status, 'missing')
  assert.equal(miss.seen.length, 1)
})

test('diagnostics drop signed query strings and token-shaped strings', () => {
  const s = sanitize(`failed ${S3} with ghp_abcdefghijklmnopqrstuvwxyz0123 and github_pat_11AAAAAAA_bbbbbbbbbb`)
  assert.ok(!s.includes('SECRET') && !s.includes('ghp_') && !s.includes('github_pat_'))
  assert.match(s, /amazonaws\.com\/1\/2-x\.png\?…/)
})

// ---- state reuse ----

test('state reuses an upload only for the same head, repository and file', () => {
  const s = emptyState(7)
  s.assets[stateKey({ head: H, repositoryId: 200, fileSha: 'f1' })] = { url: U(1), repositoryId: 200, head: H, fileSha: 'f1' }
  assert.equal(findReusable(s, { head: H, repositoryId: 200, fileSha: 'f1' }).url, U(1))
  assert.equal(findReusable(s, { head: H2, repositoryId: 200, fileSha: 'f1' }), undefined)
  assert.equal(findReusable(s, { head: H, repositoryId: 100, fileSha: 'f1' }), undefined)
  assert.equal(findReusable(s, { head: H, repositoryId: 200, fileSha: 'f2' }), undefined)
  assert.equal(findReusable(s, { head: H2, repositoryId: 200, fileSha: 'f1', reuseUnchanged: true }).url, U(1))
  assert.equal(findReusable(s, { head: H2, repositoryId: 100, fileSha: 'f1', reuseUnchanged: true }), undefined)
})

// ---- end to end with fakes ----

function world({ perm = 'READ', head = fork, draft = true, body = tmpl('<!-- guide -->'), failUploadAt = -1 } = {}) {
  const calls = { uploads: [], patches: [], reads: 0 }
  const store = new Map()
  let n = 0
  const w = {
    calls, store,
    pull: { number: 7, state: 'open', draft, baseRepo: UPSTREAM, headSha: H, headRepo: head?.fullName, body, htmlUrl: 'https://github.com/slax-lab/slax-reader/pull/7' },
    edits: [], // functions applied to the PR between reads
    failUploadAt,
    bytes: new Map(),
  }
  w.github = {
    async readPull() { calls.reads++; const e = w.edits.shift(); if (e) e(w.pull); return { ...w.pull } },
    async readRepo(name) { if (name === UPSTREAM) return { ...upstream, viewerPermission: perm }; if (head && name === head.fullName) return head; throw new Error('not found') },
    async readPullFull() { return { ...w.pull, bodyHtml: w.html ? w.html(w.pull.body) : renderAll(w.pull.body) } },
    async uploadAsset(a) {
      if (calls.uploads.length === w.failUploadAt) { w.failUploadAt = -1; throw new Error('HTTP 502 from https://uploads.github.com/x?token=SECRET') }
      calls.uploads.push(a)
      n++
      const id = `${String(n).padStart(8, '0')}-0000-4000-8000-000000000000`
      w.bytes.set(id, sha256(readFileSync(a.path)))
      return { url: `https://github.com/user-attachments/assets/${id}` }
    },
    async patchBody(pr, b) { calls.patches.push(b); w.pull.body = b },
  }
  w.state = { async load(pr) { return store.has(pr) ? structuredClone(store.get(pr)) : undefined }, async save(pr, s) { store.set(pr, structuredClone(s)) } }
  // Fake GitHub rendering: every attachment URL in an image becomes <img>, a bare line becomes <video>.
  const renderAll = (b) => {
    let html = ''
    for (const m of b.matchAll(/!\[[^\]]*\]\((https:\/\/github\.com\/user-attachments\/assets\/([0-9a-f-]{36}))\)/g)) html += img(m[2])
    for (const m of b.matchAll(/^https:\/\/github\.com\/user-attachments\/assets\/([0-9a-f-]{36})$/gm)) html += vid(m[1])
    return html
  }
  w.fetchHop = async (url) => {
    if (url.startsWith('https://github.com/user-attachments/assets/')) return { code: 302, location: `${S3.split('?')[0]}?id=${url.split('/').pop()}` }
    const id = new URL(url).searchParams.get('id')
    if (w.brokenAsset === id) return { code: 404 }
    const type = calls.uploads.find((u, i) => `${String(i + 1).padStart(8, '0')}-0000-4000-8000-000000000000` === id)?.contentType
    return { code: 200, contentType: type, size: 10, sha256: w.bytes.get(id) }
  }
  w.run = (opts = {}) => run({ pr: 7, manifest, manifestDir: w.dir, ...opts }, { github: w.github, state: w.state, fetchHop: w.fetchHop, sleep: async () => {}, now: () => 'T' })
  w.dir = fixtures()
  return w
}

test('preview reads but never writes, and shows the section and plan', async () => {
  const w = world()
  const r = await w.run()
  assert.equal(r.exitCode, 0)
  assert.equal(r.result.mode, 'preview')
  assert.deepEqual(r.result.target, { transport: 'fork', repo: fork.fullName })
  assert.equal(r.result.files.length, 4)
  assert.ok(r.result.files.every((f) => f.action === 'upload'))
  assert.ok(r.section.startsWith(REGION_START) && r.section.endsWith(REGION_END))
  assert.equal(w.calls.uploads.length, 0)
  assert.equal(w.calls.patches.length, 0)
  assert.equal(w.store.size, 0)
})

test('invalid, unsafe or duplicate input causes zero writes, even with --publish', async () => {
  const bad = [
    { groups: [{ ...changed, publicClearance: false }] },
    { groups: [{ ...changed, files: { before: 'before.png', after: '../etc/x.png' } }] },
    { groups: [changed, changed] },
    { groups: [{ ...changed, files: { before: 'before.png', after: 'before.png' } }] },
    { groups: [changed, { ...added, files: { after: 'missing.png' } }] },
  ]
  for (const m of bad) {
    const w = world()
    const r = await w.run({ manifest: m, publish: true })
    assert.equal(r.exitCode, 2)
    assert.equal(r.result.stage, 'manifest')
    assert.equal(r.result.writes, 0)
    assert.equal(w.calls.uploads.length + w.calls.patches.length + w.calls.reads, 0)
  }
})

test('blockers stop before any upload: no target, not a draft, head moved, bad body', async () => {
  const cases = [
    [world({ head: { ...fork, viewerPermission: 'READ' } }), {}, /no upload target/],
    [world({ draft: false }), {}, /not a draft/],
    [world(), { expectedHead: H2 }, /not the expected/],
    [world({ body: '## Change summary\n' }), {}, /no "## Key visuals"/],
    [world({ head: null }), {}, /head repository could not be read/],
  ]
  for (const [w, opts, re] of cases) {
    const r = await w.run({ ...opts, publish: true })
    assert.equal(r.exitCode, 2)
    assert.match(r.result.problems.join('\n'), re)
    assert.equal(w.calls.uploads.length + w.calls.patches.length, 0)
  }
})

test('read failures through gh are blockers with an auth hint', async () => {
  const w = world()
  w.github.readPull = async () => { throw new Error('HTTP 401') }
  const r = await w.run({ publish: true })
  assert.equal(r.exitCode, 2)
  assert.match(r.result.problems.join(), /gh auth status/)
})

test('fork publish uploads with the fork id, patches once and verifies', async () => {
  const w = world()
  const r = await w.run({ publish: true })
  assert.equal(r.exitCode, 0, JSON.stringify(r.result))
  assert.equal(r.result.status, 'verified')
  assert.deepEqual(w.calls.uploads.map((u) => [u.repositoryId, u.name, u.contentType]), [
    [200, 'continue-before.png', 'image/png'], [200, 'continue-after.png', 'image/png'], [200, 'calendar-after.jpg', 'image/jpeg'], [200, 'drag-recording.mp4', 'video/mp4'],
  ])
  assert.equal(w.calls.patches.length, 1)
  assert.ok(w.pull.body.includes('<!-- guide -->'))
  assert.deepEqual(parseRegion(w.pull.body).groups.map((g) => g.id), ['continue', 'calendar', 'drag'])
  assert.ok(r.result.groups.every((g) => g.ok && g.media.every((m) => m.status === 'ok')))
  assert.ok(!JSON.stringify(r.result).includes('Signature'))
})

test('an upstream writer uploads with the upstream id', async () => {
  const w = world({ perm: 'WRITE', head: upstream })
  const r = await w.run({ publish: true })
  assert.equal(r.exitCode, 0)
  assert.deepEqual(r.result.target, { transport: 'upstream', repo: UPSTREAM })
  assert.ok(w.calls.uploads.every((u) => u.repositoryId === 100))
})

test('--allow-ready publishes to a ready PR and still only patches the body', async () => {
  const w = world({ draft: false })
  const r = await w.run({ publish: true, allowReady: true })
  assert.equal(r.exitCode, 0)
  assert.deepEqual(Object.keys(w.github).sort(), ['patchBody', 'readPull', 'readPullFull', 'readRepo', 'uploadAsset'])
})

test('a failed upload leaves the body alone; the rerun reuses finished uploads', async () => {
  const w = world({ failUploadAt: 2 })
  const r1 = await w.run({ publish: true })
  assert.equal(r1.exitCode, 1)
  assert.equal(r1.result.stage, 'upload')
  assert.equal(r1.result.group, 'calendar')
  assert.ok(!r1.result.message.includes('SECRET'))
  assert.equal(w.calls.patches.length, 0)
  assert.equal(w.calls.uploads.length, 2)
  const preview = await w.run()
  assert.deepEqual(preview.result.files.map((f) => f.action), ['reuse', 'reuse', 'upload', 'upload'])
  const r2 = await w.run({ publish: true })
  assert.equal(r2.exitCode, 0)
  assert.equal(w.calls.uploads.length, 4, 'only the two missing files were uploaded')
  assert.equal(r2.result.uploads, 2)
})

test('a rerun after success uploads nothing and does not re-patch an identical body', async () => {
  const w = world()
  await w.run({ publish: true })
  const r = await w.run({ publish: true })
  assert.equal(r.exitCode, 0)
  assert.equal(r.result.uploads, 0)
  assert.equal(r.result.patched, false)
  assert.equal(w.calls.uploads.length, 4)
  assert.equal(w.calls.patches.length, 1)
})

test('a new head re-uploads unless --reuse-unchanged, and replaces the groups', async () => {
  const w = world()
  await w.run({ publish: true })
  w.pull.headSha = H2
  const re = await w.run({ publish: true, reuseUnchanged: true })
  assert.equal(re.exitCode, 0)
  assert.equal(re.result.uploads, 0)
  assert.ok(parseRegion(w.pull.body).groups.every((g) => g.head === H2))
  w.pull.headSha = 'c'.repeat(40)
  const fresh = await w.run({ publish: true })
  assert.equal(fresh.result.uploads, 4)
  assert.equal(w.pull.body.split(REGION_START).length, 2, 'one region, no appended copy')
})

test('an edit outside the region between reads stops without overwriting it', async () => {
  const w = world()
  w.edits.push(() => {}, (p) => { p.body = p.body.replace('Ran things.', 'Reviewer edit.') })
  const r = await w.run({ publish: true })
  assert.equal(r.exitCode, 1)
  assert.equal(r.result.stage, 'concurrency')
  assert.match(r.result.problems.join(), /outside the Key visuals region/)
  assert.equal(w.calls.patches.length, 0)
  assert.ok(w.pull.body.includes('Reviewer edit.'))
  // The rerun merges with the edit and reuses all four uploads.
  const r2 = await w.run({ publish: true })
  assert.equal(r2.exitCode, 0)
  assert.equal(r2.result.uploads, 0)
  assert.ok(w.pull.body.includes('Reviewer edit.'))
})

test('a head move or ready flip between reads stops the write', async () => {
  const w = world()
  w.edits.push(() => {}, (p) => { p.headSha = H2 })
  const r = await w.run({ publish: true })
  assert.match(r.result.problems.join(), /head moved/)
  assert.equal(w.calls.patches.length, 0)
  const w2 = world()
  w2.edits.push(() => {}, (p) => { p.draft = false })
  assert.match((await w2.run({ publish: true })).result.problems.join(), /not a draft/)
  assert.equal(w2.calls.patches.length, 0)
})

test('an unknown PATCH result is reported, and the rerun reconciles without duplicates', async () => {
  const w = world()
  const patch = w.github.patchBody
  w.github.patchBody = async (pr, b) => { await patch(pr, b); throw new Error('timeout') }
  const r = await w.run({ publish: true })
  assert.equal(r.exitCode, 1)
  assert.equal(r.result.stage, 'patch')
  assert.match(r.result.next, /unknown/)
  w.github.patchBody = patch
  const r2 = await w.run({ publish: true })
  assert.equal(r2.exitCode, 0)
  assert.equal(r2.result.uploads, 0)
  assert.equal(r2.result.patched, false, 'the body already held the region')
})

test('rendering or loading failures report the missing groups and exit 1', async () => {
  const w = world()
  w.html = (b) => '' // GitHub rendered nothing
  const r = await w.run({ publish: true })
  assert.equal(r.exitCode, 1)
  assert.equal(r.result.status, 'unverified')
  assert.deepEqual(r.result.missing, ['continue', 'calendar', 'drag'])
  assert.match(r.result.next, /Do not request review/)
  const w2 = world()
  w2.brokenAsset = '00000004-0000-4000-8000-000000000000'
  const r2 = await w2.run({ publish: true })
  assert.equal(r2.exitCode, 1)
  assert.deepEqual(r2.result.missing, ['drag'])
  assert.equal(r2.result.groups[2].media[0].status, 'missing')
})

test('a retry after a broken upload uploads that file again and keeps the good ones', async () => {
  const w = world()
  w.brokenAsset = '00000004-0000-4000-8000-000000000000'
  const first = await w.run({ publish: true })
  assert.equal(first.result.status, 'unverified')
  const uploadsBefore = w.calls.uploads.length
  w.brokenAsset = undefined
  const retry = await w.run({ publish: true })
  assert.equal(retry.result.status, 'verified')
  // Only the broken recording is uploaded again; the three good images are reused.
  assert.equal(w.calls.uploads.length - uploadsBefore, 1)
  assert.equal(w.calls.uploads.at(-1).name, 'drag-recording.mp4')
})

test('a broken asset reused from an older head is evicted, so the retry uploads it again', async () => {
  const w = world()
  await w.run({ publish: true })
  w.pull.headSha = H2
  w.brokenAsset = '00000004-0000-4000-8000-000000000000'
  const reused = await w.run({ publish: true, reuseUnchanged: true })
  assert.equal(reused.result.uploads, 0)
  assert.equal(reused.result.status, 'unverified')
  w.brokenAsset = undefined
  const retry = await w.run({ publish: true, reuseUnchanged: true })
  assert.equal(retry.result.uploads, 1)
  assert.equal(retry.result.status, 'verified')
})

test('the section fingerprint changes when the region is published', async () => {
  const w = world()
  const before = sectionFingerprint(w.pull.body)
  await w.run({ publish: true })
  assert.notEqual(sectionFingerprint(w.pull.body), before)
})

const ATTACHMENT_ID = '11111111-2222-4333-8444-555555555555'

test('upload URL targets the given repository id', () => {
  const u = new URL(uploadUrl({ name: 'a b.png', contentType: 'image/png', repositoryId: 42 }))
  assert.equal(u.origin + u.pathname, 'https://uploads.github.com/user-attachments/assets')
  assert.equal(u.searchParams.get('repository_id'), '42')
  assert.equal(u.searchParams.get('name'), 'a b.png')
  assert.throws(() => uploadUrl({ name: 'a', contentType: 'x', repositoryId: 0 }), /repository id/)
})

test('upload responses must be canonical attachment URLs', () => {
  assert.equal(parseUploadResponse({ url: `https://github.com/user-attachments/assets/${ATTACHMENT_ID}` }).id, ATTACHMENT_ID)
  assert.throws(() => parseUploadResponse({ url: 'https://evil.example/x' }), /user-attachments/)
  assert.throws(() => parseUploadResponse({}), /user-attachments/)
})

test('the manifest refuses the reserved group id all', () => {
  assert.match(errorsOf({ groups: [{ ...added, id: 'all' }] }, fixtures()), /reserved for waivers/)
})
