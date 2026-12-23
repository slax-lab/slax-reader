import { defineComponent, h, nextTick, shallowRef } from 'vue'

import { mount } from '@vue/test-utils'
import { useArticleContext } from '~~/app/composables/useArticleContext'
import { afterEach, describe, expect, it, vi } from 'vitest'

const layout = (headings: string[]) => {
  const root = document.createElement('div')
  root.className = 'bookmark-detail'
  root.innerHTML = `<main class="snapshot-content"><h1 class="article-title">T</h1><div class="html-text">${headings.map(text => `<h2>${text}</h2><p>x</p>`).join('')}</div></main>`
  return root
}

const frames = async () => {
  for (let i = 0; i < 3; i++) {
    await new Promise(resolve => requestAnimationFrame(() => resolve(null)))
    await nextTick()
  }
}

afterEach(() => {
  document.body.innerHTML = ''
})

describe('article context', () => {
  it('tracks and jumps to visible bilingual headings with their original labels', async () => {
    const root = layout(['Section one', 'Section two'])
    const host = document.createElement('div')
    document.body.append(host, root)
    const original = root.querySelector<HTMLElement>('.html-text')!
    const bilingual = document.createElement('div')
    bilingual.className = 'html-text bookmark-translation-body'
    bilingual.innerHTML = '<h2><span class="translation-source">Section one</span><span class="translation-output">第一节</span></h2><h2><span class="translation-source">Section two</span><span class="translation-output">第二节</span></h2>'
    original.after(bilingual)
    const bounds = (top: number) => ({ top }) as DOMRect
    vi.spyOn(bilingual.firstElementChild!, 'getBoundingClientRect').mockReturnValue(bounds(30))
    vi.spyOn(bilingual.lastElementChild!, 'getBoundingClientRect').mockReturnValue(bounds(500))
    const body = shallowRef(original)
    let context!: ReturnType<typeof useArticleContext>
    const wrapper = mount(defineComponent({ setup() { context = useArticleContext(() => body.value); return () => h('div') } }), { attachTo: host })
    const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    try {
      body.value = bilingual
      await frames()
      expect(context.headings.value.map(heading => heading.text)).toEqual(['Section one', 'Section two'])
      expect(context.currentIndex.value).toBe(0)
      context.jumpTo(1)
      expect(scroll).toHaveBeenLastCalledWith({ top: 500 - 56 - 12, behavior: 'instant' })
    } finally {
      scroll.mockRestore()
      wrapper.unmount()
    }
  })

  it('uses the source label for a heading split at a video and excludes its fallback headings', async () => {
    const root = layout([])
    const host = document.createElement('div')
    document.body.append(host, root)
    const bilingual = root.querySelector('.html-text')!
    bilingual.classList.add('bookmark-translation-body')
    bilingual.innerHTML = '<h2><span><span class="translation-source">Before the video </span><span class="translation-output">译文</span></span><video>Hidden fallback</video><span><span class="translation-source">after the video</span><span class="translation-output">译文</span></span></h2><video><h3>Hidden chapter</h3></video><h3>Next chapter</h3>'
    let context!: ReturnType<typeof useArticleContext>
    const wrapper = mount(defineComponent({ setup() { context = useArticleContext(); return () => h('div') } }), { attachTo: host })
    try {
      await frames()
      expect(context.headings.value).toEqual([
        { text: 'Before the video after the video', level: 2 },
        { text: 'Next chapter', level: 3 }
      ])
    } finally {
      wrapper.unmount()
    }
  })

  it('re-collects headings when the reader layout is recreated', async () => {
    const host = document.createElement('div')
    document.body.append(host, layout(['Old one', 'Old two']))
    let context!: ReturnType<typeof useArticleContext>
    const wrapper = mount(defineComponent({ setup: () => { context = useArticleContext(); return () => h('div') } }), { attachTo: host })
    await frames()
    expect(context.headings.value.map(heading => heading.text)).toEqual(['Old one', 'Old two'])

    document.querySelector('.bookmark-detail')!.remove()
    await frames()
    expect(context.headings.value).toEqual([])

    document.body.append(layout(['New  heading\n text']))
    await frames()
    expect(context.headings.value.map(heading => heading.text)).toEqual(['New heading text'])
    wrapper.unmount()
  })
})
