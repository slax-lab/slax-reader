import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, mkdirSync, symlinkSync, rmSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { preview, validateManifest, sniff, parseCli, ghArgs, MAX_BYTES } from './pr-visuals.mjs'
import { readRegion, START } from './pr-visuals-format.mjs'

const PNG = n => Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from('png-' + n)])
const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2])
const MP4 = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypisom'), Buffer.alloc(8)])
const cap = { surface: 'Inbox', state: 'empty', theme: 'light', width: '1280px', change: 'New empty state.' }
const head = 'c'.repeat(40)
const template = '## Change summary\n\nText.\n\n## Key visuals\n\n<!-- guidance -->\n\n## Test plan\n\nKept.\n'
const temp = []
test.after(() => { for (const d of temp) rmSync(d, { recursive: true, force: true }) })

function workspace(files) {
  const dir = mkdtempSync(join(tmpdir(), 'pr-visuals-test-'))
  temp.push(dir)
  for (const [name, bytes] of Object.entries(files)) { mkdirSync(join(dir, name, '..'), { recursive: true }); writeFileSync(join(dir, name), bytes) }
  return dir
}
function manifestAt(dir, manifest) {
  const p = join(dir, 'visuals.json')
  writeFileSync(p, JSON.stringify(manifest))
  return p
}
const good = () => ({ groups: [
  { id: 'inbox-empty', kind: 'changed', caption: { ...cap }, files: { before: 'before.png', after: 'after.png' } },
  { id: 'drag', kind: 'motion', caption: { ...cap, change: 'Watch the card follow the pointer.' }, files: { recording: 'drag.mp4' } },
] })
const baseFiles = { 'before.png': PNG(1), 'after.png': PNG(2), 'drag.mp4': MP4 }

// A GitHub fake that only answers reads and records every call.
function fakeGithub(pull) {
  const calls = []
  return { calls, readPull: async (repo, pr) => { calls.push(['GET', repo, pr]); return structuredClone(pull) } }
}

test('sniff reads the type from content, not the name', () => {
  assert.equal(sniff(PNG(1)).type, 'image/png')
  assert.equal(sniff(JPG).type, 'image/jpeg')
  assert.equal(sniff(Buffer.from('GIF89a')).type, 'image/gif')
  assert.equal(sniff(Buffer.from('RIFF\0\0\0\0WEBPVP8 ')).type, 'image/webp')
  assert.equal(sniff(MP4).type, 'video/mp4')
  assert.equal(sniff(Buffer.from('<svg></svg>')), undefined)
})

test('a valid manifest previews the region and makes only one read', async () => {
  const dir = workspace(baseFiles)
  const gh = fakeGithub({ state: 'open', draft: true, headSha: head, body: template })
  const r = await preview({ repo: 'o/r', pr: 7, manifestPath: manifestAt(dir, good()) }, gh)
  assert.equal(r.exitCode, 0, JSON.stringify(r.report))
  assert.equal(r.report.region, 'create')
  assert.deepEqual(r.report.groups.map(g => [g.id, g.change]), [['inbox-empty', 'add'], ['drag', 'add']])
  assert.deepEqual(gh.calls, [['GET', 'o/r', 7]])
  assert.match(r.report.regionText, new RegExp('head=' + head))
})

test('an existing region reports replaced and removed groups', async () => {
  const dir = workspace(baseFiles)
  const first = await preview({ repo: 'o/r', pr: 7, manifestPath: manifestAt(dir, good()) }, fakeGithub({ state: 'open', draft: true, headSha: head, body: template }))
  const body = template.replace('<!-- guidance -->\n', '<!-- guidance -->\n\n' + first.report.regionText + '\n')
  assert.equal(readRegion(body).groups.length, 2)
  const m = good(); m.groups = [m.groups[0]]
  const r = await preview({ repo: 'o/r', pr: 7, manifestPath: manifestAt(dir, m) }, fakeGithub({ state: 'open', draft: false, headSha: head, body }))
  assert.equal(r.report.region, 'replace')
  assert.deepEqual(r.report.groups.map(g => [g.id, g.change]), [['inbox-empty', 'replace'], ['drag', 'remove']])
})

const invalid = {
  'missing file': [m => { m.groups[0].files.after = 'nope.png' }, /not found/],
  'same image twice': [m => { m.groups[0].files.after = 'before.png' }, /same image/],
  'copied image with another name': [m => { m.groups[0].files.after = 'copy.png' }, /same image/],
  'path outside the directory': [m => { m.groups[0].files.after = '../outside.png' }, /inside the manifest directory/],
  'absolute path': [m => { m.groups[0].files.after = '/etc/hosts' }, /relative/],
  'wrong role for kind': [m => { m.groups[1].files = { before: 'before.png' } }, /needs files recording/],
  'image as recording': [m => { m.groups[1].files.recording = 'after.png' }, /MP4/],
  'recording as image': [m => { m.groups[0].files.after = 'drag.mp4' }, /image/],
  'unsupported content': [m => { m.groups[0].files.after = 'fake.png' }, /not a supported/],
  'empty file': [m => { m.groups[0].files.after = 'empty.png' }, /is empty/],
  'oversized file': [m => { m.groups[0].files.after = 'big.png' }, /10 MB/],
  'bad id': [m => { m.groups[0].id = 'Inbox Empty' }, /lower-case/],
  'repeated id': [m => { m.groups[1].id = 'inbox-empty' }, /repeated id/],
  'unknown kind': [m => { m.groups[0].kind = 'diff' }, /must be one of/],
  'markup in caption': [m => { m.groups[0].caption.change = '<img src=x>' }, /markup/],
  'missing caption field': [m => { delete m.groups[0].caption.width }, /caption.width is empty/],
  'before source on an added group': [m => { m.groups[0] = { id: 'x', kind: 'added', caption: { ...cap, beforeSource: 'demo' }, files: { after: 'after.png' } } }, /beforeSource applies only/],
  'too many groups': [m => { m.groups.push(...['a', 'b'].map(id => ({ id, kind: 'added', caption: cap, files: { after: 'after.png' } }))) }, /at most 3/],
  'no groups': [m => { m.groups = [] }, /non-empty/],
}
for (const [name, [mutate, pattern]] of Object.entries(invalid)) {
  test('refuses before any GitHub read: ' + name, async () => {
    const dir = workspace({ 'm/before.png': PNG(1), 'm/after.png': PNG(2), 'm/drag.mp4': MP4, 'm/copy.png': PNG(1), 'm/fake.png': Buffer.from('not an image'), 'm/empty.png': Buffer.alloc(0), 'm/big.png': Buffer.concat([PNG(9), Buffer.alloc(MAX_BYTES)]), 'outside.png': PNG(5) })
    const m = good(); mutate(m)
    const gh = fakeGithub({ state: 'open', draft: true, headSha: head, body: template })
    const r = await preview({ repo: 'o/r', pr: 7, manifestPath: manifestAt(join(dir, 'm'), m) }, gh)
    assert.equal(r.exitCode, 1)
    assert.ok(r.report.errors.some(e => pattern.test(e)), r.report.errors.join('\n'))
    assert.deepEqual(gh.calls, [])
  })
}

test('a symlink that leaves the manifest directory is refused', () => {
  const outside = workspace({ 'secret.png': PNG(7) })
  const dir = workspace(baseFiles)
  symlinkSync(join(outside, 'secret.png'), join(dir, 'link.png'))
  const m = good(); m.groups[0].files.after = 'link.png'
  const v = validateManifest(m, manifestAt(dir, m))
  assert.ok(v.errors.some(e => /inside the manifest directory/.test(e)), v.errors.join('\n'))
})

test('every problem is reported at once', () => {
  const dir = workspace(baseFiles)
  const m = good(); m.groups[0].files.after = 'nope.png'; m.groups[1].caption.theme = ''
  const v = validateManifest(m, manifestAt(dir, m))
  assert.equal(v.errors.length, 2, v.errors.join('\n'))
})

test('more than three groups pass with a stated reason', () => {
  const dir = workspace(baseFiles)
  const m = good()
  m.groups.push(...['a', 'b'].map((id, i) => ({ id, kind: 'added', caption: cap, files: { after: i ? 'after.png' : 'before.png' } })))
  m.extraGroupsReason = 'Inbox and reader change independently.'
  assert.deepEqual(validateManifest(m, manifestAt(dir, m)).errors, [])
})

for (const [name, pull, pattern] of [
  ['closed pull request', { state: 'closed', draft: false, headSha: head, body: template }, /closed/],
  ['body without Key visuals', { state: 'open', draft: true, headSha: head, body: '## Summary\n' }, /no .## Key visuals. heading/],
  ['half a region', { state: 'open', draft: true, headSha: head, body: template.replace('<!-- guidance -->', START) }, /one pair/],
]) {
  test('refuses after the read: ' + name, async () => {
    const dir = workspace(baseFiles)
    const r = await preview({ repo: 'o/r', pr: 7, manifestPath: manifestAt(dir, good()) }, fakeGithub(pull))
    assert.equal(r.exitCode, 1)
    assert.ok(r.report.errors.some(e => pattern.test(e)), r.report.errors.join('\n'))
  })
}

test('--publish selects publishing and arguments are checked', () => {
  assert.equal(parseCli(['--pr', '1', '--manifest', 'm.json', '--publish']).publish, true)
  assert.match(parseCli(['--pr', 'x', '--manifest', 'm.json']).error, /usage/)
  assert.match(parseCli(['--pr', '1', '--manifest', 'm.json', '--repo', 'bad']).error, /owner\/name/)
  assert.deepEqual(parseCli(['--pr', '12', '--manifest', 'm.json']), { repo: 'slax-lab/slax-reader', pr: 12, manifestPath: 'm.json', publish: false })
})

test('the command module itself only reads: every write lives in pr-visuals-publish.mjs', () => {
  assert.deepEqual(ghArgs('repos/o/r/pulls/3'), ['api', 'repos/o/r/pulls/3'])
  for (const bad of ['repos/o/r/pulls/3/comments', 'repos/o/r/issues/3', 'graphql', 'repos/o/r/pulls/3?x=1', 'repos/o/r/pulls/3 -X PATCH']) assert.throws(() => ghArgs(bad), bad)
  const src = readFileSync(new URL('./pr-visuals.mjs', import.meta.url), 'utf8')
  for (const word of ['--method', '-X', 'PATCH', 'POST', 'DELETE', '--input', '-f', '-F', '--attach']) assert.equal(src.includes("'" + word + "'"), false, word)
  assert.equal(src.includes('uploads.github.com'), false)
  assert.equal((src.match(/execFile\)\('gh'/g) ?? []).length, 1)
})
test('only MP4 brands count as a recording', () => {
  const box = brand => Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftyp' + brand), Buffer.alloc(8)])
  for (const b of ['isom', 'mp42', 'avc1']) assert.equal(sniff(box(b))?.type, 'video/mp4', b)
  for (const b of ['heic', 'avif', 'qt  ', 'M4A ']) assert.equal(sniff(box(b)), undefined, b)
})

test('a manifest kind named after an Object property is reported, not thrown', () => {
  const dir = workspace(baseFiles)
  const m = good(); m.groups[0].kind = 'toString'
  const v = validateManifest(m, manifestAt(dir, m))
  assert.ok(v.errors.some(e => /must be one of/.test(e)), v.errors.join('\n'))
})
test('extraGroupsReason must be a non-empty string', () => {
  const dir = workspace(baseFiles)
  for (const reason of [{}, 1, true, '  ']) {
    const m = good(); m.extraGroupsReason = reason
    assert.ok(validateManifest(m, manifestAt(dir, m)).errors.some(e => /non-empty string/.test(e)), String(reason))
  }
})

test('dot-only owner or name segments are refused', () => {
  for (const repo of ['../..', './r', 'o/..']) assert.match(parseCli(['--pr', '1', '--manifest', 'm.json', '--repo', repo]).error, /owner\/name/, repo)
  assert.throws(() => ghArgs('repos/../../pulls/1'))
})
