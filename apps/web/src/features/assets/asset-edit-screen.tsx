'use client';

import { useTranslations } from 'next-intl';
import { Alert } from '@/components/ui/alert';
import { useErrorMessage } from '@/lib/use-error-message';
import { useAsset } from './asset-api';
import { AssetFormLoader } from './asset-form';

export function AssetEditScreen({ code }: { code: string }) {
  const t = useTranslations('common');
  const errorMessage = useErrorMessage();
  const { data: asset, error } = useAsset(code);
  if (error) return <Alert>{errorMessage(error)}</Alert>;
  if (!asset) return <p role="status">{t('loading')}</p>;
  return <AssetFormLoader asset={asset} />;
}
