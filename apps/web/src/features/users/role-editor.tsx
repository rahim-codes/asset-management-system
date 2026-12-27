import {
  ALL_PERMISSIONS,
  DATA_SCOPES,
  type DataScope,
  type RoleInput,
  type RoleSummary,
} from '@ams/shared';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { SelectField } from '@/components/ui/select-field';
import { TextField } from '@/components/ui/text-field';
import { useIsSuperAdmin } from '@/features/auth/use-session';
import { useErrorMessage } from '@/lib/use-error-message';
import { DepartmentCheckboxes } from './department-checkboxes';
import { PermissionMatrix } from './permission-matrix';
import { useDeleteRole, useSaveRole } from './use-roles';

const toInput = ({ name, dataScope, requiresTwoFactor, permissions, departmentIds }: RoleSummary) =>
  ({ name, dataScope, requiresTwoFactor, permissions, departmentIds }) satisfies RoleInput;

export function RoleEditor({ role }: { role: RoleSummary }) {
  const t = useTranslations();
  const errorMessage = useErrorMessage();
  const isSuperAdmin = useIsSuperAdmin();
  const [draft, setDraft] = useState<RoleInput>(() => toInput(role));
  const [isDirty, setIsDirty] = useState(false);
  const save = useSaveRole();
  const remove = useDeleteRole();

  const isFixed = role.key === 'SUPER_ADMIN';
  const isReadOnly = isFixed || !isSuperAdmin;
  const error = save.error ?? remove.error;

  const change = (part: Partial<RoleInput>) => {
    setDraft((current) => ({ ...current, ...part }));
    setIsDirty(true);
  };
  const undo = () => {
    setDraft(toInput(role));
    setIsDirty(false);
    save.reset();
  };
  const confirmRemove = () => {
    if (window.confirm(t('users.deleteRoleConfirm', { name: role.name }))) remove.mutate(role.id);
  };

  return (
    <section className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-bold">{role.name}</h2>
        <p className="text-[15px] text-ink-muted">
          {t('users.count', { on: draft.permissions.length, all: ALL_PERMISSIONS.length })}
        </p>
      </div>
      {isReadOnly && (
        <p className="text-[15px] text-ink-muted">
          {t(isFixed ? 'users.superAdminFixed' : 'users.readOnly')}
        </p>
      )}
      <PermissionMatrix
        value={draft.permissions}
        disabled={isReadOnly}
        onChange={(permissions) => change({ permissions })}
      />
      <div className="flex flex-col gap-5 rounded-lg bg-surface p-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label={t('users.roleName')}
            value={draft.name}
            disabled={isReadOnly}
            onChange={(event) => change({ name: event.target.value })}
          />
          <SelectField
            label={t('users.canSee')}
            value={draft.dataScope}
            disabled={isReadOnly}
            onChange={(event) => change({ dataScope: event.target.value as DataScope })}
            options={DATA_SCOPES.map((value) => ({ value, label: t(`dataScope.${value}`) }))}
          />
        </div>
        {draft.dataScope === 'OWN' ? (
          <p className="text-[15px] text-ink-muted">{t('users.ownHint')}</p>
        ) : (
          <div className="flex flex-col gap-3">
            <p className="text-[15px] font-semibold">{t('users.departments')}</p>
            <DepartmentCheckboxes
              value={draft.departmentIds}
              allChecked={draft.dataScope === 'ALL'}
              disabled={isReadOnly}
              onChange={(departmentIds) => change({ departmentIds })}
            />
            {draft.dataScope === 'DEPARTMENT' && (
              <p className="text-sm text-ink-muted">{t('users.departmentHint')}</p>
            )}
          </div>
        )}
        <Checkbox
          label={t('users.twoFactor')}
          checked={draft.requiresTwoFactor}
          disabled={isReadOnly}
          onChange={(event) => change({ requiresTwoFactor: event.target.checked })}
        />
      </div>
      {error && <Alert>{errorMessage(error)}</Alert>}
      {!isReadOnly && (
        <div className="flex flex-wrap items-center justify-end gap-2.5">
          {save.isSuccess && !isDirty && <p role="status">{t('common.saved')}</p>}
          {!role.key && (
            <Button variant="danger" isLoading={remove.isPending} onClick={confirmRemove}>
              {t('users.deleteRole')}
            </Button>
          )}
          <Button variant="outline" disabled={!isDirty} onClick={undo}>
            {t('users.undo')}
          </Button>
          <Button
            disabled={!isDirty || !draft.name.trim()}
            isLoading={save.isPending}
            onClick={() =>
              save.mutate({ id: role.id, input: draft }, { onSuccess: () => setIsDirty(false) })
            }
          >
            {t('users.savePermission')}
          </Button>
        </div>
      )}
    </section>
  );
}
