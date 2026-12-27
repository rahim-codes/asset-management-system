'use client';

import type { BudgetsInput, BudgetYear } from '@ams/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { PageHeader } from '@/components/layout/page-header';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { DataTable } from '@/components/ui/data-table';
import { controlStyles } from '@/components/ui/field';
import { SelectField } from '@/components/ui/select-field';
import { api } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { formatMoney, formatMonth } from '@/lib/format';
import { useErrorMessage } from '@/lib/use-error-message';
import { SetupTabs } from './setup-tabs';

const PATH = '/budgets';

/** FR-40: what each department may spend on repairs in one budget year. */
export function BudgetsScreen() {
  const t = useTranslations();
  const errorMessage = useErrorMessage();
  const [chosen, setChosen] = useState<number | null>(null);
  const current = useBudgets(null);
  const shown = useBudgets(chosen);
  const { data } = shown;
  const thisYear = current.data?.year;
  const error = current.error ?? shown.error;
  return (
    <>
      <PageHeader title={t('setup.title')} description={t('budgets.hint')} />
      <SetupTabs />
      {error && <Alert>{errorMessage(error)}</Alert>}
      {current.data && thisYear !== undefined && (
        <div className="mb-5 max-w-xs">
          <SelectField
            label={t('budgets.year')}
            value={String(chosen ?? thisYear)}
            onChange={(event) => setChosen(Number(event.target.value))}
            options={[thisYear - 1, thisYear, thisYear + 1].map((year) => ({
              value: String(year),
              label: yearLabel(current.data, year),
            }))}
          />
        </div>
      )}
      {!data && !error && <p role="status">{t('common.loading')}</p>}
      {/* New fields for each year, or the amounts of the last one would stay. */}
      {data && <BudgetForm key={data.year} budgets={data} />}
    </>
  );
}

function useBudgets(year: number | null) {
  return useQuery({
    queryKey: [PATH, year],
    queryFn: () => api<BudgetYear>(year === null ? PATH : `${PATH}/${year}`),
  });
}

/** "Jul 2026 – Jun 2027": the months of the loaded year, moved to another one. */
function yearLabel({ year, from, to }: BudgetYear, wanted: number): string {
  const move = (day: string) =>
    formatMonth(`${Number(day.slice(0, 4)) + wanted - year}${day.slice(4, 7)}-01`);
  return `${move(from)} – ${move(to)}`;
}

function BudgetForm({ budgets }: { budgets: BudgetYear }) {
  const t = useTranslations();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const [amounts, setAmounts] = useState(() =>
    Object.fromEntries(budgets.items.map((row) => [row.departmentId, row.amount ?? ''])),
  );
  const save = useMutation({
    mutationFn: (body: BudgetsInput) =>
      api<BudgetYear>(`${PATH}/${budgets.year}`, { method: 'PUT', body }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [PATH] }),
  });
  const isWrong = (text: string) => !/^\d{0,12}(\.\d{0,2})?$/.test(text.trim());
  const hasProblem = Object.values(amounts).some(isWrong);
  const total = (values: string[]) =>
    formatMoney(values.reduce((sum, value) => sum + (Number(value) || 0), 0));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (hasProblem) return;
    save.mutate({
      items: Object.entries(amounts).map(([departmentId, amount]) => ({
        departmentId,
        amount: amount.trim() === '' ? null : Number(amount),
      })),
    });
  };
  return (
    <form noValidate onSubmit={submit}>
      <DataTable
        rows={budgets.items.map((row) => ({ ...row, id: row.departmentId }))}
        columns={[
          {
            key: 'department',
            header: t('common.department'),
            render: ({ department }) => <b>{department}</b>,
          },
          {
            key: 'spent',
            header: t('budgets.spent'),
            align: 'right',
            render: ({ spent }) => `৳${formatMoney(spent)}`,
          },
          {
            key: 'amount',
            header: t('budgets.amount'),
            align: 'right',
            render: ({ id, department }) => (
              <input
                aria-label={t('budgets.amountOf', { department })}
                aria-invalid={isWrong(amounts[id] ?? '')}
                inputMode="decimal"
                className={cn(controlStyles, 'ml-auto w-24 px-2 text-right sm:w-40 sm:px-3')}
                value={amounts[id] ?? ''}
                onChange={(event) => {
                  const { value } = event.target;
                  save.reset();
                  setAmounts((all) => ({ ...all, [id]: value }));
                }}
              />
            ),
          },
        ]}
        footer={[
          t('budgets.total'),
          `৳${total(budgets.items.map(({ spent }) => spent))}`,
          `৳${total(Object.values(amounts))}`,
        ]}
      />
      <div className="mt-5 flex flex-wrap items-center justify-end gap-4">
        {hasProblem && <Alert>{t('budgets.wrongAmount')}</Alert>}
        {save.isError && <Alert>{errorMessage(save.error)}</Alert>}
        {save.isSuccess && <p role="status">{t('common.saved')}</p>}
        <Button type="submit" isLoading={save.isPending}>
          {t('common.save')}
        </Button>
      </div>
    </form>
  );
}
