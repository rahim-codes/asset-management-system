import type { ReportFormValues } from '@ams/shared';
import { savedValue } from '@/lib/saved-value';

/** Reports that were typed and are not on the server yet, by user and ticket. */
const store = savedValue<Record<string, ReportFormValues>>('report-drafts.json', {});
const keyOf = (userId: string, ticketId: string) => `${userId}/${ticketId}`;

export const reportDrafts = {
  load: store.load,
  read: (userId: string, ticketId: string): ReportFormValues | undefined =>
    store.read()[keyOf(userId, ticketId)],
  /** Null: the server has the same text. */
  save(userId: string, ticketId: string, values: ReportFormValues | null) {
    const key = keyOf(userId, ticketId);
    const { [key]: old, ...others } = store.read();
    if (values === old || (!values && !old)) return;
    void store.save(values ? { ...others, [key]: values } : others).catch(() => undefined);
  },
  forget: (userId: string) =>
    store.save(
      Object.fromEntries(
        Object.entries(store.read()).filter(([key]) => !key.startsWith(`${userId}/`)),
      ),
    ),
};
