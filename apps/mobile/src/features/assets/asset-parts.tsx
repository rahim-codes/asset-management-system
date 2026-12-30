import {
  ASSET_STATUS_TONES,
  formatDate,
  formatMoney,
  today,
  type AssetDetail,
  type AssetRepairs,
} from '@ams/shared';
import { StyleSheet, View } from 'react-native';
import { useTranslations } from 'use-intl';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Facts } from '@/components/ui/facts';
import { Section } from '@/components/ui/section';
import { Text } from '@/components/ui/text';
import { useColors } from '@/features/preferences/preferences-provider';
import { useLocalName } from '@/features/setup/use-master';

export function AssetHeading({ asset }: { asset: AssetDetail }) {
  const t = useTranslations('assetStatus');
  return (
    <View style={styles.heading}>
      <Text size="xl" weight="bold" accessibilityRole="header">
        {asset.name}
      </Text>
      <Text weight="semibold" color="brandInk">
        {asset.assetCode}
      </Text>
      <Text color="inkMuted">
        {[asset.department.name, asset.location?.name].filter(Boolean).join(', ')}
      </Text>
      <Badge tone={ASSET_STATUS_TONES[asset.status]}>{t(asset.status)}</Badge>
    </View>
  );
}

export function AssetInformation({ asset }: { asset: AssetDetail }) {
  const t = useTranslations('assets');
  const localName = useLocalName();
  const ends = (day: string | null) =>
    day && t(day < today() ? 'warrantyEnded' : 'warrantyEnds', { date: formatDate(day) });
  const usedBy =
    asset.employee?.name ??
    (asset.status === 'IN_STOCK' ? t('nobody') : `${asset.department.name}, ${t('shared')}`);
  return (
    <Section title={t('information')}>
      <Facts
        rows={[
          [t('category'), localName(asset.category)],
          [t('brand'), asset.brand],
          [t('model'), asset.model],
          [t('serialNo'), asset.serialNo],
          [t('usedBy'), usedBy],
          [t('branch'), asset.branch.name],
          [t('supplier'), asset.supplier?.name],
          [t('purchased'), asset.purchaseDate && formatDate(asset.purchaseDate)],
          [t('price'), asset.purchasePrice && formatMoney(asset.purchasePrice)],
          [t('warranty'), ends(asset.warrantyEnd)],
          [
            t('amc'),
            asset.amcEnd &&
              [ends(asset.amcEnd), asset.amcSupplier?.name].filter(Boolean).join(', '),
          ],
          [t('nextService'), asset.nextServiceOn && formatDate(asset.nextServiceOn)],
          [t('partOf'), asset.parent?.name],
          [t('parts'), asset.children.map(({ name }) => name).join(', ')],
        ]}
      />
    </Section>
  );
}

/** SRS section 6: too expensive or too often broken. */
export function ReplacementAdvice({
  asset,
  repairs,
}: {
  asset: AssetDetail;
  repairs: AssetRepairs;
}) {
  const t = useTranslations('repairs');
  const { costPercent, repairLimit, isCostHigh, isRepairedOften } = repairs.advice;
  if (asset.status === 'SCRAPPED' || (!isCostHigh && !isRepairedOften)) return null;
  const lines = [
    `${t('thinkAboutReplacing')}.`,
    costPercent !== null &&
      t('costShare', {
        percent: costPercent,
        cost: formatMoney(repairs.repairCost),
        price: formatMoney(asset.purchasePrice ?? 0),
      }),
    t('timesInYear', { count: repairs.repairsLastYear, limit: repairLimit }),
  ];
  return <Alert>{lines.filter(Boolean).join('\n')}</Alert>;
}

export function RepairHistory({ repairs }: { repairs: AssetRepairs }) {
  const t = useTranslations();
  const colors = useColors();
  const localName = useLocalName();
  return (
    <Section title={t('assets.repairHistory')}>
      {repairs.repairs.length === 0 && <Text color="inkMuted">{t('assets.noRepairs')}</Text>}
      {repairs.repairs.map((row) => (
        <View key={row.id} style={[styles.repair, { borderTopColor: colors.line }]}>
          <View style={styles.line}>
            <Text size="sm" color="inkMuted">
              {formatDate(row.finishedAt)}
            </Text>
            <Text size="sm" weight="semibold">
              ৳{formatMoney(row.cost)}
            </Text>
          </View>
          <Text weight="semibold">{localName(row.problem)}</Text>
          {row.workDone && <Text>{row.workDone}</Text>}
          <Text size="sm" color="inkMuted">
            {row.technician}
          </Text>
        </View>
      ))}
    </Section>
  );
}

const styles = StyleSheet.create({
  heading: { gap: 4 },
  repair: { borderTopWidth: 1, paddingTop: 12, gap: 2 },
  line: { flexDirection: 'row', justifyContent: 'space-between' },
});
