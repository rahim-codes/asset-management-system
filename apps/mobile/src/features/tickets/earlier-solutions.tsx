import { formatDate, type EarlierSolution, type TicketDetail } from '@ams/shared';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslations } from 'use-intl';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Section } from '@/components/ui/section';
import { Text } from '@/components/ui/text';
import { useCan } from '@/features/auth/session';
import { useColors } from '@/features/preferences/preferences-provider';
import { useLocalName } from '@/features/setup/use-master';
import { useEarlierSolutions } from './ticket-api';

const SHOWN = 2;

/** FR-41: how the same problem was solved before, for the person who repairs it now. */
export function EarlierSolutions({ ticket }: { ticket: TicketDetail }) {
  const t = useTranslations('tickets');
  const [showsAll, setShowsAll] = useState(false);
  const isUseful =
    useCan()('service_reports.edit') && !['RESOLVED', 'CLOSED'].includes(ticket.status);
  const { data = [] } = useEarlierSolutions(ticket.id, isUseful);
  if (!isUseful || data.length === 0) return null;
  const hidden = showsAll ? 0 : Math.max(0, data.length - SHOWN);
  return (
    <Section title={t('earlierSolutions')}>
      {data.slice(0, data.length - hidden).map((item) => (
        <Solution key={item.id} item={item} />
      ))}
      {hidden > 0 && (
        <Button
          variant="link"
          label={t('moreSolutions', { count: hidden })}
          onPress={() => setShowsAll(true)}
        />
      )}
    </Section>
  );
}

function Solution({ item }: { item: EarlierSolution }) {
  const t = useTranslations('tickets');
  const colors = useColors();
  const localName = useLocalName();
  return (
    <View style={[styles.item, { borderTopColor: colors.line }]}>
      <Text weight="bold">
        {item.asset.name}, {item.asset.assetCode}
      </Text>
      {item.isSameAsset && <Badge tone="good">{t('sameAsset')}</Badge>}
      {item.diagnosis && <Text color="inkMuted">{item.diagnosis}</Text>}
      {item.workDone && <Text>{item.workDone}</Text>}
      {item.parts.length > 0 && (
        <Text>
          {t('usedParts', { parts: item.parts.map((part) => localName(part)).join(', ') })}
        </Text>
      )}
      <Text size="sm" color="inkMuted">
        {[item.ticketNo, formatDate(item.finishedOn), item.technician].join(', ')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({ item: { borderTopWidth: 1, paddingTop: 12, gap: 4 } });
