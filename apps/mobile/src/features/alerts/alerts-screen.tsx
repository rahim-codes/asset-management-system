import { formatDateTime, type AppAlert } from '@ams/shared';
import { router } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';
import { useTranslations } from 'use-intl';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { QueryState } from '@/components/ui/query-state';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { screenOf, useAppAlerts, useReadOnLeave } from './alert-api';

/** MB-09: what happened to the tickets and requests of this user, the newest first. */
export function AlertsScreen() {
  const t = useTranslations('mobile');
  const alerts = useAppAlerts();
  useReadOnLeave();
  return (
    <Screen hasHeader onRefresh={() => alerts.refetch()}>
      {!alerts.data && <QueryState query={alerts} />}
      {alerts.data?.items.length === 0 && <Text color="inkMuted">{t('noAlerts')}</Text>}
      {alerts.data?.items.map((alert) => (
        <AlertCard key={alert.id} alert={alert} />
      ))}
    </Screen>
  );
}

function AlertCard({ alert }: { alert: AppAlert }) {
  const t = useTranslations('mobile');
  const screen = screenOf(alert.path);
  return (
    <Pressable
      accessibilityRole={screen ? 'button' : undefined}
      disabled={!screen}
      onPress={() => screen && router.push(screen)}
      style={({ pressed }) => pressed && styles.pressed}
    >
      <Card style={styles.card}>
        <Text size="sm" color="inkMuted">
          {formatDateTime(alert.createdAt)}
        </Text>
        <Text weight="bold">{alert.subject}</Text>
        {alert.body !== '' && <Text color="inkMuted">{alert.body}</Text>}
        {!alert.isRead && <Badge tone="good">{t('newAlert')}</Badge>}
      </Card>
    </Pressable>
  );
}

const styles = StyleSheet.create({ card: { gap: 4 }, pressed: { opacity: 0.7 } });
