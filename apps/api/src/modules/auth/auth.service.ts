import type {
  ChangePasswordInput,
  LoginInput,
  PreferencesInput,
  SessionUser,
  TwoFactorEnableInput,
  TwoFactorSetup,
  TwoFactorVerifyInput,
} from '@ams/shared';
import { Injectable } from '@nestjs/common';
import { AppException } from '../../common/app-exception.js';
import { DatabaseService, type Tx } from '../../database/database.service.js';
import { AuditService, type Actor } from '../audit/audit.service.js';
import { PasswordService } from './password.service.js';
import { SessionUserService } from './session-user.service.js';
import { TokenService, type ChallengeClaims, type SessionTokens } from './token.service.js';
import { TwoFactorService } from './two-factor.service.js';

const MAX_FAILED_LOGINS = 5;
const LOCK_MS = 15 * 60_000;

export interface StartedSession {
  tokens: SessionTokens;
  user: SessionUser;
}

export type PasswordStepResult =
  | ({ status: 'AUTHENTICATED' } & StartedSession)
  | { status: 'TWO_FACTOR_REQUIRED' | 'TWO_FACTOR_SETUP_REQUIRED'; challengeToken: string };

@Injectable()
export class AuthService {
  constructor(
    private readonly db: DatabaseService,
    private readonly passwords: PasswordService,
    private readonly tokens: TokenService,
    private readonly twoFactor: TwoFactorService,
    private readonly sessionUsers: SessionUserService,
    private readonly audit: AuditService,
  ) {}

  async login(input: LoginInput, ipAddress?: string): Promise<PasswordStepResult> {
    const company = await this.db.findCompanyByCode(input.companyCode);
    const user =
      company?.isActive &&
      (await this.db.forCompany(company.id, (tx) =>
        tx.user.findFirst({
          where: {
            companyId: company.id,
            isActive: true,
            OR: [{ email: input.identifier }, { phone: input.identifier }],
          },
          include: { role: { select: { requiresTwoFactor: true } } },
        }),
      ));

    if (!user) {
      await this.passwords.verify(input.password, undefined);
      throw new AppException('INVALID_CREDENTIALS');
    }
    this.assertNotLocked(user);
    if (!(await this.passwords.verify(input.password, user.passwordHash))) {
      await this.countFailure(user, ipAddress);
      throw new AppException('INVALID_CREDENTIALS');
    }

    const claims = { companyId: user.companyId, userId: user.id, persistent: input.rememberMe };
    if (user.twoFactorEnabledAt || user.role.requiresTwoFactor) {
      return {
        status: user.twoFactorEnabledAt ? 'TWO_FACTOR_REQUIRED' : 'TWO_FACTOR_SETUP_REQUIRED',
        challengeToken: await this.tokens.signChallenge(claims),
      };
    }
    const session = await this.db.forCompany(user.companyId, (tx) =>
      this.startSession(tx, claims, ipAddress),
    );
    return { status: 'AUTHENTICATED', ...session };
  }

  async setupTwoFactor(challengeToken: string): Promise<TwoFactorSetup> {
    const claims = await this.readChallenge(challengeToken);
    return this.db.forCompany(claims.companyId, async (tx) => {
      const user = await this.findChallengedUser(tx, claims);
      // Otherwise a stolen password alone could replace the existing 2-step login.
      if (user.twoFactorEnabledAt) throw new AppException('FORBIDDEN');
      const label = `${user.company.code}:${user.email ?? user.phone}`;
      return this.twoFactor.createSecret(tx, user, label);
    });
  }

  async enableTwoFactor(
    input: TwoFactorEnableInput,
    ipAddress?: string,
  ): Promise<StartedSession & { recoveryCodes: string[] }> {
    const claims = await this.readChallenge(input.challengeToken);
    const result = await this.db.forCompany(claims.companyId, async (tx) => {
      const user = await this.findChallengedUser(tx, claims);
      if (user.twoFactorEnabledAt || !user.twoFactorSecret) throw new AppException('FORBIDDEN');
      if (!(await this.twoFactor.useAppCode(tx, user, user.twoFactorSecret, input.code))) {
        return { failedUser: user };
      }
      const recoveryCodes = await this.twoFactor.enable(tx, user);
      await this.audit.record(tx, {
        companyId: user.companyId,
        userId: user.id,
        action: 'TWO_FACTOR_ENABLED',
        entity: 'user',
        entityId: user.id,
        ipAddress,
      });
      return { recoveryCodes, ...(await this.startSession(tx, claims, ipAddress)) };
    });
    return this.unwrapCodeResult<StartedSession & { recoveryCodes: string[] }>(result, ipAddress);
  }

  async verifyTwoFactor(input: TwoFactorVerifyInput, ipAddress?: string): Promise<StartedSession> {
    const claims = await this.readChallenge(input.challengeToken);
    const result = await this.db.forCompany(claims.companyId, async (tx) => {
      const user = await this.findChallengedUser(tx, claims);
      if (!user.twoFactorEnabledAt || !user.twoFactorSecret) throw new AppException('FORBIDDEN');
      const accepted = /^\d{6}$/.test(input.code)
        ? await this.twoFactor.useAppCode(tx, user, user.twoFactorSecret, input.code)
        : await this.twoFactor.useRecoveryCode(tx, user, input.code);
      return accepted ? this.startSession(tx, claims, ipAddress) : { failedUser: user };
    });
    return this.unwrapCodeResult<StartedSession>(result, ipAddress);
  }

  async updatePreferences(user: SessionUser, input: PreferencesInput): Promise<void> {
    await this.db.forCompany(user.company.id, (tx) =>
      tx.user.update({ where: { id: user.id, companyId: user.company.id }, data: input }),
    );
  }

  /** Signs out every other device and gives this one a new session. */
  async changePassword(actor: Actor, input: ChangePasswordInput): Promise<SessionTokens> {
    const where = { id: actor.user.id, companyId: actor.companyId };
    const claims = { companyId: actor.companyId, userId: actor.user.id };
    const { passwordHash } = await this.db.forCompany(actor.companyId, (tx) =>
      tx.user.findFirstOrThrow({ where, select: { passwordHash: true } }),
    );
    if (!(await this.passwords.verify(input.currentPassword, passwordHash))) {
      throw new AppException('WRONG_PASSWORD');
    }
    const newHash = await this.passwords.hash(input.newPassword);
    return this.db.forCompany(actor.companyId, async (tx) => {
      await tx.user.update({ where, data: { passwordHash: newHash, mustChangePassword: false } });
      await this.tokens.endAllSessions(tx, claims);
      await this.audit.recordChange(tx, actor, {
        action: 'PASSWORD_CHANGED',
        entity: 'user',
        entityId: actor.user.id,
      });
      return this.tokens.startSession(tx, claims, false);
    });
  }

  private async startSession(
    tx: Tx,
    { persistent, ...claims }: ChallengeClaims,
    ipAddress?: string,
  ): Promise<StartedSession> {
    await tx.user.update({
      where: { id: claims.userId, companyId: claims.companyId },
      data: { failedLoginCount: 0, lockedUntil: null, lastLoginAt: new Date() },
    });
    await this.audit.record(tx, {
      ...claims,
      action: 'LOGIN',
      entity: 'user',
      entityId: claims.userId,
      ipAddress,
    });
    const user = await this.sessionUsers.findInTx(tx, claims.companyId, claims.userId);
    if (!user) throw new AppException('UNAUTHENTICATED');
    return { user, tokens: await this.tokens.startSession(tx, claims, persistent) };
  }

  private async readChallenge(token: string): Promise<ChallengeClaims> {
    const claims = await this.tokens.verifyChallenge(token);
    if (!claims) throw new AppException('CHALLENGE_EXPIRED');
    return claims;
  }

  private async findChallengedUser(tx: Tx, { companyId, userId }: ChallengeClaims) {
    const user = await tx.user.findFirst({
      where: { id: userId, companyId, isActive: true, company: { isActive: true } },
      include: { company: { select: { code: true } } },
    });
    if (!user) throw new AppException('CHALLENGE_EXPIRED');
    this.assertNotLocked(user);
    return user;
  }

  private assertNotLocked({ lockedUntil }: { lockedUntil: Date | null }) {
    if (lockedUntil && lockedUntil > new Date()) throw new AppException('ACCOUNT_LOCKED');
  }

  /** Throws outside the transaction, because throwing inside would roll the failure count back. */
  private async unwrapCodeResult<T extends object>(
    result: T | { failedUser: { id: string; companyId: string } },
    ipAddress?: string,
  ): Promise<T> {
    if (!('failedUser' in result)) return result;
    await this.countFailure(result.failedUser, ipAddress);
    throw new AppException('INVALID_TWO_FACTOR_CODE');
  }

  /** Wrong passwords and wrong 2-step codes share one counter. */
  private async countFailure(user: { id: string; companyId: string }, ipAddress?: string) {
    await this.db.forCompany(user.companyId, async (tx) => {
      const where = { id: user.id, companyId: user.companyId };
      const { failedLoginCount } = await tx.user.update({
        where,
        data: { failedLoginCount: { increment: 1 } },
      });
      if (failedLoginCount < MAX_FAILED_LOGINS) return;

      await tx.user.update({
        where,
        data: { failedLoginCount: 0, lockedUntil: new Date(Date.now() + LOCK_MS) },
      });
      await this.audit.record(tx, {
        companyId: user.companyId,
        userId: null,
        action: 'ACCOUNT_LOCKED',
        entity: 'user',
        entityId: user.id,
        ipAddress,
      });
    });
  }
}
