import { renderMindMap } from '../src/components/Markdown/mindMapMarkdown'
import { describe, expect, it } from 'vitest'

describe('Extension mind map Markdown', () => {
  it('renders inline and display formulas as mind-map content', () => {
    const tree = renderMindMap('# Formula $x^2$\n\n$$\n\\frac{1}{2}\n$$')

    expect(tree.content).toContain('class="katex"')
    expect(tree.children[0].content).toContain('class="katex-display"')
    expect(tree.children[0].content).toContain('<mfrac>')
  })

  it('highlights supported fences and keeps unknown-language source readable', () => {
    const tree = renderMindMap('# Examples\n\n```js\nconst value = 42\n```\n\n```unknown\na < b\n```')
    const [known, unknown] = tree.children

    expect(known.content).toContain('<span class="hljs-keyword">const</span>')
    expect(unknown.content.replace(/<[^>]+>/g, '')).toContain('a &lt; b')
  })

  it('keeps summary anchors and treats raw HTML as text', () => {
    const tree = renderMindMap('# [1](anchor_1) <b>literal</b>')

    expect(tree.content).toContain('<a data-link="anchor_1" class="slax_link">1</a>')
    expect(tree.content).toContain('&lt;b&gt;literal&lt;/b&gt;')
  })
})
