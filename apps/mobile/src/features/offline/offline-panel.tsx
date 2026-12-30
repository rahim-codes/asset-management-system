import { formatDateTime } from '@ams/shared';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslations } from 'use-intl';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ConfirmSheet } from '@/components/ui/confirm-sheet';
import { Notice } from '@/components/ui/notice';
import { Section } from '@/components/ui/section';
import { Text } from '@/components/ui/text';
import { useColors } from '@/features/preferences/preferences-provider';
import { useIsOnline } from '@/lib/connection';
import { outbox, type WaitingItem } from './outbox';
import { useWaitingItems } from './use-outbox';

/** What is still on this phone only. Hidden when there is internet and nothing waits. */
export function OfflinePanel() {
  const t = useTranslations('mobile');
  const isOnline = useIsOnline();
  const items = useWaitingItems();
  // An audit can have hundreds.
  const scans = items.filter(({ kind, problem }) => kind === 'scan' && !problem).length;
  return (
    <>
      {!isOnline && <Notice>{t('offline')}</Notice>}
      {items.length > 0 && (
        <Section title={t('notSentYet')}>
          {items.some(({ problem }) => !problem) && (
            <Text color="inkMuted">{t('sendsByItself')}</Text>
          )}
          {items
            .filter((item) => item.kind !== 'scan' || item.problem)
            .map((item) => (
              <WaitingRow key={item.key} item={item} />
            ))}
          {scans > 0 && <Text weight="semibold">{t('scansWaiting', { count: scans })}</Text>}
        </Section>
      )}
    </>
  );
}

function WaitingRow({ item }: { item: WaitingItem }) {
  const t = useTranslations();
  const colors = useColors();
  const [isRemoving, setIsRemoving] = useState(false);
  const { key, kind, title, createdAt, problem } = item;
  const isPhotoOnly = item.kind === 'ticket' && item.sent !== null;
  return (
    <View style={[styles.row, { borderTopColor: colors.line }]}>
      <Text weight="semibold">{title}</Text>
      <Text size="sm" color="inkMuted">
        {[
          t(isPhotoOnly ? 'mobile.photo' : `mobile.waiting.${kind}`),
          formatDateTime(createdAt),
        ].join(', ')}
      </Text>
      {problem && (
        <>
          <Alert>{t(`errors.${problem}`)}</Alert>
          <Button
            variant="outline"
            label={t('common.retry')}
            onPress={() => void outbox.tryAgain(key)}
          />
          <Button variant="link" label={t('assets.remove')} onPress={() => setIsRemoving(true)} />
        </>
      )}
      {isRemoving && (
        <ConfirmSheet
          title={t('mobile.removeUnsent')}
          confirmLabel={t('assets.remove')}
          onConfirm={() => void outbox.discard(key)}
          onClose={() => setIsRemoving(false)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({ row: { borderTopWidth: 1, paddingTop: 12, gap: 6 } });
