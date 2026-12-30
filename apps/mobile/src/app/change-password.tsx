import { router } from 'expo-router';
import { useTranslations } from 'use-intl';
import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { ChangePasswordForm } from '@/features/auth/change-password-form';

export default function ChangePasswordScreen() {
  const t = useTranslations('common');
  return (
    <Screen>
      <ChangePasswordForm />
      <Button variant="link" label={t('back')} onPress={() => router.back()} />
    </Screen>
  );
}
