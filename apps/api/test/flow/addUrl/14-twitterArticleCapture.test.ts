import { afterEach, describe, expect, test, vi } from 'vitest'
import { CrawlService } from '@/domain/crawl'
import { SocialMediaApi } from '@/infra/external/socialMedia'
import type { TweetArticleInfo, TweetInfo } from '@/const/twitterapi/struct'
import { createMockBookmarkRepo, createMockBucketClient, createMockCtx, createMockMediaSnapshots } from '@test/helpers/mockFactory'
import { parseHTML } from 'linkedom'

// Node lacks Workers' MD5 extension; use the same real digest for capture signing.
vi.mock('@/utils/strings', async original => ({
  ...(await original<typeof import('@/utils/strings')>()),
  hashMD5: async (input: string) => (await import('node:crypto')).createHash('md5').update(input).digest('hex')
}))

const STATUS_URL = 'https://x.com/isnail/status/2100956349601624464'
const ARTICLE_URL = 'https://x.com/i/article/2100948109664866305'
const SHORT_URL = 'https://t.co/article123'
const BODY = '这是完整文章的正文，应该出现在阅读器和下游文本中，而不是只有推文导语。'
const ARTICLE_HTML = `<html><head><title>完整文章</title></head><body><article><h1>完整文章</h1><p>${BODY}</p></article></body></html>`

function authorPreview(body: string, coverTitle = 'Article title') {
  const threadLink = `<a href="${STATUS_URL}">View full thread</a>`
  return `<html><head><meta property="og:title" content="Writer (@writer)"><meta property="og:url" content="${STATUS_URL}">
    <meta property="og:description" content="Thread summary"></head><body><article><sub>${threadLink}</sub><h1>Writer (@writer)</h1>
    <img src="https://pbs.fxtwitter.com/media/cover.jpg" alt="${coverTitle}">${body}
    <hr><p>Thread summary</p><p>Reply</p><p>💬 1 👁 2</p><br>${threadLink}<hr><h2>About author</h2><img src="/avatar">
    <p>Provider biography</p>${threadLink}</article></body></html>`
}

function wire(text = `文章导语 ${SHORT_URL}`, expandedUrl: string | null = ARTICLE_URL) {
  const ctx = createMockCtx()
  const embed = vi.fn().mockImplementation(async () => new Response(ARTICLE_HTML))
  ctx.env.SlaxTwitterFxembed = { fetch: embed }
  const bucket = createMockBucketClient()
  const repo = createMockBookmarkRepo()
  const service = Object.assign(Object.create(CrawlService.prototype), {
    bucketClient: bucket.factory,
    bookmarkRepo: repo,
    snapshots: createMockMediaSnapshots(bucket.putIfKeyExists, repo.updateBookmark)
  }) as CrawlService
  const tweet = {
    id: '2100956349601624464',
    url: STATUS_URL,
    text,
    author: {
      name: '蜗牛',
      userName: 'isnail',
      profilePicture: '',
      url: 'https://x.com/isnail'
    },
    createdAt: '2026-06-03T00:00:00Z',
    quoted_tweet: null,
    entities:
      expandedUrl === null
        ? undefined
        : {
            urls: [
              {
                url: SHORT_URL,
                expanded_url: expandedUrl,
                display_url: expandedUrl,
                indices: []
              }
            ]
          }
  } as TweetInfo
  const article = {
    id: '2100948109664866305',
    author: tweet.author,
    title: '完整文章',
    preview_text: '预览',
    cover_media_img_url: '',
    contents: [{ type: 'unstyled', text: BODY }],
    createdAt: tweet.createdAt,
    replyCount: 0,
    likeCount: 0,
    quoteCount: 0,
    viewCount: 0
  } as TweetArticleInfo
  vi.spyOn(SocialMediaApi, 'fetchTwitter').mockResolvedValue([tweet])
  const api = vi.spyOn(SocialMediaApi, 'fetchTwitterArticle').mockResolvedValue(article)
  const resolve = vi.spyOn(service, 'resolveShortLink').mockResolvedValue(ARTICLE_URL)
  return {
    service,
    ctx,
    tweet,
    article,
    embed,
    api,
    resolve,
    repo,
    put: bucket.putIfKeyExists
  }
}

afterEach(() => vi.restoreAllMocks())

describe('X Article discovery', () => {
  test('reported status with prose and an expanded article entity uses fxembed with the original status URL', async () => {
    const { service, ctx, embed, api, resolve } = wire()
    const result = await service.fetchTwitterData(ctx, STATUS_URL)

    expect(result).toMatchObject({
      kind: 'article',
      sourceUrl: STATUS_URL,
      viaFxEmbedHtml: expect.stringContaining(BODY),
      fallbackTweetInfo: null
    })
    expect(embed).toHaveBeenCalledWith('https://slaxfxembed.workers.dev/twitter/isnail/status/2100956349601624464', expect.anything())
    expect(api).not.toHaveBeenCalled()
    expect(resolve).not.toHaveBeenCalled()
    expect(JSON.parse(JSON.stringify(result))).toEqual(result)
  })

  test.each([ARTICLE_URL, 'https://twitter.com/i/article/2100948109664866305', 'https://x.com/isnail/article/2100956349601624464'])(
    'discovers prose plus a direct URL: %s',
    async link => {
      const { service, ctx, resolve } = wire(`文章导语 ${link}`, null)
      expect((await service.fetchTwitterData(ctx, STATUS_URL)).kind).toBe('article')
      expect(resolve).not.toHaveBeenCalled()
    }
  )

  test.each([`文章导语 ${SHORT_URL}`, SHORT_URL])('resolves an unresolved short link: %s', async text => {
    const { service, ctx, resolve, embed, api } = wire(text, null)
    expect((await service.fetchTwitterData(ctx, STATUS_URL)).kind).toBe('article')
    expect(resolve).toHaveBeenCalledExactlyOnceWith(ctx, SHORT_URL)
    expect(embed).toHaveBeenCalledOnce()
    expect(api).not.toHaveBeenCalled()
  })

  test('uses a raw entity when text and expanded destination are absent', async () => {
    const { service, ctx, tweet } = wire('文章导语', null)
    tweet.entities = {
      urls: [{ url: ARTICLE_URL, expanded_url: '', display_url: '', indices: [] }]
    }
    expect((await service.fetchTwitterData(ctx, STATUS_URL)).kind).toBe('article')
  })

  test.each([
    'https://example.com/article/123',
    'https://x.com.evil.test/i/article/123',
    'https://evilx.com/i/article/123',
    'https://example.com/?url=https://x.com/i/article/123',
    'https://x.com/i/article/123not-an-id',
    'https://x.com/u/status/123'
  ])('ordinary or misleading expanded URL stays a tweet: %s', async link => {
    const { service, ctx, tweet, embed, api, resolve } = wire(`分享 ${SHORT_URL}`, link)
    expect(await service.fetchTwitterData(ctx, STATUS_URL)).toEqual({
      kind: 'tweet',
      tweetInfo: tweet,
      quoteTweetHtml: ''
    })
    expect(embed).not.toHaveBeenCalled()
    expect(api).not.toHaveBeenCalled()
    expect(resolve).not.toHaveBeenCalled()
  })

  test('deduplicates unresolved links and bounds resolution attempts', async () => {
    const links = Array.from({ length: 8 }, (_, i) => `https://t.co/link${i}`)
    const { service, ctx, tweet, resolve, embed } = wire(`导语 ${links.join(' ')} ${links.join(' ')}`, null)
    resolve.mockResolvedValue('https://example.com/article/123')
    tweet.entities = {
      urls: [{ url: links[0], expanded_url: '', display_url: '', indices: [] }]
    }
    expect((await service.fetchTwitterData(ctx, STATUS_URL)).kind).toBe('tweet')
    expect(resolve).toHaveBeenCalledTimes(5)
    expect(new Set(resolve.mock.calls.map(call => call[1])).size).toBe(5)
    expect(embed).not.toHaveBeenCalled()
  })

  test('a failed short link does not prevent discovery of a subsequent article', async () => {
    const { service, ctx, resolve } = wire(`导语 https://t.co/broken ${SHORT_URL}`, null)
    resolve.mockRejectedValueOnce(new Error('timeout'))
    expect((await service.fetchTwitterData(ctx, STATUS_URL)).kind).toBe('article')
  })
})

describe('X Article provider fallback', () => {
  test.each([
    { width: '1500', height: '600', attrs: '', expected: ['1500', '600'] },
    { width: '0', height: '600', attrs: '', expected: [null, null] },
    { width: 'invalid', height: '600', attrs: '', expected: [null, null] },
    { width: '1500', height: '', attrs: '', expected: [null, null] },
    { width: '1500', height: '600', attrs: 'width="320" height="128"', expected: ['320', '128'] },
    { width: '1500', height: '600', attrs: 'width="320"', expected: ['320', null] }
  ])('preserves only known unsized cover dimensions: %o', async ({ width, height, attrs, expected }) => {
    const { service, ctx, embed, put } = wire()
    const cover = 'https://pbs.twimg.com/media/cover.jpg'
    embed.mockResolvedValue(
      new Response(
        `<html><head><meta property="og:image" content="${cover}"><meta property="og:image:width" content="${width}"><meta property="og:image:height" content="${height}"></head><body><article><p id="body">${BODY}</p><img id="cover" src="${cover}" ${attrs}><img id="other" src="https://pbs.twimg.com/media/other.jpg"></article></body></html>`
      )
    )
    const fetched = await service.fetchTwitterData(ctx, STATUS_URL)
    await service.parseAndSaveTwitter(ctx, fetched, 42, 'article-test')
    const html = put.mock.calls.find(([key]) => key.endsWith('/body.html'))![1]
    const { document } = parseHTML(html as string)
    const image = document.querySelector('#cover')!
    expect([image.getAttribute('width'), image.getAttribute('height')]).toEqual(expected)
    expect(image.getAttribute('src')).toContain('/static/image?')
    expect(document.querySelector('#other')!.hasAttribute('width')).toBe(false)
    expect(document.querySelector('#other')!.hasAttribute('height')).toBe(false)
    expect(document.querySelector('#body')!.textContent).toBe(BODY)
  })

  test.each([
    { leading: '  Full   X Article ', later: 'Conclusion', headings: ['Writer (@writer)', 'Conclusion'] },
    { leading: 'Opening section', later: 'Full X Article', headings: ['Opening section', 'Writer (@writer)', 'Full X Article'] }
  ])('omits only a matching lead title from the current FxEmbed format: $leading', async ({ leading, later, headings }) => {
    const { service, ctx, embed, api, put, repo } = wire()
    embed.mockResolvedValue(
      new Response(`<html><head><meta property="og:title" content="Full X Article"></head><body><article>
        <h1>${leading}</h1><h2>Writer (@writer)</h2><img src="https://pbs.twimg.com/media/cover.jpg" alt="Cover">
        <p>${BODY}</p><h2>${later}</h2><p>End of the authored article.</p>
      </article></body></html>`)
    )
    const result = await service.fetchAndSaveTwitter(ctx, STATUS_URL, 42, 'article-test')
    const { document } = parseHTML(put.mock.calls.find(([key]) => key.endsWith('/body.html'))![1] as string)

    expect(result.title).toBe('Full X Article')
    expect([...document.querySelectorAll('h1,h2,h3')].map(heading => heading.textContent)).toEqual(headings)
    expect(document.querySelector('img')?.getAttribute('alt')).toBe('Cover')
    expect(result.textContent).toContain(BODY)
    expect(result.textContent).toContain('End of the authored article.')
    expect(repo.updateBookmark).toHaveBeenCalledWith(42, expect.objectContaining({ title: 'Full X Article', status: 'success' }))
    expect(repo.updateBookmark.mock.calls[0][1]).not.toHaveProperty('target_url')
    expect(api).not.toHaveBeenCalled()
  })

  test('falls back when the FxEmbed article contains only its title', async () => {
    const { service, ctx, embed, api, article } = wire()
    embed.mockResolvedValue(
      new Response('<html><head><meta property="og:title" content="Full X Article"></head><body><article><h1>Full X Article</h1></article></body></html>')
    )

    expect(await service.fetchTwitterData(ctx, STATUS_URL)).toMatchObject({ fallbackTweetInfo: article, viaFxEmbedHtml: null })
    expect(api).toHaveBeenCalledExactlyOnceWith(ctx.env, '2100956349601624464')
  })

  test('saves the article title and authored HTML while omitting the matched provider card and thread', async () => {
    const { service, ctx, embed, api, put, repo } = wire()
    embed.mockResolvedValue(new Response(authorPreview(`<p>${BODY}</p><hr><h2>About author</h2><p><b>Authored note</b></p>`)))
    const result = await service.fetchAndSaveTwitter(ctx, STATUS_URL, 42, 'article-test')
    const { document } = parseHTML(put.mock.calls.find(([key]) => key.endsWith('/body.html'))![1] as string)
    expect(result.title).toBe('Article title')
    expect(repo.updateBookmark).toHaveBeenCalledWith(42, expect.objectContaining({ title: 'Article title' }))
    expect(result.textContent).toContain('Article title')
    expect([...document.querySelectorAll('h1,h2,h3')].filter(h => h.textContent === 'About author')).toHaveLength(1)
    expect(document.querySelector('b')?.textContent).toBe('Authored note')
    expect(document.querySelectorAll('img')).toHaveLength(1)
    expect(result.textContent).toContain(BODY)
    expect(result.textContent).not.toMatch(/Thread summary|Provider biography|View full thread|💬/)
    expect(api).not.toHaveBeenCalled()
  })

  test.each(['structured title', 'unavailable', 'internal URL'])('preserves the authored embed when its cover lacks a title: %s', async mode => {
    const { service, ctx, embed, api, article, put } = wire()
    embed.mockResolvedValue(new Response(authorPreview(`<p><b>${BODY}</b></p>`, '')))
    if (mode === 'unavailable') api.mockRejectedValue(new Error('unavailable'))
    else api.mockResolvedValue({ ...article, title: 'Recovered title', contents: [] })
    const url = mode === 'internal URL' ? ARTICLE_URL : STATUS_URL
    const result = await service.fetchAndSaveTwitter(ctx, url, 42, 'article-test')
    const html = put.mock.calls.find(([key]) => key.endsWith('/body.html'))![1] as string
    const { document } = parseHTML(html)
    expect(document.querySelector('b')?.textContent).toBe(BODY)
    expect(result.title).toBe(mode === 'structured title' ? 'Recovered title' : 'X Article')
    expect(result.textContent).toContain(result.title)
    expect(result.textContent).not.toContain('About author')
    expect(api).toHaveBeenCalledTimes(mode === 'internal URL' ? 0 : 1)
  })

  test('a provider profile and cover without authored content cannot qualify as a complete article', async () => {
    const { service, ctx, embed, api, article } = wire()
    embed.mockResolvedValue(new Response(authorPreview('<script>preview()</script>')))
    expect(await service.fetchTwitterData(ctx, STATUS_URL)).toMatchObject({ fallbackTweetInfo: article, viaFxEmbedHtml: null })
    expect(api).toHaveBeenCalledExactlyOnceWith(ctx.env, '2100956349601624464')
  })

  test('an explicit author/article link uses its own status ID while preserving the saved source', async () => {
    const { service, ctx, embed, api } = wire('推荐另一篇文章', 'https://x.com/other/article/99999')
    embed.mockRejectedValue(new Error('fxembed unavailable'))
    expect(await service.fetchTwitterData(ctx, STATUS_URL)).toMatchObject({
      kind: 'article',
      sourceUrl: STATUS_URL
    })
    expect(embed).toHaveBeenCalledWith('https://slaxfxembed.workers.dev/twitter/other/article/99999', expect.anything())
    expect(api).toHaveBeenCalledExactlyOnceWith(ctx.env, '99999')
  })

  test('a non-HTTP short-link destination is not an article', async () => {
    const { service, ctx, resolve, embed, api } = wire(`导语 ${SHORT_URL}`, null)
    resolve.mockResolvedValue('ftp://x.com/i/article/123')
    expect((await service.fetchTwitterData(ctx, STATUS_URL)).kind).toBe('tweet')
    expect(embed).not.toHaveBeenCalled()
    expect(api).not.toHaveBeenCalled()
  })

  test('a video article with a source element is usable', async () => {
    const { service, ctx, embed, api } = wire()
    embed.mockResolvedValue(new Response('<html><body><article><video><source src="https://video.twimg.com/body.mp4"></video></article></body></html>'))
    expect(await service.fetchTwitterData(ctx, STATUS_URL)).toMatchObject({
      kind: 'article',
      viaFxEmbedHtml: expect.stringContaining('body.mp4')
    })
    expect(api).not.toHaveBeenCalled()
  })

  test('article failure retains quote rendering and tweet media', async () => {
    const { service, ctx, tweet, embed, api, put } = wire()
    tweet.quoted_tweet = {
      url: 'https://x.com/quoted/status/555'
    } as TweetInfo
    tweet.extendedEntities = {
      media: [
        {
          type: 'photo',
          media_url_https: 'https://pbs.twimg.com/original.jpg'
        }
      ]
    } as TweetInfo['extendedEntities']
    embed
      .mockRejectedValueOnce(new Error('fxembed unavailable'))
      .mockResolvedValueOnce(new Response('<html><head><meta property="og:description" content="quoted content"></head><body></body></html>'))
    api.mockRejectedValue(new Error('API unavailable'))
    const result = await service.fetchAndSaveTwitter(ctx, STATUS_URL, 42, 'article-test')
    expect(result.textContent).toBe(tweet.text)
    expect(put).toHaveBeenCalledWith('snapshots/article-test/test/body.html', expect.stringContaining('quoted content'))
    expect(put).toHaveBeenCalledWith('snapshots/article-test/test/body.html', expect.stringContaining('original.jpg'))
  })

  test.each([
    '<html><head><meta property="og:description" content="预览"></head><body>预览</body></html>',
    '<html><body><article>  </article></body></html>',
    '<html><body><article><img src=""></article></body></html>',
    '<html><body><article><script>window.__PREVIEW__ = true</script><style>.preview { display: none }</style></article></body></html>'
  ])('HTTP 200 without usable article content falls back using the status ID', async html => {
    const { service, ctx, embed, api, article } = wire()
    embed.mockResolvedValue(new Response(html))
    const result = await service.fetchTwitterData(ctx, STATUS_URL)
    expect(result).toEqual({
      kind: 'article',
      sourceUrl: STATUS_URL,
      viaFxEmbedHtml: null,
      fallbackTweetInfo: article
    })
    expect(api).toHaveBeenCalledExactlyOnceWith(ctx.env, '2100956349601624464')
    expect(embed.mock.invocationCallOrder[0]).toBeLessThan(api.mock.invocationCallOrder[0])
  })

  test('an embed transport failure falls back to the article API', async () => {
    const { service, ctx, embed, api } = wire()
    embed.mockRejectedValue(new Error('fxembed unavailable'))
    expect(await service.fetchTwitterData(ctx, STATUS_URL)).toMatchObject({
      kind: 'article',
      viaFxEmbedHtml: null
    })
    expect(api).toHaveBeenCalledExactlyOnceWith(ctx.env, '2100956349601624464')
  })

  test('media-only article content is usable', async () => {
    const { service, ctx, embed, api } = wire()
    embed.mockResolvedValue(new Response('<html><body><article><img src="https://pbs.twimg.com/body.jpg"></article></body></html>'))
    expect(await service.fetchTwitterData(ctx, STATUS_URL)).toMatchObject({
      kind: 'article',
      viaFxEmbedHtml: expect.stringContaining('body.jpg')
    })
    expect(api).not.toHaveBeenCalled()
  })

  test.each([undefined, { contents: [] }, { contents: [{ type: 'unstyled', text: ' ' }] }, { contents: [{ type: 'image', url: '' }] }])(
    'empty API content preserves the tweet',
    async response => {
      const { service, ctx, embed, api, tweet } = wire()
      embed.mockRejectedValue(new Error('fxembed unavailable'))
      api.mockResolvedValue(response as TweetArticleInfo)
      expect(await service.fetchTwitterData(ctx, STATUS_URL)).toEqual({
        kind: 'tweet',
        tweetInfo: tweet,
        quoteTweetHtml: ''
      })
      expect(api).toHaveBeenCalledOnce()
    }
  )

  test('both providers failing still saves the original tweet', async () => {
    const { service, ctx, embed, api, tweet, put, repo } = wire()
    embed.mockRejectedValue(new Error('fxembed unavailable'))
    api.mockRejectedValue(new Error('API unavailable'))
    const result = await service.fetchAndSaveTwitter(ctx, STATUS_URL, 42, 'article-test')
    expect(result.textContent).toBe(tweet.text)
    expect(put).toHaveBeenCalledWith('snapshots/article-test/test/body.txt', tweet.text)
    expect(repo.updateBookmark).toHaveBeenCalledWith(42, expect.objectContaining({ status: 'success' }))
    expect(api).toHaveBeenCalledOnce()
  })

  test('empty initial tweet lookup uses the existing article providers with the original status', async () => {
    const { service, ctx, embed, api } = wire()
    vi.spyOn(SocialMediaApi, 'fetchTwitter').mockResolvedValue([])

    const result = await service.fetchTwitterData(ctx, STATUS_URL)

    expect(result).toMatchObject({ kind: 'article', sourceUrl: STATUS_URL })
    expect(embed).toHaveBeenCalledWith('https://slaxfxembed.workers.dev/twitter/isnail/status/2100956349601624464', expect.anything())
    expect(api).not.toHaveBeenCalled()
  })

  test('empty initial tweet lookup preserves the original failure when the embed is exhausted', async () => {
    const { service, ctx, embed, api } = wire()
    vi.spyOn(SocialMediaApi, 'fetchTwitter').mockResolvedValue([])
    embed.mockRejectedValue(new Error('fxembed unavailable'))

    await expect(service.fetchTwitterData(ctx, STATUS_URL)).rejects.toThrow('Failed to fetch tweet')
    expect(embed).toHaveBeenCalledOnce()
    expect(api).not.toHaveBeenCalled()
  })

  test('an initial provider error falls back to the embed once', async () => {
    const { service, ctx, embed, api } = wire()
    vi.spyOn(SocialMediaApi, 'fetchTwitter').mockRejectedValue(new Error('provider unavailable'))

    expect(await service.fetchTwitterData(ctx, STATUS_URL)).toMatchObject({ kind: 'article', sourceUrl: STATUS_URL, viaFxEmbedHtml: expect.stringContaining(BODY) })
    expect(embed).toHaveBeenCalledExactlyOnceWith('https://slaxfxembed.workers.dev/twitter/isnail/status/2100956349601624464', expect.anything())
    expect(api).not.toHaveBeenCalled()
  })

  test('an initial provider error with an unavailable embed keeps the provider error', async () => {
    const { service, ctx, embed, api } = wire()
    vi.spyOn(SocialMediaApi, 'fetchTwitter').mockRejectedValue(new Error('provider unavailable'))
    embed.mockRejectedValue(new Error('fxembed unavailable'))

    await expect(service.fetchTwitterData(ctx, STATUS_URL)).rejects.toThrow('provider unavailable')
    expect(embed).toHaveBeenCalledOnce()
    expect(api).not.toHaveBeenCalled()
  })

  test('an embed without an article body saves its metadata as an undated tweet', async () => {
    const { service, ctx, embed, put, repo } = wire()
    vi.spyOn(SocialMediaApi, 'fetchTwitter').mockRejectedValue(new Error('provider unavailable'))
    embed.mockImplementation(
      async () =>
        new Response(`<html><head><meta property="og:title" content="Writer (@writer)"><meta property="og:url" content="${STATUS_URL}">
          <meta property="og:description" content="Embedded post text"><meta property="og:image" content="https://pbs.twimg.com/media/photo.jpg">
          <link rel="apple-touch-icon" href="https://pbs.twimg.com/profile/avatar.jpg"></head><body></body></html>`)
    )

    const fetched = await service.fetchTwitterData(ctx, STATUS_URL)
    expect(fetched).toMatchObject({
      kind: 'tweet',
      quoteTweetHtml: '',
      tweetInfo: {
        id: '2100956349601624464',
        url: STATUS_URL,
        text: 'Embedded post text',
        createdAt: '',
        author: { name: 'Writer', userName: 'writer', profilePicture: 'https://pbs.twimg.com/profile/avatar.jpg' },
        extendedEntities: { media: [{ type: 'photo', media_url_https: 'https://pbs.twimg.com/media/photo.jpg' }] }
      }
    })
    expect(JSON.parse(JSON.stringify(fetched))).toEqual(fetched)

    const result = await service.parseAndSaveTwitter(ctx, fetched, 42, 'embed-tweet')
    expect(result).toMatchObject({ textContent: 'Embedded post text', byline: 'Writer', publishedTime: undefined })
    expect(put).toHaveBeenCalledWith('snapshots/embed-tweet/test/body.txt', 'Embedded post text')
    expect(repo.updateBookmark.mock.calls[0][1]).toMatchObject({ status: 'success', byline: 'Writer' })
    expect(repo.updateBookmark.mock.calls[0][1].published_at).toBeUndefined()
  })

  test('an embed with neither article body nor metadata keeps the provider error', async () => {
    const { service, ctx, embed } = wire()
    vi.spyOn(SocialMediaApi, 'fetchTwitter').mockRejectedValue(new Error('provider unavailable'))
    embed.mockImplementation(async () => new Response('<html><head><title>FxTwitter</title></head><body></body></html>'))

    await expect(service.fetchTwitterData(ctx, STATUS_URL)).rejects.toThrow('provider unavailable')
  })

  test('direct internal article URLs never send the internal ID to the status-ID API', async () => {
    const { service, ctx, embed, api } = wire()
    embed.mockRejectedValue(new Error('fxembed unavailable'))
    await expect(service.fetchTwitterData(ctx, ARTICLE_URL)).rejects.toThrow()
    expect(api).not.toHaveBeenCalled()
  })

  test('direct author/article URLs retain their status-ID API fallback', async () => {
    const { service, ctx, embed, api } = wire()
    embed.mockRejectedValue(new Error('fxembed unavailable'))
    expect((await service.fetchTwitterData(ctx, 'https://x.com/isnail/article/2100956349601624464')).kind).toBe('article')
    expect(api).toHaveBeenCalledExactlyOnceWith(ctx.env, '2100956349601624464')
  })

  test.each(['fxembed', 'api'])('%s content is saved as reader HTML and downstream text with the original source', async provider => {
    const { service, ctx, embed, put, repo } = wire()
    if (provider === 'api') embed.mockRejectedValue(new Error('fxembed unavailable'))
    const fetched = await service.fetchTwitterData(ctx, STATUS_URL)
    expect(fetched).toMatchObject({ kind: 'article', sourceUrl: STATUS_URL })
    const result = await service.parseAndSaveTwitter(ctx, fetched, 42, 'article-test')
    expect(result.textContent).toContain(BODY)
    expect(put).toHaveBeenCalledWith('snapshots/article-test/test/body.txt', expect.stringContaining(BODY))
    expect(put).toHaveBeenCalledWith('snapshots/article-test/test/body.html', expect.stringContaining(BODY))
    expect(repo.updateBookmark).toHaveBeenCalledWith(42, expect.objectContaining({ status: 'success', title: '完整文章' }))
    expect(repo.updateBookmark.mock.calls[0][1]).not.toHaveProperty('target_url')
  })
})
