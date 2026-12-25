import { nextTick } from 'vue'

import BookmarkTranslationBody from '~/components/Article/BookmarkTranslationBody.vue'

import { type BookmarkTranslationSourceUnit, type BookmarkTranslationUnit, parseBookmarkTranslationRequest, SNAPSHOT_TRANSLATION_MAX_MARKERS } from '@slax-reader/contracts/bookmark-translation'
import { mount } from '@vue/test-utils'
import { registerComponents } from '~/components/Article/CEComponents'
import { ArticleStyle } from '~/components/Article/processors/types'
import { expect, it, vi } from 'vitest'

it.each([false, true])('preserves authored breaks and blank presentation with server markers present: %s', async hasServerMarkers => {
  const blank = hasServerMarkers ? '<template class="oc-blank-flag"></template>' : ''
  const article = mount(BookmarkTranslationBody, {
    props: {
      html: `<p class="grid">First line\nSecond line<br>Third line</p><p> ${blank}</p><pre><code>line1\n  line2</code></pre>`,
      visible: true,
      language: 'zh',
      targetUrl: 'https://example.test/article',
      units: new Map([['p1', { id: 'p1', source: 'First line Second line⟦C1⟧Third line', occurrence: 0, text: '第一行和第二行⟦C1⟧第三行。' }]])
    }
  })
  try {
    await nextTick()
    const [paragraph, empty] = article.findAll('p')
    expect(paragraph!.classes()).toEqual(['oc-grid'])
    expect(paragraph!.get('.translation-source').element.textContent).toBe('First line\nSecond lineThird line')
    expect(paragraph!.findAll('.translation-source br')).toHaveLength(1)
    expect(paragraph!.findAll('[data-translation-text] br')).toHaveLength(1)
    expect(paragraph!.find('template').exists()).toBe(false)
    expect(empty!.findAll(':scope > .oc-blank-flag')).toHaveLength(1)
    expect(article.get('pre code').element.textContent).toBe('line1\n  line2')
    await article.setProps({ units: new Map() })
    expect(paragraph!.find('[data-translation-text]').exists()).toBe(false)
    expect(paragraph!.findAll('br')).toHaveLength(1)
  } finally {
    article.unmount()
  }
})

it('opens source disclosures and resizes wide frames with the original reader processors', async () => {
  const article = mount(BookmarkTranslationBody, {
    props: {
      html: '<details><summary>See more</summary><p>More prose.</p></details><iframe width="800"></iframe><iframe width="90"></iframe>',
      visible: true, targetUrl: 'https://example.test/article', language: 'zh-Hans', units: new Map()
    }
  })
  try {
    await nextTick()
    expect(article.get<HTMLDetailsElement>('details').element.open).toBe(true)
    expect(article.findAll('iframe').map(frame => frame.attributes('width'))).toEqual(['100%', '90'])
  } finally {
    article.unmount()
  }
})

it('keeps WeChat metadata, decorative SVG and empty spans hidden without hiding translation wrappers', async () => {
  registerComponents()
  const article = mount(BookmarkTranslationBody, {
    props: {
      html: '<p id="metadata"><span id="meta_content_hide_info">Published today</span></p><p>Useful prose.</p><span id="spacer">&nbsp;</span><svg viewBox="0 0 4 4"><path d="M0 0 L4 4"/></svg><mp-common-videosnap data-nickname="Writer"></mp-common-videosnap>',
      visible: true, targetUrl: 'https://mp.weixin.qq.com/s/example', language: 'zh-Hans', units: new Map()
    }
  })
  try {
    await nextTick()
    for (const selector of ['[id$="-metadata"]', '[id$="-spacer"]', 'svg']) {
      expect(article.get<HTMLElement>(selector).element.style.display).toBe('none')
    }
    expect(article.get<HTMLElement>('p:nth-of-type(2) .translation-output').element.style.display).toBe('')
    expect(article.find('mp-common-videosnap').exists()).toBe(false)
    expect(article.findAll('wechat-video-info')).toHaveLength(1)
  } finally {
    article.unmount()
  }
})

it.each([
  [ArticleStyle.Twitter, '<div class="tweet"><tweet-header></tweet-header><p>Post body.</p><tweet-footer data-reply-count="2"></tweet-footer></div>', ['twwet-footer-info']],
  [ArticleStyle.SocialPost, '<div class="social-post"><social-post-header data-name="Writer"></social-post-header><p>Post body.</p><social-post-footer data-like-count="10"></social-post-footer></div>', ['social-post-user-info', 'social-post-footer-info']]
] as const)('preserves the original %s metadata components on the bilingual surface', async (articleStyle, html, components) => {
  registerComponents()
  const article = mount(BookmarkTranslationBody, {
    props: { html, articleStyle, visible: true, targetUrl: 'https://example.test/article', language: 'zh-Hans', units: new Map() }
  })
  try {
    await nextTick()
    expect(article.find('tweet-header,tweet-footer,social-post-header,social-post-footer').exists()).toBe(false)
    for (const selector of components) expect(article.findAll(selector)).toHaveLength(1)
    expect(article.get('.translation-source').text()).toBe('Post body.')
  } finally {
    article.unmount()
  }
})

it('reinitializes photo carousel controls without accumulating dots across mode switches', async () => {
  registerComponents()
  const article = mount(BookmarkTranslationBody, {
    props: {
      html: '<slax-photo-swipe-topic><div class="topic-container"><div class="swiper"><div class="swiper-slide">A</div><div class="swiper-slide">B</div></div><p>Description.</p></div></slax-photo-swipe-topic>',
      articleStyle: ArticleStyle.PhotoSwipeTopic, visible: true, targetUrl: 'https://mp.weixin.qq.com/s/example', language: 'zh-Hans', units: new Map()
    }
  })
  try {
    await nextTick()
    const swiper = article.get<HTMLElement>('.swiper').element
    const scroll = vi.spyOn(swiper, 'scrollTo')
    for (let toggle = 0; toggle < 3; toggle++) {
      const [dots] = article.findAll('photo-swiper-dots')
      expect(article.findAll('photo-swiper-dots')).toHaveLength(1)
      dots!.element.dispatchEvent(new CustomEvent('indexSelected', { detail: [1] }))
      expect(scroll).toHaveBeenCalledTimes(toggle + 1)
      await article.setProps({ visible: false })
      dots!.element.dispatchEvent(new CustomEvent('indexSelected', { detail: [1] }))
      expect(scroll).toHaveBeenCalledTimes(toggle + 1)
      await article.setProps({ visible: true })
    }
  } finally {
    article.unmount()
  }
})

it('maps the exact source occurrence even when an inline image prevents translation', async () => {
  const html = '<p>Same phrase.</p><p>Same <img src="/inline.png"><strong>phrase</strong>.</p>'
  const originalProse = document.createElement('div')
  originalProse.innerHTML = html
  const units = new Map([['p1', { id: 'p1', source: 'Same phrase.', occurrence: 0, text: '相同短语。' }]])
  const article = mount(BookmarkTranslationBody, {
    props: { html, originalProse, visible: true, targetUrl: 'https://example.test/article', language: 'zh-Hans', units }
  })
  try {
    await nextTick()
    const range = document.createRange()
    const text = article.get('p:nth-of-type(2) strong').element.firstChild!
    range.setStart(text, 0)
    range.setEnd(text, 6)
    const mapped = article.vm.resolveSourceRange(range)
    expect(mapped?.toString()).toBe('phrase')
    expect(mapped?.startContainer).toBe(originalProse.querySelector('p:nth-of-type(2) strong')!.firstChild)
    range.selectNodeContents(article.get('[data-translation-text]').element)
    expect(article.vm.resolveSourceRange(range)).toBeUndefined()
  } finally {
    article.unmount()
  }
})

it('translates text runs around standalone images without copying images or line separators into the translation', async () => {
  const html = '<p>开头。<br>前言。<br><br><img src="/camera.png"><br>摄像头支持<strong>RTSP</strong>。<br><a href="/diagram"><picture><source srcset="/wide.png"><img src="/flow.png"></picture></a><img src="/example.png"><br><strong>推流</strong>：发送画面。<br><strong>拉流</strong>：播放画面。</p>'
  vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} })
  const bounds = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ top: 30, bottom: 60, height: 30, width: 280 } as DOMRect)
  const article = mount(BookmarkTranslationBody, {
    attachTo: document.body,
    props: { html, visible: true, targetUrl: 'https://example.test/article', language: 'en', units: new Map() }
  })
  try {
    await nextTick()
    const targets = article.emitted('visibleTargets')?.at(-1)?.[0] as { unit: BookmarkTranslationSourceUnit }[]
    const sources = targets.map(({ unit }) => unit.source)
    expect(sources.map(source => source.replace(/⟦[^⟧]+⟧/g, ''))).toEqual([
      '开头。前言。', '摄像头支持RTSP。', '推流：发送画面。拉流：播放画面。'
    ])
    expect(sources[0]).toBe('开头。⟦C1⟧前言。')
    expect(sources.every(source => !/⟦C\d+⟧$/.test(source))).toBe(true)
    expect(sources.slice(1).every(source => !source.startsWith('⟦C'))).toBe(true)
    const replacements = new Map([['前言', 'Introduction'], ['摄像头支持', 'The camera supports '], ['发送画面', 'sending video'], ['播放画面', 'playing video']])
    await article.setProps({ units: new Map(targets.map(({ unit }) => [unit.id, {
      id: unit.id, source: unit.source, occurrence: unit.occurrence,
      text: [...replacements].reduce((text, [from, to]) => text.replace(from, to), unit.source)
    }])) })
    const rendered = article.findAll('[data-translation-text]')
    expect(rendered).toHaveLength(3)
    expect(rendered.map(row => row.findAll('br').length)).toEqual([1, 0, 1])
    expect(article.findAll('p br').filter(br => !br.element.closest('[data-translation-text]'))).toHaveLength(7)
    expect(rendered[1]!.get('strong').text()).toBe('RTSP')
    expect(rendered[2]!.get('br').exists()).toBe(true)
    expect(article.findAll('img')).toHaveLength(3)
    expect(article.findAll('picture img')).toHaveLength(1)
    expect(article.find('[data-translation-text] img').exists()).toBe(false)
    expect(article.get('p').findAll('.translation-source').map(row => row.text())).toEqual([
      '开头。前言。', '摄像头支持RTSP。', '推流：发送画面。拉流：播放画面。'
    ])
  } finally {
    article.unmount()
    bounds.mockRestore()
    vi.unstubAllGlobals()
  }
})

it('observes natural paragraphs separately inside one over-limit image paragraph and keeps comments on the original text', async () => {
  const passages = Array.from({ length: 13 }, (_, index) => {
    const heading = `Section ${index + 1} begins here.`
    return `${heading} ${'A small detail changes how this passage reads. '.repeat(5).trim()}`
  })
  const lead = 'March 2021'
  const inline = [lead, ...passages].map((passage, index) =>
    index === 6 ? `<a id="local-section" href="/section">${passage}</a><br>One continuation.` : passage
  )
  const html = `<p><img src="/title.jpg" alt="Title"><br><br><span>${inline.join('<br> \n<!-- blank --><br>')}<br><br></span></p>`
  const original = document.createElement('div')
  original.innerHTML = html.replace('Section 9 begins here.', '<slax-mark data-uuid="note" class="slax-mk-comment">Section 9 begins here.</slax-mark>')
  let notify: (() => void) | undefined
  const observed: Element[] = []
  let visible = lead
  vi.stubGlobal('IntersectionObserver', class {
    constructor(callback: () => void) { notify = callback }
    observe(node: Element) { observed.push(node) }
    disconnect() {}
  })
  const bounds = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    const top = this.classList.contains('translation-source') && this.textContent?.startsWith(visible) ? 50 : 5000
    return { top, bottom: top + 60, height: 60, width: 240 } as DOMRect
  })
  const article = mount(BookmarkTranslationBody, { attachTo: document.body, props: {
    html, visible: true, originalProse: original, highlightLabel: 'Open comment', targetUrl: 'https://example.test/story', language: 'zh-Hans', units: new Map()
  } })
  try {
    await nextTick()
    const latest = () => article.emitted('visibleTargets')!.at(-1)![0] as { unit: BookmarkTranslationSourceUnit }[]
    expect(observed).toHaveLength(14)
    expect(latest().map(target => target.unit.source.replace(/⟦\/?F\d+⟧/g, ''))).toEqual([lead])
    visible = 'Section 9 begins here.'
    notify?.()
    const [selected] = latest()
    expect(selected?.unit.source).toBe(passages[8])
    expect(parseBookmarkTranslationRequest({
      bookmark_uid: '5259dcba-eac5-4e8d-bc16-4a4ede7dd4fd', body_version: 'fixture', target_language: 'zh-Hans', units: [selected!.unit]
    })).not.toBeNull()
    const mark = article.get('[data-translation-mark="note"]')
    expect(mark.text()).toBe(visible)
    await mark.trigger('click')
    expect(article.emitted('openMark')?.at(-1)).toEqual(['note'])

    const unit = selected!.unit
    await article.setProps({ units: new Map([[unit.id, { ...unit, text: '第九段。' }]]) })
    expect(article.get('[data-translation-text]').text()).toBe('第九段。')
    expect(article.findAll('[id$="-local-section"]')).toHaveLength(1)
    expect(article.findAll('img')).toHaveLength(1)
    expect(article.findAll('br')).toHaveLength(31)
  } finally {
    article.unmount()
    bounds.mockRestore()
    vi.unstubAllGlobals()
  }
})

it('keeps repeated source marks and image comments mapped to the whole image-split paragraph', async () => {
  const body = 'Same phrase.<br><img src="/flow.png"><br>Same phrase.'
  const html = `<p id="first">${body}</p><p id="second">${body}</p>`
  const originalProse = document.createElement('div')
  originalProse.innerHTML = `<p id="first">${body}</p><p id="second"><slax-mark data-uuid="cross-note" class="slax-mk-comment">Same phrase.</slax-mark><br><slax-mark data-uuid="image-note" class="slax-mk-comment"><img src="/flow.png"></slax-mark><br><slax-mark data-uuid="cross-note" class="slax-mk-comment">Same</slax-mark> phrase.</p>`
  vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} })
  const bounds = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ top: 30, bottom: 60, height: 30, width: 280 } as DOMRect)
  const article = mount(BookmarkTranslationBody, {
    attachTo: document.body,
    props: { html, originalProse, highlightLabel: 'Open comment', visible: true, targetUrl: 'https://example.test/article', language: 'zh-Hans', units: new Map() }
  })
  try {
    await nextTick()
    const first = article.get<HTMLElement>('p[id$="-first"]')
    const second = article.get<HTMLElement>('p[id$="-second"]')
    const firstText = second.get('.translation-source').element.firstChild!
    const followingText = second.findAll('.translation-source')[1]!.element
    const range = document.createRange()
    range.setStart(firstText, 0)
    range.setEnd(followingText, followingText.childNodes.length)
    expect(article.vm.resolveSourceRange(range)?.toString()).toBe('Same phrase.Same phrase.')
    const targets = article.emitted('visibleTargets')?.at(-1)?.[0] as { unit: BookmarkTranslationSourceUnit }[]
    expect(targets.map(({ unit }) => unit.occurrence)).toEqual([0, 1, 2, 3])
    await article.setProps({ units: new Map(targets.map(({ unit }) => [unit.id, {
      id: unit.id, source: unit.source, occurrence: unit.occurrence, text: unit.source.replace('Same phrase.', '同样的句子。')
    }])) })
    expect(article.vm.sourceText(second.element)).toBe(originalProse.querySelector('#second')!.textContent)
    expect(first.find('[data-translation-mark]').exists()).toBe(false)
    const textMarks = second.findAll('[data-translation-mark="cross-note"]')
    expect(textMarks.map(mark => mark.text())).toEqual(['Same phrase.', 'Same'])
    const image = second.get('[data-translation-mark="image-note"] img')
    await image.trigger('click')
    expect(article.emitted('openMark')).toEqual([['image-note']])
    expect(article.vm.revealMark('image-note')).toBe(true)
    expect(article.vm.revealMark('cross-note')).toBe(true)
    range.setStart(textMarks[0]!.element.firstChild!, 0)
    range.setEnd(followingText, followingText.childNodes.length)
    expect(article.vm.resolveSourceRange(range)).toBeUndefined()
    range.selectNodeContents(textMarks[1]!.element)
    expect(article.vm.resolveSourceRange(range)?.startContainer).toBe(originalProse.querySelectorAll('#second slax-mark[data-uuid="cross-note"]')[1]!.firstChild)
  } finally {
    article.unmount()
    bounds.mockRestore()
    vi.unstubAllGlobals()
  }
})

it('maps and reveals annotations spanning lines inside preformatted source code', async () => {
  const snippet = '  const x = 1\n  run(x)'
  const html = `<p>Eligible prose.</p><pre><code>${snippet}</code></pre>`
  const originalProse = document.createElement('div')
  originalProse.innerHTML = html.replace(snippet, `<slax-mark data-uuid="code-block-note" class="slax-mk-comment">${snippet}</slax-mark>`)
  const article = mount(BookmarkTranslationBody, {
    props: {
      html, originalProse, highlightLabel: 'Open highlight discussion',
      visible: true, targetUrl: 'https://example.test/article', language: 'zh-Hans', units: new Map()
    }
  })
  try {
    await nextTick()
    const mark = article.get('pre [data-translation-mark="code-block-note"]')
    expect(article.get('pre code').element.textContent).toBe(snippet)
    expect(article.find('pre .translation-output').exists()).toBe(false)
    const range = document.createRange()
    range.selectNodeContents(mark.element)
    expect(article.vm.resolveSourceRange(range)?.toString()).toBe(snippet)
    await mark.trigger('click')
    expect(article.emitted('openMark')).toEqual([['code-block-note']])
    const scroll = vi.spyOn(mark.element, 'scrollIntoView')
    expect(article.vm.revealMark('code-block-note')).toBe(true)
    expect(scroll).toHaveBeenCalled()
  } finally {
    article.unmount()
  }
})

it('maps and reveals table cell annotations without sending table text for translation', async () => {
  const text = 'Same table text.'
  const html = `<table><thead><tr><th>Column heading</th></tr></thead><tbody><tr><td><p>${text}</p></td><td><pre>${text}</pre></td></tr></tbody></table>`
  const originalProse = document.createElement('div')
  originalProse.innerHTML = html
    .replace(`<p>${text}</p>`, `<p><slax-mark data-uuid="cell-stroke">${text}</slax-mark></p>`)
    .replace(`<pre>${text}</pre>`, `<pre><slax-mark data-uuid="cell-note" class="slax-mk-comment">${text}</slax-mark></pre>`)
  const article = mount(BookmarkTranslationBody, {
    props: {
      html, originalProse, highlightLabel: 'Open highlight discussion',
      visible: true, targetUrl: 'https://example.test/article', language: 'en', units: new Map()
    }
  })
  try {
    await nextTick()
    expect(article.emitted('visibleTargets')).toEqual([[[], false]])
    expect(article.get('td:first-child [data-translation-mark="cell-stroke"]').classes()).toContain('slax-mk-stroke')
    expect(article.findAll('[data-translation-mark="cell-note"]')).toHaveLength(1)
    const mark = article.get('td:nth-child(2) pre [data-translation-mark="cell-note"]')
    expect(mark.classes()).toContain('slax-mk-comment')
    const range = document.createRange()
    range.selectNodeContents(article.get('td:first-child p').element)
    const mapped = article.vm.resolveSourceRange(range)
    expect(mapped?.toString()).toBe(text)
    expect(mapped?.startContainer).toBe(originalProse.querySelector('[data-uuid="cell-stroke"]')!.firstChild)
    range.selectNodeContents(article.get('th').element)
    expect(article.vm.resolveSourceRange(range)?.toString()).toBe('Column heading')
    await mark.trigger('click')
    expect(article.emitted('openMark')).toEqual([['cell-note']])
    const scroll = vi.spyOn(mark.element, 'scrollIntoView')
    expect(article.vm.revealMark('cell-note')).toBe(true)
    expect(scroll).toHaveBeenCalled()
  } finally {
    article.unmount()
  }
})

it.each([
  ['li', '<ul><li id="parent">Outer intro text here<ul><li>Inner item text here</li></ul>Outer intro text here</li></ul>'],
  ['blockquote', '<blockquote id="parent">Outer intro text here<p>Inner item text here</p>Outer intro text here</blockquote>'],
  ['div', '<div id="parent">Outer intro text here<p>Inner item text here</p>Outer intro text here</div>']
])('translates and maps direct prose on both sides of a nested block in %s', async (tag, html) => {
  vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} })
  const bounds = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ top: 30, bottom: 60, height: 30, width: 280 } as DOMRect)
  const originalProse = document.createElement('div')
  originalProse.innerHTML = html.replace(`Outer intro text here</${tag}>`, `<slax-mark data-uuid="outer-note" class="slax-mk-comment">Outer intro text here</slax-mark></${tag}>`)
  const article = mount(BookmarkTranslationBody, {
    attachTo: document.body,
    props: { html, originalProse, highlightLabel: 'Open highlight discussion', visible: true, targetUrl: 'https://example.test/article', language: 'zh-Hans', units: new Map() }
  })
  try {
    await nextTick()
    const targets = article.emitted('visibleTargets')?.at(-1)?.[0] as { unit: BookmarkTranslationSourceUnit }[]
    expect(targets.map(({ unit }) => [unit.source, unit.occurrence])).toEqual([
      ['Outer intro text here', 0], ['Inner item text here', 0], ['Outer intro text here', 1]
    ])
    expect(targets[1]!.unit).toMatchObject({ id: 'p1', before: undefined, after: undefined })
    const units = new Map(targets.map(({ unit }, index) => [unit.id, { ...unit, text: `译文 ${index}` }]))
    await article.setProps({ units })
    const parent = article.get('[id$="-parent"]')
    expect(parent.findAll('[data-translation-text]').map(node => node.text())).toEqual(['译文 0', '译文 1', '译文 2'])
    const mark = parent.get('[data-translation-mark="outer-note"]')
    const range = document.createRange()
    range.selectNodeContents(mark.element)
    const mapped = article.vm.resolveSourceRange(range)
    expect(mapped?.startContainer).toBe(originalProse.querySelector('slax-mark')!.firstChild)
    expect(mapped?.toString()).toBe('Outer intro text here')
    await mark.trigger('click')
    expect(article.emitted('openMark')).toEqual([['outer-note']])
    expect(article.vm.revealMark('outer-note')).toBe(true)
    range.selectNodeContents(parent.get('[data-translation-text]').element)
    expect(article.vm.resolveSourceRange(range)).toBeUndefined()
  } finally {
    article.unmount()
    bounds.mockRestore()
    vi.unstubAllGlobals()
  }
})

it.each([
  ['div', '<div id="first">Before video content<video></video> ends here.<p>First child.</p></div><div id="second">Before video content ends here.<video></video>More here.<p>Second child.</p></div>'],
  ['li', '<ul><li id="first">Before video content<video></video> ends here.</li><li id="second">Before video content ends here.<video></video>More here.</li></ul>']
])('uses matching video boundaries to keep annotations on the right %s', async (_, html) => {
  const originalProse = document.createElement('div')
  originalProse.innerHTML = html.replaceAll('<video></video>', '<unsupported-video></unsupported-video>')
    .replace('Before video content', '<slax-mark data-uuid="video-note" class="slax-mk-comment">Before video content</slax-mark>')
  const article = mount(BookmarkTranslationBody, {
    props: { html, originalProse, highlightLabel: 'Open highlight discussion', visible: true, targetUrl: 'https://example.test/article', language: 'zh-Hans', units: new Map() }
  })
  try {
    await nextTick()
    const first = article.get('[id$="-first"]')
    const second = article.get('[id$="-second"]')
    const mark = first.get('[data-translation-mark="video-note"]')
    expect(mark.text()).toBe('Before video content')
    expect(second.find('[data-translation-mark]').exists()).toBe(false)
    await mark.trigger('click')
    expect(article.emitted('openMark')).toEqual([['video-note']])
    const scroll = vi.spyOn(mark.element, 'scrollIntoView')
    expect(article.vm.revealMark('video-note')).toBe(true)
    expect(scroll).toHaveBeenCalledOnce()
    const range = document.createRange()
    range.selectNodeContents(second.get('.translation-source').element)
    const mapped = article.vm.resolveSourceRange(range)
    expect(mapped?.startContainer).toBe(originalProse.querySelector('#second')!.firstChild)
    expect(mapped?.toString()).toBe('Before video content ends here.')
  } finally {
    article.unmount()
  }
})

it.each(['p', 'h2'])('keeps comments on the right %s when a video has fallback text', async tag => {
  vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} })
  const bounds = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ top: 30, bottom: 60, height: 30, width: 280 } as DOMRect)
  const lead = 'Before video content'
  const html = `<${tag} id="first">${lead}<video>Playback unavailable.</video> ends here.</${tag}><${tag} id="second">${lead}<video> ends here.</video></${tag}>`
  const originalProse = document.createElement('div')
  originalProse.innerHTML = html.replaceAll(/<video>.*?<\/video>/g, '<unsupported-video></unsupported-video>')
    .replace(lead, `<slax-mark data-uuid="first-video-note" class="slax-mk-comment">${lead}</slax-mark>`)
  const article = mount(BookmarkTranslationBody, {
    attachTo: document.body,
    props: { html, originalProse, highlightLabel: 'Open highlight discussion', visible: true, targetUrl: 'https://example.test/article', language: 'zh-Hans', units: new Map() }
  })
  try {
    await nextTick()
    const first = article.get(`${tag}[id$="-first"]`)
    const second = article.get(`${tag}[id$="-second"]`)
    const mark = first.get('[data-translation-mark="first-video-note"]')
    expect(mark.text()).toBe(lead)
    expect(second.find('[data-translation-mark]').exists()).toBe(false)
    expect(first.get('video').text()).toBe('Playback unavailable.')
    const targets = article.emitted('visibleTargets')?.at(-1)?.[0] as { unit: BookmarkTranslationSourceUnit }[]
    expect(targets.map(({ unit }) => [unit.source, unit.occurrence])).toEqual([[lead, 0], ['ends here.', 0], [lead, 1]])
    await mark.trigger('click')
    expect(article.emitted('openMark')).toEqual([['first-video-note']])
    const scroll = vi.spyOn(mark.element, 'scrollIntoView')
    expect(article.vm.revealMark('first-video-note')).toBe(true)
    expect(scroll).toHaveBeenCalledOnce()
    const range = document.createRange()
    range.selectNodeContents(second.get('.translation-source').element)
    const mapped = article.vm.resolveSourceRange(range)
    expect(mapped?.startContainer).toBe(originalProse.querySelector('#second')!.firstChild)
    expect(mapped?.toString()).toBe(lead)
  } finally {
    article.unmount()
    bounds.mockRestore()
    vi.unstubAllGlobals()
  }
})

it.each(['p', 'h2', 'div', 'li'])('keeps text, formatting and comments on either side of a video inside a %s span', async tag => {
  vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} })
  const bounds = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ top: 30, bottom: 60, height: 30, width: 280 } as DOMRect)
  const span = (id: string) => `<span id="${id}" class="media-lede"><strong>shared phrase</strong><video>Playback unavailable.</video><em>ending</em></span>`
  const blocks = `<${tag} id="first">The ${span('first-style')} continues.</${tag}><${tag} id="second">The ${span('second-style')} continues.</${tag}>`
  const html = tag === 'li' ? `<ul>${blocks}</ul>` : blocks
  const originalProse = document.createElement('div')
  originalProse.innerHTML = html.replaceAll('<video>Playback unavailable.</video>', '<unsupported-video></unsupported-video>')
  originalProse.querySelector('#first strong')!.innerHTML = '<slax-mark data-uuid="before-video" class="slax-mk-comment">shared phrase</slax-mark>'
  originalProse.querySelector('#second em')!.innerHTML = '<slax-mark data-uuid="after-video" class="slax-mk-comment">ending</slax-mark>'
  const article = mount(BookmarkTranslationBody, {
    attachTo: document.body,
    props: { html, originalProse, highlightLabel: 'Open highlight discussion', visible: true, targetUrl: 'https://example.test/article', language: 'zh-Hans', units: new Map() }
  })
  try {
    await nextTick()
    const targets = article.emitted('visibleTargets')?.at(-1)?.[0] as { unit: BookmarkTranslationSourceUnit }[]
    expect(targets.map(({ unit }) => [unit.source.replace(/⟦[^⟧]+⟧/g, ''), unit.occurrence])).toEqual([
      ['The shared phrase', 0], ['ending continues.', 0], ['The shared phrase', 1], ['ending continues.', 1]
    ])
    const units = new Map(targets.map(({ unit }) => [unit.id, {
      ...unit, text: unit.source.replace('The ', '').replace('shared phrase', '相同的短语').replace('ending', '结尾').replace(' continues.', '继续。')
    }]))
    await article.setProps({ units })
    const first = article.get(`${tag}[id$="-first"]`)
    const second = article.get(`${tag}[id$="-second"]`)
    expect(first.get('[data-translation-text] .oc-media-lede strong').text()).toBe('相同的短语')
    expect(second.get('[data-translation-text] .oc-media-lede em').text()).toBe('结尾')
    expect(first.findAll('[id$="-first-style"]')).toHaveLength(1)
    expect(first.get('.translation-source [id$="-first-style"]').text()).toBe('shared phrase')
    expect(first.get('video').text()).toBe('Playback unavailable.')
    const firstMark = first.get('[data-translation-mark="before-video"]')
    const secondMark = second.get('[data-translation-mark="after-video"]')
    expect(first.findAll('[data-translation-mark]')).toHaveLength(1)
    expect(second.findAll('[data-translation-mark]')).toHaveLength(1)
    await firstMark.trigger('click')
    await secondMark.trigger('click')
    expect(article.emitted('openMark')).toEqual([['before-video'], ['after-video']])
    const scroll = vi.spyOn(secondMark.element, 'scrollIntoView')
    expect(article.vm.revealMark('after-video')).toBe(true)
    expect(scroll).toHaveBeenCalledOnce()
    const range = document.createRange()
    range.selectNodeContents(second.get('.translation-source strong').element)
    expect(article.vm.resolveSourceRange(range)?.startContainer).toBe(originalProse.querySelector('#second strong')!.firstChild)
  } finally {
    article.unmount()
    bounds.mockRestore()
    vi.unstubAllGlobals()
  }
})

it.each([['div', 'a href="/media"'], ['li', 'span']])('ignores structured video fallback in a %s when matching repeated prose and comments', async (tag, inline) => {
  vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} })
  const bounds = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ top: 30, bottom: 60, height: 30, width: 280 } as DOMRect)
  const inlineTag = inline.split(' ')[0]
  const block = (id: string, fallback: string) => `<${tag} id="${id}">Read <${inline}><strong>shared intro</strong><video>${fallback}</video><em>shared ending</em></${inlineTag}> here.</${tag}>`
  const blocks = block('first', '<p>Structured fallback.</p>') + block('second', 'Plain fallback.')
  const html = tag === 'li' ? `<ul>${blocks}</ul>` : blocks
  const originalProse = document.createElement('div')
  originalProse.innerHTML = html.replace(/<video>.*?<\/video>/g, '<unsupported-video></unsupported-video>')
  originalProse.querySelector('#first strong')!.innerHTML = '<slax-mark data-uuid="first-note" class="slax-mk-comment">shared intro</slax-mark>'
  originalProse.querySelector('#second em')!.innerHTML = '<slax-mark data-uuid="second-note" class="slax-mk-comment">shared ending</slax-mark>'
  const article = mount(BookmarkTranslationBody, {
    attachTo: document.body,
    props: { html, originalProse, highlightLabel: 'Open highlight discussion', visible: true, targetUrl: 'https://example.test/article', language: 'zh-Hans', units: new Map() }
  })
  try {
    await nextTick()
    const targets = article.emitted('visibleTargets')?.at(-1)?.[0] as { unit: BookmarkTranslationSourceUnit }[]
    expect(targets.map(({ unit }) => [unit.source.replace(/⟦[^⟧]+⟧/g, ''), unit.occurrence])).toEqual([
      ['Read shared intro', 0], ['shared ending here.', 0], ['Read shared intro', 1], ['shared ending here.', 1]
    ])
    const firstMark = article.get('[id$="-first"] [data-translation-mark="first-note"]')
    const secondMark = article.get('[id$="-second"] [data-translation-mark="second-note"]')
    expect(article.findAll('[data-translation-mark]')).toHaveLength(2)
    await firstMark.trigger('click')
    await secondMark.trigger('click')
    expect(article.emitted('openMark')).toEqual([['first-note'], ['second-note']])
    const firstScroll = vi.spyOn(firstMark.element, 'scrollIntoView')
    const secondScroll = vi.spyOn(secondMark.element, 'scrollIntoView')
    expect(article.vm.revealMark('first-note')).toBe(true)
    expect(article.vm.revealMark('second-note')).toBe(true)
    expect(firstScroll).toHaveBeenCalledOnce()
    expect(secondScroll).toHaveBeenCalledOnce()
  } finally {
    article.unmount()
    bounds.mockRestore()
    vi.unstubAllGlobals()
  }
})

it.each([
  ['#chapter', 'chapter'],
  ['#章节', '章节'],
  ['#%E7%AB%A0%E8%8A%82', '章节'],
  ['#100%%E8%A6%86%E7%9B%96', '100%覆盖', true],
  ['#chapter%3A1', 'chapter:1', true]
])('keeps the same-page link %s on the first opening fragment of a split inline element', async (href, id, needsSafeId = false) => {
  const html = `<p><a href="${href}" target="_blank">Jump to the section</a> <a href="#%ZZ">Unresolved link</a></p><div>Read <span id="${id}"><em id="intro">First line</em><video></video>Last line</span> here.</div>`
  const article = mount(BookmarkTranslationBody, {
    attachTo: document.body,
    props: { html, visible: true, targetUrl: 'https://example.test/article', language: 'zh-Hans', units: new Map() }
  })
  try {
    await nextTick()
    const [link, unresolved] = article.findAll<HTMLAnchorElement>('a')
    expect(unresolved?.attributes('href')).toBe('#%ZZ')
    const first = article.get('.translation-source span.translation-fragment-anchor')
    const fragment = first.attributes('id')!
    expect(CSS.escape(fragment)).toBe(fragment)
    if (!needsSafeId) expect(fragment.endsWith(`-${id}`)).toBe(true)
    expect(link!.attributes('href')).toBe(`#${needsSafeId ? fragment : fragment.slice(0, -id.length) + href.slice(1)}`)
    expect(link!.element.target).toBe('')
    const click = new MouseEvent('click', { bubbles: true, cancelable: true })
    expect(link!.element.dispatchEvent(click)).toBe(true)
    const target = document.getElementById(fragment)
    expect(article.findAll(`[id="${fragment}"]`)).toHaveLength(1)
    expect(target).toBe(first.element)
    expect(target?.textContent).toBe('First line')
    expect(target?.querySelector('[id$="-intro"]')?.textContent).toBe('First line')
  } finally {
    article.unmount()
  }
})

it.each([false, true])('keeps a legacy named anchor on the first split fragment, with ID alias: %s', async withId => {
  const html = `<p><a href="#legacy">Legacy link</a>${withId ? ' <a href="#chapter">ID link</a>' : ''}</p><div>Read <a name="legacy"${withId ? ' id="chapter"' : ''}><em>First line</em><video></video>Last line</a> here.</div>`
  const article = mount(BookmarkTranslationBody, {
    props: { html, visible: true, targetUrl: 'https://example.test/article', language: 'zh-Hans', units: new Map() }
  })
  try {
    await nextTick()
    const [legacy, modern] = article.findAll<HTMLAnchorElement>('a[href]')
    const target = article.get(`.translation-source a[id$="-${withId ? 'chapter' : 'legacy'}"]`)
    expect(target.text()).toBe('First line')
    expect(article.find('a[name]').exists()).toBe(false)
    expect(legacy!.attributes('href')).toBe(`#${target.attributes('id')}`)
    if (withId) expect(modern!.attributes('href')).toBe(legacy!.attributes('href'))
  } finally {
    article.unmount()
  }
})

it('retains the only fragment target in the source when protected code is copied into the translation', async () => {
  const html = '<p><a href="#api-ref">Jump to API</a></p><p>Use <code><a name="api-ref">API</a></code> now.</p>'
  const unit = { id: 'p2', source: 'Use ⟦C1⟧ now.', occurrence: 0, text: '使用 ⟦C1⟧。' }
  const article = mount(BookmarkTranslationBody, {
    props: { html, visible: true, targetUrl: 'https://example.test/article', language: 'zh-Hans', units: new Map([[unit.id, unit]]) }
  })
  try {
    await nextTick()
    const sourceAnchor = article.get('.translation-source code a[id$="-api-ref"]')
    expect(article.get('a[href]').attributes('href')).toBe(`#${sourceAnchor.attributes('id')}`)
    expect(article.findAll('[id$="-api-ref"]')).toHaveLength(1)
    expect(article.get('[data-translation-text] code').text()).toBe('API')
  } finally {
    article.unmount()
  }
})

it('keeps direct prose beside both a video and a visible nested paragraph within a link', async () => {
  vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} })
  const bounds = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ top: 30, bottom: 60, height: 30, width: 280 } as DOMRect)
  const html = '<div><a href="/article">Opening text <video>Hidden fallback.</video> Wrap-up text.<p>Linked detail.</p></a></div>'
  const originalProse = document.createElement('div')
  originalProse.innerHTML = html
    .replace('<video>Hidden fallback.</video>', '<unsupported-video></unsupported-video>')
    .replace('Opening text', '<slax-mark data-uuid="linked-note" class="slax-mk-comment">Opening text</slax-mark>')
  const article = mount(BookmarkTranslationBody, {
    attachTo: document.body,
    props: { html, originalProse, highlightLabel: 'Open highlight discussion', visible: true, targetUrl: 'https://example.test/article', language: 'zh-Hans', units: new Map() }
  })
  try {
    await nextTick()
    const targets = article.emitted('visibleTargets')?.at(-1)?.[0] as { unit: BookmarkTranslationSourceUnit }[]
    expect(targets.map(({ unit }) => unit.source)).toEqual(['Opening text', 'Wrap-up text.', 'Linked detail.'])
    expect(article.get('a [data-translation-mark="linked-note"]').text()).toBe('Opening text')
    expect(article.vm.revealMark('linked-note')).toBe(true)
    const wrapUp = article.findAll('.translation-source').find(node => node.text() === 'Wrap-up text.')!
    const range = document.createRange()
    range.selectNodeContents(wrapUp.element)
    expect(article.vm.resolveSourceRange(range)?.toString().trim()).toBe('Wrap-up text.')
  } finally {
    article.unmount()
    bounds.mockRestore()
    vi.unstubAllGlobals()
  }
})

it('keeps each text run once when nested formatting wraps two videos', async () => {
  const html = '<p><span class="media-lede"><em>Leading text.<video>Fallback text.</video>Middle text.<video></video>Trailing text.</em></span></p>'
  const article = mount(BookmarkTranslationBody, {
    props: {
      html, visible: true, targetUrl: 'https://example.test/article', language: 'zh-Hans',
      units: new Map([
        ['p1', { id: 'p1', source: 'Leading text.', occurrence: 0, text: '开头。' }],
        ['p2', { id: 'p2', source: 'Middle text.', occurrence: 0, text: '中间。' }],
        ['p3', { id: 'p3', source: 'Trailing text.', occurrence: 0, text: '结尾。' }]
      ])
    }
  })
  try {
    await nextTick()
    const emphasis = article.get('p .oc-media-lede em')
    expect(emphasis.findAll('.translation-source').map(node => node.text())).toEqual(['Leading text.', 'Middle text.', 'Trailing text.'])
    expect(emphasis.findAll('[data-translation-text]').map(node => node.text())).toEqual(['开头。', '中间。', '结尾。'])
    expect(emphasis.findAll('video')).toHaveLength(2)
  } finally {
    article.unmount()
  }
})

it('uses reader sizing for small images when displaying and reopening the bilingual body', async () => {
  const article = mount(BookmarkTranslationBody, {
    props: {
      html: '<figure><img width="300" height="150" src="/figure.png"><figcaption>Photo</figcaption></figure>',
      visible: true,
      targetUrl: 'https://example.test/article',
      language: 'zh',
      units: new Map()
    }
  })

  try {
    await nextTick()
    const image = article.get<HTMLImageElement>('img')
    Object.defineProperties(image.element, {
      complete: { value: true },
      naturalWidth: { value: 180 },
      naturalHeight: { value: 90 }
    })
    await image.trigger('load')
    expect(image.element.style.width).toBe('180px')
    expect(image.element.style.getPropertyPriority('width')).toBe('important')

    await article.setProps({ visible: false })
    expect(article.find('img').exists()).toBe(false)
    await article.setProps({ visible: true })
    expect(article.get('img').element).toBe(image.element)
    expect(image.element.style.width).toBe('180px')
    expect(image.attributes('src')).toBe('/figure.png')
  } finally {
    article.unmount()
  }
})

it('projects the annotated occurrence of a repeated image and removes its mark with the original', async () => {
  const source = '<figure><img src="/photo.png" alt="First"><img src="/photo.png" alt="Second"></figure>'
  const originalProse = document.createElement('div')
  originalProse.innerHTML = source.replace('<img src="/photo.png" alt="Second">', '<slax-mark data-uuid="image-note" class="slax-mk-comment"><img src="/photo.png" alt="Second"></slax-mark>')
  const article = mount(BookmarkTranslationBody, {
    props: {
      html: source,
      originalProse,
      highlightLabel: 'Open highlight discussion',
      visible: true,
      targetUrl: 'https://example.test/article',
      language: 'en',
      units: new Map()
    }
  })

  try {
    await nextTick()
    const mark = article.get('slax-mark.slax-mk-comment')
    expect(mark.attributes('data-uuid')).toBeUndefined()
    expect(mark.get('img').attributes('alt')).toBe('Second')
    expect(article.get('figure > img').attributes('alt')).toBe('First')
    await mark.get('img').trigger('click')
    expect(article.emitted('openMark')).toEqual([['image-note']])

    const originalMark = originalProse.querySelector('slax-mark')!
    originalMark.replaceWith(...originalMark.childNodes)
    await expect.poll(() => article.find('[data-translation-mark]').exists()).toBe(false)
    expect(article.findAll('figure > img')).toHaveLength(2)
  } finally {
    article.unmount()
  }
})

it.each([
  { kind: 'code block', start: '<pre><code>', end: '</code></pre>', content: 'Same code.' },
  { kind: 'table cell', start: '<table><tr><td>', end: '</td></tr></table>', content: 'Same table text.' },
  { kind: 'image', start: '<figure>', end: '</figure>', content: '<img src="/photo.png" alt="Same image">' }
])('preserves the right $kind comment when video fallback repeats it', async ({ kind, start, end, content }) => {
  const block = start + content + end
  const html = `<div><span>Before the video.<video>${block}</video>After the video.</span></div><section id="first">${block}</section><section id="second">${block}</section>`
  const originalProse = document.createElement('div')
  originalProse.innerHTML = `<div><span>Before the video.<unsupported-video></unsupported-video>After the video.</span></div><section id="first">${block}</section><section id="second">${start}<slax-mark data-uuid="visible-note" class="slax-mk-comment">${content}</slax-mark>${end}</section>`
  const article = mount(BookmarkTranslationBody, {
    props: { html, originalProse, highlightLabel: 'Open highlight discussion', visible: true, targetUrl: 'https://example.test/article', language: 'zh-Hans', units: new Map() }
  })
  try {
    await nextTick()
    expect(article.findAll('[data-translation-mark]')).toHaveLength(1)
    expect(article.find('video [data-translation-mark]').exists()).toBe(false)
    expect(article.find('[id$="-first"] [data-translation-mark]').exists()).toBe(false)
    const mark = article.get('[id$="-second"] [data-translation-mark="visible-note"]')
    expect(mark.classes()).toContain('slax-mk-comment')
    if (kind === 'image') {
      await mark.get('img').trigger('click')
    } else {
      const range = document.createRange()
      range.selectNodeContents(mark.element)
      expect(article.vm.resolveSourceRange(range)?.startContainer).toBe(originalProse.querySelector('slax-mark')!.firstChild)
      await mark.trigger('click')
    }
    expect(article.emitted('openMark')).toEqual([['visible-note']])
    const scroll = vi.spyOn(mark.element, 'scrollIntoView')
    expect(article.vm.revealMark('visible-note')).toBe(true)
    expect(scroll).toHaveBeenCalledOnce()
    expect(article.isVisible()).toBe(true)
  } finally {
    article.unmount()
  }
})

it.each([
  ['code block', '<pre><code>', '</code></pre>'],
  ['table cell', '<table><tr><td>', '</td></tr></table>']
])('maps annotations after and across a video inside a visible %s', async (_, start, end) => {
  const originalProse = document.createElement('div')
  originalProse.innerHTML = `${start}Before <unsupported-video></unsupported-video> <slax-mark data-uuid="after-video" class="slax-mk-comment">after</slax-mark>${end}`
  const html = `${start}Before <video>Playback unavailable.</video> after${end}`
  const article = mount(BookmarkTranslationBody, {
    props: { html, originalProse, highlightLabel: 'Open highlight discussion', visible: true, targetUrl: 'https://example.test/article', language: 'zh-Hans', units: new Map() }
  })
  try {
    await nextTick()
    expect(article.get('video').text()).toBe('Playback unavailable.')
    const mark = article.get('[data-translation-mark="after-video"]')
    expect(mark.text()).toBe('after')
    expect(article.find('video [data-translation-mark]').exists()).toBe(false)
    const range = document.createRange()
    range.selectNodeContents(mark.element)
    const originalMark = originalProse.querySelector('slax-mark')!
    expect(article.vm.resolveSourceRange(range)?.startContainer).toBe(originalMark.firstChild)
    expect(article.vm.revealMark('after-video')).toBe(true)

    range.setStart(mark.element.parentElement!.firstChild!, 2)
    range.setEnd(mark.element.firstChild!, 2)
    expect(range.toString()).toBe('fore Playback unavailable. af')
    const mapped = article.vm.resolveSourceRange(range)
    expect(mapped?.toString()).toBe('fore  af')
    expect(mapped?.startContainer).toBe(originalMark.parentElement!.firstChild)
    expect(mapped?.endContainer).toBe(originalMark.firstChild)

    const nativeOriginal = document.createElement('div')
    nativeOriginal.innerHTML = originalProse.innerHTML.replace('<unsupported-video></unsupported-video>', '<video>Playback unavailable.</video>')
    await article.setProps({ originalProse: nativeOriginal })
    expect(article.vm.resolveSourceRange(range)).toBeUndefined()
  } finally {
    article.unmount()
  }
})

it('renders clean protected code when a translation arrives after the source annotation', async () => {
  const originalProse = document.createElement('div')
  originalProse.innerHTML = '<p>Learn <code><slax-mark data-uuid="code-note" class="slax-mk-comment">Promise</slax-mark></code> today.</p>'
  const article = mount(BookmarkTranslationBody, {
    props: {
      html: '<p>Learn <code>Promise</code> today.</p>',
      originalProse,
      highlightLabel: 'Open highlight discussion',
      visible: true,
      targetUrl: 'https://example.test/article',
      language: 'zh-Hans',
      units: new Map()
    }
  })
  try {
    await nextTick()
    expect(article.get('.translation-source code [data-translation-mark]').text()).toBe('Promise')
    await article.setProps({ units: new Map([['p1', { id: 'p1', source: 'Learn ⟦C1⟧ today.', occurrence: 0, text: '今天学习⟦C1⟧。' }]]) })
    expect(article.get('[data-translation-text] code').text()).toBe('Promise')
    expect(article.find('[data-translation-text] [data-translation-mark]').exists()).toBe(false)
    expect(article.findAll('[data-translation-mark]')).toHaveLength(1)

    const mark = originalProse.querySelector('slax-mark')!
    mark.replaceWith(...mark.childNodes)
    await expect.poll(() => article.find('[data-translation-mark]').exists()).toBe(false)
    expect(article.get('[data-translation-text] code').text()).toBe('Promise')
  } finally {
    article.unmount()
  }
})

it.each(['<div>Press <kbd>Enter</kbd> to continue</div>', '<p>' + 'x'.repeat(2401) + '</p>'])('reports when the entire snapshot has no eligible units', async html => {
  const article = mount(BookmarkTranslationBody, {
    props: { html, visible: true, targetUrl: 'https://example.test/article', language: 'en', units: new Map() }
  })
  try {
    await nextTick()
    expect(article.emitted('visibleTargets')?.at(-1)).toEqual([[], false])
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
      targetUrl: 'https://example.test/article',
      language: 'zh',
      units: new Map([['p2', translated]])
    }
  })
  try {
    await nextTick()
    const [first, second] = article.findAll('p')
    expect(first!.find('[data-translation-text]').exists()).toBe(false)
    expect(second!.get('.translation-source').text()).toBe('Read about Promise.')
    expect(second!.get('[data-translation-text] a').attributes('id')).toBeUndefined()
    expect(second!.get('[lang="zh"] a').attributes('href')).toBe('https://example.test/guide')
    expect(second!.get('[lang="zh"] a strong code').text()).toBe('Promise')
    expect(article.findAll('img')).toHaveLength(1)
    expect(article.findAll('pre')).toHaveLength(1)

    const invalid = { ...translated, id: 'p1', occurrence: 0, text: '译文丢失行内标记。' }
    await article.setProps({ units: new Map([['p1', invalid], ['p2', translated]]) })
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
      targetUrl: 'https://example.test/article',
      language: 'en',
      units: new Map([['p1', translated]])
    }
  })
  try {
    await nextTick()
    expect(article.findAll('.translation-source')).toHaveLength(2)
    await article.setProps({ units: new Map([['p1', unchanged]]) })
    expect(article.get('h2').text()).toBe('An English title.')
    expect(article.get('h2 strong').text()).toBe('English')
    expect(article.findAll('[data-translation-text]')).toHaveLength(0)
    await article.get('h2 [data-translation-mark="title-note"]').trigger('click')
    const skippedMark = article.get('p [data-translation-mark="skipped-note"]')
    expect(skippedMark.classes()).toContain('translation-mark')
    await skippedMark.trigger('click')
    expect(article.emitted('openMark')).toEqual([['title-note'], ['skipped-note']])

    await article.setProps({ visible: false })
    await article.setProps({ visible: true })
    expect(article.findAll('[data-translation-mark]')).toHaveLength(2)
    await article.setProps({ units: new Map([['p1', translated]]) })
    expect(article.findAll('h2 [data-translation-mark="title-note"]')).toHaveLength(1)
    expect(article.findAll('[data-translation-text] [data-translation-mark]')).toHaveLength(0)
  } finally {
    article.unmount()
  }
})


it('keeps linked paragraphs readable without URL.canParse', async () => {
  const nativeUrl = URL
  vi.stubGlobal('URL', new Proxy(nativeUrl, {
    get: (target, key) => key === 'canParse' ? undefined : Reflect.get(target, key)
  }))
  const article = mount(BookmarkTranslationBody, {
    props: {
      html: '<p id="note">Read <a href="/guide">guide</a> <a href="#note">note</a> <a href="http://[">bad</a> <a href="javascript:void(0)">script</a>.</p>',
      visible: true, targetUrl: 'https://example.test/article', language: 'en', units: new Map()
    }
  })
  try {
    await nextTick()
    const links = article.findAll('a')
    expect(article.get('.translation-source').text()).toBe('Read guide note bad script.')
    expect(links[0]!.attributes('href')).toBe('https://example.test/guide')
    expect(links[1]!.attributes('href')).toBe(`#${article.get('p').attributes('id')}`)
    expect(links[2]!.attributes('href')).toBeUndefined()
    expect(links[3]!.attributes('href')).toBeUndefined()
  } finally {
    article.unmount()
    vi.unstubAllGlobals()
  }
})

it('observes units at the marker limit and leaves an oversized neighbor in the source', async () => {
  vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} })
  const bounds = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ top: 30, bottom: 60, height: 30, width: 280 } as DOMRect)
  const atLimit = '<strong>word</strong>'.repeat(SNAPSHOT_TRANSLATION_MAX_MARKERS / 2)
  const article = mount(BookmarkTranslationBody, {
    attachTo: document.body,
    props: {
      html: `<p>${atLimit}</p><p>${atLimit}<code>fixed</code></p><p>Plain neighbor.</p>`,
      visible: true, targetUrl: 'https://example.test/article', language: 'zh-Hans', units: new Map()
    }
  })
  try {
    await nextTick()
    const targets = article.emitted('visibleTargets')?.at(-1)?.[0] as { unit: { id: string; markers: unknown[] } }[]
    expect(article.emitted('visibleTargets')?.at(-1)?.[1]).toBe(true)
    expect(targets.map(({ unit }) => [unit.id, unit.markers.length])).toEqual([['p1', SNAPSHOT_TRANSLATION_MAX_MARKERS], ['p3', 0]])
    expect(article.findAll('p')[1]!.get('.translation-source code').text()).toBe('fixed')
  } finally {
    article.unmount()
    bounds.mockRestore()
    vi.unstubAllGlobals()
  }
})
