import type { TransferPlace, TransferRow, TransferStatus } from '@ams/shared';
import { useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';
import { DecisionButtons, StepButton } from './decision-buttons';
import { TRANSFERS_PATH } from './control-api';

const TONES: Record<TransferStatus, 'good' | 'neutral' | 'warn'> = {
  PENDING: 'warn',
  APPROVED: 'warn',
  DONE: 'good',
  REJECTED: 'neutral',
  CANCELLED: 'neutral',
};

export function TransferStatusBadge({ status }: { status: TransferStatus }) {
  const t = useTranslations('transfer.statuses');
  return <Badge tone={TONES[status]}>{t(status)}</Badge>;
}

/** "Dyeing, Floor 2, Mitu Rani", or "IT, in stock". */
export function usePlaceText() {
  const t = useTranslations('transfer');
  return ({ department, location, employee, isStock }: TransferPlace & { isStock?: boolean }) =>
    [department, location, isStock ? t('inStock') : employee].filter(Boolean).join(', ');
}

/** What this user can do with it now. The API decides. */
export function TransferActions({ transfer }: { transfer: TransferRow }) {
  const t = useTranslations('transfer');
  const { id, transferNo, actions } = transfer;
  const path = `${TRANSFERS_PATH}/${id}`;
  if (actions.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-2.5">
      {actions.includes('DECIDE') && <DecisionButtons path={path} label={transferNo} />}
      {actions.includes('RECEIVE') && (
        <StepButton path={`${path}/receive`} text={t('receive')} label={transferNo} />
      )}
      {actions.includes('CANCEL') && (
        <StepButton
          path={`${path}/cancel`}
          text={t('cancelRequest')}
          label={transferNo}
          variant="outline"
        />
      )}
    </div>
  );
}
