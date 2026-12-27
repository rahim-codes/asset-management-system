import type { ReactNode } from 'react';
import { QrCode } from '@/components/brand/qr-code';

interface PaperProps {
  companyName: string;
  title: string;
  /** Such as "SR-00152, TKT-00187". */
  number: string;
  qr: { value: string; label: string };
  children: ReactNode;
}

/** An A4 sheet that is printed and signed. It is white in the dark theme too. */
export function Paper({ companyName, title, number, qr, children }: PaperProps) {
  return (
    <article
      style={{ colorScheme: 'light' }}
      className="flex flex-col gap-6 rounded-lg bg-surface p-5 text-[15px] text-ink [page:report-sheet] sm:p-8 print:gap-5 print:rounded-none print:p-0 print:text-sm"
    >
      <header className="flex items-start justify-between gap-5 border-b-2 border-ink pb-4">
        <div>
          <p className="text-xl font-bold">{companyName}</p>
          <p className="text-ink-muted">{title}</p>
          <p className="mt-1 font-semibold">{number}</p>
        </div>
        <QrCode {...qr} className="size-20 shrink-0" />
      </header>
      {children}
    </article>
  );
}

export function PaperFact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-sm text-ink-muted">{label}</dt>
      <dd className="font-semibold break-words">{children}</dd>
    </div>
  );
}

export function PaperSignatures({
  people,
}: {
  people: { role: string; name?: string | undefined }[];
}) {
  return (
    <footer className="mt-10 grid grid-cols-3 gap-5 break-inside-avoid sm:gap-10">
      {people.map(({ role, name }) => (
        <div key={role} className="border-t border-ink pt-1.5 text-sm">
          <p className="font-semibold break-words">{name ?? ' '}</p>
          <p className="text-ink-muted">{role}</p>
        </div>
      ))}
    </footer>
  );
}
