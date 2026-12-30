import { assetCodeOf } from '@ams/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslations } from 'use-intl';
import { Button } from '@/components/ui/button';
import { PageTitle } from '@/components/ui/page-title';
import { Screen } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { StickerCamera } from '@/features/scan/sticker-camera';

/** MB-03. */
export default function ScanScreen() {
  const t = useTranslations('mobile');
  const [text, setText] = useState('');
  const open = (scanned: string) => {
    const code = assetCodeOf(scanned);
    if (!code) return;
    setText('');
    router.push({ pathname: '/asset/[code]', params: { code } });
  };
  return (
    <Screen>
      <PageTitle title={t('scan')} hint={t('scanHint')} />
      <StickerCamera onRead={open} />
      <TextField
        label={t('codeOnSticker')}
        value={text}
        onChangeText={setText}
        autoCapitalize="characters"
        autoCorrect={false}
        returnKeyType="search"
        onSubmitEditing={() => open(text)}
      />
      <Button label={t('find')} disabled={!text.trim()} onPress={() => open(text)} />
    </Screen>
  );
}
