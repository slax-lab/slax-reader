import { PUBLIC_LANGUAGE_COOKIE, publicLanguageOverride } from '~/utils/publicLanguage'

export default defineNuxtRouteMiddleware(async to => {
  const previous = useState<string>('before-public-language', () => '')
  const app = useNuxtApp()
  const composer = app.$i18n
  const chosen = useCookie(PUBLIC_LANGUAGE_COOKIE).value
  const override = publicLanguageOverride(to.path, chosen)
  if (!override && !previous.value) return
  const language = override || previous.value
  if (!previous.value) previous.value = composer.locale.value
  if (!override) previous.value = ''
  if (language === 'en' || language === 'zh') {
    await composer.loadLocaleMessages(language)
    // Visiting a shared link must not persist its locale to the account or i18n cookie.
    composer.locale.value = language
  }
})
