import { acquisitionUtmQuery } from '~/utils/acquisitionAttribution'
import { localizedAgreementPath } from '~/utils/agreementRoutes'
import { readStringCookie } from '~/utils/authCookie'
import { isProviderLinkState } from '~/utils/providerLink'
import { publicPath } from '~/utils/publicLanguage'

import { isServer } from '@commons/frontend-utils/is'
import { EMAIL_LOGIN_PATH, EMAIL_LOGIN_WEB_PATH } from '@slax-reader/contracts/email-auth'
import { useCookies } from '@vueuse/integrations/useCookies'

const cookies = useCookies()
export default defineNuxtRouteMiddleware((to, from) => {
  if (isServer) {
    return
  }

  if (to.path === EMAIL_LOGIN_PATH || to.path === EMAIL_LOGIN_WEB_PATH) return

  if (to.path === '/auth' && isProviderLinkState(to.query.state)) return

  const isAnchorLink = to.path === from.path && to.hash !== from.hash
  // A bypassed root must reach login or reload with a session before the Inbox can mount.
  const isBypassedRoot = to.path === '/' && useNuxtApp().$powersyncPublicBypass

  if (isAnchorLink && !isBypassedRoot) {
    return
  }

  const isFromAuth = from.fullPath.indexOf('/auth') !== -1
  const isToAuth = to.fullPath.indexOf('/auth') !== -1
  const isToLogin = to.fullPath.indexOf('/login') !== -1
  // 公开白名单：按 path 前缀匹配，避免 query/子串误命中
  const authWhiteList = [
    '/privacy',
    '/terms',
    '/guide',
    '/speedtest',
    '/s',
    '/b/',
    '/c/',
    '/discovery',
    '/download',
    '/contact',
    '/pricing',
    '/how-do-i-delete-my-account',
    '/delete-account-notice',
    '/x/ext-bridge'
  ]
  const isToAuthWhiteList =
    publicPath.test(to.path) ||
    localizedAgreementPath.test(to.path) ||
    /^\/[^/]+-reader\/?$/.test(to.path) || // [blogger]-reader 博主页
    authWhiteList.some(p => (p.endsWith('/') ? to.path.startsWith(p) : to.path === p || to.path.startsWith(`${p}/`)))

  const isSharePage = /(^|\/)b\/[^/]+\/?$/.test(to.path)

  const ignoreAuth = isToAuthWhiteList || isSharePage
  const needAuth = !readStringCookie(useNuxtApp().$config.public.COOKIE_TOKEN_NAME, cookies)

  if (needAuth) {
    if (isBypassedRoot || (!ignoreAuth && !isToLogin && !isFromAuth)) {
      const queryParams: Record<string, string> = {
        redirect: encodeURIComponent(to.fullPath ? `${location.origin}${to.fullPath}` : location?.href),
        ...acquisitionUtmQuery(to.query)
      }

      const queryStr = Object.keys(queryParams)
        .map(key => `${key}=${queryParams[key]}`)
        .join('&')

      return navigateTo(`/login${queryStr ? `?${queryStr}` : ''}`)
    }
  } else {
    if (!isBypassedRoot && (isToLogin || isToAuth)) {
      const redirectUrl = to.query.redirect as string
      if (redirectUrl) {
        return navigateTo(decodeURIComponent(redirectUrl), { external: true })
      }

      return navigateTo('/bookmarks')
    }
  }
})
