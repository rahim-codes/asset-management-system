import type { StockMoveRow, StockRow } from '@ams/shared';
import { useTranslations } from 'next-intl';
import { Alert } from '@/components/ui/alert';
import { Dialog } from '@/components/ui/dialog';
import { useLocalName } from '@/features/setup/use-master';
import { cn } from '@/lib/cn';
import { formatDateTime, formatTime } from '@/lib/format';
import { useErrorMessage } from '@/lib/use-error-message';
import { useStockMoves } from './stock-api';

const sourceOf = ({ ticketNo, supplier, note, user }: StockMoveRow) =>
  [ticketNo, supplier, note].filter(Boolean).join(', ') || user;

interface MoveListProps {
  moves: StockMoveRow[];
  /** The name of the part is not needed in the list of one part. */
  isOnePart?: boolean;
}

function MoveList({ moves, isOnePart = false }: MoveListProps) {
  const t = useTranslations('stock');
  const localName = useLocalName();
  if (moves.length === 0) return <p className="text-[15px] text-ink-muted">{t('noMoves')}</p>;
  return (
    <ul>
      {moves.map((move) => {
        const isOut = Number(move.quantity) < 0;
        return (
          <li
            key={move.id}
            className="flex items-start justify-between gap-3 border-b border-line py-2.5 text-[15px] last:border-0"
          >
            <div className="min-w-0 break-words">
              <p className="font-semibold">
                {isOnePart ? formatDateTime(move.createdAt) : localName(move.part)}
              </p>
              <p className="text-sm text-ink-muted">
                {[!isOnePart && formatTime(move.createdAt), sourceOf(move)]
                  .filter(Boolean)
                  .join(', ')}
              </p>
            </div>
            <span
              className={cn(
                'font-bold whitespace-nowrap tabular-nums',
                isOut ? 'text-danger-ink' : 'text-brand-ink',
              )}
            >
              {isOut ? `−${move.quantity.slice(1)}` : `+${move.quantity}`}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

export function MovesToday() {
  const t = useTranslations('stock');
  const errorMessage = useErrorMessage();
  const { data: moves, error } = useStockMoves();
  return (
    <section className="rounded-lg bg-surface p-6">
      <h2 className="mb-2 text-lg font-bold">{t('today')}</h2>
      {error && <Alert>{errorMessage(error)}</Alert>}
      {moves && <MoveList moves={moves} />}
    </section>
  );
}

export function PartMovesDialog({ part, onClose }: { part: StockRow; onClose: () => void }) {
  const t = useTranslations();
  const errorMessage = useErrorMessage();
  const localName = useLocalName();
  const { data: moves, error } = useStockMoves(part.id);
  return (
    <Dialog title={t('stock.historyOf', { part: localName(part) })} onClose={onClose}>
      {error && <Alert>{errorMessage(error)}</Alert>}
      {!moves && !error && <p role="status">{t('common.loading')}</p>}
      {moves && <MoveList moves={moves} isOnePart />}
    </Dialog>
  );
}
