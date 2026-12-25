import { isWechatArticle, WECHAT_HEADER_IDS } from '~/utils/wechatHeader'

import { ArticleStyle, type DOMProcessor, type WebProcessorContext } from './types'

export class WechatHeaderProcessor implements DOMProcessor {
  readonly name = 'WechatHeaderProcessor'

  match(context: WebProcessorContext): boolean {
    return context.articleStyle !== ArticleStyle.PhotoSwipeTopic && isWechatArticle(context.url)
  }

  process(context: WebProcessorContext): void {
    const root = context.container.querySelector(':scope > .html-text') ?? context.container
    for (const id of WECHAT_HEADER_IDS) {
      const marker = root.querySelector(`span#${id}`)
      if (!marker) continue
      const paragraph = marker.closest('p')
      if (!paragraph || Array.from(paragraph.childNodes).some(node => node.nodeType === Node.TEXT_NODE && node.textContent?.trim())) return
      let current: Element = paragraph
      while (current !== root) {
        const parent = current.parentElement
        if (!parent || parent.firstElementChild !== current) return
        current = parent
      }
      paragraph.style.display = 'none'
      return
    }
  }
}
