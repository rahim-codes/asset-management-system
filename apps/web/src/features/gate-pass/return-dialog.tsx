import type { GatePassList, GatePassRow } from '@ams/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Dialog } from '@/components/ui/dialog';
import { FormActions } from '@/components/ui/form-actions';
import { TextField } from '@/components/ui/text-field';
import { useRefreshTickets } from '@/features/tickets/ticket-api';
import { api } from '@/lib/api-client';
import { useErrorMessage } from '@/lib/use-error-message';
import { GATE_PASS_PATH } from './gate-pass-api';

interface Props {
  pass: GatePassRow;
  onClose: () => void;
}

/** After a repair the real cost takes the place of the quote, and the ticket goes on. */
export function ReturnDialog({ pass, onClose }: Props) {
  const t = useTranslations('gatePass');
  const errorMessage = useErrorMessage();
  const refresh = useRefreshTickets();
  const [cost, setCost] = useState(pass.quotedCost ?? '');
  const send = useMutation({
    mutationFn: () =>
      api(`${GATE_PASS_PATH}/${pass.id}/return`, {
        method: 'POST',
        body: pass.isRepair ? { cost } : {},
      }),
    onSuccess: async () => {
      await refresh();
      onClose();
    },
  });
  return (
    <Dialog title={t('cameBack')} onClose={onClose}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          send.mutate();
        }}
      >
        {send.isError && <Alert>{errorMessage(send.error)}</Alert>}
        <p className="text-[15px]">
          <b>{pass.asset.name}</b>, {t('to', { number: pass.gatePassNo, supplier: pass.supplier })}
        </p>
        {pass.isRepair && (
          <TextField
            required
            inputMode="decimal"
            label={t('finalCost')}
            hint={t('finalCostHint')}
            value={cost}
            onChange={(event) => setCost(event.target.value)}
          />
        )}
        <FormActions isSaving={send.isPending} onCancel={onClose} saveLabel={t('confirmBack')} />
      </form>
    </Dialog>
  );
}

/** From the page of a ticket. An asset can be outside only once, so its code finds the paper. */
export function TicketReturnDialog({
  assetCode,
  onClose,
}: {
  assetCode: string;
  onClose: () => void;
}) {
  const t = useTranslations();
  const errorMessage = useErrorMessage();
  const { data, error } = useQuery({
    queryKey: [GATE_PASS_PATH, 'outside', assetCode],
    queryFn: () =>
      api<GatePassList>(
        `${GATE_PASS_PATH}?${new URLSearchParams({ status: 'OUTSIDE', search: assetCode })}`,
      ),
  });
  const pass = data?.items.find(({ asset }) => asset.assetCode === assetCode);
  if (pass) return <ReturnDialog pass={pass} onClose={onClose} />;
  return (
    <Dialog title={t('gatePass.cameBack')} onClose={onClose}>
      {error ? (
        <Alert>{errorMessage(error)}</Alert>
      ) : (
        <p role="status">{t(data ? 'common.nothingFound' : 'common.loading')}</p>
      )}
    </Dialog>
  );
}
