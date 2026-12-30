import { ensureWebWranglerConfig, warnIfApiConfigMissing, writeWebBuildConfig } from './config/backend-binding'
import { backendStateV3 } from './config/backend-path'
import { getDWebConfig, getEnv } from './config/env'
import { scopedPdfStyles } from './config/pdf-assets'

import { emailLoginStartupScript } from './app/utils/emailLinkAuth'
import { readerStartupScript } from './app/utils/readerStartup'

import { writeBuildAssetNotFound, writeBuildAssetsIndex } from '../../tooling/build-assets.mjs'
import { createPowerSyncAssetBuild } from '../../tooling/powersync-assets.mjs'
import { POWER_SYNC_WORKER_GENERATION } from './app/local-first/version'
import pkg from './package.json'
import replace from '@rollup/plugin-replace'
import { fileURLToPath } from 'url'
import wasm from 'vite-plugin-wasm'

const powerSyncAssets = createPowerSyncAssetBuild()

const env = getEnv()
console.log('Current env is:', env)

const envConfig = getDWebConfig()

// Generate an isolated projection of the API's public bindings. This keeps Web
// builds independent from a sibling backend checkout and never mutates tracked config.
const isDevServer = process.argv.includes('dev') || process.argv.includes('ssr:dev')
const useLocalApiBindings = isDevServer || process.env.SLAX_WEB_LOCAL_BINDINGS === '1'
const webBinding = ensureWebWranglerConfig({ local: useLocalApiBindings })
warnIfApiConfigMissing(webBinding, isDevServer)
const backendPersistDir = isDevServer ? backendStateV3() : undefined
const enableDevServiceWorker = isDevServer && ['1', 'true'].includes(`${process.env.ENABLE_DEV_SW || ''}`.toLowerCase())

if (isDevServer) {
  console.log(`[pwa] development service worker ${enableDevServiceWorker ? 'enabled' : 'disabled'} (ENABLE_DEV_SW=${process.env.ENABLE_DEV_SW || 'unset'})`)
}

type SlaxEnv = 'development' | 'preview' | 'beta' | 'production'

interface EnvProfile {
  /** favicon：测试环境用带 .d 的图标做区分 */
  favicon: string
  /** 是否生成 sourcemap */
  sourcemap: boolean
  /** 是否压缩产物（true 走 esbuild minify） */
  minify: boolean
  /** 是否在构建时移除 console/debugger */
  dropConsole: boolean
  /** 是否允许搜索引擎索引 */
  indexable: boolean
  /** PWA 运行模式 */
  pwaMode: 'production' | 'development'
  /** Service Worker 源文件名 */
  swFilename: 'sw_dev.ts' | 'sw_prod.ts'
  /** 是否启用真实 GTM（false 走 mock） */
  enableGtm: boolean
  /**
   * 插件 ext-bridge 允许嵌入的 chrome-extension ID（CSP frame-ancestors + EXTENSION_BRIDGE_IDS）。
   * 必须与 apps/slax-reader-extensions/wxt.config.ts 里 EXTENSION_KEYS[env] 派生出的扩展 ID 一一对应，
   * 否则本地/beta/preview 的 offscreen bridge iframe 会被 CSP 直接拦截、永远拿不到 PowerSync 同步结果。
   */
  extensionBridgeId: string
  /** Basin Pipelines stream for client error records; empty disables collection. */
  clientErrorIngestUrl: string
  /** Asset mirror raced against the page origin on /speedtest only; empty disables the race. */
  assetMirrorUrl: string
}

// 所有「跟环境相关」的构建期决策都集中在这张表里：一个环境一列，所见即所得。
// 新增环境只需补一列；config 主体只引用 profile.xxx，不再出现 isDev/isPreview 派生布尔。
const ENV_PROFILES: Record<SlaxEnv, EnvProfile> = {
  development: {
    favicon: '/favicon.d.ico',
    sourcemap: true,
    minify: false,
    dropConsole: false,
    indexable: false,
    pwaMode: 'development',
    swFilename: 'sw_dev.ts',
    enableGtm: false,
    extensionBridgeId: 'jgaccepfhchlnpggghoodnklcfcbhhlh',
    clientErrorIngestUrl: '',
    assetMirrorUrl: ''
  },
  preview: {
    favicon: '/favicon.d.ico',
    sourcemap: true,
    minify: false,
    dropConsole: false,
    indexable: true,
    pwaMode: 'production',
    swFilename: 'sw_prod.ts',
    enableGtm: true,
    extensionBridgeId: 'nkgkjnjkolpeiodphchpjiggkiciinik',
    clientErrorIngestUrl: 'https://b074a7024a724161aa7fef982e585f88.ingest.cloudflare.com',
    assetMirrorUrl: ''
  },
  beta: {
    favicon: '/favicon.ico',
    sourcemap: true,
    minify: true,
    dropConsole: false,
    indexable: true,
    pwaMode: 'production',
    swFilename: 'sw_prod.ts',
    enableGtm: true,
    extensionBridgeId: 'bfkggphckdjelkonpoaepppkcecikclp',
    clientErrorIngestUrl: 'https://b4923d0c3dcf453ea945e37d23a3d1cd.ingest.cloudflare.com',
    assetMirrorUrl: ''
  },
  production: {
    favicon: '/favicon.ico',
    sourcemap: false,
    minify: true,
    dropConsole: true,
    indexable: true,
    pwaMode: 'production',
    swFilename: 'sw_prod.ts',
    enableGtm: true,
    extensionBridgeId: 'gdnhaajlomjkhahnmiijphnodkcfikfd',
    clientErrorIngestUrl: 'https://b4923d0c3dcf453ea945e37d23a3d1cd.ingest.cloudflare.com',
    assetMirrorUrl: 'https://r-aws.slax.com'
  }
}

const profile = ENV_PROFILES[env] ?? ENV_PROFILES.development
const embeddedAgreements = ['/en/terms', '/zh/terms', '/en/privacy', '/zh/privacy']
const themedAgreements = embeddedAgreements.flatMap(path => [`${path}/app-light`, `${path}/app-dark`])

// 站点根 URL（结构化/OG 用）
const siteBaseUrl = `${(envConfig.PUBLIC_BASE_URL as string) || ''}`.replace(/\/$/, '')
const loginAssetPreloads: string[] = []
const articleKatexStyles = { file: '' }

// 首页 ssr:false 空壳，结构化
// 数据须静态注入 app.head
const homeStructuredData = JSON.stringify({
  '@context': 'https://schema.org',
  '@graph': [
    { '@type': 'WebSite', name: 'Slax Reader', alternateName: 'Slax Reader Web Client', url: `${siteBaseUrl}/` },
    {
      '@type': 'WebApplication',
      name: 'Slax Reader Web Client',
      url: `${siteBaseUrl}/`,
      applicationCategory: 'ProductivityApplication',
      operatingSystem: 'Any',
      browserRequirements: 'Requires JavaScript',
      sameAs: ['https://slax.com/reader']
    }
  ]
})

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  $meta: {
    name: 'slax-reader-dweb'
  },
  content: {
    experimental: {
      sqliteConnector: 'native'
    },
    database: {
      type: 'd1',
      bindingName: 'DB'
    }
  },
  devtools: { enabled: true },
  css: [
    fileURLToPath(new URL('./styles/theme.css', import.meta.url)),
    fileURLToPath(new URL('./styles/global.scss', import.meta.url)),
    fileURLToPath(new URL('./app/assets/styles/fork.tokens.css', import.meta.url))
  ],
  alias: {
    '@': fileURLToPath(new URL('./app', import.meta.url)),
    '@images': fileURLToPath(new URL('./app/assets/images', import.meta.url)),
    '@internal/images': fileURLToPath(new URL('./app/assets/images', import.meta.url))
  },

  app: {
    head: {
      meta: [
        {
          name: 'viewport',
          content: 'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no'
        },
        {
          charset: 'utf-8'
        },
        { name: 'description', content: 'Use Slax Reader right in your browser. Sign in to continue reading.' },
        { property: 'og:title', content: 'Slax Reader Web Client' },
        { property: 'og:description', content: 'Use Slax Reader right in your browser — no installation required.' },
        { property: 'og:type', content: 'website' },
        { property: 'og:site_name', content: 'Slax Reader' },
        { property: 'og:url', content: `${siteBaseUrl}/` }
      ],
      // 站点级默认，SSR 页各自 useSeoMeta 覆盖
      title: 'Slax Reader Web Client',
      link: [
        {
          rel: 'icon',
          type: 'image/png',
          href: profile.favicon
        },
        // 其余页面各自 useSeoMeta 覆盖 canonical；根路径无独立页面组件（由 [...slug].vue 空壳兜底），故这里单独兜底
        { rel: 'canonical', href: `${siteBaseUrl}/` }
      ],
      style: [],
      script: [
        { key: 'email-login-startup', innerHTML: emailLoginStartupScript, tagPriority: 'critical', 'data-cfasync': 'false' },
        { key: 'reader-startup', innerHTML: readerStartupScript, tagPriority: 'critical', 'data-cfasync': 'false' },
        { type: 'application/ld+json', innerHTML: homeStructuredData }
      ]
    },
    rootId: 'slax-reader-dweb',
    viewTransition: true,
    pageTransition: { name: 'page', mode: 'out-in' },
    layoutTransition: { name: 'layout', mode: 'out-in' }
  },
  components: {
    dirs: [
      {
        path: '@/components/global',
        global: true
      }
    ]
  },

  modules: [
    './modules/dweb-dev-performance',
    '@pinia/nuxt',
    'pinia-plugin-persistedstate/nuxt',
    '@nuxtjs/i18n',
    '@vueuse/nuxt',
    '@unocss/nuxt',
    '@nuxt/content',
    '@nuxtjs/color-mode',
    '@nuxtjs/turnstile',
    'nuxt-og-image',
    'nuxt-schema-org',
    '@nuxtjs/robots',
    '@nuxtjs/sitemap',
    'nuxt-site-config',
    '@vite-pwa/nuxt',
    '@nuxt/scripts',
    'nitro-cloudflare-dev'
  ],
  // 主题状态由 @nuxtjs/color-mode 管理，双输出 `<html class="dark" data-slax-theme="dark">`
  //   - classSuffix: '' 让生成的类名为 'dark' / 'light' / 'eink'，兼容现有 dark:'class' 与既有 dark: 类
  //   - dataValue: 'slax-theme' 让 data 属性名是 data-slax-theme，避开 daisyUI / Tailwind dark mode 等公网 data-theme 命名空间冲突
  //   - storageKey: 'slax-color-mode' 使用项目私有 localStorage key
  colorMode: {
    preference: 'light',
    fallback: 'light',
    classSuffix: '',
    dataValue: 'slax-theme',
    storageKey: 'slax-color-mode',
    // cookie 让 SSR 读到真实偏好
    // 避免刷新时存储值来回跳变
    storage: 'cookie'
  },

  // workaround for @unocss/nuxt v66 with Nuxt 4: 模块内的 cssnano 配置覆盖只检查 Nuxt 3
  // 详见 https://github.com/unocss/unocss/pull/5200
  postcss: {
    plugins: {
      cssnano: {
        preset: [
          'default',
          {
            mergeRules: false,
            normalizeWhitespace: false,
            discardComments: false
          }
        ]
      }
    }
  },

  i18n: {
    strategy: 'no_prefix',
    locales: [
      { code: 'zh', iso: 'zh-CN', file: 'zh.json' },
      { code: 'en', iso: 'en-US', file: 'en.json' }
    ],
    defaultLocale: 'en',
    langDir: '../i18n/locales/',
    experimental: { prerenderMessages: true }
  },

  future: {
    compatibilityVersion: 4
  },

  runtimeConfig: {
    loginAssetPreloads: [] as string[],
    articleKatexStyles: { file: '' },
    loginLocalePreloads: [] as string[],
    assetMirrorUrl: profile.assetMirrorUrl,
    public: {
      PUBLIC_BASE_URL: '',
      AUTH_BASE_URL: '',
      COOKIE_DOMAIN: '',
      COOKIE_TOKEN_NAME: '',
      SHARE_BASE_URL: '',
      DWEB_API_BASE_URL: '',
      GOOGLE_OAUTH_CLIENT_ID: '',
      ...envConfig,
      EXTENSION_BRIDGE_IDS: profile.extensionBridgeId,
      CLIENT_ERROR_INGEST_URL: process.env.CLIENT_ERROR_INGEST_URL ?? profile.clientErrorIngestUrl,
      appVersion: pkg.version || '',
      // 暴露构建环境名（development/preview/beta/production），供运行时判定是否为测试环境
      slaxEnv: env
    }
  },

  sourcemap: false,
  vite: {
    plugins: [wasm(), scopedPdfStyles()],
    // @powersync/web spawns a web worker that itself uses dynamic import()
    // (code-splitting). Rollup forbids iife/umd (Vite's default worker.format)
    // for code-splitting worker bundles, so we force ES module workers. The
    // worker also relies on WASM + top-level await, hence the same plugins.
    // ES module workers support top-level await natively, so we only add the
    // wasm plugin here — including vite-plugin-top-level-await in the worker
    // build trips an esbuild destructuring transform error.
    worker: {
      format: 'es',
      plugins: () => [wasm(), powerSyncAssets.plugin()],
      // Worker 入口 URL 是 SharedWorker 的身份标识；同一版本保持稳定，
      // 让不同标签页连接同一个 Worker。内部 chunk 仍使用内容哈希。
      rollupOptions: {
        output: {
          // Worker URL 由独立版本控制，数据库文件版本不受影响。
          entryFileNames: `_nuxt/[name]-${POWER_SYNC_WORKER_GENERATION}.js`
        }
      }
    },
    build: {
      // Keep in sync with the "browserslist" field in apps/web/package.json, which
      // gives autoprefixer the same target set this drives for Lightning CSS.
      target: 'es2022',
      sourcemap: profile.sourcemap,
      minify: profile.minify ? 'esbuild' : false
    },

    esbuild: profile.dropConsole ? { drop: ['console', 'debugger'] } : undefined,
    optimizeDeps: {
      include: [
        'ua-parser-js',
        'dompurify',
        'highlight.js',
        'markdown-it',
        '@vscode/markdown-it-katex',
        'zod',
        'easy-dom2img',
        'markmap-common',
        'markmap-lib',
        'markmap-view',
        'jszip',
        '@powersync/vue',
        '@vueuse/integrations/useCookies',
        'virtua/vue',
        'canvas-confetti',
        // 支付组件 PlanPayment.vue 用到；不预置会在 dev 首次 warmup 中途被运行时发现，
        // 触发依赖重新预构建 + 整页 reload，把已 transform 的成果冲掉重来。
        '@stripe/stripe-js',
        // packages/frontend-utils/src/parse.ts 用到；同样会被运行时发现触发 reload。
        'markdown-it-cjk-friendly',
        // Avoid rebuilding dependencies during the first PDF reader navigation.
        'pdfjs-dist/legacy/build/pdf.mjs',
        'pdfjs-dist/web/pdf_viewer.mjs'
      ],
      exclude: ['@journeyapps/wa-sqlite', '@powersync/web']
    }
  },
  nitro: {
    cloudflareDev: {
      configPath: webBinding.generatedConfigPath,
      persistDir: backendPersistDir
    },
    publicAssets: [
      ...['cmaps', 'standard_fonts', 'wasm'].map(name => ({ dir: fileURLToPath(new URL(`./node_modules/pdfjs-dist/${name}/`, import.meta.url)), baseURL: `/pdfjs/${name}`, maxAge: 31536000 })),
      {
        dir: 'public',
        baseURL: '/',
        maxAge: 0
      }
    ],
    preset: 'cloudflare-pages',
    rollupConfig: {
      plugins: [{
        name: 'slax-pages-yoga-wasm',
        transform(code, id) {
          if (!id.endsWith('/satori/yoga.wasm?module')) return
          // workerd cannot evaluate unwasm's nested top-level dynamic import.
          const binding = code.match(/^\s*const _mod = await import\(("[^"]+")\)\.then\(r => r\.default \|\| r\);\s*export default _mod;\s*$/)
          if (binding) return { code: `export { default } from ${binding[1]};`, map: { mappings: '' } }
        }
      }]
    },
    output: {
      dir: 'dist'
    },
    prerender: {
      // 留空使 sitemap 走运行时
      // 否则合集源构建期取不到→空
      routes: [],
      autoSubfolderIndex: false,
      crawlLinks: true,
      failOnError: true
    },
    routeRules: {
      // Embedded documents are static. Hydrating the global locale can replace an existing Web language cookie.
      ...Object.fromEntries(embeddedAgreements.map(path => [path, { ssr: true, prerender: true, noScripts: true }])),
      ...Object.fromEntries(themedAgreements.map(path => [path, { ssr: true, prerender: true, noScripts: true, robots: false }])),
      '/delete-account-notice/app': { ssr: true, prerender: false, streaming: false, robots: false },
      '/subscription/inapp-purchase': { streaming: false },
      '/.well-known/apple-app-site-association': {
        headers: { 'content-type': 'application/json' }
      },
      '/.well-known/assetlinks.json': {
        headers: { 'content-type': 'application/json' }
      },
      '/x/ext-bridge': {
        ssr: false,
        prerender: false,
        headers: { 'content-security-policy': `frame-ancestors chrome-extension://${profile.extensionBridgeId}` }
      },
      '/x/ext-bridge/': {
        ssr: false,
        prerender: false,
        headers: { 'content-security-policy': `frame-ancestors chrome-extension://${profile.extensionBridgeId}` }
      },
      // Prerendered like /login; the speedtest-race plugin writes the asset race into this page only.
      '/speedtest': { ssr: false, prerender: true, robots: false },
      // i18n 为 no_prefix 策略，/en /zh 不再是有效路由，统一重定向回首页
      '/en': { redirect: '/' },
      '/zh': { redirect: '/' },
      ...['/', '/bookmarks', '/onboarding', '/user', '/login', '/guide', '/auth'].reduce(
        (rules, route) => {
          rules[route] = { ssr: false, prerender: true }
          return rules
        },
        {} as Record<string, { ssr: false; prerender: true }>
      ),
      ...['/', '/bookmarks', '/onboarding', '/user', '/login', '/guide', '/auth'].reduce(
        (rules, route) => {
          rules[route] = { ssr: false, prerender: true }
          return rules
        },
        {} as Record<string, { ssr: false; prerender: true }>
      ),
      ...['/bookmarks/**', '/import-failures'].reduce(
        (rules, route) => {
          rules[route] = { ssr: false, prerender: false }
          return rules
        },
        {} as Record<string, { ssr: false; prerender: false }>
      ),
      ...['/*-reader'].reduce(
        (rules, route) => {
          rules[route] = { ssr: true, prerender: false }
          return rules
        },
        {} as Record<string, { ssr: true; prerender: false }>
      ),
      // dashboard 的鉴权 middleware 会在异步请求后决定 404，暂不流式提交响应。
      '/dashboard': { ssr: true, prerender: false, streaming: false },
      ...['/s/**'].reduce(
        (rules, route) => {
          rules[route] = { ssr: true, prerender: false }
          return rules
        },
        {} as Record<string, { ssr: true; prerender: false }>
      ),
      ...['/privacy', '/terms', '/how-do-i-delete-my-account', '/delete-account-notice'].reduce(
        (rules, route) => {
          rules[route] = { ssr: true, prerender: true }
          return rules
        },
        {} as Record<string, { ssr: true; prerender: true }>
      ),
      // 条款页不参与排名：GSC 2026-09 /terms 97 次曝光、排名 5.6、0 点击，只是在品牌词上分走曝光。
      '/terms': { ssr: true, prerender: true, robots: false },
      // robots.txt 保持预渲染
      '/robots.txt': { prerender: true },
      // 分享页会在异步取数后追加响应头，且当前边缘缓存只接收完整字符串 HTML。
      '/b/**': { ssr: true, prerender: false, streaming: false },
      // 公开合集页 SSR：首屏出数、服务端判 is_owner
      // /c/:id/:cid 一并 SSR，旧链 302 直跳生效
      // 合集页会在异步取数后决定 302/404/502，须保持 buffered renderer。
      '/c/:id': { ssr: true, prerender: false, streaming: false },
      '/c/:id/:cid': { ssr: true, prerender: false, streaming: false },
      '/cp/:code': { ssr: true, prerender: false, streaming: false },
      '/cp/:code/:uuid': { ssr: true, prerender: false, streaming: false },
      '/zh/cp/:code': { ssr: true, prerender: false, streaming: false },
      '/zh/cp/:code/:uuid': { ssr: true, prerender: false, streaming: false },
      '/en/cp/:code': { ssr: true, prerender: false, streaming: false },
      '/en/cp/:code/:uuid': { ssr: true, prerender: false, streaming: false },
      // Public Discover page: data in the first render; a failed load becomes 502.
      '/zh/discovery': { ssr: true, prerender: false, streaming: false },
      '/zh/c/:id': { ssr: true, prerender: false, streaming: false },
      '/zh/c/:id/:cid': { ssr: true, prerender: false, streaming: false },
      '/zh/b/**': { ssr: true, prerender: false, streaming: false },
      '/en/discovery': { ssr: true, prerender: false, streaming: false },
      '/en/c/:id': { ssr: true, prerender: false, streaming: false },
      '/en/c/:id/:cid': { ssr: true, prerender: false, streaming: false },
      '/en/b/**': { ssr: true, prerender: false, streaming: false },
      '/discovery': { ssr: true, prerender: false, streaming: false }
    },
    cloudflare: {
      // Write the selected public bindings to dist/wrangler.toml in the Nitro compiled hook.
      deployConfig: false,
      // 关闭 Nitro 的 unenv hybrid node 兼容：开启时 Nitro 会向生成的
      // dist/_worker.js/wrangler.json 强制写入 `no_nodejs_compat_v2`，
      // 使运行时退回 Node v1，导致 worker 里的 `import "node:buffer"` 报
      // “No such module node:buffer”。改为依赖运行时自带的 nodejs_compat v2
      // （由 wrangler.toml 里较新的 compatibility_date 自动启用）。
      nodeCompat: false,
      pages: {
        routes: {
          include: [
            '/s/*',
            '/b/*',
            '/c/*',
            '/cp/*',
            '/zh/cp/*',
            '/en/cp/*',
            '/zh/discovery',
            '/zh/c/*',
            '/zh/b/*',
            '/en/discovery',
            '/en/c/*',
            '/en/b/*',
            '/discovery',
            '/api/content/*',
            '/api/collection/*',
            '/api/discovery',
            '/api/auth/session',
            '/*-reader',
            '/dashboard',
            '/dashboard/**',
            '/_og/d/*',
            '/_og/r/*',
            '/sitemap.xml',
            '/sitemap_index.xml',
            '/__sitemap__/*',
            '/api/__sitemap__/*'
          ]
        }
      }
    }
  },
  turnstile: {
    siteKey: `${envConfig.TURNSTILE_SITE_KEY || ''}`
  },
  experimental: {
    sharedPrerenderData: false,
    ssrStreaming: true,
    checkOutdatedBuildInterval: false,
    // Keep chunk events for failed-route recovery without reloading on navigation after a deployment.
    emitRouteChunkError: 'manual'
  },
  robots: {
    sitemap: [`/sitemap.xml`],
    groups: [
      {
        allow: [],
        disallow: ['/bookmarks', '/onboarding', '/user', '/login', '/guide', '/auth', '/dashboard']
      }
    ],
    credits: false
  },
  site: {
    enabled: true,
    indexable: profile.indexable,
    url: envConfig.PUBLIC_BASE_URL as string,
    name: 'Slax Reader: Read Smarter, Save Forever'
  },
  sitemap: {
    enabled: true,
    minify: true,
    // 关闭：否则用生成时刻当
    // lastmod，每次请求都变
    autoLastmod: false,
    cacheMaxAgeSeconds: 3600,
    sitemaps: {
      home: {
        // 无可靠变更时间，不造 lastmod
        urls: () => [{ loc: '/' }, ...['/discovery', '/zh/discovery', '/en/discovery'].map(loc => ({ loc, changefreq: 'daily' as const, priority: 0.8 }))]
      },
      collection: {
        sources: ['/api/__sitemap__/collections']
      }
    }
  },
  schemaOrg: {
    enabled: true,
    identity: {
      type: 'Organization',
      name: 'Slax Reader',
      logo: `${envConfig.PUBLIC_BASE_URL || ''}/logo.png`,
      url: `${envConfig.PUBLIC_BASE_URL || ''}`,
      sameAs: ['https://x.com/SlaxReader', 'https://t.me/slax_app', 'https://github.com/slax-lab/slax-reader', 'https://x.com/wulujia'],
      contactPoint: [
        {
          email: 'reader@slax.com',
          contactType: 'customer support'
        }
      ]
    }
  },
  ogImage: {
    enabled: true,
    fontSubsets: ['latin', 'chinese-simplified']
  },
  pwa: {
    mode: profile.pwaMode,
    manifest: {
      id: 'com.app.slax_reader',
      name: 'Slax Reader',
      short_name: 'slax-reader',
      description: 'Simple reading, relax thinking',
      theme_color: '#F5F5F3',
      start_url: '/bookmarks',
      display_override: ['fullscreen', 'minimal-ui'],
      icons: [
        {
          src: 'pwaicon@192.png',
          sizes: '192x192',
          type: 'image/png'
        },
        {
          src: 'pwaicon@512.png',
          sizes: '512x512',
          type: 'image/png'
        }
      ]
    },
    scope: '/',
    // 关闭按 route rules 全局注入 manifest：改由 default 布局里仅在 inbox 渲染 <NuxtPwaAssets/>,
    // 使「安装」入口只出现在 inbox（详情页不暴露 manifest，避免安装后启动页变成详情页）
    registerWebManifestInRouteRules: false,
    srcDir: './service-worker',
    filename: profile.swFilename,
    strategies: 'injectManifest',
    registerType: 'autoUpdate',
    // Only pwa-register.client.ts registers the worker so activation cannot force a reload.
    injectRegister: false,
    client: { registerPlugin: false },
    includeManifestIcons: false,
    injectManifest: {
      maximumFileSizeToCacheInBytes: 10000000,
      // WASM 网络加载，避免将 PowerSync 二进制与不同 JS/runtime 版本绑定缓存。
      globPatterns: ['**/*.{ico,png,jpg,jpeg,svg,gif,webp,woff,woff2}'],
      buildPlugins: {
        rollup: [
          replace({
            preventAssignment: true,
            values: {
              'process.env.__DWEB_API_BASE_URL__': `"${envConfig.DWEB_API_BASE_URL}"`
            }
          })
        ]
      }
    },
    devOptions: {
      // 默认关闭以免缓存干扰日常 HMR；调试 PWA 时使用 ENABLE_DEV_SW=true pnpm dev:dweb。
      enabled: enableDevServiceWorker,
      type: 'module'
    }
  },
  hooks: {
    'build:manifest': manifest => {
      const visited = new Set<string>()
      const files = new Set<string>()
      const collect = (key: string) => {
        const chunk = manifest[key]
        if (!chunk || visited.has(key)) return
        visited.add(key)
        if (chunk.file && /\.(?:m?js|css)$/.test(chunk.file)) files.add(chunk.file)
        for (const css of chunk.css ?? []) files.add(css)
        for (const dep of chunk.imports ?? []) collect(dep)
      }

      // Nuxt already emits hints for the entry graph.
      for (const [key, chunk] of Object.entries(manifest)) {
        if (chunk.isEntry) collect(key)
      }
      const entryFiles = new Set(files)
      files.clear()
      collect('pages/login.vue')
      loginAssetPreloads.splice(0, loginAssetPreloads.length, ...[...files].filter(file => !entryFiles.has(file)))
      for (const chunk of Object.values(manifest)) {
        chunk.prefetch = false
        // The article or Markdown panel adds this link when it needs the styles.
        if (/^katex\.[\w-]+\.css$/.test(chunk.file)) {
          chunk.preload = false
          articleKatexStyles.file = chunk.file
        }
      }
      if (!articleKatexStyles.file) throw new Error('Missing KaTeX stylesheet in the client build manifest')
    },
    'nitro:init': nitro => {
      if (nitro.options.dev) return
      const loginLocalePreloads = nitro.options.prerender.routes.filter(path =>
        /^\/_i18n\/[a-f0-9]+\/[a-zA-Z0-9-]+\/messages\.json$/.test(path)
      )
      nitro.options.runtimeConfig.loginAssetPreloads = loginAssetPreloads
      nitro.options.runtimeConfig.articleKatexStyles = articleKatexStyles
      nitro.options.runtimeConfig.loginLocalePreloads = loginLocalePreloads
      // The prerenderer creates a separate Nitro instance from its own config.
      nitro.hooks.hook('prerender:config', config => {
        config.runtimeConfig = { ...config.runtimeConfig, loginAssetPreloads, loginLocalePreloads, articleKatexStyles }
      })
      // Register on Nitro itself, after the Pages preset's output writers.
      nitro.hooks.hook('compiled', async nitro => {
        await powerSyncAssets.write(nitro.options.output.publicDir)
        // After the PowerSync index, so it is excluded; later releases recover old pages' assets from it.
        await writeBuildAssetsIndex(nitro.options.output.publicDir)
        await writeBuildAssetNotFound(nitro.options.output.publicDir)
        writeWebBuildConfig(webBinding)
      })
    },
    'vite:extendConfig': (config, { isClient }) => {
      // @nuxtjs/mdc 仍生成 pnpm 的 `parent > child` optimizeDeps 语法，Vite 8 无法解析。
      if (isClient && config.optimizeDeps?.include) {
        config.optimizeDeps.include = config.optimizeDeps.include.filter(dep => !dep.startsWith('@nuxtjs/mdc > '))
      }
    }
  },
  scripts: {
    registry: {
      googleTagManager: profile.enableGtm
        ? {
            id: `${envConfig.GTM_CONTAINER_ID || ''}`
          }
        : 'mock'
    }
  },
  compatibilityDate: '2024-09-24'
})
