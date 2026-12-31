// Shared format for the PR "Key visuals" section (OpenSpec change
// deliver-pr-visual-evidence). The publisher (pnpm pr:visuals) writes it and the
// PR visual evidence check reads it, so both sides import this one module.
//
// Pure functions only: no network, no filesystem.
import { createHash } from 'node:crypto'

export const SECTION_HEADING = '## Key visuals'
export const REGION_START = '<!-- pr-visuals:start -->'
export const REGION_END = '<!-- pr-visuals:end -->'
export const GROUP_KINDS = ['changed', 'added', 'removed', 'motion']

/** Media each group kind must carry, by role. */
export const REQUIRED_ROLES = {
  changed: ['before', 'after'],
  added: ['after'],
  removed: ['before'],
  motion: ['recording'],
}

const ID = /^[a-z0-9][a-z0-9-]{0,39}$/
const SHA = /^[0-9a-f]{40}$/
export const ASSET_ID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/
const ASSET_URL = /^https:\/\/github\.com\/user-attachments\/assets\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/

/** Return the asset id of a canonical attachment URL, or undefined. */
export function assetIdOf(url) {
  const m = ASSET_URL.exec(String(url ?? ''))
  return m ? m[1] : undefined
}

/**
 * The text of the "## Key visuals" section, without its heading, or undefined
 * when the heading is missing. HTML comments from the template are kept: the
 * caller decides what to ignore.
 */
/**
 * The attachment id of a URL GitHub rendered for an uploaded attachment, or
 * undefined. Only the canonical attachment path on github.com and the signed
 * private-user-images host count; an external image whose URL merely contains
 * an attachment id does not. Shared by the publisher's read-back and the check.
 */
export function renderedAttachmentId(raw) {
  let url
  try { url = new URL(String(raw ?? '').replace(/&amp;/g, '&')) } catch { return undefined }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return undefined
  const host = url.hostname.toLowerCase()
  // Exact shapes only, as rendered on #934, #975 and #983:
  // github.com/user-attachments/assets/<id> and
  // private-user-images.githubusercontent.com/<user>/<n>-<id>.<ext>.
  const id = ASSET_ID.source
  const shape = host === 'github.com' ? new RegExp('^/user-attachments/assets/(' + id + ')$')
    : host === 'private-user-images.githubusercontent.com' ? new RegExp('^/\\d+/\\d+-(' + id + ')\\.[a-z0-9]+$', 'i')
    : undefined
  return shape?.exec(url.pathname)?.[1]
}

/**
 * The identity of one PR visual evidence result, stored as the check run's
 * external_id. Check runs belong to a commit, and two pull requests can share a
 * head (a hotfix branch opened against dev and beta), so the pull request
 * number is part of the identity together with the Key visuals fingerprint.
 */
export function resultId({ number, fingerprint }) {
  return 'pr:' + number + ':fp:' + fingerprint
}

/** The prefix every result of one pull request starts with. */
export function resultPrefix(number) {
  return 'pr:' + number + ':'
}

export function keyVisualsSection(body) {
  const lines = String(body ?? '').replace(/\r\n/g, '\n').split('\n')
  const start = lines.findIndex((l) => l.trim() === SECTION_HEADING)
  if (start < 0) return undefined
  let end = lines.length
  for (let i = start + 1; i < lines.length; i++) {
    if (/^## /.test(lines[i])) { end = i; break }
  }
  return lines.slice(start + 1, end).join('\n')
}

/**
 * Character offsets [start, end) of the Key visuals section text (after its
 * heading line, up to the next "## " heading), or undefined.
 */
export function keyVisualsRange(body) {
  const text = String(body ?? '').replace(/\r\n/g, '\n')
  const lines = text.split('\n')
  let offset = 0
  let start = -1
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (start < 0 && line.trim() === SECTION_HEADING) start = offset + line.length + 1
    else if (start >= 0 && /^## /.test(line)) return [start, offset]
    offset += line.length + 1
  }
  return start < 0 ? undefined : [Math.min(start, text.length), text.length]
}

/** True when a region marker appears outside the Key visuals section. */
export function hasStrayMarkers(body) {
  const text = String(body ?? '').replace(/\r\n/g, '\n')
  const range = keyVisualsRange(text)
  const outside = range ? text.slice(0, range[0]) + text.slice(range[1]) : text
  return outside.includes(REGION_START) || outside.includes(REGION_END)
}

/** Remove HTML comments, so template guidance never counts as content. */
export function stripComments(text) {
  return String(text ?? '').replace(/<!--[\s\S]*?-->/g, '')
}

/**
 * Fingerprint of the Key visuals section: sha256 over its text with trailing
 * whitespace and blank-line runs normalized. Any edit that changes what a
 * reviewer sees there changes the fingerprint. Missing section -> 'none'.
 */
export function sectionFingerprint(body) {
  const section = keyVisualsSection(body)
  if (section === undefined) return 'none'
  const normalized = section.split('\n').map((l) => l.trimEnd()).join('\n').replace(/\n{3,}/g, '\n\n').trim()
  return createHash('sha256').update(normalized).digest('hex').slice(0, 16)
}

/**
 * A "not applicable" declaration: after removing comments, the section starts
 * with "n/a" followed by a reason of at least 10 characters.
 * Returns the reason, or undefined.
 */
export function notApplicableReason(body) {
  const section = keyVisualsSection(body)
  if (section === undefined) return undefined
  const text = stripComments(section).trim()
  const m = /^n\/a\b[\s:\-—–,.]*([\s\S]*)$/i.exec(text)
  if (!m) return undefined
  const reason = m[1].replace(/\s+/g, ' ').trim()
  return reason.length >= 10 ? reason : undefined
}

/** Serialize one group marker. media: { before?: url, after?: url, recording?: url } */
export function groupMarker({ id, kind, head, media }) {
  // "all" is the waiver wildcard; a group may not use it as its id.
  if (!ID.test(id ?? '') || id === 'all') throw new Error(`invalid group id: ${id}`)
  if (!GROUP_KINDS.includes(kind)) throw new Error(`invalid group kind: ${kind}`)
  if (!SHA.test(head ?? '')) throw new Error('invalid head sha')
  const parts = [`id=${id}`, `kind=${kind}`, `head=${head}`]
  for (const role of REQUIRED_ROLES[kind]) {
    const asset = assetIdOf(media?.[role])
    if (!asset) throw new Error(`group ${id}: missing ${role} attachment URL`)
    parts.push(`${role}=${asset}`)
  }
  return `<!-- pr-visuals:group ${parts.join(' ')} -->`
}

/**
 * Parse the managed region. Returns { present: false } when there is none, or
 * { present: true, groups, errors } where groups is
 * [{ id, kind, head, media: { role: assetId } }].
 */
export function parseRegion(body) {
  const section = keyVisualsSection(body) ?? ''
  const starts = section.split(REGION_START).length - 1
  const ends = section.split(REGION_END).length - 1
  if (starts === 0 && ends === 0) return { present: false, groups: [], errors: [] }
  if (starts !== 1 || ends !== 1 || section.indexOf(REGION_START) > section.indexOf(REGION_END)) {
    return { present: true, groups: [], errors: ['managed region markers are unbalanced or repeated'] }
  }
  const inner = section.slice(section.indexOf(REGION_START), section.indexOf(REGION_END))
  const groups = []
  const errors = []
  const seen = new Set()
  for (const m of inner.matchAll(/<!-- pr-visuals:group ([^>]*?) -->/g)) {
    const fields = Object.fromEntries(m[1].trim().split(/\s+/).map((kv) => kv.split('=')))
    const { id, kind, head } = fields
    if (!ID.test(id ?? '') || id === 'all' || !GROUP_KINDS.includes(kind) || !SHA.test(head ?? '')) {
      errors.push(`malformed group marker: ${m[1].trim().slice(0, 80)}`)
      continue
    }
    if (seen.has(id)) { errors.push(`duplicate group id: ${id}`); continue }
    seen.add(id)
    const media = {}
    for (const role of REQUIRED_ROLES[kind]) {
      if (ASSET_ID.test(fields[role] ?? '') && fields[role].length === 36) media[role] = fields[role]
    }
    groups.push({ id, kind, head, media })
  }
  if (groups.length === 0 && errors.length === 0) errors.push('managed region has no groups')
  return { present: true, groups, errors }
}

/** Replace the managed region inside the Key visuals section, or insert it. */
export function replaceRegion(body, region) {
  const text = String(body ?? '').replace(/\r\n/g, '\n')
  if (!region.startsWith(REGION_START) || !region.endsWith(REGION_END)) throw new Error('region must be wrapped in its markers')
  const lines = text.split('\n')
  const start = lines.findIndex((l) => l.trim() === SECTION_HEADING)
  if (start < 0) throw new Error('pull request body has no "## Key visuals" section')
  if (hasStrayMarkers(text)) throw new Error('managed region markers appear outside the Key visuals section')
  const parsed = parseRegion(text)
  if (parsed.errors.some((e) => e.includes('unbalanced'))) throw new Error('managed region markers are unbalanced or repeated')
  if (parsed.present) {
    const [from] = keyVisualsRange(text)
    const a = text.indexOf(REGION_START, from)
    const b = text.indexOf(REGION_END, a) + REGION_END.length
    return text.slice(0, a) + region + text.slice(b)
  }
  lines.splice(start + 1, 0, '', region)
  return lines.join('\n')
}

// Waiver comments. A maintainer posts exactly this, on its own, as a new comment:
//   /visuals waive head=<40-hex> fingerprint=<16-hex> groups=<id,id|all> reason: <text>
const WAIVER = /^\/visuals waive head=([0-9a-f]{40}) fingerprint=([0-9a-f]{16}|none) groups=([a-z0-9,-]+) reason:\s*(\S[\s\S]{9,})$/

export function formatWaiverCommand({ head, fingerprint, groups, reason }) {
  const g = groups === 'all' ? 'all' : [...groups].join(',')
  return `/visuals waive head=${head} fingerprint=${fingerprint} groups=${g} reason: ${reason}`
}

/** Parse a waiver comment body, or return undefined. */
export function parseWaiverCommand(text) {
  const m = WAIVER.exec(String(text ?? '').trim())
  if (!m) return undefined
  const groups = m[3] === 'all' ? 'all' : m[3].split(',').filter(Boolean)
  return { head: m[1], fingerprint: m[2], groups, reason: m[4].trim() }
}
