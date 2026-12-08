import test from 'node:test';
import assert from 'node:assert/strict';
import {setImmediate} from 'node:timers/promises';
import {SessionController} from '../../src/domain/session.ts';
import {PreferenceStore} from '../../src/data/preferences.ts';
import {createSyncConnector} from '../../src/data/connector.ts';
import {MemoryPreferences, testJwt} from './helpers.ts';
import type {SlaxApi} from '../../src/data/api.ts';
import type {ProbeFetch} from '@commons/frontend-utils/endpointRace';

const A = 'https://a.sync.example', B = 'https://b.sync.example';
const userId = '00000000-0000-4000-8000-000000000001';
const flush = async () => {for (let i = 0; i < 20; i++) await setImmediate();};

// Probe replies are released by the test, so a race's outcome is decided explicitly.
function probes() {
  const pending: {url: string; signal: AbortSignal; answer: (status: number) => void; fail: () => void}[] = [];
  const fetch: ProbeFetch = (url, init) => new Promise((resolve, reject) => {
    const entry = {url, signal: init.signal, answer: (status: number) => resolve({ok: status < 300, status, text: async () => ''}), fail: () => reject(new TypeError('network'))};
    init.signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), {name: 'AbortError'})));
    pending.push(entry);
  });
  const take = (endpoint: string) => {
    const index = pending.findIndex(entry => entry.url === `${endpoint}/probes/liveness` && !entry.signal.aborted);
    assert.ok(index >= 0, `no pending probe for ${endpoint}`);
    return pending.splice(index, 1)[0]!;
  };
  return {fetch, pending, win: (endpoint: string) => take(endpoint).answer(200), fail: (endpoint: string) => take(endpoint).fail(), open: () => pending.filter(entry => !entry.signal.aborted).map(entry => entry.url)};
}

const connectors: {invalidate(): void}[] = [];
test.afterEach(() => {for (const connector of connectors.splice(0)) connector.invalidate();});

async function fixture({endpoints = [A, B] as string[] | null, localEndpoint = undefined as string | undefined} = {}) {
  const storage = new MemoryPreferences({auth_token: 'main', user_id: userId, last_refresh_time: '1000'}), preferences = new PreferenceStore(storage);
  const sessions = new SessionController(preferences, {enter: async () => {}, leave: async () => {}}, () => 1000);
  await sessions.restore();
  let tokenCalls = 0;
  const api = {options: {baseUrl: 'https://api.example'}, getSyncToken: async () => {tokenCalls++; return {endpoint: A, token: testJwt(userId, 1000 + 86399, 1000), ...(endpoints ? {endpoints} : {})};}} as unknown as SlaxApi;
  const probe = probes(), races: unknown[] = [];
  const connector = createSyncConnector(api, preferences, sessions, localEndpoint, () => 1000000, {endpointRace: race => races.push(race)}, probe.fetch);
  connectors.push(connector);
  return {connector, probe, races, storage, preferences, api, get tokenCalls() {return tokenCalls;}};
}

test('the first attempt waits for a race and stores the candidate list with the other sync keys', async () => {
  const f = await fixture();
  const attempt = f.connector.prepareConnection();
  await flush();
  assert.deepEqual(f.probe.open(), [`${A}/probes/liveness`, `${B}/probes/liveness`]);
  f.probe.win(B);
  assert.equal((await attempt)?.endpoint, B);
  assert.deepEqual(f.storage.values.powersync_connect_urls, [A, B]);
  assert.equal(f.storage.values.powersync_connect_url, A);
  assert.equal(f.races.length, 1);
});

test('a later attempt connects to the held winner at once and refreshes it in the background', async () => {
  const f = await fixture();
  const first = f.connector.prepareConnection(); await flush(); f.probe.win(B); await first;
  const second = await f.connector.prepareConnection();
  assert.equal(second?.endpoint, B);
  assert.deepEqual(f.probe.open(), [`${A}/probes/liveness`, `${B}/probes/liveness`]);
  f.probe.win(A); await flush();
  assert.equal((await f.connector.prepareConnection())?.endpoint, A);
  assert.equal(f.tokenCalls, 1);
});

test('a changed candidate list keeps a held winner that is still listed', async () => {
  const f = await fixture(), C = 'https://c.sync.example';
  const first = f.connector.prepareConnection(); await flush(); f.probe.win(B); await first;
  Object.assign(f.api, {getSyncToken: async () => ({endpoint: A, token: testJwt(userId, 1000 + 86399, 1000), endpoints: [A, B, C]})});
  await f.preferences.update(values => {delete values.powersync_token;});
  let endpoint: string | undefined;
  void f.connector.prepareConnection().then(credentials => {endpoint = credentials?.endpoint;});
  await flush();
  assert.equal(endpoint, B, 'the attempt connects without waiting for the new race');
  assert.deepEqual(f.probe.open(), [`${A}/probes/liveness`, `${B}/probes/liveness`, `${C}/probes/liveness`]);
});

test('a refresh inside an attempt keeps the attempt endpoint', async () => {
  const f = await fixture();
  const first = f.connector.prepareConnection(); await flush(); f.probe.win(B); await first;
  await f.connector.prepareConnection(); f.probe.win(A); await flush();
  assert.equal((await f.connector.fetchCredentials())?.endpoint, B);
});

test('a failed endpoint is discarded, so the next attempt races before connecting', async () => {
  const f = await fixture();
  const first = f.connector.prepareConnection(); await flush(); f.probe.win(B); await first;
  f.connector.rejectEndpoint();
  const next = f.connector.prepareConnection(); await flush();
  let settled = false; void next.then(() => {settled = true;});
  await flush();
  assert.equal(settled, false);
  f.probe.win(A);
  assert.equal((await next)?.endpoint, A);
});

test('a race without a winner fails the attempt as connect and keeps the credentials', async () => {
  const f = await fixture();
  const attempt = f.connector.prepareConnection(); await flush();
  f.probe.fail(A); f.probe.fail(B);
  await assert.rejects(attempt, error => (error as {phase?: string; stage?: string}).phase === 'connect' && (error as {stage?: string}).stage === 'endpoint_race');
  assert.equal(typeof f.storage.values.powersync_token, 'string');
  assert.deepEqual(f.storage.values.powersync_connect_urls, [A, B]);
  const retry = f.connector.prepareConnection(); await flush();
  f.probe.fail(A); f.probe.fail(B);
  await assert.rejects(retry, error => (error as {stage?: string}).stage === 'endpoint_race');
  const recovered = f.connector.prepareConnection(); await flush();
  f.probe.win(A);
  assert.equal((await recovered)?.endpoint, A);
  assert.equal(f.tokenCalls, 1, 'retries after a race without a winner reuse the cached token');
});

test('a background race without a winner leaves the attempt that started it alone and keeps no winner', async () => {
  const f = await fixture();
  const first = f.connector.prepareConnection(); await flush(); f.probe.win(B); await first;
  assert.equal((await f.connector.prepareConnection())?.endpoint, B);
  f.probe.fail(A); f.probe.fail(B); await flush();
  assert.equal((await f.connector.fetchCredentials())?.endpoint, B, 'the running attempt keeps its endpoint');
  const next = f.connector.prepareConnection(); await flush();
  let settled = false; void next.then(() => {settled = true;});
  await flush();
  assert.equal(settled, false, 'the next attempt waits for a race');
  f.probe.win(A);
  assert.equal((await next)?.endpoint, A);
});

test('an account change during a race aborts its probes and hands no endpoint over', async () => {
  const f = await fixture();
  const attempt = f.connector.prepareConnection(); await flush();
  f.connector.invalidate();
  assert.equal(await attempt, null);
  assert.deepEqual(f.probe.open(), []);
  assert.equal(f.races.length, 0);
});

test('an API origin change clears the held winner', async () => {
  const f = await fixture();
  const first = f.connector.prepareConnection(); await flush(); f.probe.win(B); await first;
  (f.api.options as {baseUrl: string}).baseUrl = 'https://other.example'; f.connector.resume();
  const next = f.connector.prepareConnection(); await flush();
  assert.deepEqual(f.probe.open().length, 2);
  f.probe.win(A);
  assert.equal((await next)?.endpoint, A);
});

test('a single endpoint, a response without endpoints and the local development endpoint are never raced', async () => {
  for (const options of [{endpoints: [A]}, {endpoints: null}, {localEndpoint: 'https://local.example'}] as {endpoints?: string[] | null; localEndpoint?: string}[]) {
    const f = await fixture(options);
    const credentials = await f.connector.prepareConnection();
    assert.equal(credentials?.endpoint, options.localEndpoint ?? A);
    assert.equal(f.probe.pending.length, 0);
  }
});

test('credentials cached before the endpoint list existed connect to their endpoint without a race', async () => {
  const f = await fixture();
  await f.preferences.update(values => {Object.assign(values, {powersync_token: testJwt(userId, 1000 + 86399, 1000), powersync_refresh_time: 1000000, powersync_connect_url: A, powersync_api_origin: 'https://api.example', powersync_user_id: userId});});
  assert.equal((await f.connector.prepareConnection())?.endpoint, A);
  assert.equal(f.probe.pending.length, 0);
  assert.equal(f.tokenCalls, 0);
});
