import { parseHTML } from 'linkedom'
import { sanitizeArticleBody } from '../articleBody'
import { publicTarget } from '../publicTargetPolicy'

const media = 'img[src], img[data-src], picture, video, audio'
const hidden = '[hidden], [aria-hidden="true"], [inert]'
const nonArticle = 'header,footer,nav,aside,form,button,[role="button"],[role="toolbar"]'
export const MIN_FRAME_PROSE = 120

function visibleFrame(frame: Element) {
  if (frame.closest(`noscript,template,${hidden}`)) return false
  for (let node: Element | null = frame; node; node = node.parentElement) {
    if (/(?:display\s*:\s*none|visibility\s*:\s*hidden|opacity\s*:\s*0(?:\s*;|$))/i.test(node.getAttribute('style') || '')) return false
  }
  return true
}

/** Inspect the intact source: extraction can discard both the frame and the noscript notice. */
export function prepareArticleFrame(content: string, url: string, remote: boolean) {
  // Only live collection can tell whether an inline frame is visible and dominant.
  if (remote ? !/<(?:iframe|noscript)\b/i.test(content) : !content.includes('data-slax-frame-html')) return
  const { document } = parseHTML(content)
  const body = document.querySelector('body')
  if (!body) return

  const frames = [...body.querySelectorAll('iframe')].filter(frame => !frame.parentElement?.closest('iframe'))
  const candidates = frames.filter(visibleFrame)
  const [frame] = candidates
  const markup = remote ? (frame?.getAttribute('srcdoc') ?? frame?.innerHTML) : frame?.getAttribute('data-slax-frame-html')
  // The provider can include every frame. Never score an incidental child's prose as the parent article.
  let parent
  if (remote && frames.some(node => node.firstChild || node.hasAttribute('srcdoc'))) {
    for (const node of frames) {
      node.replaceChildren()
      node.removeAttribute('srcdoc')
    }
    parent = { kind: 'parent', content: document.documentElement.outerHTML } as const
  }
  // A tracking iframe in a separate noscript can precede the actual viewer notice.
  const notice = [...body.querySelectorAll('noscript')].map(node => node.textContent?.trim()).find(text => text && /javascript|\bjs\b/i.test(text))
  body.querySelectorAll(`script,style,noscript,template,${hidden}`).forEach(node => node.remove())
  if (!frame && notice && !body.textContent?.trim() && !body.querySelector(media)) return { kind: 'notice', notice, document } as const
  if (candidates.length !== 1) return parent
  const src = frame.getAttribute('src')?.trim()
  if (!src || !URL.canParse(src, url) || frame.closest(`${nonArticle},dialog,[allowfullscreen]`)) return parent
  const source = new URL(src, url)
  if (/\b(player|video|login|sign[- ]?in|checkout|payment|captcha)\b/i.test(source.hostname + source.pathname)) return parent
  if (remote ? !frame.closest('main,article,[role="main"]') : markup === null) return parent
  if (!document.title.trim() || frame.getAttribute('title')?.trim() !== document.title.trim()) return parent

  for (const other of frames) if (other !== frame) other.remove()
  body.querySelectorAll(nonArticle).forEach(node => node.remove())
  if (body.textContent?.replace(document.title, '').trim() || body.querySelector(`p,${media}`)) return parent

  const shell = { kind: 'shell' } as const
  if (!markup?.trim()) return shell
  const child = parseHTML(/<html\b/i.test(markup) ? markup : `<html><body>${markup}</body></html>`).document
  if (child.querySelector('input[type="password"],input[autocomplete^="cc-"]')) return shell
  child.querySelectorAll(`iframe,nav,form,template,noscript,dialog,[role="toolbar"],${hidden}`).forEach(node => node.remove())
  const root = child.querySelector('article,main,[role="main"]') || child.querySelector('body')
  if (!root) return shell
  let base: URL
  try {
    publicTarget(source)
    const href = remote ? child.querySelector('base[href]')?.getAttribute('href') : frame.getAttribute('data-slax-frame-base')
    base = href ? publicTarget(new URL(href, source)) : source
  } catch {
    return shell
  }

  const div = document.createElement('div')
  div.innerHTML = sanitizeArticleBody(root.innerHTML, base.href).body
  const prose = div.cloneNode(true) as Element
  prose.querySelectorAll('a').forEach(node => node.remove())
  const paragraphs = [...prose.querySelectorAll('p')].map(p => p.textContent?.replace(/\s+/g, ' ').trim() || '')
  if (paragraphs.filter(text => text.length >= 20).length < 2 || paragraphs.join('').length < MIN_FRAME_PROSE) return shell

  frame.replaceWith(div)
  return { kind: 'article', content: document.documentElement.outerHTML } as const
}
