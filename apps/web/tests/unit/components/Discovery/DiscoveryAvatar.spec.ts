import DiscoveryAvatar from '~~/app/components/Discovery/DiscoveryAvatar.vue'

import { mountWithApp } from '~~/tests/setup/mount'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

describe('DiscoveryAvatar', () => {
  // The test DOM reports every image as complete at mount; a browser image is still loading then
  beforeEach(() => {
    vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(false)
  })
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('shows the Collection avatar and falls back to its mark when the avatar is missing or fails', async () => {
    const wrapper = mountWithApp(DiscoveryAvatar, { props: { collection: { code: 'SlaxCountyLetters', name: '县城来信', avatar: 'https://img.test/avatar.jpg' } } })
    expect(wrapper.get('img').attributes('src')).toBe('https://img.test/avatar.jpg')
    await wrapper.get('img').trigger('error')
    expect(wrapper.find('img').exists()).toBe(false)
    expect(wrapper.text()).toBe('县')

    const empty = mountWithApp(DiscoveryAvatar, { props: { collection: { code: 'SlaxCountyLetters', name: '县城来信', avatar: '' } } })
    expect(empty.find('img').exists()).toBe(false)
    expect(empty.text()).toBe('县')
    expect(empty.attributes('style')).toContain('--slax-discovery-cover-')
  })
})
