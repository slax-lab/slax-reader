/**
 * Tweets and X Article text from TikHub's tweet detail endpoint, mapped into the existing tweet structures.
 * The fixture follows the response shape recorded from /api/v1/twitter/web/fetch_tweet_detail with synthetic values.
 */
import { afterEach, describe, expect, test, vi } from 'vitest'
import { SocialMediaApi } from '@/infra/external/socialMedia'
import { HtmlBuilder } from '@/utils/htmlBuilder'
import type { TikHubTweet } from '@/const/moreapi/twitter'

const env = {} as Env
const fetchTikHub = vi.spyOn(SocialMediaApi as any, 'fetchTikHub')
const ok = (data: unknown) => ({ code: 200, message: 'ok', data })
const LONG_TEXT = `${'长文推文正文。'.repeat(60)} https://t.co/link`

const tweet = (overrides: Partial<TikHubTweet> = {}): TikHubTweet => ({
  id: '1808168603721650364',
  text: LONG_TEXT,
  created_at: 'Tue Jul 02 15:59:23 +0000 2024',
  lang: 'zh',
  likes: 12,
  retweets: 3,
  replies: 4,
  quotes: 1,
  bookmarks: 2,
  views: '53722990',
  conversation_id: '1808168603721650364',
  author: { rest_id: '44196397', name: 'Writer', screen_name: 'writer', image: 'https://pbs.twimg.com/profile/avatar.jpg', sub_count: 99 },
  entities: {
    urls: [{ url: 'https://t.co/link', expanded_url: 'https://example.com/page', display_url: 'example.com/page', indices: [421, 438] }],
    media: [{ id_str: 'p1', indices: [438, 461] }]
  },
  media: {
    photo: [
      { id: 'p1', media_url_https: 'https://pbs.twimg.com/media/first.jpg' },
      { id: 'p2', media_url_https: 'https://pbs.twimg.com/media/second.jpg' }
    ],
    video: [
      {
        id: 'v1',
        media_url_https: 'https://pbs.twimg.com/poster.jpg',
        variants: [
          { content_type: 'application/x-mpegURL', url: 'https://video.twimg.com/playlist.m3u8' },
          { content_type: 'video/mp4', bitrate: 2176000, url: 'https://video.twimg.com/720.mp4' },
          { content_type: 'video/mp4', bitrate: 256000, url: 'https://video.twimg.com/180.mp4' }
        ]
      }
    ]
  },
  quoted: {
    tweet_id: '1808000000000000000',
    text: 'Quoted text',
    created_at: 'Mon Jul 01 10:00:00 +0000 2024',
    author: { name: 'Other', screen_name: 'other', avatar: 'https://pbs.twimg.com/profile/other.jpg' }
  },
  ...overrides
})

afterEach(() => fetchTikHub.mockReset())

describe('TikHub tweet detail', () => {
  test('requests the status by ID and maps text, author, counts, links, media and the quoted post', async () => {
    fetchTikHub.mockResolvedValue(ok(tweet()))
    const [info] = await SocialMediaApi.fetchTwitter(env, ['1808168603721650364'])

    expect(fetchTikHub).toHaveBeenCalledExactlyOnceWith(env, '/api/v1/twitter/web/fetch_tweet_detail', { searchParams: { tweet_id: '1808168603721650364' } })
    expect(info).toMatchObject({
      id: '1808168603721650364',
      url: 'https://x.com/writer/status/1808168603721650364',
      text: LONG_TEXT,
      createdAt: '2024-07-02T15:59:23.000Z',
      likeCount: 12,
      retweetCount: 3,
      replyCount: 4,
      quoteCount: 1,
      viewCount: 53722990,
      author: {
        name: 'Writer',
        userName: 'writer',
        profilePicture: 'https://pbs.twimg.com/profile/avatar.jpg',
        url: 'https://x.com/writer',
        followers: 99,
        description: '',
        location: ''
      },
      entities: { urls: [{ url: 'https://t.co/link', expanded_url: 'https://example.com/page', display_url: 'example.com/page', indices: [421, 438] }] },
      isQuote: true,
      quoted_tweet: {
        id: '1808000000000000000',
        url: 'https://x.com/other/status/1808000000000000000',
        text: 'Quoted text',
        author: { userName: 'other', profilePicture: 'https://pbs.twimg.com/profile/other.jpg' }
      }
    })
    expect(info.extendedEntities?.media.map(media => [media.type, media.media_url_https])).toEqual([
      ['photo', 'https://pbs.twimg.com/media/first.jpg'],
      ['photo', 'https://pbs.twimg.com/media/second.jpg'],
      ['video', 'https://pbs.twimg.com/poster.jpg']
    ])
    expect(info.extendedEntities?.media[2].video_info?.variants.map(variant => variant.url)).toEqual(['https://video.twimg.com/180.mp4', 'https://video.twimg.com/720.mp4'])
  })

  test('the built tweet shows every photo, the highest MP4, the full text and no undefined attributes', async () => {
    fetchTikHub.mockResolvedValue(ok(tweet()))
    const [info] = await SocialMediaApi.fetchTwitter(env, ['1808168603721650364'])
    const html = HtmlBuilder.buildTweet(info)

    expect(html).toContain('src="https://pbs.twimg.com/media/first.jpg"')
    expect(html).toContain('src="https://pbs.twimg.com/media/second.jpg"')
    expect(html).toContain('poster="https://pbs.twimg.com/poster.jpg" src="https://video.twimg.com/720.mp4"')
    expect(html).toContain('长文推文正文。'.repeat(60))
    expect(html).toContain('<a href="https://example.com/page" rel="noopener">example.com/page</a>')
    expect(html).not.toContain('undefined')
  })

  test('a tweet without media or links keeps empty entities and no media list', async () => {
    fetchTikHub.mockResolvedValue(ok(tweet({ text: 'Plain', entities: undefined, media: undefined, quoted: null })))
    const [info] = await SocialMediaApi.fetchTwitter(env, ['1'])
    expect(info).toMatchObject({ text: 'Plain', entities: { urls: [] }, quoted_tweet: null, isQuote: false })
    expect(info.extendedEntities).toBeUndefined()
  })

  test('a response without tweet data yields no tweet', async () => {
    fetchTikHub.mockResolvedValue(ok(null))
    await expect(SocialMediaApi.fetchTwitter(env, ['1'])).resolves.toEqual([])
  })

  test('a non-200 body code is a provider failure', async () => {
    fetchTikHub.mockResolvedValue({ code: 400, message: 'Request failed', data: null })
    await expect(SocialMediaApi.fetchTwitter(env, ['1'])).rejects.toThrow()
  })
})

describe('TikHub X Article text', () => {
  test('maps title, cover and non-blank paragraphs of the article', async () => {
    fetchTikHub.mockResolvedValue(
      ok(
        tweet({
          article: {
            title: 'Article title',
            preview_text: 'Preview',
            full_text: 'First paragraph.\n\n \n\nSecond paragraph.\n',
            cover_media: 'https://pbs.twimg.com/media/cover.jpg'
          }
        })
      )
    )
    const article = await SocialMediaApi.fetchTwitterArticle(env, '2100956349601624464')

    expect(fetchTikHub).toHaveBeenCalledExactlyOnceWith(env, '/api/v1/twitter/web/fetch_tweet_detail', { searchParams: { tweet_id: '2100956349601624464' } })
    expect(article).toMatchObject({
      title: 'Article title',
      preview_text: 'Preview',
      cover_media_img_url: 'https://pbs.twimg.com/media/cover.jpg',
      author: { name: 'Writer', userName: 'writer' },
      contents: [
        { type: 'unstyled', text: 'First paragraph.' },
        { type: 'unstyled', text: 'Second paragraph.' }
      ]
    })
  })

  test('a status without article data is an article failure', async () => {
    fetchTikHub.mockResolvedValue(ok(tweet({ article: null })))
    await expect(SocialMediaApi.fetchTwitterArticle(env, '1')).rejects.toThrow('Twitter article unavailable')
  })
})
