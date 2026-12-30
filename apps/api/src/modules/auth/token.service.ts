import { randomBytes, randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { jwtVerify, SignJWT, type JWTPayload } from 'jose';
import { CryptoService } from '../../common/crypto.service.js';
import { env } from '../../config/env.js';
import { DatabaseService, type Tx } from '../../database/database.service.js';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

export const ACCESS_TOKEN_MS = 15 * MINUTE;
const CHALLENGE_MS = 10 * MINUTE;
const SESSION_MS = 12 * 60 * MINUTE;
const PERSISTENT_SESSION_MS = 30 * DAY;
/** Two browser tabs may refresh with the same token at the same moment. That is not theft. */
const REUSE_GRACE_MS = 30_000;

type Audience = 'access' | 'two-factor';

export interface TokenClaims {
  companyId: string;
  userId: string;
}
export interface ChallengeClaims extends TokenClaims {
  persistent: boolean;
}
export interface SessionTokens extends TokenClaims {
  accessToken: string;
  refreshToken: string;
  /** Null: the cookie disappears when the browser closes. */
  refreshMaxAgeMs: number | null;
}

interface AccessClaims extends TokenClaims {
  /** One sign-in on one device. Null in a token from before this was added. */
  sessionId: string | null;
}

@Injectable()
export class TokenService {
  private readonly secret = new TextEncoder().encode(env.JWT_SECRET);

  constructor(
    private readonly db: DatabaseService,
    private readonly crypto: CryptoService,
  ) {}

  async verifyAccessToken(token: string): Promise<AccessClaims | null> {
    const verified = await this.verify(token, 'access');
    if (!verified) return null;
    const { sid } = verified.payload;
    return { ...verified.claims, sessionId: typeof sid === 'string' ? sid : null };
  }

  /** Proves the password step is done while the 2-step code is still missing. */
  signChallenge({ persistent, ...claims }: ChallengeClaims): Promise<string> {
    return this.sign(claims, 'two-factor', CHALLENGE_MS, { persistent });
  }

  async verifyChallenge(token: string): Promise<ChallengeClaims | null> {
    const verified = await this.verify(token, 'two-factor');
    return verified && { ...verified.claims, persistent: verified.payload.persistent === true };
  }

  async startSession(tx: Tx, claims: TokenClaims, persistent: boolean): Promise<SessionTokens> {
    return this.issue(tx, claims, persistent, randomUUID());
  }

  /** Swaps a refresh token for a new pair. Null means the user must sign in again. */
  async rotate(refreshToken: string): Promise<SessionTokens | null> {
    const companyId = this.companyIdOf(refreshToken);
    if (!companyId) return null;

    return this.db.forCompany(companyId, async (tx) => {
      const current = await tx.refreshToken.findFirst({
        where: { companyId, tokenHash: this.crypto.sha256(refreshToken) },
      });
      const now = new Date();
      if (!current || current.revokedAt || current.expiresAt <= now) return null;

      if (current.rotatedAt && now.getTime() - current.rotatedAt.getTime() > REUSE_GRACE_MS) {
        // An old token came back: somebody copied it. End this sign-in everywhere.
        await this.revokeFamily(tx, companyId, current.familyId);
        return null;
      }
      if (!current.rotatedAt) {
        await tx.refreshToken.update({ where: { id: current.id }, data: { rotatedAt: now } });
      }
      return this.issue(
        tx,
        { companyId, userId: current.userId },
        current.persistent,
        current.familyId,
      );
    });
  }

  async endSession(refreshToken: string): Promise<void> {
    const companyId = this.companyIdOf(refreshToken);
    if (!companyId) return;
    await this.db.forCompany(companyId, async (tx) => {
      const current = await tx.refreshToken.findFirst({
        where: { companyId, tokenHash: this.crypto.sha256(refreshToken) },
      });
      if (current) await this.revokeFamily(tx, companyId, current.familyId);
    });
  }

  /** After a password reset or when a user is switched off. */
  async endAllSessions(tx: Tx, { companyId, userId }: TokenClaims): Promise<void> {
    await tx.refreshToken.updateMany({
      where: { companyId, userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  private async issue(
    tx: Tx,
    claims: TokenClaims,
    persistent: boolean,
    familyId: string,
  ): Promise<SessionTokens> {
    const lifetime = persistent ? PERSISTENT_SESSION_MS : SESSION_MS;
    // The company id is not secret. It tells which company to open before the token is looked up.
    const refreshToken = `${claims.companyId}.${randomBytes(32).toString('base64url')}`;
    await tx.refreshToken.create({
      data: {
        companyId: claims.companyId,
        userId: claims.userId,
        familyId,
        persistent,
        tokenHash: this.crypto.sha256(refreshToken),
        expiresAt: new Date(Date.now() + lifetime),
      },
    });
    return {
      companyId: claims.companyId,
      userId: claims.userId,
      accessToken: await this.sign(claims, 'access', ACCESS_TOKEN_MS, { sid: familyId }),
      refreshToken,
      refreshMaxAgeMs: persistent ? lifetime : null,
    };
  }

  private async revokeFamily(tx: Tx, companyId: string, familyId: string) {
    await tx.refreshToken.updateMany({
      where: { companyId, familyId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  private companyIdOf(refreshToken: string): string | null {
    const [companyId] = refreshToken.split('.');
    return companyId && /^[0-9a-f-]{36}$/.test(companyId) ? companyId : null;
  }

  private sign(claims: TokenClaims, audience: Audience, lifetimeMs: number, extra = {}) {
    return new SignJWT({ cid: claims.companyId, ...extra })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(claims.userId)
      .setAudience(audience)
      .setIssuedAt()
      .setExpirationTime(new Date(Date.now() + lifetimeMs))
      .sign(this.secret);
  }

  private async verify(
    token: string,
    audience: Audience,
  ): Promise<{ claims: TokenClaims; payload: JWTPayload } | null> {
    try {
      const { payload } = await jwtVerify(token, this.secret, { algorithms: ['HS256'], audience });
      if (!payload.sub || typeof payload.cid !== 'string') return null;
      return { claims: { userId: payload.sub, companyId: payload.cid }, payload };
    } catch {
      return null;
    }
  }
}
