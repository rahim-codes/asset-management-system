import { formatMoney, type Dashboard } from '@ams/shared';
import { StyleSheet, View } from 'react-native';
import { useTranslations } from 'use-intl';
import { Section } from '@/components/ui/section';
import { Stats } from '@/components/ui/stats';
import { Text } from '@/components/ui/text';
import { useLocalName } from '@/features/setup/use-master';
import { useRunningLow } from '@/features/stock/stock-api';

interface AssetNumbersProps {
  assets: NonNullable<Dashboard['assets']>;
  repairCosts: Dashboard['repairCosts'];
}

export function AssetNumbers({ assets, repairCosts }: AssetNumbersProps) {
  const t = useTranslations();
  const { statusCounts } = assets;
  const thisMonth = repairCosts?.at(-1);
  return (
    <Section title={t('mobile.assets')}>
      <Stats
        items={[
          { label: t('dashboard.assetsInTotal'), value: formatMoney(assets.total) },
          { label: t('assetStatus.ACTIVE'), value: formatMoney(statusCounts.ACTIVE) },
          { label: t('assetStatus.UNDER_REPAIR'), value: formatMoney(statusCounts.UNDER_REPAIR) },
          {
            label: t('assets.damagedOrLost'),
            value: formatMoney(statusCounts.DAMAGED + statusCounts.LOST),
          },
          ...(thisMonth
            ? [
                {
                  label: t('dashboard.repairCostThisMonth'),
                  value: `৳${formatMoney(Math.round(Number(thisMonth.cost)))}`,
                },
              ]
            : []),
        ]}
      />
    </Section>
  );
}

const VISIBLE = 6;

/** FR-20: what the store must buy, the emptiest first. */
export function RunningLow() {
  const t = useTranslations('stock');
  const localName = useLocalName();
  const { data: parts = [] } = useRunningLow();
  if (parts.length === 0) return null;
  return (
    <Section title={t('runningLow')}>
      <Text color="dangerInk">{t('belowMinimum', { count: parts.length })}</Text>
      {parts.slice(0, VISIBLE).map((part) => (
        <View key={part.id} style={styles.line}>
          <Text weight="semibold" style={styles.name}>
            {localName(part)}
          </Text>
          <Text color="dangerInk">
            {t('quantityOf', { quantity: part.quantity, minimum: part.minimumStock })}
          </Text>
        </View>
      ))}
      {parts.length > VISIBLE && (
        <Text color="inkMuted">{t('moreLow', { count: parts.length - VISIBLE })}</Text>
      )}
    </Section>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  name: { flexShrink: 1 },
});
