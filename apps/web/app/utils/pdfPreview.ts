import { bookmarkDisplayTitle } from '~/utils/string'

import type { PdfDescriptor } from '@slax-reader/contracts/pdf'

export interface PdfTitlePreview {
  type: 'pdf'
  title: string
}

/** The PDF hydration payload carries no document descriptor, notes, or AI output. */
export function pdfTitlePreview(detail: { type?: string; title: string; alias_title?: string; pdf?: PdfDescriptor; role?: string; title_translations?: import('@slax-reader/contracts/collections').PublicTranslations }, locale?: 'en' | 'zh'): PdfTitlePreview | undefined {
  if (detail.type !== 'pdf' && !detail.pdf) return undefined
  return { type: 'pdf', title: (locale && detail.role === 'visitor' && detail.title_translations?.[locale]) || bookmarkDisplayTitle(detail) }
}
