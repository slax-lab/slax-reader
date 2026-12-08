import type {PowerSyncCredentials} from '@powersync/common';
import {endpointCandidates, raceEndpoints, type EndpointRace, type ProbeFetch} from '@commons/frontend-utils/endpointRace';
import {SessionChangedError} from '../domain/session.ts';
import type {SessionAuthority} from '../domain/session.ts';
import {jwtTiming, SYNC_EXPECTED_LIFETIME_SECONDS, syncTokenExpiresAt} from '../domain/token-policy.ts';
import {throwIfAborted} from '../utils/abort.ts';
import {PreferenceStore, PREFERENCE_KEYS as K} from './preferences.ts';
import {uploadPendingTransactions} from './uploader.ts';
import type {CrudQueue} from './uploader.ts';
import type {SlaxApi} from './api.ts';

/** Diagnostics only; a throwing observer never changes credential or upload results. */
export interface SyncConnectorObservers {
  credentials?(source: 'cache' | 'api', durationMs: number): void;
  submitted?(batchSize: number, durationMs: number): void;
  acknowledged?(batchSize: number, durationMs: number): void;
  /** One call per completed race over two or more candidates for the current account and origin. */
  endpointRace?(race: EndpointRace): void;
}

const endpointRaceFailure = (race: EndpointRace) =>
  Object.assign(new Error(`No synchronization endpoint answered (${race.probes.map(probe => probe.result).join(', ')})`), {name: 'PowerSyncEndpointRaceError', phase: 'connect', stage: 'endpoint_race'});
const notify = (observe: () => void) => {try {observe();} catch {}};
export function createSyncConnector(api: SlaxApi, preferences: PreferenceStore, sessions: SessionAuthority, localEndpoint?: string, now = Date.now, observers: SyncConnectorObservers = {}, probe?: ProbeFetch) {
  let generation = 0, paused = false, initialCache = true;
  // The endpoint selection for the current account and API origin. `held` is the latest race winner, `race` the
  // background race whose winner the next attempt uses, and `attempt` the endpoint fixed for the current attempt.
  let held: {owner: string; endpoint: string} | undefined, race: {key: string; promise: Promise<EndpointRace>; request: AbortController} | undefined, attempt: string | undefined;
  const cancelRace = () => {race?.request.abort(); race = undefined;};
  const startRace = (owner: string, candidates: string[]) => {
    const key = JSON.stringify([owner, candidates]);
    if (race?.key === key) return race.promise;
    cancelRace();
    const request = new AbortController(), expected = generation;
    const promise = raceEndpoints({candidates, fetch: probe!, signal: request.signal, now}).then(result => {
      if (race?.promise === promise) race = undefined;
      if (result.aborted || expected !== generation) return result;
      // A race without a winner keeps no winner, so the next attempt waits for a race instead of reusing a dead endpoint.
      if (result.winner) held = {owner, endpoint: result.winner};
      else if (held?.owner === owner) held = undefined;
      notify(() => observers.endpointRace?.(result));
      return result;
    });
    race = {key, promise, request};
    return promise;
  };
  // Connects to the held winner at once and refreshes it in the background; waits for a race only without one.
  const select = async (credentials: {endpoint: string; endpoints?: string[]}, owner: string): Promise<string> => {
    const candidates = localEndpoint || !probe ? [credentials.endpoint] : endpointCandidates(credentials.endpoint, credentials.endpoints);
    if (candidates.length < 2) return credentials.endpoint;
    // A changed candidate list keeps the held winner while it is still listed.
    if (held?.owner === owner && candidates.includes(held.endpoint)) {void startRace(owner, candidates); return held.endpoint;}
    held = undefined;
    const result = await startRace(owner, candidates);
    if (result.winner) return result.winner;
    if (result.aborted) throw new SessionChangedError();
    // No endpoint saw the token, so the next attempt reads it from the cache instead of requesting another.
    initialCache = true;
    throw endpointRaceFailure(result);
  };
  let flight: {generation: number; promise: Promise<PowerSyncCredentials | null>; request: AbortController} | undefined;
  const fetchCredentials = (): Promise<PowerSyncCredentials | null> => {
    if (flight?.generation === generation) return flight.promise;
    if (paused) return Promise.resolve(null);
    const expected = generation, request = new AbortController(), identity = sessions.captureIdentity?.(), apiOrigin = api.options.baseUrl;
    const promise = (async () => {
      let scope: ReturnType<NonNullable<SessionAuthority['captureRequestScope']>> | undefined;
      const check = () => {throwIfAborted(request.signal); identity?.(); scope?.assertCurrent(); if (paused || expected !== generation || api.options.baseUrl !== apiOrigin) throw new SessionChangedError();};
      try {
        await sessions.prepareRequest?.(); check(); scope = sessions.captureRequestScope?.();
        const session = await (scope ? scope.getSession() : sessions.getSession()); check();
        if (!session) return null;
        const values = await preferences.read(); check();
        const endpoint = values[K.syncEndpoint], token = values[K.syncToken], refreshed = values[K.syncRefresh];
        const expiresAt = typeof token === 'string' && typeof refreshed === 'number' ? syncTokenExpiresAt(token, session.userId, refreshed, now()) : null;
        const owner = JSON.stringify([session.userId, apiOrigin]);
        if (initialCache && expiresAt && values[K.token] === session.token && values[K.userId] === session.userId && values[K.syncUserId] === session.userId && values[K.syncApiOrigin] === apiOrigin && typeof endpoint === 'string' && endpoint && (!localEndpoint || endpoint === localEndpoint)) {
          initialCache = false; notify(() => observers.credentials?.('cache', 0));
          const endpoints = values[K.syncEndpoints];
          const selected = attempt ?? await select({endpoint, endpoints: Array.isArray(endpoints) ? endpoints : undefined}, owner); check();
          attempt = selected;
          return {endpoint: selected, token: token as string, expiresAt};
        }
        initialCache = false;
        await preferences.update(next => {
          check();
          if (next[K.token] === session.token && next[K.userId] === session.userId) {
            delete next[K.syncToken]; delete next[K.syncRefresh]; delete next[K.syncEndpoint]; delete next[K.syncEndpoints]; delete next[K.syncApiOrigin]; delete next[K.syncUserId];
          }
        });
        check();
        const startedAt = now();
        // The SDK reports this rejection from its sync loop; the tag keeps it recorded as a token failure.
        const received = await api.getSyncToken(request.signal).catch(error => {
          if (typeof error === 'object' && error !== null && !('phase' in error)) Object.assign(error, {phase: 'token'});
          throw error;
        }); check();
        const fetchedAt = now(), expiration = syncTokenExpiresAt(received.token, session.userId, fetchedAt, fetchedAt);
        const credentials = {endpoint: localEndpoint ?? received.endpoint, token: received.token, expiresAt: expiration ?? undefined};
        if (!credentials.endpoint || !expiration) throw new Error('Invalid or expired synchronization credentials');
        const endpoints = localEndpoint ? [credentials.endpoint] : endpointCandidates(credentials.endpoint, received.endpoints);
        const timing = jwtTiming(received.token)!;
        if (timing.iat !== undefined && timing.exp - timing.iat !== SYNC_EXPECTED_LIFETIME_SECONDS) console.warn('sync_credential_lifetime_contract_mismatch', {issuedLifetimeSeconds: timing.exp - timing.iat});
        let accepted = false;
        await preferences.update(next => {
          check(); accepted = next[K.token] === session.token && next[K.userId] === session.userId;
          if (!accepted) return;
          next[K.syncEndpoint] = credentials.endpoint; next[K.syncEndpoints] = endpoints; next[K.syncToken] = credentials.token; next[K.syncRefresh] = fetchedAt;
          next[K.syncApiOrigin] = apiOrigin; next[K.syncUserId] = session.userId;
        });
        check();
        if (!accepted) return null;
        notify(() => observers.credentials?.('api', Math.max(0, now() - startedAt)));
        // A refresh inside an attempt keeps the attempt's endpoint; a new attempt selects again.
        const selected = attempt ?? await select({endpoint: credentials.endpoint, endpoints}, owner); check();
        attempt = selected;
        return {...credentials, endpoint: selected};
      } catch (error) {
        if (error instanceof SessionChangedError || request.signal.aborted) return null;
        try {check();} catch {return null;}
        throw error;
      }
    })().finally(() => {if (flight?.promise === promise) flight = undefined;});
    flight = {generation: expected, promise, request}; return promise;
  };
  return {
    fetchCredentials,
    /** Starts one connection attempt: the endpoint it selects stays fixed until the next attempt. */
    async prepareConnection() {attempt = undefined; const credentials = await fetchCredentials(); if (credentials) initialCache = true; return credentials;},
    /** The attempt's endpoint failed; the next attempt races before connecting instead of reusing it. */
    rejectEndpoint() {if (attempt && held?.endpoint === attempt) held = undefined; attempt = undefined;},
    pause() {paused = true; generation++; flight?.request.abort(); flight = undefined; cancelRace(); attempt = undefined;},
    resume() {paused = false; initialCache = true;},
    invalidate() {generation++; flight?.request.abort(); flight = undefined; initialCache = false; cancelRace(); held = undefined; attempt = undefined;},
    async uploadData(database: CrudQueue): Promise<void> {await sessions.prepareRequest?.(); if (paused) return; await uploadPendingTransactions(database, changes => api.uploadChanges(changes), undefined, {submitted: (size, ms) => notify(() => observers.submitted?.(size, ms)), acknowledged: (size, ms) => notify(() => observers.acknowledged?.(size, ms))});},
  };
}
