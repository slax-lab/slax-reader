import type { DefaultTreeAdapterTypes } from 'parse5'

type Element = DefaultTreeAdapterTypes.Element
type Fragment = DefaultTreeAdapterTypes.DocumentFragment

export const WECHAT_HEADER_IDS = ['meta_content_hide_info', 'profileBt', 'copyright_logo']

export function isWechatArticle(target: string | URL): boolean {
  if (!target) return false
  try {
    const url = typeof target === 'string' ? new URL(target) : target
    return (url.protocol === 'https:' || url.protocol === 'http:') && url.hostname === 'mp.weixin.qq.com'
  } catch {
    return false
  }
}

// Match the DOM processor in document order. A preferred marker anywhere in
// the article rules out a fallback, even if that preferred marker isn't leading.
export function findWechatHeader(fragment: Fragment): Element | undefined {
  let paragraph = fragment.childNodes.find(node => 'tagName' in node)
  while (paragraph && paragraph.tagName !== 'p') {
    paragraph = paragraph.childNodes.find(node => 'tagName' in node)
  }
  if (!paragraph || paragraph.childNodes.some(node => 'value' in node && node.value.trim())) return

  let rank = WECHAT_HEADER_IDS.length
  let marker: Element | undefined
  const stack: (Fragment | Element)[] = [fragment]
  while (stack.length && rank !== 0) {
    const node = stack.pop()!
    if ('tagName' in node && node.tagName === 'span') {
      const id = node.attrs.find(attr => attr.name === 'id')?.value
      const priority = id ? WECHAT_HEADER_IDS.indexOf(id) : -1
      if (priority !== -1 && priority < rank) {
        marker = node
        rank = priority
      }
    }
    for (let i = node.childNodes.length - 1; i >= 0; i--) {
      const child = node.childNodes[i]!
      if ('tagName' in child) stack.push(child)
    }
  }
  for (let node = marker?.parentNode; node && 'tagName' in node; node = node.parentNode) {
    if (node.tagName === 'p') return node === paragraph ? paragraph : undefined
  }
}
