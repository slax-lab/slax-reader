import type {BindedPlatformInfo} from '@slax-reader/contracts/interface';
import type {BookmarkRecord} from './repositories/types.ts';
import type {BookmarkSearchHit, BookmarkSearchRequest} from '@slax-reader/contracts';
import type { ApiResponse, RssSubscriptionsResponse, RssSubscription, RssRefreshResponse, RssEntriesResponse, RssEntryDetail, RssSaveResponse, AddRssSubscriptionRequest, UpdateRssSubscriptionRequest, AddUrlBookmarkRequest, JsonValue } from '@slax-reader/contracts';
import type { SessionAuthority } from '../domain/session.ts';
import type {DiagnosticExchange} from '../domain/diagnostics.ts';
import {redactHeaders} from '../domain/diagnostic-headers.ts';
import {throwIfAborted} from '../utils/abort.ts';
import {SharedRequestCache} from './shared-request.ts';
import {readArticleBody} from './bounded-body.ts';
import {PDF_MAX_BYTES} from '@slax-reader/contracts/pdf';
import {RESTMethodPath} from '@slax-reader/contracts/const';
import {DELETE_PASSKEY_SETTING, type PasskeyAuthenticationChallenge, type PasskeyRegistrationChallenge, type PasskeyInfo, type PasskeyDeleteResponse, type PasskeyLoginRequest, type PasskeyRegistrationInput} from '@slax-reader/contracts/passkey';
import {BIND_LOGIN_IDENTITY_SETTING, type EmailAuthProviderChallenge, type EmailCodeChallenge, type EmailCodeInput, type EmailLinkInput} from '@slax-reader/contracts/email-auth';
import {DataTransportError, isNetworkTransportError, httpErrorCode, retryAfterMs, PDF_REQUEST_TIMEOUT_MS, PDF_REQUEST_MAX_ATTEMPTS, PDF_RETRY_DELAYS_MS, type DataErrorStage, type DataErrorCode} from './transport-errors.ts';
export {DataTransportError, isNetworkTransportError, getDataErrorDiagnostic, PDF_REQUEST_TIMEOUT_MS, PDF_REQUEST_MAX_ATTEMPTS} from './transport-errors.ts';

export class ApiError extends Error {
  readonly status: number;
  readonly data?: unknown;
  readonly stage: DataErrorStage;
  readonly kind: 'http' | 'protocol';
  readonly code: DataErrorCode;
  readonly ray?: string;
  constructor(status: number, message: string, data?: unknown, diagnostic?: {stage: DataErrorStage; code?: DataErrorCode; ray?: string}) {
    super(message); this.name = 'ApiError'; this.status = status; this.data = data; this.ray = diagnostic?.ray;
    this.stage = diagnostic?.stage ?? 'api'; this.kind = diagnostic?.code ? 'protocol' : 'http'; this.code = diagnostic?.code ?? httpErrorCode(status);
  }
}
function abortable<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const abort = () => {signal.removeEventListener('abort', abort); try {throwIfAborted(signal);} catch (error) {reject(error);}};
    signal.addEventListener('abort', abort, {once: true});
    work.then(value => {signal.removeEventListener('abort', abort); if (!signal.aborted) resolve(value);}, error => {signal.removeEventListener('abort', abort); reject(error);});
    if (signal.aborted) abort();
  });
}
export type LinkedPlatform = Pick<BindedPlatformInfo, 'platform' | 'user_name'>;
export interface LoginRequest { code: string; redirect_uri: string; platform: string; type: 'google' | 'apple'; id_token?: string }
export interface LoginResponse { token: string; user_id: string }
export interface SendEmailCode {email: string; locale?: string}
export type NativeProvider = {type: LoginRequest['type']; platform: 'ios' | 'android'};
export interface SyncCredentials { endpoint: string; token: string; endpoints?: string[] }
export interface MarkCommentProfile { uuid: string; nick_name: string; avatar: string }
export type DeleteAccountReason = 'active_subscription' | 'stripe_connect_exists' | 'collection_has_subscribers' | 'active_collection_subscription' | 'has_free_subscription_history';
export interface SyncChange { table: string; id: string; op: string; data: Record<string, string | null> | null; preData: Record<string, string | null> | null }
export interface CheckPurchase { jws_representation: string; order_id: string; product_id: string; platform: string }
export interface FeedbackRequest { bookmark_uuid: string | null; entry_point: string; type: string; content: string; platform: string; environment: string; version: string; allow_follow_up: boolean; target_url: string | null }
export interface FeedbackDiagnosticUpload {file: Blob; filename: string}
// Marks a rejection from the transport itself, the only throw that counts as a network failure.
const TRANSPORT_FAILURE = Symbol('transport failure');
export const FEEDBACK_DIAGNOSTIC_MAX_BYTES = 12582912;
export const FEEDBACK_MULTIPART_OVERHEAD_BYTES = 65536;
export interface AiEvent { type: string; data?: { overview?: string; outline?: string; tags?: {id: number; name: string}[]; tag?: {id: number; name: string}; key_takeaways?: string[]; done?: boolean }; message?: string }
export interface MobileApiOptions { baseUrl: string; platform: 'android' | 'ios'; version: string; sessions: SessionAuthority; getDeviceId?: () => Promise<string>; fetch?: typeof globalThis.fetch; sleep?: (ms: number) => Promise<void>; onFailedExchange?: (exchange: DiagnosticExchange) => void; onAccountSuccess?: (exchange: DiagnosticExchange) => void; onFailure?: (failure: {method: string; path: string; status?: number; ray?: string; network: boolean}) => void; onSuccess?: () => void }
interface RequestOptions {
  access?: 'public' | 'required';
  retryable?: boolean;
  abortable?: boolean;
  deviceId?: boolean;
  timeout?: number;
  accept?: string;
  headers?: Record<string, string>;
  accountDiagnostic?: {provider?: LoginRequest['type']};
}
function diagnosticExchange(path: string, method: string, response: Response, headers: Record<string, string>, started: number, code?: number, provider?: LoginRequest['type']): DiagnosticExchange {
  return {http: {method, path: path.split(/[?#]/)[0]!, status: response.status, code: typeof code === 'number' ? code : null, cfRay: response.headers.get('CF-Ray')?.slice(0, 256) ?? null}, headers: {request: redactHeaders(headers, 'request'), response: redactHeaders(response.headers, 'response')}, durationMs: Math.max(0, Date.now() - started), provider};
}
function observeExchange(observer: ((exchange: DiagnosticExchange) => void) | undefined, exchange: DiagnosticExchange, error?: unknown) {try {observer?.({...exchange, http: {...exchange.http}, error});} catch {}}

export class SlaxApi {
  private transport: typeof globalThis.fetch;
  private origin: string;
  private readonly labs = new SharedRequestCache<{features: {key: string; enabled: boolean}[]}>();
  private readonly failures = new WeakMap<object, DiagnosticExchange>();
  getFailedExchange = (error: unknown) => error && typeof error === 'object' ? this.failures.get(error) : undefined;
  readonly options: MobileApiOptions;
  constructor(options: MobileApiOptions) { this.options = {...options}; this.transport = options.fetch ?? globalThis.fetch; this.origin = ''; this.setBaseUrl(options.baseUrl); }
  /** Configure once during startup, before restoring a persisted account. */
  setBaseUrl(baseUrl: string) {
    const url = new URL(baseUrl);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw new Error('API base URL must be an HTTP(S) origin without credentials');
    if (this.origin !== url.origin) this.labs.invalidate();
    this.origin = url.origin; this.options.baseUrl = url.origin;
  }
  private url(path: string, query?: Record<string, string | undefined>): string {
    if (!path.startsWith('/') || path.startsWith('//')) throw new Error('API path must be relative to the configured origin');
    const url = new URL(path, this.options.baseUrl);
    if (url.origin !== this.origin) throw new Error('Refusing cross-origin API request');
    Object.entries(query ?? {}).forEach(([key, value]) => { if (value !== undefined) url.searchParams.set(key, value); });
    return url.toString();
  }
  private async response(path: string, method: 'GET' | 'POST', body?: unknown, query?: Record<string, string | undefined>, signal?: AbortSignal, options: RequestOptions = {}): Promise<{response: Response; cleanup: () => void; diagnostic: (code?: number) => DiagnosticExchange | undefined}> {
    const {access, retryable = true, abortable: abortableResponse, timeout = 30000, accept = 'application/json'} = options;
    throwIfAborted(signal);
    const identity = this.options.sessions.captureIdentity?.(), origin = this.origin;
    if (access !== 'public') {
      const preparation = this.options.sessions.prepareRequest?.() ?? Promise.resolve();
      await (signal ? abortable(preparation, signal) : preparation);
    }
    identity?.(); if (origin !== this.origin) throw new Error('API environment changed');
    throwIfAborted(signal);
    const scope = access === 'public' ? undefined : this.options.sessions.captureRequestScope?.();
    const session = access === 'public' ? null : await (scope ? scope.getSession() : this.options.sessions.getSession());
    const deviceId = options.deviceId ? await this.options.getDeviceId?.() : undefined;
    scope?.assertCurrent();
    const requestToken = session?.token;
    if (access === 'required' && !requestToken) throw new ApiError(401, 'Authentication required');
    const url = this.url(path, query);
    for (let attempt = 0; ; attempt++) {
      identity?.(); if (origin !== this.origin) throw new Error('API environment changed');
      scope?.assertCurrent();
      throwIfAborted(signal);
      const controller = new AbortController();
      const aborted = () => controller.abort(signal?.reason);
      signal?.addEventListener('abort', aborted, { once: true });
      if (signal?.aborted) aborted();
      const timer = setTimeout(() => controller.abort(new Error('Request timed out')), timeout);
      const cleanup = () => { clearTimeout(timer); signal?.removeEventListener('abort', aborted); };
      const multipart = typeof FormData !== 'undefined' && body instanceof FormData;
      try {
        const headers: Record<string, string> = {
          ...(!multipart ? {'Content-Type': 'application/json'} : {}), Accept: accept, 'User-Agent': `SlaxReader/${this.options.platform} ${this.options.version}`,
          ...(requestToken ? { Authorization: `Bearer ${requestToken}` } : {}),
          ...(deviceId ? {'X-Device-ID': deviceId} : {}), ...options.headers,
        }, started = Date.now();
        const pending = this.transport(url, {method, headers, body: multipart ? body : body === undefined ? undefined : JSON.stringify(body), signal: controller.signal, redirect: 'error'});
        if (abortableResponse) void pending.then(value => {if (controller.signal.aborted) void value.body?.cancel().catch(() => undefined);}).catch(() => undefined);
        let response: Response;
        try {response = await (abortableResponse ? abortable(pending, controller.signal) : pending);}
        catch (error) {if (typeof error === 'object' && error !== null) (error as {[TRANSPORT_FAILURE]?: true})[TRANSPORT_FAILURE] = true; throw error;}
        if (abortableResponse) {
          try {identity?.(); scope?.assertCurrent(); if (origin !== this.origin) throw new Error('API environment changed'); throwIfAborted(signal);}
          catch (error) {void response.body?.cancel().catch(() => undefined); throw error;}
        }
        const diagnostic = (code?: number) => {try {return diagnosticExchange(path, method, response, headers, started, code, options.accountDiagnostic?.provider);} catch {return undefined;}};
        if (response.status === 401 && requestToken && new URL(url).origin === this.origin) await this.options.sessions.rejectIfMatches?.(requestToken, scope, diagnostic()?.http);
        const retryAfter = retryAfterMs(response.headers.get('Retry-After'));
        if (retryable && response.status >= 500 && attempt < 2 && !retryAfter) { await response.body?.cancel(); cleanup(); await this.delay(attempt, signal); continue; }
        if (response.status !== 200 && response.status !== 204) {
          const envelope = await response.json().catch(() => null) as {message?: string; data?: unknown; code?: number} | null;
          const error = Object.assign(new ApiError(response.status, envelope?.message ?? `Request failed (${response.status})`, envelope?.data, {stage: 'api', ray: response.headers.get('cf-ray') ?? undefined}), {retryAfterMs: retryAfter});
          try {this.options.onFailure?.({method, path: path.split(/[?#]/)[0], status: response.status, ray: error.ray, network: false});} catch {}
          const exchange = diagnostic(envelope?.code);
          if (exchange) {this.failures.set(error, exchange); observeExchange(this.options.onFailedExchange, exchange, error);}
          throw error;
        }
        try {this.options.onSuccess?.();} catch {}
        return {response, cleanup, diagnostic};
      } catch (error) {
        cleanup();
        if (controller.signal.aborted) {throwIfAborted(signal); throwIfAborted(controller.signal);}
        if (!retryable || error instanceof ApiError || attempt >= 2) {
          if (typeof error === 'object' && error !== null && TRANSPORT_FAILURE in error) {try {this.options.onFailure?.({method, path: path.split(/[?#]/)[0], network: true});} catch {}}
          throw error;
        }
        await this.delay(attempt, signal);
      }
    }
  }
  private async delay(attempt: number, signal?: AbortSignal) {
    throwIfAborted(signal);
    await (this.options.sleep ?? (ms => new Promise(resolve => setTimeout(resolve, ms))))(1000 * 2 ** attempt);
    throwIfAborted(signal);
  }
  async request<T>(path: string, method: 'GET' | 'POST' = 'GET', body?: unknown, query?: Record<string, string | undefined>, signal?: AbortSignal, options?: RequestOptions): Promise<T> {
    const {response, cleanup, diagnostic} = await this.response(path, method, body, query, signal, options);
    try {
      if (response.status === 204) return undefined as T;
      const envelope = await response.json() as ApiResponse<T>;
      const exchange = envelope.code !== 200 || options?.accountDiagnostic ? diagnostic(envelope.code) : undefined;
      if (envelope.code !== 200) {
        const error = new ApiError(envelope.code, envelope.message, envelope.data);
        if (exchange) {this.failures.set(error, exchange); observeExchange(this.options.onFailedExchange, exchange, error);}
        throw error;
      }
      if (exchange && options?.accountDiagnostic) {
        try {
          const data = envelope.data as {canDelete?: boolean; reason?: string | null} | null;
          observeExchange(this.options.onAccountSuccess, {...exchange, canDelete: typeof data?.canDelete === 'boolean' ? data.canDelete : undefined, reason: typeof data?.reason === 'string' ? data.reason : null});
        } catch {}
      }
      return envelope.data as T;
    } finally { cleanup(); }
  }
  private async pdfJson<T>(response: Response, signal: AbortSignal, stage: DataErrorStage): Promise<ApiResponse<T>> {
    const reader = response.body?.getReader();
    if (!reader) throw new ApiError(502, 'PDF response body unavailable', undefined, {stage, code: 'pdf_body_invalid'});
    const decoder = new TextDecoder(), parts: string[] = []; let size = 0;
    const cancel = () => {void reader.cancel().catch(() => undefined);};
    signal.addEventListener('abort', cancel, {once: true});
    try {
      for (;;) {
        throwIfAborted(signal);
        let chunk: ReadableStreamReadResult<Uint8Array>;
        try {chunk = await abortable(reader.read(), signal);} catch (error) {throwIfAborted(signal); throw new DataTransportError('network', stage);}
        throwIfAborted(signal);
        if (chunk.done) break;
        size += chunk.value.byteLength;
        if (size > 1024 * 1024) throw new ApiError(502, 'PDF response body exceeds limit', undefined, {stage, code: 'pdf_body_invalid'});
        parts.push(decoder.decode(chunk.value, {stream: true}));
      }
      let value: unknown;
      try {value = JSON.parse(parts.join('') + decoder.decode());} catch {throw new ApiError(502, 'Invalid PDF response body', undefined, {stage, code: 'pdf_body_invalid'});}
      if (!value || typeof value !== 'object' || !('code' in value) || !Number.isInteger(value.code)) throw new ApiError(502, 'Invalid PDF response body', undefined, {stage, code: 'pdf_body_invalid'});
      return value as ApiResponse<T>;
    } finally {signal.removeEventListener('abort', cancel); void reader.cancel().catch(() => undefined); reader.releaseLock();}
  }
  private async pdfRequest<T>(path: string, query: Record<string, string>, signal: AbortSignal | undefined, headers: Record<string, string>, consume: (response: Response, signal: AbortSignal) => Promise<T>, body?: Blob): Promise<T> {
    throwIfAborted(signal);
    const identity = this.options.sessions.captureIdentity?.(), origin = this.origin;
    const preparation = this.options.sessions.prepareRequest?.() ?? Promise.resolve();
    await (signal ? abortable(preparation, signal) : preparation);
    identity?.(); if (origin !== this.origin) throw new Error('API environment changed'); throwIfAborted(signal);
    const stage: DataErrorStage = 'pdf-upload';
    const scope = this.options.sessions.captureRequestScope?.(), controller = new AbortController();
    const timeoutError = new DataTransportError('timeout', stage);
    let timedOut = false;
    const aborted = () => controller.abort(signal?.reason);
    signal?.addEventListener('abort', aborted, {once: true});
    if (signal?.aborted) aborted();
    const timer = setTimeout(() => {timedOut = true; controller.abort(timeoutError);}, PDF_REQUEST_TIMEOUT_MS);
    const check = () => {throwIfAborted(signal); scope?.assertCurrent(); if (timedOut) throw timeoutError; throwIfAborted(controller.signal);};
    try {
      const session = await abortable(scope ? scope.getSession() : this.options.sessions.getSession(), controller.signal);
      check();
      if (!session) throw new ApiError(401, 'Authentication required', undefined, {stage});
      const url = this.url(path, query), request: RequestInit = {method: body ? 'POST' : 'GET', body, redirect: 'error', signal: controller.signal,
        headers: {...headers, Authorization: `Bearer ${session.token}`, 'X-CLIENT-TYPE': this.options.platform, 'X-CLIENT-VERSION': this.options.version}};
      for (let attempt = 0; ; attempt++) {
        check(); let response: Response | undefined, retryHttp = false;
        try {
          let pending: Promise<Response>;
          try {pending = this.transport(url, request);} catch {check(); throw new DataTransportError('network', stage);}
          void pending.then(value => {if (controller.signal.aborted) void value.body?.cancel().catch(() => undefined);}).catch(() => undefined);
          try {response = await abortable(pending, controller.signal);} catch {check(); throw new DataTransportError('network', stage);}
          check();
          if (response.status === 401 && origin === this.origin) {
            let exchange: DiagnosticExchange | undefined;
            try {exchange = diagnosticExchange(path, body ? 'POST' : 'GET', response, request.headers as Record<string, string>, Date.now()); observeExchange(this.options.onFailedExchange, exchange);} catch {}
            void this.options.sessions.rejectIfMatches?.(session.token, scope, exchange?.http).catch(() => undefined);
          }
          if (response.status !== 200) {
            const retryAfter = retryAfterMs(response.headers.get('Retry-After'));
            retryHttp = response.status >= 500 && response.status <= 599 && !retryAfter;
            throw Object.assign(new ApiError(response.status, `PDF request failed (${response.status})`, undefined, {stage, ray: response.headers.get('cf-ray') ?? undefined}), {retryAfterMs: retryAfter});
          }
          try {this.options.onSuccess?.();} catch {}
          const value = await consume(response, controller.signal); check(); return value;
        } catch (error) {
          check();
          if (body || attempt + 1 >= PDF_REQUEST_MAX_ATTEMPTS || !(retryHttp || isNetworkTransportError(error))) {
            const status = error instanceof ApiError ? error.status : undefined;
            if (status === undefined ? isNetworkTransportError(error) : status >= 500) {
              try {this.options.onFailure?.({method: body ? 'POST' : 'GET', path: path.split(/[?#]/)[0], status, ray: error instanceof ApiError ? error.ray : undefined, network: status === undefined});} catch {}
            }
            throw error;
          }
        } finally {if (response?.body && !response.body.locked) void response.body.cancel().catch(() => undefined);}
        check();
        if (this.options.sleep) await abortable(this.options.sleep(PDF_RETRY_DELAYS_MS[attempt]), controller.signal);
        else await new Promise<void>((resolve, reject) => {
          const abort = () => {clearTimeout(wait); controller.signal.removeEventListener('abort', abort); try {check();} catch (error) {reject(error);}};
          const wait = setTimeout(() => {controller.signal.removeEventListener('abort', abort); resolve();}, PDF_RETRY_DELAYS_MS[attempt]);
          controller.signal.addEventListener('abort', abort, {once: true}); if (controller.signal.aborted) abort();
        });
        check();
      }
    } catch (error) {check(); throw error;}
    finally {clearTimeout(timer); signal?.removeEventListener('abort', aborted);}
  }
  async uploadPdf(body: Blob, filename: string, signal?: AbortSignal): Promise<{bookmark_uid: string; bookmark_id: number | string}> {
    if (body.size <= 0 || body.size > PDF_MAX_BYTES) throw new Error('Invalid PDF upload size');
    return this.pdfRequest('/v1/bookmark/upload_pdf', {filename}, signal, {'Content-Type': 'application/pdf', Accept: 'application/json'}, async (response, signal) => {
      const value = await this.pdfJson<{bookmark_uid: string; bookmark_id: number | string}>(response, signal, 'pdf-upload');
      if (value.code !== 200 || !value.data?.bookmark_uid) throw new ApiError(value.code, value.message ?? 'PDF upload failed', undefined, {stage: 'pdf-upload'});
      return value.data;
    }, body);
  }
  setLab = async (key: string, enabled: boolean, signal?: AbortSignal) => {
    this.labs.invalidate();
    try {return await this.request<JsonValue>(`/v1/user/setting/${enabled ? 'enable' : 'disable'}`, 'POST', {key: `lab:${key}`}, undefined, signal);}
    finally {this.labs.invalidate();}
  };
  login = (params: LoginRequest, signal?: AbortSignal) => this.request<LoginResponse>(RESTMethodPath.LOGIN, 'POST', params, undefined, signal, {access: 'public', accountDiagnostic: {provider: params.type}});
  sendLoginEmail = (body: SendEmailCode, signal?: AbortSignal) => this.requestEmailCode('login', body, signal);
  sendBindingEmail = (body: SendEmailCode, signal?: AbortSignal) => this.requestEmailCode('bind', body, signal);
  private async requestEmailCode(purpose: 'login' | 'bind', body: SendEmailCode, signal?: AbortSignal) {
    const result = await this.request<EmailCodeChallenge>(RESTMethodPath.LOGIN_EMAIL_SEND, 'POST', {...body, purpose}, undefined, signal, {
      access: purpose === 'login' ? 'public' : 'required', retryable: false, abortable: true, deviceId: true,
    });
    if (typeof result?.request_id !== 'string' || !result.request_id
      || !Number.isFinite(result.expires_in) || result.expires_in <= 0
      || !Number.isFinite(result.resend_after) || result.resend_after < 0) {
      throw new ApiError(502, 'Invalid email challenge response');
    }
    return result;
  }
  verifyLoginEmail = async (body: EmailCodeInput, signal?: AbortSignal) => {
    const result = await this.request<LoginResponse>(RESTMethodPath.LOGIN, 'POST', {...body, type: 'email'}, undefined, signal, {
      access: 'public', retryable: false, abortable: true, deviceId: true, accountDiagnostic: {},
    });
    if (typeof result?.token !== 'string' || !result.token || typeof result.user_id !== 'string' || !result.user_id) {
      throw new ApiError(502, 'Invalid email login session response');
    }
    return result;
  };
  verifyLoginEmailLink = async (body: EmailLinkInput, signal?: AbortSignal) => {
    const result = await this.request<LoginResponse>(RESTMethodPath.LOGIN, 'POST', {...body, type: 'email_link'}, undefined, signal, {
      access: 'public', retryable: false, abortable: true, deviceId: true, accountDiagnostic: {},
    });
    if (typeof result?.token !== 'string' || !result.token || typeof result.user_id !== 'string' || !result.user_id) {
      throw new ApiError(502, 'Invalid email login session response');
    }
    return result;
  };
  getLinkedPlatforms = async (signal?: AbortSignal): Promise<LinkedPlatform[]> => {
    const {platform} = await this.request<{platform: unknown}>(RESTMethodPath.USER_INFO, 'GET', undefined, undefined, signal, {access: 'required', abortable: true});
    if (!Array.isArray(platform)) throw new ApiError(502, 'Invalid linked platforms response');
    return platform.map(item => {
      if (!item || typeof item.platform !== 'string' || typeof item.user_name !== 'string') {
        throw new ApiError(502, 'Invalid linked platforms response');
      }
      return {platform: item.platform, user_name: item.user_name};
    });
  };
  verifyBindingEmail = async (body: EmailCodeInput, signal?: AbortSignal) => {
    const result = await this.request<{email: string}>(RESTMethodPath.USER_INFO_SETTING, 'POST', {key: BIND_LOGIN_IDENTITY_SETTING, value: {...body, type: 'email'}}, undefined, signal, {access: 'required', retryable: false, abortable: true});
    if (typeof result?.email !== 'string' || !result.email) throw new ApiError(502, 'Invalid email binding response');
    return result;
  };
  startProviderLink = async (body: NativeProvider, signal?: AbortSignal) => {
    const result = await this.request<EmailAuthProviderChallenge>(RESTMethodPath.GET_BIND_LINK, 'POST', {platform: body.type, client_platform: body.platform}, undefined, signal, {access: 'required', retryable: false, abortable: true});
    if (result?.type !== body.type || typeof result.state !== 'string' || !result.state || typeof result.nonce !== 'string' || !result.nonce) {
      throw new ApiError(502, 'Invalid provider linking challenge');
    }
    return result;
  };
  finishProviderLink = async (body: LoginRequest & NativeProvider & {state: string}, signal?: AbortSignal) => {
    const result = await this.request<{linked: true}>(RESTMethodPath.USER_INFO_SETTING, 'POST', {key: BIND_LOGIN_IDENTITY_SETTING, value: body}, undefined, signal, {access: 'required', retryable: false, abortable: true});
    if (result?.linked !== true) throw new ApiError(502, 'Invalid provider linking response');
    return result;
  };
  getPasskeyLoginChallenge = async (email: string, signal?: AbortSignal) => {
    const result = await this.request<PasskeyAuthenticationChallenge>(RESTMethodPath.PASSKEY_CHALLENGE, 'POST', {purpose: 'login', email}, undefined, signal, {access: 'public', retryable: false, abortable: true});
    if (result?.purpose !== 'login' || typeof result.request_id !== 'string' || !result.request_id || typeof result.options?.challenge !== 'string' || typeof result.options.rpId !== 'string') throw new ApiError(502, 'Invalid passkey challenge');
    return result;
  };
  getPasskeyRegistrationChallenge = async (signal?: AbortSignal) => {
    const result = await this.request<PasskeyRegistrationChallenge>(RESTMethodPath.PASSKEY_CHALLENGE, 'POST', {purpose: 'register'}, undefined, signal, {access: 'required', retryable: false, abortable: true});
    if (result?.purpose !== 'register' || typeof result.request_id !== 'string' || !result.request_id || typeof result.options?.challenge !== 'string' || typeof result.options.rp?.id !== 'string' || typeof result.options.user?.id !== 'string') throw new ApiError(502, 'Invalid passkey challenge');
    return result;
  };
  loginPasskey = async (body: PasskeyLoginRequest, signal?: AbortSignal) => {
    const result = await this.request<LoginResponse>(RESTMethodPath.LOGIN, 'POST', body, undefined, signal, {access: 'public', retryable: false, abortable: true, deviceId: true, accountDiagnostic: {}});
    if (typeof result?.token !== 'string' || !result.token || typeof result.user_id !== 'string' || !result.user_id) throw new ApiError(502, 'Invalid passkey login session response');
    return result;
  };
  getPasskeys = async (signal?: AbortSignal) => {
    const result = await this.request<PasskeyInfo[]>(RESTMethodPath.USER_PASSKEY_LIST, 'GET', undefined, undefined, signal, {access: 'required', abortable: true});
    if (!Array.isArray(result) || result.some(item => !Number.isSafeInteger(item?.id) || item.id <= 0 || typeof item.name !== 'string' || typeof item.created_at !== 'string' || !(item.last_used_at === null || typeof item.last_used_at === 'string'))) throw new ApiError(502, 'Invalid passkey list');
    return result;
  };
  registerPasskey = async (body: PasskeyRegistrationInput, signal?: AbortSignal) => {
    const result = await this.request<{linked: true}>(RESTMethodPath.USER_INFO_SETTING, 'POST', {key: BIND_LOGIN_IDENTITY_SETTING, value: body}, undefined, signal, {access: 'required', retryable: false, abortable: true});
    if (result?.linked !== true) throw new ApiError(502, 'Invalid passkey registration response');
    return result;
  };
  deletePasskey = async (id: number, signal?: AbortSignal) => {
    const result = await this.request<PasskeyDeleteResponse>(RESTMethodPath.USER_INFO_SETTING, 'POST', {key: DELETE_PASSKEY_SETTING, value: {id}}, undefined, signal, {access: 'required', retryable: false, abortable: true});
    if (result?.deleted !== true || typeof result.credential_state?.rp_id !== 'string' || typeof result.credential_state.user_handle !== 'string' || !Array.isArray(result.credential_state.credential_ids) || result.credential_state.credential_ids.some(id => typeof id !== 'string')) throw new ApiError(502, 'Invalid passkey deletion response');
    return result;
  };
  refresh = async (token: string, signal?: AbortSignal): Promise<string> => {
    throwIfAborted(signal);
    const scope = this.options.sessions.captureRequestScope?.(), origin = this.origin;
    const controller = new AbortController(), abort = () => controller.abort(signal?.reason);
    signal?.addEventListener('abort', abort, {once: true}); if (signal?.aborted) abort();
    let timedOut = false;
    const timeout = new DataTransportError('timeout', 'api');
    const timer = setTimeout(() => {timedOut = true; controller.abort(timeout);}, 15000);
    const check = () => {throwIfAborted(signal); scope?.assertCurrent(); if (this.origin !== origin) throw new Error('API environment changed'); if (timedOut) throw timeout; throwIfAborted(controller.signal);};
    let response: Response | undefined, code: number | undefined;
    const headers = {'Content-Type': 'application/json', Accept: 'application/json', Authorization: `Bearer ${token}`}, started = Date.now();
    try {
      check();
      try {response = await abortable(this.transport(this.url(RESTMethodPath.TOKEN_REFRESH), {method: 'POST', redirect: 'error', signal: controller.signal, headers}), controller.signal);}
      catch {check(); throw new DataTransportError('network', 'api');}
      check();
      if (response.status !== 200) throw new ApiError(response.status, `Session refresh failed (${response.status})`);
      const value = await abortable(this.pdfJson<{token: string}>(response, controller.signal, 'api'), controller.signal); check();
      code = value.code;
      if (value.code !== 200) throw new ApiError(value.code, 'Session refresh failed');
      if (typeof value.data?.token !== 'string' || !value.data.token) throw new ApiError(502, 'Invalid session refresh response');
      try {observeExchange(this.options.onAccountSuccess, diagnosticExchange(RESTMethodPath.TOKEN_REFRESH, 'POST', response, headers, started, code));} catch {}
      return value.data.token;
    } catch (error) {
      check();
      try {if (response && error instanceof ApiError) {const exchange = diagnosticExchange(RESTMethodPath.TOKEN_REFRESH, 'POST', response, headers, started, code); this.failures.set(error, exchange); observeExchange(this.options.onFailedExchange, exchange, error);}} catch {}
      throw error;
    }
    finally {clearTimeout(timer); signal?.removeEventListener('abort', abort); if (response?.body && !response.body.locked) void response.body.cancel().catch(() => undefined);}
  };
  searchBookmarks = (query: BookmarkSearchRequest, signal?: AbortSignal) => this.request<BookmarkSearchHit[]>('/v1/bookmark/search', 'POST', query, undefined, signal);
  getSearchBookmark = (bookmarkId: string | number, signal?: AbortSignal) => this.request<{bookmark_user_uuid?: string; uuid?: string; title?: string}>('/v1/bookmark/detail', 'GET', undefined, {bookmark_id: String(bookmarkId)}, signal);
  async getRemoteBookmark(id: string, signal?: AbortSignal): Promise<BookmarkRecord | null> {
    const value = await this.request<{uuid: string; bookmark_user_uuid: string; title: string; alias_title: string; target_url: string; status: string; created_at: string; updated_at: string; archive_status: number; is_starred: boolean; is_read: boolean; type: 'article' | 'shortcut' | 'pdf'; tags?: {uuid?: string}[]}>('/v1/bookmark/metadata', 'GET', undefined, {bookmark_uid: id}, signal);
    if (value.bookmark_user_uuid !== id) throw new ApiError(502, 'Bookmark identity changed');
    const session = await this.options.sessions.getSession();
    return {id, userId: session?.userId ?? '', aliasTitle: value.alias_title, title: value.title, url: value.target_url, status: value.status, createdAt: value.created_at, updatedAt: value.updated_at, archiveStatus: value.archive_status, isStarred: value.is_starred ? 1 : 0, isRead: value.is_read ? 1 : 0, contentType: value.type, metadata: JSON.stringify({tags: (value.tags ?? []).flatMap(tag => tag.uuid ? [tag.uuid] : []), bookmark: value}), downloadStatus: 0, isAutoCached: true};
  }
  getSyncToken = (signal?: AbortSignal) => this.request<SyncCredentials>('/v1/sync/token', 'POST', undefined, undefined, signal);
  uploadChanges = (changes: SyncChange[]) => this.request<{status: boolean}>('/v1/sync/changes', 'POST', changes);
  async getBookmarkRawContent(bookmarkId: string, signal?: AbortSignal): Promise<string> {
    const {response, cleanup} = await this.response('/v1/bookmark/content', 'POST', {bookmark_uid: bookmarkId}, undefined, signal, {accept: '*/*'});
    try { return await readArticleBody(response, signal); } finally { cleanup(); }
  }
  getCollectionBookmarkRawContent(bookmarkId: string, ownerId: string, signal?: AbortSignal): Promise<string> {
    if (!ownerId.trim()) return Promise.reject(new Error('Collection content requires its owner context'));
    // Source collection downloads use the same bookmark_uid endpoint; ownership scopes the local cache and row.
    return this.getBookmarkRawContent(bookmarkId, signal);
  }
  addBookmarkUrl = (url: string, title?: string, signal?: AbortSignal) => this.request<{bmId: string | number}>('/v1/bookmark/add_url', 'POST', {target_url: url, ...(title === undefined ? {} : {target_title: title})} satisfies Omit<AddUrlBookmarkRequest, 'tags'>, undefined, signal);
  getMarkUsers = (bookmarkId: string, signal?: AbortSignal) => this.request<MarkCommentProfile[]>('/v1/mark/users', 'GET', undefined, {bookmark_uid: bookmarkId}, signal);
  rssLabs = async (signal?: AbortSignal) => {
    throwIfAborted(signal);
    const identity = this.options.sessions.captureIdentity?.(), origin = this.origin;
    const preparation = this.options.sessions.prepareRequest?.() ?? Promise.resolve();
    await (signal ? abortable(preparation, signal) : preparation);
    throwIfAborted(signal); identity?.();
    if (origin !== this.origin) throw new Error('API environment changed');
    const scope = this.options.sessions.captureRequestScope?.();
    const current = () => {identity?.(); scope?.assertCurrent(); if (origin !== this.origin) throw new Error('API environment changed');};
    const value = await this.labs.read(request => this.request<{features: {key: string; enabled: boolean}[]}>('/v1/user/labs', 'GET', undefined, undefined, request), current, signal);
    throwIfAborted(signal); current();
    return {features: value.features.map(feature => ({...feature}))};
  };
  rssEnable = (enabled: boolean, signal?: AbortSignal) => this.setLab('rss', enabled, signal);
  rssSubscriptions = (signal?: AbortSignal) => this.request<RssSubscriptionsResponse>('/v1/rss/subscriptions', 'GET', undefined, undefined, signal);
  rssAdd = (url: string, remark: string | null = null, signal?: AbortSignal) => this.request<RssSubscription>('/v1/rss/subscriptions', 'POST', {url, remark} satisfies AddRssSubscriptionRequest, undefined, signal, {timeout: 120000});
  rssUpdate = (id: string, remark: string | null, signal?: AbortSignal) => this.request<RssSubscription>(`/v1/rss/subscriptions/${encodeURIComponent(id)}/update`, 'POST', {remark} satisfies UpdateRssSubscriptionRequest, undefined, signal);
  rssRemove = (id: string, signal?: AbortSignal) => this.request<JsonValue>(`/v1/rss/subscriptions/${encodeURIComponent(id)}/delete`, 'POST', undefined, undefined, signal);
  rssRefresh = (id: string, signal?: AbortSignal) => this.request<RssRefreshResponse>(`/v1/rss/subscriptions/${encodeURIComponent(id)}/refresh`, 'POST', undefined, undefined, signal);
  rssEntries = (subscriptionId?: string, cursor?: string, fetchHistory = false, signal?: AbortSignal, before?: string) => this.request<RssEntriesResponse>('/v1/rss/entries', 'GET', undefined, {subscription_id: subscriptionId, cursor, before, limit: '20', fetch_history: fetchHistory ? '1' : undefined}, signal, fetchHistory ? {timeout: 120000} : undefined);
  rssDetail = (id: string, signal?: AbortSignal) => this.request<RssEntryDetail>(`/v1/rss/entries/${encodeURIComponent(id)}`, 'GET', undefined, undefined, signal);
  rssSave = (id: string, signal?: AbortSignal) => this.request<RssSaveResponse>(`/v1/rss/entries/${encodeURIComponent(id)}/save`, 'POST', undefined, undefined, signal);
  getIAPProductIds = (signal?: AbortSignal) => this.request<{products: string[]}>('/v1/subscription/apple_inapp_products', 'GET', undefined, undefined, signal);
  checkIapResult = (params: CheckPurchase, signal?: AbortSignal) => this.request<{ok: boolean}>('/v1/subscription/check_inapp_purchase', 'POST', params, undefined, signal);
  deleteAccount = (signal?: AbortSignal) => this.request<{canDelete: boolean; reason?: DeleteAccountReason | null}>(RESTMethodPath.DELETE_MY_ACCOUNT, 'POST', undefined, undefined, signal, {accountDiagnostic: {}});
  captureFeedbackOwner = () => {
    const identity = this.options.sessions.captureIdentity?.(), origin = this.origin;
    return () => {identity?.(); if (this.origin !== origin) throw new Error('API environment changed');};
  };
  sendFeedback = async (params: FeedbackRequest, signal?: AbortSignal, upload?: FeedbackDiagnosticUpload): Promise<string> => {
    const current = this.captureFeedbackOwner();
    throwIfAborted(signal);
    let body: FeedbackRequest | FormData = params;
    if (upload) {
      if (!Number.isSafeInteger(upload.file.size) || upload.file.size <= 0 || upload.file.size > FEEDBACK_DIAGNOSTIC_MAX_BYTES) throw new Error('Invalid diagnostic upload size');
      if (!/^slax-diagnostics-[A-Za-z0-9-]{1,100}\.ndjson$/.test(upload.filename)) throw new Error('Invalid diagnostic filename');
      const report = JSON.stringify({...params, attach_diagnostic_log: true});
      if (new TextEncoder().encode(report).byteLength > FEEDBACK_MULTIPART_OVERHEAD_BYTES - 4096) throw new Error('Feedback attachment framing exceeds limit');
      const form = new FormData();
      form.append('report', report); form.append('diagnostic_log', upload.file, upload.filename);
      body = form;
    }
    const result = this.request<string>(RESTMethodPath.REPORT_FEEDBACK, 'POST', body, undefined, signal, {
      access: 'required', retryable: false, abortable: true, timeout: upload ? PDF_REQUEST_TIMEOUT_MS : undefined,
    });
    try {const value = await (signal ? abortable(result, signal) : result); current(); throwIfAborted(signal); return value;}
    catch (error) {current(); throwIfAborted(signal); throw error;}
  };
  async sendClientEvents(deviceId: string, events: {event_name: string; occurred_at: string; properties: Record<string, string | number | boolean>}[]): Promise<void> {
    const {response, cleanup} = await this.response('/events', 'POST', {events}, undefined, undefined, {accept: '*/*', headers: {'X-Device-ID': deviceId, 'X-CLIENT-TYPE': this.options.platform, 'X-CLIENT-VERSION': this.options.version}});
    try { await response.body?.cancel(); } finally { cleanup(); }
  }
  async sendMetrics(type: 'heartbeat' | 'ai_overview' | 'ai_summary'): Promise<void> {
    try {
      const {response, cleanup} = await this.response('/m', 'GET', undefined, undefined, undefined, {accept: '*/*', headers: {'X-CLIENT-TYPE': this.options.platform, 'X-ACTION-TYPE': type, 'X-CLIENT-VERSION': this.options.version}});
      try { await response.body?.cancel(); } finally { cleanup(); }
    } catch { /* Source metrics are best effort and cannot interrupt reader behavior. */ }
  }
  async *streamAi(kind: 'overview' | 'outline', bookmarkId: string, signal?: AbortSignal): AsyncGenerator<AiEvent> {
    const {response, cleanup} = await this.response(`/v1/bookmark/${kind}`, 'POST', {bookmark_uid: bookmarkId, force: false}, undefined, signal, {timeout: 120000, accept: 'text/event-stream'});
    if (!response.body) { cleanup(); throw new Error('Streaming transport is unavailable'); }
    const reader = response.body.getReader();
    const cancelled = () => { void reader.cancel(signal?.reason).catch(() => undefined); };
    signal?.addEventListener('abort', cancelled, {once: true});
    const decoder = new TextDecoder();
    let buffer = '';
    try {
      while (true) {
        throwIfAborted(signal);
        const {done, value} = await reader.read();
        throwIfAborted(signal);
        buffer += decoder.decode(value, {stream: !done});
        const lines = buffer.split('\n'); buffer = lines.pop() ?? '';
        if (done && buffer) { lines.push(buffer); buffer = ''; }
        for (const line of lines) {
          const json = line.trim();
          if (json) yield JSON.parse(json) as AiEvent;
        }
        if (done) break;
      }
    } finally { signal?.removeEventListener('abort', cancelled); cleanup(); await reader.cancel().catch(() => undefined); reader.releaseLock(); }
  }
}
export function createMobileApi(options: MobileApiOptions): SlaxApi { return new SlaxApi(options); }
