import type { AssetStatus } from '@ams/shared';
import { useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';

const TONES = {
  ACTIVE: 'good',
  IN_STOCK: 'neutral',
  UNDER_REPAIR: 'warn',
  DAMAGED: 'warn',
  LOST: 'warn',
  SCRAPPED: 'neutral',
} as const satisfies Record<AssetStatus, string>;

export function StatusBadge({ status }: { status: AssetStatus }) {
  const t = useTranslations('assetStatus');
  return <Badge tone={TONES[status]}>{t(status)}</Badge>;
}
