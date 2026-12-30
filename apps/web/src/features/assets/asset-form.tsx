'use client';

import { ApiError, assetSchema, type AssetDetail, type MasterOption } from '@ams/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { useForm, useWatch, type FieldErrors, type Resolver } from 'react-hook-form';
import { PageHeader } from '@/components/layout/page-header';
import { Alert } from '@/components/ui/alert';
import { Button, buttonStyles } from '@/components/ui/button';
import { SelectField } from '@/components/ui/select-field';
import { TextField } from '@/components/ui/text-field';
import { useCan, useSession } from '@/features/auth/use-session';
import { useLocalName, useMasterOptions } from '@/features/setup/use-master';
import { api } from '@/lib/api-client';
import { useErrorMessage } from '@/lib/use-error-message';
import { useFieldError } from '@/lib/use-field-error';
import { assetPage, ASSETS_PATH, stickerPage, uploadDocument, useRefreshAssets } from './asset-api';
import {
  canChangeStatus,
  KEEP_IN_STOCK,
  toAssetInput,
  toFormValues,
  WHOLE_DEPARTMENT,
  type AssetFormValues,
} from './asset-form-values';
import { AssetPicker, type PickedAsset } from './asset-picker';
import { NewAssetFiles, type ChosenFiles } from './new-asset-files';
import { StickerPreview } from './sticker-preview';

export interface AssetFormOptions {
  categories: MasterOption[];
  suppliers: MasterOption[];
  branches: MasterOption[];
  departments: MasterOption[];
  locations: MasterOption[];
  employees: MasterOption[];
}

/** Loads the choices first: a select box can only show a saved value it has an option for. */
export function AssetFormLoader({ asset }: { asset: AssetDetail | null }) {
  const t = useTranslations('common');
  const categories = useMasterOptions('categories').data;
  const suppliers = useMasterOptions('suppliers').data;
  const branches = useMasterOptions('branches').data;
  const departments = useMasterOptions('departments').data;
  const locations = useMasterOptions('locations').data;
  const employees = useMasterOptions('employees').data;
  if (!categories || !suppliers || !branches || !departments || !locations || !employees) {
    return <p role="status">{t('loading')}</p>;
  }
  const options = { categories, suppliers, branches, departments, locations, employees };
  return <AssetForm asset={asset} options={options} />;
}

/** Keeps a saved record in the list after it was switched off in Setup. */
const withSaved = (
  list: MasterOption[],
  saved: Pick<MasterOption, 'id' | 'name'> | null | undefined,
): MasterOption[] => (saved && !list.some(({ id }) => id === saved.id) ? [...list, saved] : list);

interface AssetFormProps {
  /** Null for a new asset. */
  asset: AssetDetail | null;
  options: AssetFormOptions;
}

function AssetForm({ asset, options }: AssetFormProps) {
  const t = useTranslations();
  const router = useRouter();
  const errorMessage = useErrorMessage();
  const localName = useLocalName();
  const refresh = useRefreshAssets();
  const { data: user } = useSession();
  // FR-25: once an asset has a place, only a transfer moves it. Off when the company has no transfers.
  const isLocked = useCan()('transfer.view') && asset !== null;
  const [parent, setParent] = useState<PickedAsset | null>(asset?.parent ?? null);
  const [files, setFiles] = useState<ChosenFiles>({});
  const [printsAfter, setPrintsAfter] = useState(true);

  const { register, handleSubmit, formState, getValues, setValue, control } =
    useForm<AssetFormValues>({
      // The shared schema checks what will be sent, and its errors have the names of the fields.
      resolver: (async (values, context, settings) => {
        const result = await zodResolver(assetSchema)(
          toAssetInput(values, parent?.id ?? null),
          context,
          settings as never,
        );
        const hasErrors = Object.keys(result.errors).length > 0;
        return hasErrors
          ? { values: {}, errors: result.errors as FieldErrors<AssetFormValues> }
          : { values, errors: {} };
      }) as Resolver<AssetFormValues>,
      defaultValues: toFormValues(asset, options.branches[0]?.id ?? ''),
    });
  const [categoryId, name, branchId, departmentId] = useWatch({
    control,
    name: ['categoryId', 'name', 'branchId', 'departmentId'],
  });
  const fieldError = useFieldError(formState.errors, getValues);

  const { data: next } = useQuery({
    queryKey: [ASSETS_PATH, 'next-code', categoryId],
    queryFn: () => api<{ code: string }>(`${ASSETS_PATH}/next-code?categoryId=${categoryId}`),
    enabled: !asset && categoryId !== '',
  });

  const save = useMutation({
    mutationFn: async (values: AssetFormValues) => {
      const body = toAssetInput(values, parent?.id ?? null);
      const saved = await api<{ id: string; assetCode: string }>(
        asset ? `${ASSETS_PATH}/${asset.id}` : ASSETS_PATH,
        { method: asset ? 'PUT' : 'POST', body },
      );
      // The asset exists now. A file that fails is added again on its page, not here:
      // saving this form twice would make a second asset.
      const uploads = [
        files.photo && uploadDocument(saved.id, 'PHOTO', files.photo),
        files.invoice && uploadDocument(saved.id, 'INVOICE', files.invoice),
      ];
      const results = await Promise.allSettled(uploads);
      return { ...saved, filesFailed: results.some(({ status }) => status === 'rejected') };
    },
    onSuccess: async ({ assetCode, filesFailed }) => {
      await refresh();
      if (filesFailed) router.push(`${assetPage(assetCode)}?files=failed`);
      else if (!asset && printsAfter) router.push(stickerPage([assetCode]));
      else router.push(assetPage(assetCode));
    },
  });

  const toOptions = (list: MasterOption[]) =>
    list.map((item) => ({ value: item.id, label: localName(item) }));
  // A location of another department would be a mistake. One without a department is shared.
  const places = withSaved(options.locations, asset?.location).filter(
    (place) =>
      place.id === asset?.location?.id ||
      (place.branchId === branchId &&
        (!departmentId || !place.departmentId || place.departmentId === departmentId)),
  );
  const parentError =
    save.error instanceof ApiError && save.error.fields.parentAssetId
      ? t('form.invalid')
      : undefined;

  return (
    <form noValidate onSubmit={handleSubmit((values) => save.mutate(values))}>
      <PageHeader
        title={
          asset ? t('assetForm.editTitle', { code: asset.assetCode }) : t('assetForm.newTitle')
        }
        description={t('assetForm.codeHint')}
        actions={
          <>
            <Link
              href={asset ? assetPage(asset.assetCode) : '/assets'}
              className={buttonStyles({ variant: 'outline' })}
            >
              {t('common.cancel')}
            </Link>
            <Button type="submit" isLoading={save.isPending}>
              {t('assetForm.save')}
            </Button>
          </>
        }
      />
      {save.isError && (
        <div className="mb-5">
          <Alert>{errorMessage(save.error)}</Alert>
        </div>
      )}
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="flex flex-col gap-5">
          <Section title={t('assetForm.what')}>
            <SelectField
              label={t('assets.category')}
              placeholder={t('common.choose')}
              options={toOptions(withSaved(options.categories, asset?.category))}
              error={fieldError('categoryId')}
              {...register('categoryId', {
                // Most assets are called what they are. The person can still change it.
                onChange: (event) => {
                  const category = options.categories.find(({ id }) => id === event.target.value);
                  if (category && !formState.dirtyFields.name && !asset) {
                    setValue('name', category.name, { shouldValidate: formState.isSubmitted });
                  }
                },
              })}
            />
            <TextField
              label={t('assetForm.name')}
              error={fieldError('name')}
              {...register('name')}
            />
            <TextField label={t('assets.brand')} {...register('brand')} />
            <TextField label={t('assets.model')} {...register('model')} />
            <TextField label={t('assets.serialNo')} {...register('serialNo')} />
            <div className="sm:col-span-2">
              <AssetPicker
                label={t('assetForm.partOfAsset')}
                placeholder={t('assetForm.notPart')}
                hint={t('assetForm.findParent')}
                changeLabel={t('assets.remove')}
                value={parent}
                onChange={setParent}
                error={parentError}
                exclude={asset ? [asset.assetCode] : []}
              />
            </div>
          </Section>
          <Section title={t('assetForm.purchase')}>
            <TextField
              type="date"
              label={t('assetForm.purchaseDate')}
              error={fieldError('purchaseDate')}
              {...register('purchaseDate')}
            />
            <TextField
              label={t('assets.price')}
              inputMode="decimal"
              error={fieldError('purchasePrice')}
              {...register('purchasePrice')}
            />
            <SelectField
              label={t('assets.supplier')}
              placeholder={t('common.none')}
              options={toOptions(withSaved(options.suppliers, asset?.supplier))}
              {...register('supplierId')}
            />
            <TextField
              type="date"
              label={t('assetForm.warrantyEnd')}
              error={formState.errors.warrantyEnd && t('assetForm.warrantyBefore')}
              {...register('warrantyEnd')}
            />
            <SelectField
              label={t('assetForm.amcSupplier')}
              placeholder={t('common.none')}
              options={toOptions(withSaved(options.suppliers, asset?.amcSupplier))}
              {...register('amcSupplierId')}
            />
            <TextField type="date" label={t('assetForm.amcEnd')} {...register('amcEnd')} />
          </Section>
          <Section title={t('assetForm.where')}>
            {isLocked && (
              <Fixed label={t('common.department')} value={localName(asset.department)}>
                {t('assetForm.useTransfer')}
              </Fixed>
            )}
            {!isLocked && (
              <SelectField
                label={t('common.department')}
                placeholder={t('common.choose')}
                options={toOptions(withSaved(options.departments, asset?.department))}
                error={fieldError('departmentId')}
                {...register('departmentId', { onChange: () => setValue('locationId', '') })}
              />
            )}
            <SelectField
              label={t('assets.location')}
              placeholder={t('common.none')}
              options={toOptions(places)}
              error={fieldError('locationId')}
              {...register('locationId')}
            />
            {isLocked && asset.employee && (
              <Fixed label={t('assets.usedBy')} value={asset.employee.name}>
                {t('assetForm.useTransfer')}
              </Fixed>
            )}
            {!(isLocked && asset.employee) && (
              <SelectField
                label={t('assets.usedBy')}
                options={[
                  { value: KEEP_IN_STOCK, label: t('assetForm.keepInStock') },
                  { value: WHOLE_DEPARTMENT, label: t('assetForm.wholeDepartment') },
                  ...withSaved(options.employees, asset?.employee).map((employee) => ({
                    value: employee.id,
                    label: employee.employeeNo
                      ? `${employee.name} (${employee.employeeNo})`
                      : employee.name,
                  })),
                ]}
                {...register('usedBy')}
              />
            )}
            <SelectField
              label={t('assets.branch')}
              options={toOptions(withSaved(options.branches, asset?.branch))}
              error={fieldError('branchId')}
              {...register('branchId', { onChange: () => setValue('locationId', '') })}
            />
            {asset &&
              (canChangeStatus(asset) ? (
                <SelectField
                  label={t('assetForm.condition')}
                  options={[
                    { value: 'OK', label: t('assetForm.ok') },
                    { value: 'DAMAGED', label: t('assetForm.damaged') },
                    { value: 'LOST', label: t('assetForm.lost') },
                  ]}
                  {...register('condition')}
                />
              ) : (
                <p className="text-[15px] text-ink-muted sm:col-span-2">
                  {t('assetForm.underRepair')}
                </p>
              ))}
          </Section>
        </div>
        {!asset && (
          <div className="flex flex-col gap-5">
            <StickerPreview
              code={next?.code}
              name={name}
              companyName={user?.company.name ?? ''}
              printsAfter={printsAfter}
              onPrintsAfter={setPrintsAfter}
            />
            <NewAssetFiles value={files} onChange={setFiles} />
          </div>
        )}
      </div>
    </form>
  );
}

/** A value that this form shows but does not change. */
function Fixed({ label, value, children }: { label: string; value: string; children: ReactNode }) {
  return (
    <dl className="text-[15px]">
      <dt className="font-semibold">{label}</dt>
      <dd className="py-2">{value}</dd>
      <dd className="text-sm text-ink-muted">{children}</dd>
    </dl>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-lg bg-surface p-6">
      <h2 className="mb-4 text-lg font-bold">{title}</h2>
      <div className="grid items-start gap-4 sm:grid-cols-2">{children}</div>
    </section>
  );
}
