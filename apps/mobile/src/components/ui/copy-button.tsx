import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { useTranslations } from 'use-intl';
import { Button } from './button';

export function CopyButton({ value }: { value: string }) {
  const t = useTranslations('common');
  const [isCopied, setIsCopied] = useState(false);
  const copy = async () => setIsCopied(await Clipboard.setStringAsync(value));
  return (
    <Button
      variant="outline"
      label={isCopied ? t('copied') : t('copy')}
      onPress={() => void copy()}
    />
  );
}
