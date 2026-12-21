import type { ReaderTypography } from '../utils/readerTypography'

export const publicReaderCache = 'slax-public-reader-v1'
export const readerPath = /^\/(?:(?:zh|en)\/(?=b\/))?(b|s)\/([a-zA-Z0-9_-]+)\/?$/
export const denied = (status: number) => [401, 403, 404, 410].includes(status)

export type OfflineArticle = {
  title: string
  title_translations?: import('@slax-reader/contracts/collections').PublicTranslations
  text: string
}

export type ReaderAppearance = {
  locale: 'zh' | 'en'
  theme: 'light' | 'dark' | 'eink'
}

export const appearancePath = '/__offline-reader/appearance'
export const offlineTypographyPath = '/__offline-reader/typography'

export async function saveOfflineReaderTypography(typography: ReaderTypography) {
  const cache = await caches.open(publicReaderCache)
  if (typography.size === 'standard') {
    await cache.delete(offlineTypographyPath)
    return
  }
  await cache.put(offlineTypographyPath, Response.json(typography))
}

export async function evictPublicReader(cache: Cache, path: string) {
  if (path.startsWith('/s/')) {
    const alias = await cache.match(path)
    await cache.delete(path)
    if (!alias) return
    path = await alias.json()
  }
  const base = path.replace(/^\/(en|zh)\//, '/')
  await Promise.all([base, '/zh' + base, '/en' + base].map(url => cache.delete(url)))
}
