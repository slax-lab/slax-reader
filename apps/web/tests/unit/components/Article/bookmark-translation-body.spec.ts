import { nextTick } from 'vue'

import BookmarkTranslationBody from '~/components/Article/BookmarkTranslationBody.vue'

import type { BookmarkTranslationUnit } from '@slax-reader/contracts/bookmark-translation'
import { mount } from '@vue/test-utils'
import { expect, it } from 'vitest'

it.each([false, true])('preserves source presentation with server presentation markers present: %s', async hasServerMarkers => {
  const preline = hasServerMarkers ? '<template class="oc-preline-flag"></template>' : ''
  const blank = hasServerMarkers ? '<template class="oc-blank-flag"></template>' : ''
  const article = mount(BookmarkTranslationBody, {
    props: {
      html: `<p class="grid">First line\nSecond line${preline}</p><p> ${blank}</p><figure><img src="/image.png"></figure>`,
      visible: true,
      bilingual: true,
      language: 'zh',
      targetUrl: 'https://example.test/article',
      units: new Map([['p1', { id: 'p1', source: 'First line Second line', occurrence: 0, text: '第一行和第二行。' }]])
    }
  })
  try {
    await nextTick()
    const [paragraph, empty] = article.findAll('p')
    expect(paragraph!.classes()).toEqual(['oc-grid'])
    expect(paragraph!.get('.translation-source').element.textContent).toBe('First line\nSecond line')
    expect(paragraph!.findAll(':scope > .oc-preline-flag')).toHaveLength(1)
    expect(empty!.findAll(':scope > .oc-blank-flag')).toHaveLength(1)
    expect(article.findAll('img')).toHaveLength(1)
    await article.setProps({ bilingual: false })
    expect(paragraph!.find('.translation-source').exists()).toBe(false)
    expect(paragraph!.findAll(':scope > .oc-preline-flag')).toHaveLength(1)
  } finally {
    article.unmount()
  }
})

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

    await article.setProps({ units: new Map([['p1', invalid]]) })
    expect(second!.find('[data-translation-text]').exists()).toBe(false)
    expect(second!.get('a').attributes('id')).toMatch(/other-reference$/)
    expect(second!.get('a code').text()).toBe('Promise')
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

it('renders an unchanged model response once and restores the original after an earlier translation', async () => {
  const source = 'An ⟦B1⟧English⟦/B1⟧ title.'
  const translated = { id: 'p1', occurrence: 0, source, text: 'An ⟦B1⟧English⟦/B1⟧ heading.' }
  const unchanged = { ...translated, text: source }
  const originalProse = document.createElement('div')
  originalProse.innerHTML = '<h2>An <strong><slax-mark data-uuid="title-note" class="slax-mk-comment">English</slax-mark></strong> title.</h2><p>One <slax-mark data-uuid="skipped-note" class="slax-mk-comment">paragraph</slax-mark> stays original.</p>'
  const article = mount(BookmarkTranslationBody, {
    props: {
      html: '<h2>An <strong>English</strong> title.</h2><p>One paragraph stays original.</p>',
      originalProse,
      highlightLabel: 'Open highlight discussion',
      visible: true,
      bilingual: true,
      targetUrl: 'https://example.test/article',
      language: 'en',
      units: new Map([['p1', translated]])
    }
  })
  try {
    await nextTick()
    expect(article.findAll('.translation-source')).toHaveLength(1)
    await article.setProps({ units: new Map([['p1', unchanged]]) })
    expect(article.get('h2').text()).toBe('An English title.')
    expect(article.get('h2 strong').text()).toBe('English')
    expect(article.findAll('[data-translation-text]')).toHaveLength(0)
    expect(article.emitted('matched')?.at(-1)).toEqual([1])
    await article.get('h2 [data-translation-mark="title-note"]').trigger('click')
    const skippedMark = article.get('p [data-translation-mark="skipped-note"]')
    expect(skippedMark.classes()).toContain('translation-mark')
    await skippedMark.trigger('click')
    expect(article.emitted('openMark')).toEqual([['title-note'], ['skipped-note']])

    await article.setProps({ bilingual: false, visible: false })
    await article.setProps({ visible: true })
    expect(article.findAll('[data-translation-mark]')).toHaveLength(0)
    await article.setProps({ bilingual: true, units: new Map([['p1', translated]]) })
    expect(article.findAll('h2 [data-translation-mark="title-note"]')).toHaveLength(1)
    expect(article.findAll('[data-translation-text] [data-translation-mark]')).toHaveLength(0)
  } finally {
    article.unmount()
  }
})
