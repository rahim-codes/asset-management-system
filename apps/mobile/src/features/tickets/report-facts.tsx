import { formatMoney, type ServiceReport } from '@ams/shared';
import { useTranslations } from 'use-intl';
import { Facts } from '@/components/ui/facts';
import { useLocalName } from '@/features/setup/use-master';

interface ReportFactsProps {
  report: ServiceReport;
  /** Also what each thing costs, not only the total. */
  hasCosts: boolean;
}

export function ReportFacts({ report, hasCosts }: ReportFactsProps) {
  const t = useTranslations('tickets');
  const localName = useLocalName();
  const cost = (value: string) => hasCosts && Number(value) > 0 && formatMoney(value);
  const parts = report.parts.map(
    (part) => `${localName(part)}, ${part.quantity} × ৳${formatMoney(part.unitPrice)}`,
  );
  return (
    <Facts
      rows={[
        [t('diagnosis'), report.diagnosis],
        [t('workDone'), report.workDone],
        [t('partsUsed'), hasCosts && parts.join('\n')],
        [t('labourCost'), cost(report.labourCost)],
        [t('otherCost'), cost(report.otherCost)],
        [t('otherCostNote'), hasCosts && report.otherCostNote],
        [t('vendorCost'), cost(report.vendorCost)],
        [t('total'), `৳${formatMoney(report.totalCost)}`],
      ]}
    />
  );
}
