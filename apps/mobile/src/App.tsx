import React, {useEffect, useMemo, useRef} from 'react';
import * as AppIntents from 'expo-app-intents';
import {Platform, StatusBar, StyleSheet, Text, View, useColorScheme, useWindowDimensions} from 'react-native';
import {createNavigationContainerRef, DefaultTheme, StackActions} from '@react-navigation/native';
import {createNativeStackNavigator} from '@react-navigation/native-stack';
import {GestureHandlerRootView} from 'react-native-gesture-handler';
import {SafeAreaProvider, SafeAreaView} from 'react-native-safe-area-context';
import {MobileProvider, useMobile} from './runtime';
import {mobileColors, mobilePalette, type MobilePalette} from './theme';
import {useMobileColors} from './theme/appearance';
import type {RootStackParams} from './navigation/types';
import * as telemetryModule from './telemetry';
const {useTelemetry} = telemetryModule;
import {SourceLine} from './components/SourceLine';
import {AppRecoveryScreen} from './screens/AppRecoveryScreen';
import {ObserveNavigationContainer, ObserveRoot} from './observe';
import {readerScreenOptions, useReaderPrewarm} from './navigation/reader-route';

const screens = {
  Login: () => require('./screens/LoginScreen').LoginScreen,
  Library: () => require('./screens/LibraryScreen').LibraryScreen,
  Search: () => require('./screens/SearchScreen').SearchScreen,
  Reader: () => require('./screens/ReaderScreen').ReaderScreen,
  Settings: () => require('./screens/SettingsScreen').SettingsScreen,
  About: () => require('./screens/AboutScreen').AboutScreen,
  Feedback: () => require('./screens/FeedbackScreen').FeedbackScreen,
  DeleteAccount: () => require('./screens/DeleteAccountScreen').DeleteAccountScreen,
  Subscription: () => require('./screens/SubscriptionScreen').SubscriptionScreen,
  Debug: () => require('./screens/DebugScreen').DebugScreen,
  DiagnosticLog: () => require('./screens/DiagnosticLogScreen').DiagnosticLogScreen,
};

const Stack = createNativeStackNavigator<RootStackParams>();
export const navigationRef = createNavigationContainerRef<RootStackParams>();
const setObserveNavigationRef = (ref: unknown) => {navigationRef.current = ref as typeof navigationRef.current;};

function SourceHeaderTitle({title}: {title: string}) {
  const {fontScale} = useWindowDimensions();
  const C = useMobileColors();
  // Center the source 17sp title in its 64dp app bar while retaining the native
  // 56dp Android toolbar and back button. TextPaint preserves fractional sp.
  return <View accessible accessibilityRole="header" accessibilityLabel={title} style={{height: 24 * fontScale, maxWidth: '100%', alignItems: 'center', justifyContent: 'center', transform: [{translateY: 4}]}}>
    <SourceLine text={title} fontSize={17} lineHeight={24} fontWeight={500} color={C.text} alignment="center" fitContent style={{alignSelf: 'center', maxWidth: '100%'}} />
  </View>;
}
const sourceHeaderTitle = Platform.OS === 'android'
  ? ({children}: {children: string}) => <SourceHeaderTitle title={children}/>
  : undefined;

export function ApplicationRoutes() {
  const {session, upgrade, retryStart, t, systemEntry, runtime} = useMobile();
  const C = useMobileColors();
  const night = C !== mobileColors;
  const navigationTheme = useMemo(() => ({...DefaultTheme, dark: night, colors: {
    primary: C.accent, background: C.background, card: C.background, text: C.text, border: C.border, notification: C.danger,
  }}), [C, night]);
  const telemetry = useTelemetry();
  const reported = useRef(new Set<string>());
  const userId = session.status === 'authenticated' ? session.session.userId : null;
  useEffect(() => { telemetry.identify(userId); }, [telemetry, userId]);
  useEffect(() => () => systemEntry?.setNavigator(null), [systemEntry]);
  useReaderPrewarm(session.status === 'authenticated' ? runtime : undefined);
  function reportRoutes() {
    const state = navigationRef.getRootState();
    const currentRoute = navigationRef.getCurrentRoute();
    telemetryModule.setCurrentScreen?.(currentRoute?.name, currentRoute?.params);
    if (!state) return;
    const active = new Set(state.routes.map(route => route.key));
    for (const key of reported.current) if (!active.has(key)) reported.current.delete(key);
    for (const route of state.routes) {
      if (reported.current.has(route.key)) continue;
      reported.current.add(route.key);
      telemetry.screen(route.name, route.params ?? {});
    }
  }
  const statusBar = <StatusBar barStyle={night ? 'light-content' : 'dark-content'}/>;
  if (session.status === 'loading' && upgrade?.status === 'error') return <>{statusBar}<AppRecoveryScreen t={t} retryStart={retryStart}/></>;
  if (session.status === 'loading') return <>{statusBar}<View testID="app-startup-surface" style={{flex: 1, backgroundColor: C.background}} /></>;
  return <>{statusBar}<ObserveNavigationContainer ref={setObserveNavigationRef} theme={navigationTheme} onReady={() => {reportRoutes(); systemEntry?.setNavigator(bookmarkId => navigationRef.dispatch(StackActions.push('Reader', {bookmarkId})));}} onStateChange={reportRoutes}>
    <Stack.Navigator screenOptions={{statusBarStyle: night ? 'light' : 'dark', headerTintColor: C.text, headerStyle: {backgroundColor: C.background}, headerTitleAlign: 'center', headerTitleStyle: {fontSize: 17, fontWeight: '500'}, contentStyle: {backgroundColor: C.background}, headerShadowVisible: false, headerBackButtonDisplayMode: 'minimal'}}>
      {session.status === 'unauthenticated' ? <Stack.Screen name="Login" getComponent={screens.Login} options={{headerShown: false}}/> : <Stack.Group navigationKey={session.session.userId}>
        <Stack.Screen name="Library" getComponent={screens.Library} options={{headerShown: false}}/>
        <Stack.Screen name="Search" getComponent={screens.Search} options={{title: t('search_action'), headerStyle: {backgroundColor: C.readerBackground}}}/>
        <Stack.Screen name="Reader" getComponent={screens.Reader} options={readerScreenOptions}/>
        <Stack.Screen name="Settings" getComponent={screens.Settings} options={{title: t('setting_title'), headerTitle: sourceHeaderTitle}}/>
        <Stack.Screen name="About" getComponent={screens.About} options={{title: t('sidebar_about')}}/>
        <Stack.Screen name="Debug" getComponent={screens.Debug} options={{title: 'Debug'}}/>
        <Stack.Screen name="DiagnosticLog" getComponent={screens.DiagnosticLog} options={{title: t('diagnostic_logs')}}/>
        <Stack.Screen name="DeleteAccount" getComponent={screens.DeleteAccount} options={{title: t('setting_delete_account')}}/>
        <Stack.Screen name="Subscription" getComponent={screens.Subscription} options={{title: 'Pro Reader', headerTitleStyle: {fontSize: 20, fontWeight: '500'}}}/>
        <Stack.Screen name="Feedback" getComponent={screens.Feedback} options={{title: t('sidebar_feedback'), headerTitle: sourceHeaderTitle}}/>
      </Stack.Group>}
    </Stack.Navigator>
  </ObserveNavigationContainer></>;
}

class RuntimeBoundary extends React.Component<{children: React.ReactNode; palette: MobilePalette}, {error: Error|null}> {
  state: {error: Error|null} = {error: null};
  static getDerivedStateFromError(error: Error) { return {error}; }
  componentDidCatch(error: Error) { telemetryModule.reportRenderError?.(error); }
  render() {
    if (!this.state.error) return this.props.children;
    const C = this.props.palette;
    return <><StatusBar barStyle={C === mobileColors ? 'dark-content' : 'light-content'}/><SafeAreaView style={[styles.center, {backgroundColor: C.background}]}><Text style={[styles.title, {color: C.text}]}>Unable to start Slax Reader</Text><Text style={[styles.message, {color: C.secondaryText}]}>{this.state.error.message}</Text></SafeAreaView></>;
  }
}
function App() {
  const palette = mobilePalette(useColorScheme() === 'dark');
  return <GestureHandlerRootView style={{flex: 1}}><SafeAreaProvider>
    <RuntimeBoundary palette={palette}><MobileProvider appIntents={AppIntents}><ApplicationRoutes/></MobileProvider></RuntimeBoundary>
  </SafeAreaProvider></GestureHandlerRootView>;
}
export default ObserveRoot.wrap(App);
const styles = StyleSheet.create({center: {flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24}, title: {fontSize: 18, textAlign: 'center'}, message: {fontSize: 14, lineHeight: 21, textAlign: 'center', marginTop: 16}});
