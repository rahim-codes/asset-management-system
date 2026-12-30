import { useTranslations } from 'use-intl';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { useErrorMessage } from '@/lib/use-error-message';
import { useSession, useSignOut } from './session';

/** The app started, but the server could not say who is signed in. */
export function ServerUnreachable() {
  const t = useTranslations();
  const errorMessage = useErrorMessage();
  const session = useSession();
  const signOut = useSignOut();
  return (
    <Screen>
      {session.error && <Alert>{errorMessage(session.error)}</Alert>}
      <Button
        label={t('common.retry')}
        isLoading={session.isFetching}
        onPress={() => void session.refetch()}
      />
      <Button
        variant="link"
        label={t('auth.signOut')}
        disabled={signOut.isPending}
        onPress={() => signOut.mutate()}
      />
    </Screen>
  );
}
