import { storage } from './storage';

export interface Tokens {
  access: string;
  refresh: string;
}

const KEY = 'ams.tokens';
/** Undefined until the phone's storage has been read once. */
let current: Tokens | null | undefined;

export async function readTokens(): Promise<Tokens | null> {
  if (current === undefined) {
    // Unreadable storage, for example after a restored phone backup, means: sign in again.
    const saved = await storage.get(KEY).catch(() => null);
    current ??= saved ? (JSON.parse(saved) as Tokens) : null;
  }
  return current;
}

export async function saveTokens(tokens: Tokens): Promise<void> {
  current = tokens;
  await storage.set(KEY, JSON.stringify(tokens));
}

export async function clearTokens(): Promise<void> {
  current = null;
  await storage.remove(KEY);
}
