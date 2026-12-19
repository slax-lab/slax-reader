import Info from '~~/app/components/Snapshot/SnapshotArticleInfo.vue'

import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'

const headings = [
  { text: 'Intro', level: 2 as const },
  { text: 'Detail', level: 3 as const }
]

const start = (props: Partial<{ headings: typeof headings; currentIndex: number; fraction: number }> = {}) =>
  mount(Info, {
    attachTo: document.body,
    props: { source: 'example.com', title: 'An article', headings, currentIndex: 1, fraction: 0.234, ...props },
    global: { mocks: { $t: (key: string, args?: Record<string, unknown>) => (args ? `${key}:${JSON.stringify(args)}` : key) } }
  })

afterEach(() => {
  document.body.innerHTML = ''
})

describe('article info card', () => {
  it('opens on activation, not on hover', async () => {
    const wrapper = start()
    const button = wrapper.get('.article-info-btn')
    await button.trigger('mouseenter')
    await button.trigger('mouseover')
    expect(wrapper.find('.article-info-card').exists()).toBe(false)
    await button.trigger('click')
    expect(wrapper.find('.article-info-card').exists()).toBe(true)
    expect(button.attributes('aria-expanded')).toBe('true')
    wrapper.unmount()
  })

  it('shows title, source, current section, and rounded percentage', async () => {
    const wrapper = start()
    await wrapper.get('.article-info-btn').trigger('click')
    const card = wrapper.get('.article-info-card')
    expect(card.get('.info-title').text()).toBe('An article')
    expect(card.get('.info-source').text()).toBe('example.com')
    expect(card.get('.info-current').text()).toContain('Detail')
    expect(card.get('.info-percent').text()).toContain('"percent":23')
    expect(card.get('.current button').attributes('aria-current')).toBe('location')
    wrapper.unmount()
  })

  it('emits a jump and closes when a section is chosen, without scrolling itself', async () => {
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    const wrapper = start()
    await wrapper.get('.article-info-btn').trigger('click')
    await wrapper.findAll('.info-toc button')[0]!.trigger('click')
    expect(wrapper.emitted('jump')).toEqual([[0]])
    expect(wrapper.find('.article-info-card').exists()).toBe(false)
    expect(scrollTo).not.toHaveBeenCalled()
    scrollTo.mockRestore()
    wrapper.unmount()
  })

  it('omits the table of contents when there are no headings', async () => {
    const wrapper = start({ headings: [], currentIndex: -1 })
    await wrapper.get('.article-info-btn').trigger('click')
    expect(wrapper.find('.info-toc').exists()).toBe(false)
    expect(wrapper.find('.info-bar').exists()).toBe(true)
    wrapper.unmount()
  })

  it('closes on Escape and returns focus to the button', async () => {
    const wrapper = start()
    await wrapper.get('.article-info-btn').trigger('click')
    const toc = wrapper.findAll('.info-toc button')[0]!
    ;(toc.element as HTMLElement).focus()
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await wrapper.vm.$nextTick()
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.article-info-card').exists()).toBe(false)
    expect(document.activeElement).toBe(wrapper.get('.article-info-btn').element)
    wrapper.unmount()
  })
})
