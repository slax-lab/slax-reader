import { pdfMetadataAuthor, pdfMetadataTitle } from '@slax-reader/contracts/pdf'
import { pdfFirstPageTitle, reliablePdfTitle } from './pdfTitle'

export { hasPdfSignature, readPdfBody } from './pdfBody'

export class PdfSaveInProgressError extends Error {
  constructor() {
    super('PDF save is already in progress; retry shortly')
  }
}

export const pdfFilename = (name: string): string =>
  name
    .replace(/[\u0000-\u001f\u007f/\\]/g, '')
    .trim()
    .slice(0, 200) || 'document.pdf'
export async function pdfHash(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes as Uint8Array<ArrayBuffer>)
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('')
}

type PdfMetadata = { title?: string; author?: string }
function documentMetadata(value: { metadata?: { get(name: string): unknown } | null; info: unknown }, filename?: string): PdfMetadata {
  const info = value.info as { Title?: unknown; Author?: unknown } | undefined
  return {
    title: filename ? reliablePdfTitle(value.metadata?.get('dc:title'), info?.Title, filename) : pdfMetadataTitle(value.metadata?.get('dc:title'), info?.Title),
    author: pdfMetadataAuthor(value.metadata?.get('dc:creator'), info?.Author)
  }
}

/** Resolve metadata/title before acknowledgement, leaving remaining text to the workflow. */
export async function extractPdfMetadata(bytes: Uint8Array, filename?: string): Promise<PdfMetadata> {
  let timer: ReturnType<typeof setTimeout> | undefined
  let cleanup = async () => {}
  try {
    const { getResolvedPDFJS } = await import('unpdf')
    const { getDocument } = await getResolvedPDFJS()
    const options = { data: bytes, isEvalSupported: false, useSystemFonts: false, verbosity: 0 }
    const task = getDocument(options)
    cleanup = () => task.destroy().catch(() => {})
    return await Promise.race([
      task.promise.then(async pdf => {
        const value = await pdf.getMetadata().catch(() => undefined)
        const metadata: PdfMetadata = value ? documentMetadata(value, filename) : {}
        if (!metadata.title) {
          try {
            const page = await pdf.getPage(1)
            try {
              metadata.title = pdfFirstPageTitle((await page.getTextContent()).items, page.getViewport({ scale: 1 }), !!filename)
            } finally {
              page.cleanup()
            }
          } catch {}
        }
        return metadata
      }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('PDF metadata timed out')), 10_000)
      })
    ])
  } catch {
    return {}
  } finally {
    clearTimeout(timer)
    await cleanup()
  }
}

/** Extract one page at a time. PDF.js consumes/detaches the input buffer. */
export async function extractPdfText(
  bytes: Uint8Array,
  filename?: string
): Promise<{ page_sizes?: [number, number, number][]; text: string; pages: number; status: 'ready' | 'empty' | 'failed'; title?: string; author?: string }> {
  const { getDocumentProxy } = await import('unpdf')
  let pdf: Awaited<ReturnType<typeof getDocumentProxy>> | undefined
  let title: string | undefined
  let author: string | undefined
  try {
    const options = { isEvalSupported: false, useSystemFonts: false }
    pdf = await getDocumentProxy(bytes, options)
    const metadata = await pdf.getMetadata().catch(() => undefined)
    const documentInfo = metadata ? documentMetadata(metadata, filename) : {}
    title = documentInfo.title
    author = documentInfo.author
    if (pdf.numPages > 5000) throw new Error('PDF text extraction page limit exceeded')
    const pageSizes: [number, number, number][] = []
    const texts: string[] = []
    let length = 0
    let hasText = false
    for (let number = 1; number <= pdf.numPages; number++) {
      const page = await pdf.getPage(number)
      const content = await page.getTextContent()
      const viewport = page.getViewport({ scale: 1 })
      if (number === 1 && !title) title = pdfFirstPageTitle(content.items, viewport, !!filename)
      if (filename) pageSizes.push([viewport.width, viewport.height, viewport.rotation])
      const text = content.items
        .map(item => ('str' in item ? item.str + (item.hasEOL ? '\n' : ' ') : ''))
        .join('')
        .trim()
      hasText ||= !!text
      length += text.length
      if (length > 2_000_000) throw new Error('PDF text extraction character limit exceeded')
      texts.push(`## Page ${number}\n\n${text}`)
      page.cleanup()
    }
    return { text: hasText ? texts.join('\n\n') : '', pages: pdf.numPages, status: hasText ? 'ready' : 'empty', title, author, ...(filename ? { page_sizes: pageSizes } : {}) }
  } catch (error) {
    console.warn('PDF text extraction unavailable:', error instanceof Error ? error.name : 'unknown')
    return { text: '', pages: pdf?.numPages ?? 0, status: 'failed', title, author }
  } finally {
    await pdf?.loadingTask.destroy().catch(() => {})
  }
}
