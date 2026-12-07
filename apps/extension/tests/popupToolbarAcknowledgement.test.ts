import { nextTick } from 'vue'

import { ACTION_POPUP_NOTIFICATIONS_KEY, type ActionPopupNotificationsSnapshot } from '@/config/message'

import type { PopupNotificationTarget } from '@commons/frontend-types/frontend'
import { afterEach, expect, it, vi } from 'vitest'

const lifecycle = vi.hoisted(() => ({
  mount: undefined as (() => Promise<void>) | undefined,
  unmount: undefined as (() => void) | undefined
}))
vi.mock('vue', async importOriginal => ({
  ...await importOriginal<typeof import('vue')>(),
  onMounted: (callback: () => Promise<void>) => { lifecycle.mount = callback },
  onUnmounted: (callback: () => void) => { lifecycle.unmount = callback },
  useSSRContext: () => ({ modules: new Set() })
}))
vi.mock('@/utils/localeClient', () => ({ initializeLocaleClient: () => ({ dispose: vi.fn() }) }))
vi.mock('@/utils/locale', () => ({ $t: (key: string) => key, getExtensionLocale: () => 'en' }))

import ActionPopup from '../src/entrypoints/popup/ActionPopup.vue'

const accountKey = 'test-account'
const first: PopupNotificationTarget[] = [{ kind: 'save', id: 'first' }]
const later: PopupNotificationTarget[] = [...first, { kind: 'save', id: 'later' }]
const ready = (revision: number, candidates: PopupNotificationTarget[]): ActionPopupNotificationsSnapshot => ({
  accountKey, revision, result: { state: 'ready', items: [], candidates }
})

async function open(toolbarCandidates?: PopupNotificationTarget[], stored?: ActionPopupNotificationsSnapshot) {
  let onChange: ((changes: object, area: string) => void) | undefined
  const sendMessage = vi.fn(async ({ method }: { method: string }) => method === 'open' ? { accountKey, toolbarCandidates } : undefined)
  vi.stubGlobal('browser', {
    runtime: { sendMessage },
    storage: {
      onChanged: {
        addListener: (listener: typeof onChange) => { onChange = listener },
        removeListener: () => { onChange = undefined }
      },
      session: { get: async () => ({ [ACTION_POPUP_NOTIFICATIONS_KEY]: stored }) }
    },
    tabs: { query: async () => [] }
  })
  const popup = ActionPopup as unknown as { setup: (props: object, context: { expose: () => void }) => void }
  popup.setup({}, { expose() {} })
  await lifecycle.mount!()
  return {
    publish: (snapshot: ActionPopupNotificationsSnapshot) =>
      onChange?.({ [ACTION_POPUP_NOTIFICATIONS_KEY]: { newValue: snapshot } }, 'session'),
    acknowledgements: () => sendMessage.mock.calls.map(([message]) => message).filter(({ method }) => method === 'acknowledge-toolbar-dot')
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

const acknowledgement = (candidates: PopupNotificationTarget[]) =>
  ({ target: 'action-popup', method: 'acknowledge-toolbar-dot', accountKey, candidates })

it.each(['watch', 'session'])('acknowledges only the first ready candidate list on cold open via %s', async source => {
  const popup = await open(undefined, source === 'session' ? ready(2, first) : undefined)
  if (source === 'watch') {
    popup.publish({ accountKey, revision: 1, result: { state: 'unavailable' } })
    expect(popup.acknowledgements()).toEqual([])
    popup.publish(ready(2, first))
  }
  await nextTick()
  popup.publish(ready(3, later))
  await nextTick()

  expect(popup.acknowledgements()).toEqual([acknowledgement(first)])
})

it('keeps the opening candidates when a newer snapshot is available by the first render', async () => {
  const popup = await open(first, ready(2, later))
  await nextTick()

  expect(popup.acknowledgements()).toEqual([acknowledgement(first)])
})

it('does not acknowledge delayed candidates after the Popup closes', async () => {
  const popup = await open()
  popup.publish(ready(1, first))
  lifecycle.unmount!()
  await nextTick()

  expect(popup.acknowledgements()).toEqual([])
})
