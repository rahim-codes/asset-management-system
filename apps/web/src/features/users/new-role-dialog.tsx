import type { RoleSummary } from '@ams/shared';
import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Dialog } from '@/components/ui/dialog';
import { FormActions } from '@/components/ui/form-actions';
import { SelectField } from '@/components/ui/select-field';
import { TextField } from '@/components/ui/text-field';
import { useErrorMessage } from '@/lib/use-error-message';
import { useSaveRole } from './use-roles';

interface Props {
  roles: RoleSummary[];
  onClose: () => void;
  onCreated: (id: string) => void;
}

export function NewRoleDialog({ roles, onClose, onCreated }: Props) {
  const t = useTranslations();
  const errorMessage = useErrorMessage();
  const save = useSaveRole();
  const [name, setName] = useState('');
  const [sourceId, setSourceId] = useState('');

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const source = roles.find((role) => role.id === sourceId);
    save.mutate(
      {
        input: {
          name,
          dataScope: source?.dataScope ?? 'OWN',
          requiresTwoFactor: source?.requiresTwoFactor ?? false,
          permissions: source?.permissions ?? [],
          departmentIds: source?.departmentIds ?? [],
        },
      },
      {
        onSuccess: ({ id }) => {
          onCreated(id);
          onClose();
        },
      },
    );
  };

  return (
    <Dialog title={t('users.newRole')} onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        {save.isError && <Alert>{errorMessage(save.error)}</Alert>}
        <TextField
          label={t('users.roleName')}
          value={name}
          maxLength={60}
          required
          onChange={(event) => setName(event.target.value)}
        />
        <SelectField
          label={t('users.copyFrom')}
          value={sourceId}
          onChange={(event) => setSourceId(event.target.value)}
          placeholder={t('common.none')}
          options={roles.map((role) => ({ value: role.id, label: role.name }))}
        />
        <FormActions isSaving={save.isPending} onCancel={onClose} />
      </form>
    </Dialog>
  );
}
