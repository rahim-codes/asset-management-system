import { useTranslations } from 'next-intl';
import { ApiError } from './api-client';

export function useErrorMessage() {
  const t = useTranslations('errors');
  return (error: unknown) => t(error instanceof ApiError ? error.code : 'INTERNAL_ERROR');
}
