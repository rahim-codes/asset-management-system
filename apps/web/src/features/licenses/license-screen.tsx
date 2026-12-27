'use client';

import type { LicenseDetail, LicenseSeat } from '@ams/shared';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/page-header';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button, buttonStyles } from '@/components/ui/button';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Dialog } from '@/components/ui/dialog';
import { FormActions } from '@/components/ui/form-actions';
import { Panel } from '@/components/ui/panel';
import { SelectField } from '@/components/ui/select-field';
import { AssetCell } from '@/features/asset-control/asset-cell';
import { AssetPicker, type PickedAsset } from '@/features/assets/asset-picker';
import { useCan } from '@/features/auth/use-session';
import { useMasterOptions } from '@/features/setup/use-master';
import { formatDate, formatMoney } from '@/lib/format';
import { useErrorMessage } from '@/lib/use-error-message';
import { LICENSES_PATH, useLicense, useLicenseStep } from './license-api';
import { LicenseDialog } from './license-dialog';
import { LicenseBadge, useEndText } from './license-parts';

export function LicenseScreen({ id }: { id: string }) {
  const t = useTranslations('licenses');
  const tc = useTranslations('common');
  const can = useCan();
  const errorMessage = useErrorMessage();
  const { data: license, error } = useLicense(id);
  const [open, setOpen] = useState<'edit' | 'give' | null>(null);
  if (error) return <Alert>{errorMessage(error)}</Alert>;
  if (!license) return <p role="status">{tc('loading')}</p>;
  const mayEdit = can('licenses.edit');
  const isFull = license.used >= license.seats;
  return (
    <>
      <Link href="/licenses" className={buttonStyles({ variant: 'link', size: 'inline' })}>
        {t('backToList')}
      </Link>
      <PageHeader
        title={license.name}
        description={license.note ?? undefined}
        actions={
          mayEdit && (
            <>
              <Button variant="outline" onClick={() => setOpen('edit')}>
                {tc('edit')}
              </Button>
              {license.isActive && (
                <Button disabled={isFull} onClick={() => setOpen('give')}>
                  {t('give')}
                </Button>
              )}
            </>
          )
        }
      />
      <div className="flex flex-col gap-5">
        <LicenseFacts license={license} />
        <section aria-label={t('whoUses')} className="flex flex-col gap-3">
          <h2 className="text-lg font-bold">
            {t('whoUses')}{' '}
            <span className="font-normal text-ink-muted">
              ({t('usedOf', { used: license.used, seats: license.seats })})
            </span>
          </h2>
          {isFull && mayEdit && <p className="text-[15px] text-ink-muted">{t('isFull')}</p>}
          <SeatTable users={license.users} />
        </section>
      </div>
      {open === 'edit' && <LicenseDialog license={license} onClose={() => setOpen(null)} />}
      {open === 'give' && <GiveDialog license={license} onClose={() => setOpen(null)} />}
    </>
  );
}

function LicenseFacts({ license }: { license: LicenseDetail }) {
  const t = useTranslations('licenses');
  const ta = useTranslations('assets');
  const can = useCan();
  const errorMessage = useErrorMessage();
  const endText = useEndText();
  const showKey = useLicenseStep<{ licenseKey: string | null }>(
    `${LICENSES_PATH}/${license.id}/show-key`,
  );
  const facts = [
    [t('endsOn'), endText(license)],
    [t('purchasedOn'), license.purchasedOn && formatDate(license.purchasedOn)],
    [t('cost'), license.cost && formatMoney(license.cost)],
    [ta('supplier'), license.supplier?.name],
  ] as const;
  return (
    <Panel title={t('information')} aside={<LicenseBadge license={license} />}>
      <dl className="grid grid-cols-2 gap-5 lg:grid-cols-4">
        {facts.map(
          ([label, value]) =>
            value && (
              <div key={label}>
                <dt className="text-sm text-ink-muted">{label}</dt>
                <dd className="font-semibold break-words">{value}</dd>
              </div>
            ),
        )}
        {license.hasKey && can('licenses.edit') && (
          <div className="col-span-2">
            <dt className="text-sm text-ink-muted">{t('key')}</dt>
            <dd className="font-semibold break-all">
              {showKey.data?.licenseKey ?? (
                <Button
                  variant="link"
                  size="inline"
                  isLoading={showKey.isPending}
                  onClick={() => showKey.mutate()}
                >
                  {t('showKey')}
                </Button>
              )}
              {showKey.isError && <Alert>{errorMessage(showKey.error)}</Alert>}
            </dd>
          </div>
        )}
      </dl>
    </Panel>
  );
}

function SeatTable({ users }: { users: LicenseSeat[] }) {
  const t = useTranslations('licenses');
  const ta = useTranslations('assets');
  const can = useCan();
  const columns: Column<LicenseSeat>[] = [
    {
      key: 'who',
      header: t('person'),
      render: ({ employee }) =>
        employee && (
          <span className="block min-w-36">
            <b>{employee.name}</b> {!employee.isActive && <Badge tone="warn">{t('hasLeft')}</Badge>}
            <span className="block text-sm text-ink-muted">
              {employee.employeeNo}, {employee.department}
            </span>
          </span>
        ),
    },
    { key: 'asset', header: ta('asset'), render: ({ asset }) => asset && <AssetCell {...asset} /> },
    {
      key: 'given',
      header: t('since'),
      render: ({ givenAt, givenBy }) => (
        <span className="whitespace-nowrap">
          {formatDate(givenAt)}
          <span className="block text-sm text-ink-muted">{givenBy}</span>
        </span>
      ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (seat) => can('licenses.edit') && <TakeSeatButton seat={seat} />,
    },
  ];
  return <DataTable columns={columns} rows={users} />;
}

function TakeSeatButton({ seat }: { seat: LicenseSeat }) {
  const t = useTranslations('licenses');
  const errorMessage = useErrorMessage();
  const take = useLicenseStep(`${LICENSES_PATH}/users/${seat.id}/end`);
  return (
    <>
      <Button variant="outline" isLoading={take.isPending} onClick={() => take.mutate()}>
        {t('takeBack')}
        <span className="sr-only"> {seat.employee?.name ?? seat.asset?.assetCode}</span>
      </Button>
      {take.isError && <Alert>{errorMessage(take.error)}</Alert>}
    </>
  );
}

function GiveDialog({ license, onClose }: { license: LicenseDetail; onClose: () => void }) {
  const t = useTranslations();
  const errorMessage = useErrorMessage();
  const employees = useMasterOptions('employees').data ?? [];
  const [employeeId, setEmployeeId] = useState('');
  const [asset, setAsset] = useState<PickedAsset | null>(null);
  const [isEmpty, setIsEmpty] = useState(false);
  const give = useLicenseStep(`${LICENSES_PATH}/${license.id}/users`, { onDone: onClose });
  return (
    <Dialog title={t('licenses.give')} onClose={onClose}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          setIsEmpty(!employeeId && !asset);
          if (employeeId || asset) give.mutate({ employeeId, assetId: asset?.id ?? '' });
        }}
      >
        {isEmpty && <Alert>{t('licenses.chooseOne')}</Alert>}
        {give.isError && <Alert>{errorMessage(give.error)}</Alert>}
        <SelectField
          label={t('licenses.person')}
          placeholder={t('common.none')}
          options={employees.map(({ id, name, employeeNo }) => ({
            value: id,
            label: `${name} (${employeeNo})`,
          }))}
          value={employeeId}
          onChange={(event) => setEmployeeId(event.target.value)}
        />
        <AssetPicker
          label={t('licenses.computer')}
          placeholder={t('gatePass.assetPlaceholder')}
          hint={t('licenses.computerHint')}
          changeLabel={t('gatePass.changeAsset')}
          value={asset}
          onChange={setAsset}
        />
        <FormActions isSaving={give.isPending} onCancel={onClose} saveLabel={t('licenses.give')} />
      </form>
    </Dialog>
  );
}
