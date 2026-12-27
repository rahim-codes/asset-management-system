import { transferSchema, type AssetDetail, type MasterOption, type TransferRow } from '@ams/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm, useWatch, type Resolver } from 'react-hook-form';
import { Alert } from '@/components/ui/alert';
import { Dialog } from '@/components/ui/dialog';
import { FormActions } from '@/components/ui/form-actions';
import { SelectField } from '@/components/ui/select-field';
import { TextField } from '@/components/ui/text-field';
import { AssetPicker, type PickedAsset } from '@/features/assets/asset-picker';
import { useMasterOptions } from '@/features/setup/use-master';
import { useErrorMessage } from '@/lib/use-error-message';
import { useFieldError } from '@/lib/use-field-error';
import { transferPage, TRANSFERS_PATH, useControlStep } from './control-api';

const STOCK = 'STOCK';
const DEPARTMENT = 'DEPARTMENT';

interface FormValues {
  assetId: string;
  toBranchId: string;
  toDepartmentId: string;
  toLocationId: string;
  /** An employee, or one of the two choices above. */
  toEmployeeId: string;
  reason: string;
}

const toInput = ({ toEmployeeId, ...values }: FormValues) => ({
  ...values,
  toEmployeeId: toEmployeeId === STOCK || toEmployeeId === DEPARTMENT ? '' : toEmployeeId,
  toStock: toEmployeeId === STOCK,
});

interface TransferDialogProps {
  /** Set when it opens from the page of this asset. */
  asset?: AssetDetail;
  onClose: () => void;
}

/** FR-25: asks for a move. Somebody else says yes, and the new user confirms. */
export function TransferDialog(props: TransferDialogProps) {
  const t = useTranslations();
  const branches = useMasterOptions('branches').data;
  // A select box can only show a value it has an option for, so the form waits for them.
  return (
    <Dialog title={t('transfer.new')} onClose={props.onClose}>
      {branches ? (
        <TransferForm {...props} branches={branches} />
      ) : (
        <p role="status">{t('common.loading')}</p>
      )}
    </Dialog>
  );
}

function TransferForm({
  asset,
  branches,
  onClose,
}: TransferDialogProps & { branches: MasterOption[] }) {
  const t = useTranslations();
  const router = useRouter();
  const errorMessage = useErrorMessage();
  const [picked, setPicked] = useState<PickedAsset | null>(asset ?? null);
  const departments = useMasterOptions('departments').data ?? [];
  const locations = useMasterOptions('locations').data ?? [];
  const employees = useMasterOptions('employees').data ?? [];
  const { register, handleSubmit, formState, getValues, setValue, control } = useForm<FormValues>({
    resolver: (async (values, context, options) => {
      const result = await zodResolver(transferSchema)(
        toInput(values) as never,
        context,
        options as never,
      );
      return Object.keys(result.errors).length > 0
        ? { values: {}, errors: result.errors }
        : { values, errors: {} };
    }) as Resolver<FormValues>,
    defaultValues: {
      assetId: asset?.id ?? '',
      toBranchId: asset?.branch.id ?? branches[0]?.id ?? '',
      toDepartmentId: '',
      toLocationId: '',
      toEmployeeId: DEPARTMENT,
      reason: '',
    },
  });
  const [toBranchId, toDepartmentId] = useWatch({
    control,
    name: ['toBranchId', 'toDepartmentId'],
  });
  const fieldError = useFieldError(formState.errors, getValues);
  const send = useControlStep<Pick<TransferRow, 'transferNo'>>(TRANSFERS_PATH, {
    onDone: ({ transferNo }) => router.push(transferPage(transferNo)),
  });
  const toOptions = (list: { id: string; name: string }[]) =>
    list.map(({ id, name }) => ({ value: id, label: name }));

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={handleSubmit((values) => send.mutate(toInput(values)))}
    >
      {send.isError && <Alert>{errorMessage(send.error)}</Alert>}
      {asset ? (
        <p className="text-[15px]">
          <b>{asset.name}</b>, {asset.assetCode}
          <span className="block text-ink-muted">
            {t('transfer.nowAt', {
              place: [asset.department.name, asset.location?.name, asset.employee?.name]
                .filter(Boolean)
                .join(', '),
            })}
          </span>
        </p>
      ) : (
        <AssetPicker
          label={t('assets.asset')}
          placeholder={t('gatePass.assetPlaceholder')}
          hint={t('transfer.assetHint')}
          changeLabel={t('gatePass.changeAsset')}
          value={picked}
          error={!picked ? fieldError('assetId') : undefined}
          onChange={(value) => {
            setPicked(value);
            setValue('assetId', value?.id ?? '', { shouldValidate: formState.isSubmitted });
          }}
        />
      )}
      {!picked && fieldError('assetId') && (
        <p className="-mt-2 text-sm text-danger-ink">{fieldError('assetId')}</p>
      )}
      <div className="grid items-start gap-4 sm:grid-cols-2">
        <SelectField
          label={t('transfer.toDepartment')}
          placeholder={t('common.choose')}
          options={toOptions(departments)}
          error={fieldError('toDepartmentId')}
          {...register('toDepartmentId', {
            onChange: () => {
              setValue('toEmployeeId', DEPARTMENT);
              setValue('toLocationId', '');
            },
          })}
        />
        <SelectField
          label={t('transfer.toUser')}
          options={[
            { value: DEPARTMENT, label: t('assetForm.wholeDepartment') },
            { value: STOCK, label: t('assetForm.keepInStock') },
            ...employees
              .filter(({ departmentId }) => departmentId === toDepartmentId)
              .map(({ id, name, employeeNo }) => ({
                value: id,
                label: `${name} (${employeeNo})`,
              })),
          ]}
          error={fieldError('toEmployeeId')}
          {...register('toEmployeeId')}
        />
        <SelectField
          label={t('assets.branch')}
          placeholder={t('common.choose')}
          options={toOptions(branches)}
          error={fieldError('toBranchId')}
          {...register('toBranchId', { onChange: () => setValue('toLocationId', '') })}
        />
        <SelectField
          label={t('assets.location')}
          placeholder={t('common.none')}
          options={toOptions(
            locations.filter(
              ({ branchId, departmentId }) =>
                branchId === toBranchId && (!departmentId || departmentId === toDepartmentId),
            ),
          )}
          error={fieldError('toLocationId')}
          {...register('toLocationId')}
        />
      </div>
      <TextField
        label={t('transfer.reason')}
        placeholder={t('transfer.reasonExample')}
        maxLength={300}
        error={fieldError('reason')}
        {...register('reason')}
      />
      <p className="text-sm text-ink-muted">{t('transfer.howItWorks')}</p>
      <FormActions
        isSaving={send.isPending}
        onCancel={onClose}
        saveLabel={t('transfer.askForIt')}
      />
    </form>
  );
}
