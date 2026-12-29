<template>
  <div class="discovery-page">
    <header class="dp-topbar">
      <div class="dp-topbar-inner">
        <div class="dp-topbar-left">
          <NuxtLink class="dp-logo" to="/" :aria-label="$t('common.app.name')">
            <img src="@images/icon-logo-bookmark.png" width="24" height="24" alt="" />
            <span class="dp-logo-text">{{ $t('common.app.name') }}</span>
          </NuxtLink>
          <ThemeSwitcher />
        </div>
        <div class="dp-topbar-right">
          <PublicLanguageSwitch class="dp-language" with-icon />
          <NuxtLink v-if="signedIn" class="dp-button is-inbox" to="/bookmarks" data-discovery-element="discovery_inbox_button">{{ $t('page.discovery.library') }}</NuxtLink>
          <button v-else class="dp-button is-primary" type="button" data-discovery-element="discovery_sign_in_button" @click="signIn('discovery_sign_in_button')">
            {{ $t('page.discovery.sign_in') }}
          </button>
        </div>
      </div>
    </header>

    <main class="dp-shell">
      <section class="dp-mast">
        <h1 class="dp-title">{{ $t('page.discovery.masthead') }}</h1>
        <p class="dp-dateline">
          <span>{{ dateline }}</span>
          <span>{{ $t('page.discovery.dateline_week', { count: weekTotal }) }}</span>
        </p>
      </section>

      <template v-if="collections.length">
        <DiscoveryCarousel v-if="featured.length" v-slot="{ article, placement, position }" :articles="featured" :suspended="!!openCode" @view="analytics.sectionViewed">
          <div class="dp-lead" :class="{ 'is-text': !hasCover(article) }">
            <a v-if="hasCover(article)" class="dp-lead-art" v-bind="articleLink(article, placement, position)" target="_blank" rel="noopener noreferrer" tabindex="-1" aria-hidden="true">
              <DiscoveryArt
                :src="article.cover"
                :color="coverColor(article.collection_code)"
                :avatar="collectionOf(article)?.avatar"
                :mark="markOf(article)"
                :eager="placement === 'lead'"
                @unusable="failCover(article.cover)"
              />
            </a>
            <div class="dp-lead-text">
              <DiscoveryCollectionChip
                v-if="collectionOf(article)"
                :collection="collectionOf(article)!"
                :subscribed="isFollowed(article.collection_code)"
                :placement="placement"
                @open="openCollection(article.collection_code, $event, placement)"
                @update="value => setFollowed(article.collection_code, value)"
              />
              <h2 v-resize-observer="checkLeadTitle" class="dp-lead-title">
                <a v-bind="articleLink(article, placement, position)" target="_blank" rel="noopener noreferrer">{{ article.title || article.url }}</a>
              </h2>
              <p v-if="article.excerpt || collectionOf(article)?.description" class="dp-lead-excerpt">{{ article.excerpt || collectionOf(article)?.description }}</p>
              <p class="dp-story-meta">
                <span v-if="article.reason === 'interest'" class="dp-match">{{ $t('page.discovery.match') }}</span>
                <span>{{ articleMeta(article) }}</span>
              </p>
            </div>
          </div>
        </DiscoveryCarousel>

        <section v-if="front.rest.length" class="dp-section" aria-labelledby="dp-more-heading" data-discovery-section="strip">
          <div class="dp-section-head">
            <h2 id="dp-more-heading">{{ $t('page.discovery.more_articles') }}</h2>
            <p>{{ $t('page.discovery.more_hint') }}</p>
          </div>
          <ul ref="strip" class="dp-strip" :lang="locale" :class="[stripEdges, { 'is-scrolling': stripScrolling }]" @scroll.passive="onStripScroll">
            <li v-for="({ article, source, updated }, position) in stripArticles" :key="article.bookmark_uuid" class="dp-strip-item">
              <a class="dp-strip-art" v-bind="articleLink(article, 'strip', position)" target="_blank" rel="noopener noreferrer" tabindex="-1" aria-hidden="true">
                <DiscoveryArt :src="hasCover(article) ? article.cover : undefined" placeholder @unusable="failCover(article.cover)" />
              </a>
              <DiscoveryCollectionChip
                v-if="collectionOf(article)"
                :collection="collectionOf(article)!"
                :subscribed="isFollowed(article.collection_code)"
                placement="strip"
                @open="openCollection(article.collection_code, $event, 'strip')"
                @update="value => setFollowed(article.collection_code, value)"
              />
              <h3 class="dp-strip-title" @pointerenter="checkStripTitle" @focusin="checkStripTitle">
                <a v-bind="articleLink(article, 'strip', position)" target="_blank" rel="noopener noreferrer">{{ article.title || article.url }}</a>
              </h3>
              <p class="dp-story-meta">
                <span class="dp-attribution">
                  <span v-if="article.reason === 'interest'" class="dp-match">{{ $t('page.discovery.match') }}</span>
                  <span v-if="source" class="dp-source" :title="source">{{ source }}</span>
                </span>
                <span v-if="updated" class="dp-updated">{{ source ? ' · ' : '' }}{{ updated }}</span>
              </p>
            </li>
          </ul>
        </section>

        <section class="dp-section" aria-labelledby="dp-wall-heading" data-discovery-section="wall">
          <div class="dp-section-head dp-wall-head">
            <div>
              <h2 id="dp-wall-heading">{{ $t('page.discovery.wall_title') }}</h2>
              <p>{{ personalized ? $t('page.discovery.wall_hint_personalized', { count: collections.length }) : $t('page.discovery.wall_hint', { count: collections.length }) }}</p>
            </div>
            <SearchField
              v-model="query"
              class="dp-filter"
              :label="$t('page.discovery.filter_label')"
              :placeholder="$t('page.discovery.filter_placeholder')"
              :clear-label="$t('page.discovery.clear_filter')"
            />
          </div>
          <div v-if="wall.length" class="dp-wall">
            <DiscoveryCover
              v-for="collection in wall"
              :key="collection.code"
              :collection="collection"
              :subscribed="isFollowed(collection.code)"
              :now="clientNow"
              @open="openCollection(collection.code, $event, 'wall')"
              @update="value => setFollowed(collection.code, value)"
            />
          </div>
          <div v-else class="dp-no-match" role="status">
            <p>{{ $t('page.discovery.no_match', { query: query.trim() }) }}</p>
            <button type="button" @click="query = ''">{{ $t('page.discovery.clear_filter') }}</button>
          </div>
        </section>
      </template>

      <section :class="collections.length ? 'dp-suggest' : 'dp-empty'" aria-labelledby="dp-suggest-heading" data-discovery-section="suggest">
        <h2 v-if="collections.length" id="dp-suggest-heading">{{ $t('page.discovery.suggest_title') }}</h2>
        <div v-else role="status">
          <h2 id="dp-suggest-heading">{{ $t('page.discovery.empty_title') }}</h2>
          <p>{{ $t('page.discovery.suggest_title') }}</p>
        </div>
        <div class="dp-suggest-actions">
          <button class="dp-button is-primary" type="button" data-discovery-element="discovery_suggest_feedback" @click="suggestTopic">{{ $t('page.discovery.suggest_feedback') }}</button>
          <a class="dp-button" :href="suggestMailto" data-discovery-element="discovery_suggest_email">{{ $t('page.discovery.suggest_email', { email: CONTACT_EMAIL }) }}</a>
        </div>
      </section>
    </main>

    <DiscoveryDrawer
      :collection="openCode ? byCode.get(openCode) ?? null : null"
      :subscribed="openCode ? isFollowed(openCode) : false"
      :now="clientNow"
      @close="closeCollection"
      @update="value => openCode && setFollowed(openCode, value)"
    />
  </div>
</template>

<script setup lang="ts">
import DiscoveryArt from '@/components/Discovery/DiscoveryArt.vue'
import DiscoveryCarousel from '@/components/Discovery/DiscoveryCarousel.vue'
import DiscoveryCollectionChip from '@/components/Discovery/DiscoveryCollectionChip.vue'
import DiscoveryCover from '@/components/Discovery/DiscoveryCover.vue'
import DiscoveryDrawer from '@/components/Discovery/DiscoveryDrawer.vue'
import ThemeSwitcher from '~/components/global/ThemeSwitcher.vue'
import PublicLanguageSwitch from '~/components/PublicLanguageSwitch.vue'
import SearchField from '~/components/SearchField.vue'

import {
  discoveryArticleSource,
  discoveryCoverColor,
  discoveryFrontPage,
  discoveryMark,
  discoveryUpdatedLabel,
  matchesDiscoveryQuery
} from '~/utils/discovery'
import type { DiscoveryArticlePlacement, DiscoveryCollectionPlacement } from '~/utils/discoveryAnalytics'
import { eventEntryUrl } from '~/utils/eventAttribution'
import { languageLinks } from '~/utils/publicLanguage'

import type { CollectionDiscovery, DiscoveryArticle, DiscoveryArticlePreview } from '@slax-reader/contracts/collections'
import type { DiscoveryAuthAttribution } from '@slax-reader/contracts/events'
import { vResizeObserver } from '@vueuse/components'
import { useResizeObserver } from '@vueuse/core'
import { showFeedbackModal, showLoginModal } from '~/components/Modal'
import { useDiscoveryAnalytics } from '~/composables/useDiscoveryAnalytics'
import { useUserStore } from '~/stores/user'

definePageMeta({ path: '/:lang(en|zh)?/discovery', key: route => route.path })
const { t, locale } = useI18n()

const { data, error } = await useAsyncData('discovery', () => useRequestFetch()<CollectionDiscovery>('/api/discovery'))
if (error.value || !data.value) throw createError({ statusCode: 502, statusMessage: 'discovery service unavailable', fatal: true })

const discovery = computed(() => {
  const lang = locale.value
  const localArticle = <T extends DiscoveryArticlePreview>(article: T) => ({
    ...article, title: article.title_translations?.[lang] || article.title
  })
  return {
    ...data.value!,
    articles: data.value!.articles.map(localArticle),
    collections: data.value!.collections.map(item => ({
      ...item,
      original: item,
      name: item.translations?.display_name?.[lang] || item.name,
      description: item.translations?.description?.[lang] || item.description,
      previews: item.previews.map(localArticle)
    }))
  }
})
const now = computed(() => Date.parse(discovery.value.generated_at) || Date.now())
const signedIn = computed(() => discovery.value.signed_in)
const personalized = computed(() => discovery.value.personalized)
const collections = computed(() => discovery.value.collections)

// A cover's size is known only once the browser loads it; one that fails gives its slot to the next article with a cover
const failedCovers = ref(new Set<string>())
const failCover = (url: string) => {
  failedCovers.value = new Set(failedCovers.value).add(url)
}
const hasCover = (article: DiscoveryArticle) => !!article.cover && !failedCovers.value.has(article.cover)
const front = computed(() => discoveryFrontPage(discovery.value.articles, failedCovers.value))
const featured = computed(() => {
  const { lead, secondary } = front.value
  return lead ? [lead, ...secondary] : []
})

const weekTotal = computed(() => collections.value.reduce((sum, collection) => sum + collection.week_count, 0))
// The week count runs from Monday in Asia/Shanghai, so the dateline uses that zone on the server and in the browser
const dateline = computed(() => new Intl.DateTimeFormat(locale.value === 'zh' ? 'zh-CN' : 'en-US', { dateStyle: 'full', timeZone: 'Asia/Shanghai' }).format(new Date(now.value)))
// Relative day labels use the reader's time zone, so they appear once the page runs in the browser
const clientNow = ref(0)
const stripArticles = computed(() => front.value.rest.map(article => ({
  article,
  source: discoveryArticleSource(article),
  updated: discoveryUpdatedLabel(t, article.published_at, clientNow.value)
})))

const query = useState('discovery-filter', () => '')
const wall = computed(() => collections.value.filter(item => matchesDiscoveryQuery(item.original, query.value)))

const byCode = computed(() => new Map(collections.value.map(collection => [collection.code, collection])))
const collectionOf = (article: DiscoveryArticle) => byCode.value.get(article.collection_code)
const coverColor = (code: string) => discoveryCoverColor(code)
const markOf = (article: DiscoveryArticle) => {
  const collection = collectionOf(article)
  return collection ? discoveryMark(collection.name) : ''
}

// Every control for one Collection shares this state; a successful write is authoritative
const followed = ref<Record<string, boolean>>(Object.fromEntries(collections.value.map(collection => [collection.code, collection.followed])))
const isFollowed = (code: string) => followed.value[code] === true
const setFollowed = (code: string, value: boolean) => {
  followed.value = { ...followed.value, [code]: value }
}

const analytics = useDiscoveryAnalytics({ signedIn, personalized, query, resultCount: computed(() => wall.value.length) })
const strip = ref<HTMLElement>()
const stripEdges = reactive({ 'fade-left': false, 'fade-right': false })

function updateStripEdges() {
  if (!strip.value) return
  const { scrollLeft, clientWidth, scrollWidth } = strip.value
  stripEdges['fade-left'] = scrollLeft > 1
  stripEdges['fade-right'] = scrollWidth - clientWidth - scrollLeft > 1
}

useResizeObserver(strip, updateStripEdges)
watch(() => front.value.rest.length, updateStripEdges, { flush: 'post' })

const stripScrolling = ref(false)
let hideScrollbar: ReturnType<typeof setTimeout>
function onStripScroll(event: Event) {
  updateStripEdges()
  analytics.onStripScroll(event)
  stripScrolling.value = true
  clearTimeout(hideScrollbar)
  hideScrollbar = setTimeout(() => {
    stripScrolling.value = false
  }, 800)
}
onBeforeUnmount(() => clearTimeout(hideScrollbar))

// Each slide can use up to four lines across its headline and excerpt.
function checkLeadTitle([entry]: ResizeObserverEntry[]) {
  if (!entry) return
  const lineHeight = Number.parseFloat(getComputedStyle(entry.target).lineHeight)
  const height = entry.contentRect.height
  entry.target.classList.toggle('is-single-line', height > 0 && height < lineHeight * 1.5)
}

// The heading reserves one line even while its link expands over the metadata.
function checkStripTitle(event: Event) {
  const heading = event.currentTarget as HTMLElement
  heading.classList.toggle('is-truncated', heading.querySelector('a')!.scrollHeight > heading.clientHeight)
}

// The entry hint makes the article page report the visit as coming from Discover; the data attributes describe the click
const articleLink = (article: DiscoveryArticle, placement: DiscoveryArticlePlacement, position: number) => ({
  href: eventEntryUrl(`/${locale.value}/b/${article.bookmark_uuid}`, 'discovery'),
  'data-discovery-article': article.bookmark_uuid,
  'data-collection-id': article.collection_code,
  'data-placement': placement,
  'data-position': position,
  'data-match': article.reason === 'interest'
})
const articleMeta = (article: DiscoveryArticle) => [discoveryArticleSource(article), discoveryUpdatedLabel(t, article.published_at, clientNow.value)].filter(Boolean).join(' · ')

// The panel returns focus to the control that opened it
const openCode = ref('')
let opener: HTMLElement | null = null
const openCollection = (code: string, event: Event | undefined, placement: DiscoveryCollectionPlacement) => {
  opener = (event?.currentTarget as HTMLElement | null) ?? null
  openCode.value = code
  analytics.collectionOpened(code, placement)
}
const closeCollection = () => {
  analytics.panelClosed()
  openCode.value = ''
  opener?.focus()
  opener = null
}

const signIn = (trigger: DiscoveryAuthAttribution['trigger_element_id']) =>
  showLoginModal({ redirect: window.location.href, authAttribution: { source_screen: 'discovery', presentation: 'modal', trigger_element_id: trigger } })

// The address the settings page lists; suggestions through the form need a session
const CONTACT_EMAIL = 'reader@slax.com'
const suggestMailto = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(t('page.discovery.suggest_mail_subject'))}`
const suggestTopic = () => {
  if (!signedIn.value) return signIn('discovery_suggest_feedback')
  showFeedbackModal({
    reportType: 'parse_error',
    title: t('page.discovery.suggest_form_title'),
    email: useUserStore().userInfo?.email || '',
    params: { entry_point: 'inbox' }
  })
}

const requestUrl = useRequestURL()
const canonical = `${requestUrl.origin}${requestUrl.pathname}`
const title = `${t('page.discovery.seo_title')} - ${t('common.app.name')}`
const description = t('page.discovery.seo_desc')
useHead({ title, link: [{ rel: 'canonical', href: canonical }, ...languageLinks(requestUrl.origin, '/discovery')] })
useSeoMeta({ title, description, ogType: 'website', ogTitle: t('page.discovery.seo_title'), ogDescription: description, ogUrl: canonical, ogSiteName: t('common.app.name') })
useSchemaOrg([
  defineWebPage({ '@type': 'CollectionPage', name: t('page.discovery.seo_title'), description }),
  defineItemList({
    itemListElement: collections.value.map((collection, index) => ({ '@type': 'ListItem', position: index + 1, url: `${requestUrl.origin}/${locale.value}/c/${collection.code}`, name: collection.name }))
  })
])

onMounted(() => {
  clientNow.value = Date.now()
})
</script>

<style lang="scss" scoped>
.discovery-page {
  min-height: 100vh;
  background: var(--slax-bg);
  color: var(--slax-text);
}

.dp-topbar {
  position: fixed;
  top: 0;
  right: 0;
  left: 0;
  z-index: 100;
  height: var(--slax-header-height);
  border-bottom: 1px solid var(--slax-border);
  background: var(--slax-topbar-bg);
  backdrop-filter: var(--slax-blur);
}

.dp-topbar-inner,
.dp-shell {
  max-width: var(--slax-shell-w);
  margin: 0 auto;
  padding-inline: 28px;
}

.dp-topbar-inner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  height: 100%;
}

.dp-topbar-left,
.dp-topbar-right {
  display: flex;
  align-items: center;
  gap: 12px;
}

.dp-topbar-left {
  flex-shrink: 0;
}

@media (max-width: 500px) {
  .dp-topbar-inner,
  .dp-topbar-right {
    gap: 6px;
  }

  .dp-topbar-right {
    flex: 1;
    min-width: 0;
    justify-content: flex-end;
    container: header-actions / inline-size;
  }

  // Keep the switch available by its icon when the expanded theme picker needs the space.
  @container header-actions (width < 177px) {
    .dp-language :deep(span) {
      display: none;
    }
  }
}

@media (max-width: 320px) {
  .dp-topbar-right .dp-language {
    display: none;
  }
}

.dp-logo {
  display: flex;
  align-items: center;
  gap: 10px;
  color: var(--slax-text);
  font-family: var(--slax-font-serif);
  font-size: var(--slax-fs-brand);
  font-weight: 500;
  line-height: 1;
  text-decoration: none;

  img {
    display: block;
    flex-shrink: 0;
  }

  @media (max-width: 420px) {
    .dp-logo-text {
      display: none;
    }
  }
}

.dp-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 40px;
  padding: 0 16px;
  border: 1px solid var(--slax-border-strong);
  border-radius: var(--slax-radius-sm);
  background: transparent;
  color: var(--slax-text-muted);
  cursor: pointer;
  font-size: 14px;
  line-height: 1;
  text-decoration: none;
  white-space: nowrap;
  transition: opacity var(--slax-dur-fast) ease;

  &:hover {
    color: var(--slax-text);
  }

  &.is-inbox {
    min-height: 32px;
    padding-inline: 12px;

    @media (pointer: coarse) {
      min-height: 40px;
    }

    @media (hover: hover) {
      &:hover {
        background: var(--slax-accent-bg);
      }
    }

    &:active {
      background: var(--slax-border-strong);
    }

    &:focus {
      border-color: var(--slax-accent);
      outline: none;

      @media (forced-colors: active) {
        border-color: Highlight;
      }
    }
  }

  // The app's primary button, as on the Collection subscribe action
  &.is-primary {
    border-color: var(--slax-accent);
    background: var(--slax-accent);
    color: var(--slax-btn-text);

    &:hover {
      color: var(--slax-btn-text);
      opacity: 0.9;
    }
  }

  &:focus-visible {
    outline: 2px solid var(--slax-accent);
    outline-offset: 2px;
  }
}

.dp-shell {
  padding-block: var(--slax-header-height) 96px;

  @media (max-width: 768px) {
    padding-bottom: 72px;
  }
}

// Front page masthead
.dp-mast {
  padding: 44px 0 0;
  text-align: center;

  @media (max-width: 768px) {
    padding-top: 28px;
  }
}

.dp-title {
  margin: 0 0 12px;
  font-family: var(--slax-font-serif);
  font-size: clamp(32px, 24px + 2.5vw, 54px);
  font-weight: 700;
  letter-spacing: 0.02em;
  line-height: 1;
}

.dp-dateline {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  margin: 24px 0 0;
  padding: 8px 0;
  border-top: 2px solid var(--slax-text);
  border-bottom: 1px solid var(--slax-text);
  color: var(--slax-text-muted);
  font-size: var(--slax-fs-tag);
  letter-spacing: 0.04em;
}

.dp-story-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 10px;
  margin: 0;
  color: var(--slax-text-light);
  font-size: var(--slax-fs-tag);
}

.dp-match {
  color: var(--slax-accent);
}

// Lead story
.dp-lead {
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
  gap: 36px;

  @media (max-width: 900px) {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto 1fr;
    gap: 18px;
  }

  @media (width > 900px) {
    &:not(.is-text) .dp-lead-text {
      padding-top: 28px;
    }
  }

  // Without a picture the lead is set in type alone
  &.is-text {
    grid-template-columns: minmax(0, 1fr);
    padding: 8px 0 4px;

    .dp-lead-text {
      max-width: 820px;
    }

    .dp-lead-title {
      font-size: 42px;

      @media (max-width: 768px) {
        font-size: 28px;
      }
    }

    @media (max-width: 900px) {
      grid-template-rows: auto;
      padding: 4px 0 0;
    }
  }
}

.dp-lead-art,
.dp-strip-art {
  position: relative;
  display: block;
  aspect-ratio: 16 / 10;
  overflow: hidden;
  border-radius: var(--slax-radius-sm);
  background: var(--slax-surface-solid);

  // Keep the border above the image as it zooms.
  &::after {
    content: '';
    position: absolute;
    inset: 0;
    border: 1px solid var(--slax-discovery-article-border);
    border-radius: inherit;
    pointer-events: none;
  }

  @media (hover: hover) and (prefers-reduced-motion: no-preference) {
    html:not([data-slax-theme='eink']) & {
      .discovery-art {
        transition: transform var(--slax-dur-normal) ease-out;
      }

      &:hover .discovery-art {
        transform: scale(1.04);
      }
    }
  }
}

.dp-lead-art {
  --discovery-art-mark-size: 160px;

  align-self: start;
  width: 100%;

  @media (max-width: 768px) {
    --discovery-art-mark-size: 112px;
  }
}

.dp-lead-text {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-width: 0;
}

.dp-lead-title {
  margin: 0;
  font-family: var(--slax-font-serif);
  font-size: 32px;
  font-weight: 700;
  line-height: 1.28;

  @media (max-width: 768px) {
    font-size: 24px;
  }
}

.dp-lead-title a,
.dp-lead-excerpt {
  display: -webkit-box;
  overflow: hidden;
  overflow-wrap: anywhere;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

// eslint-disable-next-line vue-scoped-css/no-unused-selector -- checkLeadTitle toggles the class after layout.
.dp-lead-title.is-single-line + .dp-lead-excerpt {
  -webkit-line-clamp: 3;
}

.dp-lead-excerpt {
  margin: 0;
  color: var(--slax-text-muted);
  font-size: var(--slax-fs-body);
  line-height: 1.8;
}

.dp-lead-title a,
.dp-strip-title a {
  color: inherit;
  text-decoration: none;

  &:hover {
    color: var(--slax-accent);
  }

  &:focus-visible {
    outline: 2px solid var(--slax-accent);
    outline-offset: 2px;
    border-radius: 2px;
  }
}

// Sections
.dp-section {
  padding-top: 40px;

  & + .dp-section {
    border-top: 1px solid var(--slax-border);
  }
}

.dp-section-head {
  margin-bottom: 18px;

  h2 {
    margin: 0;
    font-family: var(--slax-font-serif);
    font-size: 24px;
    font-weight: 600;
  }

  p {
    margin: 6px 0 0;
    color: var(--slax-text-light);
    font-size: var(--slax-fs-aux);
  }
}

// More articles strip
.dp-strip {
  --fade-width: clamp(20px, 5%, 44px);

  display: grid;
  grid-auto-columns: minmax(240px, calc((100% - 3 * 20px) / 4));
  grid-auto-flow: column;
  gap: 20px;
  position: relative;
  margin: 0 0 -1px;
  padding: 0 0 30px;
  overflow-x: auto;
  list-style: none;
  scroll-snap-type: x mandatory;
  // Keep the snapped card clear of the fade.
  scroll-padding-inline: var(--fade-width);
  scrollbar-width: thin;
  scrollbar-color: transparent transparent;

  @media (forced-colors: none) {
    &.fade-left {
      --fade-left: var(--fade-width);
    }

    &.fade-right {
      --fade-right: var(--fade-width);
    }

    &.fade-left,
    &.fade-right {
      mask-image: linear-gradient(to right, transparent, currentColor var(--fade-left, 0px), currentColor calc(100% - var(--fade-right, 0px)), transparent);
    }
  }

  &.is-scrolling {
    scrollbar-color: var(--slax-border-strong) transparent;
  }

  @supports selector(::-webkit-scrollbar) {
    // Center the 11px drag target on the following section’s 1px divider.
    margin-bottom: -6px;
    scrollbar-width: auto;
    &,
    &.is-scrolling {
      scrollbar-color: auto;
    }

    // Keep a draggable hit area around the 3px thumb.
    &::-webkit-scrollbar {
      height: 11px;
    }

    &::-webkit-scrollbar-thumb {
      border-block: 4px solid transparent;
      border-radius: 6px;
      background: transparent padding-box;
    }

    &.is-scrolling::-webkit-scrollbar-thumb {
      background-color: var(--slax-border-strong);
    }

    @media (hover: hover) {
      &.is-scrolling::-webkit-scrollbar-thumb:hover {
        background-color: color-mix(in srgb, var(--slax-text) 28%, transparent);
      }
    }
  }

  // Only widen English cards on desktop so narrow screens still hint at horizontal scrolling.
  @media (min-width: 769px) {
    &[lang='en'] {
      grid-auto-columns: minmax(min(270px, 100%), calc((100% - 3 * 20px) / 4));
    }
  }

  // Narrow screens keep cards at a readable size and show the start of the next one
  @media (max-width: 768px) {
    grid-auto-columns: min(240px, 72%);
    gap: 14px;

    &[lang='en'] .dp-strip-item {
      container: article-strip-card / inline-size;
    }
  }
}

.dp-strip-item {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
  scroll-snap-align: start;

  &:nth-child(even) {
    --discovery-pulse-delay: -0.6s;
  }
}

.dp-strip-item .dp-story-meta {
  // The date and its separator wrap together beyond the single visible line.
  max-height: 1lh;
  overflow: clip;
  column-gap: 0;
  white-space: nowrap;

  .dp-attribution {
    display: flex;
    min-width: 0;
  }

  .dp-match,
  .dp-source {
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .dp-match {
    flex: none;
    max-width: calc(100% - 10px - 1em);
    margin-inline-end: 10px;
  }

  .dp-updated {
    flex: none;
    white-space: pre;
  }
}

.dp-strip-title {
  height: 1lh;
  margin: 0;
  font-size: var(--slax-fs-body);
  font-weight: 600;
  line-height: 1.5;
  overflow-wrap: anywhere;

  a {
    display: -webkit-box;
    overflow: hidden;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 1;

    &:focus-visible {
      outline: none;
      color: var(--slax-accent);
      text-decoration: underline;
    }
  }

  &.is-truncated:has(a:focus-visible) {
    a {
      -webkit-line-clamp: 2;
    }

    + .dp-story-meta {
      visibility: hidden;
    }
  }

  @media (hover: hover) {
    &.is-truncated:hover {
      a {
        -webkit-line-clamp: 2;
      }

      + .dp-story-meta {
        visibility: hidden;
      }
    }
  }
}

// Collection wall
.dp-wall-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

@media (max-width: 768px) {
  .dp-filter {
    flex-basis: 100%;
  }
}

.dp-wall {
  display: grid;
  // As many columns as fit, so the wall follows the window instead of fixed breakpoints
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 20px;

  @media (max-width: 768px) {
    grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
    gap: 14px;
  }

  @media (max-width: 600px) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }
}

.dp-no-match,
.dp-empty {
  padding: 48px 0;
  color: var(--slax-text-muted);
  text-align: center;

  h2 {
    margin: 0 0 8px;
    color: var(--slax-text);
    font-family: var(--slax-font-serif);
    font-size: var(--slax-fs-h2);
    font-weight: 500;
  }

  p {
    margin: 0;
  }
}

.dp-empty {
  padding-top: min(24svh, 168px);

  @media (max-width: 768px) {
    padding-top: min(16svh, 96px);
  }
}

.dp-no-match {
  button {
    margin-top: 16px;
    padding: 8px 14px;
    border: 1px solid var(--slax-border);
    border-radius: var(--slax-radius-sm);
    background: transparent;
    color: var(--slax-text-muted);
    cursor: pointer;

    &:hover {
      color: var(--slax-accent);
    }

    &:focus-visible {
      outline: 2px solid var(--slax-accent);
      outline-offset: 2px;
    }
  }
}

// Topic suggestions
.dp-suggest {
  margin-top: 56px;
  padding: 36px 32px;
  border-top: 1px solid var(--slax-border);
  text-align: center;

  h2 {
    margin: 0;
    font-family: var(--slax-font-serif);
    font-size: 24px;
    font-weight: 600;
  }

  @media (max-width: 768px) {
    margin-top: 40px;
    padding: 28px 18px;
  }
}

.dp-suggest-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 12px;
  margin-top: 20px;

  .dp-empty & {
    margin-top: 32px;
  }

  .dp-button {
    white-space: normal;
    text-align: center;
  }
}
</style>
