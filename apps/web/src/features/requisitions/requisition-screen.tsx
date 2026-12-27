'use client';

import type { RequisitionRow } from '@ams/shared';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { Paper, PaperFact, PaperSignatures } from '@/components/print/paper';
import { Alert } from '@/components/ui/alert';
import { Button, buttonStyles } from '@/components/ui/button';
import { transferPage } from '@/features/asset-control/control-api';
import { useCan, useSession } from '@/features/auth/use-session';
import { useLocalName } from '@/features/setup/use-master';
import { formatDate, formatDateTime } from '@/lib/format';
import { useErrorMessage } from '@/lib/use-error-message';
import { usePrintName } from '@/lib/use-print-name';
import { requisitionPage, useRequisition } from './requisition-api';
import { RequisitionActions, RequisitionStatusBadge } from './requisition-parts';

export function RequisitionScreen({ requisitionNo }: { requisitionNo: string }) {
  const t = useTranslations('requisition');
  const tc = useTranslations('common');
  const can = useCan();
  const errorMessage = useErrorMessage();
  const { data: user } = useSession();
  const { data: row, error } = useRequisition(requisitionNo);
  usePrintName(requisitionNo);
  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <Link
        href="/requisition"
        className={`${buttonStyles({ variant: 'link', size: 'inline' })} self-start print:hidden`}
      >
        {t('backToList')}
      </Link>
      {error && <Alert>{errorMessage(error)}</Alert>}
      {!row && !error && <p role="status">{tc('loading')}</p>}
      {row && user && (
        <>
          <div className="flex flex-wrap items-center gap-2.5 print:hidden">
            <RequisitionStatusBadge status={row.status} />
            <p className="text-[15px] text-ink-muted">{t(`next.${row.status}`)}</p>
          </div>
          <RequisitionPaper row={row} companyName={user.company.name} />
          <div className="flex flex-wrap gap-2.5 print:hidden">
            <RequisitionActions row={row} />
            {can('requisition.print') && (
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

function RequisitionPaper({ row, companyName }: { row: RequisitionRow; companyName: string }) {
  const t = useTranslations('requisition');
  const ta = useTranslations('assets');
  const tt = useTranslations('transfer');
  const localName = useLocalName();
  const can = useCan();
  const facts = [
    [t('forWhom'), [row.employee, row.department].filter(Boolean).join(', ')],
    [
      t('howLong'),
      row.returnBy ? t('until', { date: formatDate(row.returnBy) }) : t('kinds.PERMANENT'),
    ],
    [t('reason'), row.reason],
    [tt('requestedBy'), `${row.requestedBy}, ${formatDateTime(row.createdAt)}`],
    [
      tt(row.status === 'REJECTED' ? 'rejectedBy' : 'approvedBy'),
      row.decidedBy && row.decidedAt && `${row.decidedBy}, ${formatDateTime(row.decidedAt)}`,
    ],
    [tt('decisionNote'), row.decisionNote],
    [t('finishNote'), row.finishNote],
  ] as const;
  return (
    <Paper
      companyName={companyName}
      title={t('paperTitle')}
      number={row.requisitionNo}
      qr={{
        value: `${process.env.NEXT_PUBLIC_WEB_URL ?? window.location.origin}${requisitionPage(row.requisitionNo)}`,
        label: row.requisitionNo,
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
      <table className="w-full">
        <thead>
          <tr className="border-b border-ink text-left text-sm">
            <th scope="col" className="py-1.5 pr-3">
              {ta('category')}
            </th>
            <th scope="col" className="py-1.5 pr-3 text-right">
              {t('quantity')}
            </th>
            <th scope="col" className="py-1.5 pl-3">
              {t('given')}
            </th>
          </tr>
        </thead>
        <tbody>
          {row.items.map(({ id, category, quantity, issued }) => (
            <tr key={id} className="border-b border-line align-top">
              <td className="py-2 pr-3 font-semibold">{localName(category)}</td>
              <td className="py-2 pr-3 text-right">{quantity}</td>
              <td className="py-2 pl-3">
                {issued.length === 0 && t('nothingGiven')}
                {issued.map(({ assetCode, name, paperNo, issuedAt }) => (
                  <span key={paperNo} className="block">
                    {assetCode}, {name}{' '}
                    <span className="text-sm text-ink-muted">
                      {row.kind === 'PERMANENT' && can('transfer.view') ? (
                        <Link href={transferPage(paperNo)} className="underline">
                          {paperNo}
                        </Link>
                      ) : (
                        paperNo
                      )}
                      , {formatDate(issuedAt)}
                    </span>
                  </span>
                ))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <PaperSignatures
        people={[
          { role: tt('requestedBy'), name: row.requestedBy },
          { role: tt('approvedBy'), name: row.decidedBy ?? undefined },
          { role: tt('receivedBy'), name: row.employee ?? undefined },
        ]}
      />
    </Paper>
  );
}
