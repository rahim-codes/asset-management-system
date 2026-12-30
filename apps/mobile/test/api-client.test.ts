import type * as ApiClient from '@/lib/api-client';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const disk = new Map<string, string>();
vi.mock('@/lib/config', () => ({ API_URL: 'http://api.test' }));
vi.mock('@/lib/storage', () => ({
  storage: {
    get: async (key: string) => disk.get(key) ?? null,
    set: async (key: string, value: string) => void disk.set(key, value),
    remove: async (key: string) => void disk.delete(key),
  },
}));

/** A small server: one access token is valid at a time, and each refresh token works once. */
let round: number;
let isOffline: boolean;
let calls: string[];
const session = () => ({ 'x-ams-access-token': `a${round}`, 'x-ams-refresh-token': `r${round}` });
const refuse = (code: string) => Response.json({ code, message: code }, { status: 401 });

const server = vi.fn(async (url: string, init: RequestInit) => {
  if (isOffline) throw new TypeError('Network request failed');
  const headers = init.headers as Record<string, string>;
  const path = url.replace('http://api.test/api', '');
  calls.push(path);
  if (path === '/auth/login') return Response.json({}, { headers: session() });
  if (path === '/auth/wrong') return refuse('INVALID_CREDENTIALS');
  if (path === '/auth/logout') return new Response(null, { status: 204 });
  if (path === '/auth/refresh') {
    if (headers['x-ams-refresh-token'] !== `r${round}`) return refuse('UNAUTHENTICATED');
    round++;
    return new Response(null, { status: 204, headers: session() });
  }
  return headers.Authorization === `Bearer a${round}`
    ? Response.json({ ok: true })
    : refuse('UNAUTHENTICATED');
});
vi.stubGlobal('fetch', server);

/** A fresh start of the app. What the phone saved is still there. */
async function startApp(): Promise<typeof ApiClient> {
  vi.resetModules();
  return import('@/lib/api-client');
}
const savedTokens = () => disk.get('ams.tokens');
const expireAccess = () => {
  const saved = JSON.parse(savedTokens()!) as object;
  disk.set('ams.tokens', JSON.stringify({ ...saved, access: 'old' }));
};

beforeEach(() => {
  disk.clear();
  round = 1;
  isOffline = false;
  calls = [];
});

describe('session of the mobile app', () => {
  it('is still signed in after the app was closed', async () => {
    await (await startApp()).api('/auth/login', { method: 'POST', body: {} });
    const { api } = await startApp();
    expect(await api('/assets')).toEqual({ ok: true });
    expect(calls).not.toContain('/auth/refresh');
  });

  it('refreshes only once when many calls fail together', async () => {
    await (await startApp()).api('/auth/login', { method: 'POST', body: {} });
    expireAccess();
    const { api } = await startApp();
    const answers = await Promise.all(['/assets', '/tickets', '/stock'].map((path) => api(path)));
    expect(answers).toEqual([{ ok: true }, { ok: true }, { ok: true }]);
    expect(calls.filter((path) => path === '/auth/refresh')).toHaveLength(1);
    expect(savedTokens()).toContain('r2');
  });

  it('stays signed in without internet, and signs out only when the server refuses', async () => {
    await (await startApp()).api('/auth/login', { method: 'POST', body: {} });
    expireAccess();
    const { api, listenForSessionEnd } = await startApp();
    const ended = vi.fn();
    listenForSessionEnd(ended);

    isOffline = true;
    await expect(api('/assets')).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
    expect(savedTokens()).toBeDefined();
    expect(ended).not.toHaveBeenCalled();

    isOffline = false;
    round = 9;
    await expect(api('/assets')).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
    expect(savedTokens()).toBeUndefined();
    expect(ended).toHaveBeenCalledOnce();
  });

  it('does not refresh after a wrong password', async () => {
    const { api } = await startApp();
    await expect(api('/auth/wrong', { method: 'POST' })).rejects.toMatchObject({
      code: 'INVALID_CREDENTIALS',
    });
    expect(calls).toEqual(['/auth/wrong']);
  });

  it('forgets the user on this phone even when signing out without internet', async () => {
    const { api, endSession } = await startApp();
    await api('/auth/login', { method: 'POST', body: {} });
    isOffline = true;
    await endSession();
    expect(savedTokens()).toBeUndefined();
  });
});
