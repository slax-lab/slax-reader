#!/usr/bin/env node
import { execFileSync, spawnSync } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  APP_LINES, LOCALES, STORE_LIMITS, appItemIds, appText, applyWording, compareVersions, flatten, itemIds,
  markdownSection, mobileFileCounts, overLimit, parseEntry, prNumberFromSubject, productsOf, publishedBaselines, siteFiles,
  appStoreTextErrors, ascLocale, mergeEntry, uiLabels, validateSelection, validateTranslation, withAppleReleaseNotes, worthPublishing,
} from './release-notes/lib.mjs'
import { appStoreConnectToken, selectBuild } from './release-notes/app-store-connect.mjs'
import { googleAccessToken, preparePlayDraft } from './release-notes/google-play.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const prompt = (name) => readFileSync(join(root, 'tooling/release-notes/prompts', `${name}.md`), 'utf8')
const REPO = process.env.GITHUB_REPOSITORY || 'slax-lab/slax-reader'
const SLAX_HOME = 'slax-lab/slax-home'
const SITE_BRANCH = 'bot/reader-changelog'
// The Reader team maintains slax-home; SLAX_HOME_REVIEWERS overrides it with users or team:<slug> entries.
const DEFAULT_REVIEWERS = 'team:reader-core'
const MAX_ATTEMPTS = 4
const log = []

const git = (...args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', maxBuffer: 64 << 20 }).trim()
const tryGit = (...args) => { try { return git(...args) } catch { return '' } }
const isDocumentation = (file) => /\.md$/i.test(file) || /^(docs|openspec)\//.test(file)
const isAncestor = (a, b) => spawnSync('git', ['-C', root, 'merge-base', '--is-ancestor', a, b]).status === 0

async function github(path, { token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN, method = 'GET', body } = {}) {
  const response = await fetch(`https://api.github.com/${path}`, {
    method,
    headers: { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  })
  if (response.status === 404) return null
  if (!response.ok) throw new Error(`GitHub ${method} ${path} failed with ${response.status}: ${(await response.text()).slice(0, 300)}`)
  return response.status === 204 ? null : response.json()
}

// ---------------------------------------------------------------- inputs

function prCommits(range) {
  const out = []
  for (const line of git('log', '--format=%H%x09%s', range).split('\n').filter(Boolean)) {
    const [sha, subject] = line.split('\t')
    const pr = prNumberFromSubject(subject)
    // Documentation never ships to users, so it does not place a pull request on a platform.
    const files = git('diff', '--name-only', `${sha}^1`, sha).split('\n').filter((f) => f && !isDocumentation(f))
    if (pr && files.length) out.push({ sha, pr, files })
  }
  return out
}

function openspecFor(body) {
  const id = body.match(/OpenSpec:\s*`?([a-z0-9][a-z0-9-]*)`?/i)?.[1]
  if (!id || /^n\/?a$/i.test(body.match(/OpenSpec:\s*`?([^`\s]+)/i)?.[1] ?? '')) return null
  const archive = join(root, 'openspec/changes/archive')
  const dirs = [join(root, 'openspec/changes', id), ...(existsSync(archive) ? readdirSync(archive).filter((d) => d.endsWith(`-${id}`)).map((d) => join(archive, d)) : [])]
  const dir = dirs.find((d) => existsSync(join(d, 'proposal.md')))
  if (!dir) return { id }
  const requirements = []
  const specs = join(dir, 'specs')
  if (existsSync(specs)) for (const capability of readdirSync(specs)) {
    const file = join(specs, capability, 'spec.md')
    if (existsSync(file)) for (const m of readFileSync(file, 'utf8').matchAll(/### Requirement: (.+)\n+([^\n]+)/g)) requirements.push(`${m[1]}: ${m[2].slice(0, 300)}`)
  }
  return { id, whatChanges: markdownSection(readFileSync(join(dir, 'proposal.md'), 'utf8'), 'What Changes').slice(0, 700), requirements: requirements.slice(0, 4) }
}

const prCache = new Map()
async function describe(commit) {
  if (!prCache.has(commit.pr)) prCache.set(commit.pr, await github(`repos/${REPO}/pulls/${commit.pr}`))
  const pr = prCache.get(commit.pr)
  if (!pr) throw new Error(`pull request #${commit.pr} not found`)
  const body = pr.body ?? ''
  const entry = { pr: commit.pr, title: pr.title, mergedAt: pr.merged_at ?? '', touches: productsOf(commit.files), summary: (markdownSection(body, 'Change summary') || body).slice(0, 900), openspec: openspecFor(body) }
  if (commit.files.some((f) => f.startsWith('apps/mobile/'))) entry.mobileFiles = mobileFileCounts(commit.files)
  return entry
}

// A hotfix branch is merged into the branch that needed it and then propagated to the others with
// new pull requests; only its first merge is a release, so later propagation merges are dropped.
const hotfixFirst = new Map()
async function isHotfixPropagation(pr) {
  const head = prCache.get(pr)?.head?.ref ?? ''
  if (!head.startsWith('hotfix/')) return false
  if (!hotfixFirst.has(head)) {
    const merged = ((await github(`repos/${REPO}/pulls?state=closed&per_page=100&head=${REPO.split('/')[0]}:${encodeURIComponent(head)}`)) ?? []).filter((p) => p.merged_at)
    hotfixFirst.set(head, merged.sort((a, b) => a.merged_at.localeCompare(b.merged_at))[0]?.number ?? pr)
  }
  return hotfixFirst.get(head) !== pr
}

async function describeAll(commits) {
  const unique = [...new Map(commits.map((c) => [c.pr, c])).values()]
  const described = []
  for (const commit of unique) {
    const entry = await describe(commit)
    if (!(await isHotfixPropagation(commit.pr))) described.push(entry)
  }
  // The prompt relies on merge order to describe only the final state.
  return described.sort((a, b) => a.mergedAt.localeCompare(b.mergedAt) || a.pr - b.pr)
}

const touches = (commit, ...prefixes) => commit.files.some((f) => prefixes.some((p) => f.startsWith(p)))
const versionAt = (ref, file) => JSON.parse(git('show', `${ref}:${file}`)).version
function changeCommit(head, file, needle) {
  return git('log', head, '--first-parent', '--format=%H', `-S${needle}`, '--', file).split('\n').filter(Boolean).at(-1) ?? null
}
function extensionCommit(head, version) {
  const tag = tryGit('rev-parse', '--verify', '--quiet', `refs/tags/ext-v${version}^{commit}`)
  return tag || changeCommit(head, 'apps/extension/package.json', `"version": "${version}"`)
}
const appVersionCommit = (head, version) => changeCommit(head, 'apps/mobile/package.json', `"version": "${version}"`)

function labelsFor(prs) {
  const en = flatten(JSON.parse(readFileSync(join(root, 'apps/web/i18n/locales/en.json'), 'utf8')))
  const zh = flatten(JSON.parse(readFileSync(join(root, 'apps/web/i18n/locales/zh.json'), 'utf8')))
  const corpus = prs.map((p) => `${p.title}\n${p.summary}\n${p.openspec?.whatChanges ?? ''}\n${(p.openspec?.requirements ?? []).join('\n')}`).join('\n')
  return uiLabels(en, zh, corpus)
}

async function slaxHomeEntries() {
  // slax-home is public; without its own token the reads go unauthenticated, because the slax-reader token cannot read it.
  const token = process.env.SLAX_HOME_TOKEN || null
  const open = (await github(`repos/${SLAX_HOME}/pulls?state=open&head=${SLAX_HOME.split('/')[0]}:${SITE_BRANCH}`, { token })) ?? []
  // The open branch goes first so its extended entries, with their newer source commits, win over main's copies.
  const refs = [...(open.length ? [SITE_BRANCH] : []), 'main']
  const entries = new Map()
  for (const ref of refs) {
    const listing = await github(`repos/${SLAX_HOME}/contents/src/content/reader-changelog/en?ref=${encodeURIComponent(ref)}`, { token })
    if (!Array.isArray(listing) || !listing.length) throw new Error(`slax-home ${ref} has no readable reader-changelog/en listing`)
    // Read newest first until every platform group has its latest entry, however old it is.
    const found = new Set()
    for (const file of listing.filter((f) => f.name.endsWith('.md')).sort((a, b) => b.name.localeCompare(a.name))) {
      if (found.size === 3 && entries.size >= 12) break
      if (!entries.has(file.name)) {
        // A failed read would move a baseline back and republish old items, so it fails the run.
        const response = await fetch(file.download_url)
        if (!response.ok) throw new Error(`reading slax-home ${ref}:${file.name} returned ${response.status}`)
        const entry = parseEntry(file.name, await response.text())
        if (!entry) throw new Error(`slax-home ${ref}:${file.name} has no readable frontmatter`)
        entries.set(file.name, entry)
      }
      const entry = entries.get(file.name)
      for (const group of Object.keys(publishedBaselines(entry ? [entry] : []))) found.add(group)
    }
  }
  return { entries: [...entries.values()], openPullRequest: open[0] ?? null }
}

async function siteInput(head, date) {
  const { entries, openPullRequest } = await slaxHomeEntries()
  const published = publishedBaselines(entries)
  const extensionVersion = versionAt(head, 'apps/extension/package.json')
  const appVersion = versionAt(head, 'apps/mobile/package.json')
  const sections = {}
  const ranges = {}

  // Generated entries record the commit they cover; older hand-written entries are mapped through their version label.
  const sourceOf = (entry) => (entry?.source && /^[0-9a-f]{40}$/.test(entry.source) && isAncestor(entry.source, head) ? entry.source : null)
  const extBase = published.Extensions && (sourceOf(published.Extensions) || extensionCommit(head, published.Extensions.version))
  if (published.Extensions && !extBase) throw new Error(`cannot map the Extensions entry ${published.Extensions.name} to a commit; add an ext-v${published.Extensions.version} tag or a source field`)
  if (extBase && compareVersions(extensionVersion, published.Extensions.version) > 0) {
    ranges.Extensions = { from: extBase, label: `Browser Extension ${published.Extensions.version} to ${extensionVersion}` }
    sections.Extensions = prCommits(`${extBase}..${head}`).filter((c) => touches(c, 'apps/extension/'))
  }
  const appBase = published.App && (sourceOf(published.App) || appVersionCommit(head, published.App.version))
  if (published.App && !appBase) throw new Error(`cannot map the App entry ${published.App.name} to a commit; add a source field to it`)
  if (appBase && compareVersions(appVersion, published.App.version) > 0) {
    ranges.App = { from: appBase, label: `App ${published.App.version} to ${appVersion}` }
    sections.App = prCommits(`${appBase}..${head}`).filter((c) => touches(c, 'apps/mobile/'))
  }
  if (published.Web) {
    const label = published.Web.version
    const webBase = process.env.RELEASE_NOTES_WEB_BASE || sourceOf(published.Web) || (published.Extensions && label === published.Extensions.version ? extBase : null) || extensionCommit(head, label) || appVersionCommit(head, label)
    if (!webBase) throw new Error(`cannot map the Web entry ${published.Web.name} (version ${label}) to a commit; set RELEASE_NOTES_WEB_BASE`)
    const extensionIds = new Set((sections.Extensions ?? []).map((c) => c.pr))
    ranges.Web = { from: webBase, label: `Web and backend changes since the ${published.Web.date} Web entry` }
    sections.Web = prCommits(`${webBase}..${head}`).filter((c) => touches(c, 'apps/web/', 'apps/api/') && !extensionIds.has(c.pr) && !(touches(c, 'apps/extension/') && extBase && isAncestor(c.sha, extBase)))
  }

  const described = {}
  for (const [k, commits] of Object.entries(sections)) if (commits.length) described[k] = { release: ranges[k].label, prs: await describeAll(commits) }
  const recent = entries.filter((e) => Object.values(published).some((p) => p && e.date >= p.date)).map((e) => `### ${e.name}\n${e.body}`).join('\n\n')
  const allPrs = Object.values(described).flatMap((s) => s.prs)
  return { input: { site: { sections: described, alreadyPublished: recent }, uiLabels: labelsFor(allPrs) }, meta: { date, head, appVersion, extensionVersion, ranges, openPullRequest: openPullRequest?.number ?? null } }
}

async function appInput(head, liveBuild) {
  const base = changeCommit(head, 'apps/mobile/package.json', `"buildNumber": ${liveBuild},`)
  if (!base) throw new Error(`no commit on ${head} sets apps/mobile/package.json buildNumber ${liveBuild}`)
  const pkg = JSON.parse(git('show', `${head}:apps/mobile/package.json`))
  const prs = await describeAll(prCommits(`${base}..${head}`).filter((c) => touches(c, 'apps/mobile/')))
  return { input: { app: { release: `App ${pkg.version} (${pkg.buildNumber}), changes since the live store build ${liveBuild}`, prs }, uiLabels: labelsFor(prs) }, meta: { version: pkg.version, buildNumber: pkg.buildNumber, liveBuild, base } }
}

// ---------------------------------------------------------------- model

async function callModel(step, text) {
  const started = Date.now()
  let raw
  if (process.env.RELEASE_NOTES_LLM_COMMAND) {
    const [cmd, ...args] = process.env.RELEASE_NOTES_LLM_COMMAND.split(' ').filter(Boolean)
    const r = spawnSync(cmd, [...args, text], { encoding: 'utf8', maxBuffer: 16 << 20, cwd: process.env.RELEASE_NOTES_LLM_CWD || tmpdir(), stdio: ['ignore', 'pipe', 'ignore'] })
    if (r.status !== 0) throw new Error(`${step}: model command exited with ${r.status}`)
    raw = r.stdout
  } else {
    if (!process.env.DEEPSEEK_API_KEY) throw new Error('DEEPSEEK_API_KEY is not set')
    const response = await fetch('https://api.deepseek.com/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.DEEPSEEK_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: process.env.RELEASE_NOTES_MODEL || 'deepseek-flash', messages: [{ role: 'user', content: text }], response_format: { type: 'json_object' }, temperature: 0.3 }),
      signal: AbortSignal.timeout(240_000),
    })
    if (!response.ok) throw new Error(`${step}: DeepSeek returned ${response.status}: ${(await response.text()).slice(0, 300)}`)
    raw = (await response.json()).choices?.[0]?.message?.content ?? ''
  }
  const entry = { step, seconds: Math.round((Date.now() - started) / 1000), raw }
  log.push(entry)
  try { entry.json = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1)) } catch (e) { entry.parseError = String(e) }
  return entry
}

async function withRetries(step, first, validate, retry) {
  let entry = await callModel(`${step}#1`, first)
  for (let attempt = 2; ; attempt++) {
    const errors = entry.json ? await validate(entry.json) : [`reply is not valid JSON: ${entry.parseError}`]
    entry.errors = errors
    if (!errors.length) return entry.json
    if (attempt > MAX_ATTEMPTS) throw new Error(`${step} still fails after ${MAX_ATTEMPTS} attempts:\n${errors.join('\n')}`)
    entry = await callModel(`${step}#${attempt}`, retry(entry, errors))
  }
}

const jsonOf = (entry) => entry.raw.slice(entry.raw.indexOf('{'), entry.raw.lastIndexOf('}') + 1)

async function generate(input) {
  const select = prompt('select')
  const rules = select.slice(0, select.lastIndexOf('# Input'))
  const selection = await withRetries('select', `${select}\n${JSON.stringify(input)}`, (o) => validateSelection(o, input, { wording: false }), (prev, errors) =>
    `Your previous reply failed these checks. Return the complete corrected JSON object only. Rewrite only the items the errors name, using the pull requests in the input for facts, and keep everything else as it is. Fix the wording of a named item; do not drop it, merge it away, or move it to another type to avoid the error. Do not use any tools.\n\n## Errors\n${errors.join('\n')}\n\n## Rules\n${rules}\n## Previous reply\n${jsonOf(prev)}\n\n## Input\n${JSON.stringify(input)}`)

  const warnings = []
  const prs = new Map([...Object.values(input.site?.sections ?? {}).flatMap((s) => s.prs), ...(input.app?.prs ?? [])].map((p) => [p.pr, p]))
  const copyInput = Object.fromEntries(Object.entries(itemIds(selection)).map(([id, it]) => [id, { list: id.split('.').slice(0, id.startsWith('site.') ? 2 : 1).join('.'), type: it.type, 'zh-Hans': it['zh-Hans'], en: it.en, from: (it.sources ?? []).map((n) => prs.get(n)?.summary?.slice(0, 400)) }]))
  let edited = selection
  if (Object.keys(copyInput).length) {
    const copyedit = `${prompt('copyedit')}\n${JSON.stringify(copyInput, null, 1)}`
    const retry = (prev, errors) => `${copyedit}\n\nYour previous reply failed these checks; return the complete corrected JSON:\n${errors.join('\n')}\n\nPrevious reply:\n${jsonOf(prev)}`
    // Rule violations and advisory clarity findings have separate budgets: four failed checks stop the run,
    // and items still unclear after two review rounds are published as drafts for human review.
    let failures = 0
    let reviewRounds = 0
    let edits
    for (let entry = await callModel('copyedit#1', copyedit), attempt = 2; ; attempt++) {
      const errors = entry.json ? validateSelection(applyWording(selection, entry.json), input) : [`reply is not valid JSON: ${entry.parseError}`]
      entry.errors = errors
      if (errors.length) {
        if (++failures >= MAX_ATTEMPTS) throw new Error(`copyedit still fails after ${MAX_ATTEMPTS} failed attempts:\n${errors.join('\n')}`)
        entry = await callModel(`copyedit#${attempt}`, retry(entry, errors))
        continue
      }
      const items = Object.fromEntries(Object.entries(itemIds(applyWording(selection, entry.json))).map(([id, it]) => [id, { 'zh-Hans': it['zh-Hans'], en: it.en }]))
      const review = await callModel('review', `${prompt('review')}\n${JSON.stringify(items, null, 1)}`)
      const problems = Object.entries(review.json ?? {}).filter(([id, v]) => items[id] && v?.clear === false).map(([id, v]) => `${id}: an end user would not understand this item (${v.problem}): ${items[id]['zh-Hans']}`)
      review.errors = problems
      if (!problems.length) { edits = entry.json; break }
      if (++reviewRounds > 2) { warnings.push(...problems); edits = entry.json; break }
      entry = await callModel(`copyedit#${attempt}`, retry(entry, problems))
    }
    edited = applyWording(selection, edits)
  }

  const items = Object.fromEntries(Object.entries(itemIds(edited)).map(([id, it]) => [id, { 'zh-Hans': it['zh-Hans'], en: it.en }]))
  let translation = {}
  if (Object.keys(items).length) {
    const translate = `${prompt('translate')}\n${JSON.stringify(items, null, 1)}`
    translation = await withRetries('translate', translate, (t) => validateTranslation(t, items), (prev, errors) => `${translate}\n\nYour previous reply failed these checks; return the complete corrected JSON:\n${errors.join('\n')}\n\nPrevious reply:\n${jsonOf(prev)}`)
  }
  for (const [id, v] of Object.entries(items)) translation[id] = { ...translation[id], ...v }

  if (input.app) {
    const wordingItems = () => Object.fromEntries(Object.entries(itemIds(edited)).map(([id, it]) => [id, { 'zh-Hans': it['zh-Hans'], en: it.en }]))
    let errors = []
    for (let attempt = 1; ; attempt++) {
      const over = overLimit(edited, translation, 'Android')
      if (!over.length && !errors.length) break
      if (attempt > 3) throw new Error(`shortening still fails after 3 attempts:\n${[...errors, ...over.map((l) => `${l}: Google Play text over ${STORE_LIMITS.Android} characters`)].join('\n')}`)
      const named = errors.map((e) => e.match(/^app\.\d+\.([A-Za-z-]+):/)?.[1]).filter(Boolean)
      const targets = [...new Set([...over, ...named, ...(errors.some((e) => /^app[:.[]/.test(e) && !/^app\.\d+\.[A-Za-z-]+:/.test(e)) ? ['en', 'zh-Hans'] : [])])]
      const limits = Object.fromEntries(targets.map((l) => [l, STORE_LIMITS.Android - [...APP_LINES.opener].length - [...APP_LINES.closers.Android[l]].length - 20]))
      const current = Object.fromEntries(appItemIds(edited, 'Android').map((id) => [id, Object.fromEntries([...new Set(['en', ...targets])].map((l) => [l, translation[id][l]]))]))
      const retry = errors.length ? `\n\nThe previous shortening failed these checks; fix them as well:\n${errors.join('\n')}` : ''
      const r = await callModel(`shorten#${attempt}`, `${prompt('shorten')}\n${JSON.stringify({ limits, items: current }, null, 1)}${retry}`)
      for (const [id, v] of Object.entries(r.json ?? {})) for (const [l, t] of Object.entries(v ?? {})) if (id in current && targets.includes(l) && typeof t === 'string') {
        translation[id][l] = t.replace(/^\s*[-•]\s+/, '')
        if (l === 'en' || l === 'zh-Hans') itemIds(edited)[id][l] = translation[id][l]
      }
      // Shortened en and zh-Hans text must still satisfy every wording rule, not only the length limit.
      errors = [...validateSelection(edited, input), ...validateTranslation(translation, wordingItems())]
    }
    const rejected = appStoreTextErrors(edited, translation)
    if (rejected.length) throw new Error(rejected.join('\n'))
    const iosOver = overLimit(edited, translation, 'iOS')
    if (iosOver.length) throw new Error(`App Store text is over ${STORE_LIMITS.iOS} characters in ${iosOver.join(', ')}`)
  }
  return { selection: edited, translation, warnings }
}

// ---------------------------------------------------------------- output

function write(dir, name, content) {
  const file = join(dir, name)
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, content)
}

function finish(dir, result, extra) {
  write(dir, 'result.json', `${JSON.stringify({ ...extra, ...result }, null, 1)}\n`)
  write(dir, 'model-log.json', `${JSON.stringify(log.map(({ json, ...e }) => e), null, 1)}\n`)
}

const sourceList = (items) => [...new Set(items.flatMap((it) => it.sources ?? []))].sort((a, b) => a - b).map((n) => `#${n}`).join(' ')

async function siteCommand(dir, head) {
  const date = process.env.RELEASE_NOTES_DATE || git('log', '-1', '--format=%cs', head)
  const { input, meta } = await siteInput(head, date)
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(dir, { recursive: true })
  if (!Object.keys(input.site.sections).length) {
    finish(dir, { selection: null }, { meta, input })
    write(dir, 'summary.md', '## Site release notes\n\nNo platform has unpublished changes.\n')
    return
  }
  const result = await generate(input)
  const files = siteFiles(result.selection, result.translation, meta)
  for (const f of files) write(join(dir, 'slax-home'), f.path, f.content)
  finish(dir, result, { meta, input, files: files.map((f) => f.path) })
  const sections = result.selection.site?.sections ?? {}
  const lines = ['## Site release notes', '', ...Object.entries(sections).filter(([, v]) => worthPublishing(v)).flatMap(([k, v]) => [`**${k}** (${input.site.sections[k].release})`, '', ...v.map((it) => `- ${it['zh-Hans']} (${(it.sources ?? []).map((n) => `#${n}`).join(' ')})`), ''])]
  if (result.warnings.length) lines.push('### Needs human review', '', ...result.warnings.map((w) => `- ${w}`), '')
  write(dir, 'summary.md', `${lines.join('\n')}\n`)
}

async function appCommand(dir, head, liveBuild) {
  const { input, meta } = await appInput(head, liveBuild)
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(dir, { recursive: true })
  const result = input.app.prs.length ? await generate(input) : { selection: { app: { items: [] } }, translation: {}, warnings: [] }
  const texts = Object.fromEntries(['iOS', 'Android'].map((p) => [p, Object.fromEntries(LOCALES.map((l) => [l, appText(result.selection, result.translation, l, p)]))]))
  finish(dir, result, { meta, input, texts })
  write(dir, 'what-to-test.txt', `${texts.iOS['zh-Hans']}\n`)
  const block = (p) => LOCALES.map((l) => `<details><summary>${l} (${[...texts[p][l]].length} / ${STORE_LIMITS[p]})</summary>\n\n\`\`\`text\n${texts[p][l]}\n\`\`\`\n\n</details>`).join('\n')
  write(dir, 'summary.md', [`## App ${meta.version} (${meta.buildNumber}) release notes`, '', `Changes since the live App Store build ${liveBuild}: ${sourceList(result.selection.app.items) || 'none'}`, '', '### Google Play (copy into the release when promoting)', '', block('Android'), '', '### App Store', '', block('iOS'), ...(result.warnings.length ? ['', '### Needs human review', '', ...result.warnings.map((w) => `- ${w}`)] : []), ''].join('\n'))
}

async function openSitePr(dir) {
  const token = process.env.SLAX_HOME_TOKEN
  if (!token) throw new Error('SLAX_HOME_TOKEN is not set')
  const result = JSON.parse(readFileSync(join(dir, 'result.json'), 'utf8'))
  if (!result.files?.length) { console.log('No site files to publish.'); return }
  const work = join(tmpdir(), `slax-home-${Date.now()}`)
  const basic = Buffer.from(`x-access-token:${token}`).toString('base64')
  if (process.env.GITHUB_ACTIONS) console.log(`::add-mask::${basic}`)
  // The credential travels in the environment, so a failing git command cannot print it with its arguments.
  const env = { ...process.env, GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'http.https://github.com/.extraheader', GIT_CONFIG_VALUE_0: `AUTHORIZATION: basic ${basic}` }
  const g = (...args) => execFileSync('git', ['-C', work, ...args], { encoding: 'utf8', env }).trim()
  execFileSync('git', ['clone', '--quiet', '--depth=1', '--no-single-branch', `https://github.com/${SLAX_HOME}.git`, work], { env })
  // Look the open pull request up again with the slax-home token, so an open branch is never force-pushed.
  const openNow = (await github(`repos/${SLAX_HOME}/pulls?state=open&head=${SLAX_HOME.split('/')[0]}:${SITE_BRANCH}`, { token })) ?? []
  const open = openNow[0]?.number ?? null
  if (result.meta.openPullRequest !== open) throw new Error(`the open slax-home pull request changed since generation (${result.meta.openPullRequest ?? 'none'} -> ${open ?? 'none'}); rerun the workflow`)
  const append = Boolean(open && g('ls-remote', '--heads', 'origin', SITE_BRANCH))
  g('checkout', '--quiet', '-B', SITE_BRANCH, append ? `origin/${SITE_BRANCH}` : 'origin/main')
  for (const path of result.files) {
    const target = join(work, path)
    const generated = readFileSync(join(dir, 'slax-home', path), 'utf8')
    mkdirSync(dirname(target), { recursive: true })
    // A same-day entry with the same version label may already exist on the branch or on main; extend it instead of replacing it.
    const onMain = append && !existsSync(target) ? (() => { try { return g('show', `origin/main:${path}`) + '\n' } catch { return null } })() : null
    const existing = existsSync(target) ? readFileSync(target, 'utf8') : onMain
    writeFileSync(target, existing ? mergeEntry(existing, generated) : generated)
  }
  g('add', '--', ...result.files)
  if (g('status', '--porcelain')) {
    g('-c', 'user.name=slax-release-notes', '-c', 'user.email=release-notes@slax.com', 'commit', '--quiet', '-m', `docs: add Reader changelog for ${result.meta.date}`)
    // A leftover branch from a merged or closed pull request is replaced; an open one is appended to.
    g('push', '--quiet', ...(append ? [] : ['--force']), 'origin', SITE_BRANCH)
  } else if (!append) {
    console.log('slax-home main already contains these files.')
    return
  } else console.log('The open pull request already contains these files; refreshing its description and reviewers.')
  const summary = readFileSync(join(dir, 'summary.md'), 'utf8')
  const source = process.env.GITHUB_SERVER_URL && process.env.GITHUB_RUN_ID ? `${process.env.GITHUB_SERVER_URL}/${REPO}/actions/runs/${process.env.GITHUB_RUN_ID}` : REPO
  const marker = `<!-- release-notes:${result.meta.date}:${result.meta.head} -->`
  const block = `${marker}\n${summary}\nGenerated by ${source}.\n${marker}`
  let number = open
  if (number) {
    const pr = await github(`repos/${SLAX_HOME}/pulls/${number}`, { token })
    const body = pr.body ?? ''
    const start = body.indexOf(marker)
    const end = start >= 0 ? body.indexOf(marker, start + marker.length) : -1
    const next = start >= 0 && end > start ? `${body.slice(0, start)}${block}${body.slice(end + marker.length)}` : `${body}\n\n---\n\n${block}`
    await github(`repos/${SLAX_HOME}/pulls/${number}`, { token, method: 'PATCH', body: { body: next } })
  } else {
    const pr = await github(`repos/${SLAX_HOME}/pulls`, { token, method: 'POST', body: { title: 'docs: update Slax Reader changelog', head: SITE_BRANCH, base: 'main', body: `Generated from merged slax-reader pull requests. Review the wording in every locale before merging; edits on this branch are kept.\n\n${block}` } })
    number = pr.number
  }
  const reviewers = (process.env.SLAX_HOME_REVIEWERS || DEFAULT_REVIEWERS).split(',').map((s) => s.trim()).filter(Boolean)
  try {
    await github(`repos/${SLAX_HOME}/pulls/${number}/requested_reviewers`, { token, method: 'POST', body: { reviewers: reviewers.filter((r) => !r.startsWith('team:')), team_reviewers: reviewers.filter((r) => r.startsWith('team:')).map((r) => r.slice(5)) } })
  } catch (error) {
    console.log(`::warning::Could not request reviewers ${reviewers.join(', ')}: ${error.message}`)
  }
  console.log(`https://github.com/${SLAX_HOME}/pull/${number}`)
}

// A main push releases an App version only when it brings a new Mobile build number.
function appRelease(before, head, force) {
  const read = (ref) => { try { return JSON.parse(git('show', `${ref}:apps/mobile/package.json`)) } catch { return null } }
  const current = read(head)
  // Without a pushed-before commit (manual runs, new branches) nothing counts as a new build.
  const previous = before && !/^0+$/.test(before) ? read(before) : null
  const changed = Boolean(current && (force || (previous && previous.buildNumber !== current.buildNumber)))
  const out = { changed, version: current?.version ?? '', build: current?.buildNumber ?? '' }
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, Object.entries(out).map(([k, v]) => `${k}=${v}\n`).join(''))
  console.log(JSON.stringify(out))
}

// Use the store credentials EAS already keeps for submissions, read the way eas-cli reads them,
// so no second App Store Connect key or Google Play service account has to live in GitHub.
async function easContext() {
  const config = readFileSync(join(root, 'apps/mobile/app.config.ts'), 'utf8')
  const projectId = config.match(/easProjectId = '([0-9a-f-]{36})'/)?.[1]
  const bundleIdentifier = config.match(/bundleIdentifier: uiFixture \? fixtureIosId : '([\w.]+)'/)?.[1]
  const packageName = config.match(/package: uiFixture \? fixtureAndroidId : '([\w.]+)'/)?.[1]
  const projectName = config.match(/slug: uiFixture \? '[\w-]+' : '([\w-]+)'/)?.[1]
  if (!projectId || !bundleIdentifier || !packageName || !projectName) throw new Error('cannot read the EAS project, slug, bundle identifier and package from apps/mobile/app.config.ts')
  let dir = dirname(realpathSync(execFileSync('sh', ['-c', 'command -v eas'], { encoding: 'utf8' }).trim()))
  while (!existsSync(join(dir, 'package.json')) || JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')).name !== 'eas-cli') {
    if (dirname(dir) === dir) throw new Error('cannot locate the installed eas-cli package')
    dir = dirname(dir)
  }
  const eas = createRequire(join(dir, 'package.json'))
  const { createGraphqlClient } = eas('./build/commandUtils/context/contextUtils/createGraphqlClient')
  const { getOwnerAccountForProjectIdAsync } = eas('./build/project/projectUtils')
  // CI authenticates with EXPO_TOKEN; locally eas-cli supplies the session of `eas login`, as for its own commands.
  const { default: SessionManager } = eas('./build/user/SessionManager')
  const session = new SessionManager()
  const auth = { accessToken: session.getAccessToken(), sessionSecret: session.getSessionSecret() }
  if (!auth.accessToken && !auth.sessionSecret) throw new Error('set EXPO_TOKEN or run eas login')
  const graphqlClient = createGraphqlClient(auth)
  const account = await getOwnerAccountForProjectIdAsync(graphqlClient, projectId)
  return { eas, graphqlClient, account, projectName, bundleIdentifier, packageName }
}

async function ascKeyFromEas() {
  const { eas, graphqlClient, account, projectName, bundleIdentifier } = await easContext()
  const { getAscApiKeyForAppSubmissionsAsync } = eas('./build/credentials/ios/api/GraphqlClient')
  const { AppStoreConnectApiKeyQuery } = eas('./build/graphql/queries/AppStoreConnectApiKeyQuery')
  const stored = await getAscApiKeyForAppSubmissionsAsync(graphqlClient, { account, projectName, bundleIdentifier })
  if (!stored) throw new Error(`EAS has no App Store Connect API key for ${bundleIdentifier}`)
  const key = await AppStoreConnectApiKeyQuery.getByIdAsync(graphqlClient, stored.id)
  return { keyId: key.keyIdentifier, issuerId: key.issuerIdentifier, privateKey: key.keyP8 }
}

async function playKeyFromEas() {
  const { eas, graphqlClient, account, projectName, packageName } = await easContext()
  const { getAndroidAppCredentialsWithCommonFieldsAsync } = eas('./build/credentials/android/api/GraphqlClient')
  const { GoogleServiceAccountKeyQuery } = eas('./build/graphql/queries/GoogleServiceAccountKeyQuery')
  const credentials = await getAndroidAppCredentialsWithCommonFieldsAsync(graphqlClient, { account, projectName, androidApplicationIdentifier: packageName })
  const id = credentials?.googleServiceAccountKeyForSubmissions?.id
  if (!id) throw new Error(`EAS has no Google Play service account key for ${packageName}`)
  const { keyJson } = await GoogleServiceAccountKeyQuery.getByIdAsync(graphqlClient, id)
  return { packageName, serviceAccount: typeof keyJson === 'string' ? JSON.parse(keyJson) : keyJson }
}

async function playDraftCommand(dir) {
  const result = JSON.parse(readFileSync(join(dir, 'result.json'), 'utf8'))
  const { packageName, serviceAccount } = await playKeyFromEas()
  const token = await googleAccessToken(serviceAccount)
  const { languages, skipped } = await preparePlayDraft({ packageName, versionCode: result.meta.buildNumber, releaseName: `${result.meta.version} (${result.meta.buildNumber})`, notesFor: (l) => result.texts.Android[l], token })
  const lines = [`Google Play draft release ${result.meta.version} (${result.meta.buildNumber}) created on the production track with release notes in ${languages.join(', ')}; it was not sent for review.`]
  if (skipped.length) lines.push(`Listing languages without generated text have no release notes in this draft: ${skipped.join(', ')}.`)
  console.log(lines.join('\n'))
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${lines.join('\n')}\n`)
}

async function selectBuildCommand(version, buildNumber) {
  const appId = JSON.parse(readFileSync(join(root, 'apps/mobile/eas.json'), 'utf8')).submit?.production?.ios?.ascAppId
  if (!appId) throw new Error('apps/mobile/eas.json has no submit.production.ios.ascAppId')
  const result = await selectBuild({ appId, version, buildNumber, token: appStoreConnectToken(await ascKeyFromEas()) })
  console.log(`Selected build ${version} (${buildNumber}) for App Store version ${version}; it was not submitted for review.`)
  return result
}

function appleMetadata(dir, configPath) {
  const result = JSON.parse(readFileSync(join(dir, 'result.json'), 'utf8'))
  const config = JSON.parse(readFileSync(configPath, 'utf8'))
  writeFileSync(configPath, `${JSON.stringify(withAppleReleaseNotes(config, result.meta.version, (l) => result.texts.iOS[l]), null, 2)}\n`)
  const kept = Object.keys(config.apple?.info ?? {}).filter((code) => !ascLocale(code))
  if (kept.length) {
    const note = `App Store localizations without generated text kept their release notes: ${kept.join(', ')}. Update them in App Store Connect.`
    console.log(`::warning::${note}`)
    if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${note}\n`)
  }
}

const usage = `Usage:
  node tooling/release-notes.mjs site --out <dir> [--head <ref>]
  node tooling/release-notes.mjs app --out <dir> --live-build <number> [--head <ref> | --build <number> [--dev-ref <ref>]]
  node tooling/release-notes.mjs app-release --before <sha> [--head <ref>] [--force]
  node tooling/release-notes.mjs select-build --version <version> --build <number>
  node tooling/release-notes.mjs play-draft --dir <app notes dir>
  node tooling/release-notes.mjs open-site-pr --dir <dir>
  node tooling/release-notes.mjs apple-metadata --dir <dir> --config <store.config.json>`

async function main() {
  const [command, ...rest] = process.argv.slice(2)
  const option = (name) => { const i = rest.indexOf(`--${name}`); return i >= 0 ? rest[i + 1] : undefined }
  const head = git('rev-parse', option('head') ?? 'HEAD')
  if (command === 'site') await siteCommand(resolve(option('out') ?? 'release-notes'), head)
  else if (command === 'app') {
    const live = Number(option('live-build'))
    if (!Number.isInteger(live)) throw new Error('--live-build must be the live App Store build number')
    // --build ends the range at the dev commit that produced that build, so later unbuilt changes stay out.
    const build = option('build')
    const end = build ? changeCommit(option('dev-ref') ?? 'origin/dev', 'apps/mobile/package.json', `"buildNumber": ${Number(build)},`) : head
    if (!end) throw new Error(`no dev commit sets apps/mobile/package.json buildNumber ${build}`)
    await appCommand(resolve(option('out') ?? 'release-notes'), end, live)
  } else if (command === 'app-release') appRelease(option('before'), head, rest.includes('--force'))
  else if (command === 'select-build') await selectBuildCommand(option('version'), Number(option('build')))
  else if (command === 'play-draft') await playDraftCommand(resolve(option('dir') ?? 'release-notes'))
  else if (command === 'open-site-pr') await openSitePr(resolve(option('dir') ?? 'release-notes'))
  else if (command === 'apple-metadata') appleMetadata(resolve(option('dir') ?? 'release-notes'), resolve(option('config')))
  else { console.log(usage); if (command && command !== '--help') process.exitCode = 1; return }
  const summary = option('out') && join(resolve(option('out')), 'summary.md')
  if (process.env.GITHUB_STEP_SUMMARY && summary && existsSync(summary)) appendFileSync(process.env.GITHUB_STEP_SUMMARY, readFileSync(summary, 'utf8'))
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => { console.error(error.message); process.exitCode = 1 })
}

