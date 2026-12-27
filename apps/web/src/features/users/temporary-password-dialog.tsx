import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';

export function TemporaryPasswordDialog({
  password,
  onClose,
}: {
  password: string;
  onClose: () => void;
}) {
  const t = useTranslations();
  const [isCopied, setIsCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(password);
    setIsCopied(true);
  };
  return (
    <Dialog title={t('users.tempTitle')} onClose={onClose}>
      <p>{t('users.tempHint')}</p>
      <p className="my-5 rounded-lg bg-surface-muted p-4 text-center text-2xl font-bold tracking-wide select-all">
        {password}
      </p>
      <div className="flex justify-end gap-2.5">
        <Button variant="outline" onClick={copy}>
          {t(isCopied ? 'common.copied' : 'common.copy')}
        </Button>
        <Button onClick={onClose}>{t('common.done')}</Button>
      </div>
    </Dialog>
  );
}
