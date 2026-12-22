import MdKatex from '@vscode/markdown-it-katex'
import hljs from 'highlight.js'
import { defaultOptions } from 'markmap-html-parser'
import { Transformer } from 'markmap-lib/no-plugins'

const transformer = new Transformer()
const md = transformer.md

md.set({
  html: false,
  highlight(code: string, language: string) {
    if (language && hljs.getLanguage(language)) {
      return hljs.highlight(code, { language }).value
    }
    return hljs.highlightAuto(code).value
  }
})
md.use(MdKatex)
md.renderer.rules.link_open = (tokens: Array<{ attrGet: (name: string) => string | null }>, index: number) => {
  const href = md.utils.escapeHtml(tokens[index].attrGet('href') ?? '')
  return `<a data-link="${href}" class="slax_link">`
}
md.renderer.rules.link_close = () => '</a>'

const mathBlock = '.katex-display'
const parserOptions: typeof defaultOptions = {
  selector: `${defaultOptions.selector},${mathBlock}`,
  selectorRules: {
    ...defaultOptions.selectorRules,
    [mathBlock]: ({ $node, getContent }) => getContent($node)
  }
}

export function renderMindMap(markdown: string) {
  return transformer.transform(markdown, parserOptions).root
}
