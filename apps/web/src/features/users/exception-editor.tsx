import {
  PERMISSION_ACTIONS,
  PERMISSION_MODULES,
  permissionKey,
  type PermissionAction,
  type PermissionModule,
  type UserInput,
} from '@ams/shared';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { SelectField } from '@/components/ui/select-field';

type Exceptions = UserInput['overrides'];

interface Props {
  value: Exceptions;
  onChange: (value: Exceptions) => void;
}

/** Permissions one user gets or loses, whatever the role says. */
export function ExceptionEditor({ value, onChange }: Props) {
  const t = useTranslations();
  const [module, setModule] = useState<PermissionModule>('assets');
  const [action, setAction] = useState<PermissionAction>('view');

  const without = (permission: string) => value.filter((row) => row.permission !== permission);
  const add = (allowed: boolean) => {
    const permission = permissionKey(module, action);
    onChange([...without(permission), { permission, allowed }]);
  };
  const describe = (permission: string) => {
    const [moduleName, actionName] = permission.split('.') as [PermissionModule, PermissionAction];
    return `${t(`modules.${moduleName}`)}: ${t(`actions.${actionName}`)}`;
  };

  return (
    <fieldset className="flex flex-col gap-3 rounded-lg border border-line p-4">
      <legend className="px-1 text-[15px] font-semibold">{t('users.exceptions')}</legend>
      <p className="text-sm text-ink-muted">{t('users.exceptionsHint')}</p>
      {value.map(({ permission, allowed }) => (
        <div key={permission} className="flex items-center gap-3 text-[15px]">
          <Badge tone={allowed ? 'good' : 'warn'}>
            {t(allowed ? 'users.allow' : 'users.deny')}
          </Badge>
          <span className="flex-1">{describe(permission)}</span>
          <Button variant="link" size="inline" onClick={() => onChange(without(permission))}>
            {t('users.remove')}
          </Button>
        </div>
      ))}
      <div className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto_auto]">
        <SelectField
          label={t('users.module')}
          value={module}
          onChange={(event) => setModule(event.target.value as PermissionModule)}
          options={PERMISSION_MODULES.map((key) => ({ value: key, label: t(`modules.${key}`) }))}
        />
        <SelectField
          label={t('users.permission')}
          value={action}
          onChange={(event) => setAction(event.target.value as PermissionAction)}
          options={PERMISSION_ACTIONS.map((key) => ({ value: key, label: t(`actions.${key}`) }))}
        />
        <Button variant="outline" className="h-11" onClick={() => add(true)}>
          {t('users.allow')}
        </Button>
        <Button variant="danger" className="h-11" onClick={() => add(false)}>
          {t('users.deny')}
        </Button>
      </div>
    </fieldset>
  );
}
