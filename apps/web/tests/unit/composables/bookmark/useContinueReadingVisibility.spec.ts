import { ref } from 'vue'

import { useContinueReadingVisibility } from '~/composables/bookmark/useContinueReadingVisibility'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

describe('useContinueReadingVisibility', () => {
  beforeEach(() => {
    const store = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      clear: () => store.clear(),
      get length() {
        return store.size
      }
    })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('defaults to visible and persists per account', () => {
    const account = ref<string | null>('a')
    const { visible, setVisible } = useContinueReadingVisibility(account)
    expect(visible.value).toBe(true)
    setVisible(false)
    expect(localStorage.getItem('slax-continue-reading-visible:a')).toBe('0')
    expect(useContinueReadingVisibility(ref('a')).visible.value).toBe(false)
  })

  it('restores the other account preference when the account changes', () => {
    localStorage.setItem('slax-continue-reading-visible:a', '0')
    const account = ref<string | null>('a')
    const { visible } = useContinueReadingVisibility(account)
    expect(visible.value).toBe(false)
    account.value = 'b'
    expect(visible.value).toBe(true)
  })

  it('does not store a preference without an account', () => {
    const { visible, setVisible } = useContinueReadingVisibility(ref(null))
    setVisible(false)
    expect(visible.value).toBe(true)
    expect(localStorage.length).toBe(0)
  })
})