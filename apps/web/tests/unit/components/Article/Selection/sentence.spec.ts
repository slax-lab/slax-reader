import { hasMultipleWords, isMacPlatform, sentenceBounds, sentenceContextOf, sentenceRangeAt, unionRange } from '~/components/Article/Selection/sentence'
import { retireSentenceHint, SENTENCE_HINT_LIMIT, SENTENCE_HINT_STORAGE_KEY, takeSentenceHint } from '~/components/Article/Selection/sentenceHint'
import { describe, expect, it } from 'vitest'

// Mirrors MarkRenderer.getAllTextNodes: every text node, skipping unsupported elements.
const getTextNodes = (el: HTMLElement): Node[] => {
  const out: Node[] = []
  const walk = (n: Node) => {
    if (n.nodeType === Node.TEXT_NODE) out.push(n)
    else if (n.nodeType === Node.ELEMENT_NODE && !['SCRIPT', 'STYLE', 'UNSUPPORT-VIDEO', 'NOSCRIPT'].includes((n as Element).tagName)) n.childNodes.forEach(walk)
  }
  walk(el)
  return out
}

function mount(html: string): HTMLElement {
  const root = document.createElement('div')
  root.innerHTML = html
  document.body.appendChild(root)
  return root
}

function rangeOf(root: HTMLElement, startText: string, endText: string, pIndex = 0, endPIndex = pIndex): Range {
  const locate = (pi: number, needle: string, atEnd: boolean): [Node, number] => {
    const p = root.querySelectorAll('p')[pi] as HTMLElement
    let acc = 0
    const full = getTextNodes(p).map(t => t.textContent).join('')
    const idx = full.indexOf(needle) + (atEnd ? needle.length : 0)
    for (const t of getTextNodes(p)) {
      const len = t.textContent!.length
      if (idx <= acc + len && (atEnd || idx < acc + len)) return [t, idx - acc]
      acc += len
    }
    throw new Error('not found')
  }
  const r = document.createRange()
  r.setStart(...locate(pIndex, startText, false))
  r.setEnd(...locate(endPIndex, endText, true))
  return r
}

describe('sentenceBounds', () => {
  it('splits Chinese sentences without breaking on inner quotes', () => {
    const text = '慢读并不等于读得少。很多人担心这样会“浪费时间”，但真正浪费时间的，是一句也没记住。你呢？'
    const b = sentenceBounds(text, text.indexOf('浪费'))
    expect(text.slice(b.start, b.end)).toBe('很多人担心这样会“浪费时间”，但真正浪费时间的，是一句也没记住。')
  })

  it('keeps a trailing closing quote and trims trailing space', () => {
    const text = 'Consider the phrase “the map is not the territory.” It sounds obvious.'
    const b = sentenceBounds(text, 5)
    expect(text.slice(b.start, b.end)).toBe('Consider the phrase “the map is not the territory.”')
  })
})

describe('sentenceContextOf', () => {
  const html = '<p>First one. It sounds <slax-mark>obvious</slax-mark>, almost trite. Last one.</p><p>Second para here. Done.</p>'

  it('completes a partial selection to its sentence across mark elements', () => {
    const root = mount(html)
    expect(sentenceContextOf(rangeOf(root, 'obvious', 'obvious'), root, getTextNodes)).toEqual({ before: 'It sounds ', after: ', almost trite.' })
  })

  it('spans from the first to the last touched sentence across paragraphs', () => {
    const root = mount(html)
    expect(sentenceContextOf(rangeOf(root, 'trite', 'para', 0, 1), root, getTextNodes)).toEqual({ before: 'It sounds obvious, almost ', after: ' here.' })
  })

  it('returns null when the selection is already whole sentences', () => {
    const root = mount(html)
    expect(sentenceContextOf(rangeOf(root, 'It sounds', 'trite.'), root, getTextNodes)).toBeNull()
  })
})

describe('sentenceRangeAt and unionRange', () => {
  it('selects the whole sentence including punctuation, and unions sentences in either order', () => {
    const root = mount('<p>Alpha beta. Gamma <slax-mark>delta</slax-mark> epsilon! Zeta.</p>')
    const p = root.querySelector('p')!
    const mark = p.querySelector('slax-mark')!.firstChild!
    const r1 = sentenceRangeAt(mark, 2, root, getTextNodes)!
    expect(r1.toString()).toBe('Gamma delta epsilon!')
    const r0 = sentenceRangeAt(p.firstChild!, 1, root, getTextNodes)!
    expect(unionRange(r1, r0).toString()).toBe('Alpha beta. Gamma delta epsilon!')
    expect(unionRange(r0, r1).toString()).toBe('Alpha beta. Gamma delta epsilon!')
  })
})

describe('sentences follow the rendered text', () => {
  // Shape of a hard-wrapped page (paulgraham.com/simply.html as stored in a Slax snapshot).
  const html = '<p><span>March 2021<br><br>I try to write using ordinary words and simple sentences.<br><br>That kind of writing is easier to read, and the easier something\nis to read, the more deeply readers will engage with it. The less\nenergy they expend on your prose, the more they\'ll have left for\nyour ideas.</span></p>'
  const at = (root: HTMLElement, needle: string) => {
    const t = root.querySelector('span')!.childNodes
    for (const n of t) if (n.nodeType === Node.TEXT_NODE && n.textContent!.includes(needle)) return sentenceRangeAt(n, n.textContent!.indexOf(needle), root, getTextNodes)!.toString()
    throw new Error('not found')
  }

  it('treats source line breaks in collapsible whitespace as spaces', () => {
    const root = mount(html)
    expect(at(root, 'easier something')).toBe('That kind of writing is easier to read, and the easier something\nis to read, the more deeply readers will engage with it.')
    expect(at(root, 'energy')).toBe('The less\nenergy they expend on your prose, the more they\'ll have left for\nyour ideas.')
  })

  it('treats <br><br> as a paragraph break even without terminal punctuation', () => {
    const root = mount(html)
    expect(at(root, 'March')).toBe('March 2021')
    expect(at(root, 'ordinary')).toBe('I try to write using ordinary words and simple sentences.')
  })

  it('collapses whitespace runs and maps the context back to rendered text', () => {
    const root = mount('<p>One   two\n\n  three four. Next.</p>')
    const r = rangeOf(root, 'three', 'three')
    expect(sentenceContextOf(r, root, getTextNodes)).toEqual({ before: 'One two ', after: ' four.' })
  })

  it('continues a sentence across a preserved line break but splits at a blank line', () => {
    // Shape of the same page after the reader marks a hard-wrapped <p> as white-space: pre-line.
    const root = mount('<p style="white-space: pre-line">That kind of writing is easier to read, and the easier something\nis to read, the more deeply readers will engage with it. The less\nenergy they expend.\n\nNext paragraph</p>')
    const t = root.querySelector('p')!.firstChild!
    const at = (needle: string) => sentenceRangeAt(t, t.textContent!.indexOf(needle), root, getTextNodes)!.toString()
    expect(at('easier something')).toBe('That kind of writing is easier to read, and the easier something\nis to read, the more deeply readers will engage with it.')
    expect(at('energy')).toBe('The less\nenergy they expend.')
    expect(at('Next')).toBe('Next paragraph')
  })

  it('continues a sentence across a single <br>', () => {
    const root = mount('<p>A line wrapped<br>by hand ends here. Then more.</p>')
    const p = root.querySelector('p')!
    expect(sentenceRangeAt(p.firstChild!, 2, root, getTextNodes)!.toString()).toBe('A line wrappedby hand ends here.')
  })

  it('splits at nested block boundaries', () => {
    const root = mount('<p>Lead in<span style="display:block">Block body</span>tail</p>')
    const p = root.querySelector('p')!
    expect(sentenceRangeAt(p.firstChild!, 1, root, getTextNodes)!.toString()).toBe('Lead in')
  })
})

describe('hasMultipleWords', () => {
  it('distinguishes one word from several', () => {
    expect(hasMultipleWords('Headlines')).toBe(false)
    expect(hasMultipleWords(' Headlines are ')).toBe(true)
    expect(hasMultipleWords('浪费')).toBe(false)
  })
})

describe('sentence hint budget', () => {
  const memory = (): Storage => {
    const m = new Map<string, string>()
    return { getItem: k => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: k => void m.delete(k), clear: () => m.clear(), key: () => null, length: 0 } as Storage
  }

  it('allows three displays then stops', () => {
    const s = memory()
    const shown = Array.from({ length: SENTENCE_HINT_LIMIT + 2 }, () => takeSentenceHint(s))
    expect(shown).toEqual([true, true, true, false, false])
  })

  it('stops after retirement', () => {
    const s = memory()
    retireSentenceHint(s)
    expect(takeSentenceHint(s)).toBe(false)
    expect(s.getItem(SENTENCE_HINT_STORAGE_KEY)).toBe(String(SENTENCE_HINT_LIMIT))
  })

  it('treats unavailable storage as a fresh budget without throwing', () => {
    const broken = { getItem: () => { throw new Error('denied') }, setItem: () => { throw new Error('denied') } } as unknown as Storage
    expect(takeSentenceHint(broken)).toBe(true)
    expect(() => retireSentenceHint(broken)).not.toThrow()
  })
})
describe('isMacPlatform', () => {
  it('labels macOS as Mac and others not', () => {
    expect(isMacPlatform({ platform: 'MacIntel' } as Navigator)).toBe(true)
    expect(isMacPlatform({ userAgentData: { platform: 'macOS' }, platform: '' } as unknown as Navigator)).toBe(true)
    expect(isMacPlatform({ platform: 'Win32' } as Navigator)).toBe(false)
    expect(isMacPlatform({ platform: 'Linux x86_64' } as Navigator)).toBe(false)
  })
})
