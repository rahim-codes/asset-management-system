import {
  ApiError,
  type AuditItemRow,
  type AuditScanInput,
  type NewTicketInput,
  type ReportFormValues,
  type ServiceReportInput,
  type TicketAsset,
} from '@ams/shared';
import { uploadTicketPhoto } from '@/features/tickets/ticket-photo-upload';
import { api } from '@/lib/api-client';
import { disk } from '@/lib/disk';
import { newKey } from '@/lib/new-key';
import { savedValue } from '@/lib/saved-value';

interface Waiting {
  /** The API saves the same key once, also when it gets it twice. */
  key: string;
  userId: string;
  /** What the user knows it by, such as the asset. */
  title: string;
  createdAt: string;
  /** The API refused it. Trying again by itself would not help. */
  problem: ApiError['code'] | null;
}

export interface WaitingTicket extends Waiting {
  kind: 'ticket';
  /** Null when the asset was scanned without internet. It is looked up when sending. */
  assetId: string | null;
  assetCode: string;
  input: Omit<NewTicketInput, 'assetId' | 'clientKey'>;
  /** Name of the file on this phone. */
  photo: string | null;
  /** The ticket is there, only the photo still has to go. */
  sent: { id: string; ticketNo: string } | null;
}

export interface WaitingReport extends Waiting {
  kind: 'report';
  ticketId: string;
  input: ServiceReportInput;
  /** The same, as it is in the form. */
  values: ReportFormValues;
}

export interface WaitingScan extends Waiting {
  kind: 'scan';
  auditId: string;
  auditNo: string;
  input: Omit<AuditScanInput, 'scannedAt'>;
}

export type WaitingItem = WaitingTicket | WaitingReport | WaitingScan;

/** Nobody should stand waiting for a bad connection. The ticket is safe, so sending goes on alone. */
const PATIENCE_MS = 20_000;
/** Shorter, as the next machine waits. */
const SCAN_PATIENCE_MS = 5_000;

const store = savedValue<WaitingItem[]>('outbox.json', []);

const codeOf = (error: unknown): ApiError['code'] =>
  error instanceof ApiError ? error.code : 'INTERNAL_ERROR';
/** Nothing is wrong with what was sent. Later it can work. */
const isTemporary = (error: unknown) =>
  error instanceof ApiError &&
  [
    'NETWORK_ERROR',
    'UNAUTHENTICATED',
    'PASSWORD_CHANGE_REQUIRED',
    'TOO_MANY_REQUESTS',
    'INTERNAL_ERROR',
  ].includes(error.code);

let last: Promise<unknown> = Promise.resolve();
/** One at a time, so an older report never overtakes a newer one. */
function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const turn = last.then(work, work);
  last = turn.catch(() => undefined);
  return turn;
}

const change = (key: string, values: Partial<WaitingTicket> | Pick<Waiting, 'problem'>) =>
  store.save(
    store.read().map((item) => (item.key === key ? ({ ...item, ...values } as WaitingItem) : item)),
  );

async function drop(isDone: (item: WaitingItem) => boolean): Promise<void> {
  const done = store.read().filter(isDone);
  if (done.length === 0) return;
  await store.save(store.read().filter((item) => !done.includes(item)));
  for (const item of done) {
    if (item.kind === 'ticket' && item.photo) await disk.remove(item.photo);
  }
}

interface SentTicket {
  ticketNo: string;
  photoFailed: boolean;
}

async function sendTicket(item: WaitingTicket): Promise<SentTicket> {
  let { sent } = item;
  if (!sent) {
    const assetId =
      item.assetId ??
      (await api<TicketAsset>(`/tickets/assets/${encodeURIComponent(item.assetCode)}`)).id;
    sent = await api<{ id: string; ticketNo: string }>('/tickets', {
      method: 'POST',
      body: { ...item.input, assetId, clientKey: item.key },
    });
    await change(item.key, { sent });
  }
  let photoFailed = false;
  if (item.photo) {
    try {
      await uploadTicketPhoto(sent.id, 'PROBLEM', disk.uriOf(item.photo), item.key);
    } catch (error) {
      if (isTemporary(error)) throw error;
      // The ticket is safe. Its page asks for another photo.
      photoFailed = true;
    }
  }
  await drop(({ key }) => key === item.key);
  return { ticketNo: sent.ticketNo, photoFailed };
}

const putReport = (ticketId: string, body: ServiceReportInput) =>
  api(`/tickets/${ticketId}/report`, { method: 'PUT', body });

async function sendReport(item: WaitingReport): Promise<void> {
  await putReport(item.ticketId, item.input);
  await drop(({ key }) => key === item.key);
}

/** The time only goes along when it waited, so a wrong clock of the phone does no harm otherwise. */
async function sendScan(
  { key, auditId, input, createdAt }: WaitingScan,
  hasWaited: boolean,
): Promise<AuditItemRow> {
  const row = await api<AuditItemRow>(`/physical-audits/${auditId}/scan`, {
    method: 'POST',
    body: { ...input, ...(hasWaited && { scannedAt: createdAt }) },
  });
  await drop((item) => item.key === key);
  return row;
}

function sendLater(item: WaitingItem): Promise<unknown> {
  if (item.kind === 'ticket') return sendTicket(item);
  return item.kind === 'report' ? sendReport(item) : sendScan(item, true);
}

/**
 * On the phone first and then to the server, so nothing gets lost in between. Null: it waits for
 * the internet. What the API refuses throws, so the user can correct it at once.
 */
async function keepAndSend<Item extends WaitingItem, Result>(
  item: Item,
  send: (item: Item) => Promise<Result>,
  patienceMs: number,
): Promise<Result | null> {
  const { key } = item;
  await store.save([...store.read(), item]);
  let isLeft = false;
  const sending = inTurn(async () => {
    // The timer may have sent it already, while this one waited for its turn.
    const current = store.read().find((row) => row.key === key) as Item | undefined;
    try {
      return current ? await send(current) : null;
    } catch (error) {
      if (isTemporary(error)) return null;
      if (isLeft) {
        await change(key, { problem: codeOf(error) });
        return null;
      }
      await drop((row) => row.key === key);
      throw error;
    }
  });
  let timer: ReturnType<typeof setTimeout> | undefined;
  const patience = new Promise<null>((resolve) => {
    timer = setTimeout(() => {
      isLeft = true;
      resolve(null);
    }, patienceMs);
  });
  return Promise.race([sending, patience]).finally(() => clearTimeout(timer));
}

const newItem = () => ({ key: newKey(), createdAt: new Date().toISOString(), problem: null });

export interface NewTicket extends Pick<
  WaitingTicket,
  'userId' | 'title' | 'assetId' | 'assetCode' | 'input'
> {
  /** Where the camera saved it. */
  photoUri: string | null;
}

export const outbox = {
  load: store.load,
  useItems: store.use,

  async raiseTicket({ photoUri, ...ticket }: NewTicket): Promise<SentTicket | null> {
    const item = newItem();
    const photo = photoUri && `photo-${item.key}.jpg`;
    if (photoUri && photo) await disk.keepCopy(photoUri, photo);
    return keepAndSend<WaitingTicket, SentTicket>(
      { ...ticket, ...item, kind: 'ticket', photo, sent: null },
      sendTicket,
      PATIENCE_MS,
    );
  },

  scan: (scan: Pick<WaitingScan, 'userId' | 'title' | 'auditId' | 'auditNo' | 'input'>) =>
    keepAndSend<WaitingScan, AuditItemRow>(
      { ...scan, ...newItem(), kind: 'scan' },
      (item) => sendScan(item, false),
      SCAN_PATIENCE_MS,
    ),

  /** The report of this user that is not on the server yet. */
  reportOf: (userId: string, ticketId: string): ReportFormValues | undefined =>
    store
      .read()
      .find(
        (item): item is WaitingReport =>
          item.kind === 'report' && item.ticketId === ticketId && item.userId === userId,
      )?.values,

  /** False: it waits for the internet. Only the newest report of a ticket is kept. */
  saveReport(report: Pick<WaitingReport, 'userId' | 'title' | 'ticketId' | 'input' | 'values'>) {
    const isOlder = (item: WaitingItem) =>
      item.kind === 'report' && item.ticketId === report.ticketId && item.userId === report.userId;
    return inTurn(async (): Promise<boolean> => {
      try {
        await putReport(report.ticketId, report.input);
        await drop(isOlder);
        return true;
      } catch (error) {
        if (!(error instanceof ApiError && error.code === 'NETWORK_ERROR')) throw error;
        const item: WaitingReport = {
          ...report,
          kind: 'report',
          ...newItem(),
        };
        await store.save([...store.read().filter((row) => !isOlder(row)), item]);
        return false;
      }
    });
  },

  /** Sends what waits, the oldest first. Returns how many arrived. */
  sendAll: (userId: string) =>
    inTurn(async (): Promise<number> => {
      let count = 0;
      for (const item of store.read()) {
        if (item.userId !== userId || item.problem) continue;
        try {
          await sendLater(item);
          count += 1;
        } catch (error) {
          if (!isTemporary(error)) await change(item.key, { problem: codeOf(error) });
          // The server is there, but has a problem with this one. The others may pass.
          else if (codeOf(error) !== 'INTERNAL_ERROR') break;
        }
      }
      return count;
    }),

  tryAgain: (key: string) => change(key, { problem: null }),
  discard: (key: string) => drop((item) => item.key === key),
  /** At sign-out: the next person on this phone must not find it. */
  forget: (userId: string) => drop((item) => item.userId === userId),
};
