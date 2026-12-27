'use client';

import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button, buttonStyles } from '@/components/ui/button';
import { useCan, useIsSuperAdmin } from '@/features/auth/use-session';
import { cn } from '@/lib/cn';
import { useErrorMessage } from '@/lib/use-error-message';
import { NewRoleDialog } from './new-role-dialog';
import { PermissionHeader } from './permission-header';
import { RoleEditor } from './role-editor';
import { useRoles } from './use-roles';

export function RolesScreen() {
  const t = useTranslations('users');
  const errorMessage = useErrorMessage();
  const can = useCan();
  const isSuperAdmin = useIsSuperAdmin();
  const { data: roles, error } = useRoles();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  // Opens on Asset Manager like the design, because Super Admin can not be changed.
  const selected = roles?.find((role) => role.id === selectedId) ?? roles?.[1] ?? roles?.[0];

  return (
    <>
      <PermissionHeader
        actions={
          <>
            {isSuperAdmin && (
              <Button variant="outline" onClick={() => setIsAdding(true)}>
                {t('newRole')}
              </Button>
            )}
            {can('users.add') && (
              <Link href="/permission/users?add=1" className={buttonStyles()}>
                {t('addUser')}
              </Link>
            )}
          </>
        }
      />
      {error && <Alert>{errorMessage(error)}</Alert>}
      {roles && selected && (
        <div className="grid items-start gap-6 lg:grid-cols-[14rem_minmax(0,1fr)]">
          <section>
            <h2 className="mb-3 text-lg font-bold">{t('roles')}</h2>
            <ul className="rounded-lg bg-surface p-2">
              {roles.map((role) => (
                <li key={role.id}>
                  <button
                    type="button"
                    aria-pressed={role.id === selected.id}
                    onClick={() => setSelectedId(role.id)}
                    className={cn(
                      'flex w-full items-center justify-between gap-3 rounded-md px-3 py-3 text-left text-[15px] font-semibold',
                      role.id === selected.id ? 'bg-brand text-on-brand' : 'hover:bg-surface-muted',
                    )}
                  >
                    {role.name}
                    <span className="font-normal tabular-nums">{role.userCount}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
          {/* The key drops unsaved changes when another role is opened. */}
          <RoleEditor key={selected.id} role={selected} />
        </div>
      )}
      {isAdding && roles && (
        <NewRoleDialog roles={roles} onClose={() => setIsAdding(false)} onCreated={setSelectedId} />
      )}
    </>
  );
}
