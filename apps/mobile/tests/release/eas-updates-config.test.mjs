import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

function appConfig(env) {
  const exports = {}, code = ts.transpileModule(readFileSync(new URL('../../app.config.ts', import.meta.url), 'utf8'), {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022}}).outputText;
  const boundaries = {'./assets/source-auth-public.json': {default: {}}, './tooling/deploy-environment.cjs': {applyMobileEnvironment() {}},
    './tooling/build-version.cjs': {readBuildVersion: () => ({version: '1.0.25', build: '794'})}};
  vm.runInNewContext(code, {URL, exports, process: {env}, require: name => {assert.ok(Object.hasOwn(boundaries, name), name); return boundaries[name];}});
  return JSON.parse(JSON.stringify(exports.default));
}

const ota = {SLAX_MOBILE_OTA: '1'};

test('EAS production builds check the production channel on launch without waiting, bound to the native version', () => {
  const config = appConfig(ota);
  assert.deepEqual(config.runtimeVersion, {policy: 'nativeVersion'});
  assert.deepEqual(config.updates, {enabled: true, url: `https://u.expo.dev/${config.extra.eas.projectId}`, checkAutomatically: 'ON_LOAD',
    fallbackToCacheTimeout: 0, requestHeaders: {'expo-channel-name': 'production'}});
  assert.equal(appConfig({...ota, EXPO_PUBLIC_SLAX_API_URL: 'https://api-reader.slax.com'}).updates.enabled, true);
  const production = JSON.parse(readFileSync(new URL('../../eas.json', import.meta.url), 'utf8')).build.production;
  assert.equal(production.channel, 'production');
  assert.equal(production.env.SLAX_MOBILE_OTA, '1');
  assert.match(JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')).scripts['update:publish'], /^SLAX_MOBILE_OTA=1 .*eas update --channel production /);
});

test('development manifest override is local-only and ignored in OTA contexts', () => {
  const local = {SLAX_MOBILE_DEV_MANIFEST: '1'};
  assert.equal(appConfig(local).runtimeVersion, '1.0.0');
  assert.deepEqual(appConfig(local).updates, {enabled: false});
  assert.deepEqual(appConfig({...ota, ...local}).runtimeVersion, {policy: 'nativeVersion'});
  assert.equal(appConfig({...ota, ...local}).updates.enabled, true);
  assert.equal(appConfig({...ota, ...local, EXPO_PUBLIC_SLAX_API_URL: 'https://fixture.invalid'}).runtimeVersion, '1.0.25(794)');
  assert.equal(appConfig({...ota, ...local, EXPO_PUBLIC_SLAX_UI_FIXTURE: 'library'}).runtimeVersion, '1.0.0', 'Fixture runtime behavior is independent of the ignored dev override');
});

test('local, fixture and non-production-origin builds never receive production updates', () => {
  assert.deepEqual(appConfig({}).updates, {enabled: false});
  assert.deepEqual(appConfig({SLAX_MOBILE_OTA: 'true'}).updates, {enabled: false});
  for (const env of [{EXPO_PUBLIC_SLAX_UI_FIXTURE: 'library'}, {EXPO_PUBLIC_SLAX_ADOPTION_FIXTURE: '1'}, {EXPO_PUBLIC_SLAX_API_URL: 'https://reader-api.slax.dev'},
    {EXPO_PUBLIC_SLAX_BETA_API_URL: 'https://reader-api.slax.dev'}, {EXPO_PUBLIC_SLAX_WEB_URL: 'https://reader.slax.dev'}, {EXPO_PUBLIC_SLAX_WEB_DOMAIN: '.slax.dev'}]) {
    assert.deepEqual(appConfig({...ota, ...env}).updates, {enabled: false}, JSON.stringify(env));
  }
});

test('local native projects expose an explicit runtime version to the development server', () => {
  assert.equal(appConfig({}).runtimeVersion, '1.0.25(794)');
  assert.equal(appConfig({EXPO_PUBLIC_SLAX_WEB_URL: 'https://r.slax.dev'}).runtimeVersion, '1.0.25(794)');
  assert.equal(appConfig({EXPO_PUBLIC_SLAX_UI_FIXTURE: 'library'}).runtimeVersion, '1.0.0');
});

test('packaging projects let the native appearance follow the operating system', () => {
  assert.equal(appConfig(ota).userInterfaceStyle, 'automatic');
  const ios = readFileSync(new URL('../../ios/SlaxReader/Info.plist', import.meta.url), 'utf8');
  const android = readFileSync(new URL('../../android/app/src/main/res/values/strings.xml', import.meta.url), 'utf8');
  assert.match(ios, /<key>UIUserInterfaceStyle<\/key>\s*<string>Automatic<\/string>/);
  assert.match(android, /<string name="expo_system_ui_user_interface_style"[^>]*>automatic<\/string>/);
});


test('email App Links add only the exact login path while preserving credential association and fixture isolation', () => {
  const config = appConfig({});
  const hosts = ['r.slax.dev', 'r-beta.slax.com', 'r.slax.com'];
  for (const host of hosts) {
    assert.ok(config.ios.associatedDomains.includes(`webcredentials:${host}`));
    assert.ok(config.ios.associatedDomains.includes(`applinks:${host}`));
    const filter = config.android.intentFilters.find(item => item.data.some(data => data.host === host));
    assert.equal(filter.autoVerify, true);
    assert.deepEqual(filter.data, [{scheme: 'https', host, path: '/email-login'}]);
  }
  assert.deepEqual(appConfig({EXPO_PUBLIC_SLAX_UI_FIXTURE: 'library'}).ios.associatedDomains, []);
  assert.deepEqual(appConfig({EXPO_PUBLIC_SLAX_UI_FIXTURE: 'library'}).android.intentFilters, []);
  const aasa = JSON.parse(readFileSync(new URL('../../../web/public/.well-known/apple-app-site-association', import.meta.url), 'utf8'));
  assert.deepEqual(aasa.webcredentials.apps, ['8G3A932HJG.app.slax.reader']);
  assert.deepEqual(aasa.applinks.details[0].components, [{'/': '/email-login'}]);
  const assets = JSON.parse(readFileSync(new URL('../../../web/public/.well-known/assetlinks.json', import.meta.url), 'utf8'));
  assert.ok(assets[0].relation.includes('delegate_permission/common.get_login_creds'));
  assert.ok(assets[0].relation.includes('delegate_permission/common.handle_all_urls'));
});
