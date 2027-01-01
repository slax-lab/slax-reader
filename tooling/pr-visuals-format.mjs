// Key visuals region format (OpenSpec change preview-pr-visuals). The publisher
// `pnpm pr:visuals` writes it and later readers parse it, so both import this
// module. Pure functions: no network, no filesystem.
//
// A pull request body holds one managed region inside its "## Key visuals"
// section. Only the region belongs to the tool; every byte outside it is the
// author's and is never rewritten.

export const HEADING = '## Key visuals'
export const START = '<!-- pr-visuals:start -->'
export const END = '<!-- pr-visuals:end -->'
/** The media roles each group kind carries, in marker order. No prototype, so a kind named "constructor" never matches. */
export const KINDS = Object.freeze(Object.assign(Object.create(null), { changed: ['before', 'after'], added: ['after'], removed: ['before'], motion: ['recording'] }))
/** The media type each role carries. */
export const ROLE_MEDIA = Object.freeze({ before: 'image', after: 'image', recording: 'video' })
/** Whether a value names a group kind. */
export const isKind = kind => typeof kind === 'string' && Object.hasOwn(KINDS, kind)
export const ID = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/
export const ASSET_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const SHA = /^[0-9a-f]{40}$/
const GROUP_PREFIX = '<!-- pr-visuals:group '
// CommonMark fences: up to three spaces, then three or more backticks whose info
// string has no backtick (three backticks, text, three backticks is inline code),
// or three or more tildes.
const FENCE_OPEN = /^ {0,3}(?:(\x60{3,})(?![^\n]*\x60)|(~{3,}))/
const FENCE_CLOSE = /^ {0,3}(\x60{3,}|~{3,})[ \t]*$/
const HEADING_LINE = /^ {0,3}#{1,2}(?:[ \t]|$)/
const KEY_VISUALS = /^ {0,3}## +Key visuals[ \t]*$/
const INDENTED = /^(?: {4}|\t)/

/** Lines with offsets; `end` excludes the line break. */
function splitLines(text) {
  const out = []
  let i = 0
  for (;;) {
    const nl = text.indexOf('\n', i)
    const stop = nl < 0 ? text.length : nl
    const end = stop > i && text[stop - 1] === '\r' ? stop - 1 : stop
    out.push({ n: out.length + 1, start: i, end, text: text.slice(i, end) })
    if (nl < 0) return out
    i = nl + 1
  }
}

/**
 * Mark lines that are not live Markdown structure: fenced code, and the lines of
 * a multi-line HTML comment such as the template's guidance. Markers and
 * headings there are only text. A marker is itself a one-line comment, so it
 * stays live.
 */
function markInert(lines) {
  let fence = null
  let comment = false
  for (const l of lines) {
    l.inert = true
    if (fence) {
      const m = FENCE_CLOSE.exec(l.text)
      if (m && m[1][0] === fence[0] && m[1].length >= fence.length) fence = null
      continue
    }
    if (comment) {
      if (l.text.includes('-->')) comment = false
      continue
    }
    const m = FENCE_OPEN.exec(l.text)
    if (m) { fence = m[1] ?? m[2]; continue }
    l.inert = false
    // Ignore comment delimiters inside inline code spans.
    const live = l.text.replace(/(\x60+)[^\x60]*?\1/g, '')
    const open = live.lastIndexOf('<!--')
    if (open >= 0 && !live.includes('-->', open + 4)) comment = true
  }
  return lines
}

/** The line break the body already uses, so inserted text matches it. */
export function lineBreak(body) {
  return /\r\n/.test(body) ? '\r\n' : '\n'
}

/**
 * Locate the Key visuals section and the region markers.
 * Returns { lines, heading, sectionEnd, start, end, groups, errors }; indexes
 * point into `lines`, and `sectionEnd` is the first line after the section.
 */
export function scan(body) {
  const lines = markInert(splitLines(String(body ?? '')))
  const errors = []
  const headings = lines.filter(l => !l.inert && KEY_VISUALS.test(l.text))
  if (headings.length === 0) return { lines, errors: ['the body has no "' + HEADING + '" heading; restore it from the pull request template'] }
  if (headings.length > 1) return { lines, errors: ['the body has ' + headings.length + ' "' + HEADING + '" headings (lines ' + headings.map(h => h.n).join(', ') + '); keep one'] }
  const heading = headings[0].n - 1
  let sectionEnd = heading + 1
  while (sectionEnd < lines.length && (lines[sectionEnd].inert || !HEADING_LINE.test(lines[sectionEnd].text))) sectionEnd++

  const starts = []
  const ends = []
  const groups = []
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i]
    // A marker is a line that starts with a pr-visuals comment. Indented code
    // holds only examples, and a mention in prose or inline code is text.
    if (l.inert || INDENTED.test(l.text)) continue
    const t = l.text.trim()
    if (!t.startsWith('<!-- pr-visuals:')) continue
    if (t === START) starts.push(i)
    else if (t === END) ends.push(i)
    else if (t.startsWith(GROUP_PREFIX)) groups.push(i)
    else errors.push('line ' + l.n + ': unknown or malformed pr-visuals marker')
  }
  const inSection = i => i > heading && i < sectionEnd
  if (starts.length > 1) errors.push('the region start marker appears ' + starts.length + ' times (lines ' + starts.map(i => i + 1).join(', ') + ')')
  if (ends.length > 1) errors.push('the region end marker appears ' + ends.length + ' times (lines ' + ends.map(i => i + 1).join(', ') + ')')
  if (starts.length !== ends.length) errors.push('the region has ' + starts.length + ' start and ' + ends.length + ' end markers; they must come as one pair')
  const start = starts.length === 1 ? starts[0] : undefined
  const end = ends.length === 1 ? ends[0] : undefined
  if (start !== undefined && end !== undefined && start > end) errors.push('the region end marker (line ' + (end + 1) + ') comes before its start marker (line ' + (start + 1) + ')')
  for (const i of [...starts, ...ends]) if (!inSection(i)) errors.push('line ' + (i + 1) + ': a region marker is outside the "' + HEADING + '" section')
  for (const i of groups) if (start === undefined || end === undefined || i < start || i > end) errors.push('line ' + (i + 1) + ': a group marker is outside the managed region')
  return { lines, heading, sectionEnd, start, end, groups, errors }
}

/** Parse one group marker line. Returns { group } or { error }. */
export function parseGroupMarker(text) {
  const t = String(text).trim()
  if (!t.startsWith(GROUP_PREFIX) || !t.endsWith(' -->')) return { error: 'not a group marker' }
  const fields = Object.create(null)
  for (const token of t.slice(GROUP_PREFIX.length, -4).trim().split(/ +/)) {
    const m = /^([a-z]+)=([A-Za-z0-9-]+)$/.exec(token)
    if (!m) return { error: 'malformed field "' + token + '"' }
    if (m[1] in fields) return { error: 'repeated field ' + m[1] }
    fields[m[1]] = m[2]
  }
  const { id, kind, head, ...media } = fields
  if (!ID.test(id ?? '')) return { error: 'invalid id' }
  if (!isKind(kind)) return { error: 'unknown kind' }
  if (!SHA.test(head ?? '')) return { error: 'invalid head' }
  const roles = KINDS[kind]
  if (Object.keys(media).sort().join() !== [...roles].sort().join()) return { error: 'kind ' + kind + ' needs exactly ' + roles.join(' and ') }
  for (const r of roles) if (!ASSET_ID.test(media[r])) return { error: 'invalid asset id for ' + r }
  return { group: { id, kind, head, media } }
}

/** The groups in the body's managed region, with marker problems. */
export function readRegion(body) {
  const s = scan(body)
  if (s.errors.length) return { present: false, groups: [], errors: s.errors }
  if (s.start === undefined) return { present: false, groups: [], errors: [] }
  const groups = []
  const errors = []
  for (const i of s.groups) {
    const r = parseGroupMarker(s.lines[i].text)
    if (r.error) errors.push('line ' + (i + 1) + ': ' + r.error)
    else if (groups.some(g => g.id === r.group.id)) errors.push('line ' + (i + 1) + ': repeated group id ' + r.group.id)
    else groups.push(r.group)
  }
  return { present: true, groups, errors }
}

/** Why a caption field cannot be rendered safely, or undefined. */
export function captionProblem(value) {
  const v = String(value ?? '')
  if (!v.trim()) return 'is empty'
  if (v.length > 120) return 'is longer than 120 characters'
  if (/[\r\n]/.test(v)) return 'contains a line break'
  if (/[<>[\]|*\x60\\]/.test(v)) return 'contains markup characters (< > [ ] | * \x60 \\)'
  if (v.includes('pr-visuals:')) return 'contains the reserved text "pr-visuals:"'
  return undefined
}

/** The caption line of a group. Fields are validated by the caller. */
export function caption(c) {
  const where = [c.surface, c.state, c.theme, c.width].join(', ')
  return '**' + where + '**: ' + c.change + (c.beforeSource ? ' Before image: ' + c.beforeSource + '.' : '')
}

/**
 * Render the whole region. Each group: { id, kind, caption, media: { role: { assetId, url } } };
 * `head` is the commit the visuals show.
 */
export function renderRegion(groups, head, eol = '\n') {
  if (!SHA.test(head)) throw new Error('invalid head')
  const out = [START]
  for (const g of groups) {
    const roles = KINDS[g.kind]
    out.push(GROUP_PREFIX + ['id=' + g.id, 'kind=' + g.kind, 'head=' + head, ...roles.map(r => r + '=' + g.media[r].assetId)].join(' ') + ' -->')
    out.push(caption(g.caption), '')
    const img = r => '![' + r[0].toUpperCase() + r.slice(1) + ': ' + g.caption.surface + '](' + g.media[r].url + ')'
    if (g.kind === 'changed') out.push('| Before | After |', '| --- | --- |', '| ' + img('before') + ' | ' + img('after') + ' |')
    else if (g.kind === 'motion') out.push(g.media.recording.url)
    else out.push(img(roles[0]))
    out.push('')
  }
  out.push(END)
  return out.join(eol)
}

/**
 * Put `region` into the body: replace the existing region, or create one right
 * after the heading and any leading template comment. Returns
 * { action: 'create'|'replace', body } or { errors }.
 */
export function planBody(body, region) {
  const text = String(body ?? '')
  const s = scan(text)
  if (s.errors.length) return { errors: s.errors }
  const result = s.start !== undefined ? replaceAt(text, s, region) : createAt(text, s, region)
  // Never hand back a body that the reader refuses or reads differently.
  const check = scan(result.body)
  const placed = check.errors.length === 0 && check.start !== undefined && check.end !== undefined
    && result.body.slice(check.lines[check.start].start, check.lines[check.end].end) === region
  if (!placed) return { errors: ['cannot place the region safely in this body' + (check.errors.length ? ' (' + check.errors.join('; ') + ')' : '') + '; make sure the Key visuals section ends at the next heading and its comments are closed'] }
  return result
}

function replaceAt(text, s, region) {
  const { lines } = s
  return { action: 'replace', body: text.slice(0, lines[s.start].start) + region + text.slice(lines[s.end].end) }
}

// After the heading, skip blank lines and template comments that close inside
// the section; stop at anything else, including a comment that never closes.
function createAt(text, s, region) {
  const { lines } = s
  let j = s.heading + 1
  while (j < s.sectionEnd) {
    const t = lines[j].text.trim()
    if (t === '') { j++; continue }
    if (!t.startsWith('<!--')) break
    let k = j
    while (k < s.sectionEnd && !lines[k].text.includes('-->')) k++
    if (k >= s.sectionEnd) break
    j = k + 1
  }
  const eol = lineBreak(text)
  const at = j < lines.length ? lines[j].start : text.length
  const head = text.slice(0, at)
  const tail = text.slice(at)
  const lead = (head.endsWith('\n') ? '' : eol) + (j > 0 && lines[j - 1].text.trim() === '' ? '' : eol)
  const trail = eol + (tail === '' || tail.startsWith(eol) ? '' : eol)
  return { action: 'create', body: head + lead + region + trail + tail }
}
