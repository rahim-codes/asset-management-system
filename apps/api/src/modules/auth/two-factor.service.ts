import { randomInt } from 'node:crypto';
import type { TwoFactorSetup } from '@ams/shared';
import { Injectable } from '@nestjs/common';
import { Secret, TOTP } from 'otpauth';
import { CryptoService } from '../../common/crypto.service.js';
import type { Tx } from '../../database/database.service.js';

const ISSUER = 'Asset Manager';
const PERIOD_SECONDS = 30;
const RECOVERY_CODE_COUNT = 10;
// Without 0, 1, I and O, which are easy to misread on paper.
const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

interface UserRef {
  id: string;
  companyId: string;
}

@Injectable()
export class TwoFactorService {
  constructor(private readonly crypto: CryptoService) {}

  /** Saves a new secret that stays inactive until the user proves the app works with enable(). */
  async createSecret(tx: Tx, user: UserRef, label: string): Promise<TwoFactorSetup> {
    const secret = new Secret({ size: 20 });
    await tx.user.update({
      where: { id: user.id, companyId: user.companyId },
      data: {
        twoFactorSecret: this.crypto.encrypt(secret.base32, user.id),
        twoFactorLastStep: null,
      },
    });
    return { secret: secret.base32, otpauthUrl: this.totp(secret, label).toString() };
  }

  /** Checks the 6 digit code and marks it as used. */
  async useAppCode(tx: Tx, user: UserRef, encryptedSecret: string, code: string): Promise<boolean> {
    const secret = Secret.fromBase32(this.crypto.decrypt(encryptedSecret, user.id));
    const now = Date.now();
    // One step either side allows for a phone clock that is a little wrong.
    const delta = this.totp(secret).validate({ token: code, timestamp: now, window: 1 });
    if (delta === null) return false;

    const step = Math.floor(now / 1000 / PERIOD_SECONDS) + delta;
    const { count } = await tx.user.updateMany({
      where: {
        id: user.id,
        companyId: user.companyId,
        OR: [{ twoFactorLastStep: null }, { twoFactorLastStep: { lt: step } }],
      },
      data: { twoFactorLastStep: step },
    });
    return count === 1;
  }

  async useRecoveryCode(tx: Tx, user: UserRef, code: string): Promise<boolean> {
    const { count } = await tx.recoveryCode.updateMany({
      where: {
        companyId: user.companyId,
        userId: user.id,
        codeHash: this.hashRecoveryCode(code),
        usedAt: null,
      },
      data: { usedAt: new Date() },
    });
    return count === 1;
  }

  async enable(tx: Tx, user: UserRef): Promise<string[]> {
    const codes = Array.from({ length: RECOVERY_CODE_COUNT }, () => this.newRecoveryCode());
    await tx.recoveryCode.deleteMany({ where: { companyId: user.companyId, userId: user.id } });
    await tx.recoveryCode.createMany({
      data: codes.map((code) => ({
        companyId: user.companyId,
        userId: user.id,
        codeHash: this.hashRecoveryCode(code),
      })),
    });
    await tx.user.update({
      where: { id: user.id, companyId: user.companyId },
      data: { twoFactorEnabledAt: new Date() },
    });
    return codes;
  }

  private totp(secret: Secret, label = '') {
    return new TOTP({ issuer: ISSUER, label, secret, period: PERIOD_SECONDS, digits: 6 });
  }

  private newRecoveryCode(): string {
    const part = () =>
      Array.from({ length: 5 }, () => RECOVERY_ALPHABET[randomInt(RECOVERY_ALPHABET.length)]).join(
        '',
      );
    return `${part()}-${part()}`;
  }

  // 50 random bits plus the login lock make a fast hash safe here.
  private hashRecoveryCode(code: string): string {
    return this.crypto.sha256(code.replace('-', ''));
  }
}
