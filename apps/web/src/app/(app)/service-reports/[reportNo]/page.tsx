import { ReportScreen } from '@/features/service-reports/report-screen';

export default async function Page({ params }: PageProps<'/service-reports/[reportNo]'>) {
  const { reportNo } = await params;
  return <ReportScreen reportNo={decodeURIComponent(reportNo)} />;
}
