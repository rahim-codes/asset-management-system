'use client';

import type { UserRow } from '@ams/shared';
import { useTranslations } from 'next-intl';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Pagination } from '@/components/ui/pagination';
import { SelectField } from '@/components/ui/select-field';
import { TextField } from '@/components/ui/text-field';
import { useCan } from '@/features/auth/use-session';
import { formatDateTime } from '@/lib/format';
import { useErrorMessage } from '@/lib/use-error-message';
import { useListQuery } from '@/lib/use-list-query';
import { PermissionHeader } from './permission-header';
import { TemporaryPasswordDialog } from './temporary-password-dialog';
import { useRoles } from './use-roles';
import { UserForm } from './user-form';

export function UsersScreen() {
  const t = useTranslations();
  const errorMessage = useErrorMessage();
  const can = useCan();
  const router = useRouter();
  const opensForm = useSearchParams().has('add');
  const { data: roles = [] } = useRoles();
  const [roleId, setRoleId] = useState('');
  const { rows, error, search, setSearch, resetPage, pagination } = useListQuery<UserRow>(
    '/users',
    { roleId },
  );
  const [editing, setEditing] = useState<UserRow | 'new' | null>(opensForm ? 'new' : null);
  const [password, setPassword] = useState<string | null>(null);

  const closeForm = () => {
    setEditing(null);
    if (opensForm) router.replace('/permission/users');
  };

  const columns: Column<UserRow>[] = [
    {
      key: 'user',
      header: t('users.user'),
      render: (user) => <span className="font-semibold">{user.name}</span>,
    },
    {
      key: 'login',
      header: t('users.login'),
      render: (user) => [user.email, user.phone].filter(Boolean).join(', '),
    },
    { key: 'role', header: t('users.role'), render: (user) => user.role.name },
    {
      key: 'lastLogin',
      header: t('users.lastLogin'),
      render: (user) => (user.lastLoginAt ? formatDateTime(user.lastLoginAt) : t('users.never')),
    },
    {
      key: 'status',
      header: t('users.status'),
      render: (user) => (
        <Badge tone={user.isActive ? 'good' : 'neutral'}>
          {t(user.isActive ? 'common.active' : 'common.inactive')}
        </Badge>
      ),
    },
    {
      key: 'edit',
      header: '',
      align: 'right',
      render: (user) =>
        can('users.edit') && (
          <Button variant="link" size="inline" onClick={() => setEditing(user)}>
            {t('common.edit')}
            <span className="sr-only"> {user.name}</span>
          </Button>
        ),
    },
  ];

  return (
    <>
      <PermissionHeader
        actions={
          can('users.add') && (
            <Button onClick={() => setEditing('new')}>{t('users.addUser')}</Button>
          )
        }
      />
      <div className="mb-4 grid gap-4 sm:grid-cols-[2fr_1fr]">
        <TextField
          type="search"
          label={t('common.search')}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <SelectField
          label={t('users.role')}
          value={roleId}
          placeholder={t('users.allRoles')}
          options={roles.map((role) => ({ value: role.id, label: role.name }))}
          onChange={(event) => {
            setRoleId(event.target.value);
            resetPage();
          }}
        />
      </div>
      {error ? <Alert>{errorMessage(error)}</Alert> : <DataTable columns={columns} rows={rows} />}
      <Pagination {...pagination} />
      {editing && (
        <UserForm
          user={editing === 'new' ? null : editing}
          onClose={closeForm}
          onPassword={(value) => {
            closeForm();
            setPassword(value);
          }}
        />
      )}
      {password && (
        <TemporaryPasswordDialog password={password} onClose={() => setPassword(null)} />
      )}
    </>
  );
}
