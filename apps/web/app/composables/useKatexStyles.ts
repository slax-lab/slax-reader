import katexStylesheet from '~~/styles/katex.css?url'
import { defaultTreeAdapter, type DefaultTreeAdapterTypes, html, parseFragment } from 'parse5'

export function articleHasKatex(markup: string): boolean {
  // Only parse candidates. The first encoded letter is either k (107, 0x6b)
  // or follows a literal prefix of "katex". Ignore unrelated entities like &#39;.
  if (!markup.includes('katex') && !/k(?:a(?:te?)?)?&#|&#(?:0*107|x0*6b)/i.test(markup)) return false

  const container = defaultTreeAdapter.createElement('div', html.NS.HTML, [])
  const pending: DefaultTreeAdapterTypes.Node[] = [parseFragment(container, markup, { treeAdapter: defaultTreeAdapter })]
  while (pending.length) {
    const node = pending.pop()!
    if (defaultTreeAdapter.isElementNode(node)) {
      const className = node.attrs.find(attr => attr.name === 'class')?.value
      if (className?.split(/[\t\n\f\r ]+/).some(token => token === 'katex' || token === 'katex-display')) return true
    }
    if ('childNodes' in node) {
      for (const child of node.childNodes) pending.push(child)
    }
  }
  return false
}

export function useArticleKatexStyles(markup: string) {
  if (!articleHasKatex(markup)) return
  let href = katexStylesheet
  if (!import.meta.dev) {
    // The Pages deployment serves the client CSS build and its font assets.
    const { app, articleKatexStyles } = useRuntimeConfig()
    const assetsURL = (app.cdnURL || app.baseURL).replace(/\/$/, '') + app.buildAssetsDir
    href = assetsURL + articleKatexStyles.file
  }
  useServerHead({ link: [{ id: 'katex-styles', rel: 'stylesheet', href }] })
}

// A single document can host multiple panels and article navigations.
// Keep the loaded sheet in the head even after the first consumer unmounts.
let stylesheet: Promise<void> | undefined

export function loadKatexStyles(source: 'article' | 'markdown' = 'article'): Promise<void> {
  const existing = document.head.querySelector<HTMLLinkElement>('link#katex-styles')
  // A failed link is removed. Only a new article should retry it, never each
  // successive chunk of a streaming response.
  if (stylesheet && (existing || source === 'markdown')) return stylesheet
  if (existing?.sheet) return Promise.resolve()

  const link = existing || document.createElement('link')
  link.id = 'katex-styles'
  link.rel = 'stylesheet'
  stylesheet = new Promise<void>(resolve => {
    // Never hold an article or outline indefinitely on a stalled CSS request.
    // Native MathML remains readable, and a late stylesheet still takes effect.
    const wait = window.setTimeout(resolve, 1000)
    link.onload = () => {
      window.clearTimeout(wait)
      resolve()
    }
    link.onerror = () => {
      window.clearTimeout(wait)
      link.remove()
      resolve()
    }
    link.href = katexStylesheet
    if (!existing) document.head.appendChild(link)
  })
  return stylesheet
}
