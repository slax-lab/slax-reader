import { describe, expect, test } from 'vitest'
import { parseHTML } from 'linkedom'
import { titleParserHandle } from '@/utils/parserUtils'
import { ContentParser } from '@/utils/parser'

// Head values are copied from the live pages on 2026-12-17.
const head = (opts: { title: string; ogTitle?: string; siteName?: string }) =>
  [
    `<title>${opts.title}</title>`,
    opts.siteName === undefined ? '' : `<meta property="og:site_name" content="${opts.siteName}">`,
    opts.ogTitle === undefined ? '' : `<meta property="og:title" content="${opts.ogTitle}">`
  ].join('')

const titleOf = (headHtml: string, url = 'https://example.com/a') => {
  const { document } = parseHTML(`<html><head>${headHtml}</head><body></body></html>`)
  return titleParserHandle(new URL(url), document, '', document.title)
}

// ReadFriends renders the article title into document.title and keeps a site-wide og:title.
const readFriendsHead = (title: string) => head({ title, ogTitle: 'ReadFriends — 值得长期跟踪的英文专栏', siteName: 'ReadFriends' })

describe('titleParserHandle', () => {
  test('skips a site-level og:title and uses the rendered document title without the site suffix', () => {
    expect(titleOf(readFriendsHead('Who Killed the AI Trade? · ReadFriends'))).toBe('Who Killed the AI Trade?')
  })

  test('skips an og:title that equals the site name', () => {
    expect(titleOf(head({ title: 'Real Article | Example', ogTitle: 'Example', siteName: 'Example' }))).toBe('Real Article')
  })

  test('keeps the site name when the document title is only the site name', () => {
    expect(titleOf(readFriendsHead('ReadFriends'))).toBe('ReadFriends')
  })

  test.each([
    ['GitHub', 'GitHub - microsoft/vscode: Visual Studio Code · GitHub', 'GitHub - microsoft/vscode: Visual Studio Code', 'GitHub - microsoft/vscode: Visual Studio Code'],
    [
      'TechCrunch',
      'Google launches Titanium, its first dedicated frontier cyber model | TechCrunch',
      'Google launches Titanium, its first dedicated frontier cyber model | TechCrunch',
      'Google launches Titanium, its first dedicated frontier cyber model | TechCrunch'
    ],
    ['V2EX', '我又没抢到 DMIT 服务器，写了个小工具 - V2EX', '我又没抢到 DMIT 服务器，写了个小工具 - V2EX', '我又没抢到 DMIT 服务器，写了个小工具 - V2EX'],
    ['Vercel', 'Blog - Vercel', 'Blog - Vercel', 'Blog - Vercel']
  ])('keeps the current title for %s', (siteName, title, ogTitle, expected) => {
    expect(titleOf(head({ title, ogTitle, siteName }))).toBe(expected)
  })

  test('keeps og:title when the page has no og:site_name', () => {
    expect(titleOf(head({ title: 'Document Title', ogTitle: 'ReadFriends — 值得长期跟踪的英文专栏' }))).toBe('ReadFriends — 值得长期跟踪的英文专栏')
  })

  test('returns the parsed article title for a client-captured ReadFriends page', async () => {
    const html = `<html><head>${readFriendsHead('Who Killed the AI Trade? · ReadFriends')}</head><body><main><article><h1>Who Killed the AI Trade?</h1>${'<p>AI is complicated. It is also kind of simple. One question matters more than all the others put together: who is paying?</p>'.repeat(20)}</article></main></body></html>`
    const res = await ContentParser.parse({ url: new URL('https://readfriends.com/watching/art_bc2d8f119b6a40d05f'), content: html, title: '' })
    expect(res.title).toBe('Who Killed the AI Trade?')
  })
})
