import { ReadabilityParseNoParserError } from '../../const/err'
import * as weixinProcess from './processWeixin'
import * as mediumProcess from './processMedium'
import * as bowtiedbullHandler from './processBowtiedbull'
import * as githubProcess from './processGithub'
import { Readability } from '@slax-lab/readability'
import { twitterArticleHandler } from './processTwitterArticle'
import { defuddleParse } from './defuddle'
import { youtubeHandler } from './processYoutube'

enum hostIndex {
  WEIXIN = 'mp.weixin.qq.com',
  BOWTIEDBULL = 'bowtiedbull.io',
  GITHUB = 'github.com'
}

enum siteIndex {
  MEDIUM = 'Medium'
}

const forumAndFeedPreHandler = (url: URL, document: Document) => {
  const host = url.hostname.replace(/^www\./, '')

  if (host === 'sherwood.news') {
    const article = document.querySelector('.primary-article-content')
    if ((article?.textContent || '').trim().length >= 200) document.body.innerHTML = article!.outerHTML
  }

  if (host === 'stackoverflow.com') {
    const question = document.querySelector('#question')
    const answer = document.querySelector('#answers .answer.accepted-answer') || document.querySelector('#answers .answer')
    if (question) document.body.innerHTML = question.outerHTML + (answer?.outerHTML || '')
    document.querySelectorAll('.comments, .js-comments-container, .post-menu, .js-post-menu, .js-voting-container').forEach(node => node.remove())
  }
}

function discardCacTools(url: URL, document: Document) {
  const paths = new Set(['/cms/pub/interact/jiucuo.htm', '/inc/date/My97DatePicker.htm'])
  for (const frame of document.querySelectorAll('iframe[src]')) {
    const source = frame.getAttribute('src') || ''
    if (!URL.canParse(source, url.href)) continue
    const target = new URL(source, url)
    if (target.origin === url.origin && paths.has(target.pathname)) frame.remove()
  }
}

const parserHostHandlers: Map<string, Function[]> = new Map([
  [hostIndex.WEIXIN, [weixinProcess.mpWeixinQQPreHandler]],
  [hostIndex.BOWTIEDBULL, [bowtiedbullHandler.bowtiedbullHandler]],
  [hostIndex.GITHUB, [githubProcess.githubPreHandler]],
  ['www.cac.gov.cn', [discardCacTools]],
  ['sherwood.news', [forumAndFeedPreHandler]],
  ['www.sherwood.news', [forumAndFeedPreHandler]],
  ['stackoverflow.com', [forumAndFeedPreHandler]],
  ['www.stackoverflow.com', [forumAndFeedPreHandler]]
])

const parserPreSiteHandlers: Map<string, Function[]> = new Map([[siteIndex.MEDIUM, [mediumProcess.mediumHandler]]])

const postProcessHandlers: Map<string, Function[]> = new Map([
  [hostIndex.WEIXIN, [weixinProcess.mpWeixinQQPostHandler]],
  ['youtube.com', [youtubeHandler]],
  ['www.youtube.com', [youtubeHandler]]
])

// 预处理hook
export const PreparserHandle = async (url: URL, content: Document) => {
  const parserHandlers: Function[] = []
  // host匹配器
  if (parserHostHandlers.has(url.host)) {
    parserHandlers.push(...parserHostHandlers.get(url.host)!)
  }
  // 特征匹配
  const siteName = content.querySelector('meta[property="og:site_name"]')?.getAttribute('content') || ''
  if (parserPreSiteHandlers.has(siteName)) {
    parserHandlers.push(...parserPreSiteHandlers.get(siteName)!)
  }

  for (const handler of parserHandlers) {
    await handler(url, content)
  }
  console.log(`PreparserHandle: ${parserHandlers.map(handler => handler.name).join(', ')}`)
}

// 后处理hook
export const postParserHandle = async (url: URL, content: Document) => {
  const handlers: Function[] = [postProcessUrl]
  // host匹配器
  if (postProcessHandlers.has(url.host)) {
    handlers.push(...postProcessHandlers.get(url.host)!)
  }

  if (/^http(s?):\/\/(x|twitter).com\/.*\/article\/.*'/.test(url.toString())) {
    handlers.push(twitterArticleHandler)
  }

  // execute
  for (const handler of handlers) {
    await handler(url, content)
  }
  console.log(`postParserHandle: ${handlers.map(handler => handler.name).join(', ')}`)
}

// 解析失败兜底
export const fallbackParserHandle = async (url: URL, content: Document) => {
  if (url.host === hostIndex.WEIXIN) return weixinProcess.mpWeixinQQFallbackHandler(content)

  throw ReadabilityParseNoParserError()
}

// 作者提取
export const bylineParserHandle = (url: URL, rawByline: string, document: Document, rawDocument: Document): string => {
  if (url.host === hostIndex.WEIXIN) {
    return weixinProcess.getWeixinBylineHandler(rawByline, rawDocument)
  }

  const bylineDom = document.querySelector('#profileBt') || document.querySelector('meta[name="author"]')
  const byline = bylineDom?.getAttribute('content') || bylineDom?.textContent || rawByline
  if (bylineDom) bylineDom.remove()
  return byline
}

const TITLE_SEPARATOR = '[-–—|·:｜：•]'
const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// A site-level og:title is the site name, or the site name followed by a separator (a slogan).
// Single-page apps often keep it on every page and only update document.title.
const isSiteLevelTitle = (ogTitle: string, siteName: string) =>
  !!ogTitle && !!siteName && (ogTitle.toLowerCase() === siteName.toLowerCase() || new RegExp(`^${escapeRegExp(siteName)}\\s*${TITLE_SEPARATOR}`, 'i').test(ogTitle))

const stripSiteSuffix = (title: string, siteName: string) => title.replace(new RegExp(`\\s*${TITLE_SEPARATOR}\\s*${escapeRegExp(siteName)}\\s*$`, 'i'), '').trim() || title

// 文章标题提取
export const titleParserHandle = (url: URL, rawDocument: Document, title?: string, rawTitle?: string): string => {
  const ogTitle = rawDocument.querySelector('meta[property="og:title"]')?.getAttribute('content')?.trim() || ''
  const siteName = rawDocument.querySelector('meta[property="og:site_name"]')?.getAttribute('content')?.trim() || ''
  const fallback = rawDocument.querySelector('meta[name="title"]')?.getAttribute('content') || rawDocument.querySelector('title')?.textContent || rawTitle || title || ''

  if (!isSiteLevelTitle(ogTitle, siteName)) return ogTitle || fallback
  return stripSiteSuffix(fallback.trim(), siteName) || ogTitle
}

export const publishedTimeParserHandle = (url: URL, rawPublishedTime: string, document: Document): string => {
  if (!rawPublishedTime) {
    const publishedTime = document.querySelector('meta[property="article:published_time"]') || document.querySelector('#publish_time')
    if (publishedTime) rawPublishedTime = publishedTime.textContent || ''
    if (publishedTime) publishedTime.remove()
  }
  return rawPublishedTime
}

export const postProcessUrl = (url: URL, document: Document) => {
  document.querySelectorAll('a').forEach(a => {
    const href = a.getAttribute('href')
    if (!href) return

    try {
      const aUrl = new URL(href, url.href)
      if (!aUrl.href) return

      a.setAttribute('href', aUrl.href)
    } catch {
      console.log(`Post Process href error: `, href)
    }
  })
}

export const slaxReadability = async (url: URL, document: Document) => {
  const checkWeixin = function () {
    return url.host === 'mp.weixin.qq.com'
  }
  const checkWeixinImageShower = function () {
    return checkWeixin() && !!document.querySelector('#js_image_desc')
  }

  const checkNeedReadability = function () {
    return ['x.com'].includes(url.host)
  }

  try {
    if (checkWeixinImageShower()) return weixinProcess.customerParser(url, document)

    if (checkWeixin() || checkNeedReadability()) {
      return new Readability(document, { debug: false, keepImgImportantStyles: true }).parse()
    }

    return await defuddleParse(url.toString(), document)
  } catch (error) {
    console.log(`Defuddle parse error: `, error)
    return new Readability(document, { debug: false }).parse()
  }
}

export const readabilityParse = (document: Document) => new Readability(document, { debug: false, keepImgImportantStyles: true }).parse()

export { defuddleParse }
