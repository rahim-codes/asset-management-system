import type { UseQueryResult } from '@tanstack/react-query';
import { ActivityIndicator } from 'react-native';
import { useTranslations } from 'use-intl';
import { useColors } from '@/features/preferences/preferences-provider';
import { useErrorMessage } from '@/lib/use-error-message';
import { Alert } from './alert';
import { Button } from './button';

/** What to show while there is nothing yet: the turning wheel, or the problem and a second try. */
export function QueryState({ query }: { query: UseQueryResult<unknown> }) {
  const t = useTranslations('common');
  const colors = useColors();
  const errorMessage = useErrorMessage();
  if (query.isLoading) {
    return (
      <ActivityIndicator size="large" color={colors.brandInk} accessibilityLabel={t('loading')} />
    );
  }
  if (!query.error) return null;
  return (
    <>
      <Alert>{errorMessage(query.error)}</Alert>
      <Button
        variant="outline"
        label={t('retry')}
        isLoading={query.isFetching}
        onPress={() => void query.refetch()}
      />
    </>
  );
}
