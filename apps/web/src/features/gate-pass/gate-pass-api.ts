import type { GatePassRow, VendorTicketOption } from '@ams/shared';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import type { AssetSource, PickedAsset } from '@/features/assets/asset-picker';
import { api } from '@/lib/api-client';
import { formatDate, today } from '@/lib/format';

export const GATE_PASS_PATH = '/gate-passes';
export const VENDOR_PATH = '/vendor-repairs';

const DAY = 86_400_000;

/** The list with this paper open next to it. */
export const gatePassPage = (gatePassNo: string) =>
  `/gate-pass?no=${encodeURIComponent(gatePassNo)}`;

/** For the QR code: the guard at the gate sees whether the paper is still good. */
export const gatePassUrl = (gatePassNo: string) =>
  `${process.env.NEXT_PUBLIC_WEB_URL ?? window.location.origin}${gatePassPage(gatePassNo)}`;

export const useGatePass = (gatePassNo: string | undefined) =>
  useQuery({
    queryKey: [GATE_PASS_PATH, 'one', gatePassNo],
    queryFn: () => api<GatePassRow>(`${GATE_PASS_PATH}/${encodeURIComponent(gatePassNo!)}`),
    enabled: gatePassNo !== undefined,
  });

/** Tickets whose asset can go to a vendor now. */
export const useVendorTickets = (enabled: boolean) =>
  useQuery({
    queryKey: [VENDOR_PATH, 'tickets'],
    queryFn: () => api<VendorTicketOption[]>(`${VENDOR_PATH}/tickets`),
    enabled,
  });

/** The Store may not open the asset list, so it has its own search. */
export const GATE_PASS_ASSETS: AssetSource = {
  key: 'gate-pass',
  find: (search) =>
    api<PickedAsset[]>(`${GATE_PASS_PATH}/assets?${new URLSearchParams({ search })}`),
};

/** "6 days left", "1 day late" or "Back 20 Nov 2026". */
export function useBackTime() {
  const t = useTranslations('gatePass');
  return ({ status, returnBy, returnedAt }: GatePassRow) => {
    if (returnedAt) return { isLate: false, text: t('backOn', { date: formatDate(returnedAt) }) };
    const days = Math.round((Date.parse(returnBy) - Date.parse(today())) / DAY);
    if (status === 'LATE') return { isLate: true, text: t('daysLate', { count: -days }) };
    return { isLate: false, text: days > 0 ? t('daysLeft', { count: days }) : t('dueToday') };
  };
}
