import assert from 'node:assert/strict'
import { generateKeyPairSync, verify } from 'node:crypto'
import test from 'node:test'
import {
  LOCALES, appStoreTextErrors, appText, applyWording, mergeEntry, mobileFileCounts, productsOf, overLimit, parseEntry, prNumberFromSubject, publishedBaselines,
  siteFiles, uiLabels, validateSelection, validateTranslation, withAppleReleaseNotes,
} from './release-notes/lib.mjs'
import { appStoreConnectToken, selectBuild } from './release-notes/app-store-connect.mjs'
import { playLocale, preparePlayDraft } from './release-notes/google-play.mjs'

const pr = (n, extra = {}) => ({ pr: n, title: `PR ${n}`, summary: '', touches: ['Web'], openspec: null, ...extra })
const item = (zh, extra = {}) => ({ type: 'feature', 'zh-Hans': zh, en: 'Added a thing.', sources: [1], ...extra })
const siteInput = (prs = [pr(1)]) => ({ site: { sections: { Web: { prs } } } })
const errorsFor = (it, prs) => validateSelection({ site: { sections: { Web: [it] } } }, siteInput(prs))

test('pull request numbers come from task merges only', () => {
  assert.equal(prNumberFromSubject('Merge pull request #845 from slax-lab/feat/chat-sentence-context'), 845)
  assert.equal(prNumberFromSubject('fix(web): keep titles visible (#827)'), 827)
  assert.equal(prNumberFromSubject('Merge pull request #866 from slax-lab/beta'), null)
  assert.equal(prNumberFromSubject('Merge pull request #865 from slax-lab/dev'), null)
})

test('pull requests are placed on products by their files', () => {
  assert.deepEqual(productsOf(['apps/web/a.vue', 'apps/api/b.ts', 'apps/web/c.vue', 'packages/x.ts']), ['Web', 'API'])
  assert.deepEqual(productsOf(['apps/mobile/a.ts', 'apps/extension/b.ts', 'apps/cli/c.ts']), ['App', 'Extensions', 'CLI'])
})

test('mobile file counts separate native and shared code', () => {
  assert.deepEqual(mobileFileCounts(['apps/mobile/ios/App/Info.plist', 'apps/mobile/android/app/build.gradle', 'apps/mobile/src/a.ts', 'apps/web/x.ts']), { ios: 1, android: 1, shared: 1 })
})

test('published baselines pick the newest entry per platform group', () => {
  const entry = (name, version, date, platforms) => parseEntry(name, `---\nversion: "${version}"\ndate: ${date}\nplatforms: ${JSON.stringify(platforms)}\n---\n\n- Item.\n`)
  const latest = publishedBaselines([
    entry('2026-12-03-app-v1.0.37.md', '1.0.37', '2026-12-03', ['iOS', 'Android']),
    entry('2026-12-03-v1.0.37-web.md', '1.0.37', '2026-12-03', ['Web']),
    entry('2026-12-07-v1.17.4.md', '1.17.4', '2026-12-07', ['Extensions']),
    entry('2026-12-08-v1.17.7.md', '1.17.7', '2026-12-08', ['Extensions']),
  ])
  assert.equal(latest.App.version, '1.0.37')
  assert.equal(latest.Web.version, '1.0.37')
  assert.equal(latest.Extensions.version, '1.17.7')
})

test('a compliant item passes and rule violations are reported', () => {
  assert.deepEqual(errorsFor(item('新增「阅读日历」，可查看每天的归档文章数量。')), [])
  const cases = [
    ['阅读器支持调整正文字号。', /阅读器/],
    ['新增 Reader 设置。', /Reader/],
    ['新增夜间模式啦。', /colloquial/],
    ['新增夜间模式呀。', /colloquial/],
    ['新增夜间模式；支持跟随系统。', /semicolon/],
    ['新增夜间模式，可跟随系统，也可手动切换。', /one comma/],
    ['未登录时分享的链接，登录后确认收藏。', /lead with 新增 or 支持/],
    ['新增 Web 夜间模式。', /must not name a platform/],
    ['新增通行密钥登录。', /non-canonical/],
    ['新增一个非常非常非常非常非常非常非常非常非常非常非常非常长的功能说明。', /characters, limit 32/],
    ['新增夜间模式', /must end with/],
  ]
  for (const [zh, pattern] of cases) assert.match(errorsFor(item(zh)).join('\n'), pattern, zh)
  assert.match(errorsFor(item('新增夜间模式。', { sources: [9] })).join('\n'), /source #9/)
  assert.match(errorsFor(item('新增夜间模式。', { en: 'Added night mode on Web.' })).join('\n'), /must not name a platform/)
  assert.match(errorsFor(item('新增夜间模式。', { en: 'Added night mode to the browser extension.' })).join('\n'), /must not name a platform/)
  assert.match(errorsFor(item('新增夜间模式。', { en: 'Added night mode on android.' })).join('\n'), /must not name a platform/)
  assert.deepEqual(errorsFor(item('支持收藏网页。', { en: 'Save web pages to read later.' })), [])
  assert.match(errorsFor(item('新增夜间模式。', { en: ' ' })).join('\n'), /needs both zh-Hans and en/)
})

test('selection is checked for structure only, wording after copy editing', () => {
  const narrated = { site: { sections: { Web: [item('按住 Alt 点击即可选中整句，提问时附上原句，更方便。')] } } }
  assert.match(validateSelection(narrated, siteInput()).join('\n'), /lead with 新增/)
  assert.deepEqual(validateSelection(narrated, siteInput([pr(1, { summary: 'Hold Alt' })]), { wording: false }), [])
  assert.match(validateSelection({ site: { sections: { Web: [item('新增夜间模式。', { sources: [9] })] } } }, siteInput(), { wording: false }).join('\n'), /source #9/)
})

test('an omitted section still needs its pull requests excluded', () => {
  const input = { site: { sections: { Web: { prs: [pr(1)] }, Extensions: { prs: [pr(2)] } } } }
  assert.match(validateSelection({ site: { sections: { Web: [item('新增夜间模式。')] } } }, input).join('\n'), /site\.Extensions: .*missing #2/)
  assert.deepEqual(validateSelection({ site: { sections: { Web: [item('新增夜间模式。')] }, excluded: [{ pr: 2, reason: 'internal' }] } }, input), [])
  assert.match(validateSelection({}, input).join('\n'), /missing site output/)
})

test('items are ordered features, experience, then fix', () => {
  const fix = { ...item('修复了一些已知问题。'), type: 'fix' }
  assert.deepEqual(errorsFor(fix), [])
  assert.match(validateSelection({ site: { sections: { Web: [fix, item('新增夜间模式。')] } } }, siteInput()).join('\n'), /order items/)
})

test('every input pull request is cited or excluded', () => {
  const input = siteInput([pr(1), pr(2)])
  assert.match(validateSelection({ site: { sections: { Web: [item('新增夜间模式。')] } } }, input).join('\n'), /missing #2/)
  assert.deepEqual(validateSelection({ site: { sections: { Web: [item('新增夜间模式。')] }, excluded: [{ pr: 2, reason: 'internal' }] } }, input), [])
})

test('keys must come from the sources and name every platform the requirements name', () => {
  const spec = pr(1, { summary: 'Holding Alt (Option on macOS) selects a sentence.', openspec: { requirements: ['Hold Alt (Option on macOS) to select.'] } })
  assert.match(errorsFor(item('支持按住 Alt 点击选中整句。'), [spec]).join('\n'), /different key on another platform/)
  assert.deepEqual(errorsFor(item('支持按住 Alt（macOS 为 Option）点击选中整句。'), [spec]), [])
  assert.match(errorsFor(item('支持按住 Shift 点击选中整句。'), [spec]).join('\n'), /key Shift does not appear/)
})

test('list limits apply per platform for app items', () => {
  const prs = [pr(1, { mobileFiles: { ios: 0, android: 0, shared: 3 } })]
  const both = (zh) => item(zh, { platforms: ['iOS', 'Android'] })
  const app = (items) => validateSelection({ app: { items } }, { app: { prs } })
  assert.deepEqual(app([both('新增夜间模式。'), both('新增字号调整。'), { ...both('修复了一些已知问题。'), type: 'fix' }]), [])
  assert.match(app([1, 2, 3, 4, 5].map((n) => both(`新增功能${n}。`))).join('\n'), /app\[iOS\]: more than 4 feature/)
  assert.match(app([{ ...both('修复了一些已知问题。'), type: 'fix' }, { ...both('修复了图片问题。'), type: 'fix' }]).join('\n'), /more than 1 fix/)
})

test('platform claims follow native files and summaries', () => {
  const shared = pr(1, { mobileFiles: { ios: 0, android: 0, shared: 5 } })
  const iosOnly = pr(2, { summary: 'keeps signed-out iOS shares', mobileFiles: { ios: 4, android: 0, shared: 2 } })
  const app = (it, prs) => validateSelection({ app: { items: [it] } }, { app: { prs } }).join('\n')
  assert.match(app(item('新增字号调整。', { platforms: ['Android'] }), [shared]), /only shared code/)
  assert.match(app(item('新增分享暂存功能。', { sources: [2], platforms: ['iOS', 'Android'] }), [iosOnly]), /for iOS only/)
  assert.equal(app(item('新增分享暂存功能。', { sources: [2], platforms: ['iOS'] }), [iosOnly]), '')
  const statedShared = pr(3, { summary: 'Adds an iOS-only share extension option.', mobileFiles: { ios: 0, android: 0, shared: 4 } })
  assert.equal(app(item('新增分享选项。', { sources: [3], platforms: ['iOS'] }), [statedShared]), '')
  assert.match(app(item('新增分享选项。', { sources: [3], platforms: ['iOS', 'Android'] }), [statedShared]), /exists on iOS only/)
  const detail = pr(4, { summary: 'Text size for all readers; keeps the position through the changing Android header height.', mobileFiles: { ios: 0, android: 0, shared: 4 } })
  assert.equal(app(item('新增字号调整。', { sources: [4], platforms: ['iOS', 'Android'] }), [detail]), '')
})

test('malformed items and duplicate platforms are validation errors', () => {
  const prs = [pr(1, { mobileFiles: { ios: 0, android: 0, shared: 3 } })]
  const app = (items) => validateSelection({ app: { items } }, { app: { prs } }).join('\n')
  assert.match(app([null]), /each item must be an object/)
  assert.match(app([item('新增夜间模式。', { sources: 1, platforms: ['iOS', 'Android'] })]), /each item must be an object/)
  assert.match(app([item('新增夜间模式。', { platforms: ['iOS', 'iOS'] })]), /platforms must be iOS and\/or Android/)
})

test('copy edits change wording only', () => {
  const selection = { app: { items: [item('新增 A。', { platforms: ['iOS'] })] } }
  const edited = applyWording(selection, { 'app.0': { 'zh-Hans': '新增 B。', en: 'Added B.', platforms: ['Android'] } })
  assert.equal(edited.app.items[0]['zh-Hans'], '新增 B。')
  assert.deepEqual(edited.app.items[0].platforms, ['iOS'])
  assert.equal(selection.app.items[0]['zh-Hans'], '新增 A。')
})

test('translations must cover every locale and keep fixed names', () => {
  const items = { 'site.Web.0': { 'zh-Hans': '新增 Passkey 登录。', en: 'Added Passkey sign-in.' } }
  const full = Object.fromEntries(LOCALES.slice(2).map((l) => [l, 'Passkey ...']))
  assert.deepEqual(validateTranslation({ 'site.Web.0': full }, items), [])
  assert.match(validateTranslation({ 'site.Web.0': { ...full, ja: 'パスキー' } }, items).join('\n'), /ja: lost Passkey/)
  assert.match(validateTranslation({ 'site.Web.0': { ...full, de: undefined } }, items).join('\n'), /missing de/)
  assert.match(validateTranslation({ 'site.Web.0': { ...full, ko: { text: 'x' } } }, items).join('\n'), /missing ko text/)
  assert.match(validateTranslation({ 'site.Web.0': { ...full, fr: 'Passkey !' } }, items).join('\n'), /fr: exclamation/)
  assert.match(validateTranslation({ 'site.Web.0': { ...full, ja: 'Passkey iOS' } }, items).join('\n'), /ja: a site item must not name a platform/)
  assert.match(validateTranslation({ 'site.Web.0': { ...full, ko: 'Passkey 안드로이드' } }, items).join('\n'), /ko: a site item must not name a platform/)
  assert.match(validateTranslation({ 'site.Web.0': { ...full, de: 'Passkey in der Web' } }, items).join('\n'), /de: a site item must not name a platform/)
  assert.match(validateTranslation({ 'site.Web.0': { ...full, fr: 'Passkey extension navigateur' } }, items).join('\n'), /fr: a site item must not name a platform/)
  const ext = { 'site.Extensions.0': { 'zh-Hans': '新增浏览器扩展快捷键。', en: 'Added a Browser Extension shortcut.' } }
  const extFull = Object.fromEntries(LOCALES.slice(2).map((l) => [l, `${{ 'zh-Hant': '瀏覽器擴充功能', ja: 'ブラウザ拡張', ko: '브라우저 확장 프로그램', de: 'Browser-Erweiterung', fr: 'extension navigateur', es: 'extensión de navegador', 'pt-BR': 'extensão de navegador', id: 'ekstensi browser', vi: 'tiện ích trình duyệt' }[l]} ...`]))
  assert.deepEqual(validateTranslation({ 'site.Extensions.0': extFull }, ext), [])
  assert.match(validateTranslation({ 'site.Extensions.0': { ...extFull, de: 'Erweiterung ...' } }, ext).join('\n'), /de: use "Browser-Erweiterung"/)
})

const translationFor = (selection) => {
  const t = {}
  for (const [k, list] of Object.entries(selection.site?.sections ?? {})) list.forEach((it, i) => (t[`site.${k}.${i}`] = Object.fromEntries(LOCALES.slice(2).map((l) => [l, `${l}: ${it.en}`]))))
  ;(selection.app?.items ?? []).forEach((it, i) => (t[`app.${i}`] = Object.fromEntries(LOCALES.slice(2).map((l) => [l, `${l}: ${it.en}`]))))
  return t
}

test('site files follow the slax-home layout', () => {
  const selection = { site: { sections: {
    Extensions: [item('新增 PDF 收藏。')],
    Web: [item('新增「发现」页面。')],
    App: [item('新增夜间模式。', { platforms: ['iOS', 'Android'] }), item('新增分享暂存功能。', { platforms: ['iOS'] })],
  } } }
  const files = siteFiles(selection, translationFor(selection), { date: '2026-12-17', appVersion: '1.0.39', extensionVersion: '1.17.9', head: 'a'.repeat(40) })
  const names = [...new Set(files.map((f) => f.path.split('/').pop()))].sort()
  assert.deepEqual(names, ['2026-12-17-app-v1.0.39-ios.md', '2026-12-17-app-v1.0.39.md', '2026-12-17-v1.0.39-web.md', '2026-12-17-v1.17.9.md'])
  assert.equal(files.length, names.length * LOCALES.length)
  const ios = files.find((f) => f.path === 'src/content/reader-changelog/zh-Hans/2026-12-17-app-v1.0.39-ios.md')
  assert.equal(ios.content, `---\nversion: "1.0.39"\ndate: 2026-12-17\nplatforms: ["iOS"]\nsource: "${'a'.repeat(40)}"\n---\n\n- 新增分享暂存功能。\n`)
  assert.equal(parseEntry('x.md', ios.content).source, 'a'.repeat(40))
  assert.match(files.find((f) => f.path.endsWith('en/2026-12-17-v1.17.9.md')).content, /platforms: \["Extensions"\]/)
  assert.doesNotMatch(files.map((f) => f.content).join(''), /Ciallo/)
})

test('a site section with only a fix item is not published', () => {
  const selection = { site: { sections: { App: [{ ...item('修复了一些已知问题。', { platforms: ['iOS'] }), type: 'fix' }], Web: [item('新增「发现」页面。')] } } }
  const files = siteFiles(selection, translationFor(selection), { date: '2026-12-17', appVersion: '1.0.38', extensionVersion: '1.17.9' })
  assert.ok(files.every((f) => f.path.endsWith('2026-12-17-v1.17.9-web.md')))
})

test('an App platform file with only a fix item is not published', () => {
  const selection = { site: { sections: { App: [item('新增分享暂存功能。', { platforms: ['iOS'] }), { ...item('修复了一些已知问题。', { platforms: ['Android'] }), type: 'fix' }] } } }
  const files = siteFiles(selection, translationFor(selection), { date: '2026-12-17', appVersion: '1.0.39', extensionVersion: '1.17.9' })
  assert.deepEqual([...new Set(files.map((f) => f.path.split('/').pop()))], ['2026-12-17-app-v1.0.39-ios.md'])
})

test('a generic fix line is recognized in other wordings', () => {
  const selection = { site: { sections: { Web: [{ ...item('修复若干已知问题。'), type: 'fix' }] } } }
  assert.deepEqual(siteFiles(selection, translationFor(selection), { date: '2026-12-17', appVersion: '1.0.39', extensionVersion: '1.17.9' }), [])
})

test('a section with a named fix is published', () => {
  const selection = { site: { sections: { Web: [{ ...item('修复了部分文章无法打开的问题。'), type: 'fix' }] } } }
  assert.equal(siteFiles(selection, translationFor(selection), { date: '2026-12-17', appVersion: '1.0.39', extensionVersion: '1.17.9' }).length, LOCALES.length)
})

test('a same-day entry is extended instead of replaced', () => {
  const existing = '---\nversion: "1.17.9"\ndate: 2026-12-17\nplatforms: ["Web"]\n---\n\n- 新增「发现」页面，人工改过。\n- 修复了一些已知问题。\n'
  const generated = '---\nversion: "1.17.9"\ndate: 2026-12-17\nplatforms: ["Web"]\n---\n\n- 新增「阅读日历」。\n- 修复了一些已知问题。\n'
  assert.equal(mergeEntry(existing, generated), existing.replace('- 修复了一些已知问题。', '- 新增「阅读日历」。\n- 修复了一些已知问题。'))
  assert.equal(mergeEntry('---\n---\n\n- A\n', '---\n---\n\n- B\n'), '---\n---\n\n- A\n- B\n')
  assert.equal(mergeEntry('---\nversion: "1"\n---\n\n- A\n', '---\nversion: "1"\nsource: "b"\n---\n\n- B\n'), '---\nversion: "1"\nsource: "b"\n---\n\n- A\n- B\n')
  assert.equal(mergeEntry(existing, existing), existing)
})

test('web borrows the extension version when there is no App section', () => {
  const selection = { site: { sections: { Web: [item('新增「发现」页面。')] } } }
  const files = siteFiles(selection, translationFor(selection), { date: '2026-12-17', appVersion: '1.0.39', extensionVersion: '1.17.9' })
  assert.ok(files.every((f) => f.path.endsWith('2026-12-17-v1.17.9-web.md')))
})

test('app texts are separate per platform with fixed opener and closers', () => {
  const selection = { app: { items: [item('新增夜间模式。', { platforms: ['iOS', 'Android'] }), item('新增分享暂存功能。', { platforms: ['iOS'] }), { ...item('修复了图片无法显示的问题。', { platforms: ['Android'] }), type: 'fix' }] } }
  const t = translationFor(selection)
  assert.equal(appText(selection, t, 'zh-Hans', 'iOS'), 'Ciallo～(∠・ω＜ )⌒\n\n- 新增夜间模式。\n- 新增分享暂存功能。\n- 吃了碗南宁老友粉')
  assert.deepEqual(appStoreTextErrors(selection, t), [])
  assert.match(appStoreTextErrors({ app: { items: [item('新增☆收藏。', { platforms: ['iOS'] })] } }, translationFor({ app: { items: [item('新增☆收藏。', { platforms: ['iOS'] })] } })).join('\n'), /zh-Hans .*☆/)
  assert.equal(appText(selection, t, 'zh-Hans', 'Android'), 'Ciallo～(∠・ω< )⌒☆\n\n- 新增夜间模式。\n- 修复了图片无法显示的问题。\n- 吃了碗柳州螺蛳粉')
  assert.match(appText(selection, t, 'ja', 'Android'), /柳州の螺螄粉/)
  assert.deepEqual(overLimit(selection, t, 'Android'), [])
  const long = { app: { items: [item('新增夜间模式。', { en: 'x'.repeat(600), platforms: ['Android'] })] } }
  assert.ok(overLimit(long, translationFor(long), 'Android').includes('en'))
})

test('apple release notes replace only the version and release notes', () => {
  const config = { configVersion: 0, apple: { version: '1.0.38', info: { 'en-US': { title: 'T', description: 'D', releaseNotes: 'old', screenshots: { APP_IPHONE_65: ['a.png'] } }, 'zh-Hans': { title: '标题', releaseNotes: '旧' } }, review: { notes: 'n' } } }
  const next = withAppleReleaseNotes(config, '1.0.39', (l) => `notes ${l}`)
  assert.deepEqual(next, { configVersion: 0, apple: { version: '1.0.39', info: { 'en-US': { title: 'T', description: 'D', releaseNotes: 'notes en' }, 'zh-Hans': { title: '标题', releaseNotes: 'notes zh-Hans' } }, review: { notes: 'n' } } })
  assert.equal(config.apple.version, '1.0.38')
  assert.throws(() => withAppleReleaseNotes({}, '1', () => ''), /apple.info/)
  assert.equal(withAppleReleaseNotes({ apple: { info: { 'ar-SA': { releaseNotes: 'kept' } } } }, '1', () => 'x').apple.info['ar-SA'].releaseNotes, 'kept')
})

test('ui labels only include multi-word labels or named pages found in the inputs', () => {
  const en = { a: 'Continue reading', b: 'Discover', c: 'Save', d: 'Inbox' }
  const zh = { a: '继续阅读', b: '发现', c: '保存', d: '收件箱' }
  assert.deepEqual(uiLabels(en, zh, 'Adds Continue reading and a public Discover page. Save it. Inbox.'), { 'Continue reading': '继续阅读', Discover: '发现' })
})

test('App Store Connect tokens are ES256 JWTs for the App Store Connect audience', () => {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
  const token = appStoreConnectToken({ keyId: 'KEY', issuerId: 'ISSUER', privateKey: privateKey.export({ type: 'pkcs8', format: 'pem' }), now: 1_000_000_000_000 })
  const [header, payload, signature] = token.split('.')
  assert.deepEqual(JSON.parse(Buffer.from(header, 'base64url')), { alg: 'ES256', kid: 'KEY', typ: 'JWT' })
  assert.deepEqual(JSON.parse(Buffer.from(payload, 'base64url')), { iss: 'ISSUER', iat: 1_000_000_000, exp: 1_000_000_900, aud: 'appstoreconnect-v1' })
  assert.ok(verify('sha256', Buffer.from(`${header}.${payload}`), { key: publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(signature, 'base64url')))
})

test('selecting a build attaches the valid build to the editable version only', async () => {
  const calls = []
  const reply = (body, status = 200) => ({ ok: status < 300, status, json: async () => body, text: async () => JSON.stringify(body) })
  const fetch = async (url, init = {}) => {
    calls.push(`${init.method ?? 'GET'} ${url.replace('https://api.appstoreconnect.apple.com/v1', '')}`)
    if (url.includes('/appStoreVersions?')) return reply({ data: [{ id: 'V1', attributes: { appStoreState: 'PREPARE_FOR_SUBMISSION' } }] })
    if (url.includes('/builds?')) return reply({ data: [{ id: 'B1', attributes: { processingState: 'VALID', expired: false } }] })
    return reply(null, 204)
  }
  assert.deepEqual(await selectBuild({ appId: '6596730998', version: '1.0.39', buildNumber: 814, token: 't', fetch }), { versionId: 'V1', buildId: 'B1' })
  assert.equal(calls.at(-1), 'PATCH /appStoreVersions/V1/relationships/build')
  assert.ok(calls.every((c) => !/reviewSubmission/.test(c)))
  const live = async () => reply({ data: [{ id: 'V0', attributes: { appStoreState: 'READY_FOR_SALE' } }] })
  await assert.rejects(selectBuild({ appId: 'A', version: '1.0.38', buildNumber: 813, token: 't', fetch: live }), /not in an editable state/)
})

test('Google Play drafts keep live releases, use listing languages, and are never sent for review', async () => {
  const calls = []
  let put
  const reply = (body, status = 200) => ({ ok: status < 300, status, json: async () => body, text: async () => JSON.stringify(body) })
  const fetch = async (url, init = {}) => {
    const path = url.replace('https://androidpublisher.googleapis.com/androidpublisher/v3/applications/com.slax.reader', '')
    calls.push(`${init.method ?? 'GET'} ${path}`)
    if (path === '/edits') return reply({ id: 'E1' })
    if (path.endsWith('/tracks/internal')) return reply({ releases: [{ versionCodes: ['814'], status: 'completed' }] })
    if (path.endsWith('/listings')) return reply({ listings: [{ language: 'en-US' }, { language: 'zh-CN' }, { language: 'ar' }] })
    if (path.endsWith('/tracks/production') && !init.method) return reply({ releases: [{ versionCodes: ['813'], status: 'completed' }, { versionCodes: ['812'], status: 'draft' }] })
    if (init.method === 'PUT') { put = JSON.parse(init.body); return reply(put) }
    return reply({})
  }
  const result = await preparePlayDraft({ packageName: 'com.slax.reader', versionCode: 814, releaseName: '1.0.39 (814)', notesFor: (l) => `notes ${l}`, token: 't', fetch })
  assert.deepEqual(result, { languages: ['en-US', 'zh-CN'], skipped: ['ar'] })
  assert.deepEqual(put.releases, [{ versionCodes: ['813'], status: 'completed' }, { name: '1.0.39 (814)', versionCodes: ['814'], status: 'draft', releaseNotes: [{ language: 'en-US', text: 'notes en' }, { language: 'zh-CN', text: 'notes zh-Hans' }] }])
  assert.equal(calls.at(-1), 'POST /edits/E1:commit')
  assert.ok(calls.every((c) => !/sendForReview|changesNotSentForReview=false/.test(c)))
  assert.equal(playLocale('zh-TW'), 'zh-Hant')
  const missing = async (url, init = {}) => (url.endsWith('/tracks/internal') ? reply({ releases: [] }) : url.endsWith('/edits') ? reply({ id: 'E2' }) : reply({}))
  await assert.rejects(preparePlayDraft({ packageName: 'com.slax.reader', versionCode: 815, releaseName: 'x', notesFor: () => 'x', token: 't', fetch: missing }), /not on the internal track/)
})
