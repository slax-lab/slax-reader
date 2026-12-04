import React, {useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react';
import {ActivityIndicator, Alert, Image, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {WebView} from 'react-native-webview';
import {mobileAssets} from '../../assets';
import {authenticate, type LoginProvider} from '../auth/providers';
import {useMobile} from '../runtime';
import {mobileColors, mobileLayout as L, mobileTypography as T, type MobilePalette} from '../theme';
import {useMobileColors} from '../theme/appearance';
import {mobileTestIds} from '../theme/testIds';
import {useTelemetry} from '../telemetry';
import {useAppDocumentAppearance} from '../native/app-document-appearance';
import {fixtureDocument} from '../native/fixture-document';
import {fixtureActions} from '../components/fixture-actions';
import {SourceIcon} from '../components/SourceUI';
import {useObserveMarkInteractive} from '../observe';
import {loginWithProvider} from '../auth/login';
import {EmailCodeDialog} from '../auth/EmailCodeDialog';
import {emailAuthError} from '../auth/email-auth-errors';
import {nativePasskeys} from '../native/passkeys';
import {useEmailLogin} from '../auth/useEmailLogin';

type LoginMethod = LoginProvider | 'email' | 'email_link';
type LoginScreenProps = {onAuthenticated?(): void};

export function LoginScreen({onAuthenticated}: LoginScreenProps = {}) {
  const colors = useMobileColors();
  const night = colors !== mobileColors;
  const styles = useMemo(() => createStyles(colors), [colors]);
  const {api, sessions, runtime, t, locale, config, fixtureOnly, emailLink} = useMobile();
  const telemetry = useTelemetry();
  const {width, height} = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [agreed, setAgreed] = useState(false);
  const [agreement, setAgreement] = useState<'terms'|'privacy'|null>(null);
  const [loading, setLoading] = useState<LoginProvider|null>(null);
  const email = useEmailLogin({
    api, sessions, nativePasskeys, apiOrigin: config.apiUrl, onAuthenticated,
    onOpen: () => telemetry.element('login_email_button', 'signup'),
    onVerify: () => telemetry.firebase('user', 'login_start', {method: 'email'}),
    onPasskey: () => telemetry.firebase('user', 'login_start', {method: 'passkey'}),
  });
  const [agreementId, setAgreementId] = useState(0);
  const agreementSequence = useRef(0);
  const pending = useRef<{id: number; method: LoginMethod|null; accepted: boolean; isCurrent(): boolean}|null>(null);
  const active = useRef(false);
  const providerGeneration = useRef(0);
  const mounted = useRef(true);
  useLayoutEffect(() => {mounted.current = true; return () => {mounted.current = false; pending.current = null; providerGeneration.current++;};}, []);
  useLayoutEffect(() => {
    setLoading(null);
    return () => {pending.current = null; providerGeneration.current++; active.current = false;};
  }, [api, sessions, config.apiUrl]);
  const emailEnabled = !fixtureOnly;
  const passkeysEnabled = !fixtureOnly && nativePasskeys.isSupported();
  const markInteractive = useObserveMarkInteractive();
  useEffect(() => {markInteractive();}, [markInteractive]);
  const sessionGuard = () => {
    const before = sessions.getSnapshot(), assertIdentity = sessions.captureIdentity();
    return () => {
      try {assertIdentity();} catch {return false;}
      const current = sessions.getSnapshot();
      return before.status === 'unauthenticated' && current.status === 'unauthenticated';
    };
  };
  async function login(provider: LoginProvider, allowed = sessionGuard()) {
    if (active.current || !mounted.current || !allowed()) return;
    const generation = ++providerGeneration.current;
    let isCurrentSession = allowed;
    const current = () => mounted.current && generation === providerGeneration.current && isCurrentSession();
    active.current = true; setLoading(provider);
    try {
      telemetry.element(`login_${provider}_button`, 'signup');
      const result = await loginWithProvider({provider, api, diagnostics: runtime?.diagnostics?.sink, isCurrent: current, authenticate: () => (fixtureOnly ? fixtureOnly.authenticate?.(provider) ?? Promise.resolve(null) : authenticate(provider)).finally(() => telemetry.firebase('user', 'login_start', {method: provider}))});
      if (!result || !current()) return;
      await sessions.accept(result.token, result.user_id, assertCurrent => {
        isCurrentSession = () => {try {assertCurrent(); return true;} catch {return false;}};
      });
      if (current()) onAuthenticated?.();
    } catch (error) {
      const message = emailAuthError(error);
      if (current()) Alert.alert(t('login_failed'), message ? t(message) : error instanceof Error ? error.message : t('login_failed'), [{text: t('btn_ok')}]);
    } finally {if (generation === providerGeneration.current) {active.current = false; if (mounted.current) setLoading(null);}}
  }
  function openAgreement(tab: 'terms'|'privacy', method: LoginMethod|null = null) {
    const id = ++agreementSequence.current;
    pending.current = {id, method, accepted: false, isCurrent: sessionGuard()};
    setAgreementId(id); setAgreement(tab);
  }
  function proceed(method: LoginMethod, allowed = sessionGuard()) {
    if (method === 'email_link') {if (allowed()) void emailLink?.confirm(); return;}
    if (method !== 'email') {
      void login(method, allowed);
      return;
    }
    if (emailEnabled && mounted.current) email.open(allowed);
  }
  function begin(method: LoginMethod) {
    if (active.current || loading || email.flow || pending.current?.accepted) return;
    if (!agreed) openAgreement(method === 'apple' ? 'privacy' : 'terms', method);
    else proceed(method);
  }
  function dismissAgreement() {if (pending.current && pending.current.id !== agreementId) return; if (pending.current?.method === 'email_link') emailLink?.dismiss(); pending.current = null; setAgreement(null);}
  function agreementDidDismiss() {
    const intent = pending.current;
    if (!intent || intent.id !== agreementId || !intent.accepted) return;
    pending.current = null;
    if (intent.method && mounted.current && intent.isCurrent()) proceed(intent.method, intent.isCurrent);
  }
  function acceptAgreement() {
    const intent = pending.current;
    if (!agreement || !intent || intent.id !== agreementId || intent.accepted) return;
    intent.accepted = true;
    setAgreed(true); setAgreement(null);
    if (Platform.OS !== 'ios') agreementDidDismiss();
  }
  useEffect(() => {
    if (emailLink?.state.status !== 'agreement') {
      if (pending.current?.method === 'email_link') {pending.current = null; setAgreement(null);}
      return;
    }
    if (email.flow && email.close() === false) {emailLink.dismiss(); return;}
    if (agreed) void emailLink.confirm();
    else openAgreement('terms', 'email_link');
  }, [emailLink?.state]);
  useEffect(() => {
    if (!__DEV__ || !fixtureOnly) return;
    return fixtureActions.subscribe('login', action => {
      if (action.kind === 'begin-login') {
        if (action.provider !== 'google' && !(action.provider === 'apple' && Platform.OS === 'ios')) throw new Error('Provider is unavailable on this fixture platform');
        begin(action.provider); return true;
      }
      if (action.kind === 'accept-agreement') {if (!agreement) throw new Error('No agreement is open'); acceptAgreement(); return true;}
      if (action.kind === 'dismiss-agreement') {if (!agreement) throw new Error('No agreement is open'); dismissAgreement(); return true;}
      if (action.kind === 'select-agreement') {if (!agreement || !['terms', 'privacy'].includes(String(action.agreement))) throw new Error('Invalid agreement fixture transition'); setAgreement(action.agreement as 'terms'|'privacy'); return true;}
      if (action.kind === 'toggle-agreed') {setAgreed(value => !value); return true;}
      return false;
    });
  }, [fixtureOnly, agreement, loading, agreed]);
  const button = (method: LoginProvider | 'email') => <Pressable
    accessibilityRole="button" accessibilityLabel={t(`login_${method}`)}
    testID={`${mobileTestIds.LoginButton}_${method}`} disabled={Boolean(loading || email.flow)}
    onPress={() => begin(method)} style={({pressed}) => [styles.provider, {width: Math.min(width - 80, L.loginButtonMaximumWidth), borderColor: colors.buttonBorder}, method !== 'google' && {marginTop: 10}, method === 'email' && styles.emailEntry, pressed && {backgroundColor: colors.pressedOverlay}]}>
    {loading === method ? <ActivityIndicator size="small" color={colors.text} testID={mobileTestIds.LoginLoadingIndicator}/> : <>
      {method !== 'email' && <SourceIcon name={method === 'google' ? 'ic_sm_google' : 'ic_sm_apple'} style={night && method === 'apple' ? {tintColor: colors.bodyText} : undefined}/>}
      <Text style={[styles.providerText, method !== 'email' && {marginLeft: 10}, {color: method === 'email' ? colors.secondaryText : colors.bodyText}, method === 'email' && styles.emailLabel]}>{t(`login_${method}`)}</Text>
    </>}
  </Pressable>;
  const content = <>
    <View style={emailEnabled ? styles.scrollTop : styles.top}>
      <View style={{height: Math.min(width * L.loginTopSpacingMaximum / L.loginReferenceWidth, L.loginTopSpacingMaximum)}}/>
      <Text style={[styles.title, {color: colors.text}]}>{t('login_welcome_title')}</Text>
      <View>
        <Image source={mobileAssets.bg_login} style={{width, height: width / L.loginArtworkAspectRatio}} resizeMode="contain"/>
        <Text style={[styles.subtitle, {color: colors.secondaryText}]}>{t('login_welcome_subtitle')}</Text>
      </View>
    </View>
    <View style={styles.bottom}>
      {button('google')}
      {Platform.OS === 'ios' && button('apple')}
      {emailEnabled && button('email')}
      <View style={styles.agreementRow}>
        <Pressable accessibilityRole="checkbox" accessibilityState={{checked: agreed}} accessibilityLabel={t('agreement_prefix')} onPress={() => setAgreed(value => !value)} hitSlop={12}>
          <Image source={agreed ? mobileAssets.ic_agree_enable : mobileAssets.ic_agree_disable} style={{width: 12, height: 12}}/>
        </Pressable>
        <Text style={[styles.agreementText, {color: colors.secondaryText}]}>{t('agreement_prefix')}
          <Text accessibilityRole="link" style={{color: colors.link}} onPress={() => openAgreement('terms')}>{t('agreement_user_agreement')}</Text>
          {t('agreement_and')}
          <Text accessibilityRole="link" style={{color: colors.link}} onPress={() => openAgreement('privacy')}>{t('agreement_privacy_policy')}</Text>
        </Text>
      </View>
    </View>
  </>;
  const agreementView = useRef<WebView<unknown>>(null);
  const agreementUrl = agreement && `${config.webUrl.replace(/\/$/, '')}/${locale}/${agreement}`;
  const fixtureAgreementUrl = 'https://reader-fixture.test';
  const agreementDocument = useAppDocumentAppearance(agreementView, agreementUrl, night, {
    agreement: true, fixtureUrl: fixtureOnly && agreement ? fixtureAgreementUrl : undefined,
  });
  return <View testID="login_screen" style={[styles.root, {backgroundColor: colors.surface, paddingBottom: insets.bottom}]}>
    {emailEnabled ? <ScrollView contentContainerStyle={styles.scrollContent}>{content}</ScrollView> : content}
    {emailEnabled && email.flow && <EmailCodeDialog t={t} locale={locale} mode="login" isCurrent={email.flow.isCurrent} dismissible={email.dismissible}
      passkey={passkeysEnabled ? email.passkey : undefined} send={email.send} verify={email.verify} onVerified={email.accept} onClose={email.close}/>}
    <Modal key={`agreement-${agreementId}`} visible={agreement !== null} transparent animationType="slide" onRequestClose={dismissAgreement} onDismiss={agreementDidDismiss}>
      <View style={styles.modalBackdrop}>
        <Pressable style={StyleSheet.absoluteFill} accessibilityLabel={t('btn_close')} onPress={dismissAgreement}/>
        <View accessibilityViewIsModal style={[styles.sheet, {height: height * 0.8}]}>
          <View style={styles.tabs}>{(['terms','privacy'] as const).map(tab => <Pressable key={tab} onPress={() => setAgreement(tab)} style={styles.tab} accessibilityRole="tab" accessibilityState={{selected: agreement === tab}}>
            <Text style={[styles.tabText, agreement === tab && {color: colors.text, fontWeight: '600'}]}>{t(`agreement_tab_${tab}`)}</Text>
          </Pressable>)}</View>
          <View style={[styles.divider, {marginTop: 8}]}/>
          {agreement && agreementDocument.uri && <WebView<unknown> ref={agreementView} style={{backgroundColor: colors.surface}} containerStyle={{flex: 0, height: Math.max(0, height * 0.8 - 24 - 40 - 9) * 0.7}} incognito={Boolean(fixtureOnly)}
            source={fixtureOnly ? {html: fixtureDocument(fixtureOnly.agreementHtml?.[agreement] ?? '<html><head></head><body><p>Controlled agreement fixture. External content and provider accounts are disabled.</p></body></html>'), baseUrl: fixtureAgreementUrl} : {uri: agreementDocument.uri}}
            onLoad={agreementDocument.apply}
            onShouldStartLoadWithRequest={(request: {url: string}) => !fixtureOnly || request.url === 'about:blank' || request.url === `${fixtureAgreementUrl}/`}/>}
          <View style={styles.divider}/>
          <Pressable accessibilityRole="button" onPress={acceptAgreement} style={styles.agreeButton}><Text style={styles.agreeText}>{t('agreement_btn_agree')}</Text></Pressable>
          <Pressable accessibilityRole="button" onPress={() => {setAgreed(false); dismissAgreement();}} style={styles.disagreeButton}><Text style={styles.disagreeText}>{t('agreement_btn_disagree')}</Text></Pressable>
          <View style={{height: insets.bottom, flexShrink: 1}}/>
        </View>
      </View>
    </Modal>
  </View>;
}
const createStyles = (C: MobilePalette) => StyleSheet.create({
  root: {flex: 1}, top: {flex: 1},
  scrollContent: {flexGrow: 1}, scrollTop: {flexGrow: 1},
  title: {...T.loginTitle, marginLeft: 40},
  subtitle: {...T.loginSubtitle, position: 'absolute', left: 40, top: 24},
  bottom: {alignItems: 'center', marginTop: 16, marginBottom: 30},
  provider: {height: 50, borderRadius: 25, borderWidth: 0.5, alignItems: 'center', justifyContent: 'center', flexDirection: 'row'},
  providerText: {fontSize: 15, lineHeight: 21, fontWeight: '500'},
  emailEntry: {borderWidth: 0}, emailLabel: {fontWeight: '400'},
  agreementRow: {marginTop: 30, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 24},
  agreementText: {fontSize: 12, lineHeight: 16.5, marginLeft: 6},
  modalBackdrop: {flex: 1, backgroundColor: C.scrim, justifyContent: 'flex-end'},
  sheet: {backgroundColor: C.surface, borderTopLeftRadius: 16, borderTopRightRadius: 16, paddingHorizontal: 24, paddingTop: 24},
  tabs: {height: 40, flexDirection: 'row'}, tab: {flex: 1, justifyContent: 'center', alignItems: 'center', paddingVertical: 8},
  tabText: {fontSize: 16, lineHeight: 20, color: C.mutedText, textAlign: 'center'}, divider: {height: 1, backgroundColor: C.divider},
  agreeButton: {marginHorizontal: 16, marginTop: 20, height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center', backgroundColor: C.accent},
  agreeText: {...T.button, color: C.surface}, disagreeButton: {marginHorizontal: 16, marginTop: 8, height: 50, alignItems: 'center', justifyContent: 'center'},
  disagreeText: {fontSize: 15, lineHeight: 21, color: C.mutedText},
});
