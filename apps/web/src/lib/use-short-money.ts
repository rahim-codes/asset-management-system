import { useTranslations } from 'next-intl';
import { formatMoney } from './format';

const LAKH = 100_000;
const CRORE = 100 * LAKH;

/** "৳4.87 crore" for large amounts, as people say them. */
export function useShortMoney() {
  const t = useTranslations('money');
  return (value: string | number) => {
    const amount = Number(value);
    const round = (part: number) => formatMoney(Math.round(part * 100) / 100);
    if (amount >= CRORE) return t('crore', { value: round(amount / CRORE) });
    if (amount >= LAKH) return t('lakh', { value: round(amount / LAKH) });
    return `৳${formatMoney(amount)}`;
  };
}
