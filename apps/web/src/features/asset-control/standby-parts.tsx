import type { LoanRow, TicketDetail } from '@ams/shared';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog } from '@/components/ui/dialog';
import { FormActions } from '@/components/ui/form-actions';
import { Panel } from '@/components/ui/panel';
import { SelectField } from '@/components/ui/select-field';
import { TextField } from '@/components/ui/text-field';
import { useCan } from '@/features/auth/use-session';
import { formatDate, today } from '@/lib/format';
import { useErrorMessage } from '@/lib/use-error-message';
import { AssetCell } from './asset-cell';
import { STANDBY_PATH, useControlStep, useStandbyAssets, useStandbyOf } from './control-api';

export function LoanStatusBadge({ loan }: { loan: LoanRow }) {
  const t = useTranslations('standby');
  if (loan.returnedAt) return <Badge>{t('backOn', { date: formatDate(loan.returnedAt) })}</Badge>;
  if (loan.status === 'OUT') return <Badge tone="good">{t('statuses.OUT')}</Badge>;
  return <Badge tone="warn">{t(loan.isRepaired ? 'repairDone' : 'dayPassed')}</Badge>;
}

export function TakeBackButton({ loan }: { loan: LoanRow }) {
  const t = useTranslations('standby');
  const can = useCan();
  const [isOpen, setIsOpen] = useState(false);
  const mayTake = can('transfer.add') || (!loan.ticketNo && can('requisition.edit'));
  if (loan.returnedAt || !mayTake) return null;
  return (
    <>
      <Button variant="outline" onClick={() => setIsOpen(true)}>
        {t('takeBack')}
        <span className="sr-only"> {loan.asset.assetCode}</span>
      </Button>
      {isOpen && <TakeBackDialog loan={loan} onClose={() => setIsOpen(false)} />}
    </>
  );
}

function TakeBackDialog({ loan, onClose }: { loan: LoanRow; onClose: () => void }) {
  const t = useTranslations('standby');
  const errorMessage = useErrorMessage();
  const [isDamaged, setIsDamaged] = useState(false);
  const send = useControlStep(`${STANDBY_PATH}/${loan.id}/return`, { onDone: onClose });
  return (
    <Dialog title={t('takeBack')} onClose={onClose}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          send.mutate({ isDamaged });
        }}
      >
        {send.isError && <Alert>{errorMessage(send.error)}</Alert>}
        <p className="text-[15px]">
          <b>{loan.asset.name}</b>, {loan.asset.assetCode}
        </p>
        <Checkbox
          label={t('isDamaged')}
          checked={isDamaged}
          onChange={(event) => setIsDamaged(event.target.checked)}
        />
        <FormActions isSaving={send.isPending} onCancel={onClose} saveLabel={t('confirmBack')} />
      </form>
    </Dialog>
  );
}

/** On the page of a ticket: the spare asset, or a button to give one. */
export function StandbyPanel({ ticket }: { ticket: TicketDetail }) {
  const t = useTranslations('standby');
  const can = useCan();
  const [isGiving, setIsGiving] = useState(false);
  const { data } = useStandbyOf(ticket.id, can('transfer.view'));
  if (!data) return null;
  const hasOne = data.items.some(({ returnedAt }) => !returnedAt);
  const mayGive = can('transfer.add') && !hasOne && ticket.status !== 'CLOSED';
  if (data.items.length === 0 && !mayGive) return null;
  return (
    <Panel
      title={t('panelTitle')}
      className="print:hidden"
      aside={
        mayGive && (
          <Button variant="outline" onClick={() => setIsGiving(true)}>
            {t('give')}
          </Button>
        )
      }
    >
      {data.items.length === 0 && <p className="text-[15px] text-ink-muted">{t('noneYet')}</p>}
      <ul className="flex flex-col gap-3">
        {data.items.map((loan) => (
          <li key={loan.id} className="flex flex-wrap items-center justify-between gap-3">
            <AssetCell {...loan.asset} />
            <span className="flex items-center gap-3">
              <LoanStatusBadge loan={loan} />
              <TakeBackButton loan={loan} />
            </span>
          </li>
        ))}
      </ul>
      {isGiving && <GiveDialog ticketId={ticket.id} onClose={() => setIsGiving(false)} />}
    </Panel>
  );
}

function GiveDialog({ ticketId, onClose }: { ticketId: string; onClose: () => void }) {
  const t = useTranslations('standby');
  const tc = useTranslations('common');
  const errorMessage = useErrorMessage();
  const [assetId, setAssetId] = useState('');
  const [returnBy, setReturnBy] = useState('');
  const { data: assets } = useStandbyAssets(ticketId);
  const give = useControlStep(STANDBY_PATH, { onDone: onClose });
  return (
    <Dialog title={t('give')} onClose={onClose}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          give.mutate({ ticketId, assetId, returnBy });
        }}
      >
        {give.isError && <Alert>{errorMessage(give.error)}</Alert>}
        {assets?.length === 0 ? (
          <p className="text-[15px]">{t('nothingFree')}</p>
        ) : (
          <SelectField
            required
            label={t('spareAsset')}
            hint={t('spareHint')}
            placeholder={tc(assets ? 'choose' : 'loading')}
            options={(assets ?? []).map(({ id, name, assetCode }) => ({
              value: id,
              label: `${name}, ${assetCode}`,
            }))}
            value={assetId}
            onChange={(event) => setAssetId(event.target.value)}
          />
        )}
        <TextField
          type="date"
          min={today()}
          label={t('returnBy')}
          hint={t('returnByHint')}
          value={returnBy}
          onChange={(event) => setReturnBy(event.target.value)}
        />
        <FormActions isSaving={give.isPending} onCancel={onClose} saveLabel={t('give')} />
      </form>
    </Dialog>
  );
}
