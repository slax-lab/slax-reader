<template>
  <div class="collection-reader" :class="{ folded, drawer, 'directory-only': directoryOnly }" @keydown.esc="dismissDrawer">
    <a v-if="!directoryOnly" class="skip" href="#reading" :inert="drawer">{{ t('page.cp.skip') }}</a>
    <div v-if="drawer" class="shade" @click="dismissDrawer" />
    <aside id="directory" :role="drawer ? 'dialog' : undefined" :aria-modal="drawer || undefined"
      :aria-label="t('page.cp.contents')" @keydown="directoryKey">
      <div class="bar mast">
        <NuxtLink class="brand" to="/"><img src="@images/icon-logo-bookmark.png" width="24" height="24" alt="" />Slax Reader</NuxtLink>
        <PublicLanguageSwitch v-if="directoryOnly" />
        <button v-else ref="closeButton" class="tool" :aria-label="t('page.cp.close')" :title="t('page.cp.close')" @click="toggleDirectory">
          <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M9 4v16"/></svg>
        </button>
      </div>
      <template v-if="collection">
        <section class="summary">
          <div class="collection-heading">
            <h2><NuxtLink :to="listPath">{{ name }}</NuxtLink></h2>
            <SubscribeCollectionButton v-if="!collection.is_owner" :key="uuid" :collection-code="code" :subscribed="subscribed"
              compact stay-on-page inline @update="subscribed = $event" />
          </div>
          <div v-if="collection.publisher_name" class="publisher">
            <img v-if="collection.publisher_avatar" :src="collection.publisher_avatar" alt="" width="23" height="23" />
            <span>{{ collection.publisher_name }}</span>
            <span v-if="collection.subscrition_count >= 10 || collection.is_owner">{{ t('page.cp.followers', { count: collection.subscrition_count.toLocaleString(locale) }) }}</span>
          </div>
          <p v-if="description">{{ description }}</p>
        </section>
        <div class="lookup">
          <div v-if="searching" class="filter">
            <input ref="input" v-model="query" type="search" :placeholder="t('page.cp.search')" :aria-label="t('page.cp.search')" autocomplete="off" />
            <button class="tool" :aria-label="t('common.operate.close')" @click="toggleSearch"><AppIcon name="rss.close" :size="16" /></button>
          </div>
          <template v-else>
            <h3>{{ t('page.cp.all') }} <span>{{ items.length }}</span></h3>
            <button ref="searchButton" class="tool" :aria-label="t('page.cp.search')" :title="t('page.cp.search')" @click="toggleSearch">
              <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.4" cy="10.4" r="6.85"/><path d="m15.7 15.7 5 5"/></svg>
            </button>
          </template>
        </div>
        <nav ref="directory" :aria-label="t('page.cp.all')">
          <NuxtLink v-for="item in results" :key="item.bookmark_uuid" class="entry" :to="item.path" no-prefetch
            :aria-current="item.bookmark_uuid === uuid ? 'page' : undefined" :title="item.title" @click="selectItem($event, item.bookmark_uuid)">
            <span class="headline">{{ item.title }}</span>
            <span class="meta">
              <span v-if="item.source">{{ item.source }}</span>
              <time v-if="item.published_at" :datetime="item.published_at">{{ item.date }}</time>
              <svg v-if="item.bookmark_uuid === uuid" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 6C9 4 5 3.75 2 5v14c3-1.25 7-1 10 1 3-2 7-2.25 10-1V5c-3-1.25-7-1-10 1Zm0 0v14"/>
              </svg>
            </span>
          </NuxtLink>
          <div v-if="!results.length" class="message" role="status">
            <p>{{ emptyMessage }}</p>
            <button v-if="items.length" @click="clearSearch">{{ t('page.cp.clear') }}</button>
          </div>
        </nav>
      </template>
    </aside>

    <main v-if="directoryOnly" class="reading-prompt">
      <svg viewBox="0 0 176 116" width="158" height="104" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <ellipse cx="88" cy="102" rx="68" ry="5" fill="currentColor" opacity=".08" stroke="none" />
        <path d="M26 38Q57 33 88 49Q119 33 150 38L157 94Q122 89 94 102H82Q54 89 19 94Z" fill="var(--slax-accent-bg)" />
        <path d="M32 30Q64 27 88 44Q112 27 144 30L151 87Q117 84 88 98Q59 84 25 87Z" fill="var(--slax-bg)" />
        <path d="M88 44V98Q75 82 36 79L43 20Q73 23 88 44Z" fill="var(--slax-bg)" />
        <path d="M53 38Q66 41 77 49M52 49Q65 52 76 59M51 60L65 65M101 66Q116 58 135 57M101 76Q113 70 125 69" opacity=".5" />
        <path d="M113 33Q119 31 126 30L128 52L121 48L115 55Z" fill="var(--slax-accent)" stroke="none" />
        <path d="M82 22L77 14M92 19L94 8M102 23L109 16" stroke="var(--slax-accent)" stroke-width="2.5" />
      </svg>
      <p>{{ results.length ? t('page.cp.choose') : emptyMessage }}</p>
    </main>
    <div v-else class="pane" :inert="drawer">
      <header class="bar toolbar">
        <button ref="openButton" class="tool open" aria-controls="directory" :aria-expanded="drawer" :aria-label="t('page.cp.open')" :title="t('page.cp.open')" @click="toggleDirectory">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5h13m-13 6.5h13M8 18.5h13M3 5.5h.4M3 12h.4M3 18.5h.4" stroke-width="2"/></svg>
          <span>{{ name }}</span>
        </button>
        <div v-if="current" class="step">
          <template v-for="(item, i) in [items[index - 1], next]" :key="i">
            <span v-if="i" class="counter"><strong>{{ index + 1 }}</strong> / {{ items.length }}</span>
            <component :is="item ? NuxtLink : 'span'" :to="item?.path" no-prefetch class="tool" :role="item ? undefined : 'link'" :aria-disabled="!item || undefined"
              :aria-label="t(i ? 'page.cp.next' : 'page.cp.previous')" :title="item?.title">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="i ? 'm9 6 6 6-6 6' : 'm15 6-6 6 6 6'"/></svg>
            </component>
          </template>
        </div>
        <span v-if="current && scrolled" class="running-title" aria-hidden="true">{{ current.title }}</span>
        <ReaderActions :article="article" :owner="collection?.is_owner" :appearance="appearance" @appearance="setAppearance" />
      </header>
      <main id="reading" ref="reading" tabindex="-1" :aria-busy="pending">
        <article v-if="article && current">
          <BookmarkArticle :key="uuid" :detail="article" :appearance="appearance">
            <template #header>
              <h1>{{ current.title }}</h1>
              <div class="byline">
                <a v-if="original" :href="original" target="_blank" rel="noopener noreferrer">
                  {{ current.source || t('page.cp.original') }} <AppIcon name="rss.external" :size="14" />
                </a>
                <span v-else-if="current.source">{{ current.source }}</span>
                <span v-if="article.byline">{{ article.byline }}</span>
                <time v-if="current.date" :datetime="current.published_at">{{ current.date }}</time>
                <span v-if="minutes" class="minutes">{{ t('page.cp.minutes', { count: minutes }) }}</span>
              </div>
            </template>
            <template #footer>
              <NuxtLink v-if="next" class="next" :to="next.path" no-prefetch>
                <span>{{ t('page.cp.next') }} →</span>
                <strong>{{ next.title }}</strong>
              </NuxtLink>
            </template>
          </BookmarkArticle>
        </article>
        <div v-else-if="pending" class="message" role="status">{{ t('common.operate.loading') }}</div>
        <section v-else class="message" role="alert">
          <h1>{{ errorTitle }}</h1>
          <button v-if="temporary" @click="refresh()">{{ t('page.cp.retry') }}</button>
          <NuxtLink v-else :to="listPath">{{ t('page.cp.back') }}</NuxtLink>
        </section>
      </main>
    </div>
  </div>
</template>

<script setup lang="ts">
import AppIcon from '~/components/AppIcon.vue'
import BookmarkArticle from '~/components/Article/BookmarkArticle.vue'
import ReaderActions from '~/components/Collection/ReaderActions.vue'
import SubscribeCollectionButton from '~/components/Collection/SubscribeCollectionButton.vue'
import PublicLanguageSwitch from '~/components/PublicLanguageSwitch.vue'

import { httpOriginalUrl } from '~/utils/bookmarkSource'
import { languageLinks } from '~/utils/publicLanguage'
import { request } from '~/utils/request'

import { RESTMethodPath } from '@slax-reader/contracts/const'
import type { UserSubscribeStatus } from '@slax-reader/contracts/interface'
import { useMediaQuery, useWindowScroll } from '@vueuse/core'
import { NuxtLink } from '#components'
import { runArticleSsrProcessors } from '~/components/Article/processors/ssr-runner'
import { ArticleSelectionAdaptersKey } from '~/components/Article/Selection/injection'
import { useUserStore } from '~/stores/user'
import type { CollectionDocument, ReaderCollection } from '~~/server/api/collection/[code]/[uuid].get'

definePageMeta({ path: '/:lang(en|zh)?/cp/:code/:uuid?', key: route => [route.params.lang, 'cp', route.params.code].join('/') })
provide(ArticleSelectionAdaptersKey, { allowActionOverride: false, allowChatbot: false })

const route = useRoute()
const { locale, t } = useI18n()
const { appearance, setAppearance } = useReaderAppearance()
const code = String(route.params.code)
const uuid = computed(() => String(route.params.uuid || ''))
const prefix = route.params.lang ? '/' + route.params.lang : ''
const listPath = prefix + '/c/' + encodeURIComponent(code)
const pathFor = (id: string) => prefix + '/cp/' + encodeURIComponent(code) + (id ? '/' + encodeURIComponent(id) : '')
const origin = useRequestURL().origin
const fetchDocument = useRequestFetch()
const collectionApi = '/api/collection/' + encodeURIComponent(code)
const { data, error, pending, refresh } = await useAsyncData('cp-' + prefix + '-' + code, async () => {
  if (!uuid.value) {
    const collection = await fetchDocument<ReaderCollection>(collectionApi + '?reader=1', { retry: 0 })
    return { collection, article: null }
  }
  const document = await fetchDocument<CollectionDocument>(collectionApi + '/' + encodeURIComponent(uuid.value), { retry: 0 })
  if (import.meta.server) document.article.content = await runArticleSsrProcessors(document.article.content)
  return document
}, { watch: [uuid] })

const collection = computed(() => data.value?.collection)
const directoryOnly = computed(() => !uuid.value && !!collection.value)
const name = computed(() => collection.value?.translations?.display_name?.[locale.value] || collection.value?.collection_name || t('page.cp.contents'))
const description = computed(() => collection.value?.translations?.description?.[locale.value] || collection.value?.description)
const items = computed(() => {
  const format = new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeZone: 'UTC' })
  return (collection.value?.articles ?? []).map(item => ({
    ...item,
    title: item.title_translations?.[locale.value] || item.title || t('component.bookmark_article.no_title'),
    path: pathFor(item.bookmark_uuid),
    date: item.published_at ? format.format(new Date(item.published_at)) : ''
  }))
})
const index = computed(() => items.value.findIndex(item => item.bookmark_uuid === uuid.value))
const current = computed(() => items.value[index.value])
const next = computed(() => items.value[index.value + 1])
const article = computed(() => {
  const item = data.value?.article
  if (item?.bookmark_uuid !== uuid.value || !current.value) return
  return { ...item, title: current.value.title, alias_title: '', marks: { mark_list: [], user_list: {} } }
})
const original = computed(() => httpOriginalUrl(article.value?.target_url))
const minutes = computed(() => Math.ceil((article.value?.content_word_count || 0) / 250))

const temporary = computed(() => !!error.value && error.value.statusCode !== 404)
const errorTitle = computed(() => {
  if (!uuid.value) return t(temporary.value ? 'common.tips.operate_failed' : 'page.c_index.not_found_title')
  return t(temporary.value ? 'page.cp.failed' : 'page.cp.unavailable')
})
if (import.meta.server) {
  const event = useRequestEvent()!
  useResponseHeader('Cache-Control').value = 'private, no-store'
  if (!article.value) {
    if (!directoryOnly.value) setResponseStatus(event, temporary.value ? 502 : 404)
    useRobotsRule('noindex, follow')
  }
} else if (useSiteConfig().indexable) {
  // The same page instance can switch between a directory and an indexable article.
  const { robotsEnabledValue } = useRuntimeConfig().public['nuxt-robots']
  useSeoMeta({ robots: () => article.value ? robotsEnabledValue : 'noindex, follow' })
}
useHead(() => {
  const path = pathFor(uuid.value)
  const title = current.value ? current.value.title + ' · ' + name.value : name.value
  return {
    title: (collection.value ? title : errorTitle.value) + ' - Slax Reader',
    link: collection.value ? [{ rel: 'canonical', href: origin + path }, ...languageLinks(origin, path)] : []
  }
})
const summary = computed(() => {
  if (directoryOnly.value) return description.value || name.value
  return article.value && (article.value.description?.trim() || [current.value?.title, description.value || name.value].join(' · '))
})
useSeoMeta({
  description: summary,
  ogTitle: () => directoryOnly.value ? name.value : article.value && current.value?.title,
  ogDescription: summary,
  ogUrl: () => collection.value && origin + pathFor(uuid.value),
  ogType: () => article.value ? 'article' : 'website',
  ogSiteName: 'Slax Reader'
})

const user = useUserStore()
const subscribed = ref(false)
const folded = ref(false)
const drawer = ref(false)
const small = useMediaQuery('(max-width: 768px)')
const directory = ref<HTMLElement>()
const openButton = ref<HTMLButtonElement>()
const closeButton = ref<HTMLButtonElement>()
const reading = ref<HTMLElement>()
const searching = ref(false)
const input = ref<HTMLInputElement>()
const searchButton = ref<HTMLButtonElement>()
const query = ref('')
const results = computed(() => {
  const term = query.value.trim().toLowerCase()
  return term ? items.value.filter(item => (item.title + ' ' + item.source).toLowerCase().includes(term)) : items.value
})
const emptyMessage = computed(() => t(items.value.length ? 'page.cp.no_results' : 'page.c_index.empty_title'))
const { y } = useWindowScroll()
const scrolled = computed(() => y.value > 160)

async function toggleSearch() {
  searching.value = !searching.value
  query.value = ''
  await nextTick()
  if (searching.value) input.value?.focus()
  else {
    searchButton.value?.focus()
    reveal()
  }
}

function reveal() {
  directory.value?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest' })
}

function clearSearch() {
  query.value = ''
  input.value?.focus()
}

function directoryKey(event: KeyboardEvent) {
  if (event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return
  const target = event.target as HTMLElement
  if (event.key === 'Escape' && searching.value) {
    event.preventDefault()
    event.stopPropagation()
    return toggleSearch()
  }
  if (event.key === 'Tab' && drawer.value) {
    const stops = (event.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('a[href], input, button:not(:disabled)')
    const first = stops[0]
    const last = stops[stops.length - 1]
    if (target !== (event.shiftKey ? first : last)) return
    event.preventDefault()
    return (event.shiftKey ? last : first)?.focus()
  }
  if (target === input.value) {
    const first = directory.value?.querySelector<HTMLAnchorElement>('.entry')
    if (event.key === 'Enter') first?.click()
    if (event.key === 'ArrowDown') first?.focus()
    return
  }
  if (!target.matches('.entry')) return
  const to = { ArrowDown: target.nextElementSibling, ArrowUp: target.previousElementSibling, Home: target.parentElement?.firstElementChild, End: target.parentElement?.lastElementChild }
  if (!(event.key in to)) return
  event.preventDefault()
  const row = to[event.key as keyof typeof to]
  if (row instanceof HTMLElement) row.focus()
}

async function toggleDirectory() {
  if (small.value) drawer.value = !drawer.value
  else folded.value = !folded.value
  await nextTick()
  if (small.value ? drawer.value : !folded.value) {
    closeButton.value?.focus()
    reveal()
  } else openButton.value?.focus()
}

function dismissDrawer() {
  if (drawer.value) toggleDirectory()
}

function selectItem(event: MouseEvent, id: string) {
  if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || event.button !== 0) return
  if (searching.value) toggleSearch()
  if (drawer.value && id === uuid.value) dismissDrawer()
}

watch(small, () => { drawer.value = false })
watch(uuid, async (id, previous) => {
  const restoreFocus = drawer.value || (!previous && small.value)
  drawer.value = false
  if (!id) folded.value = false
  window.scrollTo(0, 0)
  await nextTick()
  if (restoreFocus) reading.value?.focus({ preventScroll: true })
  reveal()
})
onMounted(async () => {
  reveal()
  if (!collection.value || collection.value.is_owner || !user.isLogin) return
  if (!user.userInfo) await user.getUserInfo({ refresh: true }).catch(() => undefined)
  const status = await request().post<UserSubscribeStatus>({
    url: RESTMethodPath.COLLECT_SUBSCRIBED,
    body: { collect_code: code },
    errorInterceptors: () => {}
  }).catch(() => undefined)
  subscribed.value = !!(status?.subscribed && !status.deleted && !status.cancelled)
})
</script>

<style scoped lang="scss" src="./reader.scss"></style>
