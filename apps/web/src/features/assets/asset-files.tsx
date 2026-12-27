import type { AssetDetail, AssetDocumentRow, AssetDocumentType } from '@ams/shared';
import { useMutation } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { FileButton } from '@/components/ui/file-button';
import { useCan } from '@/features/auth/use-session';
import { api } from '@/lib/api-client';
import { useErrorMessage } from '@/lib/use-error-message';
import { documentPath, uploadDocument, useRefreshAssets } from './asset-api';

/** Photos and invoices of a saved asset. */
export function AssetFiles({ asset }: { asset: AssetDetail }) {
  const t = useTranslations('assets');
  const errorMessage = useErrorMessage();
  const can = useCan();
  const refresh = useRefreshAssets();
  const add = useMutation({
    mutationFn: ({ type, file }: { type: AssetDocumentType; file: File }) =>
      uploadDocument(asset.id, type, file),
    onSuccess: refresh,
  });
  const remove = useMutation({
    mutationFn: (id: string) => api(documentPath(asset.id, id), { method: 'DELETE' }),
    onSuccess: refresh,
  });
  const error = add.error ?? remove.error;
  const confirmRemove = ({ id, fileName }: AssetDocumentRow) => {
    if (window.confirm(t('removeConfirm', { name: fileName }))) remove.mutate(id);
  };

  return (
    <section className="flex flex-col gap-4 rounded-lg bg-surface p-6">
      <h2 className="text-lg font-bold">{t('files')}</h2>
      {error && <Alert>{errorMessage(error)}</Alert>}
      {asset.documents.length === 0 && <p className="text-[15px] text-ink-muted">{t('noFiles')}</p>}
      <ul>
        {asset.documents.map((document) => (
          <li
            key={document.id}
            className="flex items-center gap-4 border-b border-line py-2 text-[15px] last:border-0"
          >
            <a
              href={`/api${documentPath(asset.id, document.id)}`}
              target="_blank"
              rel="noreferrer"
              className="min-w-0 flex-1 truncate font-semibold text-brand-ink underline"
            >
              {document.fileName}
            </a>
            {can('assets.edit') && (
              <Button variant="link" size="inline" onClick={() => confirmRemove(document)}>
                {t('remove')}
                <span className="sr-only"> {document.fileName}</span>
              </Button>
            )}
          </li>
        ))}
      </ul>
      {can('assets.edit') && (
        <div className="mt-auto flex flex-wrap gap-2.5">
          <FileButton
            accept="image/*"
            disabled={add.isPending}
            onChoose={(file) => add.mutate({ type: 'PHOTO', file })}
          >
            {t('addPhoto')}
          </FileButton>
          <FileButton
            accept="application/pdf,image/*"
            disabled={add.isPending}
            onChoose={(file) => add.mutate({ type: 'INVOICE', file })}
          >
            {t('addInvoice')}
          </FileButton>
        </div>
      )}
    </section>
  );
}
