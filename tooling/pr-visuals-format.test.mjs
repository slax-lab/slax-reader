import test from 'node:test'
import assert from 'node:assert/strict'
import { START, END, planBody, readRegion, renderRegion, scan, parseGroupMarker, captionProblem } from './pr-visuals-format.mjs'

const head = 'a'.repeat(40)
const id = n => `0000000${n}-0000-4000-8000-000000000000`
const url = n => `https://github.com/user-attachments/assets/${id(n)}`
const cap = { surface: 'Inbox', state: 'empty', theme: 'light', width: '1280px', change: 'New empty state.' }
const changed = { id: 'inbox-empty', kind: 'changed', caption: cap, media: { before: { assetId: id(1), url: url(1) }, after: { assetId: id(2), url: url(2) } } }
const motion = { id: 'drag', kind: 'motion', caption: { ...cap, change: 'Watch the card follow the pointer.' }, media: { recording: { assetId: id(3), url: url(3) } } }
const added = { id: 'new-panel', kind: 'added', caption: cap, media: { after: { assetId: id(4), url: url(4) } } }

// The real template shape: a heading, one long comment, then the next section.
const template = [
  '## Change summary', '', 'Intro the author wrote.', '',
  '## Key visuals', '', '<!-- 1–3 visual groups ... long guidance',
  'continues on a second line -->', '',
  '## OpenSpec change', '', 'OpenSpec: x', '',
].join('\n')

test('create places the region after the template comment and keeps every other byte', () => {
  const region = renderRegion([changed], head)
  const r = planBody(template, region)
  assert.equal(r.action, 'create')
  const i = r.body.indexOf(region)
  assert.ok(i > template.indexOf('continues on a second line -->'))
  assert.ok(i < r.body.indexOf('## OpenSpec change'))
  assert.equal(r.body.replace(region, '').replace(/\n{3,}/g, '\n\n'), template)
})

test('replace changes only the bytes between the markers', () => {
  const first = planBody(template, renderRegion([changed], head)).body
  const edited = first.replace('Intro the author wrote.', 'Intro, edited by hand.')
  const second = planBody(edited, renderRegion([changed, motion], head))
  assert.equal(second.action, 'replace')
  const before = edited.slice(0, edited.indexOf(START))
  const after = edited.slice(edited.indexOf(END) + END.length)
  assert.ok(second.body.startsWith(before))
  assert.ok(second.body.endsWith(after))
  assert.match(second.body, /Intro, edited by hand\./)
})

test('CRLF bodies keep CRLF and the region matches', () => {
  const crlf = template.replace(/\n/g, '\r\n')
  const r = planBody(crlf, renderRegion([changed], head, '\r\n'))
  assert.equal(r.body.replace(/\r\n/g, '').includes('\n'), false)
  assert.deepEqual(readRegion(r.body).groups.map(g => g.id), ['inbox-empty'])
})

test('a motion group renders its URL alone on a line inside the region', () => {
  const region = renderRegion([motion], head)
  const lines = region.split('\n')
  assert.ok(lines.includes(url(3)))
  assert.ok(lines.indexOf(url(3)) < lines.indexOf(END))
})

test('rendered markers read back as the same groups', () => {
  const body = planBody(template, renderRegion([changed, motion, added], head)).body
  const r = readRegion(body)
  assert.deepEqual(r.errors, [])
  assert.deepEqual(r.groups, [
    { id: 'inbox-empty', kind: 'changed', head, media: { before: id(1), after: id(2) } },
    { id: 'drag', kind: 'motion', head, media: { recording: id(3) } },
    { id: 'new-panel', kind: 'added', head, media: { after: id(4) } },
  ])
})

test('a body without a region reads as absent, not as an error', () => {
  assert.deepEqual(readRegion(template), { present: false, groups: [], errors: [] })
})

const broken = {
  'no heading': template.replace('## Key visuals', '## Visuals'),
  'two headings': template + '\n## Key visuals\n',
  'start only': template.replace('## OpenSpec change', START + '\n\n## OpenSpec change'),
  'two regions': template.replace('## OpenSpec change', `${START}\n${END}\n${START}\n${END}\n\n## OpenSpec change`),
  'reversed': template.replace('## OpenSpec change', `${END}\n${START}\n\n## OpenSpec change`),
  'outside section': template.replace('Intro the author wrote.', `${START}\n${END}`),
  'unknown marker': template.replace('## OpenSpec change', '<!-- pr-visuals:other -->\n\n## OpenSpec change'),
  'group outside region': template.replace('Intro the author wrote.', '<!-- pr-visuals:group id=x kind=added head=' + head + ' after=' + id(1) + ' -->'),
}
for (const [name, body] of Object.entries(broken)) {
  test(`refuses an ambiguous body: ${name}`, () => {
    const r = planBody(body, renderRegion([changed], head))
    assert.ok(r.errors?.length, JSON.stringify(r))
    assert.equal(r.body, undefined)
  })
}

test('markers inside a fenced code block are examples, not markers', () => {
  const body = template.replace('Intro the author wrote.', ['```md', START, END, '## Key visuals', '```'].join('\n'))
  assert.deepEqual(scan(body).errors, [])
  assert.equal(planBody(body, renderRegion([changed], head)).action, 'create')
})

test('group markers are strict', () => {
  const ok = `<!-- pr-visuals:group id=a kind=changed head=${head} before=${id(1)} after=${id(2)} -->`
  assert.ok(parseGroupMarker(ok).group)
  for (const bad of [
    ok.replace('kind=changed', 'kind=other'),
    ok.replace(` after=${id(2)}`, ''),
    ok.replace(' -->', ` recording=${id(3)} -->`),
    ok.replace('id=a', 'id=A'),
    ok.replace('id=a', 'id=a id=b'),
    ok.replace(head, 'abc'),
    ok.replace(id(1), 'not-an-asset'),
  ]) assert.ok(parseGroupMarker(bad).error, bad)
})

test('caption fields reject markup and line breaks', () => {
  assert.equal(captionProblem('Inbox, dark'), undefined)
  for (const bad of ['', '  ', 'a\nb', '<img src=x>', 'a | b', '[link](x)', '**bold**', 'x'.repeat(121)]) assert.ok(captionProblem(bad), bad)
})
const section = (inner, rest = '\n## Test plan\n\nKept.\n') => '## Key visuals\n\n' + inner + '\n' + rest
const oldRegion = START + '\n<!-- pr-visuals:group id=old kind=added head=' + head + ' after=' + id(9) + ' -->\nold\n' + END

test('an inline code span that starts with three backticks is not a fence', () => {
  const body = section('```npm run x``` is how.\n\n' + oldRegion)
  const r = planBody(body, renderRegion([changed], head))
  assert.equal(r.action, 'replace')
  assert.equal((r.body.match(/pr-visuals:start/g) ?? []).length, 1)
})

test('markers in indented code are examples', () => {
  const body = section('Example:\n\n    ' + START + '\n    ' + END)
  assert.equal(planBody(body, renderRegion([changed], head)).action, 'create')
})

test('a heading inside a multi-line template comment does not end the section', () => {
  const body = section('<!-- guidance\n## Example\n-->')
  const r = planBody(body, renderRegion([changed], head))
  assert.equal(r.action, 'create')
  assert.ok(r.body.indexOf(START) > r.body.indexOf('-->'))
  assert.deepEqual(readRegion(r.body).groups.map(g => g.id), ['inbox-empty'])
})

test('an unclosed comment never pushes the region past the next heading', () => {
  const body = section('<!-- never closed')
  const r = planBody(body, renderRegion([changed], head))
  assert.ok(r.errors || r.body.indexOf(START) < r.body.indexOf('<!-- never closed'), JSON.stringify(r))
})

test('an indented next heading ends the section', () => {
  const body = '## Key visuals\n\n   ## Test plan\n\n' + START + '\n' + END + '\n'
  assert.ok(planBody(body, renderRegion([changed], head)).errors)
})

test('an indented code line that looks like the heading is not the heading', () => {
  assert.ok(planBody('    ## Key visuals\n', renderRegion([changed], head)).errors)
})

test('a kind named after an Object property is an error, not a crash', () => {
  for (const kind of ['constructor', 'toString', '__proto__']) {
    const marker = '<!-- pr-visuals:group id=a kind=' + kind + ' head=' + head + ' after=' + id(1) + ' -->'
    assert.ok(parseGroupMarker(marker).error, kind)
    const body = section(START + '\n' + marker + '\n' + END)
    assert.ok(readRegion(body).errors.length)
  }
})

for (const [name, body] of Object.entries({
  'CRLF without a trailing newline': '## Change summary\r\n\r\nText\r\n\r\n## Key visuals\r\n\r\n<!-- guide -->',
  'Key visuals as the last section': '## Change summary\n\nText\n\n## Key visuals\n',
  'a subheading inside the section': '## Key visuals\n\n### Notes\n\nKeep me.\n\n## Test plan\n\nKept.\n',
})) {
  test('create keeps every byte of the original body: ' + name, () => {
    const region = renderRegion([changed], head, /\r\n/.test(body) ? '\r\n' : '\n')
    const r = planBody(body, region)
    assert.equal(r.action, 'create')
    const at = r.body.indexOf(region)
    const before = r.body.slice(0, at).replace(/(\r?\n)+$/, '')
    const after = r.body.slice(at + region.length).replace(/^(\r?\n)+/, '')
    assert.ok(body.startsWith(before))
    assert.ok(body.endsWith(after))
    assert.equal(before.length + after.length <= body.length, true)
    assert.equal(planBody(r.body, region).body, r.body)
  })
}
test('an inline code span holding a comment opener does not start a comment', () => {
  const body = section('Use `<!--` to hide text.\n\n' + oldRegion)
  assert.equal(planBody(body, renderRegion([changed], head)).action, 'replace')
})

test('captions may not carry the reserved marker text', () => {
  assert.ok(captionProblem('Compare pr-visuals: preview'))
})
test('a body that mentions the markers in prose or inline code still previews', () => {
  const body = template.replace('Intro the author wrote.', 'The region sits between `' + START + '` and `' + END + '`.\n\n- list\n  - nested mention of ' + START)
  assert.deepEqual(scan(body).errors, [])
  assert.equal(planBody(body, renderRegion([changed], head)).action, 'create')
})
