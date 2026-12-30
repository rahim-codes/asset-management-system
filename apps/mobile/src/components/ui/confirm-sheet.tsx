import { useTranslations } from 'use-intl';
import { Button } from './button';
import { Sheet } from './sheet';

interface ConfirmSheetProps {
  title: string;
  confirmLabel: string;
  onConfirm: () => void;
  onClose: () => void;
}

/** Asks once more before something is gone. */
export function ConfirmSheet({ title, confirmLabel, onConfirm, onClose }: ConfirmSheetProps) {
  const t = useTranslations('common');
  return (
    <Sheet title={title} onClose={onClose}>
      <Button
        variant="danger"
        label={confirmLabel}
        onPress={() => {
          onConfirm();
          onClose();
        }}
      />
      <Button variant="link" label={t('back')} onPress={onClose} />
    </Sheet>
  );
}
