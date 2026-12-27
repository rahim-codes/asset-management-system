import { useTranslations } from 'next-intl';
import { useEffect, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { FileButton } from '@/components/ui/file-button';

export interface ChosenFiles {
  photo?: File;
  invoice?: File;
}

interface NewAssetFilesProps {
  value: ChosenFiles;
  onChange: (files: ChosenFiles) => void;
}

/** Files are kept here and sent after the asset is saved, because they need its id. */
export function NewAssetFiles({ value, onChange }: NewAssetFilesProps) {
  const t = useTranslations();
  const { photo, invoice } = value;
  const preview = useMemo(() => photo && URL.createObjectURL(photo), [photo]);
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );

  return (
    <section className="flex flex-col gap-3 rounded-lg bg-surface p-6">
      <h2 className="text-lg font-bold">{t('assetForm.photoAndInvoice')}</h2>
      {preview ? (
        // eslint-disable-next-line @next/next/no-img-element -- a local file, nothing to optimize
        <img
          src={preview}
          alt={t('assetForm.photo')}
          className="h-40 w-full rounded-md object-contain"
        />
      ) : (
        <p className="flex h-40 items-center justify-center rounded-md bg-brand-soft text-[15px] font-semibold">
          {t('assetForm.photo')}
        </p>
      )}
      <FileButton accept="image/*" onChoose={(file) => onChange({ ...value, photo: file })}>
        {t('assetForm.choosePhoto')}
      </FileButton>
      <FileButton
        accept="application/pdf,image/*"
        onChoose={(file) => onChange({ ...value, invoice: file })}
      >
        {t('assetForm.attachInvoice')}
      </FileButton>
      {invoice && (
        <p className="flex items-center justify-between gap-3 text-[15px]">
          <span className="truncate">{invoice.name}</span>
          <Button
            variant="link"
            size="inline"
            onClick={() => onChange({ ...value, invoice: undefined })}
          >
            {t('assets.remove')}
          </Button>
        </p>
      )}
    </section>
  );
}
