import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { FormActions } from '@/components/ui/form-actions';
import { TextArea } from '@/components/ui/text-area';
import { useErrorMessage } from '@/lib/use-error-message';
import { useControlStep } from './control-api';

/** Yes, or no with a reason. The same for a transfer and a scrap. */
export function DecisionButtons({ path, label }: { path: string; label: string }) {
  const t = useTranslations('control');
  const errorMessage = useErrorMessage();
  const [isRefusing, setIsRefusing] = useState(false);
  const approve = useControlStep(`${path}/decide`);
  return (
    <>
      <Button isLoading={approve.isPending} onClick={() => approve.mutate({ isApproved: true })}>
        {t('approve')}
        <span className="sr-only"> {label}</span>
      </Button>
      <Button variant="danger" onClick={() => setIsRefusing(true)}>
        {t('reject')}
        <span className="sr-only"> {label}</span>
      </Button>
      {approve.isError && <Alert>{errorMessage(approve.error)}</Alert>}
      {isRefusing && (
        <RefuseDialog path={path} label={label} onClose={() => setIsRefusing(false)} />
      )}
    </>
  );
}

function RefuseDialog({
  path,
  label,
  onClose,
}: {
  path: string;
  label: string;
  onClose: () => void;
}) {
  const t = useTranslations('control');
  const errorMessage = useErrorMessage();
  const [note, setNote] = useState('');
  const refuse = useControlStep(`${path}/decide`, { onDone: onClose });
  return (
    <Dialog title={t('rejectTitle', { label })} onClose={onClose}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          refuse.mutate({ isApproved: false, note });
        }}
      >
        {refuse.isError && <Alert>{errorMessage(refuse.error)}</Alert>}
        <TextArea
          required
          maxLength={500}
          label={t('rejectReason')}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
        <FormActions isSaving={refuse.isPending} onCancel={onClose} saveLabel={t('reject')} />
      </form>
    </Dialog>
  );
}

/** One button for a step that needs no more questions. */
export function StepButton({
  path,
  text,
  label,
  variant = 'primary',
}: {
  path: string;
  text: string;
  /** Tells screen readers which row it belongs to. */
  label: string;
  variant?: 'primary' | 'outline';
}) {
  const errorMessage = useErrorMessage();
  const step = useControlStep(path);
  return (
    <>
      <Button variant={variant} isLoading={step.isPending} onClick={() => step.mutate()}>
        {text}
        <span className="sr-only"> {label}</span>
      </Button>
      {step.isError && <Alert>{errorMessage(step.error)}</Alert>}
    </>
  );
}
