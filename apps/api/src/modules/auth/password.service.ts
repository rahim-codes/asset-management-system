import { randomInt } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { hash, verify } from '@node-rs/argon2';

// OWASP recommendation for Argon2id (the library's default algorithm).
const OPTIONS = { memoryCost: 19_456, timeCost: 2, parallelism: 1 };

@Injectable()
export class PasswordService {
  private readonly dummyHash = hash('no user has this password', OPTIONS);

  /** Easy to read out on the phone: no 0, O, 1, l or I. */
  createTemporary(): string {
    const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
    const group = () =>
      Array.from({ length: 4 }, () => alphabet[randomInt(alphabet.length)]).join('');
    return `${group()}-${group()}-${group()}`;
  }

  hash(password: string): Promise<string> {
    return hash(password, OPTIONS);
  }

  /** Takes the same time without a hash, so response time does not reveal which users exist. */
  async verify(password: string, passwordHash: string | undefined): Promise<boolean> {
    const matches = await verify(passwordHash ?? (await this.dummyHash), password);
    return passwordHash !== undefined && matches;
  }
}
