import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {React, act, nativeBoundary, loadComponent, withNativeHost, flattenStyle} from '../reader/parity-host.mjs'
import {mobileColors, mobileLayout, mobileNightColors, mobilePalette, mobileTypography} from '../../src/theme/index.ts'
import {SessionController} from '../../src/domain/session.ts'
import {PreferenceStore} from '../../src/data/preferences.ts'
import {FixtureMemoryPreferences} from '../../fixtures/isolation.ts'

const text = node => Array.isArray(node) ? node.map(text).join('') : React.isValidElement(node) ? text(node.props.children) : node ?? ''
const deferred = () => {let resolve, reject; const promise = new Promise((yes, no) => {resolve = yes; reject = no}); return {promise, resolve, reject}}
async function loginFixture(host, platform, run, props = {}, development = false) {
  let marks = 0;
  let night = false;
  const markInteractive = () => {marks++;};
  const controls = new Map(), providers = [], requests = [], accepted = [], alerts = [], lifecycle = []
  const png = readFileSync(new URL('../../assets/drawable/bg_login.png', import.meta.url))
  const background = {uri: 'bundled:bg_login', width: png.readUInt32BE(16), height: png.readUInt32BE(20)}
  let agreementWeb, artwork, viewport = {width: 390, height: 844}
  const Image = props => {
    if (props.source === background) artwork = {...props, resolvedStyle: {...background, ...flattenStyle(props.style)}}
    return React.createElement(host.native.Image, props)
  }
  let modal, phase = 'hidden', session = {status: 'unauthenticated'}, authenticate = async provider => ({provider})
  const primitive = props => {if (props.onPress) controls.set(props.accessibilityLabel ?? text(props.children), props); return React.createElement(host.native.View, props)}
  const Modal = props => {
    React.useLayoutEffect(() => {if (props.visible) {phase = 'presented'; lifecycle.push(phase)} else if (phase === 'presented') {phase = 'dismissing'; lifecycle.push(phase)}}, [props.visible])
    modal = {...props, onDismiss() {phase = 'dismissed'; lifecycle.push(phase); props.onDismiss()}}
    return props.visible ? React.createElement(host.native.View, props) : null
  }
  let identity = 0
  let loginResponse = {token: 'synthetic', user_id: 'fixture'}
  let verifyEmail = async () => loginResponse;
  let passkeySupported = true;
  let nativePasskey = async () => ({id: 'passkey', response: {}});
  const mobile = {api: {
    getPasskeyLoginChallenge: async email => {requests.push({purpose: 'login', email}); return {purpose: 'login', request_id: 'passkey-challenge', options: {challenge: 'challenge', rpId: 'fixture.test'}}},
    loginPasskey: async (request, signal) => {requests.push(request); return verifyEmail(signal)},
    login: async request => {requests.push(request); return loginResponse},
    sendLoginEmail: async request => {requests.push(request); return {request_id: 'challenge', expires_in: 300, resend_after: 60}},
    verifyLoginEmail: async (request, signal) => {requests.push(request); return verifyEmail(signal)},
  }, sessions: {getSnapshot: () => session, captureIdentity: () => {const before = identity; return () => {if (before !== identity) throw new Error('Identity changed')}}, accept: async (...values) => accepted.push(values)}, t: key => key, locale: 'en', config: {development, isBeta: false, webUrl: 'https://fixture.test', apiUrl: 'https://api.fixture.test'}}
  const theme = {mobileColors, mobileLayout, mobilePalette, mobileTypography};
  const appearance = await loadComponent('../../src/theme/appearance.tsx', {react: React, './index': theme});
  const Switch = props => {controls.set(props.accessibilityLabel, props); return React.createElement(host.native.View, props);};
  const scripts = [];
  const WebView = React.forwardRef((props, ref) => {
    React.useImperativeHandle(ref, () => ({injectJavaScript: script => scripts.push(script)}), []);
    agreementWeb = props;
    return null;
  });
  const {LoginScreen} = await loadComponent('../../src/screens/LoginScreen.tsx', {
    react: React, 'react-native': {...host.native, Platform: {OS: platform}, useWindowDimensions: () => viewport, Image, Text: primitive, Pressable: primitive, Modal, Switch, Alert: {alert: (...args) => alerts.push(args)}},
    'react-native-safe-area-context': {useSafeAreaInsets: () => ({top: 62, bottom: 34})}, 'react-native-webview': {WebView}, '../../assets': {mobileAssets: {bg_login: background}},
    '../auth/providers': {authenticate: provider => {providers.push({provider, phase}); return authenticate(provider)}}, '../runtime': {useMobile: () => mobile},
    '../theme': theme, '../theme/appearance': appearance, '../theme/testIds': {mobileTestIds: {}}, '../telemetry': {useTelemetry: () => ({element() {}, firebase() {}})}, '../native/fixture-document': {}, '../components/fixture-actions': {},
    '../native/passkeys': {nativePasskeys: {isSupported: () => passkeySupported, authenticate: (options, signal) => nativePasskey(options, signal)}},
    '../observe': {useObserveMarkInteractive: () => markInteractive},
    '../components/SourceUI': host.components,
  }, {Error})
  const render = () => host.render(React.createElement(appearance.MobileAppearanceScope, {night}, React.createElement(LoginScreen, props)))
  const press = key => act(async () => controls.get(key).onPress())
  await render()
  await run({setNight: async value => {night = value; await render();}, agreementSource: () => agreementWeb.source, agreementWeb: () => agreementWeb, scripts, setLocale: async locale => {mobile.locale = locale; await render()}, setEmailLink: async value => {mobile.emailLink = value; await render()}, render, press, modal: () => modal, controls, providers, requests, accepted, alerts, lifecycle, marks: () => marks, useSessions: value => {mobile.sessions = value}, response: value => {loginResponse = value},
    passkey: value => {nativePasskey = value}, setPasskeySupported: async value => {passkeySupported = value; await render()}, artwork: () => artwork, resize: async width => {viewport = {...viewport, width}; await render()}, verifyEmail: value => {verifyEmail = value},
    setProfile: async profile => {mobile.config.development = profile === 'development'; mobile.config.isBeta = profile === 'beta'; mobile.config.webUrl = {development: 'https://fixture.test', preview: 'https://r.slax.dev', beta: 'https://r.slax.com', production: 'https://r.slax.com'}[profile]; controls.clear(); await render()},
    changeOrigin: async () => {mobile.config.apiUrl = 'https://replacement.fixture.test'; await render()},
    hydrate: () => {session = {status: 'unauthenticated'}},
    replaceIdentity: () => {identity++; session = {status: 'unauthenticated'}},
    setUser: () => {identity++; session = {status: 'authenticated', session: {userId: 'other', token: 'replacement'}}}, authenticate: value => {authenticate = value}})
}

for (const language of ['en', 'zh']) test(`mounted iOS login opens both agreements in ${language}`, nativeBoundary, async () => withNativeHost(async host => loginFixture(host, 'ios', async fixture => {
  await fixture.setLocale(language)
  await fixture.press('login_google')
  assert.equal(fixture.agreementSource().uri, 'https://fixture.test/' + language + '/terms/app-light')
  await fixture.press('agreement_tab_privacy')
  assert.equal(fixture.agreementSource().uri, 'https://fixture.test/' + language + '/privacy/app-light')
})))

for (const platform of ['ios', 'android']) test(`mounted ${platform} login artwork overrides intrinsic PNG dimensions and follows the source layout ratio`, nativeBoundary, async () => withNativeHost(async host => loginFixture(host, platform, async fixture => {
  assert.equal(fixture.artwork().source.width, 1500); assert.equal(fixture.artwork().source.height, 1260)
  for (const width of [320, 375, 390, 430, 844]) {
    await fixture.resize(width)
    const artwork = fixture.artwork(), style = flattenStyle(artwork.style)
    assert.equal(style.width, width)
    assert.ok(Math.abs(style.height - width * 314 / 375) < 1e-9, 'The bundled PNG height must not leak into logical layout')
    assert.equal(artwork.resolvedStyle.height, style.height)
    assert.equal(artwork.resizeMode, 'contain')
  }
})))

for (const platform of ['ios', 'android']) test(`mounted ${platform} Login reflects the global palette without exposing a switch`, nativeBoundary, async () => withNativeHost(async host => loginFixture(host, platform, async fixture => {
  const background = () => flattenStyle(host.props.get('login_screen').style).backgroundColor;
  const artwork = fixture.artwork().source;
  assert.equal(background(), mobileColors.surface);
  assert.equal(fixture.controls.has('night_mode'), false);
  await fixture.press('agreement_prefix');
  await fixture.setNight(true);
  assert.equal(background(), mobileNightColors.surface);
  assert.equal(fixture.artwork().source, artwork);
  assert.equal(fixture.controls.get('agreement_prefix').accessibilityState.checked, true);
  await fixture.press('login_email');
  const email = () => host.props.get('email_code_address');
  assert.equal(flattenStyle(email().style).color, mobileNightColors.text);
  await act(async () => email().onChangeText('reader@example.test'));
  await fixture.setNight(false);
  assert.equal(background(), mobileColors.surface);
  assert.equal(flattenStyle(email().style).color, mobileColors.text);
  assert.equal(email().value, 'reader@example.test');
  assert.equal(fixture.marks(), 1);
})));

test('mounted agreement changes Web appearance in place and guards the document boundary', nativeBoundary, async () => withNativeHost(async host => loginFixture(host, 'ios', async fixture => {
  await fixture.press('login_google');
  const initialUri = fixture.agreementSource().uri;
  assert.equal(initialUri, 'https://fixture.test/en/terms/app-light');
  await fixture.setNight(true);
  assert.equal(fixture.agreementWeb().style.backgroundColor, mobileNightColors.surface);
  assert.equal(fixture.agreementSource().uri, initialUri);
  const page = host.window.document.implementation.createHTMLDocument('Agreement');
  const external = host.window.document.implementation.createHTMLDocument('External');
  for (const document of [page, external]) {
    document.documentElement.classList.add('light');
    document.documentElement.dataset.colorModeForced = 'light';
    document.documentElement.dataset.slaxTheme = 'light';
  }
  const web = {dispatchEvent() {}};
  web.top = web;
  const apply = (document, uri, window = web) => runInNewContext(fixture.scripts.at(-1), {window, document, location: new URL(uri), Event: host.window.Event});
  apply(external, 'https://fixture.test/en/elsewhere');
  apply(external, initialUri.replace('fixture.test', 'outside.test'));
  apply(external, initialUri, {top: web});
  assert.equal(external.documentElement.dataset.slaxTheme, 'light');
  apply(page, initialUri);
  assert.equal(page.documentElement.className, 'dark');
  assert.equal(page.documentElement.dataset.slaxTheme, 'dark');
  await fixture.setNight(false);
  apply(page, initialUri);
  assert.equal(page.documentElement.className, 'light');
  assert.equal(page.documentElement.dataset.slaxTheme, 'light');
})));

test('mounted login marks interactive once after first render', nativeBoundary, async () => withNativeHost(async host => loginFixture(host, 'ios', async fixture => {
  assert.equal(fixture.marks(), 1);
  await fixture.render();
  assert.equal(fixture.marks(), 1);
})));

for (const platform of ['ios', 'android']) test(`mounted ${platform} Google agreement continues only at its platform dismissal boundary`, nativeBoundary, async () => withNativeHost(async host => loginFixture(host, platform, async fixture => {
  await fixture.press('login_google')
  await fixture.press('agreement_btn_agree')
  assert.equal(fixture.modal().visible, false)
  if (platform === 'ios') {assert.deepEqual(fixture.providers, []); await fixture.render(); assert.deepEqual(fixture.providers, [])}
  const modal = fixture.modal()
  await act(async () => {modal.onDismiss(); modal.onDismiss()})
  assert.deepEqual(fixture.providers, [{provider: 'google', phase: platform === 'ios' ? 'dismissed' : 'presented'}])
  assert.equal(fixture.requests.length, 1); assert.equal(fixture.accepted.length, 1)
})))

for (const cancel of ['disagree', 'request-close', 'unmount', 'account']) test(`mounted iOS agreement drops pending provider on ${cancel}`, nativeBoundary, async () => withNativeHost(async host => loginFixture(host, 'ios', async fixture => {
  await fixture.press('login_google')
  const open = fixture.modal()
  await fixture.press('agreement_btn_agree')
  if (cancel === 'disagree') await fixture.press('agreement_btn_disagree')
  else if (cancel === 'request-close') await act(async () => open.onRequestClose())
  else if (cancel === 'unmount') await host.unmount()
  else fixture.setUser()
  await act(async () => {open.onDismiss(); fixture.modal().onDismiss()})
  assert.deepEqual(fixture.providers, []); assert.deepEqual(fixture.accepted, [])
})))

test('retired iOS agreement cannot start replacement provider and provider rejection is safely reported after dismissal', nativeBoundary, async () => withNativeHost(async host => loginFixture(host, 'ios', async fixture => {
  await fixture.press('login_google'); const retired = fixture.modal()
  await act(async () => retired.onRequestClose())
  await fixture.press('login_apple'); await fixture.press('agreement_btn_agree')
  await act(async () => retired.onDismiss()); assert.deepEqual(fixture.providers, [])
  fixture.authenticate(async () => {throw new Error('Synthetic provider failure')})
  await act(async () => fixture.modal().onDismiss())
  assert.deepEqual(fixture.providers, [{provider: 'apple', phase: 'dismissed'}])
  assert.equal(fixture.alerts.length, 1); assert.deepEqual(fixture.accepted, [])
})))

for (const cancel of ['unmount', 'account', 'identity']) test(`provider completion after ${cancel} cannot accept a session`, nativeBoundary, async () => withNativeHost(async host => loginFixture(host, 'ios', async fixture => {
  const gate = deferred(); fixture.authenticate(() => gate.promise)
  await fixture.press('login_google'); await fixture.press('agreement_btn_agree'); await act(async () => fixture.modal().onDismiss())
  if (cancel === 'unmount') await host.unmount(); else if (cancel === 'identity') fixture.replaceIdentity(); else fixture.setUser()
  await act(async () => gate.resolve({provider: 'google'}))
  assert.deepEqual(fixture.requests, []); assert.deepEqual(fixture.accepted, []); assert.deepEqual(fixture.alerts, [])
})))

for (const platform of ['ios', 'android']) test(`mounted ${platform} native provider survives same-identity unauthenticated DB hydration`, nativeBoundary, async () => withNativeHost(async host => loginFixture(host, platform, async fixture => {
  const gate = deferred(); fixture.authenticate(() => gate.promise)
  await fixture.press('login_google'); await fixture.press('agreement_btn_agree')
  if (platform === 'ios') {
    fixture.hydrate(); await fixture.render()
    await act(async () => fixture.modal().onDismiss())
  }
  assert.equal(fixture.providers.length, 1)
  fixture.hydrate(); await fixture.render()
  await act(async () => gate.resolve({provider: 'google'}))
  assert.equal(fixture.requests.length, 1); assert.equal(fixture.accepted.length, 1); assert.deepEqual(fixture.alerts, [])
})))

for (const platform of ['ios', 'android']) test(`mounted ${platform} provider completes across real SessionController DB restore`, nativeBoundary, async () => withNativeHost(async host => loginFixture(host, platform, async fixture => {
  const gate = deferred(), database = deferred()
  const sessions = new SessionController(new PreferenceStore(new FixtureMemoryPreferences({})), {leave: () => database.promise, enter: async () => {}}, () => 123)
  await sessions.restoreLocal(); fixture.useSessions(sessions); await fixture.render()
  const identity = sessions.captureIdentity()
  fixture.authenticate(() => gate.promise)
  await fixture.press('login_google'); await fixture.press('agreement_btn_agree')
  if (platform === 'ios') await act(async () => fixture.modal().onDismiss())
  const restoring = sessions.restore()
  await act(async () => {database.resolve(); await restoring})
  assert.equal(sessions.getSnapshot().status, 'unauthenticated'); assert.doesNotThrow(identity)
  await fixture.render(); await act(async () => gate.resolve({provider: 'google'}))
  assert.equal(fixture.requests.length, 1); assert.equal(sessions.getSnapshot().status, 'authenticated'); assert.equal(sessions.getSnapshot().session.userId, 'fixture'); assert.deepEqual(fixture.alerts, [])
})))

for (const platform of ['ios', 'android']) test(`mounted ${platform} login reports session persistence failure and permits retry`, nativeBoundary, async () => withNativeHost(async host => loginFixture(host, platform, async fixture => {
  const storage = new FixtureMemoryPreferences({}), swap = storage.compareAndSwap.bind(storage)
  let fail = true
  storage.compareAndSwap = async (...args) => {if (fail) throw new Error('Synthetic preference write failed'); return swap(...args)}
  const sessions = new SessionController(new PreferenceStore(storage), {leave: async () => {}, enter: async () => {}}, () => 123)
  await sessions.restoreLocal(); fixture.useSessions(sessions); await fixture.render()
  await fixture.press('login_google'); await fixture.press('agreement_btn_agree')
  if (platform === 'ios') await act(async () => fixture.modal().onDismiss())
  assert.equal(fixture.requests.length, 1)
  assert.equal(sessions.getSnapshot().status, 'unauthenticated')
  assert.equal(fixture.alerts.length, 1)
  assert.match(fixture.alerts[0][1], /preference write failed/)
  fail = false
  await fixture.press('login_google')
  assert.equal(sessions.getSnapshot().status, 'authenticated')
  assert.equal(fixture.requests.length, 2)
})))

for (const retired of ['unmount', 'identity']) test(`session persistence failure after ${retired} cannot alert the replacement screen`, nativeBoundary, async () => withNativeHost(async host => loginFixture(host, 'ios', async fixture => {
  const storage = new FixtureMemoryPreferences({}), writing = deferred()
  let started = false
  storage.compareAndSwap = async () => {started = true; await writing.promise; throw new Error('Retired write failure')}
  const sessions = new SessionController(new PreferenceStore(storage), {leave: async () => {}, enter: async () => {}}, () => 123)
  await sessions.restoreLocal(); fixture.useSessions(sessions); await fixture.render()
  await fixture.press('login_google'); await fixture.press('agreement_btn_agree')
  await act(async () => fixture.modal().onDismiss()); assert(started)
  if (retired === 'unmount') await host.unmount(); else sessions.releaseLocalOwner()
  await act(async () => writing.resolve())
  assert.deepEqual(fixture.alerts, [])
})))

for (const platform of ['ios', 'android']) for (const profile of ['development', 'preview', 'beta', 'production']) {
  test(`mounted ${platform} email login is available in ${profile}`, nativeBoundary, async () => withNativeHost(async host => loginFixture(host, platform, async fixture => {
    await fixture.setProfile(profile);
    assert.equal(fixture.controls.has('login_email'), true);
    assert.ok(fixture.controls.has('login_google'));
    assert.equal(fixture.controls.has('login_apple'), platform === 'ios');
    assert.deepEqual(fixture.requests, []);
    await fixture.press('login_email');
    await fixture.press('agreement_btn_agree');
    if (platform === 'ios') await act(async () => fixture.modal().onDismiss());
    assert.equal(host.props.has('email_passkey_login'), true);
  })));
}

test('iOS email waits for agreement dismissal and accepts only a verified login response', nativeBoundary, async () => withNativeHost(async host => loginFixture(host, 'ios', async fixture => {
  await fixture.press('login_email');
  await fixture.press('agreement_btn_agree');
  assert.equal(host.props.has('email_code_address'), false);
  await act(async () => fixture.modal().onDismiss());
  await act(async () => host.props.get('email_code_address').onChangeText(' reader@example.test '));
  await act(async () => host.props.get('email_code_send').onPress());
  assert.deepEqual(fixture.accepted, []);
  await act(async () => host.props.get('email_code_value').onChangeText('012345'));
  await act(async () => host.props.get('email_code_verify').onPress());
  assert.deepEqual(fixture.requests.map(value => JSON.parse(JSON.stringify(value))), [
    {email: 'reader@example.test', locale: 'en'},
    {email: 'reader@example.test', request_id: 'challenge', code: '012345'},
  ]);
  assert.deepEqual(fixture.accepted.map(values => values.slice(0, 2)), [['synthetic', 'fixture']]);
}, {}, true)));

test('dismissing Android email verification aborts the request and ignores its eventual session', nativeBoundary, async () => withNativeHost(async host => loginFixture(host, 'android', async fixture => {
  const gate = deferred();
  let signal;
  fixture.verifyEmail(value => {signal = value; return gate.promise});
  await fixture.press('login_email');
  await fixture.press('agreement_btn_agree');
  await act(async () => host.props.get('email_code_address').onChangeText('reader@example.test'));
  await act(async () => host.props.get('email_code_send').onPress());
  await act(async () => host.props.get('email_code_value').onChangeText('012345'));
  await act(async () => host.props.get('email_code_verify').onPress());
  await act(async () => host.props.get('email_code_cancel').onPress());
  assert.equal(signal.aborted, true);
  await act(async () => gate.resolve({token: 'retired-token', user_id: 'retired-user'}));
  assert.deepEqual(fixture.accepted, []);
}, {}, true)));

test('replacing the API origin retires the email flow before a late verification can sign in', nativeBoundary, async () => withNativeHost(async host => loginFixture(host, 'android', async fixture => {
  const gate = deferred();
  let signal;
  fixture.verifyEmail(value => {signal = value; return gate.promise});
  await fixture.press('login_email');
  await fixture.press('agreement_btn_agree');
  await act(async () => host.props.get('email_code_address').onChangeText('reader@example.test'));
  await act(async () => host.props.get('email_code_send').onPress());
  await act(async () => host.props.get('email_code_value').onChangeText('012345'));
  await act(async () => host.props.get('email_code_verify').onPress());
  await fixture.changeOrigin();
  assert.equal(signal.aborted, true);
  await act(async () => gate.resolve({token: 'retired-token', user_id: 'retired-user'}));
  assert.deepEqual(fixture.accepted, []);
  await fixture.press('login_email');
  assert.equal(host.props.get('email_code_address').value, '');
}, {}, true)));

test('email login releases a consumed challenge when local session persistence fails', nativeBoundary, async () => withNativeHost(async host => loginFixture(host, 'android', async fixture => {
  const storage = new FixtureMemoryPreferences({});
  const sessions = new SessionController(new PreferenceStore(storage), {leave: async () => {}, enter: async () => {}});
  await sessions.restoreLocal();
  storage.compareAndSwap = async () => {throw new Error('Synthetic preference write failed');};
  fixture.useSessions(sessions);
  await fixture.render();
  await fixture.press('login_email');
  await fixture.press('agreement_btn_agree');
  await act(async () => host.props.get('email_code_address').onChangeText('reader@example.test'));
  await act(async () => host.props.get('email_code_send').onPress());
  await act(async () => host.props.get('email_code_value').onChangeText('012345'));
  await act(async () => host.props.get('email_code_verify').onPress());
  assert.equal(sessions.getSnapshot().status, 'unauthenticated');
  assert.equal(host.props.get('email_code_verify').busy, false);
  assert.equal(host.props.get('email_code_verify').disabled, true);
  assert.match(host.window.document.body.textContent, /email_auth_verify_failed/);
}, {}, true)));

for (const method of ['email', 'passkey']) test(`${method} login keeps the dialog open while a verified session is committing`, nativeBoundary, async () => withNativeHost(async host => loginFixture(host, 'android', async fixture => {
  const storage = new FixtureMemoryPreferences({}), gate = deferred();
  const sessions = new SessionController(new PreferenceStore(storage), {leave: async () => {}, enter: async () => {}});
  await sessions.restoreLocal();
  const swap = storage.compareAndSwap.bind(storage);
  let writing = false;
  storage.compareAndSwap = async (...args) => {
    writing = true;
    await gate.promise;
    return swap(...args);
  };
  fixture.useSessions(sessions);
  await fixture.render();
  await fixture.press('login_email');
  await fixture.press('agreement_btn_agree');
  await act(async () => host.props.get('email_code_address').onChangeText('reader@example.test'));
  if (method === 'passkey') await act(async () => host.props.get('email_passkey_login').onPress());
  else {
    await act(async () => host.props.get('email_code_send').onPress());
    await act(async () => host.props.get('email_code_value').onChangeText('012345'));
    await act(async () => host.props.get('email_code_verify').onPress());
  }
  assert.equal(writing, true);
  let dismissedLink = 0;
  await fixture.setEmailLink({state: {status: 'agreement'}, confirm: async () => {throw new Error('Cannot replace a committing session');}, dismiss: () => {dismissedLink++;}});
  assert.equal(dismissedLink, 1);
  assert.equal(host.props.get('email_code_cancel').disabled, true);
  await act(async () => host.props.get('email_code_cancel').onPress());
  assert.notEqual(host.window.document.querySelector(`[data-testid="${method === 'email' ? 'email_code_value' : 'email_code_address'}"]`), null);
  await act(async () => gate.resolve());
  assert.equal(sessions.getSnapshot().session.userId, 'fixture');
}, {}, true)));


for (const platform of ['ios', 'android']) test(`mounted ${platform} mailbox Passkey obeys agreement and existing session acceptance`, nativeBoundary, async () => withNativeHost(async host => loginFixture(host, platform, async fixture => {
  await fixture.press('login_email');
  assert.equal(fixture.requests.length, 0);
  await fixture.press('agreement_btn_agree');
  if (platform === 'ios') await act(async () => fixture.modal().onDismiss());
  assert.equal(host.props.get('email_passkey_login').disabled, true);
  await act(async () => host.props.get('email_code_address').onChangeText(' reader@example.test '));
  await act(async () => host.props.get('email_passkey_login').onPress());
  assert.equal(fixture.requests[0].email, 'reader@example.test');
  assert.equal(fixture.requests[1].type, 'passkey');
  assert.equal(fixture.requests[1].request_id, 'passkey-challenge');
  assert.equal(fixture.accepted.length, 1);
  assert.equal(host.window.document.querySelector('[data-testid="email_code_address"]'), null);
}, {}, true)));

for (const replacement of ['dismiss', 'origin', 'account', 'unmount']) test(`mounted Passkey completion after ${replacement} cannot dispatch login`, nativeBoundary, async () => withNativeHost(async host => loginFixture(host, 'android', async fixture => {
  const gate = deferred(); fixture.passkey(() => gate.promise);
  await fixture.press('login_email'); await fixture.press('agreement_btn_agree');
  await act(async () => host.props.get('email_code_address').onChangeText('reader@example.test'));
  await act(async () => host.props.get('email_passkey_login').onPress());
  if (replacement === 'dismiss') await act(async () => host.props.get('email_code_cancel').onPress());
  else if (replacement === 'origin') await fixture.changeOrigin();
  else if (replacement === 'account') fixture.setUser();
  else await host.unmount();
  await act(async () => gate.resolve({id: 'late', response: {}}));
  assert.equal(fixture.requests.length, 1);
  assert.equal(fixture.accepted.length, 0);
}, {}, true)));

for (const platform of ['ios', 'android']) test(`unsupported ${platform} hides Passkey login while email remains usable`, nativeBoundary, async () => withNativeHost(async host => loginFixture(host, platform, async fixture => {
  await fixture.setProfile('beta');
  await fixture.setPasskeySupported(false);
  await fixture.press('login_email');
  await fixture.press('agreement_btn_agree');
  if (platform === 'ios') await act(async () => fixture.modal().onDismiss());
  assert.equal(host.props.has('email_passkey_login'), false);
  await act(async () => host.props.get('email_code_address').onChangeText('reader@example.test'));
  await act(async () => host.props.get('email_code_send').onPress());
  assert.deepEqual(fixture.requests.map(value => JSON.parse(JSON.stringify(value))), [{email: 'reader@example.test', locale: 'en'}]);
})));

for (const platform of ['ios', 'android']) test(`mounted ${platform} email link waits for the existing agreement before submitting`, nativeBoundary, async () => withNativeHost(async host => loginFixture(host, platform, async fixture => {
  let confirmed = 0, dismissed = 0;
  await fixture.setEmailLink({state: {status: 'agreement'}, confirm: async () => {confirmed++;}, dismiss: () => {dismissed++;}});
  assert.equal(fixture.modal().visible, true); assert.equal(confirmed, 0);
  await fixture.press('agreement_btn_agree');
  if (platform === 'ios') {assert.equal(confirmed, 0); await act(async () => fixture.modal().onDismiss());}
  assert.equal(confirmed, 1); assert.equal(dismissed, 0); assert.equal(fixture.providers.length, 0);
})));

for (const platform of ['ios', 'android']) test(`mounted ${platform} declining email-link agreement discards the pending proof`, nativeBoundary, async () => withNativeHost(async host => loginFixture(host, platform, async fixture => {
  let confirmed = 0, dismissed = 0;
  await fixture.setEmailLink({state: {status: 'agreement'}, confirm: async () => {confirmed++;}, dismiss: () => {dismissed++;}});
  await fixture.press('agreement_btn_disagree');
  if (platform === 'ios') await act(async () => fixture.modal().onDismiss());
  assert.equal(confirmed, 0); assert.equal(dismissed, 1);
})));
for (const platform of ['ios', 'android']) test(`mounted ${platform} canceled email-link owner closes its stale agreement`, nativeBoundary, async () => withNativeHost(async host => loginFixture(host, platform, async fixture => {
  let confirmed = 0;
  const actions = {confirm: async () => {confirmed++;}, dismiss: () => {}};
  await fixture.setEmailLink({...actions, state: {status: 'agreement'}});
  assert.equal(fixture.modal().visible, true);
  await fixture.setEmailLink({...actions, state: {status: 'idle'}});
  assert.equal(fixture.modal().visible, false);
  if (platform === 'ios') await act(async () => fixture.modal().onDismiss());
  assert.equal(confirmed, 0);
})));
