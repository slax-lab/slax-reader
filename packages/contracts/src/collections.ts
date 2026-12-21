export type PublicTranslations = Partial<Record<'zh' | 'en', string>>
export type CollectionTranslations = { display_name?: PublicTranslations; description?: PublicTranslations }
export interface PublisherCopyRequest {
  field: 'title' | 'display_name' | 'description'
  id: string
  source?: string
  values?: PublicTranslations
}

export interface ShareCollectionInfo {
  translations?: CollectionTranslations
  collection_name: string
  publisher_name: string
  publisher_avatar: string
  subscrition_count: number
  subscrition_end_time: string
  list: ShareCollectionItem[]
  description: string
  is_owner: boolean
  status: number
  bookmark_count: number
}

export interface ShareCollectionItem {
  title_translations?: PublicTranslations
  title: string
  alias_title: string
  target_url: string
  cb_id: number
  bookmark_uuid: string
  site_name: string
  host_url: string
  mark_count: number
  starred_at: string
  published_at: string
  created_at: string
  // 首条 mark 原始数据
  first_mark: { content: string; comment: string; source: string } | null
}

export interface ShareCollectionSubscription {
  translations?: CollectionTranslations
  type: string
  cancelled: boolean
  id: number
  code: string
  subscription_end_time: string
  subscribed_at: string
  last_read_at: string
  display_name: string
  description: string
  status: number
  updated_at: string
  avatar: string
}

export interface UpdateShareCollectionRequest {
  name: string
  show_marks: boolean
  allow_marks: boolean
  show_profile: boolean
  avatar?: string
  description?: string
}

export interface ShareCollectionSubscribeResponse {
  subscribe: boolean
}

export interface MyShareCollectionInfo {
  show_name: string
  avatar: string
  description: string
  starred_count: number
  subscriber_count: number
  collection_code: string
  status: number
  show_marks: boolean
  allow_marks: boolean
  show_profile: boolean
}

export interface CollectionCodeRequest {
  collect_code: string
}
export interface SubscribeCollectionRequest extends CollectionCodeRequest {
  referrer?: string
}

export interface DiscoveryArticlePreview {
  title_translations?: PublicTranslations
  bookmark_uuid: string
  title: string
  site_name: string
  url: string
  /** Image-proxy URL of the article cover, or empty. */
  cover: string
  excerpt: string
  published_at: string
  /** ISO time the article was added to its Collection. */
  added_at: string
}

export interface DiscoveryCollection {
  translations?: CollectionTranslations
  code: string
  name: string
  description: string
  /** The publisher account's picture, shown as the Collection's avatar as in the Inbox, or empty. */
  avatar: string
  article_count: number
  /** Members added since Monday 00:00 in Asia/Shanghai. */
  week_count: number
  subscriber_count: number
  followed: boolean
  recommended: boolean
  /** The newest readable members, at most two, newest first. The Collection panel loads its full list on opening. */
  previews: DiscoveryArticlePreview[]
}

export interface DiscoveryArticle extends DiscoveryArticlePreview {
  collection_code: string
  reason?: 'interest'
}

/** `GET /v1/recommendations/discovery` on the AI Worker, proxied by Web at `/api/discovery`. */
export interface CollectionDiscovery {
  signed_in: boolean
  personalized: boolean
  reason?: 'cold_start'
  generated_at: string
  /** Ranked; followed Collections come last. */
  collections: DiscoveryCollection[]
  articles: DiscoveryArticle[]
}
