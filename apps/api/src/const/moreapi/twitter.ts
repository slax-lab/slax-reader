import type { TikHubBaseResponse } from './base'

// TikHub /api/v1/twitter/web/fetch_tweet_detail. Only the fields the capture reads are typed; any of them can be absent.

export interface TikHubTweetAuthor {
  rest_id?: string
  name?: string
  screen_name?: string
  image?: string
  avatar?: string
  sub_count?: number
}

export interface TikHubTweetUrlEntity {
  url?: string
  expanded_url?: string
  display_url?: string
  indices?: number[]
}

export interface TikHubTweetMediaEntity {
  id_str?: string
  indices?: number[]
}

export interface TikHubTweetVideoVariant {
  content_type?: string
  bitrate?: number
  url?: string
}

export interface TikHubTweetMedia {
  photo?: { id?: string; media_url_https?: string }[]
  video?: { id?: string; media_url_https?: string; variants?: TikHubTweetVideoVariant[] }[]
}

export interface TikHubTweetArticle {
  title?: string
  preview_text?: string
  full_text?: string
  cover_media?: string | null
}

export interface TikHubQuotedTweet {
  tweet_id?: string
  text?: string
  created_at?: string
  author?: TikHubTweetAuthor
}

export interface TikHubTweet {
  id?: string
  text?: string
  created_at?: string
  lang?: string
  likes?: number
  retweets?: number
  replies?: number
  quotes?: number
  bookmarks?: number
  views?: string | number
  conversation_id?: string
  in_reply_to_status_id_str?: string | null
  in_reply_to_user_id_str?: string | null
  in_reply_to_screen_name?: string | null
  author?: TikHubTweetAuthor
  entities?: { urls?: TikHubTweetUrlEntity[]; media?: TikHubTweetMediaEntity[] }
  media?: TikHubTweetMedia
  quoted?: TikHubQuotedTweet | null
  article?: TikHubTweetArticle | null
}

export type TikHubTweetResponse = TikHubBaseResponse<TikHubTweet>
