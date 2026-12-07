import {useCallback, useEffect, useRef, useState} from 'react';
import type {MobileAppearancePreference, PreferenceStore, PreferenceValues} from '../data/preferences';
import type {MobileLocale} from '../i18n';
import type {AccountScope} from './account-scope';
import {systemSurfacePreferences} from './system-surface-preferences';

export interface SettingsState {
  cacheCount: number;
  images: boolean;
  systemDiscovery: boolean;
  systemDonations: boolean;
  adaptivePdfPrototype: boolean;
  language: boolean;
  appearanceOpen: boolean;
  appearancePreference: MobileAppearancePreference;
  error: string | null;
  setCacheCount(value: number): void;
  toggleImages(): void;
  setSystemDiscovery(value: boolean): void;
  setSystemDonations(value: boolean): void;
  setAdaptivePdfPrototype(value: boolean): void;
  showLanguage(): void;
  dismissLanguage(): void;
  selectLanguage(value: MobileLocale): void;
  showAppearance(): void;
  dismissAppearance(): void;
  selectAppearance(value: MobileAppearancePreference): void;
  dismissError(): void;
}

export function useSettingsState(
  settings: PreferenceValues,
  preferences: Pick<PreferenceStore, 'update'>,
  scope: AccountScope,
  appearance: {preference: MobileAppearancePreference; setPreference(value: MobileAppearancePreference): Promise<void>},
  appearanceError: string,
): SettingsState {
  const [picker, setPicker] = useState<'language' | 'appearance' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const lifetime = useRef<object | null>(null);
  useEffect(() => {
    const generation = {};
    lifetime.current = generation;
    setPicker(null);
    setError(null);
    return () => { if (lifetime.current === generation) lifetime.current = null; };
  }, [preferences, scope]);

  const save = useCallback((key: string, value: string | number | boolean) => {
    const generation = lifetime.current;
    const current = () => generation !== null && lifetime.current === generation && scope.isCurrent();
    if (!current()) return;
    void preferences.update(next => {
      if (current()) next[key] = value;
    }).catch(reason => {
      if (current()) setError(String(reason?.message ?? reason));
    });
  }, [preferences, scope]);
  const images = (settings.download_images ?? 1) === 1;
  const {discovery: systemDiscovery, donations: systemDonations} = systemSurfacePreferences(settings);
  const adaptivePdfPrototype = settings.pdf_dual_page_prototype === true;

  return {
    cacheCount: typeof settings.cache_count === 'number' ? settings.cache_count : 50,
    images,
    systemDiscovery,
    systemDonations,
    adaptivePdfPrototype,
    language: picker === 'language',
    appearanceOpen: picker === 'appearance',
    appearancePreference: appearance.preference,
    error,
    setCacheCount: value => save('cache_count', value),
    toggleImages: () => save('download_images', images ? 0 : 1),
    setSystemDiscovery: value => save('system_discovery_enabled', value),
    setSystemDonations: value => save('system_donations_enabled', value),
    setAdaptivePdfPrototype: value => save('pdf_dual_page_prototype', value),
    showLanguage: () => setPicker('language'),
    dismissLanguage: () => setPicker(null),
    selectLanguage: value => {
      save('user_language', value);
      setPicker(null);
    },
    showAppearance: () => setPicker('appearance'),
    dismissAppearance: () => setPicker(null),
    selectAppearance: value => {
      const generation = lifetime.current;
      if (generation === null) return;
      setPicker(null);
      void appearance.setPreference(value).catch(() => {
        if (lifetime.current === generation) setError(appearanceError);
      });
    },
    dismissError: () => setError(null),
  };
}
