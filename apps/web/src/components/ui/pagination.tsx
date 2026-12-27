import { useTranslations } from 'next-intl';
import { Button } from './button';

interface PaginationProps {
  page: number;
  pageSize: number;
  total: number;
  onChange: (page: number) => void;
}

export function Pagination({ page, pageSize, total, onChange }: PaginationProps) {
  const t = useTranslations('common');
  if (total === 0) return null;
  const last = Math.ceil(total / pageSize);
  return (
    <nav className="mt-4 flex items-center justify-between gap-4 text-[15px] text-ink-muted">
      <span>
        {t('showing', {
          from: (page - 1) * pageSize + 1,
          to: Math.min(page * pageSize, total),
          total,
        })}
      </span>
      {last > 1 && (
        <span className="flex gap-2">
          <Button variant="outline" disabled={page <= 1} onClick={() => onChange(page - 1)}>
            {t('previous')}
          </Button>
          <Button variant="outline" disabled={page >= last} onClick={() => onChange(page + 1)}>
            {t('next')}
          </Button>
        </span>
      )}
    </nav>
  );
}
