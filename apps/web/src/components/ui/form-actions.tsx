import { useTranslations } from 'next-intl';
import { Button } from './button';

interface FormActionsProps {
  isSaving: boolean;
  onCancel: () => void;
  saveLabel?: string;
}

export function FormActions({ isSaving, onCancel, saveLabel }: FormActionsProps) {
  const t = useTranslations('common');
  return (
    <div className="flex justify-end gap-2.5 pt-2">
      <Button variant="outline" onClick={onCancel}>
        {t('cancel')}
      </Button>
      <Button type="submit" isLoading={isSaving}>
        {saveLabel ?? t('save')}
      </Button>
    </div>
  );
}
