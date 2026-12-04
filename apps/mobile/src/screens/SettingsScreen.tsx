import React, {useLayoutEffect, useSyncExternalStore} from 'react';
import type {MobileScreenProps} from '../navigation/types';
import {useMobile, useMobileAppearancePreference, useMobileSettings} from '../runtime';
import {usePdfLab} from '../pdf/usePdfLab';
import {useAccountScope} from '../settings/account-scope';
import {useRssLab} from '../settings/useRssLab';
import {useSettingsState} from '../settings/useSettingsState';
import {SettingsView} from '../settings/SettingsView';
import {AccountSignInMethods} from '../settings/AccountSignInMethods';
import {useLinkedPlatforms} from '../settings/useLinkedPlatforms';
import {usePasskeys} from '../settings/usePasskeys';
import {nativePasskeys} from '../native/passkeys';
import {authenticate} from '../auth/providers';

export function SettingsScreen({navigation}: MobileScreenProps<'Settings'>) {
  const mobile = useMobile(), settings = useMobileSettings();
  const appearance = useMobileAppearancePreference();
  const {t, locale, preferences, api, config, systemIntentsAvailable, systemDiscoveryAvailable} = mobile;
  const scope = useAccountScope({
    ...mobile,
    apiOrigin: mobile.config.apiUrl,
    fixture: Boolean(mobile.fixtureOnly),
  });
  const state = useSettingsState(settings, preferences, scope, appearance, t('setting_appearance_error'));
  const linkedPlatforms = useLinkedPlatforms({
    api, scope, platform: config.platform, fixture: Boolean(mobile.fixtureOnly), authenticate,
  });
  const passkeys = usePasskeys({api, scope, native: nativePasskeys,
    enabled: !mobile.fixtureOnly,
    hasMailbox: Boolean(linkedPlatforms.platforms?.some(item => item.platform === 'mail')),
    name: config.platform === 'ios' ? 'iPhone / iPad' : 'Android',
  });
  const systemSurfaces = mobile.systemSurfaces;
  const systemSurfacesReady = mobile.credentialState?.status === 'ready';
  const systemSurfaceFailed = useSyncExternalStore(systemSurfaces?.subscribe ?? (() => () => {}), systemSurfaces?.getSnapshot ?? (() => false), systemSurfaces?.getSnapshot ?? (() => false));
  const rss = useRssLab(api, scope, preferences);
  const pdf = usePdfLab();
  useLayoutEffect(() => {
    navigation.setOptions({title: t('setting_title'), headerTitleAlign: 'center'});
  }, [navigation, t]);

  return <SettingsView t={t} locale={locale} state={state} rss={rss} pdf={pdf} showAdaptivePdfPrototype={Boolean(__DEV__ && mobile.fixtureOnly)} systemSurfaceFailed={systemSurfaceFailed} systemSurfaceAvailable={systemIntentsAvailable} systemDiscoveryAvailable={systemDiscoveryAvailable}
    loginMethods={<AccountSignInMethods t={t} locale={locale} platform={config.platform} api={api} state={linkedPlatforms} passkeys={passkeys} />}
    onRetrySystemSurfaces={() => {void systemSurfaces?.reconcile(state.systemDiscovery && systemDiscoveryAvailable === true, state.systemDonations && systemIntentsAvailable === true, systemSurfacesReady).then(() => systemSurfaces?.retryPendingDonations());}}
    onDeleteAccount={() => navigation.navigate('DeleteAccount')} />;
}
