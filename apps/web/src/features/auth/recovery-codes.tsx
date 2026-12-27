import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { FormHeader } from './form-header';

export function RecoveryCodes({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  const t = useTranslations('twoFactor');
  const [isSaved, setIsSaved] = useState(false);
  const [isCopied, setIsCopied] = useState(false);

  const copy = async () => {
    await navigator.clipboard.writeText(codes.join('\n'));
    setIsCopied(true);
  };

  return (
    <div className="flex flex-col gap-5">
      <FormHeader title={t('codesTitle')} hint={t('codesHint')} />
      <ul className="grid grid-cols-2 gap-x-6 gap-y-2 rounded-lg bg-surface-muted p-5 font-semibold tabular-nums">
        {codes.map((code) => (
          <li key={code}>{code}</li>
        ))}
      </ul>
      <Button variant="outline" onClick={copy}>
        {isCopied ? t('copied') : t('copy')}
      </Button>
      <Checkbox
        label={t('saved')}
        checked={isSaved}
        onChange={(event) => setIsSaved(event.target.checked)}
      />
      <Button size="lg" disabled={!isSaved} onClick={onDone}>
        {t('continue')}
      </Button>
    </div>
  );
}
