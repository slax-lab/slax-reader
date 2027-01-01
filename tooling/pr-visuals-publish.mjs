// Publish key visuals into a pull request (OpenSpec change publish-pr-visuals).
// The command tooling/pr-visuals.mjs validates the manifest and calls publish().
// Every GitHub write of the project lives here: attachment uploads and one body
// edit. It never requests review and never marks a pull request ready.
//
// The upload endpoint is the one GitHub CLI's --attach uses. It is not in the
// GitHub REST description, so this file is the single place to change if it moves.
import { createHash } from 'node:crypto'
// The dependencies publish() calls; githubDeps() must provide each of them.
export const DEPENDENCIES = ['readRepo', 'readPull', 'uploadAsset', 'patchBody', 'readPullFull', 'fetch', 'sleep']
import * as nodeFs from 'node:fs'
import { tmpdir, homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { KINDS, ROLE_MEDIA, lineBreak, planBody, readRegion, renderRegion } from './pr-visuals-format.mjs'

export const ASSET_URL = /^https:\/\/github\.com\/user-attachments\/assets\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/
// Hosts observed in the sandbox trial (preview-pr-visuals validation.md section 1.6).
export const RENDER_HOST = 'private-user-images.githubusercontent.com'
export const MEDIA_HOST = 'github-production-user-asset-6210df.s3.amazonaws.com'
// An upload can read as 404 to an anonymous reader for about 20 s; wait up to 60 s.
export const PROBE_DELAYS = [5000, 10000, 15000, 15000, 15000]
const TAG = { image: 'img', video: 'video' }

export function uploadUrl({ name, contentType, repositoryId }) {
  if (!Number.isSafeInteger(repositoryId) || repositoryId <= 0) throw new Error('invalid repository id')
  const q = new URLSearchParams({ name, content_type: contentType, repository_id: String(repositoryId) })
  return 'https://uploads.github.com/user-attachments/assets?' + q
}

/** The canonical attachment URL and id from an upload response. */
export function parseUploadResponse(json) {
  const m = ASSET_URL.exec(String(json?.url ?? ''))
  if (!m) throw new Error('the upload response has no github.com/user-attachments/assets URL')
  return { url: m[0], assetId: m[1] }
}

/** Attachment ids GitHub rendered as <img> or <video>, with the tags used. */
export function renderedMedia(html) {
  const out = new Map()
  for (const m of String(html ?? '').matchAll(/<(img|video)\b[^>]*?\ssrc="([^"]*)"/g)) {
    let u
    try { u = new URL(m[2].replace(/&amp;/g, '&')) } catch { continue }
    if (u.protocol !== 'https:' || u.hostname !== RENDER_HOST || u.port || u.username) continue
    const p = /^\/[0-9]+\/[0-9]+-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.[a-z0-9]+$/.exec(u.pathname)
    if (!p) continue
    if (!out.has(p[1])) out.set(p[1], new Set())
    out.get(p[1]).add(m[1])
  }
  return out
}

/**
 * Fetch one attachment as an anonymous reader: one redirect, to the media host
 * only, then the file itself. Returns 'ok', 'missing' or the reason it failed.
 */
export async function probeAsset({ assetId, media, sha256 }, fetchImpl) {
  const opts = () => ({ redirect: 'manual', signal: AbortSignal.timeout(30_000) })
  const first = await fetchImpl('https://github.com/user-attachments/assets/' + assetId, opts())
  await first.body?.cancel?.()
  if (first.status === 404) return 'missing'
  if (first.status !== 302 && first.status !== 301) return 'unexpected status ' + first.status
  let next
  try { next = new URL(first.headers.get('location') ?? '') } catch { return 'redirect without a valid location' }
  if (next.protocol !== 'https:' || next.hostname !== MEDIA_HOST || next.port || next.username) return 'redirect to a host that is not allowed (' + next.hostname + ')'
  const res = await fetchImpl(next.href, opts())
  if (res.status === 404 || res.status === 403) { await res.body?.cancel?.(); return 'missing' }
  if (res.status !== 200) { await res.body?.cancel?.(); return 'unexpected status ' + res.status }
  const type = (res.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase()
  if (!type.startsWith(media + '/')) { await res.body?.cancel?.(); return 'not ' + media + ' content (' + (type || 'no type') + ')' }
  const bytes = Buffer.from(await res.arrayBuffer())
  if (sha256 && createHash('sha256').update(bytes).digest('hex') !== sha256) return 'content differs from the local file'
  return 'ok'
}

/** Retry while the asset is missing, the network failed, or a server answered 429 or 5xx. */
export async function probeWithRetry(asset, { fetch: fetchImpl, sleep, delays = PROBE_DELAYS }) {
  for (let i = 0; ; i++) {
    let result
    try { result = await probeAsset(asset, fetchImpl) } catch { result = 'network error' }
    const transient = result === 'missing' || result === 'network error' || /^unexpected status (429|5[0-9][0-9])$/.test(result)
    if (result === 'ok' || !transient || i >= delays.length) return result
    await sleep(delays[i])
  }
}

/**
 * A short message with URL queries (signatures, tokens) removed. For a failed
 * gh call, the first line only repeats the command, so gh's own reason is kept.
 */
export function sanitize(text) {
  const lines = String(text ?? '').split('\n').map(l => l.trim()).filter(Boolean)
  let first = lines[0] ?? ''
  // execFile puts "Command failed: <command>" on the first line, after any
  // prefix the caller added, and gh's own reason on the next line.
  const at = first.indexOf('Command failed: ')
  if (at >= 0 && lines[1]) first = first.slice(0, at) + 'gh failed: ' + lines[1]
  return first.replace(/(https?:\/\/[^\s?"']+)\?[^\s"']*/g, '$1?…').slice(0, 300)
}

// ---- local upload state, outside Git ----------------------------------------

export function statePath(repo, pr, dir = join(homedir(), '.cache', 'slax-reader', 'pr-visuals')) {
  return join(dir, repo.replace('/', '__') + '__' + pr + '.json')
}
function loadState(path, fs) {
  try {
    const s = JSON.parse(fs.readFileSync(path, 'utf8'))
    if (s && s.assets && typeof s.assets === 'object' && !Array.isArray(s.assets)) return s
  } catch {}
  return { assets: {} }
}
function saveState(path, state, fs) {
  fs.mkdirSync(dirname(path), { recursive: true })
  fs.writeFileSync(path + '.tmp', JSON.stringify(state, null, 2))
  fs.renameSync(path + '.tmp', path)
}
const stateKey = (head, repositoryId, sha256) => head + ':' + repositoryId + ':' + sha256

// ---- publish ------------------------------------------------------------------

/** Every file of the validated groups: { group, role, media, file }. */
function entries(groups) {
  return groups.flatMap(g => KINDS[g.kind].map(role => ({ group: g.id, role, media: ROLE_MEDIA[role], file: g.files[role] })))
}
function toRender(groups, mediaOf) {
  return groups.map(g => ({ id: g.id, kind: g.kind, caption: g.caption, media: Object.fromEntries(KINDS[g.kind].map(r => [r, mediaOf(g.files[r])])) }))
}

/**
 * Upload, edit the region, read back. groups come from validateManifest.
 * deps: readRepo, readPull, uploadAsset, patchBody, readPullFull, fetch, sleep,
 * and optionally fs, statePath. Returns { exitCode, report }.
 */
export async function publish({ repo, pr, groups }, deps) {
  const absent = DEPENDENCIES.filter(k => typeof deps[k] !== 'function')
  if (absent.length) throw new Error('publish() is missing dependencies: ' + absent.join(', '))
  const fs = deps.fs ?? nodeFs
  const refuse = errors => ({ exitCode: 1, report: { mode: 'publish', status: 'refused', errors, next: 'Nothing was uploaded or edited.' } })
  const target = await deps.readRepo(repo)
  if (!target.push) return refuse(['you cannot push to ' + repo + ', and fork publishing is not supported yet. State that in Key visuals and keep the captions and the Test plan complete.'])
  const pull = await deps.readPull(repo, pr)
  if (pull.state !== 'open') return refuse(['pull request ' + repo + '#' + pr + ' is ' + pull.state])
  const existing = readRegion(pull.body)
  if (existing.errors.length) return refuse(existing.errors.map(e => 'pull request body: ' + e))
  const eol = lineBreak(pull.body)
  const placeholder = { assetId: '00000000-0000-4000-8000-000000000000', url: 'https://github.com/user-attachments/assets/00000000-0000-4000-8000-000000000000' }
  const dry = planBody(pull.body, renderRegion(toRender(groups, () => placeholder), pull.headSha, eol))
  if (dry.errors) return refuse(dry.errors.map(e => 'pull request body: ' + e))

  const path = deps.statePath ?? statePath(repo, pr)
  const state = loadState(path, fs)
  const media = new Map()
  let uploads = 0
  let reused = 0
  const failed = (stage, message, extra = {}) => ({ exitCode: 1, report: { mode: 'publish', status: 'failed', stage, pullRequest: repo + '#' + pr, uploads, reused, message: sanitize(message), ...extra } })
  for (const e of entries(groups)) {
    const f = e.file
    if (media.has(f.sha256)) continue
    const key = stateKey(pull.headSha, target.id, f.sha256)
    const saved = state.assets[key]
    if (saved && saved.status !== 'failed' && ASSET_URL.test(saved.url)) { media.set(f.sha256, saved); reused++; continue }
    let asset
    try {
      asset = parseUploadResponse(await deps.uploadAsset({ path: f.abs, name: e.group + '-' + e.role + f.ext, contentType: f.type, repositoryId: target.id }))
    } catch (err) {
      return failed('upload', 'upload of ' + e.group + '/' + e.role + ' failed: ' + err.message, { next: 'The body was not edited. Rerun the same command; finished uploads are reused. Do not request review.' })
    }
    state.assets[key] = { ...asset, status: 'uploaded' }
    saveState(path, state, fs)
    media.set(f.sha256, asset)
    uploads++
  }

  // Re-read just before the edit, so a concurrent change is not overwritten.
  let latest
  try { latest = await deps.readPull(repo, pr) } catch (err) {
    return failed('reread', 'reading the pull request before the edit failed: ' + err.message, { next: 'The body was not edited. Rerun the same command; finished uploads are reused.' })
  }
  const stale = latest.state !== 'open' ? 'the pull request is ' + latest.state
    : latest.headSha !== pull.headSha ? 'the pull request head moved during publishing'
    : latest.body !== pull.body ? 'the pull request body changed during publishing' : ''
  if (stale) return failed('reread', stale, { next: 'The body was not edited. Rerun the command against the latest pull request.' })
  const region = renderRegion(toRender(groups, f => media.get(f.sha256)), pull.headSha, eol)
  const plan = planBody(latest.body, region)
  if (plan.errors) return failed('plan', plan.errors.join('; '), { next: 'The body was not edited.' })
  try { await deps.patchBody(repo, pr, plan.body) } catch (err) {
    return failed('edit', 'the body edit failed: ' + err.message, { next: 'Check the pull request, then rerun; uploads are reused. Do not request review.' })
  }

  // Read back what a reviewer gets.
  let back
  try { back = await deps.readPullFull(repo, pr) } catch (err) {
    return failed('read-back', 'the body was edited, but reading it back failed: ' + err.message, { next: 'Do not request review. Rerun the same command; uploads are reused.' })
  }
  const marks = new Map(readRegion(back.body).groups.map(g => [g.id, g]))
  const shown = renderedMedia(back.bodyHtml)
  const problems = []
  const toProbe = new Map()
  for (const e of entries(groups)) {
    const a = media.get(e.file.sha256)
    const where = { group: e.group, role: e.role, assetId: a.assetId }
    if (marks.get(e.group)?.media[e.role] !== a.assetId) problems.push({ ...where, problem: 'the group marker is missing or names another asset' })
    else if (!back.body.includes(a.url)) problems.push({ ...where, problem: 'the attachment link is missing from the body' })
    else if (!shown.get(a.assetId)?.has(TAG[e.media])) problems.push({ ...where, problem: 'GitHub did not render it as <' + TAG[e.media] + '>' })
    else toProbe.set(a.assetId, { ...a, media: e.media, sha256: e.file.sha256 })
  }
  for (const [assetId, asset] of toProbe) {
    const result = await probeWithRetry(asset, { fetch: deps.fetch, sleep: deps.sleep, delays: deps.delays })
    if (result === 'ok') continue
    for (const e of entries(groups)) if (media.get(e.file.sha256).assetId === assetId) problems.push({ group: e.group, role: e.role, assetId, problem: 'an anonymous reader cannot load it: ' + result })
  }
  const bad = new Set(problems.map(p => p.assetId))
  for (const [sha, a] of media) {
    const key = stateKey(pull.headSha, target.id, sha)
    state.assets[key] = { url: a.url, assetId: a.assetId, status: bad.has(a.assetId) ? 'failed' : 'verified' }
  }
  saveState(path, state, fs)
  const before = new Set(existing.groups.map(g => g.id))
  const kept = new Set(groups.map(g => g.id))
  const report = {
    mode: 'publish', pullRequest: repo + '#' + pr, head: pull.headSha, region: plan.action, uploads, reused,
    groups: [
      ...groups.map(g => ({ id: g.id, kind: g.kind, change: before.has(g.id) ? 'replace' : 'add' })),
      ...existing.groups.filter(g => !kept.has(g.id)).map(g => ({ id: g.id, kind: g.kind, change: 'remove' })),
    ],
  }
  if (problems.length) {
    return { exitCode: 1, report: { ...report, status: 'failed', stage: 'read-back', problems: problems.map(({ assetId, ...p }) => p), next: 'Do not request review. Rerun the same command; failed assets are uploaded again.' } }
  }
  return { exitCode: 0, report: { ...report, status: 'published', next: 'Every group renders and loads for an anonymous reader. This command does not request review.' } }
}

// ---- GitHub writes through the author's gh session ----------------------------

/** The gh-backed dependencies; exec is a promisified execFile. */
export function githubDeps(exec) {
  const gh = async (args, timeout = 60_000) => (await exec('gh', args, { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024, timeout })).stdout
  return {
    async readRepo(repo) {
      const r = JSON.parse(await gh(['api', 'repos/' + repo]))
      return { id: r.id, push: r.permissions?.push === true }
    },
    async readPull(repo, pr) {
      const p = JSON.parse(await gh(['api', 'repos/' + repo + '/pulls/' + pr]))
      return { state: p.state, headSha: p.head?.sha, body: p.body ?? '' }
    },
    async readPullFull(repo, pr) {
      const p = JSON.parse(await gh(['api', '-H', 'Accept: application/vnd.github.full+json', 'repos/' + repo + '/pulls/' + pr]))
      return { headSha: p.head?.sha, body: p.body ?? '', bodyHtml: p.body_html ?? '' }
    },
    async uploadAsset({ path, name, contentType, repositoryId }) {
      return JSON.parse(await gh(['api', '--method', 'POST', '-H', 'Content-Type: ' + contentType, '--input', path, uploadUrl({ name, contentType, repositoryId })], 180_000))
    },
    async patchBody(repo, pr, body) {
      const dir = nodeFs.mkdtempSync(join(tmpdir(), 'pr-visuals-'))
      try {
        nodeFs.writeFileSync(join(dir, 'body.md'), body)
        await gh(['api', '--method', 'PATCH', '--silent', 'repos/' + repo + '/pulls/' + pr, '-F', 'body=@' + join(dir, 'body.md')])
      } finally { nodeFs.rmSync(dir, { recursive: true, force: true }) }
    },
    fetch: (url, opts) => fetch(url, opts),
    sleep: ms => new Promise(r => setTimeout(r, ms)),
  }
}
