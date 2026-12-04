import { generateAuthenticationOptions, generateRegistrationOptions } from '@simplewebauthn/server'
import type {
  PasskeyAuthenticationChallenge,
  PasskeyChallengeRequest,
  PasskeyInfo,
  PasskeyDeleteResponse,
  PasskeyLoginChallengeRequest,
  PasskeyLoginProof,
  PasskeyRegistrationChallenge,
  PasskeyRegistrationInput
} from '@slax-reader/contracts/passkey'
import { PasskeyCredentialUnknownError, PasskeyVerificationError, UnauthorizedError } from '@/const/err'
import { PASSKEY_CONFIG } from '@/const/passkey'
import { inject, injectable } from '@/decorators/di'
import { PasskeyRepo, type PasskeyAccount, type PasskeyLoginMetadata, type PasskeyTransaction } from '@/infra/repository/dbPasskey'
import { PasskeyChallengeRepo } from '@/infra/repository/redisPasskeyChallenge'
import { passkeyConfiguration, passkeyUserHandle, verifyPasskeyAuthentication, verifyPasskeyRegistration } from '@/utils/passkey'

function activeAccount(account: PasskeyAccount | null): PasskeyAccount {
  if (!account || account.deleted_at) throw PasskeyVerificationError()
  return account
}

async function verifiedMailbox(tx: PasskeyTransaction) {
  const mailbox = await tx.findMailbox()
  if (!mailbox) throw PasskeyVerificationError()
  return mailbox
}

@injectable()
export class PasskeyService {
  constructor(
    @inject(PasskeyRepo) private credentials: PasskeyRepo,
    @inject(PasskeyChallengeRepo) private challenges: PasskeyChallengeRepo
  ) {}

  async challenge(env: Env, input: { purpose: 'register' }, userId: number): Promise<PasskeyRegistrationChallenge>
  async challenge(env: Env, input: PasskeyLoginChallengeRequest): Promise<PasskeyAuthenticationChallenge>
  async challenge(env: Env, input: PasskeyChallengeRequest, userId?: number): Promise<PasskeyRegistrationChallenge | PasskeyAuthenticationChallenge> {
    const { rpId } = passkeyConfiguration(env)
    if (input.purpose === 'login') {
      const options = await generateAuthenticationOptions({
        rpID: rpId,
        allowCredentials: [],
        userVerification: 'required',
        timeout: PASSKEY_CONFIG.CHALLENGE_SECONDS * 1000
      })
      const requestId = crypto.randomUUID()
      await this.challenges.save(
        env.RUN_TYPE,
        requestId,
        {
          purpose: 'login',
          rpId,
          challenge: options.challenge,
          ...(input.mode === 'discoverable' ? { mode: input.mode } : { emailKey: input.email.trim().toLowerCase() })
        },
        PASSKEY_CONFIG.CHALLENGE_SECONDS
      )
      return { purpose: 'login', request_id: requestId, options }
    }
    if (!userId) throw UnauthorizedError()
    return this.credentials.withAccount(userId, async tx => {
      const account = activeAccount(tx.account)
      const mailbox = await verifiedMailbox(tx)
      const credentials = await tx.listCredentials(rpId)
      const requestId = crypto.randomUUID()
      const descriptors = credentials.map(item => ({ id: item.credential_id, transports: item.transports }))
      const options = await generateRegistrationOptions({
        rpID: rpId,
        rpName: PASSKEY_CONFIG.RP_NAME,
        userID: new TextEncoder().encode(account.uuid),
        userName: mailbox.user_name,
        userDisplayName: mailbox.user_name,
        timeout: PASSKEY_CONFIG.CHALLENGE_SECONDS * 1000,
        attestationType: 'none',
        excludeCredentials: descriptors,
        authenticatorSelection: { residentKey: 'required', userVerification: 'required' }
      })
      await this.challenges.save(
        env.RUN_TYPE,
        requestId,
        { purpose: 'register', userId: account.id, emailKey: mailbox.platform_id, rpId, challenge: options.challenge },
        PASSKEY_CONFIG.CHALLENGE_SECONDS
      )
      return { purpose: 'register', request_id: requestId, options }
    })
  }

  async linkCredential(env: Env, userId: number, input: PasskeyRegistrationInput): Promise<{ linked: true }> {
    const challenge = await this.challenges.consume(env.RUN_TYPE, input.request_id)
    const { rpId, origins } = passkeyConfiguration(env)
    if (!challenge || challenge.purpose !== 'register' || challenge.userId !== userId || challenge.rpId !== rpId) throw PasskeyVerificationError()
    const credential = await verifyPasskeyRegistration(input.credential, challenge.challenge, rpId, origins)
    return this.credentials.withAccount(userId, async tx => {
      const account = activeAccount(tx.account)
      const mailbox = await verifiedMailbox(tx)
      if (mailbox.platform_id !== challenge.emailKey) throw PasskeyVerificationError()
      if (!(await tx.createCredential({ ...credential, user_id: userId, rp_id: rpId, name: input.name }))) throw PasskeyVerificationError()
      await tx.saveSummary(account.uuid)
      return { linked: true }
    })
  }

  async authenticate(env: Env, input: PasskeyLoginProof, profile: PasskeyLoginMetadata = { last_login_at: new Date() }): Promise<PasskeyAccount> {
    const challenge = await this.challenges.consume(env.RUN_TYPE, input.request_id)
    const { rpId, origins } = passkeyConfiguration(env)
    if (!challenge || challenge.purpose !== 'login' || challenge.rpId !== rpId || challenge.mode !== input.mode) throw PasskeyVerificationError()

    const emailKey = input.mode === 'discoverable' ? undefined : input.email.trim().toLowerCase()
    if (challenge.mode !== 'discoverable' && challenge.emailKey !== emailKey) throw PasskeyVerificationError()
    const ownerId = await this.credentials.findCredentialOwner(input.credential.id, rpId)
    if (ownerId === null) throw PasskeyCredentialUnknownError()

    if (emailKey !== undefined) {
      const owners = await this.credentials.findLoginAccounts(emailKey)
      if (owners.length !== 1 || activeAccount(owners[0]).id !== ownerId) throw PasskeyVerificationError()
    }

    return this.credentials.withAccount(ownerId, async tx => {
      const account = activeAccount(tx.account)
      const mailbox = await verifiedMailbox(tx)
      if (emailKey !== undefined && mailbox.platform_id !== emailKey) throw PasskeyVerificationError()
      const credential = await tx.findCredential(input.credential.id, rpId)
      if (!credential) throw PasskeyVerificationError()
      if (input.mode === 'discoverable' && !input.credential.response.userHandle) throw PasskeyVerificationError()
      const counter = await verifyPasskeyAuthentication(input.credential, challenge.challenge, rpId, origins, credential, account.uuid)
      await tx.updateCredential(credential.id, counter)
      await tx.recordLogin(profile)
      return account
    })
  }

  list(env: Env, userId: number): Promise<PasskeyInfo[]> {
    const { rpId } = passkeyConfiguration(env)
    return this.credentials.withAccount(userId, async tx => {
      activeAccount(tx.account)
      return (await tx.listCredentials(rpId)).map(item => ({
        id: item.id,
        name: item.name,
        created_at: item.created_at.toISOString(),
        last_used_at: item.last_used_at?.toISOString() ?? null
      }))
    })
  }

  remove(env: Env, userId: number, id: number): Promise<PasskeyDeleteResponse> {
    const { rpId } = passkeyConfiguration(env)
    return this.credentials.withAccount(userId, async tx => {
      const account = activeAccount(tx.account)
      if (!(await tx.deleteCredential(id, rpId))) throw PasskeyVerificationError()
      const remaining = await tx.listCredentials(rpId)
      if (!(await tx.countCredentials())) await tx.deleteSummary()
      return { deleted: true, credential_state: { rp_id: rpId, user_handle: passkeyUserHandle(account.uuid), credential_ids: remaining.map(item => item.credential_id) } }
    })
  }
}
