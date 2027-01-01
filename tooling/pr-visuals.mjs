#!/usr/bin/env node
// pnpm pr:visuals: preview or publish the Key visuals region of a pull request
// from a local manifest (OpenSpec changes preview-pr-visuals, publish-pr-visuals).
// This module only reads GitHub; every write lives in pr-visuals-publish.mjs.
//
//   pnpm pr:visuals --pr <n> --manifest <file.json> [--repo <owner/name>]            preview
//   pnpm pr:visuals --pr <n> --manifest <file.json> [--repo <owner/name>] --publish  upload, edit, read back
//
// GitHub is reached through the author's own `gh` session; no token is read or printed.
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import * as nodeFs from 'node:fs'
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path'
import { parseArgs, promisify } from 'node:util'
import { pathToFileURL } from 'node:url'
import { ID, KINDS, isKind, captionProblem, planBody, readRegion, renderRegion, lineBreak } from './pr-visuals-format.mjs'
import { githubDeps, publish, sanitize } from './pr-visuals-publish.mjs'

export const DEFAULT_REPO = 'slax-lab/slax-reader'
export const MAX_BYTES = 10 * 1024 * 1024
export const MAX_GROUPS = 3
const CAPTION_FIELDS = ['surface', 'state', 'theme', 'width', 'change']
const ROLE_MEDIA = { before: 'image', after: 'image', recording: 'video' }
const MP4_BRANDS = new Set(['isom', 'iso2', 'iso4', 'iso5', 'iso6', 'mp41', 'mp42', 'avc1'])

/** Media type from the first bytes of a file, or undefined. */
export function sniff(bytes) {
  const b = Buffer.from(bytes.subarray(0, 12))
  const ascii = (from, to) => b.toString('latin1', from, to)
  if (b.length >= 8 && b.readUInt32BE(0) === 0x89504e47 && b.readUInt32BE(4) === 0x0d0a1a0a) return { media: 'image', type: 'image/png', ext: '.png' }
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { media: 'image', type: 'image/jpeg', ext: '.jpg' }
  if (ascii(0, 4) === 'GIF8') return { media: 'image', type: 'image/gif', ext: '.gif' }
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return { media: 'image', type: 'image/webp', ext: '.webp' }
  // MP4 only: HEIC, AVIF, QuickTime and M4A share the ftyp box but have other brands.
  if (ascii(4, 8) === 'ftyp' && MP4_BRANDS.has(ascii(8, 12))) return { media: 'video', type: 'video/mp4', ext: '.mp4' }
  return undefined
}

/**
 * Check the manifest and every file it names. Returns { groups, errors };
 * groups carry resolved files with their type and SHA-256. Reads only local files.
 */
export function validateManifest(manifest, manifestPath, fs = nodeFs) {
  const errors = []
  const groups = []
  const root = fs.realpathSync(dirname(resolve(manifestPath)))
  const list = manifest?.groups
  if (!Array.isArray(list) || list.length === 0) return { groups, errors: ['manifest: "groups" must be a non-empty array'] }
  const reason = manifest.extraGroupsReason
  if (reason !== undefined && (typeof reason !== 'string' || !reason.trim())) errors.push('manifest: "extraGroupsReason" must be a non-empty string')
  else if (list.length > MAX_GROUPS && reason === undefined) {
    errors.push('manifest: ' + list.length + ' groups; at most ' + MAX_GROUPS + ' unless "extraGroupsReason" says why the change spans more independent surfaces')
  }
  const ids = new Set()
  list.forEach((g, n) => {
    const at = 'group ' + (n + 1) + (typeof g?.id === 'string' ? ' (' + g.id + ')' : '')
    if (!ID.test(g?.id ?? '')) errors.push(at + ': "id" must be lower-case letters, digits and hyphens, at most 40 characters')
    else if (ids.has(g.id)) errors.push(at + ': repeated id')
    else ids.add(g.id)
    const roles = isKind(g?.kind) ? KINDS[g.kind] : undefined
    if (!roles) { errors.push(at + ': "kind" must be one of ' + Object.keys(KINDS).join(', ')); return }
    for (const f of CAPTION_FIELDS) {
      const p = captionProblem(g.caption?.[f])
      if (p) errors.push(at + ': caption.' + f + ' ' + p)
    }
    if (g.caption?.beforeSource !== undefined) {
      if (!roles.includes('before')) errors.push(at + ': caption.beforeSource applies only to groups with a before image')
      else { const p = captionProblem(g.caption.beforeSource); if (p) errors.push(at + ': caption.beforeSource ' + p) }
    }
    const names = Object.keys(g.files ?? {})
    if (names.sort().join() !== [...roles].sort().join()) { errors.push(at + ': kind ' + g.kind + ' needs files ' + roles.join(' and ') + ', got ' + (names.join(', ') || 'none')); return }
    const files = {}
    for (const role of roles) {
      const f = checkFile(g.files[role], root, fs)
      if (f.error) { errors.push(at + ': files.' + role + ' ' + f.error); continue }
      if (f.media !== ROLE_MEDIA[role]) { errors.push(at + ': files.' + role + ' must be ' + (ROLE_MEDIA[role] === 'image' ? 'a PNG, JPEG, WebP or GIF image' : 'an MP4 recording') + ', got ' + f.type); continue }
      files[role] = f
    }
    if (files.before && files.after && files.before.sha256 === files.after.sha256) errors.push(at + ': before and after are the same image')
    groups.push({ id: g.id, kind: g.kind, caption: g.caption, files })
  })
  return { groups: errors.length ? [] : groups, errors }
}

function checkFile(name, root, fs) {
  if (typeof name !== 'string' || !name) return { error: 'must be a file name' }
  if (isAbsolute(name)) return { error: 'must be relative to the manifest' }
  let real
  try { real = fs.realpathSync(resolve(root, name)) } catch { return { error: 'not found: ' + name } }
  const rel = relative(root, real)
  if (rel === '' || rel.startsWith('..' + sep) || rel === '..' || isAbsolute(rel)) return { error: 'must stay inside the manifest directory: ' + name }
  const st = fs.statSync(real)
  if (!st.isFile()) return { error: 'is not a regular file: ' + name }
  if (st.size === 0) return { error: 'is empty: ' + name }
  if (st.size > MAX_BYTES) return { error: 'is larger than 10 MB: ' + name }
  const bytes = fs.readFileSync(real)
  const kind = sniff(bytes)
  if (!kind) return { error: 'is not a supported image or MP4 file: ' + name }
  return { rel: name, abs: real, bytes: st.size, ...kind, sha256: createHash('sha256').update(bytes).digest('hex') }
}

/** A stand-in attachment id derived from the file hash; never a real upload. */
export function placeholderId(sha256) {
  return '00000000-0000-4000-8000-' + sha256.slice(0, 12)
}

/**
 * Plan the region for one pull request. deps.readPull(repo, number) returns
 * { state, draft, headSha, body }. Returns { exitCode, report }.
 */
export async function preview({ repo, pr, manifestPath }, deps) {
  const fs = deps.fs ?? nodeFs
  let manifest
  try { manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) } catch (e) { return fail(['manifest: cannot read ' + manifestPath + ': ' + e.message]) }
  const v = validateManifest(manifest, manifestPath, fs)
  if (v.errors.length) return fail(v.errors)

  const pull = await deps.readPull(repo, pr)
  if (pull.state !== 'open') return fail(['pull request ' + repo + '#' + pr + ' is ' + pull.state + '; key visuals are published only to open pull requests'])
  const existing = readRegion(pull.body)
  if (existing.errors.length) return fail(existing.errors.map(e => 'pull request body: ' + e))

  const groups = v.groups.map(g => ({
    id: g.id, kind: g.kind, caption: g.caption,
    media: Object.fromEntries(Object.entries(g.files).map(([role, f]) => {
      const assetId = placeholderId(f.sha256)
      return [role, { assetId, url: 'https://github.com/user-attachments/assets/' + assetId }]
    })),
  }))
  const region = renderRegion(groups, pull.headSha, lineBreak(pull.body ?? ''))
  const plan = planBody(pull.body, region)
  if (plan.errors) return fail(plan.errors.map(e => 'pull request body: ' + e))

  const before = new Set(existing.groups.map(g => g.id))
  const after = new Set(groups.map(g => g.id))
  return {
    exitCode: 0,
    report: {
      mode: 'preview',
      pullRequest: repo + '#' + pr,
      draft: pull.draft,
      head: pull.headSha,
      region: plan.action,
      groups: [
        ...groups.map(g => ({ id: g.id, kind: g.kind, change: before.has(g.id) ? 'replace' : 'add' })),
        ...existing.groups.filter(g => !after.has(g.id)).map(g => ({ id: g.id, kind: g.kind, change: 'remove' })),
      ],
      files: v.groups.flatMap(g => Object.entries(g.files).map(([role, f]) => ({ group: g.id, role, file: f.rel, type: f.type, bytes: f.bytes }))),
      note: 'Preview only: nothing was uploaded or edited. Attachment ids in the region are placeholders. Rerun with --publish to write.',
      regionText: region,
    },
  }
}

/** Validate the manifest, then publish. Nothing reaches GitHub for an invalid manifest. */
export async function publishFromManifest({ repo, pr, manifestPath }, deps) {
  const fs = deps.fs ?? nodeFs
  let manifest
  try { manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) } catch (e) { return fail(['manifest: cannot read ' + manifestPath + ': ' + e.message], 'publish') }
  const v = validateManifest(manifest, manifestPath, fs)
  if (v.errors.length) return fail(v.errors, 'publish')
  return publish({ repo, pr, groups: v.groups }, deps)
}

function fail(errors, mode = 'preview') {
  return { exitCode: 1, report: { mode, status: 'refused', errors } }
}

/** Read-only GitHub access through gh. Only GET requests to repos/... are possible. */
export function ghArgs(path) {
  const m = /^repos\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)\/pulls\/[0-9]+$/.exec(path)
  if (!m || /^\.+$/.test(m[1]) || /^\.+$/.test(m[2])) throw new Error('refusing GitHub path ' + path)
  return ['api', path]
}

export const github = {
  async readPull(repo, pr) {
    const { stdout } = await promisify(execFile)('gh', ghArgs('repos/' + repo + '/pulls/' + pr), { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, timeout: 60_000 })
    const p = JSON.parse(stdout)
    return { state: p.state, draft: p.draft, headSha: p.head?.sha, body: p.body ?? '' }
  },
}

export function parseCli(argv) {
  const { values } = parseArgs({ args: argv, options: { pr: { type: 'string' }, manifest: { type: 'string' }, repo: { type: 'string' }, publish: { type: 'boolean' } }, strict: true })
  if (!/^[1-9][0-9]*$/.test(values.pr ?? '') || !values.manifest) return { error: 'usage: pnpm pr:visuals --pr <number> --manifest <file.json> [--repo <owner/name>] [--publish]' }
  const repo = values.repo ?? DEFAULT_REPO
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo) || repo.split('/').some(p => /^\.+$/.test(p))) return { error: '--repo must be <owner/name>' }
  return { repo, pr: Number(values.pr), manifestPath: values.manifest, publish: values.publish === true }
}

async function main() {
  let opts
  try { opts = parseCli(process.argv.slice(2)) } catch (e) { opts = { error: e.message } }
  if (opts.error) { console.error(opts.error); process.exit(2) }
  const { exitCode, report } = opts.publish ? await publishFromManifest(opts, githubDeps(promisify(execFile))) : await preview(opts, { readPull: github.readPull })
  const { regionText, ...summary } = report
  console.log(JSON.stringify(summary, null, 2))
  if (regionText) console.log('\n' + regionText)
  process.exit(exitCode)
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch(e => { console.error('pr:visuals failed: ' + sanitize(e.message)); process.exit(1) })
}
