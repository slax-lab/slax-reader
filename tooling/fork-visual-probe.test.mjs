import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  classifyFile, preflight, parseUploadResponse, uploadUrl, renderSection,
  replaceSection, checkRendered, renderedComplete, MARK_START, MARK_END,
} from './fork-visual-probe-lib.mjs'

const up = { fullName: 'slax-lab/slax-reader', id: 1, visibility: 'public', isFork: false, viewerPermission: 'READ' }
const fork = { fullName: 'alice/slax-reader', id: 2, visibility: 'public', isFork: true, parentFullName: 'slax-lab/slax-reader', hasIssues: false, viewerPermission: 'ADMIN' }
const A = '11111111-2222-4333-8444-555555555555'
const V = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'

test('preflight accepts the exact trial role', () => {
  assert.deepEqual(preflight({ upstream: up, fork }), [])
})

test('preflight refuses an upstream writer, so the role is never simulated', () => {
  for (const p of ['WRITE', 'MAINTAIN', 'ADMIN']) {
    assert.match(preflight({ upstream: { ...up, viewerPermission: p }, fork }).join(), /without upstream write access/)
  }
})

test('preflight names every unmet fork condition', () => {
  const bad = { ...fork, viewerPermission: 'READ', isFork: false, visibility: 'private', hasIssues: true }
  const p = preflight({ upstream: up, fork: bad }).join('\n')
  for (const re of [/cannot push/, /not a fork/, /not public/, /Issues enabled/]) assert.match(p, re)
})

test('preflight rejects a fork of another repository', () => {
  assert.match(preflight({ upstream: up, fork: { ...fork, parentFullName: 'x/y' } }).join(), /not a fork of/)
})

test('file classification rejects unsupported, empty and oversized files', () => {
  assert.equal(classifyFile('a.PNG', 10).kind, 'image')
  assert.equal(classifyFile('c.mp4', 10).kind, 'video')
  assert.throws(() => classifyFile('a.txt', 10), /unsupported/)
  assert.throws(() => classifyFile('a.png', 0), /empty/)
  assert.throws(() => classifyFile('a.png', 11 * 1024 * 1024), /larger/)
})

test('upload URL targets the fork repository id', () => {
  const u = new URL(uploadUrl({ name: 'a b.png', contentType: 'image/png', repositoryId: 42 }))
  assert.equal(u.origin + u.pathname, 'https://uploads.github.com/user-attachments/assets')
  assert.equal(u.searchParams.get('repository_id'), '42')
  assert.equal(u.searchParams.get('name'), 'a b.png')
  assert.throws(() => uploadUrl({ name: 'a', contentType: 'x', repositoryId: 0 }), /repository id/)
})

test('upload responses must be canonical attachment URLs', () => {
  assert.equal(parseUploadResponse({ url: `https://github.com/user-attachments/assets/${A}` }).id, A)
  assert.throws(() => parseUploadResponse({ url: 'https://evil.example/x' }), /user-attachments/)
  assert.throws(() => parseUploadResponse({}), /user-attachments/)
})

test('section replacement preserves unrelated text and is idempotent', () => {
  const s1 = renderSection({ groups: [{ title: 'G', caption: 'c', before: { url: 'u1' }, after: { url: 'u2' } }] })
  const body = 'Intro\n\n## Test plan\nkeep'
  const once = replaceSection(body, s1)
  assert.ok(once.startsWith('Intro'))
  assert.ok(once.includes('keep'))
  const s2 = s1.replace('u2', 'u3')
  const twice = replaceSection(once, s2)
  assert.equal(twice.split(MARK_START).length - 1, 1)
  assert.ok(twice.includes('u3') && !twice.includes('u2'))
  assert.throws(() => replaceSection(MARK_START + MARK_START + MARK_END, s1), /unbalanced or repeated/)
})

test('rendered check matches asset ids inside rewritten image and video URLs', () => {
  const html = `<p><img src="https://private-user-images.githubusercontent.com/1/9-${A}.png?jwt=x"></p><video src="https://x/${V}.mp4"></video>`
  const r = checkRendered({ bodyHtml: html, images: [{ id: A }], video: { id: V } })
  assert.equal(renderedComplete(r), true)
})

test('rendered check reports missing images and video, and ignores links and code', () => {
  const html = `<a href="https://github.com/user-attachments/assets/${A}">x</a><code>${V}</code>`
  const r = checkRendered({ bodyHtml: html, images: [{ id: A }], video: { id: V } })
  assert.deepEqual(r.images.missing, [A])
  assert.deepEqual(r.video.missing, [V])
  assert.equal(renderedComplete(r), false)
})

test('the rendered section puts a bare video URL on its own line so it plays', () => {
  const s = renderSection({ groups: [], video: { url: 'https://github.com/user-attachments/assets/' + V, caption: 'c' } })
  assert.ok(s.split('\n').includes('https://github.com/user-attachments/assets/' + V))
  assert.ok(s.startsWith(MARK_START) && s.endsWith(MARK_END))
})
