import { Stack, useLocalSearchParams } from 'expo-router';
import { useTranslations } from 'use-intl';
import { AuditScreen } from '@/features/audits/audit-screen';

export default function AuditRoute() {
  const t = useTranslations('physicalAudit');
  const { auditNo } = useLocalSearchParams<{ auditNo: string }>();
  return (
    <>
      <Stack.Screen options={{ title: t('audit') }} />
      <AuditScreen auditNo={auditNo} />
    </>
  );
}
