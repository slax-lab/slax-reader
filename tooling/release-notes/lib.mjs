import { readFileSync } from 'node:fs'

export const LOCALES = ['en', 'zh-Hans', 'zh-Hant', 'ja', 'ko', 'de', 'fr', 'es', 'pt-BR', 'id', 'vi']
export const TRANSLATED_LOCALES = LOCALES.slice(2)
export const STORE_LIMITS = { iOS: 4000, Android: 500 }
export const APP_LINES = JSON.parse(readFileSync(new URL('./app-lines.json', import.meta.url), 'utf8'))

const KEYS = ['Option', 'Alt', 'Ctrl', 'Control', 'Shift', 'Cmd', 'Command']
const KEY_PAIRS = [['Option', 'Alt'], ['Cmd|Command', 'Ctrl|Control']]
const BANNED = [
  [/(?<!Slax )Reader/, 'uses "Reader" for a place'],
  [/阅读器/, 'uses 阅读器'],
  [/[啦哦呢吧呀啊嘛吗！!？?]/, 'colloquial particle, exclamation or question'],
  [/；|;/, 'semicolon joins two sentences'],
  [/收件箱|插件|安卓|IOS|收藏夹|通行证|通行密钥|passkey/, 'non-canonical term'],
]
// iOS and Android are matched in any case; App and Web only capitalized, so "web pages" stays allowed.
const PLATFORM_WORD = /(^|[^A-Za-z])(App|Web|[iI][oO][sS]|[aA]ndroid|ANDROID|浏览器扩展|[Bb]rowser [Ee]xtension|网页端|移动端)([^A-Za-z]|$)/
const has = (text, key) => new RegExp(`\\b(${key})\\b`).test(text)
// Explicit statements that a capability exists on one platform, as opposed to a platform detail inside a shared change.
const onePlatformPhrase = (p) => new RegExp(`\\b${p}[- ]only\\b|\\bonly (on|for|in) ${p}\\b|\\b${p} share extension\\b`, 'i')

export function prNumberFromSubject(subject) {
  if (/from slax-lab\/(dev|beta|main)$/.test(subject)) return null
  const n = subject.match(/^Merge pull request #(\d+)/)?.[1] ?? subject.match(/\(#(\d+)\)$/)?.[1]
  return n ? Number(n) : null
}

export function productsOf(files) {
  const names = { mobile: 'App', web: 'Web', extension: 'Extensions', cli: 'CLI', api: 'API' }
  return [...new Set(files.flatMap((f) => { const m = f.match(/^apps\/(mobile|web|extension|cli|api)\//); return m ? [names[m[1]]] : [] }))]
}

export function mobileFileCounts(files) {
  const counts = { ios: 0, android: 0, shared: 0 }
  for (const f of files.filter((f) => f.startsWith('apps/mobile/'))) {
    const rel = f.slice('apps/mobile/'.length)
    if (/(^|\/)ios\//.test(rel) || /\.(swift|m|mm|plist|entitlements|xcconfig|pbxproj)$/.test(rel)) counts.ios++
    else if (/(^|\/)android\//.test(rel) || /\.(kt|java|gradle)$/.test(rel)) counts.android++
    else counts.shared++
  }
  return counts
}

export function markdownSection(body, name) {
  return body.match(new RegExp(`##\\s*${name}\\s*\\n([\\s\\S]*?)(\\n##\\s|$)`, 'i'))?.[1].trim() ?? ''
}

export function parseEntry(name, text) {
  const fm = text.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/)
  if (!fm) return null
  const field = (k) => fm[1].match(new RegExp(`^${k}:\\s*(.+)$`, 'm'))?.[1].trim()
  const platforms = JSON.parse(field('platforms') ?? '[]')
  return { name, version: field('version')?.replace(/^"|"$/g, ''), date: field('date'), platforms, source: field('source')?.replace(/^"|"$/g, ''), body: fm[2].trim() }
}

const semver = (v) => (v ?? '').split('.').map(Number)
export function compareVersions(a, b) {
  const [x, y] = [semver(a), semver(b)]
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0)
  return 0
}

// Newest published entry per platform group. Web entries borrow an App or Extension version label.
export function publishedBaselines(entries) {
  const latest = {}
  const group = (e) => (e.platforms.includes('Web') ? 'Web' : e.platforms.includes('Extensions') ? 'Extensions' : e.platforms.some((p) => p === 'iOS' || p === 'Android') ? 'App' : null)
  for (const e of entries) {
    const g = group(e)
    if (!g) continue
    const cur = latest[g]
    if (!cur || e.date > cur.date || (e.date === cur.date && compareVersions(e.version, cur.version) > 0)) latest[g] = e
  }
  return latest
}

export function uiLabels(en, zh, corpus, fixed = ['Inbox', 'My Inbox', 'Extension', 'Collections', 'Collection', 'Android', 'Desktop', 'AI Chat', 'Chat']) {
  const labels = {}
  for (const [key, value] of Object.entries(en)) {
    if (!zh[key] || value.length < 4 || value.length > 32 || !/^[A-Z][A-Za-z ]+$/.test(value) || value.split(' ').length > 4 || fixed.includes(value)) continue
    const escaped = value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const pattern = value.includes(' ') ? `\\b${escaped}\\b` : `\\b${escaped} (page|tab|panel|view|strip|menu)\\b`
    if (new RegExp(pattern).test(corpus)) labels[value] ??= zh[key]
  }
  return labels
}

export function flatten(object, prefix = '', out = {}) {
  for (const [k, v] of Object.entries(object)) typeof v === 'string' ? (out[prefix + k] = v) : flatten(v, `${prefix}${k}.`, out)
  return out
}

function checkList(errors, where, items, prs, { site, mobile, wording }, excluded) {
  if (!Array.isArray(items)) return errors.push(`${where}: missing item list`)
  if (excluded !== undefined && !Array.isArray(excluded)) return errors.push(`${where}: excluded must be a list`)
  const known = new Map(prs.map((p) => [p.pr, p]))
  const counts = {}
  for (const it of items) {
    if (!it || typeof it !== 'object' || (it.sources !== undefined && !Array.isArray(it.sources)) || (it.platforms !== undefined && !Array.isArray(it.platforms)) || typeof (it['zh-Hans'] ?? '') !== 'string' || typeof (it.en ?? '') !== 'string') {
      errors.push(`${where}: each item must be an object with string zh-Hans and en, and array sources and platforms: ${JSON.stringify(it)}`)
      continue
    }
    const zh = it['zh-Hans'] ?? ''
    const en = it.en ?? ''
    const sources = it.sources ?? []
    if (!['feature', 'experience', 'fix'].includes(it.type)) errors.push(`${where}: unknown type ${it.type}`)
    if (!sources.length) errors.push(`${where}: item has no sources: ${zh}`)
    if (!zh.trim() || !en.trim()) errors.push(`${where}: an item needs both zh-Hans and en text: ${zh || en || '(empty)'}`)
    for (const s of sources) if (!known.has(s)) errors.push(`${where}: source #${s} is not in this list's input`)
    const cited = sources.map((n) => known.get(n)).filter(Boolean)
    const sourceText = cited.map((p) => JSON.stringify(p)).join(' ')
    const hasKey = KEYS.some((k) => has(zh, k))
    const limit = hasKey ? 60 : 32
    if (wording) {
      if ([...zh].length > limit) errors.push(`${where}: zh-Hans is ${[...zh].length} characters, limit ${limit}: ${zh}`)
      if (en.split(/\s+/).length > 20) errors.push(`${where}: en is longer than 20 words: ${en}`)
      if (!zh.endsWith('。')) errors.push(`${where}: zh-Hans must end with 。: ${zh}`)
      if ((zh.match(/，/g) ?? []).length > 1) errors.push(`${where}: keep one idea per item, with at most one comma; drop the less important detail: ${zh}`)
      if (it.type === 'feature' && !/^(新增|支持)/.test(zh)) errors.push(`${where}: a feature item must lead with 新增 or 支持 and name the feature instead of narrating a flow: ${zh}`)
      for (const [re, msg] of BANNED) for (const t of [zh, en]) if (re.test(t)) errors.push(`${where}: ${msg}: ${t}`)
    }
    if (wording && site && [zh, en].some((t) => PLATFORM_WORD.test(t.replace(/AI Chat/g, '')))) errors.push(`${where}: a site item must not name a platform: ${zh} / ${en}`)
    for (const k of KEYS) if (has(zh, k) && !has(sourceText, k)) errors.push(`${where}: key ${k} does not appear in the cited pull requests: ${zh}`)
    if (hasKey) {
      const spec = cited.map((p) => (p.openspec?.requirements ?? []).join(' ')).join(' ')
      for (const [mac, other] of KEY_PAIRS) {
        const named = [mac, other].filter((k) => has(zh, k))
        if (named.length === 1 && has(spec, named[0] === mac ? other : mac)) errors.push(`${where}: the cited requirements give a different key on another platform (${mac} / ${other}); name the key for every platform: ${zh}`)
      }
    }
    const platforms = mobile ? it.platforms ?? [] : ['all']
    if (mobile) {
      if (!platforms.length || new Set(platforms).size !== platforms.length || platforms.some((p) => p !== 'iOS' && p !== 'Android')) errors.push(`${where}: platforms must be iOS and/or Android: ${zh}`)
      if (it.type === 'feature') {
        const text = cited.map((p) => `${p.title} ${p.summary} ${(p.openspec?.requirements ?? []).join(' ')}`).join(' ')
        const stated = ['iOS', 'Android'].filter((p) => onePlatformPhrase(p).test(text))
        if (stated.length === 1) {
          if (platforms.length !== 1 || platforms[0] !== stated[0]) errors.push(`${where}: the cited pull requests state this exists on ${stated[0]} only; use ["${stated[0]}"]: ${zh}`)
        } else if (cited.length && cited.every((c) => c.mobileFiles && c.mobileFiles.ios === 0 && c.mobileFiles.android === 0)) {
          if (platforms.length === 1) errors.push(`${where}: the cited pull requests change only shared code that runs on both platforms and do not say the capability is limited to one; use ["iOS", "Android"]: ${zh}`)
        } else {
          for (const [p, other] of [['iOS', 'Android'], ['Android', 'iOS']]) {
            const nativeOnlyOther = cited.length && cited.every((c) => c.mobileFiles && c.mobileFiles[p.toLowerCase()] === 0 && c.mobileFiles[other.toLowerCase()] > 0)
            if (platforms.includes(p) && has(text, other) && !has(text, p) && nativeOnlyOther) errors.push(`${where}: cited pull requests describe this for ${other} only, but the item claims ${p}: ${zh}`)
          }
        }
      }
    }
    for (const p of platforms) {
      counts[p] ??= { feature: 0, experience: 0, fix: 0 }
      if (it.type in counts[p]) counts[p][it.type]++
    }
  }
  const valid = items.filter((it) => it && typeof it === 'object' && (it.sources === undefined || Array.isArray(it.sources)))
  const order = { feature: 0, experience: 1, fix: 2 }
  for (let i = 1; i < valid.length; i++) if (order[valid[i].type] < order[valid[i - 1].type]) errors.push(`${where}: order items as features, then experience, then fix`)
  const covered = new Set([...valid.flatMap((it) => it.sources ?? []), ...(excluded ?? []).map((e) => e?.pr)])
  const missing = prs.map((p) => p.pr).filter((n) => !covered.has(n))
  if (missing.length) errors.push(`${where}: every pull request must be cited by an item or listed in excluded; missing ${missing.map((n) => `#${n}`).join(' ')}`)
  for (const [p, c] of Object.entries(counts)) {
    const w = p === 'all' ? where : `${where}[${p}]`
    if (c.feature > 4) errors.push(`${w}: more than 4 feature items`)
    if (c.experience > 1) errors.push(`${w}: more than 1 experience item`)
    if (c.fix > 1) errors.push(`${w}: more than 1 fix item`)
  }
}

// Selection is checked for facts and structure; wording rules apply once copy editing is done.
export function validateSelection(out, input, { wording = true } = {}) {
  const errors = []
  if (input.site) {
    if (!out.site || typeof out.site !== 'object') errors.push('site: missing site output')
    for (const k of Object.keys(out.site?.sections ?? {})) if (!input.site.sections[k]) errors.push(`site: unexpected section ${k}`)
    // An omitted section is an empty list, so its pull requests must still be cited or excluded.
    for (const [k, section] of Object.entries(input.site.sections)) {
      checkList(errors, `site.${k}`, out.site?.sections?.[k] ?? [], section.prs, { site: true, mobile: k === 'App', wording }, out.site?.excluded)
    }
  }
  if (input.app) checkList(errors, 'app', out.app?.items, input.app.prs, { site: false, mobile: true, wording }, out.app?.excluded)
  return errors
}

export function itemIds(selection) {
  const ids = {}
  for (const [k, list] of Object.entries(selection.site?.sections ?? {})) list.forEach((it, i) => (ids[`site.${k}.${i}`] = it))
  for (const [i, it] of (selection.app?.items ?? []).entries()) ids[`app.${i}`] = it
  return ids
}

export function applyWording(selection, edits) {
  const draft = structuredClone(selection)
  const ids = itemIds(draft)
  for (const [id, v] of Object.entries(edits ?? {})) if (ids[id] && v?.['zh-Hans'] && v?.en) Object.assign(ids[id], { 'zh-Hans': v['zh-Hans'], en: v.en })
  return draft
}

const EXTENSION_NAMES = { 'zh-Hant': '瀏覽器擴充功能', ja: 'ブラウザ拡張', ko: '브라우저 확장 프로그램', de: 'Browser-Erweiterung', fr: 'extension navigateur', es: 'extensión de navegador', 'pt-BR': 'extensão de navegador', id: 'ekstensi browser', vi: 'tiện ích trình duyệt' }

export function validateTranslation(translation, items) {
  const errors = []
  const keep = ['Slax Reader', 'Inbox', 'AI Chat', 'App', 'Web', 'PDF', 'Android', 'iOS', 'Passkey', ...KEYS]
  for (const [id, s] of Object.entries(items)) {
    if (!translation[id]) { errors.push(`missing item ${id}`); continue }
    for (const l of TRANSLATED_LOCALES) {
      const v = translation[id][l]
      if (typeof v !== 'string' || !v.trim()) { errors.push(`${id}: missing ${l} text`); continue }
      if (/^\s*[-•]/.test(v)) errors.push(`${id}.${l}: starts with a bullet`)
      if (/[!！?？;；]/.test(v)) errors.push(`${id}.${l}: exclamation, question mark or semicolon: ${v}`)
      if (/reader|阅读器|閱讀器|リーダー|리더/i.test(v.replace(/Slax Reader/g, ''))) errors.push(`${id}.${l}: uses reader for a place: ${v}`)
      for (const k of keep) if (has(s.en, k) && !v.includes(k)) errors.push(`${id}.${l}: lost ${k}: ${v}`)
      if (/browser extension/i.test(s.en) && !v.toLowerCase().includes(EXTENSION_NAMES[l].toLowerCase())) errors.push(`${id}.${l}: use "${EXTENSION_NAMES[l]}" for the browser extension: ${v}`)
      const platformWords = /\b(iOS|ios|IOS|Android|android|iPhone|App|Web)\b|安卓|アンドロイド|안드로이드|아이폰/
      if (id.startsWith('site.') && ((platformWords.test(v.replace(/AI Chat/g, '')) && !platformWords.test(s.en.replace(/AI Chat/g, ''))) || (!/browser extension/i.test(s.en) && v.toLowerCase().includes(EXTENSION_NAMES[l].toLowerCase())))) errors.push(`${id}.${l}: a site item must not name a platform: ${v}`)
    }
  }
  return errors
}

export function textFor(selection, translation, id, locale) {
  const item = itemIds(selection)[id]
  return locale === 'en' || locale === 'zh-Hans' ? item[locale] : translation[id]?.[locale]
}

export function appItemIds(selection, platform) {
  return (selection.app?.items ?? []).map((it, i) => [it, `app.${i}`]).filter(([it]) => it.platforms?.includes(platform)).map(([, id]) => id)
}

// App Store Connect rejects symbols such as ☆ and ★ and treats < as markup, so iOS text uses a store-safe opener.
export const APP_STORE_REJECTED = /[<>\u2600-\u27BF\u{1F000}-\u{1FAFF}]/u

export function appText(selection, translation, locale, platform) {
  const lines = appItemIds(selection, platform).map((id) => `- ${textFor(selection, translation, id, locale)}`)
  const opener = platform === 'iOS' ? APP_LINES.appStoreOpener : APP_LINES.opener
  return [opener, '', ...lines, `- ${APP_LINES.closers[platform][locale]}`].join('\n')
}

export function appStoreTextErrors(selection, translation) {
  return LOCALES.flatMap((l) => {
    const bad = appText(selection, translation, l, 'iOS').match(new RegExp(APP_STORE_REJECTED.source, 'gu'))
    return bad ? [`App Store text in ${l} contains characters App Store Connect rejects: ${[...new Set(bad)].join(' ')}`] : []
  })
}

export function overLimit(selection, translation, platform) {
  return LOCALES.filter((l) => [...appText(selection, translation, l, platform)].length > STORE_LIMITS[platform])
}

// A site section with nothing but the generic fix line is not worth a changelog entry; a named fix is.
// Wording of the generic line varies (修复了一些 / 修复若干 已知问题), so it is recognized by its subject.
export const worthPublishing = (list) => (list ?? []).some((it) => it.type !== 'fix' || !/已知问题/.test(it['zh-Hans'] ?? ''))

export function siteFiles(selection, translation, { date, appVersion, extensionVersion, head }) {
  const sections = Object.fromEntries(Object.entries(selection.site?.sections ?? {}).filter(([, list]) => worthPublishing(list)))
  const webVersion = sections.App?.length ? appVersion : extensionVersion
  const files = []
  const add = (name, version, platforms, ids) => {
    for (const l of LOCALES) {
      const body = ids.map((id) => `- ${textFor(selection, translation, id, l)}`).join('\n')
      // `source` records the slax-reader commit the entry covers, so the next run starts exactly there.
      const source = head ? `\nsource: "${head}"` : ''
      files.push({ path: `src/content/reader-changelog/${l}/${name}`, content: `---\nversion: "${version}"\ndate: ${date}\nplatforms: ${JSON.stringify(platforms).replace(/","/g, '", "')}${source}\n---\n\n${body}\n` })
    }
  }
  const ids = (k, keep = () => true) => (sections[k] ?? []).map((it, i) => [it, `site.${k}.${i}`]).filter(([it]) => keep(it)).map(([, id]) => id)
  const same = (it, ps) => [...(it.platforms ?? [])].sort().join() === [...ps].sort().join()
  for (const [suffix, ps] of [['', ['iOS', 'Android']], ['-ios', ['iOS']], ['-android', ['Android']]]) {
    const picked = ids('App', (it) => same(it, ps))
    if (picked.length && worthPublishing(picked.map((id) => itemIds(selection)[id]))) add(`${date}-app-v${appVersion}${suffix}.md`, appVersion, ps, picked)
  }
  if (ids('Web').length) add(`${date}-v${webVersion}-web.md`, webVersion, ['Web'], ids('Web'))
  if (ids('Extensions').length) add(`${date}-v${extensionVersion}.md`, extensionVersion, ['Extensions'], ids('Extensions'))
  return files
}

// Add new bullet lines to an entry that already exists at the same path, keeping its frontmatter and every existing line.
export function mergeEntry(existing, generated) {
  const bullets = (text) => text.split('\n').filter((line) => line.startsWith('- '))
  const known = new Set(bullets(existing))
  const added = bullets(generated).filter((line) => !known.has(line))
  if (!added.length) return existing
  // The extended entry now covers the newer commit.
  const source = generated.match(/^source: .+$/m)?.[0]
  let base = existing
  if (source) base = /^source: .+$/m.test(base) ? base.replace(/^source: .+$/m, source) : base.replace(/^(---\n[\s\S]*?)\n---/, `$1\n${source}\n---`)
  const lines = base.replace(/\s*$/, '').split('\n')
  // Keep a shared closing line, such as the generic fix line, at the end.
  const last = lines.at(-1)
  const at = last.startsWith('- ') && bullets(generated).includes(last) ? lines.length - 1 : lines.length
  lines.splice(at, 0, ...added)
  return `${lines.join('\n')}\n`
}

const ASC_LOCALES = { 'en-US': 'en', 'en-GB': 'en', 'en-AU': 'en', 'en-CA': 'en', 'zh-Hans': 'zh-Hans', 'zh-Hant': 'zh-Hant', ja: 'ja', ko: 'ko', 'de-DE': 'de', 'fr-FR': 'fr', 'fr-CA': 'fr', 'es-ES': 'es', 'es-MX': 'es', 'pt-BR': 'pt-BR', id: 'id', vi: 'vi' }
export const ascLocale = (code) => ASC_LOCALES[code] ?? null

// Replace only the version and the release notes of each localization with generated text; unknown localizations stay untouched.
export function withAppleReleaseNotes(config, version, notesFor) {
  if (!config?.apple?.info) throw new Error('store config has no apple.info')
  const next = structuredClone(config)
  next.apple.version = version
  for (const [code, info] of Object.entries(next.apple.info)) {
    if (ascLocale(code)) info.releaseNotes = notesFor(ascLocale(code))
    // Without these keys eas metadata:push leaves the media alone instead of deleting and re-uploading every file.
    delete info.screenshots
    delete info.previews
  }
  return next
}
