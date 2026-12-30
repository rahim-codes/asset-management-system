import { ASSET_STATUS_TONES, type AssetStatus } from '@ams/shared';
import { useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';

export function StatusBadge({ status }: { status: AssetStatus }) {
  const t = useTranslations('assetStatus');
  return <Badge tone={ASSET_STATUS_TONES[status]}>{t(status)}</Badge>;
}
