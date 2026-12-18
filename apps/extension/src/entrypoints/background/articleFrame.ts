import { isDocumentFrameUrl, readFrameArticle } from '@/utils/articleFrame'

export async function captureCrossOriginArticle(sender: Browser.runtime.MessageSender, { pageUrl, url, title }: { pageUrl: string; url: string; title: string }) {
  const tabId = sender.tab?.id
  if (sender.id !== browser.runtime.id || sender.frameId !== 0 || !sender.documentId || tabId == null || !sender.url || sender.url !== pageUrl || sender.tab?.url !== pageUrl) return null
  if (typeof url !== 'string' || typeof title !== 'string' || !title.trim() || !isDocumentFrameUrl(pageUrl, url)) return null
  const origin = new URL(url).origin
  if (origin === new URL(pageUrl).origin || !(await browser.permissions.contains({ origins: [`${origin}/*`] }))) return null

  // Without webNavigation permission, discover only matching document IDs. Never read every frame body.
  const currentChild = async (documentId?: string) => {
    const frames = await browser.scripting.executeScript({
      target: documentId ? { tabId, documentIds: [sender.documentId!, documentId] } : { tabId, allFrames: true },
      world: 'ISOLATED',
      func: (page: string, child: string) => window === window.top
        ? location.href === page && window.length === 1
        : window.parent === window.top && window.parent.length === 1 && location.href === child,
      args: [pageUrl, url]
    })
    if (!frames.some(frame => frame.frameId === 0 && frame.documentId === sender.documentId && frame.result)) return
    const matches = frames.filter(frame => frame.frameId > 0 && frame.result)
    if (matches.length === 1) return matches[0].documentId
  }
  const documentId = await currentChild()
  if (!documentId) return null
  const [child] = await browser.scripting.executeScript({
    target: { tabId, documentIds: [documentId] }, world: 'ISOLATED', func: readFrameArticle, args: [url, title]
  })
  if (child?.documentId !== documentId || !child.result || await currentChild(documentId) !== documentId) return null
  return child.result
}
