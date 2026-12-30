import { useTranslations } from 'use-intl';
import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { ChangePasswordForm } from '@/features/auth/change-password-form';
import { useSignOut } from '@/features/auth/session';

/** The only screen that is open after signing in with a temporary password. */
export default function NewPasswordScreen() {
  const t = useTranslations('auth');
  const signOut = useSignOut();
  return (
    <Screen>
      <ChangePasswordForm isForced />
      <Button
        variant="link"
        label={t('signOut')}
        disabled={signOut.isPending}
        onPress={() => signOut.mutate()}
      />
    </Screen>
  );
}
