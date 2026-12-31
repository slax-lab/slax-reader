// Fork visual-evidence transport probe (OpenSpec change deliver-pr-visual-evidence, tasks 1.1–1.3).
//
// Proves, once, that an author who can push only to an existing public fork can
// show images and a recording inline in an upstream pull request, using the same
// upload endpoint GitHub CLI uses, scoped to the fork's repository id.
//
// Pure functions live here so they can be tested without network access. The
// CLI in fork-visual-probe.mjs performs the side effects.

export const ALLOWED_TYPES = {
  '.png': { contentType: 'image/png', kind: 'image', maxBytes: 10 * 1024 * 1024 },
  '.jpg': { contentType: 'image/jpeg', kind: 'image', maxBytes: 10 * 1024 * 1024 },
  '.jpeg': { contentType: 'image/jpeg', kind: 'image', maxBytes: 10 * 1024 * 1024 },
  '.mp4': { contentType: 'video/mp4', kind: 'video', maxBytes: 10 * 1024 * 1024 },
}

const PUSH_ROLES = new Set(['ADMIN', 'MAINTAIN', 'WRITE'])
const ATTACHMENT_URL = /^https:\/\/github\.com\/user-attachments\/assets\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g

export const MARK_START = '<!-- visual-probe:start -->'
export const MARK_END = '<!-- visual-probe:end -->'

/** Classify a file by extension and size; throws on anything not allowed. */
export function classifyFile(name, size) {
  const dot = name.lastIndexOf('.')
  const ext = dot < 0 ? '' : name.slice(dot).toLowerCase()
  const type = ALLOWED_TYPES[ext]
  if (!type) throw new Error(`${name}: unsupported file type`)
  if (!Number.isInteger(size) || size <= 0) throw new Error(`${name}: empty file`)
  if (size > type.maxBytes) throw new Error(`${name}: larger than ${type.maxBytes} bytes`)
  return type
}

/**
 * Check the preconditions the trial depends on. Every input is a value already
 * read from GitHub; nothing here talks to the network.
 *
 * upstream / fork: { fullName, id, visibility, isFork, parentFullName, hasIssues, viewerPermission }
 */
export function preflight({ upstream, fork }) {
  const problems = []
  if (!upstream || !fork) return ['upstream or fork repository could not be read']
  if (PUSH_ROLES.has(upstream.viewerPermission)) {
    problems.push(`you can push to ${upstream.fullName} (${upstream.viewerPermission}); the trial needs an account without upstream write access`)
  }
  if (!PUSH_ROLES.has(fork.viewerPermission)) {
    problems.push(`you cannot push to ${fork.fullName} (${fork.viewerPermission || 'none'})`)
  }
  if (!fork.isFork || fork.parentFullName !== upstream.fullName) {
    problems.push(`${fork.fullName} is not a fork of ${upstream.fullName}`)
  }
  if (fork.visibility !== 'public') problems.push(`${fork.fullName} is not public`)
  if (fork.hasIssues !== false) problems.push(`${fork.fullName} has Issues enabled; the trial needs Issues disabled`)
  return problems
}

/** Validate an upload response and return the canonical URL and its asset id. */
export function parseUploadResponse(json) {
  const url = json && typeof json.url === 'string' ? json.url : ''
  const match = ATTACHMENT_URL.exec(url)
  if (!match) throw new Error('upload response did not contain a github.com/user-attachments/assets URL')
  return { url, id: match[1] }
}

/** Build the upload endpoint URL for one file. */
export function uploadUrl({ name, contentType, repositoryId }) {
  if (!Number.isInteger(repositoryId) || repositoryId <= 0) throw new Error('invalid repository id')
  const q = new URLSearchParams({ name, content_type: contentType, repository_id: String(repositoryId) })
  return `https://uploads.github.com/user-attachments/assets?${q}`
}

/**
 * Render the probe section. groups: [{ title, caption, before: {url}, after: {url} }]
 * video: { url, caption }
 */
export function renderSection({ groups, video }) {
  const lines = [MARK_START, '### Visual delivery probe (synthetic data)', '']
  for (const g of groups) {
    lines.push(`**${g.title}** ${g.caption}`, '', '| Before | After |', '| --- | --- |')
    lines.push(`| ![${g.title} before](${g.before.url}) | ![${g.title} after](${g.after.url}) |`, '')
  }
  if (video) lines.push(`**Recording.** ${video.caption}`, '', video.url, '')
  lines.push(MARK_END)
  return lines.join('\n')
}

/** Replace the marked section in a body, or append it. Rejects duplicated markers. */
export function replaceSection(body, section) {
  const text = body ?? ''
  const starts = text.split(MARK_START).length - 1
  const ends = text.split(MARK_END).length - 1
  if (starts !== ends || starts > 1) throw new Error('pull request body has unbalanced or repeated probe markers')
  if (starts === 0) return text ? `${text.trimEnd()}\n\n${section}\n` : `${section}\n`
  const a = text.indexOf(MARK_START)
  const b = text.indexOf(MARK_END) + MARK_END.length
  return text.slice(0, a) + section + text.slice(b)
}

/**
 * Compare intended assets with GitHub's rendered HTML. GitHub rewrites image
 * URLs to signed hosts, so match by asset id rather than by literal URL.
 * Returns { images: {expected, rendered, missing}, video: {...} }.
 */
export function checkRendered({ bodyHtml, images, video }) {
  const html = bodyHtml ?? ''
  const idsIn = (re) => new Set([...html.matchAll(re)].flatMap((m) => m[0].match(UUID) ?? []))
  const imgIds = idsIn(/<img\b[^>]*>/gi)
  const vidIds = idsIn(/<(?:video|source)\b[^>]*>/gi)
  const missingImages = images.filter((a) => !imgIds.has(a.id)).map((a) => a.id)
  const result = { images: { expected: images.length, rendered: images.length - missingImages.length, missing: missingImages } }
  if (video) {
    const ok = vidIds.has(video.id)
    result.video = { expected: 1, rendered: ok ? 1 : 0, missing: ok ? [] : [video.id] }
  }
  return result
}

/** True when every intended asset was found. */
export function renderedComplete(r) {
  return r.images.missing.length === 0 && (!r.video || r.video.missing.length === 0)
}
