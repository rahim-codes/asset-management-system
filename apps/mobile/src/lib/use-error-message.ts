import { ApiError } from '@ams/shared';
import { useTranslations } from 'use-intl';

export function useErrorMessage() {
  const t = useTranslations('errors');
  return (error: unknown) => t(error instanceof ApiError ? error.code : 'INTERNAL_ERROR');
}
