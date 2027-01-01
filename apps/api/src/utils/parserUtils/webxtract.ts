import { sanitizeArticleBody } from '../articleBody'

export class WebxtractParseError extends Error {}

export async function webxtractParse(url: URL, document: Document) {
  const { extract } = await import('webxtract')
  const result = await extract(document.toString(), { url: url.href, formats: ['html', 'text'] }).catch(() => {
    throw new WebxtractParseError('Webxtract extraction failed')
  })
  const { body, text, hasMedia } = sanitizeArticleBody(result.html, url.href)
  if (!text && !hasMedia) throw new WebxtractParseError('Webxtract returned an empty body')

  return {
    content: `<article>${body}</article>`,
    textContent: text,
    length: text.length,
    byline: result.author,
    publishedTime: result.publishedAt,
    excerpt: result.description,
    siteName: result.site,
    lang: result.language
  }
}
