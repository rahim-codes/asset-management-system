import type * as Outbox from '@/features/offline/outbox';
import type * as Shared from '@ams/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const files = new Map<string, string>();
vi.mock('@/lib/disk', () => ({
  disk: {
    read: async (name: string) => files.get(name) ?? null,
    write: async (name: string, text: string) => void files.set(name, text),
    keepCopy: async (uri: string, name: string) => void files.set(name, uri),
    uriOf: (name: string) => name,
    remove: async (name: string) => void files.delete(name),
  },
}));

interface Call {
  path: string;
  body: Record<string, unknown>;
}
let calls: Call[];
/** What the server answers. Throws to refuse. */
let answer: (path: string) => unknown;
vi.mock('@/lib/api-client', () => ({
  api: async (path: string, { body }: { body?: Record<string, unknown> } = {}) => {
    const result = answer(path);
    calls.push({ path, body: body ?? {} });
    return result;
  },
}));
vi.mock('@/lib/upload-file', () => ({ uploadFile: async () => new Blob(['photo']) }));

/** Loaded together with the app, so both know the same class. */
let shared: typeof Shared;
const fail = (code: Shared.ApiError['code']) => () => {
  throw new shared.ApiError({ code, message: code });
};
const works = (path: string) =>
  path.startsWith('/tickets/assets/') ? { id: 'asset-1' } : { id: 'id-1', ticketNo: 'TKT-1' };

const USER = 'user-1';
const ticket = {
  userId: USER,
  title: 'Printer',
  assetId: 'asset-1',
  assetCode: 'IT-1',
  input: { problemTypeId: 'problem-1', priority: 'NORMAL' as const, description: null },
  photoUri: null,
};
const report = (workDone: string) =>
  ({
    userId: USER,
    ticketId: 'id-1',
    title: 'Printer',
    input: { workDone },
    values: { workDone },
  }) as unknown as Parameters<typeof Outbox.outbox.saveReport>[0];

/** A fresh start of the app. What the phone saved is still there. */
async function openApp() {
  vi.resetModules();
  shared = await import('@ams/shared');
  const { outbox } = await import('@/features/offline/outbox');
  await outbox.load();
  return outbox;
}
const saved = () => JSON.parse(files.get('outbox.json') ?? '[]') as Outbox.WaitingItem[];

beforeEach(() => {
  files.clear();
  calls = [];
  answer = works;
});

describe('New tickets', () => {
  it('go to the server at once and leave nothing on the phone', async () => {
    const outbox = await openApp();
    expect(await outbox.raiseTicket({ ...ticket, photoUri: 'camera.jpg' })).toEqual({
      ticketNo: 'TKT-1',
      photoFailed: false,
    });
    expect(calls.map(({ path }) => path)).toEqual(['/tickets', '/tickets/id-1/photos']);
    expect(saved()).toEqual([]);
    expect([...files.keys()]).toEqual(['outbox.json']);
  });

  it('wait without internet, also when the app closes, and keep their key', async () => {
    answer = fail('NETWORK_ERROR');
    const outbox = await openApp();
    expect(await outbox.raiseTicket({ ...ticket, assetId: null })).toBeNull();
    const [{ key }] = saved() as [Outbox.WaitingItem];

    const later = await openApp();
    expect(await later.sendAll(USER)).toBe(0);
    answer = works;
    expect(await later.sendAll(USER)).toBe(1);
    expect(calls.map(({ path }) => path)).toEqual(['/tickets/assets/IT-1', '/tickets']);
    expect(calls[1]?.body).toMatchObject({ assetId: 'asset-1', clientKey: key });
    expect(saved()).toEqual([]);
  });

  it('are not sent twice when only the photo is missing', async () => {
    answer = (path) => (path.endsWith('/photos') ? fail('NETWORK_ERROR')() : works(path));
    const outbox = await openApp();
    expect(await outbox.raiseTicket({ ...ticket, photoUri: 'camera.jpg' })).toBeNull();
    calls = [];
    answer = works;
    expect(await outbox.sendAll(USER)).toBe(1);
    expect(calls.map(({ path }) => path)).toEqual(['/tickets/id-1/photos']);
  });

  it('stay in the form when the server refuses them at once', async () => {
    answer = fail('ASSET_IS_SCRAPPED');
    const outbox = await openApp();
    await expect(outbox.raiseTicket(ticket)).rejects.toMatchObject({ code: 'ASSET_IS_SCRAPPED' });
    expect(saved()).toEqual([]);
  });

  it('do not hold up the others when the server refuses them later', async () => {
    answer = fail('NETWORK_ERROR');
    const outbox = await openApp();
    await outbox.raiseTicket({ ...ticket, assetId: null, assetCode: 'WRONG' });
    await outbox.raiseTicket(ticket);
    answer = (path) => (path.endsWith('/WRONG') ? fail('NOT_FOUND')() : works(path));
    expect(await outbox.sendAll(USER)).toBe(1);
    const [left] = saved() as [Outbox.WaitingItem];
    expect(left).toMatchObject({ assetCode: 'WRONG', problem: 'NOT_FOUND' });

    calls = [];
    await outbox.sendAll(USER);
    expect(calls).toEqual([]);
    await outbox.discard(left.key);
    expect(saved()).toEqual([]);
  });

  it('do not keep the user waiting on a bad connection', async () => {
    const outbox = await openApp();
    vi.useFakeTimers();
    const slow = Promise.withResolvers<unknown>();
    answer = () => slow.promise;
    const result = outbox.raiseTicket(ticket);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(await result).toBeNull();
    expect(saved()).toHaveLength(1);
    slow.resolve(works('/tickets'));
    await vi.advanceTimersByTimeAsync(0);
    vi.useRealTimers();
    await outbox.sendAll(USER);
    expect(saved()).toEqual([]);
    expect(calls).toHaveLength(1);
  });
});

describe('Service reports', () => {
  it('keep only the newest one of a ticket', async () => {
    answer = fail('NETWORK_ERROR');
    const outbox = await openApp();
    expect(await outbox.saveReport(report('Opened it'))).toBe(false);
    expect(await outbox.saveReport(report('Fixed it'))).toBe(false);
    expect(outbox.reportOf(USER, 'id-1')).toEqual({ workDone: 'Fixed it' });
    answer = works;
    expect(await outbox.sendAll(USER)).toBe(1);
    expect(calls).toEqual([{ path: '/tickets/id-1/report', body: { workDone: 'Fixed it' } }]);
  });

  it('do not come back after a newer one was saved with internet', async () => {
    answer = fail('NETWORK_ERROR');
    const outbox = await openApp();
    await outbox.saveReport(report('Old'));
    answer = works;
    expect(await outbox.saveReport(report('New'))).toBe(true);
    expect(await outbox.sendAll(USER)).toBe(0);
    expect(calls.map(({ body }) => body.workDone)).toEqual(['New']);
  });
});

describe('Audit scans', () => {
  const scan = (code: string) => ({
    userId: USER,
    title: code,
    auditId: 'audit-1',
    auditNo: 'AU-1',
    input: { code, departmentId: null, locationId: null },
  });

  it('tell the time only when they waited, and go in the same order', async () => {
    const outbox = await openApp();
    expect(await outbox.scan(scan('A'))).toMatchObject({ id: 'id-1' });
    expect(calls[0]?.body).not.toHaveProperty('scannedAt');

    answer = fail('NETWORK_ERROR');
    expect(await outbox.scan(scan('B'))).toBeNull();
    expect(await outbox.scan(scan('C'))).toBeNull();
    const times = saved().map(({ createdAt }) => createdAt);
    calls = [];
    answer = works;
    expect(await outbox.sendAll(USER)).toBe(2);
    expect(calls.map(({ body }) => [body.code, body.scannedAt])).toEqual([
      ['B', times[0]],
      ['C', times[1]],
    ]);
  });

  it('tell at once that a code is wrong', async () => {
    answer = fail('NOT_FOUND');
    const outbox = await openApp();
    await expect(outbox.scan(scan('X'))).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(saved()).toEqual([]);
  });
});

it('Another user of the phone sends nothing of the first one', async () => {
  answer = fail('NETWORK_ERROR');
  const outbox = await openApp();
  await outbox.raiseTicket({ ...ticket, photoUri: 'camera.jpg' });
  answer = works;
  expect(await outbox.sendAll('user-2')).toBe(0);
  expect(saved()).toHaveLength(1);
  await outbox.forget(USER);
  expect(saved()).toEqual([]);
  expect([...files.keys()]).toEqual(['outbox.json']);
});
