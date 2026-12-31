// Author-side publisher for the PR "Key visuals" section (OpenSpec change
// deliver-pr-visual-evidence, tasks 2.1-2.4). The CLI in pr-visuals.mjs wires
// real GitHub and curl calls into publish(); everything here takes those calls
// as injected functions so it can be tested without network access.
//
// The only GitHub writes this module can make are asset uploads and one PATCH of
// the pull request body. It has no way to request review or mark a PR ready.
import { createHash } from 'node:crypto'
import * as nodeFs from 'node:fs'
import { isAbsolute, resolve, sep, extname } from 'node:path'
import {
  GROUP_KINDS, REQUIRED_ROLES, REGION_START, REGION_END, groupMarker, parseRegion,
  replaceRegion, keyVisualsSection, keyVisualsRange, notApplicableReason, assetIdOf, stripComments,
} from './pr-visuals-format.mjs'
// Upload endpoint used by GitHub CLI's --attach (design decision 2). It takes
// the repository id of the upload target: upstream for writers, the verified
// public head fork otherwise.
const ATTACHMENT_URL = /^https:\/\/github\.com\/user-attachments\/assets\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/

/** Build the upload endpoint URL for one file. */
export function uploadUrl({ name, contentType, repositoryId }) {
  if (!Number.isInteger(repositoryId) || repositoryId <= 0) throw new Error('invalid repository id')
  const q = new URLSearchParams({ name, content_type: contentType, repository_id: String(repositoryId) })
  return `https://uploads.github.com/user-attachments/assets?${q}`
}

/** Validate an upload response and return the canonical URL and its asset id. */
export function parseUploadResponse(json) {
  const url = json && typeof json.url === 'string' ? json.url : ''
  const match = ATTACHMENT_URL.exec(url)
  if (!match) throw new Error('upload response did not contain a github.com/user-attachments/assets URL')
  return { url, id: match[1] }
}

export const UPSTREAM = 'slax-lab/slax-reader'
export const MAX_BYTES = 10 * 1024 * 1024
const PUSH_ROLES = new Set(['ADMIN', 'MAINTAIN', 'WRITE'])
// Same rule as the format module's group id.
const ID = /^[a-z0-9][a-z0-9-]{0,39}$/
const SHA = /^[0-9a-f]{40}$/
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/

/** Media family each role must carry. */
export const ROLE_MEDIA = { before: 'image', after: 'image', recording: 'video' }

export const FILE_TYPES = {
  '.png': { contentType: 'image/png', media: 'image' },
  '.jpg': { contentType: 'image/jpeg', media: 'image' },
  '.jpeg': { contentType: 'image/jpeg', media: 'image' },
  '.mp4': { contentType: 'video/mp4', media: 'video' },
}

/**
 * Hosts an anonymous media probe may be redirected to. Only the S3 host observed
 * and reviewed in the fork trial (validation.md section 1) is listed; any other
 * redirect is reported as an unsafe destination, not followed.
 */
export const MEDIA_HOSTS = new Set(['github-production-user-asset-6210df.s3.amazonaws.com'])
/** Hosts GitHub uses for media in rendered body_html. */
export const RENDER_HOSTS = new Set(['private-user-images.githubusercontent.com', 'github.com'])

const GROUP_KEYS = new Set(['id', 'kind', 'title', 'state', 'theme', 'width', 'change', 'beforeSource', 'files', 'publicClearance'])
const TEXT_LIMITS = { title: 100, state: 120, theme: 40, width: 40, change: 300, beforeSource: 120 }
// Caption text goes into Markdown next to HTML comments and image alt text.
// Characters that could open markup, comments, links, tables or emphasis are refused.
const UNSAFE_TEXT = /[\u0000-\u001f\u007f<>[\]|*`\\]/
const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

export function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex')
}

/** Content type from the leading bytes, or undefined. */
export function sniff(bytes) {
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(PNG_SIG)) return 'image/png'
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg'
  if (bytes.length >= 12 && bytes.subarray(4, 8).toString('latin1') === 'ftyp') return 'video/mp4'
  return undefined
}

/** True when an MP4 carries an H.264 (avc1) sample entry, which browsers play inline. */
export function isH264(bytes) {
  return bytes.includes(Buffer.from('avc1', 'latin1'))
}

function checkText(errors, where, name, value, required) {
  if (value === undefined && !required) return undefined
  if (name === 'width' && Number.isInteger(value) && value > 0) return `${value}px`
  if (typeof value !== 'string' || !value.trim()) { errors.push(`${where}: ${name} must be a non-empty string`); return undefined }
  const text = value.trim()
  if (text.length > TEXT_LIMITS[name]) errors.push(`${where}: ${name} is longer than ${TEXT_LIMITS[name]} characters`)
  if (UNSAFE_TEXT.test(text)) errors.push(`${where}: ${name} contains a line break or one of < > [ ] | * \` \\`)
  return text
}

/** Resolve a manifest file path; returns the absolute path or an error string. */
function resolveFile(manifestDir, rel, fs) {
  if (typeof rel !== 'string' || !rel || rel.includes('\0')) return { error: 'path must be a non-empty string' }
  if (isAbsolute(rel)) return { error: 'path must be relative to the manifest' }
  if (rel.split(/[\\/]/).includes('..')) return { error: 'path must not contain ".."' }
  const root = fs.realpathSync(manifestDir)
  const abs = resolve(root, rel)
  if (!abs.startsWith(root + sep)) return { error: 'path escapes the manifest directory' }
  let st
  try { st = fs.lstatSync(abs) } catch { return { error: 'file does not exist' } }
  if (!st.isFile()) return { error: st.isSymbolicLink() ? 'symbolic links are not allowed' : 'not a regular file' }
  if (fs.realpathSync(abs) !== abs) return { error: 'path goes through a symbolic link' }
  return { abs, size: st.size }
}

/**
 * Validate a manifest and every file it names. Nothing is uploaded here; the
 * caller must not write anything unless errors is empty.
 * Returns { groups, errors, warnings }; each group has files[role] =
 * { rel, abs, size, sha256, contentType, ext, bytes }.
 */
export function validateManifest(manifest, { manifestDir, fs = nodeFs } = {}) {
  const errors = []
  const warnings = []
  const groups = []
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) return { groups, errors: ['manifest must be a JSON object'], warnings }
  for (const k of Object.keys(manifest)) if (k !== 'groups') errors.push(`manifest: unknown key "${k}"`)
  if (!Array.isArray(manifest.groups) || manifest.groups.length === 0) return { groups, errors: [...errors, 'manifest: groups must be a non-empty array'], warnings }
  if (manifest.groups.length > 3) warnings.push(`${manifest.groups.length} groups; more than three needs a stated reason in the PR`)
  const ids = new Set()
  manifest.groups.forEach((g, i) => {
    let where = `group ${i + 1}`
    if (!g || typeof g !== 'object' || Array.isArray(g)) { errors.push(`${where}: must be an object`); return }
    if (!ID.test(g.id ?? '')) errors.push(`${where}: id must match ${ID}`)
    else if (g.id === 'all') errors.push(`${where}: id "all" is reserved for waivers`)
    else {
      where = `group ${g.id}`
      if (ids.has(g.id)) errors.push(`${where}: duplicate id`)
      ids.add(g.id)
    }
    for (const k of Object.keys(g)) if (!GROUP_KEYS.has(k)) errors.push(`${where}: unknown key "${k}"`)
    if (!GROUP_KINDS.includes(g.kind)) { errors.push(`${where}: kind must be one of ${GROUP_KINDS.join(', ')}`); return }
    if (g.publicClearance !== true) errors.push(`${where}: publicClearance must be true; only synthetic or cleared public content may be published`)
    const out = { id: g.id, kind: g.kind, files: {} }
    for (const name of ['title', 'state', 'theme', 'width', 'change']) out[name] = checkText(errors, where, name, g[name], true)
    out.beforeSource = checkText(errors, where, 'beforeSource', g.beforeSource, false)
    if (out.beforeSource !== undefined && !REQUIRED_ROLES[g.kind].includes('before')) errors.push(`${where}: beforeSource applies only to groups with a before image`)
    const files = g.files
    if (!files || typeof files !== 'object' || Array.isArray(files)) { errors.push(`${where}: files must be an object`); return }
    const required = REQUIRED_ROLES[g.kind]
    for (const role of Object.keys(files)) if (!required.includes(role)) errors.push(`${where}: role "${role}" does not belong to a ${g.kind} group (expected ${required.join(', ')})`)
    for (const role of required) {
      const rel = files[role]
      if (rel === undefined) { errors.push(`${where}: missing ${role} file`); continue }
      const label = `${where} ${role}`
      const r = resolveFile(manifestDir, rel, fs)
      if (r.error) { errors.push(`${label}: ${r.error}`); continue }
      const ext = extname(r.abs).toLowerCase()
      const type = FILE_TYPES[ext]
      if (!type) { errors.push(`${label}: unsupported file type ${ext || '(none)'}; use .png, .jpg or .mp4`); continue }
      if (type.media !== ROLE_MEDIA[role]) { errors.push(`${label}: a ${role} must be ${ROLE_MEDIA[role] === 'image' ? 'a .png or .jpg image' : 'an .mp4 recording'}`); continue }
      if (r.size === 0) { errors.push(`${label}: empty file`); continue }
      if (r.size > MAX_BYTES) { errors.push(`${label}: larger than ${MAX_BYTES} bytes`); continue }
      const bytes = fs.readFileSync(r.abs)
      if (sniff(bytes) !== type.contentType) { errors.push(`${label}: content is not ${type.contentType}`); continue }
      if (type.media === 'video' && !isH264(bytes)) { errors.push(`${label}: recording must be H.264 (avc1) so browsers play it inline`); continue }
      out.files[role] = { rel, abs: r.abs, size: r.size, sha256: sha256(bytes), contentType: type.contentType, ext: ext === '.jpeg' ? '.jpg' : ext, bytes }
    }
    if (out.files.before && out.files.after && out.files.before.sha256 === out.files.after.sha256) {
      errors.push(`${where}: before and after are byte-identical`)
    }
    groups.push(out)
  })
  return { groups, errors, warnings }
}

/** Blockers that come from the pull request itself. */
export function checkPull(pull, { allowReady = false } = {}) {
  const blockers = []
  if (pull.baseRepo !== UPSTREAM) blockers.push(`pull request #${pull.number} is not on ${UPSTREAM}`)
  if (pull.state !== 'open') blockers.push(`pull request #${pull.number} is ${pull.state}, not open`)
  if (!pull.draft && !allowReady) blockers.push(`pull request #${pull.number} is not a draft; publish to a draft as staging, or pass --allow-ready (review is still never requested)`)
  if (!SHA.test(pull.headSha ?? '')) blockers.push('pull request head sha could not be read')
  return blockers
}

/**
 * Choose where assets are uploaded. upstream / head: { fullName, id,
 * visibility, isFork, parentFullName, viewerPermission } as read from GitHub
 * (head may be undefined when the head repository is gone).
 * Returns { transport: 'upstream'|'fork', repositoryId, repo } or { blocker }.
 * Never broadens access: an unknown or read-only role is a blocker.
 */
export function selectTarget({ upstream, head }) {
  if (!upstream || !Number.isInteger(upstream.id)) return { blocker: `${UPSTREAM} could not be read; is gh authenticated (gh auth status)?` }
  if (PUSH_ROLES.has(upstream.viewerPermission)) return { transport: 'upstream', repositoryId: upstream.id, repo: upstream.fullName }
  const why = []
  if (!head) why.push('the pull request head repository could not be read')
  else {
    if (head.fullName === upstream.fullName) why.push('the head branch is on the upstream repository')
    if (!head.isFork || head.parentFullName !== upstream.fullName) why.push(`${head.fullName} is not a fork of ${upstream.fullName}`)
    if (head.visibility !== 'public') why.push(`${head.fullName} is not public`)
    if (!PUSH_ROLES.has(head.viewerPermission)) why.push(`you cannot push to ${head.fullName} (${head.viewerPermission || 'no access'})`)
    if (!Number.isInteger(head.id)) why.push(`${head.fullName} id could not be read`)
  }
  if (why.length === 0) return { transport: 'fork', repositoryId: head.id, repo: head.fullName }
  return { blocker: `no upload target: you cannot push to ${upstream.fullName} (${upstream.viewerPermission || 'no access'}) and ${why.join('; ')}. Ask a maintainer; do not widen access.` }
}

function endSentence(text) {
  return /[.!?]$/.test(text) ? text : `${text}.`
}

/** The bold caption line of a group. */
export function caption(g) {
  let line = `**${g.title}** ${g.state}, ${g.theme}, ${g.width}. ${endSentence(g.change)}`
  if (g.beforeSource) line += ` Before from ${g.beforeSource.replace(/[.!?]+$/, '')}.`
  return line
}

/** Render one group. media: { role: canonical attachment URL }. */
export function renderGroup(g, media, head) {
  const lines = [caption(g), '', groupMarker({ id: g.id, kind: g.kind, head, media }), '']
  if (g.kind === 'changed') {
    lines.push('| Before | After |', '| --- | --- |', `| ![${g.title} before](${media.before}) | ![${g.title} after](${media.after}) |`)
  } else if (g.kind === 'added') {
    lines.push(`![${g.title} after](${media.after})`)
  } else if (g.kind === 'removed') {
    lines.push(`![${g.title} before](${media.before})`)
  } else {
    // A bare attachment URL on its own line is what GitHub turns into a player.
    lines.push(media.recording)
  }
  return lines.join('\n')
}

/** Render the whole managed region. mediaById: { groupId: { role: url } }. */
export function renderRegion(groups, mediaById, head) {
  return [REGION_START, '', groups.map((g) => renderGroup(g, mediaById[g.id], head)).join('\n\n'), '', REGION_END].join('\n')
}

/** Deterministic placeholder attachment URL used only in preview output. */
export function placeholderUrl(fileSha) {
  const s = fileSha
  return `https://github.com/user-attachments/assets/${s.slice(0, 8)}-${s.slice(8, 12)}-4${s.slice(13, 16)}-8${s.slice(17, 20)}-${s.slice(20, 32)}`
}

/**
 * Check the body can take the region and build the new body.
 * Returns { blockers, newBody, existing } where existing are the groups of the
 * current managed region (empty when there is none).
 */
export function planBody(body, region) {
  const text = String(body ?? '').replace(/\r\n/g, '\n')
  if (keyVisualsSection(text) === undefined) return { blockers: ['the pull request body has no "## Key visuals" section; restore it from the template'], existing: [] }
  if (notApplicableReason(text) !== undefined) return { blockers: ['Key visuals says "n/a"; remove that declaration before publishing visuals'], existing: [] }
  const parsed = parseRegion(text)
  if (parsed.errors.some((e) => /unbalanced|malformed|duplicate/.test(e))) {
    return { blockers: [`the managed Key visuals region is ambiguous (${parsed.errors.join('; ')}); fix it by hand first`], existing: [] }
  }
  try {
    return { blockers: [], newBody: replaceRegion(text, region), existing: parsed.groups }
  } catch (e) {
    return { blockers: [e.message], existing: [] }
  }
}

/** How each group compares with the region already in the body. */
export function groupChanges(existing, groups, mediaById, head) {
  const old = new Map(existing.map((g) => [g.id, g]))
  const out = groups.map((g) => {
    const prev = old.get(g.id)
    if (!prev) return { id: g.id, change: 'added' }
    const same = prev.kind === g.kind && prev.head === head
      && REQUIRED_ROLES[g.kind].every((r) => prev.media[r] === assetIdOf(mediaById[g.id][r]))
    return { id: g.id, change: same ? 'unchanged' : 'replaced' }
  })
  const ids = new Set(groups.map((g) => g.id))
  return { groups: out, dropped: existing.filter((g) => !ids.has(g.id)).map((g) => g.id) }
}

function regionSpan(text) {
  const range = keyVisualsRange(text)
  if (!range) return undefined
  const a = text.indexOf(REGION_START, range[0])
  if (a < 0 || a >= range[1]) return undefined
  const b = text.indexOf(REGION_END, a)
  if (b < 0 || b >= range[1]) return undefined
  return [a, b + REGION_END.length]
}

function withoutRegion(text) {
  const span = regionSpan(text)
  return span ? text.slice(0, span[0]) + text.slice(span[1]) : text
}

/**
 * Compare the body read at the start with the body read right before PATCH.
 * Returns 'none', 'region' (only the managed region changed) or 'outside'.
 */
export function compareBodies(first, latest) {
  const a = String(first ?? '').replace(/\r\n/g, '\n')
  const b = String(latest ?? '').replace(/\r\n/g, '\n')
  if (a === b) return 'none'
  return withoutRegion(a) === withoutRegion(b) ? 'region' : 'outside'
}

// ---- local state: reuse uploads across reruns ------------------------------

export function stateKey({ head, repositoryId, fileSha }) {
  return `${head}:${repositoryId}:${fileSha}`
}

export function emptyState(pr) {
  return { version: 1, pr, assets: {} }
}

/** A previously uploaded asset for this file, or undefined. */
export function findReusable(state, { head, repositoryId, fileSha, reuseUnchanged = false }) {
  const exact = state.assets[stateKey({ head, repositoryId, fileSha })]
  if (exact) return exact
  if (!reuseUnchanged) return undefined
  return Object.values(state.assets).find((a) => a.repositoryId === repositoryId && a.fileSha === fileSha)
}

// ---- read-back --------------------------------------------------------------

/** Asset ids GitHub rendered as images and as videos, from allowed hosts only. */
export function renderedMediaIds(bodyHtml) {
  const images = new Set()
  const videos = new Set()
  for (const m of String(bodyHtml ?? '').matchAll(/<(img|video|source)\b([^>]*)>/gi)) {
    const target = m[1].toLowerCase() === 'img' ? images : videos
    for (const a of m[2].matchAll(/\s(?:src|data-canonical-src)\s*=\s*"([^"]*)"/gi)) {
      let u
      try { u = new URL(a[1].replace(/&amp;/g, '&')) } catch { continue }
      if (u.protocol !== 'https:' || !RENDER_HOSTS.has(u.hostname)) continue
      if (u.hostname === 'github.com' && !u.pathname.startsWith('/user-attachments/assets/')) continue
      const id = UUID.exec(u.pathname)?.[0]
      if (id) target.add(id)
    }
  }
  return { images, videos }
}

/**
 * Check the raw Markdown and the rendered HTML for every expected group.
 * expected: [{ id, kind, head, media: { role: url } }]
 * Returns [{ id, raw: bool, rendered: bool, problems: [] }].
 */
export function verifyBody({ body, bodyHtml, expected }) {
  const parsed = parseRegion(body)
  const regionText = (() => {
    const t = String(body ?? '').replace(/\r\n/g, '\n')
    const span = regionSpan(t)
    return span ? stripComments(t.slice(span[0], span[1])) : ''
  })()
  const { images, videos } = renderedMediaIds(bodyHtml)
  return expected.map((g) => {
    const problems = []
    if (!parsed.present) problems.push('managed region is missing')
    else if (parsed.errors.length) problems.push(...parsed.errors)
    const found = parsed.groups.find((p) => p.id === g.id)
    if (parsed.present && !found) problems.push('group marker is missing')
    let rendered = true
    for (const role of REQUIRED_ROLES[g.kind]) {
      const id = assetIdOf(g.media[role])
      if (found && (found.kind !== g.kind || found.head !== g.head || found.media[role] !== id)) problems.push(`${role} marker does not match`)
      if (!regionText.includes(g.media[role])) problems.push(`${role} URL is not in the Markdown`)
      const set = role === 'recording' ? videos : images
      if (!set.has(id)) { rendered = false; problems.push(`${role} is not rendered as ${role === 'recording' ? 'a video' : 'an image'}`) }
    }
    const raw = !problems.some((p) => !/is not rendered/.test(p))
    return { id: g.id, raw, rendered, problems }
  })
}

// ---- anonymous media probe -------------------------------------------------

function hostOf(url) {
  try { return new URL(url).hostname } catch { return '' }
}

/**
 * Probe one asset as an anonymous reader. fetchHop(url) performs one GET
 * without credentials and without following redirects and resolves to
 * { code, contentType, location, size, sha256 } or { error, curlExit }.
 * Each redirect hop is validated against MEDIA_HOSTS before it is fetched.
 * Returns { status, code?, contentType?, host?, retryable } with no URLs that
 * carry signatures.
 */
export async function probeAsset({ url, media, fileSha }, { fetchHop, maxHops = 3 }) {
  if (!assetIdOf(url)) return { status: 'unsafe-destination', retryable: false }
  let current = url
  for (let hop = 0; hop <= maxHops; hop++) {
    const r = await fetchHop(current)
    const host = hostOf(current)
    if (r.error) return r.curlExit === 63 ? { status: 'too-large', host, retryable: false } : { status: 'temporary', host, retryable: true }
    if (r.code >= 300 && r.code < 400) {
      let next
      try { next = new URL(r.location, current) } catch { return { status: 'unsafe-destination', code: r.code, host, retryable: false } }
      const allowed = next.protocol === 'https:' && (MEDIA_HOSTS.has(next.hostname)
        || (next.hostname === 'github.com' && next.pathname.startsWith('/user-attachments/assets/')))
      if (!allowed) return { status: 'unsafe-destination', code: r.code, host: next.hostname, retryable: false }
      current = next.href
      continue
    }
    if (r.code === 200) {
      const type = String(r.contentType ?? '').split(';')[0].trim().toLowerCase()
      if (!type.startsWith(`${media}/`)) return { status: 'non-media', code: 200, contentType: type, host, retryable: false }
      if (!(r.size > 0)) return { status: 'empty', code: 200, contentType: type, host, retryable: false }
      if (fileSha && r.sha256 !== fileSha) return { status: 'content-mismatch', code: 200, contentType: type, host, retryable: false }
      return { status: 'ok', code: 200, contentType: type, host, retryable: false }
    }
    if ([401, 403, 404, 410].includes(r.code)) return { status: 'missing', code: r.code, host, retryable: false }
    if (r.code === 0 || r.code === 429 || r.code >= 500) return { status: 'temporary', code: r.code, host, retryable: true }
    return { status: 'unexpected-status', code: r.code, host, retryable: false }
  }
  return { status: 'too-many-redirects', retryable: false }
}

/** probeAsset with bounded retries for temporary failures only. */
export async function probeWithRetry(asset, { fetchHop, sleep, delays = [2000, 5000] }) {
  let r = await probeAsset(asset, { fetchHop })
  for (const d of delays) {
    if (!r.retryable) break
    await sleep(d)
    r = await probeAsset(asset, { fetchHop })
  }
  return r
}

/** Remove query strings and anything token-shaped from diagnostic text. */
export function sanitize(text) {
  return String(text ?? '')
    .replace(/(https?:\/\/[^\s?"'<>]+)\?[^\s"'<>]*/g, '$1?…')
    .replace(/\b(gh[pousr]_[A-Za-z0-9]{10,}|github_pat_[A-Za-z0-9_]{10,})\b/g, '[redacted]')
    .slice(0, 600)
}

// ---- orchestration ----------------------------------------------------------

function filesOf(group) {
  return REQUIRED_ROLES[group.kind].map((role) => ({ role, ...group.files[role] }))
}

function planGroups(groups, state, target, head, reuseUnchanged) {
  const mediaById = {}
  const files = []
  for (const g of groups) {
    mediaById[g.id] = {}
    for (const f of filesOf(g)) {
      const reuse = target.repositoryId ? findReusable(state, { head, repositoryId: target.repositoryId, fileSha: f.sha256, reuseUnchanged }) : undefined
      mediaById[g.id][f.role] = reuse ? reuse.url : placeholderUrl(f.sha256)
      files.push({ group: g.id, role: f.role, file: f.rel, bytes: f.size, type: f.contentType, action: reuse ? 'reuse' : 'upload', reused: !!reuse })
    }
  }
  return { mediaById, files }
}

/**
 * Preview or publish. opts: { pr, manifest, manifestDir, publish, allowReady,
 * expectedHead, reuseUnchanged }. deps: { github, state, fetchHop, sleep, fs, now }
 * github: { readPull(pr), readRepo(fullName), readPullFull(pr),
 *          uploadAsset({ path, name, contentType, repositoryId }), patchBody(pr, body) }
 * state: { load(pr), save(pr, state) }
 * Resolves to { exitCode, result, section? }.
 *   exitCode 0: preview ready or publication verified
 *   exitCode 2: invalid input or blocker, nothing written
 *   exitCode 1: failure after a write, or verification failed
 */
export async function run(opts, deps) {
  const { pr, manifest, manifestDir, publish = false, allowReady = false, expectedHead, reuseUnchanged = false } = opts
  const { github } = deps
  const blocked = (stage, problems, extra = {}) => ({ exitCode: 2, result: { mode: publish ? 'publish' : 'preview', status: 'blocked', stage, problems: problems.map(sanitize), writes: 0, ...extra } })

  if (!Number.isInteger(pr) || pr <= 0) return blocked('input', ['--pr must be a positive pull request number'])
  const v = validateManifest(manifest, { manifestDir, fs: deps.fs ?? nodeFs })
  if (v.errors.length) return blocked('manifest', v.errors)

  let pull, upstream, head
  try {
    pull = await github.readPull(pr)
    upstream = await github.readRepo(UPSTREAM)
    if (pull.headRepo === upstream.fullName) head = upstream
    else if (pull.headRepo) head = await github.readRepo(pull.headRepo).catch(() => undefined)
  } catch (e) {
    return blocked('read', [`could not read the pull request or repositories through gh (is gh authenticated? run gh auth status): ${e.message}`])
  }
  const problems = checkPull(pull, { allowReady })
  if (expectedHead && expectedHead !== pull.headSha) problems.push(`pull request head is ${pull.headSha}, not the expected ${expectedHead}; re-capture or reconfirm`)
  const target = selectTarget({ upstream, head })
  if (target.blocker) problems.push(target.blocker)
  const state = (await deps.state.load(pr)) ?? emptyState(pr)
  const planned = planGroups(v.groups, state, target, pull.headSha, reuseUnchanged)
  let region, plan
  if (SHA.test(pull.headSha ?? '')) {
    region = renderRegion(v.groups, planned.mediaById, pull.headSha)
    plan = planBody(pull.body, region)
    problems.push(...plan.blockers)
  }
  const summary = {
    pr, url: pull.htmlUrl, head: pull.headSha, draft: pull.draft,
    target: target.blocker ? undefined : { transport: target.transport, repo: target.repo },
    files: planned.files.map(({ reused, ...f }) => f),
    ...(plan && !plan.blockers.length ? groupChanges(plan.existing, v.groups, planned.mediaById, pull.headSha) : {}),
    warnings: v.warnings,
  }
  if (problems.length) return blocked('plan', problems, summary)
  if (!publish) {
    return { exitCode: 0, section: region, result: { mode: 'preview', status: 'ready', ...summary, note: 'Nothing was uploaded or edited. Files marked upload show placeholder ids. Re-run with --publish to write.' } }
  }

  // Publish: upload what is not reusable, saving state after every upload so a
  // rerun with the same inputs never uploads the same file twice.
  const mediaById = {}
  let uploads = 0
  for (const g of v.groups) {
    mediaById[g.id] = {}
    for (const f of filesOf(g)) {
      const reuse = findReusable(state, { head: pull.headSha, repositoryId: target.repositoryId, fileSha: f.sha256, reuseUnchanged })
      if (reuse) { mediaById[g.id][f.role] = reuse.url; continue }
      let asset
      try {
        asset = parseUploadResponse(await github.uploadAsset({ path: f.abs, name: `${g.id}-${f.role}${f.ext}`, contentType: f.contentType, repositoryId: target.repositoryId }))
      } catch (e) {
        return { exitCode: 1, result: { mode: 'publish', status: 'failed', stage: 'upload', group: g.id, role: f.role, uploads, message: sanitize(e.message),
          next: 'The body was not edited. Re-run the same command; completed uploads are reused. Do not request review.' } }
      }
      uploads++
      state.assets[stateKey({ head: pull.headSha, repositoryId: target.repositoryId, fileSha: f.sha256 })] = {
        url: asset.url, id: asset.id, repositoryId: target.repositoryId, head: pull.headSha, fileSha: f.sha256, uploadedAt: (deps.now ?? (() => new Date().toISOString()))(),
      }
      await deps.state.save(pr, state)
      mediaById[g.id][f.role] = asset.url
    }
  }
  region = renderRegion(v.groups, mediaById, pull.headSha)

  // Concurrency guard: re-read right before writing.
  let latest
  try { latest = await github.readPull(pr) } catch (e) {
    return { exitCode: 1, result: { mode: 'publish', status: 'failed', stage: 'reread', uploads, message: sanitize(e.message), next: 'The body was not edited. Re-run the same command.' } }
  }
  const stop = []
  if (latest.headSha !== pull.headSha) stop.push(`the head moved from ${pull.headSha} to ${latest.headSha}; reconfirm the captures for the new head and re-run`)
  const edit = compareBodies(pull.body, latest.body)
  if (edit === 'outside') stop.push('someone edited the pull request body outside the Key visuals region since it was read; nothing was overwritten, re-run to merge with their edit')
  if (edit === 'region') stop.push('the Key visuals region changed since it was read (another publish?); nothing was overwritten, re-run')
  stop.push(...checkPull(latest, { allowReady }))
  const finalPlan = planBody(latest.body, region)
  stop.push(...finalPlan.blockers)
  if (stop.length) {
    return { exitCode: 1, result: { mode: 'publish', status: 'stopped', stage: 'concurrency', uploads, problems: stop.map(sanitize), next: 'The body was not edited. Do not request review.' } }
  }
  let patched = false
  if (finalPlan.newBody !== String(latest.body ?? '').replace(/\r\n/g, '\n')) {
    try { await github.patchBody(pr, finalPlan.newBody); patched = true } catch (e) {
      return { exitCode: 1, result: { mode: 'publish', status: 'failed', stage: 'patch', uploads, message: sanitize(e.message),
        next: 'The edit result is unknown. Re-run the same command; it reads the pull request first and reuses the uploads. Do not request review.' } }
    }
  }

  // Independent read-back: rendered body, then anonymous media fetches.
  const expected = v.groups.map((g) => ({ id: g.id, kind: g.kind, head: pull.headSha, media: mediaById[g.id] }))
  let full
  try { full = await github.readPullFull(pr) } catch (e) {
    return { exitCode: 1, result: { mode: 'publish', status: 'failed', stage: 'readback', uploads, patched, message: sanitize(e.message), next: 'Re-run the same command to verify. Do not request review.' } }
  }
  const bodyChecks = verifyBody({ body: full.body, bodyHtml: full.bodyHtml, expected })
  const groups = []
  for (const g of v.groups) {
    const check = bodyChecks.find((c) => c.id === g.id)
    const media = []
    for (const f of filesOf(g)) {
      const r = await probeWithRetry({ url: mediaById[g.id][f.role], media: ROLE_MEDIA[f.role], fileSha: f.sha256 }, { fetchHop: deps.fetchHop, sleep: deps.sleep ?? (async () => {}) })
      const { retryable, ...rest } = r
      media.push({ role: f.role, asset: assetIdOf(mediaById[g.id][f.role]), ...rest })
    }
    const ok = check.raw && check.rendered && media.every((m) => m.status === 'ok')
    groups.push({ id: g.id, kind: g.kind, ok, raw: check.raw, rendered: check.rendered, problems: check.problems, media })
  }
  const missing = groups.filter((g) => !g.ok).map((g) => g.id)
  const verified = missing.length === 0
  // An asset that did not load or did not match is never reused: drop its state
  // entry so the documented retry uploads a fresh one instead of looping.
  let dropped = 0
  for (const g of v.groups) {
    const result = groups.find((x) => x.id === g.id)
    for (const f of filesOf(g)) {
      const probe = result?.media.find((m) => m.role === f.role)
      if (probe && probe.status !== 'ok') {
        // Drop every entry for this file in this repository, including one
        // reused from an older head with --reuse-unchanged.
        for (const [key, asset] of Object.entries(state.assets)) {
          if (asset.repositoryId === target.repositoryId && asset.fileSha === f.sha256) { delete state.assets[key]; dropped++ }
        }
      }
    }
  }
  if (dropped) await deps.state.save(pr, state)
  return {
    exitCode: verified ? 0 : 1,
    result: {
      mode: 'publish', status: verified ? 'verified' : 'unverified', pr, url: pull.htmlUrl, head: pull.headSha,
      target: { transport: target.transport, repo: target.repo }, uploads, patched, groups, missing,
      next: verified
        ? 'All groups verified. A human may now continue the readiness steps; this tool never requests review or marks the pull request ready.'
        : `Groups not verified: ${missing.join(', ')}. Do not request review or mark ready. Re-run the same command to retry; if it keeps failing, report the blocker and the missing groups.`,
    },
  }
}
