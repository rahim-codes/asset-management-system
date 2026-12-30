import { AUDIT_ITEM_FILTERS, type PhysicalAuditRow } from '@ams/shared';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslations } from 'use-intl';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Choice } from '@/components/ui/choice';
import { ConfirmSheet } from '@/components/ui/confirm-sheet';
import { Notice } from '@/components/ui/notice';
import { QueryState } from '@/components/ui/query-state';
import { Screen } from '@/components/ui/screen';
import { Section } from '@/components/ui/section';
import { Stats } from '@/components/ui/stats';
import { Text } from '@/components/ui/text';
import { useCan } from '@/features/auth/session';
import { useWaitingItems } from '@/features/offline/use-outbox';
import { useIsOnline } from '@/lib/connection';
import { useErrorMessage } from '@/lib/use-error-message';
import { useStep } from '@/lib/use-step';
import { useAudit } from './audit-api';
import { AuditItems } from './audit-items';
import { AuditStatusBadge, scannedOf, useAreaText } from './audit-parts';
import { ScanPanel } from './scan-panel';

/** MB-10: one sticker after the other, and what is still missing. */
export function AuditScreen({ auditNo }: { auditNo: string }) {
  const t = useTranslations('physicalAudit');
  const can = useCan();
  const audit = useAudit(auditNo);
  const [view, setView] = useState<'scan' | 'items'>('scan');
  if (!audit.data) {
    return (
      <Screen hasHeader>
        <QueryState query={audit} />
      </Screen>
    );
  }
  const mayScan = audit.data.status === 'OPEN' && can('physical_audit.edit');
  return (
    <Screen hasHeader onRefresh={() => audit.refetch()}>
      <Heading audit={audit.data} />
      {mayScan && (
        <Choice
          value={view}
          options={[
            { value: 'scan', label: t('scan') },
            { value: 'items', label: t('items') },
          ]}
          onChange={setView}
        />
      )}
      {mayScan && view === 'scan' ? (
        <ScanPanel audit={audit.data} />
      ) : (
        <>
          <Numbers audit={audit.data} />
          <AuditItems audit={audit.data} />
        </>
      )}
      {mayScan && <FinishAudit audit={audit.data} />}
    </Screen>
  );
}

function Heading({ audit }: { audit: PhysicalAuditRow }) {
  const t = useTranslations();
  const areaText = useAreaText();
  const isOnline = useIsOnline();
  const waiting = useWaitingScans(audit.id);
  return (
    <>
      <View style={styles.heading}>
        <Text size="xl" weight="bold" accessibilityRole="header">
          {audit.title}
        </Text>
        <Text color="inkMuted">
          {audit.auditNo}, {areaText(audit)}
        </Text>
        {audit.status === 'OPEN' ? (
          <Text weight="semibold" color="brandInk">
            {t('mobile.scannedOf', scannedOf(audit))}
          </Text>
        ) : (
          <AuditStatusBadge status={audit.status} />
        )}
      </View>
      {!isOnline && <Notice>{t('mobile.offlineScan')}</Notice>}
      {waiting > 0 && <Notice>{t('mobile.scansWaiting', { count: waiting })}</Notice>}
    </>
  );
}

function Numbers({ audit: { counts } }: { audit: PhysicalAuditRow }) {
  const t = useTranslations('physicalAudit');
  return (
    <Section title={t('result')}>
      <Stats
        items={AUDIT_ITEM_FILTERS.map((filter) => ({
          label: t(`results.${filter}`),
          value: String(counts[filter]),
          isBad: (filter === 'WRONG_PLACE' || filter === 'MISSING') && counts[filter] > 0,
        }))}
      />
    </Section>
  );
}

/** On this phone. Also the refused ones, because somebody must look at them first. */
const useWaitingScans = (auditId: string) =>
  useWaitingItems().filter((item) => item.kind === 'scan' && item.auditId === auditId).length;

function FinishAudit({ audit }: { audit: PhysicalAuditRow }) {
  const t = useTranslations();
  const errorMessage = useErrorMessage();
  const waiting = useWaitingScans(audit.id);
  const [isAsking, setIsAsking] = useState(false);
  const close = useStep(`/physical-audits/${audit.id}/close`);
  return (
    <>
      {close.isError && <Alert>{errorMessage(close.error)}</Alert>}
      {waiting > 0 && <Text color="inkMuted">{t('mobile.sendScansFirst')}</Text>}
      <Button
        variant="outline"
        label={t('physicalAudit.close')}
        disabled={waiting > 0}
        isLoading={close.isPending}
        onPress={() => setIsAsking(true)}
      />
      {isAsking && (
        <ConfirmSheet
          title={t('physicalAudit.closeQuestion', { count: audit.counts.WAITING })}
          confirmLabel={t('physicalAudit.close')}
          onConfirm={() => close.mutate()}
          onClose={() => setIsAsking(false)}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({ heading: { gap: 4 } });
