import { describe, expect, test, vi } from 'vitest'
import { UserService } from '@/domain/user'
import { SlaxAuth } from '@/utils/auth'

const proof = { type: 'email_link', email: 'reader@example.com', request_id: '550e8400-e29b-41d4-a716-446655440000', token: 'a'.repeat(43) }
function fixture() {
  const verified = { key: proof.email, delivery: 'Reader@example.com' }
  const emailCodes = { verifyLink: vi.fn().mockResolvedValue(verified), verifyCode: vi.fn().mockResolvedValue(verified) }
  const result = { user: { id: 7 }, isNew: false }
  const loginIdentities = { signInWithEmail: vi.fn().mockResolvedValue(result), signInWithProvider: vi.fn().mockResolvedValue(result) }
  const completeLogin = vi.fn().mockResolvedValue({ token: 'session', user_id: '7', login_type: 'email' })
  const service = Object.create(UserService.prototype) as UserService
  Object.assign(service, {
    emailCodes,
    loginIdentities,
    completeLogin,
    trackLogin: (_ctx: unknown, _request: unknown, result: unknown) => result,
    bucketClient: () => ({ putRemoteIfKeyExists: async () => undefined })
  })
  const ctx = { env: { RUN_TYPE: 'dev' } } as never
  const request = (body: object = proof, headers?: HeadersInit) => new Request('https://api.test/v1/user/login', { method: 'POST', body: JSON.stringify(body), headers })
  return { service, ctx, request, emailCodes, loginIdentities, completeLogin }
}

describe('email link login orchestration', () => {
  test('reuses verified-email ownership and existing session completion', async () => {
    const { service, ctx, request, emailCodes, loginIdentities, completeLogin } = fixture()
    expect(await service.userLogin(ctx, request())).toMatchObject({ token: 'session', login_type: 'email' })
    expect(emailCodes.verifyLink).toHaveBeenCalledWith({ RUN_TYPE: 'dev' }, proof)
    expect(loginIdentities.signInWithEmail).toHaveBeenCalledWith(proof.email, 'Reader@example.com', expect.objectContaining({ email: 'Reader@example.com' }))
    expect(completeLogin).toHaveBeenCalledWith(ctx, expect.any(Request), { id: 7 }, false, 'email')
  })
  test('a rejected proof cannot enter account lookup or create a session', async () => {
    const { service, ctx, request, emailCodes, loginIdentities, completeLogin } = fixture()
    emailCodes.verifyLink.mockRejectedValue(new Error('expired'))
    await expect(service.userLogin(ctx, request())).rejects.toThrow('expired')
    expect(loginIdentities.signInWithEmail).not.toHaveBeenCalled()
    expect(completeLogin).not.toHaveBeenCalled()
  })
  test('a historical ownership refusal is preserved without another account path', async () => {
    const { service, ctx, request, loginIdentities, completeLogin } = fixture()
    loginIdentities.signInWithEmail.mockRejectedValue(new Error('existing-method-required'))
    await expect(service.userLogin(ctx, request())).rejects.toThrow('existing-method-required')
    expect(completeLogin).not.toHaveBeenCalled()
  })
})

describe('Web registration language', () => {
  const code = { type: 'email', email: proof.email, request_id: proof.request_id, code: '123456' }

  test.each([['email', code], ['email_link', proof]] as const)('keeps the language of the page that sent the %s challenge', async (type, body) => {
    const { service, ctx, request, emailCodes, loginIdentities } = fixture()
    const verify = type === 'email' ? emailCodes.verifyCode : emailCodes.verifyLink
    verify.mockResolvedValueOnce({ key: proof.email, delivery: 'Reader@example.com', registrationLocale: 'zh' })
    await service.userLogin(ctx, request(body, { 'X-CLIENT-LOCALE': 'en', 'Accept-Language': 'en-US,en;q=0.9' }))
    expect(loginIdentities.signInWithEmail).toHaveBeenCalledWith(proof.email, 'Reader@example.com', expect.objectContaining({ lang: 'zh' }))
  })

  test.each([
    [{ 'X-CLIENT-LOCALE': 'zh', 'Accept-Language': 'en-US,en;q=0.9' }, 'zh'],
    [{ 'X-CLIENT-LOCALE': 'fr', 'Accept-Language': 'fr-FR, en-US;q=0.3, zh-CN;q=0.8' }, 'zh'],
    [{ 'Accept-Language': 'zh-CN' }, 'zh'],
    [{ 'Accept-Language': 'zh;q=0, fr;q=1' }, 'en']
  ] as const)('uses the supported language from %j for Web email code registration', async (headers, locale) => {
    const { service, ctx, request, loginIdentities } = fixture()
    await service.userLogin(ctx, request(code, headers))
    expect(loginIdentities.signInWithEmail).toHaveBeenCalledWith(proof.email, 'Reader@example.com', expect.objectContaining({ lang: locale }))
  })

  test('uses the browser language when an email link has no starting language', async () => {
    const { service, ctx, request, loginIdentities } = fixture()
    await service.userLogin(ctx, request(proof, { 'X-CLIENT-LOCALE': 'en', 'Accept-Language': 'zh-CN' }))
    expect(loginIdentities.signInWithEmail).toHaveBeenCalledWith(proof.email, 'Reader@example.com', expect.objectContaining({ lang: 'zh' }))
  })

  test.each(['google', 'apple'] as const)('uses the initiating page language for verified %s identity creation', async provider => {
    const { service, ctx, request, loginIdentities } = fixture()
    const login = vi.spyOn(SlaxAuth.prototype, 'login').mockResolvedValue({ email: proof.email, sub: 'provider-sub', picture: '' } as never)
    try {
      await service.userLogin(ctx, request({ type: provider, code: 'oauth-code' }, { 'X-CLIENT-LOCALE': 'zh', 'Accept-Language': 'en-US,en;q=0.9' }))
      expect(loginIdentities.signInWithProvider).toHaveBeenCalledWith(provider, 'provider-sub', expect.objectContaining({ lang: 'zh' }))
    } finally {
      login.mockRestore()
    }
  })
})
