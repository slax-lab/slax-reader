export interface FrameArticle {
  base: string
  html: string
}

const viewerChrome = 'header,footer,nav,aside,form,button,[role="button"],[role="toolbar"],[hidden],[inert],[aria-hidden="true"]'

export function isDocumentFrameUrl(pageUrl: string, frameUrl: string) {
  try {
    const page = new URL(pageUrl)
    const frame = new URL(frameUrl)
    if (/\b(player|video|login|sign[- ]?in|checkout|payment|captcha)\b/i.test(frame.hostname + frame.pathname)) return false
    return /^https?:$/.test(page.protocol) && page.protocol === frame.protocol && page.port === frame.port &&
      !frame.username && !frame.password && (page.hostname === frame.hostname || frame.hostname.endsWith(`.${page.hostname}`))
  } catch { return false }
}

// Also serialized by scripting.executeScript. Keep the entire read self-contained.
export function readFrameArticle(url: string, source = document): FrameArticle | null {
  const child = source.defaultView
  if (!child || child === child.top || child.parent !== child.top || child.parent.length !== 1 || child.parent[0] !== child || source.URL !== url) return null
  if (source.querySelector('input[type="password"],input[autocomplete^="cc-"]')) return null
  const base = new URL(source.baseURI)
  if (!/^https?:$/.test(base.protocol) || base.username || base.password) return null

  const root = source.querySelector('article') || source.querySelector('main') || source.body
  const excluded = 'script,style,noscript,template,iframe,object,embed,svg,math,canvas,video,audio,form,nav,aside,dialog,button,input,select,textarea,[hidden],[inert],[aria-hidden="true"],[contenteditable]:not([contenteditable="false"]),[role="button"],[role="toolbar"],[role="textbox"]'
  if (!root || root.closest(excluded)) return null

  // Build inert markup rather than returning raw frame HTML, control values or page metadata.
  const copy = source.implementation.createHTMLDocument()
  const articleTags = /^(body|main|article|section|div|span|p|h[1-6]|br|hr|blockquote|pre|code|em|strong|i|b|u|s|sub|sup|small|mark|time|ul|ol|li|dl|dt|dd|table|thead|tbody|tfoot|tr|td|th|figure|figcaption|picture|img|a)$/
  function imageSource(image: Element): string | null {
    const srcsets = [image.getAttribute('srcset'), image.getAttribute('data-srcset'), image.closest('picture')?.querySelector('source[srcset]')?.getAttribute('srcset')]
    const candidates = [
      image.getAttribute('data-original-src'),
      image.getAttribute('data-src'),
      image.getAttribute('data-original'),
      image.getAttribute('data-lazy-src'),
      image.getAttribute('src'),
      (image as HTMLImageElement).currentSrc,
      ...srcsets.map(srcset => srcset?.split(',')[0]?.trim().split(/\s+/)[0])
    ]
    for (const value of candidates) {
      if (!value) continue
      try {
        const target = new URL(value, base)
        if (/^https?:$/.test(target.protocol) && !target.username && !target.password) return value
      } catch { /* Leave malformed resources out of the copy. */ }
    }
    return null
  }
  function append(element: Element, parent: Element) {
    const tag = element.localName
    if (element.matches(excluded) || !element.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return
    if (!articleTags.test(tag)) {
      for (const child of element.childNodes) {
        if (child.nodeType === Node.TEXT_NODE) parent.append(child.textContent || '')
        else if (child.nodeType === Node.ELEMENT_NODE) append(child as Element, parent)
      }
      return
    }
    const node = copy.createElement(tag === 'body' ? 'div' : tag)
    if (tag === 'img') {
      const source = imageSource(element)
      if (source) node.setAttribute('src', source)
      if (element.hasAttribute('alt')) node.setAttribute('alt', element.getAttribute('alt')!)
    } else if (tag === 'a') {
      const attr = 'href'
      const value = element.getAttribute(attr)
      if (value) {
        try {
          const target = new URL(value, base)
          if (/^https?:$/.test(target.protocol) && !target.username && !target.password) node.setAttribute(attr, value)
        } catch { /* Leave malformed resources out of the copy. */ }
      }
    }
    parent.append(node)
    for (const child of element.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) node.append(child.textContent || '')
      else if (child.nodeType === Node.ELEMENT_NODE) append(child as Element, node)
    }
  }
  append(root, copy.body)
  const html = copy.body.innerHTML
  copy.querySelectorAll('a').forEach(link => link.remove())
  const prose = Array.from(copy.querySelectorAll('p'), p => p.textContent.replace(/\s+/g, ' ').trim())
  if (prose.filter(text => text.length >= 20).length < 2 || prose.join('').length < 120) return null
  return { base: base.href, html }
}

function dominantFrame() {
  if (window !== window.top || window.length !== 1) return
  const frames = document.querySelectorAll('iframe')
  const frame = frames[0]
  if (frames.length !== 1 || frame.contentWindow !== window[0] || frame.hasAttribute('srcdoc') || !frame.src) return
  if (!frame.title.trim() || frame.title.trim() !== document.title.trim() || !isDocumentFrameUrl(location.href, frame.src)) return
  if (frame.closest(`${viewerChrome},dialog,[allowfullscreen]`)) return
  if (!frame.checkVisibility?.({ checkOpacity: true, checkVisibilityCSS: true })) return
  const rect = frame.getBoundingClientRect()
  const width = Math.min(innerWidth, rect.right) - Math.max(0, rect.left)
  const height = Math.min(innerHeight, rect.bottom) - Math.max(0, rect.top)
  if (width * height <= innerWidth * innerHeight / 2 || document.elementFromPoint(innerWidth / 2, innerHeight / 2) !== frame) return
  return frame
}

export async function captureArticleFrame(clone: Document) {
  const frame = dominantFrame()
  if (!frame || !clone.body) return
  const shell = clone.body.cloneNode(true) as HTMLElement
  shell.querySelectorAll(`script,style,noscript,template,iframe,${viewerChrome}`).forEach(node => node.remove())
  const hasParentImage = Array.from(shell.querySelectorAll('img')).some(image => {
    const isPixel = ['width', 'height'].some(attr => {
      const size = image.getAttribute(attr)
      return size !== null && /^\d+$/.test(size) && Number(size) <= 2
    })
    return !isPixel
  })
  if (hasParentImage || shell.querySelector('p,picture,figure,video,audio,object,embed,canvas') || shell.textContent.replace(document.title, '').trim()) return

  const copy = clone.querySelector('iframe')
  if (!copy) return
  const url = frame.src
  const title = frame.title.trim()
  const pageUrl = location.href
  copy.src = url
  // An identified but inaccessible viewer must not turn into a remote fetch or an empty success.
  copy.dataset.slaxFrameBase = url
  copy.dataset.slaxFrameHtml = ''
  const article: FrameArticle | null = new URL(url).origin === location.origin
    ? frame.contentDocument && readFrameArticle(url, frame.contentDocument)
    : await browser.runtime.sendMessage({ target: 'slax-background', method: 'capture-article-frame', pageUrl, url, title })
  if (!article || location.href !== pageUrl || frame.src !== url || frame.title.trim() !== title || dominantFrame() !== frame) return
  copy.dataset.slaxFrameBase = article.base
  copy.dataset.slaxFrameHtml = article.html
}
