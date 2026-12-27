import { AuditScreen } from '@/features/physical-audit/audit-screen';

export default async function Page({ params }: PageProps<'/audit/[auditNo]'>) {
  const { auditNo } = await params;
  return <AuditScreen auditNo={decodeURIComponent(auditNo)} />;
}
