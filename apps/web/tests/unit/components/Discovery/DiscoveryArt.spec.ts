import DiscoveryArt from '~~/app/components/Discovery/DiscoveryArt.vue'

import { mountWithApp } from '~~/tests/setup/mount'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const loadAs = async (image: HTMLImageElement, width: number, height: number) => {
  Object.defineProperty(image, 'naturalWidth', { value: width, configurable: true })
  Object.defineProperty(image, 'naturalHeight', { value: height, configurable: true })
  image.dispatchEvent(new Event('load'))
}

describe('DiscoveryArt', () => {
  // The test DOM reports every image as complete at mount; a browser image is still loading then
  beforeEach(() => {
    vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(false)
  })
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('keeps the strip placeholder until a usable cover has loaded', async () => {
    const wrapper = mountWithApp(DiscoveryArt, { props: { placeholder: true } })
    expect(wrapper.find('.da-placeholder').exists()).toBe(true)
    await wrapper.setProps({ src: 'https://img.test/loading.jpg' })
    expect(wrapper.find('.da-placeholder').exists()).toBe(true)
    await loadAs(wrapper.get('img').element, 800, 500)
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.da-placeholder').exists()).toBe(false)
    await wrapper.setProps({ src: 'https://img.test/broken.jpg' })
    await wrapper.get('img').trigger('error')
    expect(wrapper.find('.da-placeholder').exists()).toBe(true)
  })

  it('reveals the cover only once it loads in a usable size and shape', async () => {
    const wrapper = mountWithApp(DiscoveryArt, { props: { src: 'https://img.test/a.jpg', color: 'var(--slax-discovery-cover-1)', mark: '县' } })
    expect(wrapper.get('img').classes()).not.toContain('is-ready')
    expect(wrapper.find('.da-mark').exists()).toBe(false)
    await loadAs(wrapper.get('img').element, 1500, 750)
    await wrapper.vm.$nextTick()

    expect(wrapper.get('img').classes()).toContain('is-ready')
    expect(wrapper.attributes('style')).toBeUndefined()
    expect(wrapper.emitted('unusable')).toBeUndefined()
  })

  it('falls back to the mark on its color and reports it when the image fails, is icon-sized or is a thin banner', async () => {
    const failed = mountWithApp(DiscoveryArt, { props: { src: 'https://img.test/broken.jpg', color: 'var(--slax-discovery-cover-1)', mark: 'L' } })
    await failed.find('img').trigger('error')
    expect(failed.find('img').exists()).toBe(false)
    expect(failed.find('.da-mark').text()).toBe('L')
    expect(failed.attributes('style')).toContain('--slax-discovery-cover-1')
    expect(failed.emitted('unusable')).toHaveLength(1)

    for (const [width, height] of [[64, 64], [1456, 104]] as const) {
      const small = mountWithApp(DiscoveryArt, { props: { src: 'https://img.test/small.png', mark: 'L' } })
      await loadAs(small.get('img').element, width, height)
      await small.vm.$nextTick()
      expect(small.find('img').exists()).toBe(false)
      expect(small.emitted('unusable')).toHaveLength(1)
    }
  })

  it('drops a server-rendered image that already failed before mount', async () => {
    vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(true)
    const wrapper = mountWithApp(DiscoveryArt, { props: { src: 'https://img.test/broken.jpg', mark: 'A' } })
    await wrapper.vm.$nextTick()

    expect(wrapper.find('img').exists()).toBe(false)
  })

  it('shows the Collection avatar instead of its mark when the article has no usable cover', async () => {
    const plain = mountWithApp(DiscoveryArt, { props: { mark: '县', avatar: 'https://img.test/avatar.jpg' } })
    expect(plain.get('.da-avatar').attributes('src')).toBe('https://img.test/avatar.jpg')
    await plain.get('.da-avatar').trigger('error')
    expect(plain.find('.da-avatar').exists()).toBe(false)
    expect(plain.get('.da-mark').text()).toBe('县')

    const covered = mountWithApp(DiscoveryArt, { props: { src: 'https://img.test/cover.jpg', mark: '县', avatar: 'https://img.test/avatar.jpg' } })
    expect(covered.find('.da-avatar').exists()).toBe(false)
    await covered.get('img').trigger('error')
    expect(covered.get('.da-avatar').attributes('src')).toBe('https://img.test/avatar.jpg')
  })

  it('tries again when the cover changes', async () => {
    const wrapper = mountWithApp(DiscoveryArt, { props: { src: 'https://img.test/broken.jpg', mark: 'A' } })
    await wrapper.find('img').trigger('error')
    await wrapper.setProps({ src: 'https://img.test/next.jpg' })

    expect(wrapper.find('img').attributes('src')).toBe('https://img.test/next.jpg')
  })

  it('tries the avatar again when the Collection changes', async () => {
    const wrapper = mountWithApp(DiscoveryArt, { props: { mark: 'A', avatar: 'https://img.test/a.jpg' } })
    await wrapper.get('.da-avatar').trigger('error')
    await wrapper.setProps({ mark: 'B', avatar: 'https://img.test/b.jpg' })

    expect(wrapper.get('.da-avatar').attributes('src')).toBe('https://img.test/b.jpg')
  })
})
