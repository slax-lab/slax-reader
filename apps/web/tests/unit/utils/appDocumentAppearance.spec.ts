import { describe, expect, it } from 'vitest'
import { resolveAppDocumentAppearance } from '~/utils/appDocumentAppearance'

describe('App document appearance', () => {
  it.each([
    ['/en/terms/app-light', 'dark', 'light'],
    ['/zh/privacy/app-dark', undefined, 'dark'],
    ['/delete-account-notice/app', 'dark', 'dark'],
    ['/subscription/inapp-purchase', 'light', 'light']
  ])('resolves only the supported mode for %s', (path, query, mode) => {
    expect(resolveAppDocumentAppearance(path, query)).toBe(mode)
  })

  it.each([
    ['/en/terms', 'dark'],
    ['/delete-account-notice', 'light'],
    ['/subscription/inapp-purchase', 'eink'],
    ['/subscription/inapp-purchase', ['light', 'dark']],
    ['/subscription/inapp-purchase/other', 'dark'],
    ['/bookmarks', 'dark']
  ])('leaves the browser preference in charge for %s', (path, query) => {
    expect(resolveAppDocumentAppearance(path, query)).toBeUndefined()
  })
})
