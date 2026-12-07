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

  it('shows the cover over the Collection mark when the image loads in a usable shape', async () => {
    const wrapper = mountWithApp(DiscoveryArt, { props: { src: 'https://img.test/a.jpg', color: 'var(--slax-discovery-cover-1)', mark: '县' } })
    const image = wrapper.find('img')
    await loadAs(image.element, 1500, 750)
    await wrapper.vm.$nextTick()

    expect(wrapper.find('img').exists()).toBe(true)
    expect(wrapper.find('.da-mark').text()).toBe('县')
    expect(wrapper.attributes('style')).toContain('--slax-discovery-cover-1')
  })

  it('falls back to the mark when the image fails or is a thin banner', async () => {
    const failed = mountWithApp(DiscoveryArt, { props: { src: 'https://img.test/broken.jpg', mark: 'L' } })
    await failed.find('img').trigger('error')
    expect(failed.find('img').exists()).toBe(false)
    expect(failed.find('.da-mark').text()).toBe('L')

    const banner = mountWithApp(DiscoveryArt, { props: { src: 'https://img.test/banner.jpg', mark: 'L' } })
    await loadAs(banner.find('img').element, 1456, 104)
    await banner.vm.$nextTick()
    expect(banner.find('img').exists()).toBe(false)
  })

  it('drops a server-rendered image that already failed before mount', async () => {
    vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(true)
    const wrapper = mountWithApp(DiscoveryArt, { props: { src: 'https://img.test/broken.jpg', mark: 'A' } })
    await wrapper.vm.$nextTick()

    expect(wrapper.find('img').exists()).toBe(false)
  })

  it('tries again when the cover changes', async () => {
    const wrapper = mountWithApp(DiscoveryArt, { props: { src: 'https://img.test/broken.jpg', mark: 'A' } })
    await wrapper.find('img').trigger('error')
    await wrapper.setProps({ src: 'https://img.test/next.jpg' })

    expect(wrapper.find('img').attributes('src')).toBe('https://img.test/next.jpg')
  })
})
