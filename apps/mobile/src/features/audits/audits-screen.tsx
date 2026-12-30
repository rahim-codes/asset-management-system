import { formatDate, type PhysicalAuditRow } from '@ams/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { useTranslations } from 'use-intl';
import { Card } from '@/components/ui/card';
import { Choice } from '@/components/ui/choice';
import { QueryState } from '@/components/ui/query-state';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { auditPage, useAudits } from './audit-api';
import { scannedOf, useAreaText } from './audit-parts';

/** MB-10: the audits. A new one begins in the web app, where its list is chosen. */
export function AuditsScreen() {
  const t = useTranslations();
  const [status, setStatus] = useState<'OPEN' | 'CLOSED'>('OPEN');
  const audits = useAudits(status);
  return (
    <Screen hasHeader onRefresh={() => audits.refetch()}>
      <Text color="inkMuted">{t('physicalAudit.hint')}</Text>
      <Choice
        value={status}
        options={(['OPEN', 'CLOSED'] as const).map((value) => ({
          value,
          label: t(`physicalAudit.statuses.${value}`),
        }))}
        onChange={setStatus}
      />
      {!audits.data && <QueryState query={audits} />}
      {audits.data?.items.length === 0 && (
        <Text color="inkMuted">
          {t(status === 'OPEN' ? 'mobile.noOpenAudit' : 'common.nothingFound')}
        </Text>
      )}
      {audits.data?.items.map((audit) => (
        <AuditCard key={audit.id} audit={audit} />
      ))}
    </Screen>
  );
}

function AuditCard({ audit }: { audit: PhysicalAuditRow }) {
  const t = useTranslations('mobile');
  const areaText = useAreaText();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push(auditPage(audit.auditNo))}
      style={({ pressed }) => pressed && styles.pressed}
    >
      <Card style={styles.card}>
        <Text size="sm" color="inkMuted">
          {audit.auditNo}, {formatDate(audit.createdAt)}
        </Text>
        <Text weight="bold">{audit.title}</Text>
        <Text size="sm" color="inkMuted">
          {areaText(audit)}
        </Text>
        {audit.status === 'OPEN' && (
          <Text size="sm" weight="semibold" color="brandInk">
            {t('scannedOf', scannedOf(audit))}
          </Text>
        )}
      </Card>
    </Pressable>
  );
}

const styles = StyleSheet.create({ card: { gap: 4 }, pressed: { opacity: 0.7 } });
