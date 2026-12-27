'use client';

import { IMPORT_COLUMNS, type ImportResult } from '@ams/shared';
import { useMutation } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { PageHeader } from '@/components/layout/page-header';
import { Alert } from '@/components/ui/alert';
import { Button, buttonStyles } from '@/components/ui/button';
import { DataTable } from '@/components/ui/data-table';
import { FileButton } from '@/components/ui/file-button';
import { MAX_LINKED_STICKERS } from '@/features/stickers/use-chosen-assets';
import { api } from '@/lib/api-client';
import { useErrorMessage } from '@/lib/use-error-message';
import { ASSETS_PATH, stickerPage, useRefreshAssets } from './asset-api';

const SHOWN_ERRORS = 200;

const send = (file: File, isSaving: boolean) => {
  const body = new FormData();
  body.append('file', file);
  return api<ImportResult>(`${ASSETS_PATH}/import${isSaving ? '?save=true' : ''}`, {
    method: 'POST',
    body,
  });
};

export function ImportScreen() {
  const t = useTranslations('importer');
  const tAssets = useTranslations('assets');
  const errorMessage = useErrorMessage();
  const refresh = useRefreshAssets();
  const check = useMutation({
    mutationFn: async (file: File) => ({ file, result: await send(file, false) }),
  });
  const save = useMutation({ mutationFn: (file: File) => send(file, true), onSuccess: refresh });
  const error = save.error ?? check.error;
  const checked = check.data;

  return (
    <>
      <p className="mb-2">
        <Link href="/assets" className={buttonStyles({ variant: 'link', size: 'inline' })}>
          {tAssets('back')}
        </Link>
      </p>
      <PageHeader title={t('title')} description={t('hint')} />
      <div className="flex flex-col gap-5">
        <Step title={t('step1')}>
          <p className="text-[15px] text-ink-muted">{t('step1Hint')}</p>
          {/* A normal link: the browser saves the file with its own name. */}
          <a
            href={`/api${ASSETS_PATH}/import/template`}
            className={buttonStyles({ variant: 'outline' })}
          >
            {t('template')}
          </a>
        </Step>
        {!save.data && (
          <Step title={t('step2')}>
            <FileButton
              accept=".xlsx"
              disabled={check.isPending || save.isPending}
              onChoose={(file) => {
                save.reset();
                check.mutate(file);
              }}
            >
              {t('choose')}
            </FileButton>
            {check.isPending && <p role="status">{t('checking')}</p>}
            {checked && <p className="text-[15px]">{checked.file.name}</p>}
          </Step>
        )}
        {error && <Alert>{errorMessage(error)}</Alert>}
        {checked && !save.data && !check.isPending && (
          <Step title={t('step3')}>
            <Counts result={checked.result} />
            {checked.result.goodRows > 0 && (
              <Button isLoading={save.isPending} onClick={() => save.mutate(checked.file)}>
                {t('save', { count: checked.result.goodRows })}
              </Button>
            )}
            <ErrorTable result={checked.result} />
          </Step>
        )}
        {save.data && (
          <Step title={t('done', { count: save.data.createdCodes.length })}>
            <div className="flex flex-wrap gap-2.5">
              <Link
                href={stickerPage(save.data.createdCodes.slice(0, MAX_LINKED_STICKERS))}
                className={buttonStyles()}
              >
                {t('print')}
              </Link>
              <Button
                variant="outline"
                onClick={() => {
                  save.reset();
                  check.reset();
                }}
              >
                {t('another')}
              </Button>
            </div>
            <ErrorTable result={save.data} />
          </Step>
        )}
      </div>
    </>
  );
}

function Step({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col items-start gap-4 rounded-lg bg-surface p-6">
      <h2 className="text-lg font-bold">{title}</h2>
      {children}
    </section>
  );
}

function Counts({ result: { goodRows, badRows } }: { result: ImportResult }) {
  const t = useTranslations('importer');
  return (
    <p className="text-[15px] font-semibold">
      <span className="text-brand-ink">{t('good', { count: goodRows })}</span>
      {badRows > 0 && <span className="ml-5 text-danger-ink">{t('bad', { count: badRows })}</span>}
    </p>
  );
}

function ErrorTable({ result: { errors } }: { result: ImportResult }) {
  const t = useTranslations('importer');
  if (errors.length === 0) return null;
  return (
    <div className="w-full">
      <p className="mb-2 text-[15px] text-ink-muted">{t('badHint')}</p>
      <DataTable
        columns={[
          { key: 'row', header: t('row'), render: (error) => error.row },
          {
            key: 'column',
            header: t('column'),
            render: (error) => IMPORT_COLUMNS[error.column],
          },
          { key: 'value', header: t('value'), render: (error) => error.value },
          {
            key: 'problem',
            header: t('problem'),
            render: (error) => t(`problems.${error.problem}`),
          },
        ]}
        rows={errors
          .slice(0, SHOWN_ERRORS)
          .map((error) => ({ ...error, id: `${error.row}-${error.column}` }))}
      />
      {errors.length > SHOWN_ERRORS && (
        <p className="mt-2 text-[15px]">{t('more', { count: errors.length - SHOWN_ERRORS })}</p>
      )}
    </div>
  );
}
