import { useArticleContext } from '~~/app/composables/useArticleContext'

import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'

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
