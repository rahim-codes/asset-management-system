import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslations } from 'use-intl';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmSheet } from '@/components/ui/confirm-sheet';
import { PageTitle } from '@/components/ui/page-title';
import { Screen } from '@/components/ui/screen';
import { useSavePreferences, useSignOut } from '@/features/auth/session';
import { UserCard } from '@/features/auth/user-card';
import { useWaitingItems } from '@/features/offline/use-outbox';
import { LanguagePicker, ThemePicker } from '@/features/preferences/preference-pickers';

export default function SettingsScreen() {
  const t = useTranslations();
  const save = useSavePreferences();
  const signOut = useSignOut();
  const waiting = useWaitingItems().length;
  const [isAsking, setIsAsking] = useState(false);
  return (
    <Screen>
      <PageTitle title={t('mobile.settings')} />
      <UserCard />
      <Card>
        <LanguagePicker onChange={save} />
        <ThemePicker onChange={save} />
      </Card>
      <Button
        variant="outline"
        label={t('password.link')}
        onPress={() => router.push('/change-password')}
      />
      <Button
        variant="danger"
        label={t('auth.signOut')}
        isLoading={signOut.isPending}
        onPress={() => (waiting > 0 ? setIsAsking(true) : signOut.mutate())}
      />
      {isAsking && (
        <ConfirmSheet
          title={t('mobile.signOutUnsent', { count: waiting })}
          confirmLabel={t('auth.signOut')}
          onConfirm={() => signOut.mutate()}
          onClose={() => setIsAsking(false)}
        />
      )}
    </Screen>
  );
}
