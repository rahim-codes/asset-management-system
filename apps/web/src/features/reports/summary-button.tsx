import type { ReportKey } from '@ams/shared';
import { useMutation } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { SelectField } from '@/components/ui/select-field';
import { downloadFile } from '@/lib/api-client';
import { formatMonth, today } from '@/lib/format';
import { useErrorMessage } from '@/lib/use-error-message';
import { REPORTS_PATH, useMayReport } from './report-api';

const MONTHS = 12;
/** What the API puts in it. Repair costs need a permission of their own. */
const PARTS: ReportKey[] = ['technicians', 'budget'];

function lastMonths(): string[] {
  const [year, month] = today().split('-').map(Number) as [number, number];
  return Array.from({ length: MONTHS }, (_, index) =>
    new Date(Date.UTC(year, month - 1 - index, 1)).toISOString().slice(0, 7),
  );
}

/** FR-39: the PDF that the management gets by email, for any month. */
export function SummaryButton() {
  const t = useTranslations('reports');
  const mayReport = useMayReport();
  const [isOpen, setOpen] = useState(false);
  if (!PARTS.every((key) => mayReport(key, 'print'))) return null;
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        {t('monthlySummary')}
      </Button>
      {isOpen && <SummaryDialog onClose={() => setOpen(false)} />}
    </>
  );
}

function SummaryDialog({ onClose }: { onClose: () => void }) {
  const t = useTranslations('reports');
  const errorMessage = useErrorMessage();
  const [months] = useState(lastMonths);
  // The last month that is over.
  const [month, setMonth] = useState(months[1]!);
  const download = useMutation({
    mutationFn: () => downloadFile(`${REPORTS_PATH}/monthly-summary?month=${month}`),
    onSuccess: onClose,
  });
  return (
    <Dialog title={t('monthlySummary')} onClose={onClose}>
      <div className="flex flex-col gap-4">
        <p className="text-[15px] text-ink-muted">{t('summaryHint')}</p>
        <SelectField
          label={t('month')}
          value={month}
          onChange={(event) => setMonth(event.target.value)}
          options={months.map((value) => ({ value, label: formatMonth(`${value}-01`) }))}
        />
        {download.isError && <Alert>{errorMessage(download.error)}</Alert>}
        <div className="flex justify-end">
          <Button isLoading={download.isPending} onClick={() => download.mutate()}>
            {t('downloadPdf')}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
