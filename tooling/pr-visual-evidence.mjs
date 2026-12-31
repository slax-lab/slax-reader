// The "PR visual evidence" check (OpenSpec change deliver-pr-visual-evidence,
// tasks 3.1-3.5; design decisions 3, 4 and 5).
//
// It reports one check run named "PR visual evidence" on the pull request's
// head commit: success for verified delivery, justified non-applicability,
// exempt promotion/sync-back pull requests, changes without a visible surface
// and valid maintainer waivers; failure for missing, stale or unloadable media,
// a questionable "n/a" claim, and any assessment error ("Check error").
//
// Trust model: the workflow runs from the default branch on metadata events and
// never checks out or runs pull request code. Everything is read through the
// API from the LIVE pull request, never from the event payload. Public media
// probes are anonymous and separate from GitHub metadata reads; they follow
// only reviewed HTTPS hosts and are bounded in redirects, bytes and time. Logs
// never contain the body, signed URLs or response bodies.
//
// The same module carries the watchdog decision (task 3.5), so a pull request
// whose check never reported gets a failure with a recovery action.
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  REQUIRED_ROLES,
  formatWaiverCommand,
  keyVisualsSection,
  notApplicableReason,
  parseRegion,
  parseWaiverCommand,
  renderedAttachmentId,
  resultId,
  resultPrefix,
  sectionFingerprint,
  stripComments
} from './pr-visuals-format.mjs'

export const checkName = 'PR visual evidence'
const api = 'https://api.github.com'
const repositoryPattern = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/
const shaPattern = /^[0-9a-f]{40}$/
const uuid = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
const maxSummaryLength = 60_000
const maxListPages = 30 // GitHub lists at most 3000 changed files per pull request
const maxListedFiles = 10
const maxAssets = 30

// totalMs bounds all media probes of one assessment, well inside the workflow's
// 15-minute timeout, so a body with many slow attachments still gets a result.
export const assetLimits = { maxBytes: 10 * 1024 * 1024, timeoutMs: 20_000, maxRedirects: 5, attempts: 2, totalMs: 6 * 60_000 }
export const watchdogThresholdMs = 45 * 60_000

// Same-repository promotion and sync-back pairs (docs/BRANCHING.md), as
// [head ref, base ref]. A fork branch with one of these names is a task PR,
// and so is every hotfix/* pull request.
export const exemptPairs = [['dev', 'beta'], ['beta', 'main'], ['main', 'beta'], ['beta', 'dev']]

// Placeholder reason in the proposed waiver command. A comment that still
// carries it was posted without a real decision and is ignored.
export const waiverReasonPlaceholder = '<why the missing visuals are acceptable>'
// "/visuals revoke" from a maintainer cancels every earlier waiver comment.
const revokePattern = /^\/visuals revoke(\s|$)/

/** The assessment could not finish; reported as "Check error", never success. */
export class CheckError extends Error {}

export class ApiError extends CheckError {
  constructor(message, status) {
    super(message)
    this.status = status
  }
}

/**
 * JSON GitHub client: request(path, { method, body, accept }) returns parsed
 * JSON and throws ApiError on any non-2xx answer. Same shape as the client in
 * pr-review-gate.mjs, plus an optional Accept override.
 */
export function githubClient(token, fetchImpl = fetch) {
  return async (path, { method = 'GET', body, accept = 'application/vnd.github+json' } = {}) => {
    let response
    try {
      response = await fetchImpl(`${api}${path}`, {
        method,
        headers: {
          Accept: accept,
          Authorization: `Bearer ${token}`,
          'X-GitHub-Api-Version': '2022-11-28',
          'User-Agent': 'slax-pr-visual-evidence',
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' })
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        redirect: 'error',
        signal: AbortSignal.timeout(30_000)
      })
    } catch {
      throw new ApiError('GitHub API request failed or timed out', 0)
    }
    const text = await response.text()
    if (!response.ok) throw new ApiError(`GitHub API request failed (HTTP ${response.status})`, response.status)
    if (!text) return undefined
    try {
      return JSON.parse(text)
    } catch {
      throw new ApiError('GitHub API returned an invalid response', response.status)
    }
  }
}

async function listAll(request, path) {
  const items = []
  for (let page = 1; page <= maxListPages; page++) {
    const separator = path.includes('?') ? '&' : '?'
    const batch = await request(`${path}${separator}per_page=100&page=${page}`)
    if (!Array.isArray(batch)) throw new CheckError('GitHub API returned an unexpected list response')
    items.push(...batch)
    if (batch.length < 100) return items
  }
  // GitHub caps these lists at 3000 items; a full last page is the whole list.
  // Changed files are checked against changed_files by the caller.
  return items
}

/** Read the live pull request, with the rendered body. */
export async function readPull(request, repository, number) {
  const pull = await request(`/repos/${repository}/pulls/${number}`, { accept: 'application/vnd.github.full+json' })
  const headSha = pull?.head?.sha
  const body = pull?.body ?? ''
  const bodyHtml = pull?.body_html ?? ''
  if (pull?.number !== number || !shaPattern.test(headSha ?? '') || typeof body !== 'string' || typeof bodyHtml !== 'string'
    || typeof pull.state !== 'string' || typeof pull.base?.ref !== 'string' || typeof pull.head?.ref !== 'string'
    || !repositoryPattern.test(pull.base?.repo?.full_name ?? '') || typeof pull.user?.login !== 'string'
    || !Number.isSafeInteger(pull.changed_files)) {
    throw new CheckError('GitHub API returned an incomplete pull request')
  }
  if (body.trim() && !bodyHtml.trim()) throw new CheckError('GitHub API returned no rendered body')
  return {
    number,
    state: pull.state,
    draft: pull.draft === true,
    headSha,
    headRef: pull.head.ref,
    // A deleted fork has no head repository; it is never the base repository.
    headRepo: pull.head.repo?.full_name ?? null,
    baseRef: pull.base.ref,
    baseRepo: pull.base.repo.full_name,
    author: pull.user.login,
    body,
    bodyHtml,
    changedFiles: pull.changed_files
  }
}

/**
 * Every changed path, renames counted under both names. A list shorter than
 * the pull request's changed_files count is incomplete and fails the check.
 */
export async function listChangedFiles(request, repository, number, expected) {
  const files = await listAll(request, `/repos/${repository}/pulls/${number}/files`)
  const paths = new Set()
  for (const file of files) {
    if (typeof file?.filename !== 'string' || !file.filename) throw new CheckError('GitHub API returned a changed file without a name')
    paths.add(file.filename)
    if (typeof file.previous_filename === 'string' && file.previous_filename) paths.add(file.previous_filename)
  }
  if (files.length !== expected) throw new CheckError(`The changed-file list is incomplete (${files.length} of ${expected} files)`)
  return [...paths]
}

const appPath = /^apps\/(web|extension|mobile)\//
// Visible by default: any change under a user-facing app needs key visuals or a
// justified n/a. Guessing visibility from file extensions missed native UI
// (Swift, Kotlin, XML layouts, HTML) and rendered content pages. Only paths that
// never ship to a user are excluded here.
const nonShippedPath = [
  /(^|\/)(tests?|__tests__|__mocks__|e2e|fixtures?)\//i, // test code and data
  /\.(test|spec|stories)\.[a-z]+$/i,
  /(^|\/)(README|AGENTS|CLAUDE|CHANGELOG)[^/]*\.md$/i, // developer docs
  /(^|\/)\.[^/]+(\/|$)/, // dotfiles and dot directories (.storybook, lint and editor config)
  /(^|\/)(__stories__|stories)\//i,
  /(^|\/)(tsconfig[^/]*\.json|(vitest|playwright|eslint)\.config\.[a-z]+)$/i, // developer tooling
]

/** True for a file whose change may alter what a user sees. */
export function isVisibleSurface(path) {
  const file = String(path ?? '')
  return appPath.test(file) && !nonShippedPath.some(pattern => pattern.test(file))
}

// Files that almost always change what a user sees. They never decide whether
// visuals are required (every app file does); they only make an n/a claim
// questionable, so a missing extension here cannot let a change skip visuals.
const presentationFile = /\.(vue|tsx|jsx|css|scss|sass|less|svg|png|jpe?g|webp|html|swift|storyboard|xib|kt|kts)$/i
const uiResource = /(^|\/)(locales?|i18n|lang|res\/(layout|values|drawable)[^/]*)\/|^apps\/web\/(open_docs|docs)\//i

/** True for a visible-surface file whose change contradicts an n/a claim. */
export function isPresentationFile(path) {
  const file = String(path ?? '')
  return isVisibleSurface(file) && (presentationFile.test(file) || uiResource.test(file))
}

/** Exempt promotion or sync-back: a trusted same-repository branch pair. */
export function isExemptPair(pull) {
  if (!pull.headRepo || pull.headRepo !== pull.baseRepo) return false
  return exemptPairs.some(([head, base]) => pull.headRef === head && pull.baseRef === base)
}

const attachmentUrl = new RegExp(`https://github\\.com/user-attachments/assets/(${uuid})(?![0-9a-f-])`, 'g')

/** Canonical attachment ids the Key visuals text references, outside comments and code. */
export function referencedAssetIds(section) {
  const text = stripComments(section ?? '')
    .replace(/```[\s\S]*?```/g, '')
    .replace(/`[^`\n]*`/g, '')
  return [...new Set([...text.matchAll(attachmentUrl)].map(m => m[1]))]
}

/** Asset ids carried by media elements in GitHub's rendered HTML. */
/**
 * The rendered HTML from the Key visuals heading up to the next h2, or the
 * whole HTML when the heading cannot be found (then nothing is excluded).
 */
export function keyVisualsHtml(bodyHtml) {
  const html = String(bodyHtml ?? '')
  const heading = /<h2\b[^>]*>(?:(?!<\/h2>)[\s\S])*?Key visuals(?:(?!<\/h2>)[\s\S])*?<\/h2>/i.exec(html)
  if (!heading) return html
  const rest = html.slice(heading.index + heading[0].length)
  const next = /<h2\b/i.exec(rest)
  return next ? rest.slice(0, next.index) : rest
}

export function renderedAssetIds(bodyHtml) {
  const html = String(bodyHtml ?? '')
  const idsOf = tagPattern => {
    const ids = new Set()
    for (const tag of html.matchAll(tagPattern)) {
      for (const attribute of tag[0].matchAll(/\b(?:src|data-canonical-src)="([^"]*)"/gi)) {
        const id = renderedAttachmentId(attribute[1])
        if (id) ids.add(id)
      }
    }
    return ids
  }
  return { images: idsOf(/<img\b[^>]*>/gi), videos: idsOf(/<(?:video|source)\b[^>]*>/gi) }
}

/** HTTPS hosts an anonymous asset fetch may visit (observed in the fork trial). */
export function allowedMediaUrl(url) {
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return false
  const host = url.hostname.toLowerCase()
  return host === 'github.com'
    || /^[a-z0-9-]+\.githubusercontent\.com$/.test(host)
    || /^github-production-user-asset-[a-z0-9]+\.s3\.amazonaws\.com$/.test(host)
}

function discard(response) {
  response.body?.cancel?.().catch(() => {})
}

async function readBounded(response, maxBytes) {
  if (!response.body?.getReader) {
    const buffer = await response.arrayBuffer()
    return buffer.byteLength > maxBytes ? -1 : buffer.byteLength
  }
  const reader = response.body.getReader()
  let total = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) return total
    total += value.byteLength
    if (total > maxBytes) {
      await reader.cancel().catch(() => {})
      return -1
    }
  }
}

async function loadOnce(id, fetchImpl, limits) {
  const broken = reason => ({ ok: false, temporary: false, reason })
  const temporary = reason => ({ ok: false, temporary: true, reason })
  const signal = AbortSignal.timeout(limits.timeoutMs)
  let url = `https://github.com/user-attachments/assets/${id}`
  try {
    for (let hop = 0; hop <= limits.maxRedirects; hop++) {
      // No credentials: this is what a signed-out reader gets.
      const response = await fetchImpl(url, { method: 'GET', redirect: 'manual', signal, headers: { Accept: 'image/*,video/*', 'User-Agent': 'slax-pr-visual-evidence' } })
      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location')
        discard(response)
        if (!location) return broken('redirect without a target')
        let next
        try {
          next = new URL(location, url)
        } catch {
          return broken('invalid redirect target')
        }
        if (!allowedMediaUrl(next)) return broken('redirect to a host that is not allowed')
        url = next.href
        continue
      }
      if (response.status === 429 || response.status >= 500) {
        discard(response)
        return temporary(`HTTP ${response.status}`)
      }
      if (!response.ok) {
        discard(response)
        return broken(`HTTP ${response.status}`)
      }
      const type = (response.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase()
      if (!/^(image|video)\/[a-z0-9.+-]+$/.test(type)) {
        discard(response)
        return broken('not an image or video')
      }
      if (Number(response.headers.get('content-length')) > limits.maxBytes) {
        discard(response)
        return broken('larger than 10 MB')
      }
      const bytes = await readBounded(response, limits.maxBytes)
      if (bytes < 0) return broken('larger than 10 MB')
      if (bytes === 0) return broken('empty response')
      return { ok: true, kind: type.startsWith('video/') ? 'video' : 'image', contentType: type, bytes }
    }
    return broken('too many redirects')
  } catch {
    return temporary('request failed or timed out')
  }
}

/**
 * Load one canonical attachment anonymously. Returns { ok, kind } or
 * { ok: false, temporary, reason }; temporary failures are retried once.
 */
export async function loadAsset(id, { fetchImpl = fetch, limits = assetLimits } = {}) {
  let result
  for (let attempt = 1; attempt <= limits.attempts; attempt++) {
    result = await loadOnce(id, fetchImpl, limits)
    if (result.ok || !result.temporary) return result
  }
  return result
}

function isAutomated(comment) {
  const login = String(comment?.user?.login ?? '')
  return comment?.user?.type === 'Bot' || login.endsWith('[bot]') || Boolean(comment?.performed_via_github_app)
}

async function isMaintainer(request, repository, login, cache) {
  if (!cache.has(login)) {
    let allowed
    try {
      const permission = await request(`/repos/${repository}/collaborators/${encodeURIComponent(login)}/permission`)
      allowed = ['admin', 'maintain'].includes(permission?.role_name) || permission?.permission === 'admin'
    } catch (error) {
      // 404: not a collaborator. Anything else is an assessment error.
      if (error?.status !== 404) throw error
      allowed = false
    }
    cache.set(login, allowed)
  }
  return cache.get(login)
}

/**
 * Valid waivers for the current head and Key visuals fingerprint, re-derived
 * from the live comments on every assessment. Deleted comments are simply
 * absent; edited ones, bots, the author and non-maintainers are ignored; a
 * later "/visuals revoke" from a maintainer cancels every earlier waiver.
 */
export async function collectWaivers({ request, repository, pull, fingerprint }) {
  const comments = await listAll(request, `/repos/${repository}/issues/${pull.number}/comments`)
  const ordered = [...comments].sort((a, b) => String(a?.created_at ?? '').localeCompare(String(b?.created_at ?? '')) || Number(a?.id ?? 0) - Number(b?.id ?? 0))
  const cache = new Map()
  let waivers = []
  const ignored = []
  for (const comment of ordered) {
    const text = String(comment?.body ?? '').trim()
    if (!text.startsWith('/visuals')) continue
    const login = String(comment?.user?.login ?? '')
    const link = typeof comment?.html_url === 'string' ? comment.html_url : undefined
    const skip = reason => ignored.push({ login, reason, link })
    if (!login || isAutomated(comment)) { skip('posted by a bot or app'); continue }
    if (comment.updated_at && comment.created_at && comment.updated_at > comment.created_at) { skip('edited after posting'); continue }
    if (revokePattern.test(text)) {
      if (await isMaintainer(request, repository, login, cache)) {
        for (const waiver of waivers) ignored.push({ login: waiver.login, reason: `revoked by @${login}`, link: waiver.link })
        waivers = []
      } else {
        skip('revocation by someone without Maintain or Admin')
      }
      continue
    }
    const waiver = parseWaiverCommand(text)
    if (!waiver) { skip('not a valid /visuals waive command'); continue }
    if (waiver.reason === waiverReasonPlaceholder) { skip('the reason placeholder was not replaced'); continue }
    if (login.toLowerCase() === pull.author.toLowerCase()) { skip('the author cannot waive their own pull request'); continue }
    if (waiver.head !== pull.headSha) { skip('granted for another head'); continue }
    if (waiver.fingerprint !== fingerprint) { skip('granted for another Key visuals section'); continue }
    if (!(await isMaintainer(request, repository, login, cache))) { skip('the approver lacks Maintain or Admin'); continue }
    waivers.push({ login, groups: waiver.groups, reason: waiver.reason, link })
  }
  return { waivers, ignored }
}

// Author text shown in a summary is reduced to plain words and capped, so it
// cannot inject markup, links or table cells.
function plain(text, max = 80) {
  const value = String(text ?? '').replace(/\b[a-z][a-z0-9+.-]*:\/\/\S*/gi, ' ').replace(/[^\p{L}\p{N} ,.;:()'%/+-]+/gu, ' ').replace(/\s+/g, ' ').trim()
  return value.length > max ? `${value.slice(0, max - 1)}…` : value
}

// Bold captions of hand-written groups ("**Surface, state.** ..."), so a
// summary can name what the author described but did not show.
function describedGroups(section) {
  const names = []
  for (const line of stripComments(section ?? '').split('\n')) {
    const m = /^\s*(?:[-*]\s+)?\*\*([^*]{3,120})\*\*/.exec(line)
    if (m) names.push(plain(m[1]))
  }
  return names.slice(0, 5)
}

async function loadAll({ ids, wantKind = {}, assetFetch, limits }) {
  if (ids.length > maxAssets) throw new CheckError(`Key visuals references more than ${maxAssets} attachments`)
  const problems = []
  const deadline = Date.now() + (limits.totalMs ?? Infinity)
  for (const id of ids) {
    if (Date.now() > deadline) throw new CheckError('Loading the attachments took too long; run the check again')
    const result = await loadAsset(id, { fetchImpl: assetFetch, limits })
    if (!result.ok && result.temporary) throw new CheckError(`A public media request failed temporarily (${result.reason})`)
    if (!result.ok) problems.push({ id, reason: result.reason })
    else if (wantKind[id] && result.kind !== wantKind[id]) problems.push({ id, reason: `served as ${result.kind}, expected ${wantKind[id]}` })
  }
  return problems
}

async function assessRegion({ pull, section, region, assetFetch, limits }) {
  const findings = []
  for (const error of region.errors) findings.push({ id: '*', problem: 'malformed', detail: plain(error, 120) })
  const referenced = new Set(referencedAssetIds(section))
  // Count only media GitHub rendered from the Key visuals section: the rendered
  // HTML has no section boundaries, so use the part after the section heading.
  const rendered = renderedAssetIds(keyVisualsHtml(pull.bodyHtml))
  const toLoad = []
  const wantKind = {}
  // One attachment may be reused by several groups or roles; every owner must
  // learn about a failure, or an earlier group would be reported verified.
  const owners = {}
  for (const group of region.groups) {
    const roles = REQUIRED_ROLES[group.kind]
    const missing = roles.filter(role => !group.media[role])
    if (missing.length) { findings.push({ id: group.id, kind: group.kind, problem: 'missing', detail: `no ${missing.join(' and ')} attachment` }); continue }
    // A changed head needs reconfirmation (design decision 2).
    if (group.head !== pull.headSha) { findings.push({ id: group.id, kind: group.kind, problem: 'stale', detail: `published for ${group.head.slice(0, 7)}, head is ${pull.headSha.slice(0, 7)}` }); continue }
    if (group.kind === 'changed' && group.media.before === group.media.after) { findings.push({ id: group.id, kind: group.kind, problem: 'malformed', detail: 'before and after are the same attachment' }); continue }
    const absent = []
    for (const role of roles) {
      const id = group.media[role]
      const kind = role === 'recording' ? 'video' : 'image'
      const shown = kind === 'video' ? rendered.videos.has(id) : rendered.images.has(id)
      if (!referenced.has(id)) absent.push(`${role} is not referenced in the section`)
      else if (!shown) absent.push(`${role} is not rendered by GitHub`)
      else { toLoad.push(id); wantKind[id] = kind; (owners[id] ??= []).push({ group, role }) }
    }
    if (absent.length) findings.push({ id: group.id, kind: group.kind, problem: 'missing', detail: absent.join('; ') })
  }
  const broken = new Map()
  for (const problem of await loadAll({ ids: [...new Set(toLoad)], wantKind, assetFetch, limits })) {
    for (const { group, role } of owners[problem.id] ?? []) {
      const entry = broken.get(group.id) ?? { id: group.id, kind: group.kind, parts: [] }
      entry.parts.push(`${role}: ${problem.reason}`)
      broken.set(group.id, entry)
    }
  }
  for (const entry of broken.values()) findings.push({ id: entry.id, kind: entry.kind, problem: 'broken', detail: entry.parts.join('; ') })
  const verified = region.groups.filter(g => !findings.some(f => f.id === g.id)).map(g => ({ id: g.id, kind: g.kind }))
  return { findings, verified }
}

/**
 * Decide the visual evidence result for one pull request. Throws CheckError
 * when the assessment cannot finish. Returns { pull, fingerprint, result }.
 */
export async function assessPullRequest({ request, repository, number, assetFetch = fetch, limits = assetLimits, log = () => {} }) {
  const pull = await readPull(request, repository, number)
  const fingerprint = sectionFingerprint(pull.body)
  const done = result => ({ pull, fingerprint, result })
  if (pull.state !== 'open') return done({ conclusion: 'skip', state: 'closed' })

  if (isExemptPair(pull)) {
    return done({ conclusion: 'success', state: 'exempt', title: 'Exempt: promotion/sync-back', lines: [`${pull.headRef} -> ${pull.baseRef} within ${pull.baseRepo} is a promotion or sync-back pull request; its content was presented in the task pull requests.`] })
  }

  const paths = await listChangedFiles(request, repository, number, pull.changedFiles)
  const visible = paths.filter(isVisibleSurface).sort()
  const section = keyVisualsSection(pull.body)
  const region = parseRegion(pull.body)
  const naReason = notApplicableReason(pull.body)
  let findings = []
  let verified = []
  log(`changed files: ${paths.length}, visible surface: ${visible.length}, managed region: ${region.present}`)

  if (region.present && naReason) {
    findings.push({ id: '*', problem: 'clarify', detail: 'Key visuals both declares n/a and carries published groups; keep one', files: visible })
  } else if (region.present) {
    ({ findings, verified } = await assessRegion({ pull, section, region, assetFetch, limits }))
    if (!findings.length) {
      return done({ conclusion: 'success', state: 'verified', title: `Verified: ${verified.length} group${verified.length === 1 ? '' : 's'}`, verified, lines: ['Every group is published for the current head, rendered in the pull request and loads for a signed-out reader.'] })
    }
  } else if (naReason) {
    const ui = visible.filter(isPresentationFile)
    if (!ui.length) {
      return done({ conclusion: 'success', state: 'not-applicable', title: 'Not applicable', lines: [`Key visuals declares n/a: ${plain(naReason, 200)}`, visible.length ? `Reviewers confirm the claim for ${visible.length} app file${visible.length === 1 ? '' : 's'}.` : 'No changed file is under a user-facing app.'] })
    }
    findings.push({ id: '*', problem: 'clarify', detail: `Key visuals says n/a, but ${ui.length} changed file${ui.length === 1 ? ' is' : 's are'} user interface`, files: ui })
  } else if (!visible.length) {
    return done({ conclusion: 'success', state: 'no-visible-surface', title: 'No visible surface changed', lines: ['No changed file is under apps/web, apps/extension or apps/mobile, outside tests, fixtures and developer docs.'] })
  } else {
    // Media without the managed region cannot be checked for pairs, roles or
    // the head it was captured for, so it does not pass on its own. The author
    // republishes with pnpm pr:visuals, or a maintainer waives.
    const rendered = renderedAssetIds(keyVisualsHtml(pull.bodyHtml))
    const shown = referencedAssetIds(section).filter(id => rendered.images.has(id) || rendered.videos.has(id))
    if (shown.length) {
      findings.push({ id: '*', problem: 'unmanaged', detail: `${shown.length} attachment${shown.length === 1 ? ' is' : 's are'} shown, but not published with pnpm pr:visuals, so pairs, roles and the head they show cannot be checked`, files: visible })
    } else {
      findings.push({ id: '*', problem: 'missing', detail: section === undefined ? 'the pull request has no Key visuals section' : 'the Key visuals section shows no image or recording', described: describedGroups(section), files: visible })
    }
  }

  const { waivers, ignored } = await collectWaivers({ request, repository, pull, fingerprint })
  return { ...done(decide({ pull, fingerprint, findings, verified, waivers, ignored })), waivers }
}

function covers(waiver, finding) {
  return waiver.groups === 'all' || (finding.id !== '*' && waiver.groups.includes(finding.id))
}

function decide({ pull, fingerprint, findings, verified, waivers, ignored }) {
  for (const finding of findings) finding.waivedBy = waivers.find(w => covers(w, finding))
  const open = findings.filter(f => !f.waivedBy)
  const used = waivers.filter(w => findings.some(f => f.waivedBy === w))
  if (!open.length) {
    const names = [...new Set(findings.map(f => (f.id === '*' ? 'all' : f.id)))]
    const approvers = [...new Set(used.map(w => `@${w.login}`))]
    return { conclusion: 'success', state: 'waived', title: `Waived: ${names.join(', ')} by ${approvers.join(', ')}`, findings, verified, waivers: used, ignored, lines: ['A maintainer waived the missing visual evidence for this head and Key visuals section.'] }
  }
  const names = list => [...new Set(list.map(f => (f.id === '*' ? 'Key visuals' : f.id)))].join(', ')
  const of = problem => open.filter(f => f.problem === problem)
  let title
  if (of('clarify').length) title = 'Not ready for review: needs clarification'
  else if (of('malformed').length || of('missing').length) {
    const named = of('missing').filter(f => f.id !== '*')
    title = `Not ready for review: key visuals missing${named.length ? ` for ${names(named)}` : ''}`
  } else if (of('unmanaged').length) title = 'Not ready for review: key visuals not published with pnpm pr:visuals'
  else if (of('stale').length) title = `Not ready for review: visuals are stale for ${names(of('stale'))}`
  else title = `Not ready for review: visuals do not load for ${names(of('broken'))}`
  const groups = open.some(f => f.id === '*') ? 'all' : [...new Set(open.map(f => f.id))]
  const command = formatWaiverCommand({ head: pull.headSha, fingerprint, groups, reason: waiverReasonPlaceholder })
  return { conclusion: 'failure', state: 'not-ready', title, findings, verified, waivers: used, ignored, command }
}

const nextAction = {
  missing: 'Author: publish the missing groups with `pnpm pr:visuals`; the check runs again when the body is edited.',
  malformed: 'Author: run `pnpm pr:visuals` again so it rewrites the managed region; do not edit its markers by hand.',
  stale: 'Author: publish these groups again for the current head with `pnpm pr:visuals`, or reconfirm the unchanged ones with it.',
  broken: 'Author: upload the media that does not load again with `pnpm pr:visuals` and check it in a signed-out browser.',
  clarify: 'Author: add key visuals for these files, or explain in the pull request why they have no visible effect and ask a maintainer to decide.',
  unmanaged: 'Author: publish the groups with `pnpm pr:visuals` so pairs, roles and the head are recorded; hand-pasted images cannot be checked.'
}

/** Render a result as a check-run summary (Markdown). */
export function renderSummary({ result, pull, fingerprint, number, runUrl }) {
  const out = []
  if (result.state === 'error') {
    out.push('**Not ready for review: the visual evidence check could not finish.** This is a check error, not a finding about the media.', '', `Error: ${plain(result.error, 200)}`, '')
    out.push(`**Next action.** Maintainer: run the PR visual evidence workflow again (Actions, PR visual evidence, Run workflow, pr=${number}) once GitHub answers. Author: pushing a commit or editing the pull request body also starts a fresh assessment.`, '')
  } else if (result.conclusion === 'failure') {
    out.push('**Not ready for review.** Required visual evidence is missing, stale or broken for the current head and body.', '')
  } else {
    out.push(...(result.lines ?? []), '')
  }
  if (result.findings?.length || result.verified?.length) {
    out.push('| Group | Kind | Result | Detail |', '| --- | --- | --- | --- |')
    for (const group of result.verified ?? []) out.push(`| ${group.id} | ${group.kind} | verified | |`)
    for (const f of result.findings ?? []) {
      const status = f.waivedBy ? `waived by @${f.waivedBy.login}` : f.problem
      out.push(`| ${f.id === '*' ? 'Key visuals' : f.id} | ${f.kind ?? ''} | ${status} | ${plain(f.detail, 200)} |`)
    }
    out.push('')
  }
  for (const f of result.findings ?? []) {
    if (f.described?.length) out.push(`Described but not shown: ${f.described.join('; ')}.`, '')
    if (f.files?.length) {
      out.push('Visible-surface files:', ...f.files.slice(0, maxListedFiles).map(file => '- ' + plain(file, 200)))
      if (f.files.length > maxListedFiles) out.push(`- and ${f.files.length - maxListedFiles} more`)
      out.push('')
    }
  }
  if (result.state === 'not-ready') {
    const problems = [...new Set(result.findings.filter(f => !f.waivedBy).map(f => f.problem))]
    out.push('**Next action.**', ...problems.map(p => `- ${nextAction[p]}`))
    out.push('- Maintainer: only when delivery is not possible, a maintainer other than the author (Maintain or Admin) may waive by posting this as a new comment, with the reason replaced. It covers only this head and this Key visuals section.', '', '```', result.command, '```', '')
  }
  if (result.waivers?.length) {
    out.push('Waivers applied:', ...result.waivers.map(w => `- @${w.login} waived ${w.groups === 'all' ? 'all groups' : w.groups.join(', ')}: ${plain(w.reason, 200)}${w.link ? ` ([comment](${w.link}))` : ''}`), '')
  }
  if (result.ignored?.length) {
    out.push('Ignored /visuals comments:', ...result.ignored.slice(0, 10).map(i => `- @${i.login || 'unknown'}: ${i.reason}${i.link ? ` ([comment](${i.link}))` : ''}`), '')
  }
  if (pull) out.push(`Assessed head ${pull.headSha}, Key visuals fingerprint ${fingerprint}${pull.draft ? ', draft' : ''}.`)
  if (runUrl) out.push('', `[Workflow run](${runUrl})`)
  return out.join('\n').slice(0, maxSummaryLength)
}

function errorResult(error) {
  const message = error instanceof CheckError ? error.message : 'Unexpected error in the visual evidence check'
  return { conclusion: 'failure', state: 'error', title: 'Check error: could not assess visual evidence', error: message }
}

/** Create a completed check run and verify GitHub's answer. */
export async function createCheckRun(request, { repository, headSha, conclusion, title, summary, externalId, detailsUrl }) {
  const body = { name: checkName, head_sha: headSha, status: 'completed', conclusion, external_id: externalId, output: { title: title.slice(0, 255), summary } }
  if (detailsUrl) body.details_url = detailsUrl
  const created = await request(`/repos/${repository}/check-runs`, { method: 'POST', body })
  if (created?.name !== checkName || created?.head_sha !== headSha || created?.conclusion !== conclusion) throw new CheckError('Could not verify the reported check run')
  return created
}

// Readiness (task 4.x) is owned by pr-readiness.mjs; imported lazily so this
// module stays testable on its own.
// Reporters never write the readiness label; they ask its single writer,
// pr-readiness.yml, to evaluate again (tooling/pr-readiness.mjs).
const defaultRequestReadiness = async args => (await import('./pr-readiness.mjs')).requestReadiness(args)

/**
 * Assess the live pull request and report one check run, unless the pull
 * request is closed or changed (head or Key visuals) during the run: then a
 * newer run reports instead and this one posts nothing.
 */
export async function runVisualEvidence({ repository, number, request, assetFetch = fetch, limits = assetLimits, eventHeadSha, runUrl, requestReadiness = defaultRequestReadiness, log = () => {}, errorLog = () => {} }) {
  let assessed
  let result
  try {
    assessed = await assessPullRequest({ request, repository, number, assetFetch, limits, log })
    result = assessed.result
  } catch (error) {
    errorLog(`assessment failed: ${error instanceof CheckError ? error.message : 'unexpected error'}`)
    result = errorResult(error)
  }
  if (result.state === 'closed') { log(`pull request #${number} is not open; nothing to report`); return { posted: false, reason: 'closed' } }

  // Race guard: re-read the live pull request right before reporting.
  let live
  try {
    live = await readPull(request, repository, number)
  } catch (error) {
    errorLog(`re-read failed: ${error instanceof CheckError ? error.message : 'unexpected error'}`)
    if (result.state !== 'error') result = errorResult(new CheckError('Could not re-read the pull request before reporting'))
  }
  if (live && live.state !== 'open') { log(`pull request #${number} closed during the run; nothing to report`); return { posted: false, reason: 'closed' } }
  if (live && assessed && (live.headSha !== assessed.pull.headSha || sectionFingerprint(live.body) !== assessed.fingerprint || live.baseRef !== assessed.pull.baseRef || live.baseRepo !== assessed.pull.baseRepo)) {
    log(`pull request #${number} changed during the run; a newer run reports`)
    return { posted: false, reason: 'superseded' }
  }
  // Approvals are re-read too (design decision 5): a waiver edited, deleted or
  // revoked, or an approver who lost access, during the run must not report.
  if (live && assessed?.waivers?.length) {
    try {
      const again = await collectWaivers({ request, repository, pull: live, fingerprint: assessed.fingerprint })
      const key = w => `${w.login}|${w.link}|${w.groups === 'all' ? 'all' : [...w.groups].sort().join(',')}`
      const now = new Set(again.waivers.map(key))
      if (!assessed.waivers.every(w => now.has(key(w)))) {
        log(`pull request #${number}: a waiver changed during the run; a newer run reports`)
        return { posted: false, reason: 'superseded' }
      }
    } catch (error) {
      errorLog(`waiver re-read failed: ${error instanceof CheckError ? error.message : 'unexpected error'}`)
      result = errorResult(new CheckError('Could not re-read waivers before reporting'))
    }
  }

  const pull = assessed?.pull ?? live
  const headSha = pull?.headSha ?? (shaPattern.test(eventHeadSha ?? '') ? eventHeadSha : undefined)
  if (!headSha) { errorLog('no head commit to report on'); return { posted: false, reason: 'no-head' } }
  const fingerprint = assessed?.fingerprint ?? (live ? sectionFingerprint(live.body) : 'unknown')
  const summary = renderSummary({ result, pull, fingerprint, number, runUrl })
  await createCheckRun(request, { repository, headSha, conclusion: result.conclusion, title: result.title, summary, externalId: resultId({ number, fingerprint }), detailsUrl: runUrl })
  log(`reported ${result.conclusion} (${result.state}) on ${headSha.slice(0, 7)}: ${result.title}`)

  let readinessError
  try {
    await requestReadiness({ repository, prNumber: number, request, log })
  } catch (error) {
    // The check run is already reported; the next readiness event heals the label.
    readinessError = error?.message ?? String(error)
    errorLog(`readiness evaluation failed: ${readinessError}`)
  }
  return { posted: true, headSha, conclusion: result.conclusion, state: result.state, title: result.title, summary, fingerprint, readinessError }
}

/**
 * Watchdog (task 3.5): for every open, non-draft pull request (forks
 * included) whose head has no "PR visual evidence" check run after the grace
 * threshold, report a failure with the recovery action. It speaks at most once
 * per head, because the failure it posts is itself such a check run.
 */
/**
 * When the body or base of a pull request was last edited (ms), or NaN.
 * The REST timeline has no event for body edits, so this reads GraphQL:
 * lastEditedAt for the body and the newest BaseRefChangedEvent for the base.
 * Checked live on #984 (lastEditedAt set) and #763 (a base change).
 */
async function lastEditAt(request, repository, number) {
  const [owner, name] = repository.split('/')
  const query = 'query($owner:String!,$name:String!,$number:Int!){repository(owner:$owner,name:$name){pullRequest(number:$number){lastEditedAt timelineItems(last:1,itemTypes:[BASE_REF_CHANGED_EVENT]){nodes{... on BaseRefChangedEvent{createdAt}}}}}}'
  const response = await request('/graphql', { method: 'POST', body: { query, variables: { owner, name, number } } })
  const pull = response?.data?.repository?.pullRequest
  if (!pull) throw new CheckError('GitHub GraphQL returned no pull request')
  const times = [pull.lastEditedAt, pull.timelineItems?.nodes?.[0]?.createdAt].map(t => Date.parse(t ?? '')).filter(Number.isFinite)
  return times.length ? Math.max(...times) : NaN
}

export async function runWatchdog({ repository, request, now = Date.now(), thresholdMs = watchdogThresholdMs, dryRun = false, runUrl, requestReadiness = defaultRequestReadiness, log = () => {}, errorLog = () => {} }) {
  const pulls = await listAll(request, `/repos/${repository}/pulls?state=open`)
  const outcome = { posted: [], skipped: [], errors: [] }
  for (const pr of pulls) {
    const number = pr?.number
    const sha = pr?.head?.sha
    const label = `pull request #${number}`
    try {
      if (!Number.isSafeInteger(number) || !shaPattern.test(sha ?? '')) throw new CheckError('incomplete pull request in the list')
      if (pr.state !== 'open') { outcome.skipped.push({ number, reason: 'closed' }); continue }
      if (pr.draft === true) { outcome.skipped.push({ number, reason: 'draft' }); log(`${label}: draft; skipping`); continue }
      const runs = await request(`/repos/${repository}/commits/${sha}/check-runs?check_name=${encodeURIComponent(checkName)}&filter=all&per_page=100`)
      if (!Array.isArray(runs?.check_runs)) throw new CheckError('unexpected check-runs response')
      // Only a result for the current Key visuals section counts: after a
      // same-head body edit whose assessment never reported, an older success
      // must not keep satisfying the context.
      // Only this pull request's results count: another pull request on the
      // same head commit has its own result.
      const current = resultId({ number, fingerprint: sectionFingerprint(pr.body ?? '') })
      const ours = runs.check_runs.filter(run => run?.name === checkName && run?.app?.slug === 'github-actions' && String(run?.external_id ?? '').startsWith(resultPrefix(number)))
      if (ours.some(run => run?.external_id === current)) { outcome.skipped.push({ number, reason: 'reported' }); log(`${label}: a result for the current body exists; skipping`); continue }
      // An in-flight assessment for an edited body gets the normal grace, measured from its start.
      const pending = ours.filter(run => run?.status !== 'completed').map(run => Date.parse(run?.started_at ?? '')).filter(Number.isFinite)
      if (ours.length && pending.some(t => now - t < thresholdMs)) { outcome.skipped.push({ number, reason: 'in-progress' }); log(`${label}: an assessment is in progress; skipping`); continue }
      const commit = await request(`/repos/${repository}/commits/${sha}`)
      const committed = Date.parse(commit?.commit?.committer?.date ?? '')
      if (!Number.isFinite(committed)) throw new CheckError('head commit has no committer date')
      const opened = Date.parse(pr.created_at ?? '')
      // The head reached this pull request no earlier than its commit and the
      // pull request itself. A body or base edit starts a fresh assessment, so
      // it restarts the grace; updated_at is not used because it also moves on
      // comments, labels and reviews.
      const edited = await lastEditAt(request, repository, number)
      const age = now - Math.max(committed, Number.isFinite(opened) ? opened : committed, Number.isFinite(edited) ? edited : committed)
      if (age < thresholdMs) { outcome.skipped.push({ number, reason: 'young' }); log(`${label}: head is ${Math.round(age / 1000)}s old; skipping`); continue }
      const summary = [
        '**Not ready for review: no PR visual evidence result was reported for this head.** The assessment never ran or did not finish; this says nothing about the media.',
        '',
        `**Recovery.** Maintainer: re-run the PR visual evidence workflow via workflow_dispatch with pr=${number} (Actions, PR visual evidence, Run workflow). Author: push a commit or edit the pull request body to start a fresh assessment.`,
        '',
        `Head ${sha}.${runUrl ? ` [Watchdog run](${runUrl})` : ''}`
      ].join('\n')
      if (dryRun) { outcome.posted.push({ number, dryRun: true }); log(`${label}: DRY RUN would report a failure`); continue }
      await createCheckRun(request, { repository, headSha: sha, conclusion: 'failure', title: 'Not ready for review: no visual evidence result', summary, externalId: resultId({ number, fingerprint: sectionFingerprint(pr.body ?? '') }), detailsUrl: runUrl })
      // The failure must also clear a readiness label left by an earlier pass.
      try {
        await requestReadiness({ repository, prNumber: number, request, log })
      } catch (error) {
        errorLog(`${label}: readiness evaluation failed: ${error?.message ?? String(error)}`)
      }
      outcome.posted.push({ number })
      log(`${label}: reported a failure with the recovery action`)
    } catch (error) {
      outcome.errors.push({ number, message: error?.message ?? String(error) })
      errorLog(`${label}: ${error instanceof CheckError ? error.message : 'unexpected error'}`)
    }
  }
  return outcome
}

function runUrlOf(env) {
  if (!/^[1-9][0-9]*$/.test(String(env.GITHUB_RUN_ID ?? '')) || !repositoryPattern.test(env.REPO ?? '')) return undefined
  return `https://github.com/${env.REPO}/actions/runs/${env.GITHUB_RUN_ID}`
}

/** Workflow entry: mode "assess" (default) or "watchdog". Returns a process exit code. */
export async function runFromEnv(env = process.env, mode = 'assess', { fetchImpl = fetch, assetFetch = fetch, requestReadiness, now, log = console.log, errorLog = console.error } = {}) {
  const repository = env.REPO ?? ''
  if (!repositoryPattern.test(repository)) { errorLog('Missing or invalid REPO'); return 1 }
  if (!env.GH_TOKEN) { errorLog('Missing GH_TOKEN'); return 1 }
  const request = githubClient(env.GH_TOKEN, fetchImpl)
  const runUrl = runUrlOf(env)
  if (mode === 'watchdog') {
    const dryRun = env.DRY_RUN === 'true' || env.DRY_RUN === '1'
    try {
      const outcome = await runWatchdog({ repository, request, dryRun, runUrl, log, errorLog, ...(requestReadiness ? { requestReadiness } : {}), ...(now === undefined ? {} : { now }) })
      return outcome.errors.length ? 1 : 0
    } catch (error) {
      errorLog(`watchdog failed: ${error?.message ?? String(error)}`)
      return 1
    }
  }
  if (!/^[1-9][0-9]*$/.test(String(env.PR_NUMBER ?? ''))) { errorLog('Missing or invalid PR_NUMBER'); return 1 }
  const number = Number(env.PR_NUMBER)
  try {
    const outcome = await runVisualEvidence({ repository, number, request, assetFetch, eventHeadSha: env.EVENT_HEAD_SHA, runUrl, log, errorLog, ...(requestReadiness ? { requestReadiness } : {}) })
    return outcome.posted || outcome.reason === 'closed' || outcome.reason === 'superseded' ? 0 : 1
  } catch (error) {
    // Only an unreportable result fails the job; the watchdog covers it later.
    errorLog(`could not report the check run: ${error?.message ?? String(error)}`)
    return 1
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await runFromEnv(process.env, process.argv[2] === 'watchdog' ? 'watchdog' : 'assess')
}
