import type { LicenseRow } from '@ams/shared';
import { useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';
import { formatDate } from '@/lib/format';

const TONES = { VALID: 'good', ENDING: 'warn', ENDED: 'warn', OFF: 'neutral' } as const;

export function LicenseBadge({ license }: { license: LicenseRow }) {
  const t = useTranslations('licenses');
  const { state, daysLeft } = license;
  return (
    <Badge tone={TONES[state]}>
      {state === 'ENDING' ? t('daysLeft', { count: daysLeft ?? 0 }) : t(`states.${state}`)}
    </Badge>
  );
}

export function useEndText() {
  const t = useTranslations('licenses');
  return ({ expiresOn }: LicenseRow) => (expiresOn ? formatDate(expiresOn) : t('neverEnds'));
}
