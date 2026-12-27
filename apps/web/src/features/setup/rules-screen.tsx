'use client';

import { settingsSchema, type CompanySettings } from '@ams/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useForm } from 'react-hook-form';
import type { z } from 'zod';
import { PageHeader } from '@/components/layout/page-header';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { SelectField } from '@/components/ui/select-field';
import { TextField } from '@/components/ui/text-field';
import { api } from '@/lib/api-client';
import { formatMonthName } from '@/lib/format';
import { useErrorMessage } from '@/lib/use-error-message';
import { useFieldError } from '@/lib/use-field-error';
import { SetupTabs } from './setup-tabs';

const PATH = '/settings';

const GROUPS = {
  tickets: ['urgentTicketHours', 'normalTicketHours', 'approvalLimit', 'autoCloseDays'],
  alerts: ['replaceCostPercent', 'replaceRepairCount', 'warrantyAlertDays'],
  reports: ['budgetStartMonth', 'summaryEmails'],
} as const satisfies Record<string, readonly (keyof CompanySettings)[]>;

export function RulesScreen() {
  const t = useTranslations();
  const errorMessage = useErrorMessage();
  const { data, error } = useQuery({
    queryKey: [PATH],
    queryFn: () => api<CompanySettings>(PATH),
  });
  return (
    <>
      <PageHeader title={t('setup.title')} description={t('rules.hint')} />
      <SetupTabs />
      {error && <Alert>{errorMessage(error)}</Alert>}
      {data && <RulesForm settings={data} />}
    </>
  );
}

function RulesForm({ settings }: { settings: CompanySettings }) {
  const t = useTranslations();
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const { register, handleSubmit, formState, getValues, reset } = useForm({
    resolver: zodResolver(settingsSchema),
    defaultValues: settings as z.input<typeof settingsSchema>,
  });
  const fieldError = useFieldError(formState.errors, getValues);
  const save = useMutation({
    mutationFn: (body: CompanySettings) => api<CompanySettings>(PATH, { method: 'PUT', body }),
    onSuccess: (saved) => {
      queryClient.setQueryData([PATH], saved);
      reset(saved);
    },
  });
  const months = Array.from({ length: 12 }, (_, index) => ({
    value: String(index + 1),
    label: formatMonthName(index + 1, locale),
  }));
  const hints = {
    approvalLimit: t('rules.approvalLimitHint'),
    autoCloseDays: t('rules.autoCloseDaysHint'),
    summaryEmails: t('rules.summaryEmailsHint'),
  } as Partial<Record<keyof CompanySettings, string>>;

  return (
    <form noValidate onSubmit={handleSubmit((values) => save.mutate(values))}>
      <div className="grid items-start gap-5 lg:grid-cols-2">
        {(['tickets', 'alerts', 'reports'] as const).map((group) => (
          <section key={group} className="flex flex-col gap-4 rounded-lg bg-surface p-6">
            <h2 className="text-lg font-bold">{t(`rules.${group}`)}</h2>
            {GROUPS[group].map((key) =>
              key === 'budgetStartMonth' ? (
                <SelectField
                  key={key}
                  label={t('rules.budgetStartMonth')}
                  error={fieldError(key)}
                  options={months}
                  {...register(key)}
                />
              ) : (
                <TextField
                  key={key}
                  label={t(`rules.${key}`)}
                  hint={hints[key]}
                  error={fieldError(key)}
                  inputMode={key === 'summaryEmails' ? 'email' : 'numeric'}
                  {...register(key)}
                />
              ),
            )}
          </section>
        ))}
      </div>
      <div className="mt-5 flex items-center justify-end gap-4">
        {save.isError && <Alert>{errorMessage(save.error)}</Alert>}
        {save.isSuccess && !formState.isDirty && <p role="status">{t('common.saved')}</p>}
        <Button type="submit" isLoading={save.isPending}>
          {t('common.save')}
        </Button>
      </div>
    </form>
  );
}
