import { articleHasKatex, loadKatexStyles } from '~~/app/composables/useKatexStyles'
import { describe, expect, it, vi } from 'vitest'

vi.mock('~~/styles/katex.css?url', () => ({ default: '/test-katex.css' }))

describe('articleHasKatex', () => {
  it.each([
    '<p>katex &amp; &#39;</p>',
    '<!-- <span class="katex"></span> -->',
    '<p class="katex-example" data-class="katex">x</p>',
    '<template><span class="katex"></span></template>'
  ])('ignores inert or non-formula text in %s', markup => {
    expect(articleHasKatex(markup)).toBe(false)
  })

  it.each(['katex', 'katex-display', 'other kat&#101;x', '&#x6B;atex', 'kate&#120;', '&#107;atex'])('recognizes the class %s', token => {
    expect(articleHasKatex('<span CLASS="' + token + '">x</span>')).toBe(true)
  })
})

describe('loadKatexStyles', () => {
  it('shares a single pending request, resolves on failure and reuses a successful load', async () => {
    const head = document.createDocumentFragment()
    const lookup = vi.spyOn(document.head, 'querySelector').mockImplementation(selector => head.querySelector(selector))
    const links: HTMLLinkElement[] = []
    const append = vi.spyOn(document.head, 'appendChild').mockImplementation(node => {
      links.push(node as HTMLLinkElement)
      return head.appendChild(node)
    })
    try {
      const first = loadKatexStyles()
      expect(loadKatexStyles()).toBe(first)
      expect(links).toHaveLength(1)
      expect(links[0]!.getAttribute('href')).toBe('/test-katex.css')
      links[0]!.dispatchEvent(new Event('error'))
      await first

      expect(head.childElementCount).toBe(0)
      expect(loadKatexStyles('markdown')).toBe(first)
      expect(links).toHaveLength(1)

      const next = loadKatexStyles()
      expect(links).toHaveLength(2)
      links[1]!.dispatchEvent(new Event('load'))
      await next
      await loadKatexStyles()
      expect(links).toHaveLength(2)
    } finally {
      append.mockRestore()
      lookup.mockRestore()
    }
  })
})
