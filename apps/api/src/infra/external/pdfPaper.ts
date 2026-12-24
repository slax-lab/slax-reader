import { DOMParser } from 'linkedom'
import { publicFetch } from '@/utils/publicFetch'
import { reliablePdfTitle } from '@/utils/pdfTitle'

const limits = { maxBytes: 128 * 1024, timeoutMs: 2000, maxRedirects: 0 }

/** Only send the paper identifier from a recognized public URL, never PDF contents. */
export async function publicPaperTitle(sourceUrl: string): Promise<string | undefined> {
  try {
    const url = new URL(sourceUrl)
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return
    const path = decodeURIComponent(url.pathname)
    if (url.hostname === 'arxiv.org' || url.hostname === 'www.arxiv.org') {
      const id = /^\/(?:pdf|abs)\/(\d{4}\.\d{4,5}(?:v\d+)?)(?:\.pdf)?$/i.exec(path)?.[1]
      if (!id) return
      const response = await publicFetch('https://export.arxiv.org/api/query?id_list=' + id, {}, limits)
      if (!response.ok) {
        await response.body?.cancel()
        return
      }
      const feed = new DOMParser().parseFromString(await response.text(), 'text/xml')
      const entry = feed.querySelector('entry')
      const key = entry
        ?.querySelector('id')
        ?.textContent?.trim()
        .match(/^https?:\/\/arxiv\.org\/abs\/(\d{4}\.\d{4,5}(?:v\d+)?)$/i)?.[1]
      if (key && (key === id || key.replace(/v\d+$/, '') === id)) return reliablePdfTitle(entry?.querySelector('title')?.textContent, undefined, '')
    }
    if (url.hostname === 'doi.org' || url.hostname === 'dx.doi.org') {
      const doi = /^\/(10\.\d{4,9}\/[-._;()/:a-z\d]{1,200})$/i.exec(path)?.[1]
      if (!doi) return
      const response = await publicFetch('https://api.crossref.org/works/' + encodeURIComponent(doi), {}, limits)
      if (!response.ok) {
        await response.body?.cancel()
        return
      }
      const { message } = (await response.json()) as { message?: { DOI?: string; title?: string[] } }
      if (message?.DOI?.toLowerCase() === doi.toLowerCase()) return reliablePdfTitle(message.title?.[0], undefined, '')
    }
  } catch {
    // An unavailable registry must never prevent saving the original PDF.
  }
}
