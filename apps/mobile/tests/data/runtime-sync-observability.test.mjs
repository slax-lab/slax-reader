import test from 'node:test';
import assert from 'node:assert/strict';
import {setImmediate} from 'node:timers/promises';
import {LogLevels} from '@powersync/common';
import * as frontendErrorLog from '@commons/frontend-utils/errorLog';
import {loadComponent} from '../reader/parity-host.mjs';
import {RuntimeActivity} from '../../src/data/runtime-activity.ts';
import {AccountDatabaseLease, AccountInactiveError} from '../../src/data/account-lease.ts';
import {PreferenceStore, PREFERENCE_KEYS} from '../../src/data/preferences.ts';
import {SessionController} from '../../src/domain/session.ts';
import {CredentialReadiness, ReauthenticationRequiredError, CredentialsUnavailableError} from '../../src/domain/credential-readiness.ts';
import {createMobileApi} from '../../src/data/api.ts';
import {createSyncConnector} from '../../src/data/connector.ts';
import {clearAccountData} from '../../src/data/account-cleanup.ts';
import {migrateLegacyPreferences} from '../../src/data/legacy-preferences.ts';
import {MemoryPreferences, testJwt} from './helpers.ts';

async function until(check) {for (let i = 0; i < 200; i++) {if (check()) return; await setImmediate();} assert(check());}
const sdkError = Object.assign(new Error('HTTP Bad Gateway: upstream'), {status: 502});

async function fixture({status = 500, endpoints, liveness = {}} = {}) {
  const events = [], captured = [], sent = [], databases = [], flushed = [], probes = [], liveCalls = [], databaseOptions = [];
  let networkListener = () => {}, onSessionChange, tokenRequests = 0;
  class Database {
    constructor(options) {this.logger = options.logger; this.listeners = []; databases.push(this); databaseOptions.push(options);}
    async init() {} async close() {}
    async connect(connector) {events.push('connect'); await connector.fetchCredentials();}
    async disconnect() {events.push('disconnect');}
    async disconnectAndClear() {} async execute() {} async writeTransaction(work) {return work(this);}
    registerListener(listener) {this.listeners.push(listener); return () => {};}
    status(value) {this.listeners.forEach(listener => listener.statusChanged?.(value));}
    streamFailure() {
      this.logger.log({level: LogLevels.error, message: 'Could not POST streaming to /sync/stream - 502 - Bad Gateway: upstream', error: sdkError});
      this.logger.log({level: LogLevels.error, message: 'Sync error', error: sdkError});
    }
  }
  class Cache {constructor(directory) {this.dataDirectory = directory;} setAvatarCache() {} clearArticles() {}}
  class Worker {constructor(options) {this.options = options;} async open() {} setOnline() {} start() {} async suspend() {} resume() {} setInteractionBusy() {} cancel() {} async close() {} beginForeground() {return () => {};}}
  const bridge = {beginDataOwnership: async () => ({legacyReset: false, legacyDataDirectory: '/synthetic', newDatabaseDirectory: '/synthetic/new'}), finishLegacyReset: async () => {}, readLegacyPreferences: async () => null, endDataOwnership: async () => {}, newIdentifier: () => 'device-1', md5String: value => value};
  const storage = new MemoryPreferences({auth_token: 'token', user_id: '42', last_refresh_time: String(Math.floor(Date.now() / 1000)), analytics_device_id: 'device-1'});
  const fetch = async (url, request) => {
    const path = new URL(url).pathname;
    if (path === '/v1/sync/token') return tokenRequests++, Response.json({code: 200, data: {endpoint: 'https://sync.example', ...(endpoints ? {endpoints} : {}), token: testJwt('42', Math.floor(Date.now() / 1000) + 86400, Math.floor(Date.now() / 1000))}});
    if (path === '/probes/liveness') {
      const origin = new URL(url).origin; liveCalls.push({origin, request});
      const answer = liveness[origin];
      if (answer === 'fail') throw Object.assign(new TypeError('Network request failed'), {name: 'TypeError'});
      return new Response('{}', {status: typeof answer === 'number' ? answer : 200});
    }
    if (path === '/events') {sent.push(JSON.parse(request.body).events); return new Response(null, {status: 204});}
    if (path === '/v1/broken') return new Response('bad gateway', {status, headers: {'cf-ray': 'ray-1-SIN'}});
    if (path === '/v1/offline') throw Object.assign(new Error('The Internet connection appears to be offline.'), {name: 'FetchError'});
    if (path === '/v1/session-changed') {onSessionChange?.(); return Response.json({code: 200, data: {}});}
    return Response.json({code: 200, data: {ok: true}});
  };
  const {createMobileDataRuntime} = await loadComponent('../../src/data/runtime.ts', {
    'expo/fetch': {fetch}, '../domain/session.ts': {SessionController}, '../domain/credential-readiness.ts': {CredentialReadiness, ReauthenticationRequiredError, CredentialsUnavailableError}, './api.ts': {createMobileApi},
    './cache.ts': {ArticleFileCache: Cache}, './account-cleanup.ts': {clearAccountData},
    './account-lease.ts': {AccountDatabaseLease, AccountInactiveError}, './offline-coordinator.ts': {OfflineCoordinator: Worker}, './native-offline-engine.ts': {loadOfflineEngine: () => ({})}, './runtime-activity.ts': {RuntimeActivity},
    './native-network.ts': {nativeNetwork: {read: async () => ({isConnected: true}), subscribe: listener => {networkListener = listener; return () => {};}}},
    '../native/reader-image': {loadReaderImage: async () => assert.fail('No image request expected')},
    '../native/platform': {activateReaderResources: async () => {}, revokeReaderResources: async () => {}},
    './connector.ts': {createSyncConnector},
    './legacy-preferences.ts': {migrateLegacyPreferences}, './native-storage.ts': {loadLegacyBridge: () => bridge, nativePreferenceStorage: () => storage},
    './preferences.ts': {PreferenceStore, PREFERENCE_KEYS}, './repositories.ts': {MobileRepositories: class {constructor(lease) {this.lease = lease;}}},
    './schema.ts': {createMobileSchema: async () => ({}), SYNC_PARAMETERS: {}}, '@powersync/react-native': {PowerSyncDatabase: Database},
    '@commons/frontend-utils/errorLog': frontendErrorLog,
  }, {Error});
  const runtime = createMobileDataRuntime({baseUrl: 'https://api.example', platform: 'ios', version: 'test', fetch, sleep: async () => {},
    probeNetwork: async (host, allowed) => {probes.push({host, allowed}); return {dns: {system: {ms: 1, v4: 1, v6: 0}}, network: {transport: 'wifi'}};},
    errorLog: () => ({capture: (kind, error, properties) => {captured.push({kind, message: error?.message, properties}); return `fp-${captured.length}`;}, telemetry: (event_name, properties, label) => {sent.push([{event_name, properties, label}]);}, flush: async hiding => {flushed.push(hiding);}})});
  const phases = () => sent.flat().filter(event => event.event_name === 'powersync_phase').map(event => event.properties);
  const probeRows = () => sent.flat().filter(event => event.event_name === 'powersync_endpoint_probe');
  return {runtime, events, captured, sent, phases, probeRows, probes, liveCalls, fetch, tokenRequests: () => tokenRequests, databaseOptions: () => databaseOptions.at(-1), flushed: () => flushed, changeSessionOnNextRequest: change => {onSessionChange = () => {onSessionChange = undefined; change();};}, database: () => databases.at(-1), network: value => networkListener(value)};
}

async function connected(context, options) {
  if (!context.mockTimersEnabled) {context.mock.timers.enable({apis: ['setTimeout', 'Date'], now: Date.now()}); context.mockTimersEnabled = true;}
  const f = await fixture(options); context.after(() => f.runtime.stop());
  await f.runtime.start(); f.network({isConnected: true}); f.runtime.markLibraryPresented();
  await until(() => f.events.includes('connect'));
  return f;
}
const connects = f => f.events.filter(event => event === 'connect').length;

test('one SDK stream failure is captured once, disconnects the SDK retry and backs off from 5 s to 120 s', async context => {
  const f = await connected(context);
  const delays = [5000, 10000, 20000, 40000, 80000, 120000, 120000];
  for (const [index, delay] of delays.entries()) {
    const before = connects(f);
    f.database().streamFailure();
    assert.equal(f.captured.filter(record => record.properties.source === 'sdk.logger').length, index + 1);
    assert.equal(f.events.at(-1), 'disconnect');
    context.mock.timers.tick(delay - 1); await setImmediate();
    assert.equal(connects(f), before, `no reconnect before ${delay} ms`);
    context.mock.timers.tick(1); await until(() => connects(f) === before + 1);
    context.mock.timers.tick(1000);
  }
  const record = f.captured.find(item => item.properties.source === 'sdk.logger');
  assert.equal(record.kind, 'powersync');
  // No connected status arrived in this test, so the failures are connection failures.
  assert.equal(record.properties.phase, 'connect');
  assert.equal(record.properties.online, true);
  assert.equal(record.properties.foreground, true);
  assert.equal(typeof record.properties.consecutive_failures, 'number');
});

test('repeated sync failures record one network diagnostic for the sync endpoint host only', async context => {
  const f = await connected(context);
  // Failures more than a second apart are separate episodes for the SDK logger's duplicate window.
  for (let index = 0; index < 3; index++) {f.database().streamFailure(); await setImmediate(); await setImmediate(); context.mock.timers.tick(1500);}
  await until(() => f.captured.some(record => record.properties.source === 'network_diagnostic'));
  const diagnostics = f.captured.filter(record => record.properties.source === 'network_diagnostic');
  assert.equal(diagnostics.length, 1, 'One PowerSync diagnostic per process');
  assert.equal(diagnostics[0].kind, 'network');
  assert.equal(diagnostics[0].properties.family, 'powersync');
  assert.equal(diagnostics[0].properties.host, 'sync.example', 'The host of the credentials handed to PowerSync is probed');
  assert.deepEqual(f.probes.map(probe => probe.host), ['sync.example']);
  assert.ok(f.probes[0].allowed.includes('api.example'), 'Only the app origins are admitted');
  assert.equal(f.captured.filter(record => record.properties.source === 'sdk.logger').length, 3, 'The PowerSync records stay the counting source');
  assert.doesNotMatch(JSON.stringify(diagnostics[0].properties), /token|Bearer|https?:/);
});

test('a connected status resets the backoff and reports one connect success with a duration', async context => {
  const f = await connected(context);
  f.database().streamFailure(); context.mock.timers.tick(5000); await until(() => connects(f) === 2);
  context.mock.timers.tick(1000); f.database().streamFailure(); context.mock.timers.tick(10000); await until(() => connects(f) === 3);
  f.database().status({connected: true, connecting: false}); f.database().status({connected: true, connecting: false});
  await until(() => f.phases().some(item => item.phase === 'connect' && item.outcome === 'success'));
  const successes = f.phases().filter(item => item.phase === 'connect' && item.outcome === 'success');
  assert.equal(successes.length, 1); assert.equal(typeof successes[0].duration_ms, 'number');
  assert.equal(successes[0].online, true); assert.equal(successes[0].foreground, true);
  context.mock.timers.tick(1000); f.database().streamFailure(); context.mock.timers.tick(4999); await setImmediate();
  assert.equal(connects(f), 3); context.mock.timers.tick(1); await until(() => connects(f) === 4);
  const failure = f.phases().find(item => item.phase === 'stream' && item.outcome === 'failure');
  assert.match(failure.error_fingerprint, /^fp-/);
});

test('an SDK HTTP failure is recorded with its status but without the response body', async context => {
  const f = await connected(context);
  const body = 'upstream page for 203.0.113.7';
  f.database().logger.log({level: LogLevels.error, message: `Could not POST streaming to /sync/stream - 502 - Bad Gateway: ${body}`, error: Object.assign(new Error(`HTTP Bad Gateway: ${body}`), {status: 502})});
  const record = f.captured.find(item => item.properties.source === 'sdk.logger');
  assert.equal(record.message, 'Could not POST streaming to /sync/stream - 502 - Bad Gateway');
  assert.equal(JSON.stringify(f.captured).includes('203.0.113.7'), false);
});

test('a credential failure the SDK logs as a sync error is recorded as a token failure and still backs off', async context => {
  const f = await connected(context);
  f.database().logger.log({level: LogLevels.error, message: 'Sync error', error: Object.assign(new Error('HTTP Service Unavailable: token backend down'), {status: 503, phase: 'token', ray: 'tok-1-SIN'})});
  const record = f.captured.find(item => item.properties.source === 'sdk.logger');
  assert.equal(record.properties.phase, 'token'); assert.equal(record.properties.ray, 'tok-1-SIN');
  await until(() => f.phases().some(item => item.phase === 'token' && item.outcome === 'failure'));
  context.mock.timers.tick(5000); await until(() => connects(f) === 2);
});

test('a download that ends without advancing the sync time is not a stream success', async context => {
  const f = await connected(context);
  const at = Date.now();
  f.database().status({connected: true, connecting: false, downloading: false, lastSyncedAt: new Date(at)});
  f.database().status({connected: true, connecting: false, downloading: true, lastSyncedAt: new Date(at)});
  f.database().status({connected: true, connecting: false, downloading: false, lastSyncedAt: new Date(at)});
  await setImmediate(); await setImmediate();
  assert.equal(f.phases().some(item => item.phase === 'stream' && item.outcome === 'success'), false);
});

test('a stream failure before the first connection is a connect failure, and later ones are stream failures', async context => {
  const f = await connected(context);
  f.database().streamFailure();
  context.mock.timers.tick(5000); await until(() => connects(f) === 2);
  f.database().status({connected: true, connecting: false});
  context.mock.timers.tick(1000); f.database().streamFailure();
  assert.deepEqual(f.captured.filter(item => item.properties.source === 'sdk.logger').map(item => item.properties.phase), ['connect', 'stream']);
});

test('other SDK error logs are recorded without a phase and do not disconnect or back off', async context => {
  const f = await connected(context);
  const before = connects(f), disconnects = f.events.filter(event => event === 'disconnect').length;
  f.database().logger.log({level: LogLevels.error, message: 'Error in watch', error: new Error('query failed')});
  const record = f.captured.at(-1);
  assert.equal(record.properties.source, 'sdk.logger'); assert.equal(record.properties.phase, undefined);
  assert.equal(f.events.filter(event => event === 'disconnect').length, disconnects);
  context.mock.timers.tick(130000); await setImmediate();
  assert.equal(connects(f), before);
});

test('the first failure of a session reports one consecutive failure and waits 5 s', async context => {
  const f = await connected(context);
  f.database().streamFailure();
  const records = f.captured.filter(item => item.properties.source === 'sdk.logger');
  assert.equal(records.length, 1); assert.equal(records[0].properties.consecutive_failures, 1);
  context.mock.timers.tick(4999); await setImmediate(); assert.equal(connects(f), 1);
  context.mock.timers.tick(1); await until(() => connects(f) === 2);
  await assert.rejects(f.runtime.api.request('/v1/broken'));
  const api = f.captured.find(item => item.properties.source === 'api');
  assert.equal(api.properties.consecutive_failures, 1); assert.equal(api.properties.connection_ms, undefined);
});

test('offline schedules no reconnect and online reconnects immediately', async context => {
  const f = await connected(context);
  f.network({isConnected: false});
  f.database().streamFailure(); context.mock.timers.tick(200000); await setImmediate();
  assert.equal(connects(f), 1);
  assert.equal(f.captured.at(-1).properties.online, false);
  f.network({isConnected: true}); await until(() => connects(f) === 2);
});

test('sync observations stop once the account signs out', async context => {
  const f = await connected(context);
  f.database().status({connected: true, connecting: false}); await until(() => f.phases().some(item => item.phase === 'connect'));
  await setImmediate(); const before = f.phases().length;
  await f.runtime.sessions.signOut();
  f.database().streamFailure(); await setImmediate(); await setImmediate();
  assert.equal(f.phases().length, before);
});

test('failed API requests record 5xx and network failures with ray but not 4xx or sync requests', async context => {
  const f = await connected(context);
  await assert.rejects(f.runtime.api.request('/v1/broken?secret=1'));
  await assert.rejects(f.runtime.api.request('/v1/offline'));
  const api = f.captured.filter(record => record.properties.source === 'api');
  assert.deepEqual(api.map(record => [record.kind, record.properties.path, record.properties.status, record.properties.ray]), [['network', '/v1/broken', 500, 'ray-1-SIN'], ['network', '/v1/offline', undefined, undefined]]);
  assert.equal(api.every(record => !JSON.stringify(record).includes('secret')), true);
  f.changeSessionOnNextRequest(() => f.runtime.api.setBaseUrl('https://other.example'));
  await assert.rejects(f.runtime.api.request('/v1/session-changed', 'GET', undefined, undefined, undefined, {abortable: true, retryable: false}), /environment changed/);
  assert.equal(f.captured.filter(record => record.properties.source === 'api').length, 2);
  const g = await connected(context, {status: 404});
  await assert.rejects(g.runtime.api.request('/v1/broken'));
  assert.equal(g.captured.filter(record => record.properties.source === 'api').length, 0);
});

test('queued error records are flushed when the app moves to the background', async context => {
  context.mock.timers.enable({apis: ['setTimeout', 'Date'], now: Date.now()});
  const f = await fixture(); context.after(() => f.runtime.stop());
  await f.runtime.start();
  await f.runtime.setForeground(false);
  await f.runtime.setForeground(true);
  assert.deepEqual(f.flushed(), [true]);
});

test('token, connect and stream successes carry their source, kind and duration', async context => {
  const f = await connected(context);
  await until(() => f.phases().some(item => item.phase === 'token'));
  const token = f.phases().find(item => item.phase === 'token');
  assert.equal(token.outcome, 'success'); assert.equal(token.credential_source, 'api'); assert.equal(typeof token.duration_ms, 'number');
  f.database().status({connected: true, connecting: false, downloading: true});
  context.mock.timers.tick(250);
  f.database().status({connected: true, connecting: false, downloading: false, lastSyncedAt: new Date()});
  f.database().streamFailure(); context.mock.timers.tick(5000); await until(() => connects(f) === 2);
  f.database().status({connected: true, connecting: false, downloading: false});
  await until(() => f.phases().filter(item => item.phase === 'connect' && item.outcome === 'success').length === 2);
  assert.deepEqual(f.phases().filter(item => item.phase === 'connect' && item.outcome === 'success').map(item => item.connection_kind), ['initial', 'reconnect']);
  const stream = f.phases().find(item => item.phase === 'stream' && item.outcome === 'success');
  assert.equal(stream.duration_ms, 250);
});

test('the runtime owns the SDK stream client, so the probe and the stream share one native fetch', async context => {
  const f = await connected(context);
  const remote = f.databaseOptions().remote;
  assert.equal(remote.fetchImplementation.supportsStreams, true);
  const response = await remote.fetchImplementation.run({resource: 'https://sync.example/probes/liveness', request: {method: 'GET'}, expectStreamingResponse: true});
  assert.equal(response.status, 200);
  assert.deepEqual(f.liveCalls.map(call => call.origin), ['https://sync.example']);
});

test('a race over two endpoints records one probe row per candidate and tags connect with the winner host', async context => {
  const f = await connected(context, {endpoints: ['https://sync.example', 'https://sync-b.example'], liveness: {'https://sync.example': 503}});
  await until(() => f.probeRows().length === 2);
  const rows = f.probeRows().map(event => event.properties);
  assert.deepEqual(rows.map(row => [row.endpoint_host, row.result, row.candidate_count, row.position]), [['sync.example', 'failure', 2, 0], ['sync-b.example', 'win', 2, 1]]);
  assert.equal(rows[0].status, 503);
  assert.equal(new Set(rows.map(row => row.race_id)).size, 1);
  assert.doesNotMatch(JSON.stringify(rows), /https?:|token/i);
  assert.ok(f.liveCalls.every(call => !new Headers(call.request.headers).has('Authorization')));
  f.database().status({connected: true, connecting: false});
  await until(() => f.phases().some(item => item.phase === 'connect' && item.outcome === 'success'));
  assert.equal(f.phases().find(item => item.phase === 'connect' && item.outcome === 'success').endpoint_host, 'sync-b.example');
});

test('a race without a winner is one connect failure, not a token failure, and backs off from 5 s', async context => {
  context.mock.timers.enable({apis: ['setTimeout', 'Date'], now: Date.now()});
  const f = await fixture({endpoints: ['https://sync.example', 'https://sync-b.example'], liveness: {'https://sync.example': 'fail', 'https://sync-b.example': 'fail'}});
  context.after(() => f.runtime.stop());
  await f.runtime.start(); f.network({isConnected: true}); f.runtime.markLibraryPresented();
  await until(() => f.phases().some(item => item.outcome === 'failure'));
  assert.equal(connects(f), 0, 'no SDK connection is opened without a reachable endpoint');
  const failures = f.phases().filter(item => item.outcome === 'failure');
  assert.deepEqual(failures.map(item => [item.phase, item.stage]), [['connect', 'endpoint_race']]);
  const record = f.captured.find(item => item.properties.source === 'connector.endpointRace');
  assert.equal(record.properties.phase, 'connect');
  assert.equal(record.properties.stage, 'endpoint_race');
  const before = f.liveCalls.length;
  context.mock.timers.tick(4999); await setImmediate();
  assert.equal(f.liveCalls.length, before);
  context.mock.timers.tick(1); await until(() => f.liveCalls.length === before + 2);
});

test('a race without a winner after a connection names no endpoint host and retries with the cached token', async context => {
  const liveness = {};
  const f = await connected(context, {endpoints: ['https://sync.example', 'https://sync-b.example'], liveness});
  await until(() => f.probeRows().length === 2);
  Object.assign(liveness, {'https://sync.example': 'fail', 'https://sync-b.example': 'fail'});
  f.database().streamFailure();
  context.mock.timers.tick(5000);
  await until(() => f.phases().some(item => item.stage === 'endpoint_race'));
  const failure = f.phases().find(item => item.stage === 'endpoint_race');
  assert.equal(failure.phase, 'connect');
  assert.equal('endpoint_host' in failure, false, 'a race without a winner selected no endpoint');
  const tokens = f.tokenRequests(), probed = f.liveCalls.length;
  context.mock.timers.tick(10000); await until(() => f.liveCalls.length === probed + 2);
  await until(() => f.phases().filter(item => item.stage === 'endpoint_race').length === 2);
  assert.equal(f.tokenRequests(), tokens, 'the retry reuses the cached token');
});

test('races without a winner record no network diagnostic for the API host', async context => {
  context.mock.timers.enable({apis: ['setTimeout', 'Date'], now: Date.now()});
  const f = await fixture({endpoints: ['https://sync.example', 'https://sync-b.example'], liveness: {'https://sync.example': 'fail', 'https://sync-b.example': 'fail'}});
  context.after(() => f.runtime.stop());
  await f.runtime.start(); f.network({isConnected: true}); f.runtime.markLibraryPresented();
  for (const [index, delay] of [5000, 10000, 20000].entries()) {
    await until(() => f.phases().filter(item => item.stage === 'endpoint_race').length === index + 1);
    context.mock.timers.tick(delay);
  }
  await until(() => f.phases().filter(item => item.stage === 'endpoint_race').length === 4);
  await setImmediate(); await setImmediate();
  assert.deepEqual(f.captured.filter(record => record.properties.source === 'network_diagnostic'), []);
  assert.deepEqual(f.probes, []);
});

test('a race without a winner relayed by the SDK sync loop names no endpoint host', async context => {
  const f = await connected(context, {endpoints: ['https://sync.example', 'https://sync-b.example']});
  await until(() => f.probeRows().length === 2);
  const error = Object.assign(new Error('No synchronization endpoint answered (failure, failure)'), {name: 'PowerSyncEndpointRaceError', phase: 'connect', stage: 'endpoint_race'});
  f.database().logger.log({level: LogLevels.error, message: 'Sync error', error});
  const failure = f.phases().find(item => item.stage === 'endpoint_race');
  assert.equal(failure.phase, 'connect');
  assert.equal('endpoint_host' in failure, false, 'a race without a winner selected no endpoint');
});
