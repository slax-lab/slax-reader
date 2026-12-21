// ContinueReadingStrip card content
import { ref } from 'vue'

import ContinueReadingStrip from '~~/app/components/BookmarkList/ContinueReadingStrip.vue'

import { enableAutoUnmount } from '@vue/test-utils'
import { mountWithApp } from '~~/tests/setup/mount'
import { afterEach, describe, expect, it, vi } from 'vitest'

const { items } = vi.hoisted(() => ({ items: { value: [] as unknown[] } }))

vi.mock('@/composables/bookmark/useLocalBookmarks', () => ({
  useLocalBookmarks: () => ({ watchContinueReading: () => ({ items: ref(items.value) }), dismissContinueReading: vi.fn(), setArchive: vi.fn(), setTrashed: vi.fn() })
}))
vi.mock('~/utils/analytics', () => ({ eventLog: vi.fn() }))

enableAutoUnmount(afterEach)

describe('ContinueReadingStrip', () => {
  it('shows only the title and progress, keeping the full title in the tooltip and accessible name', () => {
    const title = 'Earth rotation drags spacetime: scientists measure frame-dragging with unprecedented precision'
    items.value = [{ id: 'b1', title, site: 'Scientific American', percent: 42, readAt: new Date() }]
    const wrapper = mountWithApp(ContinueReadingStrip)
    const link = wrapper.get('.cr-link')
    expect(wrapper.get('.cr-title').text()).toBe(title)
    expect(wrapper.get('.cr-progress').text()).toBe('42% read')
    expect(link.attributes('title')).toBe(title)
    expect(link.attributes('aria-label')).toBe(`${title}, 42% read`)
    expect(link.text()).not.toContain('Scientific American')
    expect(link.text()).not.toMatch(/Today|Yesterday/)
  })

  it('falls back to the untitled label', () => {
    items.value = [{ id: 'b2', title: '', site: '', percent: 10, readAt: new Date() }]
    const wrapper = mountWithApp(ContinueReadingStrip)
    expect(wrapper.get('.cr-title').text()).toBe('Untitled')
    expect(wrapper.get('.cr-link').attributes('aria-label')).toBe('Untitled, 10% read')
  })
})
