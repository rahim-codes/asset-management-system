import type { ReportKey } from '@ams/shared';
import { useMutation } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { downloadFile } from '@/lib/api-client';
import { useErrorMessage } from '@/lib/use-error-message';
import { REPORTS_PATH, toParams, useMayReport, type FilterValues } from './report-api';

interface ExportButtonProps {
  /** Each one becomes a sheet of the file. */
  reports: ReportKey[];
  filter?: FilterValues;
}

/** Shows itself only to users who may export all of it. */
export function ExportButton({ reports, filter = {} }: ExportButtonProps) {
  const t = useTranslations('reports');
  const mayReport = useMayReport();
  const errorMessage = useErrorMessage();
  const download = useMutation({
    mutationFn: () => {
      const params = toParams(filter);
      params.set('reports', reports.join(','));
      return downloadFile(`${REPORTS_PATH}/export?${params}`);
    },
  });
  if (!reports.every((key) => mayReport(key, 'export'))) return null;
  return (
    <span className="flex flex-col">
      <Button variant="outline" isLoading={download.isPending} onClick={() => download.mutate()}>
        {t('exportExcel')}
      </Button>
      {download.isError && (
        <span role="alert" className="mt-1 max-w-48 text-sm text-danger-ink">
          {errorMessage(download.error)}
        </span>
      )}
    </span>
  );
}
