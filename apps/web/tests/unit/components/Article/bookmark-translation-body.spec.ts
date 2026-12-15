import { nextTick } from 'vue'

import BookmarkTranslationBody from '~/components/Article/BookmarkTranslationBody.vue'

import type { BookmarkTranslationUnit } from '@slax-reader/contracts/bookmark-translation'
import { mount } from '@vue/test-utils'
import { expect, it } from 'vitest'

it('pairs only the validated occurrence and keeps the source isolated when changing display mode', async () => {
  const paragraph = '<p lang="en">Read <a id="reference" href="/guide"><strong>about <code>Promise</code></strong></a>.</p>'
  const source = 'Read ⟦A1⟧⟦B2⟧about ⟦C3⟧⟦/B2⟧⟦/A1⟧.'
  const translated: BookmarkTranslationUnit = { id: 'p2', source, occurrence: 1, text: '阅读⟦A1⟧⟦B2⟧⟦C3⟧指南⟦/B2⟧⟦/A1⟧。' }
  const article = mount(BookmarkTranslationBody, {
    props: {
      html: paragraph + paragraph.replace('reference', 'other-reference') + '<figure><img src="/figure.png"></figure><pre><code>const p = 1</code></pre>',
      visible: true,
      bilingual: true,
      targetUrl: 'https://example.test/article',
      language: 'zh',
      units: new Map([['p2', translated]])
    }
  })
  try {
    await nextTick()
    const [first, second] = article.findAll('p')
    expect(first!.find('.translation-source').exists()).toBe(false)
    expect(second!.get('.translation-source').text()).toBe('Read about Promise.')
    expect(second!.get('.translation-source a').attributes('id')).toBeUndefined()
    expect(second!.get('[lang="zh"] a').attributes('href')).toBe('https://example.test/guide')
    expect(second!.get('[lang="zh"] a strong code').text()).toBe('Promise')
    expect(article.findAll('img')).toHaveLength(1)
    expect(article.findAll('pre')).toHaveLength(1)

    await article.setProps({ bilingual: false })
    expect(second!.find('.translation-source').exists()).toBe(false)
    expect(second!.text()).toBe('阅读Promise指南。')
    const invalid = { ...translated, id: 'p1', occurrence: 0, text: '译文丢失行内标记。' }
    await article.setProps({ bilingual: true, units: new Map([['p1', invalid], ['p2', translated]]) })
    expect(first!.text()).toBe('Read about Promise.')
    expect(second!.get('.translation-source').text()).toBe('Read about Promise.')
  } finally {
    article.unmount()
  }
})

it('uses the original occurrence and text offsets when projecting an existing comment highlight', async () => {
  const paragraph = '<p>Read <strong data-translation-mark="publisher">this guide</strong> now.</p>'
  const originalProse = document.createElement('div')
  originalProse.innerHTML = paragraph + '<p>Read <strong><slax-mark data-uuid="note" class="slax-mk-comment">this guide</slax-mark></strong><slax-mark data-uuid="note" class="slax-mk-comment"> now</slax-mark>.</p>'
  const translated: BookmarkTranslationUnit = {
    id: 'p2',
    source: 'Read ⟦B1⟧this guide⟦/B1⟧ now.',
    occurrence: 1,
    text: '现在阅读⟦B1⟧这份指南⟦/B1⟧。'
  }
  const article = mount(BookmarkTranslationBody, {
    props: {
      html: paragraph + paragraph,
      visible: true,
      bilingual: true,
      originalProse,
      highlightLabel: 'Open highlight discussion',
      targetUrl: 'https://example.test/article',
      language: 'zh',
      units: new Map([['p2', translated]])
    }
  })
  try {
    await nextTick()
    const [first, second] = article.findAll('p')
    const selector = '[data-translation-mark="note"]'
    expect(first!.find(selector).exists()).toBe(false)
    expect(second!.findAll(selector).map(mark => mark.element.textContent)).toEqual(['this guide', ' now'])
    expect(second!.find(`[lang="zh"] ${selector}`).exists()).toBe(false)
    await second!.get('.translation-source [data-translation-mark="publisher"]').trigger('click')
    expect(article.emitted('openMark')).toBeUndefined()
    await second!.get(`strong ${selector}`).trigger('click')
    expect(article.emitted('openMark')).toEqual([['note']])
    expect(originalProse.querySelectorAll('slax-mark')).toHaveLength(2)

    originalProse.insertAdjacentHTML('afterbegin', paragraph)
    await expect.poll(() => article.findAll(selector).length).toBe(0)
    expect(second!.get('.translation-source').text()).toBe('Read this guide now.')
    expect(second!.get('.translation-source [data-translation-mark="publisher"]').text()).toBe('this guide')
  } finally {
    article.unmount()
  }
})
