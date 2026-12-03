export type RegistrationLocale = 'en' | 'zh'

export function getRegistrationLocale(request: Request, usePageLocale = true): RegistrationLocale | undefined {
  const pageLocale = usePageLocale ? request.headers.get('X-CLIENT-LOCALE')?.trim().toLowerCase() : undefined
  if (pageLocale === 'en' || pageLocale === 'zh') return pageLocale

  let preferred: RegistrationLocale | undefined
  let highestWeight = 0
  for (const entry of request.headers.get('Accept-Language')?.split(',') ?? []) {
    const [tag, quality] = entry.trim().toLowerCase().split(';')
    const locale = /^(en|zh)(?:-[a-z0-9]{1,8})*$/.exec(tag.trim())?.[1]
    if (locale !== 'en' && locale !== 'zh') continue
    const weight = quality === undefined ? 1 : Number(/^q\s*=\s*(0(?:\.\d{0,3})?|1(?:\.0{0,3})?)$/.exec(quality.trim())?.[1])
    if (weight > highestWeight) {
      preferred = locale
      highestWeight = weight
    }
  }
  return preferred
}
