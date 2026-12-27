'use client';

import {
  newTicketSchema,
  type NewTicketInput,
  type TicketAsset,
  type TicketAssetOption,
  type TicketPriority,
} from '@ams/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { AssetCode } from '@/components/brand/asset-code';
import { PageHeader } from '@/components/layout/page-header';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { FileButton } from '@/components/ui/file-button';
import { SelectField } from '@/components/ui/select-field';
import { TextArea } from '@/components/ui/text-area';
import { AssetPicker, type AssetSource } from '@/features/assets/asset-picker';
import { useLocalName, useMasterOptions } from '@/features/setup/use-master';
import { api, ApiError } from '@/lib/api-client';
import { formatDate } from '@/lib/format';
import { useErrorMessage } from '@/lib/use-error-message';
import { ticketPage, TICKETS_PATH, uploadTicketPhoto, useRefreshTickets } from './ticket-api';

const NEARBY_ASSETS: AssetSource = {
  key: 'nearby',
  find: (search) =>
    api<TicketAssetOption[]>(`${TICKETS_PATH}/assets?${new URLSearchParams({ search })}`),
};

/** FR-14: what is broken, a photo, send. Opened with ?asset=CODE after a scan. */
export function NewTicketScreen() {
  const t = useTranslations();
  const errorMessage = useErrorMessage();
  const [code, setCode] = useState(useSearchParams().get('asset') ?? '');
  const { data: asset, error } = useQuery({
    // Not kept: somebody may raise a ticket for the same machine a minute later.
    queryKey: [TICKETS_PATH, 'asset', code],
    queryFn: () => api<TicketAsset>(`${TICKETS_PATH}/assets/${encodeURIComponent(code)}`),
    enabled: code !== '',
    staleTime: 0,
  });
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={t('tickets.new')} description={t('tickets.newHint')} />
      <div className="flex flex-col gap-5 rounded-lg bg-surface p-6">
        {error && <Alert>{errorMessage(error)}</Alert>}
        <AssetPicker
          label={t('assets.asset')}
          placeholder={t('tickets.assetPlaceholder')}
          hint={t('tickets.assetHint')}
          changeLabel={t('tickets.changeAsset')}
          source={NEARBY_ASSETS}
          value={asset && code ? asset : null}
          onChange={(picked) => setCode(picked?.assetCode ?? '')}
        />
        {asset && code && <TicketForm key={asset.id} asset={asset} />}
      </div>
    </div>
  );
}

function TicketForm({ asset }: { asset: TicketAsset }) {
  const t = useTranslations();
  const router = useRouter();
  const errorMessage = useErrorMessage();
  const localName = useLocalName();
  const refresh = useRefreshTickets();
  const { data: problems = [] } = useMasterOptions('problem-types');
  const [problemTypeId, setProblemTypeId] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<TicketPriority>('NORMAL');
  const [photo, setPhoto] = useState<File | null>(null);
  const [isChecked, setIsChecked] = useState(false);

  // Problems of this kind of asset first, then the general ones, and "Other" at the end.
  const possible = problems
    .filter(({ categoryId }) => !categoryId || categoryId === asset.categoryId)
    .sort(
      (a, b) =>
        Number(a.isOther ?? false) - Number(b.isOther ?? false) ||
        Number(!a.categoryId) - Number(!b.categoryId),
    );
  const isOther = possible.find(({ id }) => id === problemTypeId)?.isOther ?? false;
  const problemError = isChecked && !problemTypeId ? t('form.required') : undefined;
  const descriptionError =
    isChecked && isOther && !description.trim() ? t('tickets.describeOther') : undefined;

  const save = useMutation({
    mutationFn: async (body: NewTicketInput) => {
      const saved = await api<{ id: string; ticketNo: string }>(TICKETS_PATH, {
        method: 'POST',
        body,
      });
      // The ticket exists now. Its page can add the photo again, this form must not be sent twice.
      const photoFailed =
        photo !== null &&
        (await uploadTicketPhoto(saved.id, 'PROBLEM', photo).then(
          () => false,
          () => true,
        ));
      return { ...saved, photoFailed };
    },
    onSuccess: async ({ ticketNo, photoFailed }) => {
      await refresh();
      router.push(`${ticketPage(ticketNo)}${photoFailed ? '?photo=failed' : ''}`);
    },
  });

  if (asset.status === 'SCRAPPED') {
    return <Alert>{errorMessage(new ApiError({ code: 'ASSET_IS_SCRAPPED', message: '' }))}</Alert>;
  }
  return (
    <form
      noValidate
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        setIsChecked(true);
        const input = newTicketSchema.safeParse({
          assetId: asset.id,
          problemTypeId,
          priority,
          description,
        });
        if (input.success && !(isOther && !input.data.description)) save.mutate(input.data);
      }}
    >
      <AssetNotes asset={asset} />
      <SelectField
        label={t('tickets.whatIsWrong')}
        placeholder={t('tickets.chooseProblem')}
        error={problemError}
        options={possible.map((row) => ({ value: row.id, label: localName(row) }))}
        value={problemTypeId}
        onChange={(event) => setProblemTypeId(event.target.value)}
      />
      <TextArea
        label={isOther ? t('tickets.description') : t('tickets.descriptionOptional')}
        maxLength={1000}
        error={descriptionError}
        value={description}
        onChange={(event) => setDescription(event.target.value)}
      />
      <Checkbox
        label={t('tickets.workHasStopped')}
        checked={priority === 'URGENT'}
        onChange={(event) => setPriority(event.target.checked ? 'URGENT' : 'NORMAL')}
      />
      <PhotoChoice photo={photo} onChange={setPhoto} />
      {save.isError && <Alert>{errorMessage(save.error)}</Alert>}
      <Button type="submit" size="lg" isLoading={save.isPending}>
        {t('tickets.send')}
      </Button>
    </form>
  );
}

function AssetNotes({ asset }: { asset: TicketAsset }) {
  const t = useTranslations('tickets');
  const localName = useLocalName();
  const { openTickets, warranty } = asset;
  return (
    <div className="flex flex-col gap-2.5 text-[15px]">
      <p className="flex flex-wrap items-center gap-2 text-ink-muted">
        <AssetCode code={asset.assetCode} />
        {[asset.department, asset.location].filter(Boolean).join(', ')}
      </p>
      {openTickets.map(({ ticketNo, problem, createdAt }) => (
        <p key={ticketNo} className="rounded-md bg-danger-soft px-3 py-2.5 text-danger-ink">
          {t('alreadyOpen', {
            ticketNo,
            problem: localName(problem),
            date: formatDate(createdAt),
          })}
        </p>
      ))}
      {warranty && (
        <p className="rounded-md bg-brand-soft px-3 py-2.5 text-brand-ink">
          {t('underWarranty', { date: formatDate(warranty.end) })}{' '}
          {warranty.supplier &&
            t('callSupplier', {
              supplier: [warranty.supplier.name, warranty.supplier.phone]
                .filter(Boolean)
                .join(', '),
            })}
        </p>
      )}
    </div>
  );
}

function PhotoChoice({
  photo,
  onChange,
}: {
  photo: File | null;
  onChange: (photo: File | null) => void;
}) {
  const t = useTranslations();
  const preview = useMemo(() => photo && URL.createObjectURL(photo), [photo]);
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );
  return (
    <div className="flex flex-wrap items-center gap-4">
      {preview && (
        // eslint-disable-next-line @next/next/no-img-element -- a local file, nothing to optimize
        <img
          src={preview}
          alt={t('tickets.photoOfProblem')}
          className="h-28 rounded-md object-contain"
        />
      )}
      <FileButton accept="image/*" onChoose={onChange}>
        {t(photo ? 'tickets.otherPhoto' : 'tickets.addPhoto')}
      </FileButton>
      {photo && (
        <Button variant="link" size="inline" onClick={() => onChange(null)}>
          {t('assets.remove')}
        </Button>
      )}
    </div>
  );
}
