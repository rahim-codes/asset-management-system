import type { RequisitionRow, RequisitionStatus } from '@ams/shared';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DecisionButtons, StepButton } from '@/features/asset-control/decision-buttons';
import { useLocalName } from '@/features/setup/use-master';
import { FinishDialog, IssueDialog } from './issue-dialogs';
import { REQUISITIONS_PATH } from './requisition-api';

const TONES: Record<RequisitionStatus, 'good' | 'neutral' | 'warn'> = {
  PENDING: 'warn',
  APPROVED: 'good',
  DONE: 'neutral',
  REJECTED: 'neutral',
  CANCELLED: 'neutral',
};

export function RequisitionStatusBadge({ status }: { status: RequisitionStatus }) {
  const t = useTranslations('requisition.statuses');
  return <Badge tone={TONES[status]}>{t(status)}</Badge>;
}

/** Such as "2 × Laptop, 1 × Printer". */
export function useItemsText() {
  const localName = useLocalName();
  return ({ items }: RequisitionRow) =>
    items.map(({ category, quantity }) => `${quantity} × ${localName(category)}`).join(', ');
}

export function RequisitionActions({ row }: { row: RequisitionRow }) {
  const t = useTranslations('requisition');
  const [open, setOpen] = useState<'issue' | 'finish' | null>(null);
  const path = `${REQUISITIONS_PATH}/${row.id}`;
  const has = (action: RequisitionRow['actions'][number]) => row.actions.includes(action);
  if (row.actions.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {has('DECIDE') && <DecisionButtons path={path} label={row.requisitionNo} />}
      {has('ISSUE') && (
        <Button onClick={() => setOpen('issue')}>
          {t('issue')}
          <span className="sr-only"> {row.requisitionNo}</span>
        </Button>
      )}
      {has('FINISH') && (
        <Button variant="outline" onClick={() => setOpen('finish')}>
          {t('finish')}
          <span className="sr-only"> {row.requisitionNo}</span>
        </Button>
      )}
      {has('CANCEL') && (
        <StepButton
          variant="outline"
          path={`${path}/cancel`}
          text={t('cancelRequest')}
          label={row.requisitionNo}
        />
      )}
      {open === 'issue' && <IssueDialog row={row} onClose={() => setOpen(null)} />}
      {open === 'finish' && <FinishDialog row={row} onClose={() => setOpen(null)} />}
    </div>
  );
}
