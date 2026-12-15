import { configuredCookieName, readStringCookie } from './authCookie'
import { clientErrorContext, noteApiFailure, noteApiSuccess, recentHostTiming } from './clientErrorContext'
import { useClientErrorLog } from './clientErrorLog'
import { isClient, isServer } from '@commons/frontend-utils/is'
import { type FetchOptions, FetchRequest, type FetchResult, RequestError, RequestMethodType } from '@commons/frontend-utils/request'
import { BOOKMARK_TRANSLATION_PATH } from '@slax-reader/contracts/bookmark-translation'
import { RESTMethodPath } from '@slax-reader/contracts/const'
import { ErrorName } from '@slax-reader/contracts/errors'
import { useCookies } from '@vueuse/integrations/useCookies'
import Toast, { ToastType } from '~/components/Toast'

let requestInstance: FetchRequest | null = null
let clientDeviceId = ''

class ClientRequest extends FetchRequest {
  override async fetchRequest(options: FetchOptions): Promise<Response> {
    const response = (await super.fetchRequest(options)) as Response
    if (!options.stream || response.ok || (options.url !== RESTMethodPath.BOOKMARK_OVERVIEW && options.url !== BOOKMARK_TRANSLATION_PATH)) return response

    // Non-enumerable, so the failure observer can read the status and Ray ID without the response being serialized.
    const withResponse = (error: unknown) => {
      if (typeof error === 'object' && error !== null) Object.defineProperty(error, 'response', { value: response, enumerable: false, configurable: true })
      return error
    }
    // Non-401 HTTP errors throw here. A 401 returns a session-rejection result.
    let failure: Awaited<ReturnType<typeof this.handleResult>>
    try {
      failure = await this.handleResult(response)
    } catch (error) {
      throw withResponse(error)
    }
    await this.options.responseInterceptors?.(failure)
    throw withResponse(new RequestError({ code: response.status, name: ErrorName.UNAUTHORIZED, message: failure.message }))
  }
}

class ServerRequest extends FetchRequest {
  override async fetchRequest(options: FetchOptions) {
    const { url, query, body, headers, method, stream } = options
    if (method !== RequestMethodType.get || stream) {
      throw Error('Server not support other method')
    }

    const result = await fetch(this.combineUrlWithQuery(url, query), {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...headers
      },
      body: body ? (body instanceof File ? body : JSON.stringify(body)) : undefined
    })

    return result
  }
}

export const request = () => {
  if (!requestInstance) {
    const baseUrl = useRuntimeConfig().public.DWEB_API_BASE_URL as string
    requestInstance = new (isClient ? ClientRequest : ServerRequest)({
      baseUrl,
      requestInterceptors: async options => {
        const token = getUserToken()
        options.headers = {
          ...getClientEventHeaders(),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(options.headers ?? {})
        }
        return options
      },
      responseInterceptors: async <T = unknown>(response: FetchResult<unknown>) => {
        if (response.status === 401) {
          await useAuth().clearAuth()
          await navigateTo('/login')
        } else if (response.status === undefined || response.status < 400) {
          noteApiSuccess()
        }

        return response as FetchResult<T>
      },
      onFailure: failure => {
        try {
          if (isServer || failure.cancelled) return
          if (failure.status !== undefined && failure.status < 500) return
          const base = String(useRuntimeConfig().public.DWEB_API_BASE_URL || '')
          let host: string | undefined
          try {
            host = new URL(base).hostname
          } catch {
            host = undefined
          }
          const path = failure.url.split(/[?#]/)[0] || failure.url
          const net = recentHostTiming(host)
          const properties = {
            source: 'api',
            method: failure.method,
            path,
            ...(failure.status !== undefined ? { status: failure.status } : {}),
            ...(failure.ray ? { ray: failure.ray } : {}),
            phase: 'request',
            ...clientErrorContext(),
            consecutive_failures: noteApiFailure(),
            ...(net ? { net } : {})
          }
          const message =
            failure.status !== undefined ? `${failure.method.toUpperCase()} ${path} failed (${failure.status})` : `${failure.method.toUpperCase()} ${path} network failure`
          // A 5xx body is often an HTML error page whose parse error says nothing about the request, so a
          // response failure is named by the request; a network failure keeps the browser's own error.
          const error = failure.status === undefined && failure.error instanceof Error ? failure.error : Object.assign(new Error(message), { name: 'ApiRequestError' })
          useClientErrorLog().capture('network', error, properties)
        } catch {
          // Diagnostics must not change request behavior.
        }
      },
      errorInterceptors: error => {
        if (isServer || (error instanceof RequestError && error.code === 401 && error.name === ErrorName.UNAUTHORIZED)) {
          return error
        }

        if (error instanceof RequestError && error.message) {
          Toast.showToast({
            text: error.message,
            type: ToastType.Error
          })
        } else {
          Toast.showToast({
            text: `${error}`,
            type: ToastType.Error
          })
        }
      }
    })
  }

  return requestInstance
}

const getRequestCookie = (name: string): string | undefined => {
  const header: string | undefined = useRequestHeaders(['cookie']).cookie
  const cookie = header
    ?.split(';')
    .map(item => item.trim())
    .find(item => item.startsWith(`${name}=`))
    ?.slice(name.length + 1)
  if (!cookie) return undefined
  try {
    return decodeURIComponent(cookie)
  } catch {
    return cookie
  }
}

export const getDeviceId = (): string => {
  if (!isClient) return getRequestCookie('_su') || ''

  const createId = () => (clientDeviceId ||= `${crypto.randomUUID().replaceAll('-', '')}.${Date.now()}`)
  try {
    const cookies = useCookies()
    const existing = cookies.get('_su', { doNotParse: true })
    if (typeof existing === 'string' && existing.trim()) return (clientDeviceId = existing)
    cookies.set('_su', createId(), {
      path: '/',
      maxAge: 31536000,
      sameSite: 'lax',
      secure: location.protocol === 'https:'
    })
  } catch {
    // Cookie storage can be unavailable; keep one identity for this page's requests.
  }
  return createId()
}

export const getClientEventHeaders = (): Record<string, string> => {
  const config = useRuntimeConfig().public
  const deviceId = getDeviceId()
  const incoming = isServer ? useRequestHeaders(['x-client-locale', 'accept-language', 'x-client-version']) : {}
  // The active app locale is ready before useHead writes <html lang>, including hydration.
  const activeLocale = tryUseNuxtApp()?.$i18n?.locale?.value
  const locale =
    activeLocale || (isClient ? document.documentElement.lang || navigator.language : incoming['x-client-locale'] || incoming['accept-language']?.split(',')[0]) || 'en'
  return {
    ...(deviceId ? { 'X-Device-ID': deviceId } : {}),
    'X-CLIENT-TYPE': 'web',
    'X-CLIENT-VERSION': String(incoming['x-client-version'] || config.appVersion || 'unknown'),
    'X-CLIENT-LOCALE': locale.trim().toLowerCase().replaceAll('_', '-').split('-')[0] || 'en'
  }
}

export const getUserToken = () => {
  const cookieName = configuredCookieName(useRuntimeConfig().public.COOKIE_TOKEN_NAME)
  if (!cookieName) return undefined

  const getUserTokenClient = () => {
    return readStringCookie(cookieName)
  }
  const getUserTokenServer = () => {
    return getRequestCookie(cookieName)
  }
  return isClient ? getUserTokenClient() : getUserTokenServer()
}

export const haveRequestToken = () => {
  return !!getUserToken()
}
