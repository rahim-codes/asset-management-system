import type { RequisitionRow } from '@ams/shared';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Dialog } from '@/components/ui/dialog';
import { FormActions } from '@/components/ui/form-actions';
import { SelectField } from '@/components/ui/select-field';
import { TextField } from '@/components/ui/text-field';
import { useControlStep } from '@/features/asset-control/control-api';
import { useLocalName } from '@/features/setup/use-master';
import { useErrorMessage } from '@/lib/use-error-message';
import { REQUISITIONS_PATH, useIssueOptions } from './requisition-api';

interface DialogProps {
  row: RequisitionRow;
  onClose: () => void;
}

/** One choice for each asset that is still missing. Some can stay empty until there is stock. */
export function IssueDialog({ row, onClose }: DialogProps) {
  const t = useTranslations('requisition');
  const tc = useTranslations('common');
  const errorMessage = useErrorMessage();
  const localName = useLocalName();
  const { data: assets, error } = useIssueOptions(row.id);
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const issue = useControlStep(`${REQUISITIONS_PATH}/${row.id}/issue`, { onDone: onClose });

  const lines = row.items.flatMap(({ id: itemId, category, quantity, issued }) =>
    Array.from({ length: quantity - issued.length }, (_, index) => ({
      key: `${itemId} ${index}`,
      itemId,
      category,
      number: issued.length + index + 1,
      quantity,
    })),
  );
  const items = lines.flatMap(({ key, itemId }) =>
    chosen[key] ? [{ itemId, assetId: chosen[key] }] : [],
  );
  return (
    <Dialog title={t('issueTitle', { requisitionNo: row.requisitionNo })} onClose={onClose}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (items.length > 0) issue.mutate({ items });
        }}
      >
        {error && <Alert>{errorMessage(error)}</Alert>}
        {issue.isError && <Alert>{errorMessage(issue.error)}</Alert>}
        <p className="text-[15px]">
          {t('issueTo', {
            name: [row.employee, row.department].filter(Boolean).join(', '),
          })}
        </p>
        {lines.map(({ key, category, number, quantity }) => {
          const options = (assets ?? []).filter(
            ({ id, categoryId }) =>
              categoryId === category.id &&
              (chosen[key] === id || !Object.values(chosen).includes(id)),
          );
          return (
            <SelectField
              key={key}
              label={
                quantity > 1
                  ? `${localName(category)} (${number}/${quantity})`
                  : localName(category)
              }
              placeholder={
                assets ? (options.length > 0 ? t('notNow') : t('nothingFree')) : tc('loading')
              }
              options={options.map(({ id, name, model, assetCode }) => ({
                value: id,
                label: [assetCode, name, model].filter(Boolean).join(', '),
              }))}
              value={chosen[key] ?? ''}
              onChange={(event) => setChosen({ ...chosen, [key]: event.target.value })}
            />
          );
        })}
        <p className="text-sm text-ink-muted">
          {t(row.kind === 'LOAN' ? 'issueLoanHint' : 'issueHint')}
        </p>
        <FormActions
          isSaving={issue.isPending}
          onCancel={onClose}
          saveLabel={t('issueCount', { count: items.length })}
        />
      </form>
    </Dialog>
  );
}

export function FinishDialog({ row, onClose }: DialogProps) {
  const t = useTranslations('requisition');
  const errorMessage = useErrorMessage();
  const [note, setNote] = useState('');
  const finish = useControlStep(`${REQUISITIONS_PATH}/${row.id}/finish`, { onDone: onClose });
  return (
    <Dialog title={t('finishTitle', { requisitionNo: row.requisitionNo })} onClose={onClose}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          finish.mutate({ note });
        }}
      >
        {finish.isError && <Alert>{errorMessage(finish.error)}</Alert>}
        <p className="text-[15px]">{t('finishHint')}</p>
        <TextField
          required
          maxLength={300}
          label={t('finishNote')}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
        <FormActions isSaving={finish.isPending} onCancel={onClose} saveLabel={t('finish')} />
      </form>
    </Dialog>
  );
}
