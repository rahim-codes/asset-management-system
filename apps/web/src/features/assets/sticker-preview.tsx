import { useTranslations } from 'next-intl';
import { Checkbox } from '@/components/ui/checkbox';
import { Sticker } from '@/features/stickers/sticker';

interface StickerPreviewProps {
  code: string | undefined;
  name: string;
  companyName: string;
  printsAfter: boolean;
  onPrintsAfter: (value: boolean) => void;
}

export function StickerPreview({
  code,
  name,
  companyName,
  printsAfter,
  onPrintsAfter,
}: StickerPreviewProps) {
  const t = useTranslations('assetForm');
  return (
    <section className="flex flex-col gap-4 rounded-lg bg-panel p-6 text-white">
      <h2 className="text-lg font-bold">{t('preview')}</h2>
      {code ? (
        <Sticker
          asset={{ assetCode: code, name }}
          companyName={companyName}
          kind="QR"
          size="60x28"
        />
      ) : (
        <p className="text-[15px] text-panel-ink">{t('choosePreview')}</p>
      )}
      <Checkbox
        label={t('printAfter')}
        checked={printsAfter}
        onChange={(event) => onPrintsAfter(event.target.checked)}
      />
    </section>
  );
}
