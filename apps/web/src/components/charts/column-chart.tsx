import type { Bar } from './bar-list';

const HEIGHT = 150;

/** Upright bars for a few steps in time, with the number on top of each. */
export function ColumnChart({ bars }: { bars: Bar[] }) {
  const highest = Math.max(...bars.map(({ value }) => value), 0);
  return (
    <ol className="flex items-end">
      {bars.map(({ id, label, value, text, detail }) => (
        <li
          key={id}
          title={detail}
          className="group flex min-w-0 flex-1 flex-col items-center text-sm"
        >
          <span className="order-3 mt-1.5 text-ink-muted">{label}</span>
          <span className="order-1 mb-1 font-semibold whitespace-nowrap">{text}</span>
          <span className="order-2 flex w-full justify-center border-b border-line-strong">
            <span
              className="w-full max-w-6 rounded-t bg-brand group-hover:bg-brand-hover"
              style={{ height: highest > 0 ? (value / highest) * HEIGHT : 0 }}
              aria-hidden="true"
            />
          </span>
        </li>
      ))}
    </ol>
  );
}
