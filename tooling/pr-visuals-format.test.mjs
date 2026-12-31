import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  keyVisualsSection, sectionFingerprint, notApplicableReason, groupMarker, parseRegion,
  replaceRegion, formatWaiverCommand, parseWaiverCommand, assetIdOf, REGION_START, REGION_END, hasStrayMarkers,
} from './pr-visuals-format.mjs'

const H = 'a'.repeat(40)
const A = '11111111-2222-4333-8444-555555555555'
const B = '66666666-7777-4888-8999-aaaaaaaaaaaa'
const url = (id) => `https://github.com/user-attachments/assets/${id}`
const body = (section) => `## Change summary\n\nx\n\n## Key visuals\n\n${section}\n\n## OpenSpec change\n\nOpenSpec: y\n`

test('the section is the text between its heading and the next one', () => {
  assert.equal(keyVisualsSection(body('hello')).trim(), 'hello')
  assert.equal(keyVisualsSection('## Change summary\nx'), undefined)
})

test('fingerprint ignores trailing spaces and extra blank lines but not content', () => {
  const a = sectionFingerprint(body('one\n\n\n\ntwo  '))
  assert.equal(a, sectionFingerprint(body('one\n\ntwo')))
  assert.notEqual(a, sectionFingerprint(body('one\n\nthree')))
  assert.equal(sectionFingerprint('no section'), 'none')
})

test('n/a needs a real reason and ignores template comments', () => {
  assert.equal(notApplicableReason(body('<!-- guide -->\nn/a — API-only change, no visible surface')), 'API-only change, no visible surface')
  assert.equal(notApplicableReason(body('n/a')), undefined)
  assert.equal(notApplicableReason(body('<!-- n/a because -->')), undefined)
  assert.equal(notApplicableReason(body('Before and after below')), undefined)
})

test('group markers round-trip through the managed region', () => {
  const m1 = groupMarker({ id: 'continue', kind: 'changed', head: H, media: { before: url(A), after: url(B) } })
  const m2 = groupMarker({ id: 'calendar', kind: 'added', head: H, media: { after: url(B) } })
  const region = [REGION_START, m1, 'images', m2, 'more', REGION_END].join('\n')
  const parsed = parseRegion(body(region))
  assert.equal(parsed.present, true)
  assert.deepEqual(parsed.errors, [])
  assert.deepEqual(parsed.groups.map((g) => [g.id, g.kind, g.media]), [
    ['continue', 'changed', { before: A, after: B }],
    ['calendar', 'added', { after: B }],
  ])
})

test('group markers refuse missing roles, bad ids and bad heads', () => {
  assert.throws(() => groupMarker({ id: 'x', kind: 'changed', head: H, media: { after: url(B) } }), /missing before/)
  assert.throws(() => groupMarker({ id: 'Bad Id', kind: 'added', head: H, media: { after: url(B) } }), /invalid group id/)
  assert.throws(() => groupMarker({ id: 'x', kind: 'added', head: 'abc', media: { after: url(B) } }), /head/)
  assert.throws(() => groupMarker({ id: 'x', kind: 'motion', head: H, media: { recording: 'https://evil/x' } }), /recording/)
})

test('parse reports duplicates, malformed markers and broken regions', () => {
  const m = groupMarker({ id: 'g', kind: 'added', head: H, media: { after: url(B) } })
  assert.match(parseRegion(body([REGION_START, m, m, REGION_END].join('\n'))).errors.join(), /duplicate/)
  assert.match(parseRegion(body([REGION_START, '<!-- pr-visuals:group id=g -->', REGION_END].join('\n'))).errors.join(), /malformed/)
  assert.match(parseRegion(body(REGION_START)).errors.join(), /unbalanced/)
  assert.match(parseRegion(body([REGION_START, REGION_END].join('\n'))).errors.join(), /no groups/)
  assert.equal(parseRegion(body('plain text')).present, false)
})

test('replace keeps the rest of the body and is idempotent', () => {
  const m = groupMarker({ id: 'g', kind: 'added', head: H, media: { after: url(B) } })
  const r1 = [REGION_START, m, 'v1', REGION_END].join('\n')
  const r2 = [REGION_START, m, 'v2', REGION_END].join('\n')
  const once = replaceRegion(body('caption kept'), r1)
  assert.ok(once.includes('caption kept') && once.includes('OpenSpec: y') && once.includes('v1'))
  const twice = replaceRegion(once, r2)
  assert.ok(twice.includes('v2') && !twice.includes('v1'))
  assert.equal(twice.split(REGION_START).length - 1, 1)
  assert.throws(() => replaceRegion('no section', r1), /no "## Key visuals"/)
})

test('waiver commands round-trip and reject loose text', () => {
  const cmd = formatWaiverCommand({ head: H, fingerprint: '0123456789abcdef', groups: ['g', 'h'], reason: 'removed surface has no stable before state' })
  assert.deepEqual(parseWaiverCommand(cmd), { head: H, fingerprint: '0123456789abcdef', groups: ['g', 'h'], reason: 'removed surface has no stable before state' })
  assert.equal(parseWaiverCommand(formatWaiverCommand({ head: H, fingerprint: 'none', groups: 'all', reason: 'ten chars!' })).groups, 'all')
  assert.equal(parseWaiverCommand('please waive the visuals'), undefined)
  assert.equal(parseWaiverCommand(`/visuals waive head=${H} fingerprint=0123456789abcdef groups=g reason: short`), undefined)
})

test('only canonical attachment URLs yield an asset id', () => {
  assert.equal(assetIdOf(url(A)), A)
  assert.equal(assetIdOf('https://private-user-images.githubusercontent.com/1/x-' + A + '.png'), undefined)
})

test('markers outside the Key visuals section are refused, not replaced', () => {
  const m = groupMarker({ id: 'g', kind: 'added', head: H, media: { after: url(B) } })
  const r = [REGION_START, m, REGION_END].join('\n')
  const stray = `## Change summary\n\n${REGION_START}\nold\n${REGION_END}\n\n## Key visuals\n\ncaption\n\n## Test plan\nx\n`
  assert.equal(hasStrayMarkers(stray), true)
  assert.throws(() => replaceRegion(stray, r), /outside the Key visuals section/)
  assert.equal(hasStrayMarkers(replaceRegion(body('caption'), r)), false)
})

test('the waiver wildcard all cannot be a group id', () => {
  assert.throws(() => groupMarker({ id: 'all', kind: 'added', head: H, media: { after: url(B) } }), /invalid group id/)
  const forged = [REGION_START, `<!-- pr-visuals:group id=all kind=added head=${H} after=${B} -->`, REGION_END].join('\n')
  assert.match(parseRegion(body(forged)).errors.join(), /malformed/)
})
