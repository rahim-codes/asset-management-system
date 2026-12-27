/** The code as a small tag, as on the sticker. */
export function AssetCode({ code }: { code: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded border border-line-strong px-1.5 py-0.5 text-sm font-bold whitespace-nowrap">
      <span className="size-1.5 rounded-full border border-line-strong" aria-hidden="true" />
      {code}
    </span>
  );
}
