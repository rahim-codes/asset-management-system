import JsBarcode from 'jsbarcode';

/** Code 128 as SVG, sharp at any print size. */
export function Barcode({ value, className }: { value: string; className?: string }) {
  const result: { encodings?: { data: string }[] } = {};
  JsBarcode(result, value, { format: 'CODE128' });
  // One character for each thin line: 1 is black, 0 is white.
  const bars = result.encodings?.map(({ data }) => data).join('') ?? '';
  const path = [...bars.matchAll(/1+/g)]
    .map(({ index, 0: bar }) => `M${index} 0h${bar.length}v1h-${bar.length}z`)
    .join('');
  return (
    <svg
      viewBox={`0 0 ${bars.length} 1`}
      preserveAspectRatio="none"
      role="img"
      aria-label={value}
      shapeRendering="crispEdges"
      className={className}
    >
      <path d={path} fill="#12262b" />
    </svg>
  );
}
