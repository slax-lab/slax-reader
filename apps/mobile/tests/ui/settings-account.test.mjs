import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {existsSync, readFileSync} from 'node:fs';
import {dirname, resolve} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import vm from 'node:vm';
import ts from 'typescript';
import React, {act} from 'react';
import {PreferenceStore} from '../../src/data/preferences.ts';
import {SessionController, SessionChangedError} from '../../src/domain/session.ts';
import {deleteCurrentAccount} from '../../src/domain/delete-account.ts';
import {MemoryPreferences} from '../data/helpers.ts';

const require = createRequire(import.meta.url);
const domPath = require.resolve('happy-dom', {paths: [new URL('../../../../node_modules/.pnpm/node_modules/', import.meta.url).pathname]});
const linkedPlatform = (platform, user_name = '') => ({platform, user_name, created_at: new Date('2026-11-01T00:00:00Z')});
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((yes, no) => {resolve = yes; reject = no;});
  return {promise, resolve, reject};
};

function modules(boundaries, development = false) {
  const loaded = new Map();
  function load(path) {
    if (loaded.has(path)) return loaded.get(path);
    const exports = {};
    loaded.set(path, exports);
    const code = ts.transpileModule(readFileSync(path, 'utf8'), {
      compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React, esModuleInterop: true},
    }).outputText;
    vm.runInNewContext(code, {
      exports, __DEV__: development, AbortController, Date, Error, URL, console, setTimeout, clearTimeout,
      require(name) {
        if (Object.hasOwn(boundaries, name)) return boundaries[name];
        assert.ok(name.startsWith('.'), `Unexpected external dependency ${name}`);
        const base = resolve(dirname(path), name);
        const resolved = [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`].find(file => existsSync(file) && /\.tsx?$/.test(file));
        assert.ok(resolved, `Cannot resolve ${name} from ${path}`);
        return load(resolved);
      },
    });
    return exports;
  }
  return file => load(fileURLToPath(new URL(file, import.meta.url)));
}

async function mounted(run) {
  const {Window} = await import(pathToFileURL(domPath).href);
  const window = new Window();
  const names = ['window', 'document', 'navigator', 'HTMLElement', 'IS_REACT_ACT_ENVIRONMENT'];
  const previous = new Map(names.map(name => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
  for (const name of names) Object.defineProperty(globalThis, name, {value: name === 'IS_REACT_ACT_ENVIRONMENT' ? true : name === 'window' ? window : window[name], configurable: true, writable: true});
  const {createRoot} = await import('react-dom/client');
  const root = createRoot(window.document.body.appendChild(window.document.createElement('div')));
  try {await run(root);} finally {
    await act(async () => root.unmount());
    window.close();
    for (const name of names) {
      const old = previous.get(name);
      if (old) Object.defineProperty(globalThis, name, old); else delete globalThis[name];
    }
  }
}

async function harness(root, platform = 'ios', development = false) {
  const nodes = new Map(), scripts = [], listeners = new Set();
  const native = name => React.forwardRef((props, ref) => {
    const key = React.useRef(Symbol(name)).current;
    React.useLayoutEffect(() => {nodes.set(key, {name, props}); return () => nodes.delete(key);});
    React.useImperativeHandle(ref, () => ({injectJavaScript: value => scripts.push(value)}), []);
    return props.visible === false ? null : React.createElement('div', null, props.children, props.actions);
  });
  const h = {
    owner: 'owner-a', focused: true, origin: 'https://api.test', scripts, listeners,
    rssRequests: [], mutations: [], deletionRequests: [], navigation: [], headers: [],
    labs: async () => ({features: [{key: 'rss', enabled: false}, {key: 'pdf', enabled: true}]}),
    enable: async () => {}, deletion: async () => ({canDelete: false, reason: 'active_subscription'}),
    passkeySupported: true, passkeyList: [], passkeyDeletes: [], passkeyCreates: [],
    nativePasskey: async () => ({id: 'passkey', response: {}}),
    platforms: async () => [], linked: [], platformReads: [],
    authorization: [], providerStarts: [], providerFinishes: [], proofs: [],
    authorize: async type => ({type, platform, code: 'provider-proof', redirect_uri: ''}),
  };
  const store = new PreferenceStore(new MemoryPreferences({auth_token: 'fixture-token', user_id: 'fixture-user'}));
  const sessions = new SessionController(store, {enter: async () => {}, leave: async () => {}});
  await sessions.restore();
  h.store = store;
  h.sessions = sessions;
  const runtime = {getNativeResourceOwner: () => h.owner};
  const api = {
    rssLabs(signal) {h.rssRequests.push(signal); return h.labs(signal);},
    rssEnable(value, signal) {h.mutations.push({value, signal}); return h.enable(value, signal);},
    setLab: async () => {},
    deleteAccount(signal) {h.deletionRequests.push(signal); return h.deletion(signal);},
    getPasskeys: async () => h.passkeyList,
    getPasskeyRegistrationChallenge: async () => ({purpose: 'register', request_id: 'passkey-challenge', options: {challenge: 'challenge'}}),
    registerPasskey: async body => {h.passkeyCreates.push(body); h.passkeyList = [{id: 1, name: body.name, created_at: '2026-11-12T00:00:00Z', last_used_at: null}]; return {linked: true};},
    deletePasskey: async id => {h.passkeyDeletes.push(id); h.passkeyList = h.passkeyList.filter(item => item.id !== id); return {deleted: true, credential_state: {rp_id: 'reader.test', user_handle: 'owner', credential_ids: []}};},
    getLinkedPlatforms: signal => {h.platformReads.push(signal); return h.platforms(signal);},
    startProviderLink(body) {h.providerStarts.push(body); return Promise.resolve({type: body.type, state: 'provider-state', nonce: 'provider-nonce'});},
    finishProviderLink(body) {h.providerFinishes.push(body); h.linked.push(linkedPlatform(body.type)); return Promise.resolve({linked: true});},
    sendBindingEmail: async () => ({request_id: 'binding-challenge', expires_in: 300, resend_after: 60}),
    verifyBindingEmail: async proof => {h.proofs.push(proof); h.linked.push(linkedPlatform('mail', proof.email)); return {email: proof.email};},
  };
  const t = value => value;
  h.preferences = store;
  h.settings = {};
  h.appearancePreference = 'system';
  h.appearanceWrites = [];
  h.saveAppearance = async value => {h.appearanceWrites.push(value); h.appearancePreference = value;};
  const useMobileAppearancePreference = () => {
    const [preference, setPreference] = React.useState(h.appearancePreference);
    return {preference, setPreference: async value => {await h.saveAppearance(value); setPreference(value);}};
  };
  const useMobile = () => ({
    api, runtime, sessions, t, session: sessions.getSnapshot(), nativeResourceOwner: h.owner,
    settings: h.settings, preferences: h.preferences, locale: h.locale ?? 'en',
    config: {isBeta: h.isBeta ?? false, webUrl: h.webUrl ?? 'https://reader.test', apiUrl: h.origin, platform, development},
  });
  const appState = {
    currentState: 'active',
    addEventListener(name, callback) {
      assert.equal(name, 'change');
      listeners.add(callback);
      return {remove: () => listeners.delete(callback)};
    },
  };
  const ui = Object.fromEntries(['ScreenSurface', 'SourceButton', 'SourceDialog', 'SourceIcon', 'SourceSwitch', 'SourceText', 'TextAction', 'Divider'].map(name => [name, native(name)]));
  const load = modules({
    react: React,
    'react-native': {AppState: appState, Platform: {OS: platform}, StyleSheet: {create: value => value}, ...Object.fromEntries(['Pressable', 'ScrollView', 'TextInput', 'View'].map(name => [name, native(name)]))},
    'react-native-webview': {WebView: native('WebView')},
    '@react-navigation/native': {useFocusEffect: callback => React.useEffect(() => h.focused ? callback() : undefined, [callback, h.focused])},
    '../runtime': {useMobile, useMobileSettings: () => h.settings, useMobileAppearancePreference},
    '../components': ui,
    '../components/SourceUI': ui,
    '../components/SourceParagraph': {SourceParagraph: native('SourceParagraph')},
    '../domain/delete-account': {deleteCurrentAccount},
    '../domain/session': {SessionChangedError},
    '../native/passkeys': {nativePasskeys: {isSupported: () => h.passkeySupported, register: (...args) => h.nativePasskey(...args), authenticate: async () => null}},
    '../auth/providers': {authenticate: (type, nonce) => {h.authorization.push([type, nonce]); return h.authorize(type);}},
    'expo-file-system': {File: class {constructor() {assert.fail('Production UI must not access fixture files');}}},
  });
  h.all = name => [...nodes.values()].filter(node => node.name === name).map(node => node.props);
  h.one = (name, predicate = () => true) => {
    const matches = h.all(name).filter(predicate);
    assert.equal(matches.length, 1, `${name}: expected one node, got ${matches.length}`);
    return matches[0];
  };
  h.renderRoute = async name => {
    const {[name]: Screen} = load(`../../src/screens/${name}.tsx`);
    const navigation = {navigate: (...args) => h.navigation.push(args), setOptions: value => h.headers.push(value)};
    const {MobileAppearanceScope} = load('../../src/theme/appearance.tsx');
    h.render = () => root.render(React.createElement(MobileAppearanceScope, {night: h.appearancePreference === 'dark'}, React.createElement(Screen, {navigation})));
    await act(async () => h.render());
  };
  h.renderRss = async () => {
    const {useAccountScope} = load('../../src/settings/account-scope.ts');
    const {useRssLab} = load('../../src/settings/useRssLab.ts');
    function Probe() {
      const scope = useAccountScope({...useMobile(), apiOrigin: h.origin});
      h.rss = useRssLab(api, scope);
      return null;
    }
    h.render = () => root.render(React.createElement(Probe));
    await act(async () => h.render());
  };
  h.background = status => act(async () => {
    appState.currentState = status;
    for (const callback of listeners) callback(status);
  });
  h.rerender = () => act(async () => h.render());
  h.button = () => h.one('SourceButton', props => props.label === 'delete_account_button');
  h.dialog = () => h.one('SourceDialog', props => props.title === 'delete_account_confirm_title');
  h.notice = () => h.one('WebView');
  h.readNotice = async (bottom = true) => {
    const url = h.notice().source.uri;
    await act(async () => h.notice().onLoadStart());
    await act(async () => h.notice().onLoad({nativeEvent: {url}}));
    const generation = Number(scripts.at(-1).match(/generation:(\d+)/)[1]);
    await act(async () => h.notice().onMessage({nativeEvent: {url: 'https://reader.test', data: JSON.stringify({
      kind: 'delete-notice-geometry', generation, documentUrl: url,
      ready: true, hasContent: true, height: 1200, visible: 600, y: bottom ? 600 : 0,
    })}}));
  };
  h.ask = () => act(async () => h.button().onPress());
  h.confirm = () => act(async () => h.one('TextAction', props => props.label === 'delete_account_confirm_button').onPress());
  return h;
}

test('Settings route renders original choices, language, image preference and delete navigation with real state', async () => mounted(async root => {
  const h = await harness(root);
  await h.renderRoute('SettingsScreen');
  assert.equal(h.headers.at(-1).headerTitleAlign, 'center');
  assert.deepEqual(h.all('Pressable').filter(props => props.accessibilityLabel && props.accessibilityState && 'selected' in props.accessibilityState).map(props => props.accessibilityLabel), ['30', '50', '100', '200', '∞']);
  await act(async () => h.one('Pressable', props => props.accessibilityLabel === '∞').onPress());
  await act(async () => h.one('Pressable', props => props.accessibilityRole === 'checkbox').onPress());
  await act(async () => h.one('Pressable', props => props.testID === 'setting_language').onPress());
  await act(async () => h.all('Pressable').filter(props => props.accessibilityRole === 'radio')[0].onPress());
  const values = await h.store.read();
  assert.equal(values.cache_count, -1);
  assert.equal(values.download_images, 0);
  assert.equal(values.user_language, 'zh');
  assert.equal(h.one('SourceDialog', props => props.title === 'setting_language').visible, false);
  await act(async () => h.one('SourceButton', props => props.label === 'setting_delete_account').onPress());
  assert.deepEqual(h.navigation, [['DeleteAccount']]);
}));

test('Settings offers one localized appearance picker with device-level choices before account data admission', async () => mounted(async root => {
  const h = await harness(root);
  h.owner = null;
  await h.renderRoute('SettingsScreen');
  const row = () => h.one('Pressable', props => props.accessibilityLabel === 'setting_appearance');
  const dialog = () => h.one('SourceDialog', props => props.title === 'setting_appearance');
  const choices = () => h.all('Pressable').filter(props => props.accessibilityRole === 'radio');
  assert.equal(row().accessibilityValue.text, 'setting_appearance_system');
  assert.equal(row().style[0].backgroundColor, '#FFFFFF');
  assert.equal(dialog().visible, false);
  await act(async () => row().onPress());
  assert.deepEqual(choices().map(props => props.accessibilityLabel), ['setting_appearance_light', 'setting_appearance_dark', 'setting_appearance_system']);
  assert.deepEqual(choices().map(props => props.accessibilityState.checked), [false, false, true]);
  await act(async () => choices()[1].onPress());
  assert.deepEqual(h.appearanceWrites, ['dark']);
  assert.equal(row().accessibilityValue.text, 'setting_appearance_dark');
  assert.equal(dialog().visible, false);
  await h.rerender();
  assert.equal(row().style[0].backgroundColor, '#202420');
  await act(async () => row().onPress());
  assert.deepEqual(choices().map(props => props.accessibilityState.checked), [false, true, false]);
  await act(async () => choices()[0].onPress());
  await act(async () => row().onPress());
  await act(async () => choices()[2].onPress());
  assert.deepEqual(h.appearanceWrites, ['dark', 'light', 'system']);
}));

test('failed appearance save preserves the selected preference and shows the localized Settings error', async () => mounted(async root => {
  const h = await harness(root);
  h.appearancePreference = 'dark';
  h.saveAppearance = async () => {throw new Error('Private storage details');};
  await h.renderRoute('SettingsScreen');
  const row = () => h.one('Pressable', props => props.accessibilityLabel === 'setting_appearance');
  await act(async () => row().onPress());
  await act(async () => h.one('Pressable', props => props.accessibilityLabel === 'setting_appearance_light').onPress());
  assert.equal(row().accessibilityValue.text, 'setting_appearance_dark');
  assert.equal(h.one('SourceDialog', props => props.title === 'setting_appearance').visible, false);
  assert.equal(h.one('SourceDialog', props => props.title === 'feedback_error_title').visible, true);
  assert.ok(h.all('SourceText').some(props => props.children === 'setting_appearance_error'));
  assert.ok(!h.all('SourceText').some(props => props.children === 'Private storage details'));
}));

test('Settings preference errors are shown only for the active owner and disposed writes cannot mutate', async () => mounted(async root => {
  const h = await harness(root), pending = deferred();
  h.preferences = {update: edit => {h.edit = edit; return pending.promise;}};
  await h.renderRoute('SettingsScreen');
  await act(async () => h.one('Pressable', props => props.accessibilityLabel === '30').onPress());
  const oldEdit = h.edit;
  h.owner = 'owner-b';
  await h.rerender();
  const values = {};
  oldEdit(values);
  assert.deepEqual(values, {});
  await act(async () => pending.reject(new Error('Old preference failure')));
  assert.equal(h.one('SourceDialog', props => props.title === 'feedback_error_title').visible, false);
  h.preferences = {update: async () => {throw new Error('Current preference failure');}};
  await h.rerender();
  await act(async () => h.one('Pressable', props => props.accessibilityLabel === '30').onPress());
  assert.equal(h.one('SourceDialog', props => props.title === 'feedback_error_title').visible, true);
  assert.ok(h.all('SourceText').some(props => props.children === 'Current preference failure'));
}));

test('RSS waits for ownership admission and loads after null owner becomes admitted without remount', async () => mounted(async root => {
  const h = await harness(root);
  h.owner = null;
  await h.renderRss();
  assert.equal(h.rssRequests.length, 0);
  h.owner = 'admitted';
  await h.rerender();
  assert.equal(h.rssRequests.length, 1);
  assert.equal(h.rss.ready, true);
}));

test('RSS cancels account/origin replacement, rejects old success and failure, and keeps the replacement flight', async () => mounted(async root => {
  const h = await harness(root), first = deferred(), second = deferred();
  h.labs = () => first.promise;
  await h.renderRss();
  h.owner = 'owner-b'; h.labs = () => second.promise;
  await h.rerender();
  assert.equal(h.rssRequests[0].aborted, true);
  await act(async () => first.resolve({features: [{key: 'rss', enabled: true}]}));
  assert.equal(h.rss.ready, false);
  await act(async () => {void h.rss.load();});
  assert.equal(h.rssRequests.length, 2);
  h.origin = 'https://new-api.test'; h.labs = async () => ({features: []});
  await h.rerender();
  assert.equal(h.rssRequests[1].aborted, true);
  await act(async () => second.reject(new Error('Old transport error')));
  assert.equal(h.rss.enabled, false);
  assert.equal(h.rss.failed, false);
  assert.equal(h.rss.busy, false);
}));

test('RSS foreground and focus own one subscription, cancellation, retry and mutation', async () => mounted(async root => {
  const h = await harness(root), pending = deferred();
  h.labs = () => pending.promise;
  await h.renderRss();
  assert.equal(h.listeners.size, 1);
  await h.background('background');
  assert.equal(h.rssRequests[0].aborted, true);
  await act(async () => {void h.rss.load(true);});
  assert.equal(h.mutations.length, 0);
  h.labs = async () => {throw new Error('Offline');};
  await h.background('active');
  assert.equal(h.rss.failed, true);
  h.labs = async () => ({features: [{key: 'rss', enabled: true}]});
  await act(async () => h.rss.load());
  assert.equal(h.rss.enabled, true);
  const mutation = deferred(); h.enable = () => mutation.promise;
  await act(async () => {void h.rss.load(false);});
  assert.equal(h.rss.busy, true);
  h.focused = false; await h.rerender();
  assert.equal(h.mutations[0].signal.aborted, true);
  assert.equal(h.listeners.size, 0);
  h.focused = true; await h.rerender();
  await act(async () => mutation.resolve());
  await act(async () => pending.resolve({features: []}));
  assert.equal(h.rss.enabled, true);
  assert.equal(h.listeners.size, 1);
  await act(async () => root.render(null));
  assert.equal(h.listeners.size, 0);
}));

test('RSS retains known state while a same-owner refocus request is pending', async () => mounted(async root => {
  const h = await harness(root);
  h.labs = async () => ({features: [{key: 'rss', enabled: true}]});
  await h.renderRss(); assert.equal(h.rss.ready, true); assert.equal(h.rss.enabled, true);
  h.focused = false; await h.rerender();
  const pending = deferred(); h.labs = () => pending.promise;
  h.focused = true; await h.rerender();
  assert.equal(h.rss.ready, true); assert.equal(h.rss.enabled, true); assert.equal(h.rss.busy, true);
  await act(async () => pending.resolve({features: []}));
  assert.equal(h.rss.enabled, false); assert.equal(h.rss.busy, false);
}));

test('DeleteAccount real route keeps blank/native-only notices disabled, requires bottom and confirmation', async () => mounted(async root => {
  const h = await harness(root);
  await h.renderRoute('DeleteAccountScreen');
  assert.equal(h.headers.at(-1).headerTitleAlign, 'left');
  assert.equal(h.button().disabled, true);
  await act(async () => h.notice().onScroll({nativeEvent: {contentSize: {height: 400}, layoutMeasurement: {height: 600}, contentOffset: {y: 0}}}));
  await h.ask();
  assert.equal(h.dialog().visible, false);
  await h.readNotice(false);
  assert.equal(h.button().disabled, true);
  await act(async () => h.notice().onScroll({nativeEvent: {contentSize: {height: 1200}, layoutMeasurement: {height: 600}, contentOffset: {y: 600}}}));
  assert.equal(h.button().disabled, false);
  const noticeUri = h.notice().source.uri;
  assert.equal(noticeUri, 'https://reader.test/delete-account-notice/app?slax-embed-appearance=light');
  h.appearancePreference = 'dark';
  await h.rerender();
  assert.equal(h.notice().source.uri, noticeUri);
  assert.equal(h.button().disabled, false);
  assert.equal(h.deletionRequests.length, 0);
  await h.ask();
  assert.equal(h.dialog().visible, true);
  assert.equal(h.deletionRequests.length, 0);
  await h.confirm();
  assert.equal(h.deletionRequests.length, 1);
  assert.ok(h.all('SourceText').some(props => props.children === '无法删除账号：您有正在进行的订阅，请先取消订阅后再试'));
  assert.equal(sessionsStatus(h), 'authenticated');
}));

const sessionsStatus = h => h.sessions.getSnapshot().status;

test('DeleteAccount early shell safely enables after admission without freezing its original null owner', async () => mounted(async root => {
  const h = await harness(root);
  h.owner = null;
  await h.renderRoute('DeleteAccountScreen');
  await h.readNotice();
  assert.equal(h.button().disabled, true);
  await h.ask();
  assert.equal(h.dialog().visible, false);
  h.owner = 'admitted';
  await h.rerender();
  assert.equal(h.button().disabled, false);
  await h.ask();
  h.deletion = async () => ({canDelete: true});
  await h.confirm();
  assert.equal(h.deletionRequests.length, 1);
  assert.equal(sessionsStatus(h), 'unauthenticated');
}));

test('DeleteAccount notice reload/error revokes confirmation and enforces fresh verified geometry', async () => mounted(async root => {
  const h = await harness(root);
  await h.renderRoute('DeleteAccountScreen');
  await h.readNotice(); await h.ask();
  const oldConfirm = h.one('TextAction', props => props.label === 'delete_account_confirm_button').onPress;
  await act(async () => h.notice().onHttpError());
  await act(async () => oldConfirm());
  assert.equal(h.deletionRequests.length, 0);
  assert.equal(h.dialog().visible, false);
  assert.equal(h.button().disabled, true);
  assert.equal(h.notice().onShouldStartLoadWithRequest({url: 'https://other.test/delete-account-notice'}), false);
  await h.readNotice();
  assert.equal(h.button().disabled, false);
}));

for (const outcome of ['success', 'denial', 'failure']) test(`DeleteAccount owner replacement aborts a pending ${outcome} and cannot affect another session`, async () => mounted(async root => {
  const h = await harness(root), pending = deferred();
  h.deletion = () => pending.promise;
  await h.renderRoute('DeleteAccountScreen'); await h.readNotice(); await h.ask(); await h.confirm();
  assert.equal(h.button().busy, true);
  await h.sessions.accept('replacement-token', 'replacement-user');
  h.owner = 'owner-b';
  await h.rerender();
  assert.equal(h.deletionRequests[0].aborted, true);
  await act(async () => outcome === 'failure' ? pending.reject(new Error('Stale failure')) : pending.resolve({canDelete: outcome === 'success', reason: 'active_subscription'}));
  assert.equal(h.sessions.getSnapshot().session.userId, 'replacement-user');
  assert.equal(h.one('SourceDialog', props => props.title === 'delete_account_error_title').visible, false);
  assert.equal(h.button().busy, false);
  assert.equal(h.button().disabled, true);
  assert.equal(h.dialog().visible, false);
  await h.ask();
  assert.equal(h.dialog().visible, false);
  assert.equal(h.deletionRequests.length, 1);
}));

test('DeleteAccount unmount aborts transport and stale same-user relogin cannot start a delete', async () => mounted(async root => {
  const h = await harness(root), pending = deferred();
  await h.renderRoute('DeleteAccountScreen'); await h.readNotice(); await h.ask();
  await h.sessions.accept('fixture-token', 'fixture-user');
  await h.confirm();
  assert.equal(h.deletionRequests.length, 0);
  await act(async () => root.render(null));
  await h.renderRoute('DeleteAccountScreen'); await h.readNotice(); await h.ask();
  h.deletion = () => pending.promise;
  await h.confirm();
  await act(async () => root.render(null));
  assert.equal(h.deletionRequests[0].aborted, true);
  await act(async () => pending.resolve({canDelete: true}));
  assert.equal(sessionsStatus(h), 'authenticated');
}));

test('development notice observer bounds diagnostics, validates fixture storage and disposes pending inspection', async () => mounted(async root => {
  const writes = [], scripts = [];
  let marker = async () => JSON.stringify({controlledFixture: true, fixtureVersion: 1});
  const load = modules({
    react: React,
    'expo-file-system': {File: class {
      constructor(directory, name) {this.directory = directory; this.name = name;}
      text() {assert.equal(this.name, 'slax-fixture.json'); return marker();}
      write(value) {writes.push({directory: this.directory, name: this.name, value: JSON.parse(value)});}
    }},
  }, true);
  const {fixtureActions} = load('../../src/components/fixture-actions.ts');
  const release = fixtureActions.activate('settings-notice');
  const {NoticeReadGate} = load('../../src/settings/notice-read-gate.ts');
  const {useDeleteNoticeObserver, useDeleteAccountFixture} = load('../../src/settings/development/useDeleteAccountFixture.ts');
  const gate = new NoticeReadGate('https://reader.test/delete-account-notice', true);
  const fixture = {dataDirectory: 'file:///cache/slax-ui-fixtures/settings-notice/'};
  const web = {current: {injectJavaScript: value => scripts.push(value)}};
  let observer, asks = 0, deletes = 0;
  let state = {canDelete: false, busy: false, confirm: false, askConfirmation() {asks++;}, async remove() {deletes++;}};
  function Probe() {
    observer = useDeleteNoticeObserver(fixture);
    useDeleteAccountFixture({fixture, observer, gate, read: true, state, web});
    return null;
  }
  try {
    await act(async () => root.render(React.createElement(Probe)));
    for (let index = 0; index < 30; index++) observer('geometry', {index}, gate.inspect());
    await fixtureActions.dispatch({kind: 'inspect-notice'});
    assert.equal(writes[0].name, 'delete-notice.json');
    assert.equal(writes[0].value.events.length, 16);
    await assert.rejects(fixtureActions.dispatch({kind: 'press-delete'}), /disabled/);
    await assert.rejects(fixtureActions.dispatch({kind: 'confirm-delete'}), /not open/);
    state = {...state, canDelete: true, confirm: true};
    await act(async () => root.render(React.createElement(Probe)));
    await fixtureActions.dispatch({kind: 'press-delete'});
    await fixtureActions.dispatch({kind: 'confirm-delete'});
    await fixtureActions.dispatch({kind: 'scroll', target: '#bottom'});
    assert.equal(asks, 1); assert.equal(deletes, 1);
    assert.match(scripts[0], /scrollIntoView/);
    marker = async () => '{}';
    await assert.rejects(fixtureActions.dispatch({kind: 'inspect-notice'}), /marker is invalid/);
    const pending = deferred(); marker = () => pending.promise;
    const inspection = fixtureActions.dispatch({kind: 'inspect-notice'});
    await act(async () => root.render(null));
    pending.resolve(JSON.stringify({controlledFixture: true, fixtureVersion: 1}));
    await inspection;
    assert.equal(writes.length, 1);
    await assert.rejects(fixtureActions.dispatch({kind: 'scroll'}), /no mounted handler/);
  } finally {release();}
}));

test('RSS mutation denial leaves the known setting intact, and retry success uses the requested value', async () => mounted(async root => {
  const h = await harness(root);
  await h.renderRss();
  h.enable = async () => {throw new Error('Denied');};
  await act(async () => h.rss.load(true));
  assert.equal(h.rss.enabled, false);
  assert.equal(h.rss.ready, true);
  assert.equal(h.rss.failed, true);
  h.enable = async () => {};
  await act(async () => h.rss.load(true));
  assert.equal(h.rss.enabled, true);
  assert.equal(h.rss.failed, false);
  assert.equal(h.mutations.length, 2);
}));

for (const replacement of ['owner', 'origin']) test(`DeleteAccount ${replacement} replacement revokes the admitted destructive route until remount`, async () => mounted(async root => {
  const h = await harness(root);
  await h.renderRoute('DeleteAccountScreen'); await h.readNotice(); await h.ask();
  if (replacement === 'owner') h.owner = 'new-owner'; else h.origin = 'https://replacement-api.test';
  await h.rerender();
  assert.equal(h.button().disabled, true);
  assert.equal(h.dialog().visible, false);
  await h.ask();
  assert.equal(h.dialog().visible, false);
  await act(async () => root.render(null));
  await h.renderRoute('DeleteAccountScreen'); await h.readNotice();
  assert.equal(h.button().disabled, false);
}));

for (const development of [false, true]) test(`Settings links a verified mailbox and a native provider without replacing the active session (development=${development})`, async () => mounted(async root => {
  const h = await harness(root, 'ios', development);
  h.linked = [linkedPlatform('google')];
  h.platforms = async () => [...h.linked];
  await h.renderRoute('SettingsScreen');
  const before = h.sessions.getSnapshot();
  await act(async () => h.one('SourceButton', props => props.label === 'email_auth_bind').onPress());
  await act(async () => h.one('TextInput', props => props.testID === 'email_code_address').onChangeText('owner@example.test'));
  await act(async () => h.one('SourceButton', props => props.testID === 'email_code_send').onPress());
  await act(async () => h.one('TextInput', props => props.testID === 'email_code_value').onChangeText('012345'));
  await act(async () => h.one('SourceButton', props => props.testID === 'email_code_verify').onPress());
  assert.deepEqual(h.proofs.map(value => JSON.parse(JSON.stringify(value))), [{email: 'owner@example.test', request_id: 'binding-challenge', code: '012345'}]);
  assert.ok(h.all('SourceText').some(props => props.children === 'owner@example.test'));

  await act(async () => h.one('SourceButton', props => props.label === 'email_auth_link_apple').onPress());
  assert.deepEqual(h.providerStarts.map(value => JSON.parse(JSON.stringify(value))), [{type: 'apple', platform: 'ios'}]);
  assert.deepEqual(h.authorization, [['apple', 'provider-nonce']]);
  assert.deepEqual(h.providerFinishes.map(value => JSON.parse(JSON.stringify(value))), [{type: 'apple', platform: 'ios', code: 'provider-proof', redirect_uri: '', state: 'provider-state'}]);
  assert.ok(h.all('SourceText').some(props => props.children === 'email_auth_apple_linked'));
  assert.deepEqual(h.sessions.getSnapshot(), before);
}));

test('Settings offers sign-in methods outside a development session', async () => mounted(async root => {
  const h = await harness(root, 'android');
  await h.renderRoute('SettingsScreen');
  assert.ok(h.all('SourceText').some(props => props.children === 'email_auth_methods'));
  assert.ok(h.all('SourceButton').some(props => props.label === 'email_auth_bind'));
}));

test('Android guides Apple linking to the same Web account and ignores late Google authorization after owner replacement', async () => mounted(async root => {
  const h = await harness(root, 'android', true), native = deferred();
  h.platforms = async () => [linkedPlatform('mail', 'owner@example.test')];
  h.authorize = () => native.promise;
  await h.renderRoute('SettingsScreen');
  assert.ok(h.all('SourceText').some(props => props.children === 'email_auth_link_apple_hint'));
  assert.deepEqual(h.all('SourceButton').filter(props => props.label.includes('apple')), []);
  assert.deepEqual(h.providerStarts, []);
  await act(async () => h.one('SourceButton', props => props.label === 'email_auth_link_google').onPress());
  assert.deepEqual(h.authorization, [['google', 'provider-nonce']]);
  h.owner = 'owner-b';
  h.platforms = async () => [linkedPlatform('mail', 'other@example.test'), linkedPlatform('apple')];
  await h.rerender();
  await act(async () => native.resolve({type: 'google', platform: 'android', code: 'retired-proof', redirect_uri: ''}));
  assert.deepEqual(h.providerFinishes, []);
  assert.equal(h.all('SourceText').some(props => props.children === 'owner@example.test'), false);
  assert.ok(h.all('SourceText').some(props => props.children === 'other@example.test'));
}));

test('Settings shows linked identities outside development without confusing mail collection with login email', async () => mounted(async root => {
  const h = await harness(root);
  h.platforms = async () => [linkedPlatform('email', 'collection@example.test'), linkedPlatform('mail', 'Reader@example.test'), linkedPlatform('google'), linkedPlatform('apple')];
  await h.renderRoute('SettingsScreen');
  for (const label of ['email_auth_google_linked', 'email_auth_apple_linked']) {
    assert.ok(h.all('SourceText').some(props => props.children === label));
  }
  assert.ok(h.all('SourceText').some(props => props.children === 'email_auth_methods'));
  assert.ok(h.all('SourceText').some(props => props.children === 'Reader@example.test'));
  assert.ok(h.all('SourceText').some(props => props.children === 'email_auth_address'));
  assert.ok(!h.all('SourceText').some(props => props.children === 'collection@example.test'));
  assert.ok(!h.all('SourceButton').some(props => props.label === 'email_auth_bind'));
}));

test('development Settings can bind email when only mail collection is present', async () => mounted(async root => {
  const h = await harness(root, 'ios', true);
  h.platforms = async () => [linkedPlatform('email', 'collection@example.test')];
  await h.renderRoute('SettingsScreen');
  assert.ok(h.all('SourceButton').some(props => props.label === 'email_auth_bind'));
  assert.ok(!h.all('SourceText').some(props => props.children === 'collection@example.test'));
}));

test('late platform refreshes are cancelled and cannot replace the next account display', async () => mounted(async root => {
  const h = await harness(root, 'ios', true), held = deferred();
  h.platforms = () => held.promise;
  await h.renderRoute('SettingsScreen');
  const retired = h.platformReads[0];
  h.owner = 'owner-b';
  h.platforms = async () => [linkedPlatform('mail', 'current@example.test')];
  await h.rerender();
  assert.equal(retired.aborted, true);
  await act(async () => held.resolve([linkedPlatform('mail', 'retired@example.test')]));
  assert.ok(h.all('SourceText').some(props => props.children === 'current@example.test'));
  assert.ok(!h.all('SourceText').some(props => props.children === 'retired@example.test'));
}));

test('a committed provider link does not become a mutation failure when its platform refresh fails', async () => mounted(async root => {
  const h = await harness(root, 'ios', true);
  let reads = 0;
  h.platforms = async () => {if (reads++) throw new Error('Offline'); return [];};
  await h.renderRoute('SettingsScreen');
  await act(async () => h.one('SourceButton', props => props.label === 'email_auth_link_google').onPress());
  assert.equal(h.providerFinishes.length, 1);
  assert.equal(reads, 2);
  assert.ok(!h.all('SourceText').some(props => props.accessibilityRole === 'alert'));
  assert.equal(h.one('SourceButton', props => props.label === 'email_auth_link_google').busy, false);
}));

test('a committed email link closes its proof dialog even when the platform refresh fails', async () => mounted(async root => {
  const h = await harness(root, 'ios', true);
  let reads = 0;
  h.platforms = async () => {if (reads++) throw new Error('Offline'); return [];};
  await h.renderRoute('SettingsScreen');
  await act(async () => h.one('SourceButton', props => props.label === 'email_auth_bind').onPress());
  await act(async () => h.one('TextInput', props => props.testID === 'email_code_address').onChangeText('owner@example.test'));
  await act(async () => h.one('SourceButton', props => props.testID === 'email_code_send').onPress());
  await act(async () => h.one('TextInput', props => props.testID === 'email_code_value').onChangeText('012345'));
  await act(async () => h.one('SourceButton', props => props.testID === 'email_code_verify').onPress());
  assert.equal(h.proofs.length, 1);
  assert.equal(reads, 2);
  assert.equal(h.all('TextInput').filter(props => props.testID === 'email_code_value').length, 0);
  assert.ok(!h.all('SourceText').some(props => props.accessibilityRole === 'alert'));
}));


for (const platform of ['ios', 'android']) test(`development ${platform} settings present provider actions before email binding`, async () => mounted(async root => {
  const h = await harness(root, platform, true);
  await h.renderRoute('SettingsScreen');
  const actions = h.all('SourceButton').map(props => props.label).filter(label => label.startsWith('email_auth_'));
  assert.deepEqual(actions, platform === 'ios'
    ? ['email_auth_link_google', 'email_auth_link_apple', 'email_auth_bind']
    : ['email_auth_link_google', 'email_auth_bind']);
}));

for (const platform of ['ios', 'android']) test(`development ${platform} settings keep the bound mailbox below provider status`, async () => mounted(async root => {
  const h = await harness(root, platform, true);
  h.platforms = async () => [linkedPlatform('mail', 'owner@example.test'), linkedPlatform('google'), linkedPlatform('apple')];
  await h.renderRoute('SettingsScreen');
  const labels = h.all('SourceText').map(props => props.children).filter(label => ['email_auth_google_linked', 'email_auth_apple_linked', 'email_auth_address'].includes(label));
  assert.deepEqual(labels, ['email_auth_google_linked', 'email_auth_apple_linked', 'email_auth_address']);
}));

test('mounted Passkey settings requires mailbox, creates on server and refreshes after deletion', async () => mounted(async root => {
  const h = await harness(root, 'ios', true);
  await h.renderRoute('SettingsScreen');
  assert.equal(h.one('SourceButton', props => props.label === 'passkey_create').disabled, true);
  h.platforms = async () => [linkedPlatform('mail', 'owner@example.test')];
  await h.background('background'); await h.background('active');
  await act(async () => h.one('SourceButton', props => props.label === 'passkey_create').onPress());
  assert.equal(h.passkeyCreates.length, 1);
  assert.equal(h.passkeyCreates[0].request_id, 'passkey-challenge');
  assert.equal(h.all('SourceButton').filter(props => props.label === 'passkey_delete').length, 1);
  await act(async () => h.one('SourceButton', props => props.label === 'passkey_delete').onPress());
  assert.deepEqual(h.passkeyDeletes, [1]);
  assert.equal(h.all('SourceButton').filter(props => props.label === 'passkey_delete').length, 0);
}));

for (const replacement of ['blur', 'origin', 'account']) test(`mounted Passkey registration after ${replacement} cannot attach to another owner`, async () => mounted(async root => {
  const h = await harness(root, 'ios', true), gate = deferred();
  h.platforms = async () => [linkedPlatform('mail', 'owner@example.test')];
  h.nativePasskey = () => gate.promise;
  await h.renderRoute('SettingsScreen');
  await act(async () => h.one('SourceButton', props => props.label === 'passkey_create').onPress());
  if (replacement === 'blur') h.focused = false;
  else if (replacement === 'origin') h.origin = 'https://replacement.test';
  else await h.sessions.signOut();
  await h.rerender();
  await act(async () => gate.resolve({id: 'late', response: {}}));
  assert.equal(h.passkeyCreates.length, 0);
}));

for (const webUrl of ['https://r.slax.dev', 'https://r-beta.slax.com', 'https://r.slax.com']) test(`non-development settings show email and Passkeys at ${webUrl}`, async () => mounted(async root => {
  const h = await harness(root, 'android', false);
  h.webUrl = webUrl;
  await h.renderRoute('SettingsScreen');
  assert.equal(h.all('SourceButton').filter(props => props.label === 'email_auth_bind').length, 1);
  assert.equal(h.all('SourceButton').filter(props => props.label === 'passkey_create').length, 1);
}));

for (const isBeta of [false, true]) test(`production-origin settings show Passkeys with either API channel: ${isBeta}`, async () => mounted(async root => {
  const h = await harness(root, 'android', false);
  h.webUrl = 'https://r.slax.com';
  h.isBeta = isBeta;
  await h.renderRoute('SettingsScreen');
  assert.equal(h.all('SourceButton').filter(props => props.label === 'email_auth_bind').length, 1);
  assert.equal(h.all('SourceButton').filter(props => props.label === 'passkey_create').length, 1);
}));

test('unsupported devices disable Passkey creation but keep existing credentials deletable', async () => mounted(async root => {
  const h = await harness(root, 'android', true);
  h.passkeySupported = false;
  h.platforms = async () => [linkedPlatform('mail', 'owner@example.test')];
  h.passkeyList = [{id: 1, name: 'Existing phone', created_at: '2026-11-12T00:00:00Z', last_used_at: null}];
  await h.renderRoute('SettingsScreen');
  const create = h.one('SourceButton', props => props.label === 'passkey_create');
  assert.equal(create.disabled, true);
  await act(async () => create.onPress());
  assert.equal(h.passkeyCreates.length, 0);
  const remove = h.one('SourceButton', props => props.label === 'passkey_delete');
  assert.equal(remove.disabled, false);
  await act(async () => remove.onPress());
  assert.deepEqual(h.passkeyDeletes, [1]);
  assert.equal(h.all('SourceButton').filter(props => props.label === 'passkey_delete').length, 0);
}));
