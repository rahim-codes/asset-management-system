import { create } from 'qrcode';

interface QrCodeProps {
  value: string;
  label: string;
  className?: string;
}

/** Sharp at any print size because it is SVG. Always dark on white, or scanners can not read it. */
export function QrCode({ value, label, className }: QrCodeProps) {
  const { modules } = create(value, { errorCorrectionLevel: 'M' });
  const { size } = modules;
  let path = '';
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (modules.get(y, x)) path += `M${x} ${y}h1v1h-1z`;
    }
  }
  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label={label}
      shapeRendering="crispEdges"
      className={className}
    >
      <rect width={size} height={size} fill="#fff" />
      <path d={path} fill="#12262b" />
    </svg>
  );
}
