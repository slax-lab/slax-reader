import {useEmailLinkLogin} from './auth/useEmailLinkLogin';
import {emailLinkWebOrigin} from './auth/email-link-login';
import {nativeEmailLinks} from './native/email-links';
import {EmailLinkLoginNotice} from './auth/EmailLinkLoginNotice';
import {AvatarResourcesContext} from './components/AvatarResources';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {AppState, Platform, useColorScheme} from 'react-native';
import { getLocales } from 'expo-localization';
import {File} from 'expo-file-system';
import {createMobileDiagnostics} from './diagnostics/native';
import {createMobileErrorLog} from './telemetry/errorLog';
import {currentPageUrl, currentScreen} from './telemetry/screen';
import {installNativeErrorHandlers, setActiveErrorLog} from './telemetry/native';
import { createMobileDataRuntime, type MobileDataRuntime, type MobileRepositories, type PreferenceValues } from './data';
import { createTranslator, normalizeLocale, type MobileLocale } from './i18n';
import { mobileConfig } from './config';
import {readerImageProxyOrigins, readerProtectedHosts} from './reader/security.ts';
import {PaymentController} from './payments/controller';
import {createExpoStore} from './payments/expo-store';
import {readShareHandoffs, removeShareHandoff, setWebSessionCookie} from './native/platform';
import type {MobileTelemetry} from './telemetry/core';
import type {LoginProvider} from './auth/providers';
import type {LoginRequest} from './data/api';
import type {ReaderObservation} from './reader/ReaderWebView';
import type {CredentialReadinessState} from './domain/credential-readiness';
import {SaveURLHost} from './system-actions/SaveURLHost';
import {createSaveURLController, createSystemEntryRouter, createSystemSurfacesController} from './system-actions/adapters';
import type {SystemSurfacesController} from './system-actions/system-surfaces';
import {systemSurfaceCapabilities, systemSurfacePreferences} from './settings/system-surface-preferences';
import {readMobileAppearancePreference, writeMobileAppearancePreference, type MobileAppearancePreference} from './data/preferences';
import {resolveMobileNightMode} from './theme';
import {MobileAppearanceScope} from './theme/appearance';

const idleCredentials: CredentialReadinessState = {status: 'idle'};
const noCredentialSubscription = () => () => {};
const idleCredentialSnapshot = () => idleCredentials;

export interface MobileContextValue {
  runtime: MobileDataRuntime;
  api: MobileDataRuntime['api'];
  preferences: MobileDataRuntime['preferences'];
  nativeResourceOwner: string | null;
  sessions: MobileDataRuntime['sessions'];
  repositories: MobileRepositories | null;
  cache: ReturnType<MobileDataRuntime['getCache']>;
  session: ReturnType<MobileDataRuntime['sessions']['getSnapshot']>;
  upgrade: ReturnType<MobileDataRuntime['getUpgradeSnapshot']>;
  credentialState?: CredentialReadinessState;
  settings: PreferenceValues;
  locale: MobileLocale;
  t: ReturnType<typeof createTranslator>;
  config: typeof mobileConfig;
  payments: PaymentController;
  systemSurfaces?: SystemSurfacesController;
  systemIntentsAvailable?: boolean;
  systemDiscoveryAvailable?: boolean;
  emailLink?: ReturnType<typeof useEmailLinkLogin>;
  systemEntry?: ReturnType<typeof createSystemEntryRouter>;
  webSession: {ready: boolean; error: Error|null};
  acquireWebSession?(): () => void;
  telemetryOverride?: MobileTelemetry;
  fixtureOnly?: {network: {isConnected: boolean; isInternetReachable: boolean|null}; dataDirectory: string; pdfNativeOwner?: true; nativePdfImport?: 'seeded-synthetic-only'; deleteNoticeHtml?: string; agreementHtml?: Partial<Record<'terms'|'privacy', string>>; subscriptionHtml?: string; authenticate?(provider: LoginProvider): Promise<LoginRequest|null>};
  retryStart(): Promise<void>;
}
/** Account and runtime services; preference values and web-session readiness have their own contexts. */
export type MobileServices = Omit<MobileContextValue, 'settings' | 'webSession'>;
export type MobileWebSession = MobileContextValue['webSession'];
type SettingsStore = {getSnapshot(): PreferenceValues; subscribe(listener: () => void): () => void};
const MobileContext = createContext<MobileServices | null>(null);
const ReadingContext = createContext<MobileServices | null>(null);
const SettingsContext = createContext<SettingsStore | null>(null);
const WebSessionContext = createContext<MobileWebSession | null>(null);
const unpreparedWebSession: MobileWebSession = {ready: false, error: null};
function createSettingsStore(initial: PreferenceValues) {
  let values = initial;
  const listeners = new Set<() => void>();
  return {
    getSnapshot: () => values,
    subscribe(listener: () => void) {listeners.add(listener); return () => {listeners.delete(listener);};},
    set(next: PreferenceValues) {if (next !== values) {values = next; listeners.forEach(listener => listener());}},
  };
}
const staticSubscription = () => () => {};
function MobileAppearance({children}: {children: React.ReactNode}) {
  const preference = useMobileSettings(readMobileAppearancePreference);
  const scheme = useColorScheme();
  return <MobileAppearanceScope night={resolveMobileNightMode(preference, scheme)}>{children}</MobileAppearanceScope>;
}
function MobileContexts({services, reading, settings, webSession, children}: {services: MobileServices; reading: MobileServices; settings: SettingsStore; webSession: MobileWebSession; children: React.ReactNode}) {
  return <MobileContext.Provider value={services}><ReadingContext.Provider value={reading}><SettingsContext.Provider value={settings}><WebSessionContext.Provider value={webSession}><MobileAppearance>{children}</MobileAppearance></WebSessionContext.Provider></SettingsContext.Provider></ReadingContext.Provider></MobileContext.Provider>;
}
function FixtureContexts({value, children}: {value: MobileContextValue; children: React.ReactNode}) {
  const settings = useMemo<SettingsStore>(() => ({getSnapshot: () => value.settings, subscribe: staticSubscription}), [value.settings]);
  return <MobileContexts services={value} reading={value} settings={settings} webSession={value.webSession}>{children}</MobileContexts>;
}


/** Numeric and boolean observations only; no document, selection, session or credential data. */
export type ControlledUpgradeReaderObservation = (
  | ReaderObservation
  | {type: 'position-persisted'; pageId: string; reason: string; requestedPixels: number; persistedPixels: number | null}
) & {cacheKey: string; routeKey: string; observedAt: number};
export type ControlledUpgradeReaderObserver = (event: ControlledUpgradeReaderObservation) => void;
const ControlledUpgradeReaderContext = createContext<ControlledUpgradeReaderObserver | undefined>(undefined);
export function useControlledUpgradeReaderObserver(): ControlledUpgradeReaderObserver | undefined {
  const observer = useContext(ControlledUpgradeReaderContext);
  return __DEV__ ? observer : undefined;
}

/** Development harnesses supply isolated storage and transport before any production runtime exists. */
export function FixtureMobileProvider({value, children}: {value: MobileContextValue; children: React.ReactNode}) {
  if (!__DEV__) throw new Error('UI fixtures are unavailable in production builds');
  if (!value.fixtureOnly?.dataDirectory.includes('/slax-ui-fixtures/')) throw new Error('UI fixtures require an isolated cache scope');
  return <FixtureContexts value={value}>{children}</FixtureContexts>;
}

type AppIntentsRuntimePort = Pick<typeof import('expo-app-intents'), 'isAvailable' | 'useAppIntents' | 'removePendingInvocationAsync' | 'setEntityCatalogAsync' | 'deleteDonationsAsync' | 'donateIntentAsync'>;
export function MobileProvider({children, appIntents}: {children: React.ReactNode; appIntents?: AppIntentsRuntimePort}) {
  const [runtime] = useState(() => createMobileDataRuntime({baseUrl: mobileConfig.apiUrl, betaBaseUrl: mobileConfig.betaApiUrl, platform: mobileConfig.platform, version: `${mobileConfig.version} (${mobileConfig.buildNumber})`, diagnostics: createMobileDiagnostics(`${mobileConfig.version} (${mobileConfig.buildNumber})`), errorLog: ({preferences, sessions, api, generateIdentifier, preferencesReady}) => createMobileErrorLog({preferencesReady, endpoint: mobileConfig.clientErrorIngestUrl, platform: mobileConfig.platform, version: mobileConfig.version, buildNumber: mobileConfig.buildNumber, env: () => mobileConfig.development || __DEV__ ? 'development' : api.options.baseUrl === mobileConfig.betaApiUrl ? 'beta' : 'production', preferences, sessions, screen: currentScreen, pageUrl: currentPageUrl, generateIdentifier}), readerHosts: {protectedHosts: readerProtectedHosts(mobileConfig), imageProxyOrigins: readerImageProxyOrigins(mobileConfig)}}));
  // Handlers chain to React Native's own; installing them here keeps the root entry free of telemetry.
  useEffect(() => { setActiveErrorLog(runtime.errorLog); installNativeErrorHandlers(); }, [runtime]);
  useEffect(() => runtime.diagnostics?.start(), [runtime]);
  const [systemActions] = useState(() => createSaveURLController(runtime, appIntents?.removePendingInvocationAsync ?? (async () => {}), removeShareHandoff));
  const unavailableIntentAction = async (): Promise<never> => {throw new Error('System App Intents are unavailable on this platform');};
  const [systemSurfaces] = useState(() => createSystemSurfacesController(runtime, {
    setEntityCatalogAsync: appIntents?.setEntityCatalogAsync ?? unavailableIntentAction,
    deleteDonationsAsync: appIntents?.deleteDonationsAsync ?? unavailableIntentAction,
    donateIntentAsync: appIntents?.donateIntentAsync ?? unavailableIntentAction,
  }));
  const [systemEntry] = useState(() => createSystemEntryRouter(runtime, systemSurfaces, appIntents?.removePendingInvocationAsync ?? (async () => {})));
  const session = useSyncExternalStore(runtime.sessions.subscribe, runtime.sessions.getSnapshot);
  const upgrade = useSyncExternalStore(runtime.subscribeUpgrade, runtime.getUpgradeSnapshot);
  const credentialState = useSyncExternalStore(runtime.credentials?.subscribe ?? noCredentialSubscription, runtime.credentials?.getSnapshot ?? idleCredentialSnapshot);
  const [settingsStore] = useState(() => createSettingsStore({}));
  const settings = useSyncExternalStore(settingsStore.subscribe, settingsStore.getSnapshot);
  const libraryPresented = useSyncExternalStore(runtime.subscribeLibraryPresented, runtime.isLibraryPresented);
  const [preferencesLoaded, setPreferencesLoaded] = useState(false);
  const [payments] = useState(() => new PaymentController(createExpoStore(), runtime.sessions, runtime.preferences, runtime.api.checkIapResult));
  const [webSession, setWebSession] = useState<{ready: boolean; error: Error|null; token: string|null; owner: string|null}>({ready: false, error: null, token: null, owner: null});
  const cookieSerial = useRef(Promise.resolve());
  const [webConsumers, setWebConsumers] = useState(0);
  const acquireWebSession = useCallback(() => {
    setWebConsumers(count => count + 1);
    let released = false;
    return () => {if (!released) {released = true; setWebConsumers(count => Math.max(0, count - 1));}};
  }, []);
  const token = session.status === 'authenticated' ? session.session.token : null;
  const userId = session.status === 'authenticated' ? session.session.userId : null;
  const reauthenticationRequired = credentialState.status === 'reauthentication-required';
  const reauthSignOut = useRef(false);
  useEffect(() => {
    if (credentialState.status !== 'reauthentication-required') {reauthSignOut.current = false; return;}
    if (reauthSignOut.current) return;
    reauthSignOut.current = true;
    // Rejected credentials do not ask for the previous account; drop the session and keep local data for Settings cleanup.
    void runtime.sessions.signOut(false, 'unauthorized').catch(() => undefined);
  }, [runtime, credentialState.status]);
  const nativeResourceOwner = runtime.getNativeResourceOwner();
  useEffect(() => {void systemActions.contextChanged();}, [systemActions, userId, runtime.api.options.baseUrl, nativeResourceOwner, upgrade.status, credentialState.status]);
  const surfaceCapabilities = systemSurfaceCapabilities(Platform.OS, Platform.Version, Boolean(appIntents?.isAvailable()));
  const surfacesReady = preferencesLoaded && Boolean(surfaceCapabilities.intents && userId && nativeResourceOwner && upgrade.status === 'ready' && credentialState.status === 'ready');
  // Signed-out revocation runs immediately; signed-in reconciliation and publishing wait for the Library.
  const surfacesKnown = preferencesLoaded && (session.status === 'unauthenticated' || (session.status === 'authenticated' && Boolean(nativeResourceOwner) && upgrade.status === 'ready' && libraryPresented));
  const surfacePreferences = systemSurfacePreferences(preferencesLoaded ? settings : null);
  const discoveryEnabled = surfacePreferences.discovery && surfaceCapabilities.discovery;
  const donationsEnabled = surfacePreferences.donations && surfaceCapabilities.donations;
  useEffect(() => {
    systemSurfaces.activate();
    if (!surfacesKnown) return () => systemSurfaces.dispose();
    void systemSurfaces.reconcile(discoveryEnabled, donationsEnabled, surfacesReady);
    return () => systemSurfaces.dispose();
  }, [systemSurfaces, surfacesKnown, userId, runtime.api.options.baseUrl, nativeResourceOwner, upgrade.status, credentialState.status, discoveryEnabled, donationsEnabled, surfacesReady]);
  // The router outlives readiness changes; disposing it on a credential transition drops pending Spotlight opens.
  useEffect(() => {
    systemEntry.router.activate();
    return () => systemEntry.router.dispose();
  }, [systemEntry, userId, runtime.api.options.baseUrl]);
  useEffect(() => {
    if (libraryPresented) void systemEntry.router.contextChanged();
  }, [systemEntry, nativeResourceOwner, upgrade.status, credentialState.status, libraryPresented]);
  useEffect(() => {
    let mounted = true;
    const current = () => mounted && runtime.sessions.getSnapshot() === session && runtime.getNativeResourceOwner() === nativeResourceOwner;
    setWebSession({ready: false, error: null, token, owner: nativeResourceOwner});
    const install = Boolean(token && nativeResourceOwner && webConsumers > 0 && !reauthenticationRequired);
    const prepare = install ? runtime.sessions.prepareRequest() : Promise.resolve();
    void prepare.then(() => {
      if (!current()) return;
      cookieSerial.current = cookieSerial.current.catch(() => undefined).then(async () => {
        if (current()) await setWebSessionCookie(mobileConfig.webUrl, install ? token : null, mobileConfig.webDomain);
      });
      return cookieSerial.current;
    }).then(() => {if (current() && install) setWebSession({ready: true, error: null, token, owner: nativeResourceOwner});}).catch(reason => {
      if (current() && install) setWebSession({ready: false, error: reason instanceof Error ? reason : new Error('Unable to prepare the web session'), token, owner: nativeResourceOwner});
    });
    return () => {mounted = false;};
  }, [runtime, session, token, nativeResourceOwner, reauthenticationRequired, webConsumers > 0]);
  useEffect(() => {
    if (Platform.OS !== 'ios' || !userId || upgrade.status !== 'ready' || reauthenticationRequired) return;
    void payments.listen();
    return () => {void payments.stop().catch(() => undefined);};
  }, [payments, userId, nativeResourceOwner, upgrade.status, reauthenticationRequired]);
  useEffect(() => {
    // Only a true background transition pauses storage work; transient `inactive` keeps sync and acquisition running.
    const update = (state: string) => {void runtime.setForeground(state !== 'background').catch(() => undefined);};
    if (AppState.currentState) update(AppState.currentState);
    const subscription = AppState.addEventListener('change', update);
    return () => subscription.remove();
  }, [runtime]);
  useEffect(() => {
    const updateSettings = (value: PreferenceValues) => {settingsStore.set(value); setPreferencesLoaded(true);};
    const unsubscribe = runtime.preferences.subscribe(updateSettings);
    let mounted = true;
    runtime.start().catch(() => undefined).then(() => runtime.preferences.read()).then(value => { if (mounted) updateSettings(value); }).catch(() => undefined);
    return () => { mounted = false; unsubscribe(); void runtime.stop(); };
  }, [runtime, settingsStore]);
  const locale = normalizeLocale(typeof settings.user_language === 'string' ? settings.user_language : getLocales()[0]?.languageTag);
  const t = useMemo(() => createTranslator(locale), [locale]);
  const apiUrl = runtime.api.options.baseUrl;
  const config = useMemo(() => ({...mobileConfig, apiUrl, isBeta: !mobileConfig.development && apiUrl === mobileConfig.betaApiUrl}), [apiUrl]);
  const emailLink = useEmailLinkLogin({source: nativeEmailLinks, api: runtime.api, sessions: runtime.sessions, webOrigin: emailLinkWebOrigin(mobileConfig, apiUrl)});
  const retryFlight = useRef<Promise<void> | null>(null);
  const retryStart = useCallback(() => {
    if (retryFlight.current) return retryFlight.current;
    const attempt = (async () => {setPreferencesLoaded(false); await runtime.stop(); await runtime.start(); settingsStore.set(await runtime.preferences.read()); setPreferencesLoaded(true);})()
      .finally(() => {if (retryFlight.current === attempt) retryFlight.current = null;});
    retryFlight.current = attempt;
    return attempt;
  }, [runtime, settingsStore]);
  const preferences = runtime.getAccountPreferences() ?? runtime.preferences;
  const dataReady = upgrade.status === 'ready' && nativeResourceOwner !== null;
  const repositories = dataReady ? runtime.getRepositories() : null, cache = dataReady ? runtime.getCache() : null;
  const visibleWebSession = useMemo<MobileWebSession>(() => webSession.token === token && webSession.owner === nativeResourceOwner ? {ready: webSession.ready, error: webSession.error} : unpreparedWebSession, [webSession, token, nativeResourceOwner]);
  const value = useMemo<MobileServices>(() => ({
    runtime, api: runtime.api, preferences, sessions: runtime.sessions, nativeResourceOwner, systemSurfaces, systemEntry,
    repositories, cache, session, upgrade, credentialState, locale, t, config, payments, systemIntentsAvailable: surfaceCapabilities.intents, systemDiscoveryAvailable: surfaceCapabilities.discovery,
    acquireWebSession, retryStart, emailLink,
  }), [runtime, preferences, nativeResourceOwner, systemSurfaces, systemEntry, repositories, cache, session, upgrade, credentialState, locale, t, config, payments, surfaceCapabilities.intents, surfaceCapabilities.discovery, acquireWebSession, retryStart, emailLink]);
  const reading = useMemo<MobileServices>(() => ({runtime, api: runtime.api, preferences, sessions: runtime.sessions, nativeResourceOwner, systemSurfaces, systemEntry,
    repositories, cache, session, upgrade, locale, t, config, payments, retryStart}),
  [runtime, preferences, nativeResourceOwner, systemSurfaces, systemEntry, repositories, cache, session, upgrade, locale, t, config, payments, retryStart]);
  const saveOwner = session.status === 'authenticated' && nativeResourceOwner ? {userId: session.session.userId, origin: apiUrl, generation: nativeResourceOwner} : null;
  const saveReady = Boolean(saveOwner && upgrade.status === 'ready' && credentialState.status === 'ready' && repositories);
  const [shareAccount, setShareAccount] = useState<{generation: string; label: string} | null>(null);
  useEffect(() => {
    if (Platform.OS !== 'ios' || !saveReady || !repositories || !nativeResourceOwner || !userId || !token) return;
    let active = true;
    const current = () => active && runtime.getNativeResourceOwner() === nativeResourceOwner && runtime.api.options.baseUrl === apiUrl;
    const unsubscribe = repositories.watchUser(rows => {
      if (!current()) return;
      const user = rows.find(row => row.id === userId);
      const label = [user?.email, user?.name].find(value => typeof value === 'string' && value.trim());
      setShareAccount(typeof label === 'string' ? {generation: nativeResourceOwner, label} : null);
    });
    const importLinks = async (state: string) => {
      if (state !== 'active') return;
      try {
        const scope = runtime.sessions.captureRequestScope();
        const pending = await readShareHandoffs(apiUrl, token);
        if (!pending.length || (await scope.getSession())?.token !== token || !current()) return;
        scope.assertCurrent();
        if (pending.some(link => link.requiresSignIn)) {
          await runtime.sessions.rejectIfMatches(token, scope);
          return;
        }
        await systemActions.receive(
          pending.map(({id, url, title}) => ({id, name: 'saveURL', params: {url, title}, source: 'share'})),
        );
      } catch {
        // The extension's files remain pending for the next foreground transition.
      }
    };
    const subscription = AppState.addEventListener('change', state => {void importLinks(state);});
    if (AppState.currentState) void importLinks(AppState.currentState);
    return () => {active = false; subscription.remove(); unsubscribe();};
  }, [runtime, systemActions, saveReady, repositories, nativeResourceOwner, userId, apiUrl, token]);
  const shareAccountLabel = shareAccount?.generation === nativeResourceOwner ? shareAccount?.label : undefined;
  return <MobileContexts services={value} reading={reading} settings={settingsStore} webSession={visibleWebSession}><AvatarResourcesContext.Provider value={dataReady ? runtime.getAvatarCache?.() ?? null : null}>{children}<EmailLinkLoginNotice {...emailLink} t={t}/><SaveURLHost controller={systemActions} router={systemEntry.router} owner={saveOwner} ready={saveReady} appIntents={appIntents} accountLabel={shareAccountLabel} t={t}/></AvatarResourcesContext.Provider></MobileContexts>;
}
export function useReadingMobile(): MobileServices {
  const context = useContext(ReadingContext);
  if (!context) throw new Error('MobileProvider is missing');
  return context;
}
export function useMobile(): MobileServices {
  const context = useContext(MobileContext);
  if (!context) throw new Error('MobileProvider is missing');
  return context;
}
/** Re-renders only when the selected preference value changes; without a selector, on every preference write. */
export function useMobileSettings(): PreferenceValues;
export function useMobileSettings<T>(select: (settings: PreferenceValues) => T): T;
export function useMobileSettings<T>(select?: (settings: PreferenceValues) => T): T | PreferenceValues {
  const store = useContext(SettingsContext);
  if (!store) throw new Error('MobileProvider is missing');
  const snapshot = useCallback(() => select ? select(store.getSnapshot()) : store.getSnapshot(), [store, select]);
  return useSyncExternalStore(store.subscribe, snapshot);
}
export function useMobileAppearancePreference() {
  const {runtime} = useMobile();
  const preference = useMobileSettings(readMobileAppearancePreference);
  const setPreference = useCallback(async (value: MobileAppearancePreference) => {
    await runtime.preferences.update(values => writeMobileAppearancePreference(values, value));
  }, [runtime]);
  return {preference, setPreference};
}

export function useWebSession(): MobileWebSession {
  const context = useContext(WebSessionContext);
  if (!context) throw new Error('MobileProvider is missing');
  return context;
}
