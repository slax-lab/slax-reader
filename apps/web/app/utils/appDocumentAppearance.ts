export function parseAppDocumentAppearance(value: unknown) {
  return value === 'light' || value === 'dark' ? value : undefined
}

export function resolveAppDocumentAppearance(path: string, query: unknown) {
  const agreement = /^\/(?:en|zh)\/(?:terms|privacy)\/app-(light|dark)\/?$/.exec(path)
  if (agreement) return parseAppDocumentAppearance(agreement[1])
  const documentPath = path.replace(/\/$/, '')
  if (documentPath === '/delete-account-notice/app' || documentPath === '/subscription/inapp-purchase') {
    return parseAppDocumentAppearance(query)
  }
}
