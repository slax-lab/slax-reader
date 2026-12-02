// @vitest-environment happy-dom
import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import { expect, it, vi } from 'vitest'
import appDocumentAppearance from '~/plugins/app-document-appearance.client'

const { router, state } = vi.hoisted(() => ({
  router: {
    currentRoute: { value: { path: '/delete-account-notice/app', query: { 'slax-embed-appearance': 'dark' } } },
    afterEach: vi.fn(),
    replace: vi.fn()
  },
  state: { value: { value: 'dark', preference: 'eink', forced: true } }
}))

mockNuxtImport('useRouter', () => () => router)
mockNuxtImport('useState', () => (key: string) => {
  expect(key).toBe('color-mode')
  return state
})

it('changes the open notice palette without changing history or browser preference', async () => {
  const listen = vi.spyOn(window, 'addEventListener')
  const replaceHistory = vi.spyOn(window.history, 'replaceState')
  document.documentElement.dataset.colorModeForced = 'dark'
  try {
    await appDocumentAppearance({ $colorMode: state.value, hook: (_name: string, callback: () => void) => callback() } as never)
    document.documentElement.dataset.colorModeForced = 'light'
    window.dispatchEvent(new Event('slax:app-document-appearance'))

    expect(state.value).toEqual({ value: 'light', preference: 'eink', forced: true })
    expect(router.replace).not.toHaveBeenCalled()
    expect(replaceHistory).not.toHaveBeenCalled()
  } finally {
    for (const [type, handler] of listen.mock.calls) {
      if (type === 'slax:app-document-appearance') window.removeEventListener(type, handler)
    }
    delete document.documentElement.dataset.colorModeForced
    vi.restoreAllMocks()
  }
})
