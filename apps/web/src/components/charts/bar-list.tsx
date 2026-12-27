export interface Bar {
  id: string;
  label: string;
  value: number;
  /** The value as people read it. */
  text: string;
  /** Shown when the mouse rests on it. */
  detail?: string;
}

/** Horizontal bars, longest first. Every bar has its name and number, so it needs no axis. */
export function BarList({ bars }: { bars: Bar[] }) {
  const longest = Math.max(...bars.map(({ value }) => value), 0);
  return (
    <ul className="flex flex-col gap-3">
      {bars.map(({ id, label, value, text, detail }) => (
        <li key={id} title={detail} className="group break-inside-avoid text-[15px]">
          <p className="flex justify-between gap-3">
            <span className="min-w-0 truncate">{label}</span>
            <span className="font-semibold whitespace-nowrap">{text}</span>
          </p>
          <div
            className="mt-1 h-2.5 rounded-r bg-brand group-hover:bg-brand-hover [print-color-adjust:exact]"
            style={{ width: longest > 0 ? `${Math.max(0.5, (value / longest) * 100)}%` : 0 }}
            aria-hidden="true"
          />
        </li>
      ))}
    </ul>
  );
}
