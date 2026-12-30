import type { AuditItemFilter, PhysicalAuditRow, PhysicalAuditStatus } from '@ams/shared';
import { useTranslations } from 'use-intl';
import { Badge } from '@/components/ui/badge';
import { useLocalName } from '@/features/setup/use-master';

export function AuditStatusBadge({ status }: { status: PhysicalAuditStatus }) {
  const t = useTranslations('physicalAudit.statuses');
  return <Badge tone={status === 'OPEN' ? 'good' : 'neutral'}>{t(status)}</Badge>;
}

const TONES = { WAITING: 'neutral', FOUND: 'good', WRONG_PLACE: 'warn', MISSING: 'warn' } as const;

export function AuditResultBadge({ result }: { result: AuditItemFilter }) {
  const t = useTranslations('physicalAudit.results');
  return <Badge tone={TONES[result]}>{t(result)}</Badge>;
}

export function scannedOf({ counts }: PhysicalAuditRow) {
  const total = Object.values(counts).reduce((sum, count) => sum + count, 0);
  return { total, done: total - counts.WAITING };
}

/** What the audit covers, such as "Dyeing, Floor 2, Laptop". */
export function useAreaText() {
  const t = useTranslations('physicalAudit');
  const localName = useLocalName();
  return ({ branch, department, location, category }: PhysicalAuditRow) =>
    [branch, department?.name, location?.name, category && localName(category)]
      .filter(Boolean)
      .join(', ') || t('everything');
}
