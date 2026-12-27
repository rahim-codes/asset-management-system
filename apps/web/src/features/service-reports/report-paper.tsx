import type { ServiceReport, TicketDetail, TicketPhotoType } from '@ams/shared';
import { useTranslations } from 'next-intl';
import { Paper, PaperFact, PaperSignatures } from '@/components/print/paper';
import { assetUrl } from '@/features/assets/asset-api';
import { useLocalName } from '@/features/setup/use-master';
import { photoPath } from '@/features/tickets/ticket-api';
import { formatDate, formatMoney } from '@/lib/format';

interface ReportPaperProps {
  ticket: TicketDetail;
  report: ServiceReport;
  companyName: string;
}

/** The sheet that is printed and signed. It is white in the dark theme too. */
export function ReportPaper({ ticket, report, companyName }: ReportPaperProps) {
  const t = useTranslations('serviceReports');
  const localName = useLocalName();
  const { asset, approval } = ticket;
  const until = ticket.resolvedAt ?? ticket.closedAt;
  const hours =
    until &&
    Math.max(1, Math.round((Date.parse(until) - Date.parse(ticket.createdAt)) / 3_600_000));

  return (
    <Paper
      companyName={companyName}
      title={t('paperTitle', { date: formatDate(report.finishedAt ?? report.startedAt) })}
      number={`${report.reportNo}, ${ticket.ticketNo}`}
      qr={{ value: assetUrl(asset.assetCode), label: asset.assetCode }}
    >
      <dl className="grid grid-cols-2 gap-x-5 gap-y-3 sm:grid-cols-3 print:grid-cols-3">
        <PaperFact label={t('asset')}>{asset.name}</PaperFact>
        <PaperFact label={t('code')}>{asset.assetCode}</PaperFact>
        <PaperFact label={t('department')}>
          {[ticket.department.name, asset.location].filter(Boolean).join(', ')}
        </PaperFact>
        <PaperFact label={t('problem')}>{localName(ticket.problem)}</PaperFact>
        <PaperFact label={t('technician')}>{ticket.technician?.name}</PaperFact>
        <PaperFact label={t('stoppedFor')}>
          {hours ? t('hours', { count: hours }) : t('notYet')}
        </PaperFact>
      </dl>

      <div className="grid gap-5 sm:grid-cols-2 print:grid-cols-2">
        <TextBlock title={t('diagnosis')} text={report.diagnosis ?? t('notYet')} />
        <TextBlock title={t('workDone')} text={report.workDone ?? t('notYet')} />
      </div>

      <CostTable report={report} />

      <div className="grid grid-cols-2 gap-5 empty:hidden">
        <Photo ticket={ticket} types={['BEFORE', 'PROBLEM']} title={t('photoBefore')} />
        <Photo ticket={ticket} types={['AFTER']} title={t('photoAfter')} />
      </div>

      <PaperSignatures
        people={[
          { role: t('technician'), name: ticket.technician?.name },
          { role: t('user'), name: ticket.raisedBy.name },
          approval?.status === 'APPROVED'
            ? {
                role: approval.decidedBy?.title ?? t('approvedBy'),
                name: approval.decidedBy?.name,
              }
            : { role: t('departmentHead') },
        ]}
      />
    </Paper>
  );
}

function TextBlock({ title, text }: { title: string; text: string }) {
  return (
    <section>
      <h2 className="mb-1 font-bold">{title}</h2>
      <p className="break-words whitespace-pre-line">{text}</p>
    </section>
  );
}

function CostTable({ report }: { report: ServiceReport }) {
  const t = useTranslations('serviceReports');
  const localName = useLocalName();
  const others = [
    { key: 'labour', name: t('labour'), total: report.labourCost },
    { key: 'vendor', name: t('vendorRepair'), total: report.vendorCost },
    { key: 'other', name: report.otherCostNote ?? t('otherCost'), total: report.otherCost },
  ].filter(({ total }) => Number(total) > 0);
  const number = 'py-2 pl-3 text-right tabular-nums';
  return (
    <section>
      <h2 className="mb-1 font-bold">{t('partsAndCost')}</h2>
      <table className="w-full">
        <thead>
          <tr className="border-b border-line-strong text-left text-sm text-ink-muted">
            <th scope="col" className="py-2 font-semibold">
              {t('item')}
            </th>
            {[t('quantity'), t('price'), t('total')].map((header) => (
              <th key={header} scope="col" className={`${number} font-semibold`}>
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {report.parts.map((part) => (
            <tr key={part.id} className="break-inside-avoid border-b border-line">
              <td className="py-2 break-words">{localName(part)}</td>
              <td className={number}>{part.quantity}</td>
              <td className={number}>{formatMoney(part.unitPrice)}</td>
              <td className={number}>{formatMoney(part.total)}</td>
            </tr>
          ))}
          {others.map(({ key, name, total }) => (
            <tr key={key} className="border-b border-line">
              <td colSpan={3} className="py-2">
                {name}
              </td>
              <td className={number}>{formatMoney(total)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="font-bold">
            <th scope="row" colSpan={3} className="py-2 text-left">
              {t('total')}
            </th>
            <td className={number}>৳{formatMoney(report.totalCost)}</td>
          </tr>
        </tfoot>
      </table>
    </section>
  );
}

/** The newest photo of the first type that has one. */
function Photo({
  ticket,
  types,
  title,
}: {
  ticket: TicketDetail;
  types: TicketPhotoType[];
  title: string;
}) {
  const photo = types
    .map((type) => ticket.photos.findLast((item) => item.type === type))
    .find((item) => item !== undefined);
  if (!photo) return null;
  return (
    <figure className="break-inside-avoid">
      <figcaption className="mb-1 font-bold">{title}</figcaption>
      {/* eslint-disable-next-line @next/next/no-img-element -- private file, only for this user */}
      <img
        src={`/api${photoPath(ticket.id, photo.id)}`}
        alt={title}
        className="max-h-56 max-w-full rounded object-contain print:max-h-44"
      />
    </figure>
  );
}
