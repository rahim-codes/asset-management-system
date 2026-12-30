import {
  AUDIT_ITEM_FILTERS,
  formatDateTime,
  type AuditItemFilter,
  type AuditItemRow,
  type PhysicalAuditRow,
} from '@ams/shared';
import { useDeferredValue, useState } from 'react';
import { StyleSheet } from 'react-native';
import { useTranslations } from 'use-intl';
import { Card } from '@/components/ui/card';
import { QueryState } from '@/components/ui/query-state';
import { SelectField } from '@/components/ui/select-field';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import { ITEMS_SHOWN, useAuditItems } from './audit-api';
import { AuditResultBadge } from './audit-parts';

/** Starts with what needs work: not scanned while it is open, missing after that. */
export function AuditItems({ audit }: { audit: PhysicalAuditRow }) {
  const t = useTranslations();
  const [filter, setFilter] = useState<AuditItemFilter>(
    audit.status === 'OPEN' ? 'WAITING' : 'MISSING',
  );
  const [text, setText] = useState('');
  const items = useAuditItems(audit.auditNo, filter, useDeferredValue(text.trim()));
  const total = items.data?.total ?? 0;
  return (
    <>
      <SelectField
        label={t('physicalAudit.result')}
        placeholder={t('common.choose')}
        options={AUDIT_ITEM_FILTERS.map((value) => ({
          value,
          label: `${t(`physicalAudit.results.${value}`)} (${audit.counts[value]})`,
        }))}
        value={filter}
        onChange={(value) => setFilter(value as AuditItemFilter)}
      />
      <TextField
        label={t('common.search')}
        placeholder={t('physicalAudit.itemSearchHint')}
        value={text}
        onChangeText={setText}
        autoCorrect={false}
      />
      {!items.data && <QueryState query={items} />}
      {items.data && total === 0 && <Text color="inkMuted">{t('common.nothingFound')}</Text>}
      {items.data?.items.map((item) => (
        <ItemCard key={item.id} item={item} />
      ))}
      {total > ITEMS_SHOWN && (
        <Text color="inkMuted">{t('common.showing', { from: 1, to: ITEMS_SHOWN, total })}</Text>
      )}
    </>
  );
}

function ItemCard({ item }: { item: AuditItemRow }) {
  const t = useTranslations('physicalAudit');
  const { asset, result, place, user, foundAt, gatePassNo, isExpected, scannedAt } = item;
  return (
    <Card style={styles.card}>
      <Text weight="bold">{asset.name}</Text>
      <Text size="sm" color="inkMuted">
        {asset.assetCode}
      </Text>
      <Text size="sm">{`${t('shouldBeAt')}: ${[place, user].filter(Boolean).join(', ')}`}</Text>
      {foundAt && result === 'WRONG_PLACE' && (
        <Text size="sm">{`${t('foundAt')}: ${foundAt}`}</Text>
      )}
      {gatePassNo && <Text size="sm">{t('outside', { gatePassNo })}</Text>}
      {!isExpected && <Text size="sm">{t('notOnList')}</Text>}
      {scannedAt && (
        <Text size="sm" color="inkMuted">
          {[formatDateTime(scannedAt), item.scannedBy].filter(Boolean).join(', ')}
        </Text>
      )}
      <AuditResultBadge result={result ?? 'WAITING'} />
    </Card>
  );
}

const styles = StyleSheet.create({ card: { gap: 4 } });
