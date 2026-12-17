import { getCookie, getRequestHeader, getRequestHost, type H3Event } from 'h3'

export const DISCOVERY_PATH = /^\/discovery\/?$/
/** The API copy is rebuilt about every 10 minutes; the HTML adds at most this much. */
export const DISCOVERY_HTML_MAX_AGE = 60

type Locale = 'zh' | 'en'
const LOCALES: readonly Locale[] = ['zh', 'en']
// The i18n module's default browser detection for the no_prefix strategy keeps the chosen language in this cookie
const LOCALE_COOKIE = 'i18n_redirected'

/** The language the page renders in: the i18n cookie, else the best-ranked supported Accept-Language entry, else English. */
export function discoveryLocale(cookie: string | undefined, acceptLanguage: string | undefined): Locale {
  if (LOCALES.includes(cookie as Locale)) return cookie as Locale
  const ranked = (acceptLanguage ?? '')
    .split(',')
    .map((entry, index) => {
      const [tag = '', ...parameters] = entry.trim().split(';')
      const quality = parameters.map(parameter => parameter.trim()).find(parameter => parameter.startsWith('q='))
      return { language: tag.trim().toLowerCase().split('-')[0], quality: quality ? Number(quality.slice(2)) : 1, index }
    })
    .filter(entry => entry.language && entry.quality > 0)
    .sort((a, b) => b.quality - a.quality || a.index - b.index)
  return (ranked.find(entry => LOCALES.includes(entry.language as Locale))?.language as Locale | undefined) ?? 'en'
}

type Theme = 'light' | 'dark' | 'eink' | 'system'
const THEMES: readonly Theme[] = ['light', 'dark', 'eink', 'system']
// `colorMode.storageKey` in nuxt.config.ts; the server copies its value into the page payload as the theme preference
const THEME_COOKIE = 'slax-color-mode'

/** The theme preference the page is rendered with: the theme cookie, else light; undefined for a value no theme uses. */
export function discoveryTheme(cookie: string | undefined): Theme | undefined {
  if (!cookie) return 'light'
  return THEMES.includes(cookie as Theme) ? (cookie as Theme) : undefined
}

/** The edge-copy key for the request's host, language and theme, or undefined when the request has no shareable copy. */
export function discoveryCacheKey(event: H3Event): string | undefined {
  const theme = discoveryTheme(getCookie(event, THEME_COOKIE))
  if (!theme) return undefined
  const locale = discoveryLocale(getCookie(event, LOCALE_COOKIE), getRequestHeader(event, 'accept-language'))
  return `https://__dcache.slax__/discovery?host=${encodeURIComponent(getRequestHost(event))}&locale=${locale}&theme=${theme}`
}

/** The language of the rendered document, which must match the key before the HTML is shared. */
export function renderedLocale(html: string): string | undefined {
  return /<html\b[^>]*\slang="([^"]+)"/i.exec(html)?.[1]
}
