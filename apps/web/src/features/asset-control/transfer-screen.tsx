'use client';

import type { TransferRow } from '@ams/shared';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { Paper, PaperFact, PaperSignatures } from '@/components/print/paper';
import { Alert } from '@/components/ui/alert';
import { Button, buttonStyles } from '@/components/ui/button';
import { useCan, useSession } from '@/features/auth/use-session';
import { formatDateTime } from '@/lib/format';
import { useErrorMessage } from '@/lib/use-error-message';
import { usePrintName } from '@/lib/use-print-name';
import { transferPage, useTransfer } from './control-api';
import { TransferActions, TransferStatusBadge, usePlaceText } from './transfer-parts';

export function TransferScreen({ transferNo }: { transferNo: string }) {
  const t = useTranslations('transfer');
  const tc = useTranslations('common');
  const can = useCan();
  const errorMessage = useErrorMessage();
  const { data: user } = useSession();
  const { data: transfer, error } = useTransfer(transferNo);
  usePrintName(transferNo);
  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <Link
        href="/transfer"
        className={`${buttonStyles({ variant: 'link', size: 'inline' })} self-start print:hidden`}
      >
        {t('backToList')}
      </Link>
      {error && <Alert>{errorMessage(error)}</Alert>}
      {!transfer && !error && <p role="status">{tc('loading')}</p>}
      {transfer && user && (
        <>
          <div className="flex flex-wrap items-center gap-2.5 print:hidden">
            <TransferStatusBadge status={transfer.status} />
            <p className="text-[15px] text-ink-muted">{t(`next.${transfer.status}`)}</p>
          </div>
          <TransferPaper transfer={transfer} companyName={user.company.name} />
          <div className="flex flex-wrap gap-2.5 print:hidden">
            <TransferActions transfer={transfer} />
            {can('transfer.print') && (
              <Button variant="outline" onClick={() => window.print()}>
                {t('print')}
              </Button>
            )}
          </div>
        </>
      )}
    </div>
  );
}

/** The handover sheet: both people sign that the asset changed hands. */
function TransferPaper({ transfer, companyName }: { transfer: TransferRow; companyName: string }) {
  const t = useTranslations('transfer');
  const ta = useTranslations('assets');
  const placeText = usePlaceText();
  const { asset, from, to } = transfer;
  const by = (name: string | null, time: string | null) =>
    name && [name, time && formatDateTime(time)].filter(Boolean).join(', ');
  const facts = [
    [ta('asset'), [asset.name, asset.model].filter(Boolean).join(', ')],
    [ta('code'), asset.assetCode],
    [t('from'), placeText(from)],
    [t('to'), placeText(to)],
    [ta('serialNo'), asset.serialNo],
    [t('reason'), transfer.reason],
    [t('requestedBy'), by(transfer.requestedBy, transfer.createdAt)],
    [
      t(transfer.status === 'REJECTED' ? 'rejectedBy' : 'approvedBy'),
      by(transfer.decidedBy, transfer.decidedAt),
    ],
    [t('decisionNote'), transfer.decisionNote],
    [t('receivedBy'), by(transfer.receivedBy, transfer.receivedAt)],
  ] as const;
  return (
    <Paper
      companyName={companyName}
      title={t(transfer.kind === 'RETURN' ? 'returnTitle' : 'paperTitle')}
      number={transfer.transferNo}
      qr={{
        value: `${process.env.NEXT_PUBLIC_WEB_URL ?? window.location.origin}${transferPage(transfer.transferNo)}`,
        label: transfer.transferNo,
      }}
    >
      <dl className="grid grid-cols-2 gap-x-5 gap-y-3">
        {facts.map(
          ([label, value]) =>
            value && (
              <PaperFact key={label} label={label}>
                {value}
              </PaperFact>
            ),
        )}
      </dl>
      <PaperSignatures
        people={[
          { role: t('givenBy'), name: from.employee ?? undefined },
          { role: t('receivedBy'), name: transfer.receivedBy ?? to.employee ?? undefined },
          { role: t('approvedBy'), name: transfer.decidedBy ?? undefined },
        ]}
      />
    </Paper>
  );
}
