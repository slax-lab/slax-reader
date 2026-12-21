import { explicitLanguage, PUBLIC_LANGUAGE_COOKIE, publicPath } from '~/utils/publicLanguage'

export default defineNuxtRouteMiddleware(async to => {
  const previous = useState<string>('before-public-language', () => '')
  const app = useNuxtApp()
  const composer = app.$i18n
  const chosen = useCookie(PUBLIC_LANGUAGE_COOKIE).value
  const override = publicPath.test(to.path) && (explicitLanguage(to.path) || chosen)
  const active = override === 'en' || override === 'zh'
  if (!active && !previous.value) return
  const language = active ? override : previous.value
  if (!previous.value) previous.value = composer.locale.value
  if (!active) previous.value = ''
  if (language === 'en' || language === 'zh') {
    await composer.loadLocaleMessages(language)
    // Visiting a shared link must not persist its locale to the account or i18n cookie.
    composer.locale.value = language
  }
})
