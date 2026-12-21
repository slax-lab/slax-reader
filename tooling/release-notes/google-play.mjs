import { createPrivateKey, sign } from 'node:crypto'

const API = 'https://androidpublisher.googleapis.com/androidpublisher/v3/applications'
const PLAY_LOCALES = { en: 'en-US', 'zh-Hans': 'zh-CN', 'zh-Hant': 'zh-TW', ja: 'ja-JP', ko: 'ko-KR', de: 'de-DE', fr: 'fr-FR', es: 'es-ES', 'pt-BR': 'pt-BR', id: 'id', vi: 'vi' }
const OURS = Object.fromEntries(Object.entries(PLAY_LOCALES).map(([ours, play]) => [play, ours]))

export const playLocale = (code) => OURS[code] ?? null

export async function googleAccessToken(serviceAccount, { fetch = globalThis.fetch, now = Date.now() } = {}) {
  const iat = Math.floor(now / 1000)
  const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url')
  const claims = Buffer.from(JSON.stringify({ iss: serviceAccount.client_email, scope: 'https://www.googleapis.com/auth/androidpublisher', aud: 'https://oauth2.googleapis.com/token', iat, exp: iat + 3600 })).toString('base64url')
  const signature = sign('sha256', Buffer.from(`${header}.${claims}`), createPrivateKey(serviceAccount.private_key)).toString('base64url')
  const response = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${header}.${claims}.${signature}` }) })
  if (!response.ok) throw new Error(`Google token request returned ${response.status}: ${(await response.text()).slice(0, 200)}`)
  return (await response.json()).access_token
}

// Create a draft production release for an uploaded version code with localized release notes. A draft is never sent for review.
export async function preparePlayDraft({ packageName, versionCode, releaseName, notesFor, token, fetch = globalThis.fetch }) {
  const call = async (path, init = {}) => {
    const response = await fetch(`${API}/${packageName}${path}`, { ...init, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...init.headers } })
    if (!response.ok) throw new Error(`Google Play ${init.method ?? 'GET'} ${path.replace(/edits\/[^/]+/, 'edits/…')} returned ${response.status}: ${(await response.text()).slice(0, 300)}`)
    return response.status === 204 ? null : response.json()
  }
  const edit = await call('/edits', { method: 'POST', body: '{}' })
  const base = `/edits/${edit.id}`
  try {
    const internal = await call(`${base}/tracks/internal`)
    if (!(internal.releases ?? []).some((r) => (r.versionCodes ?? []).includes(String(versionCode)))) throw new Error(`version code ${versionCode} is not on the internal track yet`)
    const languages = ((await call(`${base}/listings`)).listings ?? []).map((l) => l.language)
    const releaseNotes = languages.filter(playLocale).map((language) => ({ language, text: notesFor(playLocale(language)) }))
    if (!releaseNotes.length) throw new Error('the Google Play listing has no language with generated release notes')
    const production = await call(`${base}/tracks/production`)
    // Live and staged releases stay as they are; an earlier draft is replaced by this one.
    const kept = (production.releases ?? []).filter((r) => r.status !== 'draft')
    await call(`${base}/tracks/production`, { method: 'PUT', body: JSON.stringify({ track: 'production', releases: [...kept, { name: releaseName, versionCodes: [String(versionCode)], status: 'draft', releaseNotes }] }) })
    await call(`${base}:commit`, { method: 'POST' }).catch((error) => {
      if (/ 403:/.test(error.message)) throw new Error(`Google Play refused to commit a production draft (403). Grant the EAS submission service account permission to release to production in Play Console > Users and permissions. ${error.message}`)
      throw error
    })
    return { languages: releaseNotes.map((n) => n.language), skipped: languages.filter((l) => !playLocale(l)) }
  } catch (error) {
    await call(base, { method: 'DELETE' }).catch(() => {})
    throw error
  }
}
