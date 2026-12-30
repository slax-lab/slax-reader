export type PublicLanguage = 'en' | 'zh'
export const PUBLIC_LANGUAGE_COOKIE = 'slax_public_language'
export const publicPath = /^\/(?:(en|zh)\/)?(?:discovery|c\/[^/]+(?:\/[^/]+)?|cp\/[^/]+\/[^/]+|b\/[^/]+)\/?$/
export function explicitLanguage(path: string) {
  return publicPath.exec(path)?.[1] as PublicLanguage | undefined
}

export function publicLanguageOverride(path: string, preference: unknown): PublicLanguage | undefined {
  if (!publicPath.test(path)) return
  return explicitLanguage(path) || (preference === 'en' || preference === 'zh' ? preference : undefined)
}

export function localizedPath(path: string, language: string) {
  return '/' + language + path.replace(/^\/(zh|en)(?=\/)/, '')
}

export function languageLinks(origin: string, path: string) {
  const base = path.replace(/^\/(zh|en)(?=\/)/, '')
  return ['zh', 'en', 'x-default'].map(lang => ({
    rel: 'alternate' as const,
    hreflang: lang === 'zh' ? 'zh-CN' : lang,
    href: origin + (lang === 'x-default' ? base : localizedPath(base, lang))
  }))
}
